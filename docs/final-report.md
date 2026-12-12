# GridPool: A Virtual Power Plant Management System

**CPSC 471: Data Base Management Systems - Final Report**

Group 26 (T04)
Kevin Hu (UCID: 30242518)
Evan Poulson (UCID: 30208763)
Department of Computer Science, University of Calgary
December 2026

---

## Abstract

Home batteries, rooftop solar arrays, and electric vehicle (EV) chargers are becoming common across Alberta, yet individual residential devices are far too small to participate directly in the wholesale electricity market operated by the Alberta Electric System Operator (AESO). Existing virtual power plants (VPPs) solve this by pooling many small devices through closed, proprietary software where enrollment terms, dispatch instructions, and payout math cannot be inspected by outside operators or device owners.

GridPool is a mobile-friendly web application backed by a PostgreSQL 16 relational database that runs a VPP in one transparent system. Device owners register their sites and hardware, operators verify devices against nameplate details and group them into portfolios, and PostgreSQL handles capacity aggregation, interval dispatch, telemetry validation, and proportional revenue settlement. The database consists of 18 normalized tables, 3 reporting and settlement views, 5 trigger functions enforcing specialization, verification, interval boundaries, and immutable history, 3 PL/pgSQL stored procedures (`prepare_offer`, `dispatch_portfolio`, `settle_interval`), and 12 explicit indexes. A FastAPI backend executes raw parameterized SQL over 45 REST endpoints, paired with a responsive React web interface that works across desktop, tablet, and phone screens with minimal typed input. Every owner payout is stored permanently and can be traced back to the exact device readings, revenue share percentage, and clearing pool price that produced it.

---

## 1. Introduction

### 1.1 Problem Definition

For most of the last century, wholesale electricity markets were built around a small number of large generating stations, with minimum offer sizes well beyond what any individual home can provide [1]. Over the past two decades, falling costs for solar panels, home batteries, and bidirectional EV chargers have placed real generation and storage capacity inside ordinary homes and small businesses. Still, a single 11.5 kW home battery cannot trade in the wholesale market on its own.

A virtual power plant (VPP) closes this gap by connecting hundreds or thousands of distributed devices through software and offering their combined capacity into the grid as a single resource [2]. Alberta is a practical setting for this model because it runs a deregulated, energy-only wholesale market where aggregated residential resources can participate directly, as seen in early local deployments such as Solartility in Calgary [3, 4] and EPCOR's Blatchford storage project in Edmonton [5].

Beneath the electrical coordination sits a relational data problem. Once a pool of homes earns wholesale revenue together in an hourly interval, the operator has to verify that each device is genuine and not registered twice, track which portfolio each device belonged to at the time of dispatch, store incoming telemetry readings, split revenue fairly in proportion to what each device actually delivered, and keep an audit trail that proves every payout is accurate. Existing commercial platforms (such as Tesla, Sunrun, Leap, and Voltus) keep these records inside closed software that neither smaller operators nor device owners can inspect.

### 1.2 System Overview

GridPool addresses this gap with a database-first VPP management system built on PostgreSQL 16, Python (FastAPI + `psycopg`), and React (Vite + TypeScript + Tailwind CSS). Rather than using the database only for basic storage, GridPool places its core operational logic inside PostgreSQL views, triggers, and stored procedures:

- **Onboarding and Verification:** Owners sign up together with their first site and register batteries, solar arrays, or EV chargers. Operators inspect each device (with automatic duplicate-model warnings for the same owner) and record approvals or rejections in `DEVICE_VERIFICATION`.
- **Portfolio Management:** Operators organize verified devices into portfolios, set each owner's revenue share percentage, and move devices between portfolios without overwriting enrollment history.
- **Aggregation, Dispatch, and Telemetry:** Stored procedures calculate exportable portfolio capacity (`PORTFOLIO_CAPACITY` + `prepare_offer`), dispatch online devices (`dispatch_portfolio`), and validate incoming hour-ending telemetry readings (`READING`).
- **Settlement and Traceability:** Once an interval clears at an AESO pool price ($/MWh), `settle_interval` creates one `SETTLEMENT` per offered portfolio and one `PAYMENT` per earning owner. Every owner can inspect any payment and trace it back to the exact readings and pool price behind it.

---

## 2. Project Design

### 2.1 System Users and Interaction Model

GridPool supports two end-user roles (both specializations of `APP_USER`) plus a device telemetry source:

1. **Owner (`OWNER`):** Represents a homeowner or small commercial property owner contributing energy devices to the VPP.
   - Signs up through a dedicated registration flow that atomically creates their `APP_USER`, `OWNER`, and first `SITE` rows.
   - Manages sites (adds new properties and removes empty sites, while always keeping at least one site).
   - Registers hardware (`BATTERY`, `SOLAR_ARRAY`, or `EV_CHARGER`), tracks verification status (`pending`, `approved`, `rejected`) along with operator notes, switches approved devices between `online` and `offline`, and retires hardware no longer in service.
   - Inspects telemetry readings, dispatch instructions (commanded target vs. delivered energy), lifetime earnings (`OWNER_EARNINGS`), individual payments, and per-payment audit traces.
   - Updates profile details, phone numbers (`USER_PHONE`), and preferred payout method (`direct_deposit`, `e_transfer`, or `cheque`), or deactivates their account without erasing history.

2. **Operator (`OPERATOR`):** Represents aggregator staff running the fleet and wholesale market steps. Operators have two access levels stored in `OPERATOR.Access_level`:
   - **Full access (`full`):** Performs all operational actions: approving or rejecting devices in the verification queue, creating/renaming/deleting unused portfolios, enrolling/moving/removing approved devices, opening non-overlapping dispatch intervals, submitting or editing offers, dispatching portfolios, simulating end-of-hour device readings, recording clearing pool prices, settling intervals, marking owner payments as paid, and managing operator accounts.
   - **View-only access (`view_only`):** Read-only analyst role. Can inspect the overview dashboard, verification queue, portfolios, intervals, payouts, staff list, and all fleet/dispatch/revenue reports (including CSV export), while every write control is hidden in the interface and rejected with HTTP `403` by the API.

3. **Device / Telemetry Source:** Hardware devices are not interactive end users, but each dispatched device reports hour-ending `READING` records (`Power_kW`, `Energy_kWh`) tied to a `DISPATCH_INTERVAL`. For live operation and demonstration without physical hardware, GridPool includes an operator-triggered telemetry simulator that generates realistic hour-ending readings (including zero nighttime solar output and realistic battery `State_of_charge` depletion) validated by the same database triggers real hardware readings would pass through.

#### End-to-End 8-Step Interaction Lifecycle
1. An **Owner** registers a new device at one of their sites (starts `offline`, `pending` verification).
2. A full-access **Operator** inspects the device (reviewing any same-owner duplicate-model matches) and records `approved` or `rejected` with notes in `DEVICE_VERIFICATION`. The owner immediately sees the result and notes.
3. Once approved, the owner switches the device `online`, and the **Operator** enrolls it in a portfolio with a `Revenue_share_pct` (enforced by trigger `check_device_enrollable()`).
4. For an upcoming interval, the **Operator** runs `CALL prepare_offer(...)` and `CALL dispatch_portfolio(...)`. The owner can view what their device was instructed to do (`discharge` or `curtail`).
5. At the end of the hour, the **Device / Simulator** submits `READING` rows (checked by trigger `check_reading_interval()`) and updates battery `State_of_charge`.
6. The **Operator** enters the cleared AESO `Pool_price`, reviews the settlement preview, and runs `CALL settle_interval(...)`, writing permanent `SETTLEMENT` and `PAYMENT` rows.
7. The **Operator** pays out pending owner payments. The **Owner** views the payment and opens its audit trace to verify the exact readings, revenue share, and pool price.
8. If the **Owner** later retires the device (or deactivates their account), its status becomes `retired`, its open `ENROLLMENT` is closed with `Ended_at`, portfolio capacity updates immediately, and all historical readings and payments stay intact.

### 2.2 Extended Entity-Relationship Diagram (EERD)

Figure 1 shows the complete updated EER diagram in Chen / Elmasri-Navathe notation. Entities and relationships added or revised since Progress Report 1 are highlighted with a green border, and every change is detailed in the table immediately following the diagram.

![GridPool Updated EERD](diagrams/eerd.svg)

#### Changes Made Since Progress Reports 1 to 3

| Change | Origin | Reason |
| :--- | :--- | :--- |
| Added `DEVICE_VERIFICATION` entity and `HAS_VERIFICATION` / `PERFORMED_BY` relationships | Progress Report 3 (TA feedback) | Prevents unverified or duplicate hardware from joining a portfolio; preserves every approval and rejection with operator notes. |
| Enforced uppercase, no-whitespace, non-empty `DEVICE.Serial_number` | Progress Report 3 + implementation | Prevents the same physical serial from being entered twice with different casing or spacing. |
| Promoted `ENROLLED_IN` (`N:1` relationship) to strong entity `ENROLLMENT` with `Enrollment_ID`, `Enrolled_at`, and `Ended_at` (`TIMESTAMPTZ`) | Implementation (extends Report 3) | Report 3's composite key `(Serial_number, Enroll_date)` fails if a device moves portfolios twice on the same day. Surrogate PK + timestamps + partial unique index `WHERE Ended_at IS NULL` keep full history and allow rejoining a prior portfolio while enforcing one active portfolio at a time. |
| Added `Password_hash`, `Account_status`, and unique `Email` to `USER` (`APP_USER`); renamed `INTERVAL` to `DISPATCH_INTERVAL` | Progress Report 3 | Supports authentication, soft account deactivation, and avoids PostgreSQL reserved words. |
| Matched `DELIVERED_ENERGY` enrollments on `Reading_time` (`Enrolled_at <= Reading_time` and `Ended_at IS NULL OR Ended_at > Reading_time`) | Implementation | Fixes same-hour enrollment/settlement edge cases and removes a redundant join to `DISPATCH_INTERVAL`. |
| Excluded non-bidirectional EV chargers from `PORTFOLIO_CAPACITY` export sum | Implementation | Aligns `Offered_kW` with `dispatch_portfolio`, which assigns non-bidirectional chargers `Command = 'curtail'` and `Target_kW = 0`. |
| Blocked enrolling `retired` devices, blocked going `online` before approval, and enforced non-overlapping intervals | Implementation | Keeps unverified or retired devices out of live offers and enforces Report 1 Assumption 28 strictly. |
| Replaced cascading deletes with `ON DELETE RESTRICT` + `keep_history()` trigger on 15 tables | Progress Report 3 | Preserves operational and financial audit history; accounts deactivate and devices retire instead of being deleted. |

#### Conceptual Entities (15) and Relationships (20)

- **Entities (15):** `USER` (`User_ID`), `OPERATOR`, `OWNER`, `SITE` (`Site_ID`), `DEVICE` (`Serial_number`), `BATTERY`, `SOLAR_ARRAY`, `EV_CHARGER`, `DEVICE_VERIFICATION` (`Verification_ID`), `PORTFOLIO` (`Portfolio_ID`), `ENROLLMENT` (`Enrollment_ID`), `INTERVAL` (`Interval_ID`), weak entity `READING` (owner `DEVICE`, partial key `Reading_time`), `SETTLEMENT` (`Settlement_ID`), and `PAYMENT` (`Payment_ID`).
- **Specializations (2 disjoint, total):** `USER -> {OPERATOR, OWNER}` and `DEVICE -> {BATTERY, SOLAR_ARRAY, EV_CHARGER}`.
- **Relationships (15):** `OWNS` (1:N, both total), `INSTALLED_AT` (1:N, `DEVICE` total), `HAS_VERIFICATION` (1:N, `DEVICE_VERIFICATION` total), `PERFORMED_BY` (1:N, `DEVICE_VERIFICATION` total), `MANAGES` (1:N, `PORTFOLIO` total), `HAS_ENROLLMENT` (1:N, `ENROLLMENT` total), `IN_PORTFOLIO` (1:N, `ENROLLMENT` total), `OFFERS` (M:N with `Offered_kW`, `Offer_price`), `DISPATCHED` (M:N with `Target_kW`, `Command`), identifying `RECORDS` (1:N, `READING` total), `DURING` (1:N, `READING` total), `SETTLES` (1:N, `SETTLEMENT` total), `FOR_INTERVAL` (1:N, `SETTLEMENT` total), `INCLUDES` (1:N, `PAYMENT` total), and `PAID_TO` (1:N, `PAYMENT` total).

#### Key Assumptions Summary
- GridPool is run by one aggregator; AESO and payment/banking providers are external. Money is CAD, power is kW, energy is kWh, and prices are $/MWh.
- Every `OWNER` owns at least one `SITE` (created on signup and protected on delete). Every `SITE` belongs to one `OWNER`.
- Every `DEVICE` belongs to one `SITE`, has one hardware subtype, starts `offline`, and must have its latest `DEVICE_VERIFICATION` = `approved` before going `online` or joining a `PORTFOLIO`.
- Each `DISPATCH_INTERVAL` is a non-overlapping block of time (default 1 hour). A portfolio submits at most one offer per interval, and a device receives at most one dispatch instruction per interval.
- Settlement pays only for positive net exported `Energy_kWh` from dispatched devices. Charge and curtail instructions support operations without direct energy export payouts.

---

## 3. Implementation

### 3.1 Logical Relational Model

Figure 2 presents the complete 18-table PostgreSQL 16 logical relational schema derived from the EERD above, showing primary keys (underlined), unique keys (`UK`), foreign key references (`FK`), and the supporting views, triggers, stored procedures, and indexes.

![GridPool Logical Relational Model](diagrams/relational-model.svg)

#### EER-to-Relational Mapping Walkthrough (Elmasri and Navathe Algorithm)

Following the standard 9-step EER-to-Relational mapping algorithm [6]:

1. **Step 1 (Regular / Strong Entities):** Created one relation per strong entity with its simple attributes and primary key: `APP_USER`, `SITE`, `DEVICE`, `DEVICE_VERIFICATION`, `PORTFOLIO`, `ENROLLMENT`, `DISPATCH_INTERVAL`, `SETTLEMENT`, and `PAYMENT`. Composite attributes (`Name`, `Address`) were flattened into atomic columns (`First_name`, `Last_name`; `Street`, `City`, `Postal_code`). Derived `Total_capacity_kW` was omitted as a stored column and implemented as view `PORTFOLIO_CAPACITY`.
2. **Step 2 (Weak Entities):** Created `READING` with its attributes (`Reading_time`, `Power_kW`, `Energy_kWh`), the owner entity's primary key (`Serial_number` FK -> `DEVICE`), and composite primary key `(Serial_number, Reading_time)`.
3. **Step 3 (Binary 1:1 Relationships):** None present in the model.
4. **Step 4 (Binary 1:N Relationships):** Placed the 1-side primary key as a foreign key on the N-side table: `Owner_ID` on `SITE`, `Site_ID` on `DEVICE`, `Serial_number` and `Operator_ID` on `DEVICE_VERIFICATION`, `Operator_ID` on `PORTFOLIO`, `Serial_number` and `Portfolio_ID` on `ENROLLMENT`, `Interval_ID` on `READING`, `Portfolio_ID` and `Interval_ID` on `SETTLEMENT` (with `UNIQUE (Portfolio_ID, Interval_ID)`), and `Settlement_ID` and `Owner_ID` on `PAYMENT` (with `UNIQUE (Settlement_ID, Owner_ID)`).
5. **Step 5 (Binary M:N Relationships):** Created junction relations `OFFERS (Portfolio_ID, Interval_ID, Offered_kW, Offer_price)` and `DISPATCHED (Serial_number, Interval_ID, Target_kW, Command)` with composite primary keys referencing both participating entities.
6. **Step 6 (Multivalued Attributes):** Created `USER_PHONE (User_ID, Phone_number)` with composite PK `(User_ID, Phone_number)` and FK `User_ID -> APP_USER(User_ID)`.
7. **Step 7 (N-ary Relationships):** None required because `SETTLEMENT` is modeled as a strong entity linking portfolio, interval, and payments.
8. **Step 8 (Specialization / Generalization, Option 8A):** Used superclass + subclass tables for both `APP_USER -> {OPERATOR, OWNER}` and `DEVICE -> {BATTERY, SOLAR_ARRAY, EV_CHARGER}`, avoiding sparse `NULL` columns while preserving shared foreign keys (`User_ID` and `Serial_number`). Disjointness is enforced via `BEFORE INSERT` triggers (`check_user_role`, `check_device_type`); total participation is enforced inside backend transactions.
9. **Step 9 (Shared Subclasses / Categories):** Not needed in this domain.

#### Significant Design Decisions
- **Promoting `ENROLLED_IN` to `ENROLLMENT` with partial unique index:** Using `Enrollment_ID SERIAL` with `TIMESTAMPTZ` bounds (`Enrolled_at`, `Ended_at`) plus `CREATE UNIQUE INDEX one_open_enrollment ON ENROLLMENT (Serial_number) WHERE Ended_at IS NULL` prevents same-day move key collisions, supports rejoining earlier portfolios, and preserves exact historical revenue shares.
- **Immutability and audit safety:** All foreign keys use `ON DELETE RESTRICT`, and `keep_history()` blocks `DELETE` on 15 of the 18 tables. `SETTLEMENT.Total_revenue` and `PAYMENT.Amount` are stored permanently at settlement time rather than recomputed dynamically.
- **Explicit `DURING` FK (`READING.Interval_ID`):** Although derivable from timestamps, storing `Interval_ID` with `idx_reading_interval` and verifying `(Start_time, End_time]` via trigger keeps settlement and payment traces fast.
- **Indexing and query optimization:** PostgreSQL does not auto-index foreign keys. We added 12 explicit B-tree and partial indexes (`one_open_enrollment`, `idx_enrollment_active_portfolio`, `idx_enrollment_device_window`, `idx_verification_latest`, `idx_site_owner`, `idx_device_site`, `idx_portfolio_operator`, `idx_offers_interval`, `idx_dispatched_interval`, `idx_reading_interval`, `idx_settlement_interval`, `idx_payment_owner`) and used `LEFT JOIN LATERAL` for latest-verification and dispatch-history queries. Under an `EXPLAIN (ANALYZE, BUFFERS)` benchmark with 1,000 devices, 50,000 readings, and 15,000+ payments, `idx_verification_latest` runs in 0.01 ms, `DELIVERED_ENERGY` (per interval) in 0.09 ms, payment trace in 0.07 ms, and `PORTFOLIO_CAPACITY` in 0.83 ms.

### 3.2 DBMS and Application Architecture

We selected **PostgreSQL 16** (run via Docker Compose with timezone locked to `America/Edmonton`) [7] for five reasons: full ACID transactions for multi-table writes, native PL/pgSQL stored procedures (`CALL`) and row-level triggers, partial unique indexes (`WHERE Ended_at IS NULL`), exact fixed-point `NUMERIC` arithmetic for currency and kW/kWh values, and bundled `pgcrypto` for real `bcrypt` password seeding.

The backend is written in **Python 3 + FastAPI + `psycopg` (v3)** [8, 9] using raw parameterized SQL instead of an ORM so every view, trigger, transaction (`with conn.transaction()`), and stored procedure call stays explicit and auditable. A centralized error handler maps PostgreSQL `UniqueViolation`, `ForeignKeyViolation`, `CheckViolation`, and `RaiseException` errors into readable HTTP 400/409 responses. Authentication uses `bcrypt` password hashing and signed HTTP-only JWT cookies with role guards (`require_owner`, `require_operator`, `require_full_operator`).

The frontend is built with **React 19, Vite, TypeScript, and Tailwind CSS 4** [10] with no external chart library (all charts and the `<HomeScene />` graphic are plain SVG).

### 3.3 Core SQL Objects and Implemented Transactions

#### Views (`db/schema.sql`)

```sql
CREATE VIEW PORTFOLIO_CAPACITY AS
SELECT p.Portfolio_ID,
       p.Portfolio_name,
       COUNT(d.Serial_number) AS Online_devices,
       COALESCE(
           SUM(CASE WHEN c.Is_bidirectional = FALSE THEN 0 ELSE d.Rated_power_kW END),
           0
       ) AS Total_capacity_kW
FROM PORTFOLIO p
LEFT JOIN ENROLLMENT e
    ON e.Portfolio_ID = p.Portfolio_ID AND e.Ended_at IS NULL
LEFT JOIN DEVICE d
    ON d.Serial_number = e.Serial_number AND d.Status = 'online'
LEFT JOIN EV_CHARGER c
    ON c.Serial_number = d.Serial_number
GROUP BY p.Portfolio_ID, p.Portfolio_name;

CREATE VIEW DELIVERED_ENERGY AS
SELECT r.Interval_ID, e.Portfolio_ID, s.Owner_ID, r.Serial_number,
       SUM(r.Energy_kWh) AS Energy_kWh, e.Revenue_share_pct
FROM READING r
JOIN DISPATCHED x
    ON x.Serial_number = r.Serial_number AND x.Interval_ID = r.Interval_ID
JOIN ENROLLMENT e
    ON e.Serial_number = r.Serial_number
   AND e.Enrolled_at <= r.Reading_time
   AND (e.Ended_at IS NULL OR e.Ended_at > r.Reading_time)
JOIN DEVICE d ON d.Serial_number = r.Serial_number
JOIN SITE s ON s.Site_ID = d.Site_ID
GROUP BY r.Interval_ID, e.Portfolio_ID, s.Owner_ID, r.Serial_number, e.Revenue_share_pct
HAVING SUM(r.Energy_kWh) > 0;

CREATE VIEW OWNER_EARNINGS AS
SELECT o.User_ID AS Owner_ID, u.First_name, u.Last_name,
       COUNT(y.Payment_ID) AS Payments,
       COALESCE(SUM(CASE WHEN y.Status = 'paid' THEN y.Amount END), 0) AS Paid,
       COALESCE(SUM(CASE WHEN y.Status = 'pending' THEN y.Amount END), 0) AS Pending
FROM OWNER o
JOIN APP_USER u ON u.User_ID = o.User_ID
LEFT JOIN PAYMENT y ON y.Owner_ID = o.User_ID
GROUP BY o.User_ID, u.First_name, u.Last_name;
```

#### Stored Procedures (`db/schema.sql`)

```sql
CREATE PROCEDURE prepare_offer(p_portfolio INT, p_interval INT, p_price NUMERIC)
LANGUAGE plpgsql AS $$
DECLARE v_capacity NUMERIC;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM DISPATCH_INTERVAL
                   WHERE Interval_ID = p_interval AND Status = 'upcoming') THEN
        RAISE EXCEPTION 'interval % is not open for offers', p_interval;
    END IF;
    SELECT Total_capacity_kW INTO v_capacity
    FROM PORTFOLIO_CAPACITY WHERE Portfolio_ID = p_portfolio;
    IF v_capacity IS NULL OR v_capacity <= 0 THEN
        RAISE EXCEPTION 'portfolio % has no exportable online capacity to offer', p_portfolio;
    END IF;
    INSERT INTO OFFERS (Portfolio_ID, Interval_ID, Offered_kW, Offer_price)
    VALUES (p_portfolio, p_interval, v_capacity, p_price);
END; $$;

CREATE PROCEDURE dispatch_portfolio(p_portfolio INT, p_interval INT)
LANGUAGE plpgsql AS $$
DECLARE v_inserted INT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM OFFERS
                   WHERE Portfolio_ID = p_portfolio AND Interval_ID = p_interval) THEN
        RAISE EXCEPTION 'portfolio % has no offer for interval %', p_portfolio, p_interval;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM DISPATCH_INTERVAL
                   WHERE Interval_ID = p_interval AND Status IN ('upcoming', 'active')) THEN
        RAISE EXCEPTION 'interval % is already over', p_interval;
    END IF;
    INSERT INTO DISPATCHED (Serial_number, Interval_ID, Target_kW, Command)
    SELECT d.Serial_number, p_interval,
           CASE WHEN c.Is_bidirectional = FALSE THEN 0 ELSE d.Rated_power_kW END,
           CASE WHEN c.Is_bidirectional = FALSE THEN 'curtail' ELSE 'discharge' END
    FROM ENROLLMENT e
    JOIN DEVICE d ON d.Serial_number = e.Serial_number
    LEFT JOIN EV_CHARGER c ON c.Serial_number = d.Serial_number
    WHERE e.Portfolio_ID = p_portfolio AND e.Ended_at IS NULL AND d.Status = 'online';
    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    IF v_inserted = 0 THEN
        RAISE EXCEPTION 'portfolio % has no online devices to dispatch', p_portfolio;
    END IF;
    UPDATE DISPATCH_INTERVAL SET Status = 'active'
    WHERE Interval_ID = p_interval AND Status = 'upcoming';
END; $$;

CREATE PROCEDURE settle_interval(p_interval INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_price NUMERIC; v_portfolio INT; v_settlement INT;
BEGIN
    SELECT Pool_price INTO v_price FROM DISPATCH_INTERVAL
    WHERE Interval_ID = p_interval AND Status = 'cleared';
    IF v_price IS NULL THEN
        RAISE EXCEPTION 'interval % is not cleared or is already settled', p_interval;
    END IF;
    FOR v_portfolio IN SELECT Portfolio_ID FROM OFFERS
                       WHERE Interval_ID = p_interval ORDER BY Portfolio_ID LOOP
        INSERT INTO SETTLEMENT (Total_revenue, Portfolio_ID, Interval_ID)
        SELECT COALESCE(ROUND(SUM(Energy_kWh) / 1000 * v_price, 2), 0),
               v_portfolio, p_interval
        FROM DELIVERED_ENERGY
        WHERE Interval_ID = p_interval AND Portfolio_ID = v_portfolio
        RETURNING Settlement_ID INTO v_settlement;

        INSERT INTO PAYMENT (Amount, Settlement_ID, Owner_ID)
        SELECT ROUND(SUM(Energy_kWh / 1000 * v_price * Revenue_share_pct / 100), 2),
               v_settlement, Owner_ID
        FROM DELIVERED_ENERGY
        WHERE Interval_ID = p_interval AND Portfolio_ID = v_portfolio
        GROUP BY Owner_ID;
    END LOOP;
    UPDATE DISPATCH_INTERVAL SET Status = 'settled' WHERE Interval_ID = p_interval;
END; $$;
```

#### Key Triggers (`db/schema.sql`)
- `check_user_role()` on `OPERATOR`, `OWNER`: blocks a `User_ID` from holding both roles.
- `check_device_type()` on `BATTERY`, `SOLAR_ARRAY`, `EV_CHARGER`: blocks multiple subtypes per serial.
- `check_device_enrollable()` on `ENROLLMENT`: blocks enrollment unless `DEVICE.Status <> 'retired'` and the latest `DEVICE_VERIFICATION` (`ORDER BY Verified_on DESC, Verification_ID DESC LIMIT 1`) is `'approved'`.
- `check_reading_interval()` on `READING`: enforces `Reading_time > Start_time AND Reading_time <= End_time`.
- `keep_history()` on 15 tables (all except `USER_PHONE`, `SITE`, `PORTFOLIO`): blocks `DELETE`.

#### Application Transactions (SQL Examples)

```sql
-- 1. Owner Signup (POST /api/auth/owner/signup)
BEGIN;
INSERT INTO app_user (email, password_hash, first_name, last_name)
VALUES ($1, $2, $3, $4) RETURNING user_id;
INSERT INTO owner (user_id, payout_method) VALUES ($user_id, $5);
INSERT INTO site (site_type, street, city, postal_code, owner_id)
VALUES ($6, $7, $8, $9, $user_id);
COMMIT;

-- 2. Register Device (POST /api/owner/devices)
BEGIN;
INSERT INTO device (serial_number, manufacturer, model, rated_power_kw, install_date, status, site_id)
VALUES ($1, $2, $3, $4, $5, 'offline', $6);
INSERT INTO battery (serial_number, energy_capacity_kwh, state_of_charge)
VALUES ($1, $7, $8); -- or solar_array / ev_charger
COMMIT;

-- 3. Move Device Between Portfolios (POST /api/operator/enrollments/move)
BEGIN;
UPDATE enrollment SET ended_at = CURRENT_TIMESTAMP
WHERE serial_number = $1 AND ended_at IS NULL;
INSERT INTO enrollment (serial_number, portfolio_id, revenue_share_pct)
VALUES ($1, $2, $3);
COMMIT;

-- 4. Retire Device (POST /api/owner/devices/{serial}/retire)
BEGIN;
UPDATE device SET status = 'retired' WHERE serial_number = $1;
UPDATE enrollment SET ended_at = CURRENT_TIMESTAMP
WHERE serial_number = $1 AND ended_at IS NULL;
COMMIT;

-- 5. Deactivate Owner Account (POST /api/me/deactivate)
BEGIN;
UPDATE app_user SET account_status = 'deactivated' WHERE user_id = $user_id;
UPDATE enrollment e SET ended_at = CURRENT_TIMESTAMP
FROM device d JOIN site s ON s.site_id = d.site_id
WHERE e.serial_number = d.serial_number AND s.owner_id = $user_id AND e.ended_at IS NULL;
UPDATE device d SET status = 'retired'
FROM site s WHERE s.site_id = d.site_id AND s.owner_id = $user_id AND d.status <> 'retired';
COMMIT;
```

```sql
-- 6. Owner Payment Audit Trace (GET /api/owner/payments/{payment_id}/trace)
SELECT de.serial_number, d.manufacturer, d.model, de.energy_kwh, de.revenue_share_pct,
       de.energy_kwh / 1000 * $pool_price * de.revenue_share_pct / 100 AS amount
FROM delivered_energy de
JOIN device d ON d.serial_number = de.serial_number
WHERE de.interval_id = $interval_id AND de.portfolio_id = $portfolio_id AND de.owner_id = $user_id
ORDER BY de.serial_number;

-- 7. Operator Revenue & Dispatch History Reports (GET /api/operator/reports/...)
SELECT i.interval_id, i.start_time, i.end_time, i.status, f.portfolio_id, p.portfolio_name,
       f.offered_kw, f.offer_price, i.pool_price, COALESCE(del.delivered_kwh, 0) AS delivered_kwh
FROM offers f
JOIN dispatch_interval i ON i.interval_id = f.interval_id
JOIN portfolio p ON p.portfolio_id = f.portfolio_id
LEFT JOIN LATERAL (
    SELECT SUM(e.energy_kwh) AS delivered_kwh FROM delivered_energy e
    WHERE e.interval_id = f.interval_id AND e.portfolio_id = f.portfolio_id
) del ON TRUE
ORDER BY i.start_time DESC, f.portfolio_id;
```

#### Summary of Implemented REST Endpoints (45 Paths / 52 Operations)

| Group | Endpoints |
| :--- | :--- |
| Health & Auth (10) | `GET /api/health`, `POST /api/auth/owner/signup`, `POST /api/auth/owner/login`, `POST /api/auth/operator/login`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me`, `POST /api/me/phones`, `DELETE /api/me/phones/{phone}`, `POST /api/me/deactivate` |
| Owner (12) | `PATCH /api/owner/payout-method`, `GET/POST /api/owner/sites`, `DELETE /api/owner/sites/{site_id}`, `GET/POST /api/owner/devices`, `PATCH /api/owner/devices/{serial}/status`, `POST /api/owner/devices/{serial}/retire`, `GET /api/owner/devices/{serial}/readings`, `GET /api/owner/dispatches`, `GET /api/owner/payments`, `GET /api/owner/payments/{id}/trace` |
| Operator Verification (3) | `GET /api/operator/verifications/queue`, `POST /api/operator/verifications`, `GET /api/operator/devices/{serial}/verifications` |
| Operator Portfolios (9) | `GET/POST /api/operator/portfolios`, `PATCH/DELETE /api/operator/portfolios/{id}`, `GET /api/operator/devices/enrollable`, `POST /api/operator/enrollments`, `POST /api/operator/enrollments/move`, `POST /api/operator/enrollments/{id}/end`, `GET /api/operator/devices/{serial}/enrollments` |
| Operator Intervals & Payouts (11) | `GET/POST /api/operator/intervals`, `GET /api/operator/intervals/{id}`, `POST /api/operator/intervals/{id}/offers`, `PATCH /api/operator/intervals/{id}/offers/{pid}`, `POST /api/operator/intervals/{id}/dispatch/{pid}`, `POST /api/operator/intervals/{id}/simulate-readings`, `POST /api/operator/intervals/{id}/clear`, `POST /api/operator/intervals/{id}/settle`, `GET /api/operator/payments`, `POST /api/operator/payments/pay-pending` |
| Operator Reports & Staff (7) | `GET /api/operator/reports/overview`, `GET /api/operator/reports/capacity`, `GET /api/operator/reports/dispatch-history`, `GET /api/operator/reports/revenue`, `GET/POST /api/operator/users`, `PATCH /api/operator/users/{id}/access` |

---

## 4. Visual Interface and Usability

The web interface was designed around calm, low-clutter flat surfaces with one green accent, full light/dark theme support (persisted in `localStorage`), and minimum typed input:

- **Selection and Click First:** Wherever possible, users tap segmented controls (`Residential` / `Commercial`, `e-Transfer` / `Direct deposit` / `Cheque`, status filters, date ranges), device-type cards, dropdowns, and single-click action buttons (`Prepare offer`, `Dispatch portfolio`, `Simulate readings`, `Settle interval`, `Pay all pending`) rather than typing repetitive values.
- **Responsive Across Desktop, Tablet, and Phone:**
  - Desktop (>= 1024px) displays a 248px sidebar and side-by-side detail panels next to tables.
  - Tablet (768px to 1023px) collapses the sidebar into a 72px icon rail with accessible labels.
  - Phone (< 768px) switches to a top header and bottom 5-tab navigation bar (with a `More` bottom sheet), converts every data table into scannable cards, and opens detail panels (device detail, payment trace, verification review, portfolio management, and interval control) as full pages with back navigation.
- **Accessible and Clear Feedback:** Every interactive control meets 44x44px touch targets, inputs use 16px text to prevent mobile zoom, status pills always pair color with explicit text labels (never color alone), destructive or financial actions (`Retire device`, `Move device`, `Settle interval`, `Pay all pending`, `Deactivate account`) open confirmation sheets showing exact consequences before committing, and PostgreSQL constraint/trigger errors surface as plain-English banners.
- **Home Scene Graphic (`<HomeScene />`):** On the Owner Overview, an inline SVG scene renders only the non-retired devices actually registered at the selected site (solar panel + sun, battery filled to `State_of_charge`, EV charger + car) with animated grid export lines whenever a device is actively dispatched.

---

## 5. Quick User Guide

### 5.1 Running GridPool Locally

1. **Start PostgreSQL 16** (with OrbStack or Docker Desktop running):
   ```bash
   cp .env.example .env
   docker compose up -d
   ```
   Docker automatically runs `db/schema.sql` and `db/seed.sql` on first boot. To reset the database at any time: `docker compose down -v && docker compose up -d`.
2. **Start the FastAPI backend:**
   ```bash
   cd backend && python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. **Start the React frontend:**
   ```bash
   cd frontend && npm install && npm run dev
   ```
   Open `http://localhost:5173` (Swagger API docs at `http://localhost:8000/docs`).

### 5.2 Demo Accounts (Password: `password123`)

| Role | Email | Description |
| :--- | :--- | :--- |
| Operator (full) | `priya.sandhu@example.com` | Full access; manages Calgary North and Airdrie Pilot |
| Operator (full) | `marcus.olsen@example.com` | Full access; manages Calgary South |
| Operator (view-only) | `hannah.becker@example.com` | Read-only analyst; all write buttons hidden / API `403` |
| Owner | `daniel.okafor@example.com` | 1 site; Tesla Powerwall 3 + Canadian Solar array |
| Owner | `mei.tanaka@example.com` | 1 site; Enphase battery + bidirectional Wallbox charger |
| Owner | `sofia.rossi@example.com` | 2 sites; solar + Powerwall + rejected duplicate serial |
| Owner | `liam.carter@example.com` | 1 site; non-bidirectional EV charger + pending battery |

### 5.3 Using Every Web Interface Feature

**Owner Interface (`/login/owner` or `/signup/owner`):**
- **Sign Up (`/signup/owner`):** Fill in contact info, payout method, and first site address, then submit to create user, owner, and site together.
- **Overview (`/owner`):** Switch between sites, inspect `<HomeScene />`, view monthly earnings, 30-day energy delivered, 6-month earnings bar chart, recent dispatches, and pending payments.
- **Sites (`/owner/sites`):** Add residential or commercial sites; remove any empty site (as long as at least one site remains).
- **Devices (`/owner/devices`, `/owner/devices/new`):** Register a Battery, Solar array, or EV charger; filter by status; click a row to view specs, readings chart/table, and verification notes; toggle approved devices Online/Offline; or permanently Retire a device.
- **Dispatches (`/owner/dispatches`):** Filter by 7 days, 30 days, or All to compare commanded target kW vs. delivered kWh and clearing pool price.
- **Payments (`/owner/payments`):** Review paid and pending totals and click **Trace** on any payment to inspect the exact device readings and pool price calculation.
- **Profile (`/profile`):** Edit name/email, add or remove phone numbers, switch payout method, or deactivate the account (requires typing `DEACTIVATE`).

**Operator Interface (`/login/operator`):**
- **Overview (`/operator`):** Inspect waiting verifications, total online capacity, current interval, pending payouts, and capacity by portfolio.
- **Verify (`/operator/verifications`):** Select a pending or rejected device, check same-owner duplicate-model warnings and history, and click **Approve** or **Reject** (note required when rejecting).
- **Portfolios (`/operator/portfolios`):** Create, rename, or delete unused portfolios; open **Manage** to view enrolled devices, inspect any device's enrollment history, remove a device, or enroll/move approved devices with a chosen revenue share %.
- **Intervals (`/operator/intervals`):** Click **New interval** to open a non-overlapping 1-hour window. Select an interval to step through `Upcoming -> Active -> Cleared -> Settled`: click **Prepare offer**, edit offer price while upcoming, click **Dispatch portfolio**, click **Simulate readings**, enter the AESO clearing pool price to clear, and click **Settle interval** after reviewing the payment preview.
- **Payouts (`/operator/payments`):** Filter by Pending/Paid/Failed/All and click **Pay all pending** (or mark individual payments paid).
- **Reports (`/operator/reports`):** Filter by 7 days, 30 days, or All time to inspect online capacity, delivered vs. offered energy, daily delivered kWh bar chart, capacity by device type bar, revenue vs. GridPool fee table, dispatch history table, and click **Export CSV**.
- **Operators (`/operator/users`):** Add staff accounts and switch operators between `View only` and `Full access`.

---

## 6. References

1. Alberta Electric System Operator (AESO). *Guide to Understanding Alberta's Electricity Market*. https://www.aeso.ca
2. PowerFlex. *What Is a Virtual Power Plant?* https://www.powerflex.com
3. Solar Builder Canada. *Inside Canada's First True VPP Market: Alberta's Energy Arbitrage Experiment*. October 2025.
4. SustainableBiz Canada. *Solartility to Launch Alberta's First Virtual Power Plant*.
5. EPCOR. *Canada's First Energy Storage-based Virtual Power Plant (Blatchford)*. https://www.epcor.com
6. Elmasri, R., and Navathe, S. B. *Fundamentals of Database Systems* (7th ed.). Pearson.
7. PostgreSQL Global Development Group. *PostgreSQL 16 Documentation*. https://www.postgresql.org/docs/16/
8. FastAPI Documentation. https://fastapi.tiangolo.com/
9. Psycopg 3 Documentation. https://www.psycopg.org/psycopg3/docs/
10. React 19 and Tailwind CSS 4 Documentation. https://react.dev/ and https://tailwindcss.com/
