# GridPool: A Virtual Power Plant Management System

CPSC 471 Final Report

Group 26: T04
Kevin Hu, UCID: 30242518
Evan Poulson, UCID: 30208763
Department of Computer Science, University of Calgary
December 2026

---

## Abstract

Home batteries, rooftop solar arrays, and electric vehicle chargers are becoming common across Alberta, but an individual home device is far too small to participate directly in the wholesale electricity market run by the Alberta Electric System Operator (AESO). Existing virtual power plants (VPPs) solve this by pooling many small devices together, though they run inside closed, proprietary software where enrollment records, dispatch instructions, and payout math cannot be inspected by smaller operators or by the device owners themselves.

GridPool is a mobile-friendly web application backed by a PostgreSQL 16 relational database that runs a VPP from onboarding through settlement in one transparent system. Device owners register their sites and hardware, operators verify devices against nameplate records and group them into portfolios, and the database handles capacity aggregation, dispatch instructions, telemetry validation, and proportional revenue settlement. The schema contains 18 normalized tables, 3 views, 5 trigger functions, 3 PL/pgSQL stored procedures (prepare_offer, dispatch_portfolio, and settle_interval), and 12 explicit indexes. A FastAPI backend runs parameterized SQL directly over 45 REST endpoints, paired with a React web interface built around click and selection controls. Every owner payout is stored permanently and can be traced back to the readings, revenue share percentage, and clearing pool price that produced it.

---

## 1. Introduction

### 1.1 Problem Definition

For most of the last century, electricity has come from a small number of large power plants, and wholesale electricity markets were built around them [1]. Minimum offer sizes sit well beyond what any single house can provide. Over the past twenty years, cheaper solar panels, home batteries, and bidirectional EV chargers have put real generation and storage capacity inside ordinary homes and small businesses. Still, a single 11.5 kW home battery has no way to trade in the wholesale market on its own.

A virtual power plant closes that gap by connecting hundreds or thousands of distributed devices through software and offering their combined capacity into the grid as one resource [2]. Alberta is a practical setting for this model because it runs a deregulated, energy-only wholesale market where aggregated residential resources can participate directly, as seen in early deployments like Solartility in Calgary [3, 4] and EPCOR's Blatchford storage project in Edmonton [5].

There is a relational data problem underneath the electrical side. Once a pool of homes earns wholesale revenue together during an hourly interval, the operator has to verify that each device is genuine and not registered twice, track which portfolio each device belonged to when it was dispatched, store incoming meter readings, split revenue fairly in proportion to what each device actually delivered, and keep an audit trail that proves every payout is right. Commercial platforms like Tesla, Sunrun, Leap, and Voltus keep those records inside private software that outside operators and device owners cannot inspect.

### 1.2 System Overview

GridPool is a database-first VPP management system built with PostgreSQL 16, Python (FastAPI and psycopg), and React (Vite, TypeScript, and Tailwind CSS). Instead of treating the database as passive storage, GridPool puts its core operational rules inside PostgreSQL views, triggers, and stored procedures.

Owners sign up with their first site and register batteries, solar arrays, or EV chargers. Operators review pending devices against nameplate details (with automatic warnings when the same owner already has another device of the same model) and record each approval or rejection in DEVICE_VERIFICATION. Once a device is approved, an operator can enroll it in a portfolio with an agreed revenue share percentage and later move it between portfolios without losing old enrollment history.

For each hourly dispatch interval, stored procedures sum exportable online capacity (PORTFOLIO_CAPACITY and prepare_offer) and issue dispatch instructions to online devices (dispatch_portfolio). At the end of the hour, device readings are recorded in READING and validated against the interval's start and end times. Once the AESO clearing pool price ($/MWh) is entered, settle_interval creates one SETTLEMENT per offered portfolio and one PAYMENT per earning owner. Any owner can open any payment in the web app and trace it straight back to the readings, revenue share, and pool price behind it.

---

## 2. Project Design

### 2.1 System Users and How They Interact

GridPool has two types of end users, both modeled as disjoint, total specializations of USER (stored as APP_USER in PostgreSQL), plus a telemetry source representing the hardware devices.

#### Owners

An owner is a homeowner or small commercial property owner who contributes energy devices to the VPP.

- Sign up through the owner registration page, which creates their APP_USER row, OWNER row, and first SITE row inside one transaction.
- Add additional residential or commercial sites, and remove an empty site as long as they still have at least one site on file.
- Register devices (a battery, solar array, or EV charger) at any of their sites. New devices start offline and wait for operator verification.
- Check whether each device is pending, approved, or rejected, and read any notes the operator left during verification.
- Switch approved devices between online and offline, or permanently retire a device they no longer use. Retiring a device closes any open enrollment while keeping all past readings and payments intact.
- View incoming telemetry readings, dispatch history (what each device was instructed to do versus what it delivered), lifetime earnings from OWNER_EARNINGS, individual payments, and the per-payment audit trace showing the exact payout formula.
- Update their name, email, phone numbers (USER_PHONE), and preferred payout method (direct deposit, e-transfer, or cheque), or deactivate their account without erasing history.

#### Operators

An operator is a staff member of the aggregator who manages the fleet and runs the market cycle. Operator permissions are controlled by Access_level in the OPERATOR table:

- Full access (full) operators can perform all operational tasks. They approve or reject devices in the verification queue, create and rename portfolios, delete unused portfolios, enroll or move approved devices across portfolios, open non-overlapping dispatch intervals, prepare and edit offers, dispatch portfolios, simulate hour-ending telemetry readings, record clearing pool prices, run interval settlement, mark pending owner payments as paid, and add or update other operator accounts.
- View-only (view_only) operators have read-only access for analysis and auditing. They can inspect the overview dashboard, verification queue, portfolios, intervals, payouts, staff directory, and all fleet, dispatch, and revenue reports (including CSV export). Every write control is hidden in the interface, and the backend rejects any write request from a view-only account with HTTP 403.

#### Device Telemetry Source

Hardware devices are not interactive end users, but every dispatched device produces hour-ending READING records (Power_kW and Energy_kWh) tied to a DISPATCH_INTERVAL. Because the project runs without physical home hardware, GridPool includes an operator-triggered telemetry simulator that generates realistic hour-ending readings (including zero output from solar arrays after dark and updated battery State_of_charge values) and inserts them through the same database triggers that real hardware readings would pass through.

#### End-to-End Interaction Cycle

1. An owner registers a new device at one of their sites. It starts offline and pending verification.
2. A full-access operator reviews the device (checking for same-owner duplicate-model warnings) and records an approved or rejected decision with notes in DEVICE_VERIFICATION. The owner sees the decision immediately.
3. Once approved, the owner switches the device online and the operator enrolls it in a portfolio with a Revenue_share_pct. A database trigger blocks enrollment for unapproved or retired devices.
4. For an upcoming interval, the operator runs prepare_offer and dispatch_portfolio. The owner can view the resulting dispatch instruction (discharge or curtail) on their dispatches page.
5. At the end of the hour, readings are inserted into READING (checked by trigger against the interval bounds) and battery charge levels are updated.
6. The operator enters the cleared AESO pool price, checks the settlement preview, and runs settle_interval, which writes permanent SETTLEMENT and PAYMENT rows.
7. The operator marks pending payments as paid. The owner sees the payment and can open its audit trace to verify the exact readings, revenue share, and pool price.
8. If the owner later retires the device or deactivates their account, the device is marked retired, its open ENROLLMENT is closed with Ended_at, portfolio capacity updates right away, and all historical readings and payments stay preserved.

### 2.2 Extended Entity-Relationship Diagram (EERD)

Figure 1 shows the updated EERD in Chen / Elmasri-Navathe notation. Entities and relationships added or changed since Progress Report 1 are shaded in green, and every change is explained in the table following the diagram.

![GridPool Updated EERD](diagrams/eerd.svg)

#### Changes Made Since Progress Reports 1 to 3

| Change | When | Why |
| :--- | :--- | :--- |
| Added DEVICE_VERIFICATION entity with HAS_VERIFICATION and PERFORMED_BY relationships | Report 3 (TA feedback) | Prevents unverified or duplicate hardware from joining a portfolio and keeps every approval and rejection with operator notes. |
| Enforced uppercase, no-spaces, non-empty Serial_number in DEVICE | Report 3 and implementation | Stops the same physical serial from being entered twice with different casing or spacing. |
| Changed ENROLLED_IN (N:1 relationship) into strong entity ENROLLMENT with Enrollment_ID, Enrolled_at, and Ended_at (TIMESTAMPTZ) | Implementation (extends Report 3) | Report 3's composite key (Serial_number, Enroll_date) breaks if a device moves portfolios twice on the same day. A surrogate primary key, timestamps, and a partial unique index on Ended_at IS NULL keep full history and allow rejoining a prior portfolio while still enforcing one active portfolio at a time. |
| Added Password_hash, Account_status, and unique Email to USER (APP_USER); renamed INTERVAL to DISPATCH_INTERVAL | Report 3 | Required for login, soft account deactivation without losing history, and avoiding PostgreSQL reserved words. |
| Matched DELIVERED_ENERGY enrollments against Reading_time | Implementation | Fixes same-hour enrollment and settlement edge cases and removes an unnecessary join to DISPATCH_INTERVAL. |
| Excluded non-bidirectional EV chargers from PORTFOLIO_CAPACITY | Implementation | Matches dispatch_portfolio, which gives non-bidirectional chargers Command = curtail and Target_kW = 0. |
| Blocked enrolling retired devices, blocked going online before approval, and blocked overlapping intervals | Implementation | Keeps unverified or retired hardware out of live offers and enforces Report 1 Assumption 28 at the API layer. |
| Removed cascading deletes; used ON DELETE RESTRICT plus keep_history() trigger on 15 tables | Report 3 | Protects operational and financial history. Accounts deactivate and devices retire instead of being deleted. |

#### Summary of Entities and Relationships

The conceptual model has 15 entities, 2 disjoint total specializations, and 15 binary relationships (20 relationships/specializations in total):

- Entities (15): USER (User_ID), OPERATOR, OWNER, SITE (Site_ID), DEVICE (Serial_number), BATTERY, SOLAR_ARRAY, EV_CHARGER, DEVICE_VERIFICATION (Verification_ID), PORTFOLIO (Portfolio_ID), ENROLLMENT (Enrollment_ID), INTERVAL (Interval_ID), weak entity READING (owner DEVICE, partial key Reading_time), SETTLEMENT (Settlement_ID), and PAYMENT (Payment_ID).
- Specializations (2 disjoint, total): USER into OPERATOR and OWNER; DEVICE into BATTERY, SOLAR_ARRAY, and EV_CHARGER.
- Relationships (15): OWNS (1:N, both total), INSTALLED_AT (1:N, DEVICE total), HAS_VERIFICATION (1:N, DEVICE_VERIFICATION total), PERFORMED_BY (1:N, DEVICE_VERIFICATION total), MANAGES (1:N, PORTFOLIO total), HAS_ENROLLMENT (1:N, ENROLLMENT total), IN_PORTFOLIO (1:N, ENROLLMENT total), OFFERS (M:N with Offered_kW and Offer_price), DISPATCHED (M:N with Target_kW and Command), identifying RECORDS (1:N, READING total), DURING (1:N, READING total), SETTLES (1:N, SETTLEMENT total), FOR_INTERVAL (1:N, SETTLEMENT total), INCLUDES (1:N, PAYMENT total), and PAID_TO (1:N, PAYMENT total).

#### Revised Key Assumptions

- GridPool is run by a single aggregator; AESO and payment/banking providers are external. Money is in CAD, power is in kW, energy is in kWh, and prices are in $/MWh.
- Every owner owns at least one site (created during signup and protected when deleting sites), and every site belongs to one owner.
- Every device belongs to one site, belongs to exactly one hardware subtype, starts offline, and must have its latest DEVICE_VERIFICATION result equal to approved before going online or joining a portfolio.
- Each dispatch interval is a non-overlapping block of time (one hour by default). A portfolio makes at most one offer per interval, and a device gets at most one dispatch instruction per interval.
- Settlement pays only for positive net exported Energy_kWh from dispatched devices. Charge and curtail instructions support grid operations without direct export payouts.

---

## 3. Implementation

### 3.1 Logical Relational Model

Figure 2 shows the complete 18-table logical relational schema implemented in PostgreSQL 16, including primary keys (underlined), unique constraints (UK), foreign key targets (FK), and supporting database objects. Tables added or modified since Progress Report 2 have green headers.

![GridPool Logical Relational Model](diagrams/relational-model.svg)

#### EER-to-Relational Mapping (Elmasri and Navathe Algorithm)

We converted the EERD into the 18-table relational schema following the standard 9-step algorithm in Elmasri and Navathe [6]:

1. Step 1 (Regular / Strong Entities): Created one table for each strong entity with its simple attributes and primary key: APP_USER, SITE, DEVICE, DEVICE_VERIFICATION, PORTFOLIO, ENROLLMENT, DISPATCH_INTERVAL, SETTLEMENT, and PAYMENT. Composite attributes (Name and Address) were flattened into First_name, Last_name, Street, City, and Postal_code. The derived attribute Total_capacity_kW was left out as a stored column and implemented as the PORTFOLIO_CAPACITY view.
2. Step 2 (Weak Entities): Created READING with its own attributes (Reading_time, Power_kW, Energy_kWh) plus the owner entity's key (Serial_number referencing DEVICE), using composite primary key (Serial_number, Reading_time).
3. Step 3 (Binary 1:1 Relationships): There are no 1:1 relationships in the model.
4. Step 4 (Binary 1:N Relationships): Placed the 1-side key as a foreign key on the N-side table: Owner_ID on SITE, Site_ID on DEVICE, Serial_number and Operator_ID on DEVICE_VERIFICATION, Operator_ID on PORTFOLIO, Serial_number and Portfolio_ID on ENROLLMENT, Interval_ID on READING, Portfolio_ID and Interval_ID on SETTLEMENT (with UNIQUE (Portfolio_ID, Interval_ID)), and Settlement_ID and Owner_ID on PAYMENT (with UNIQUE (Settlement_ID, Owner_ID)).
5. Step 5 (Binary M:N Relationships): Created junction tables OFFERS (Portfolio_ID, Interval_ID, Offered_kW, Offer_price) and DISPATCHED (Serial_number, Interval_ID, Target_kW, Command), each with a composite primary key referencing both participating tables.
6. Step 6 (Multivalued Attributes): Created USER_PHONE (User_ID, Phone_number) with composite primary key (User_ID, Phone_number) and foreign key User_ID referencing APP_USER(User_ID).
7. Step 7 (N-ary Relationships): Not needed because SETTLEMENT is modeled as a strong entity connecting portfolio, interval, and payments.
8. Step 8 (Specialization / Generalization, Option 8A): Used superclass plus subclass tables for both APP_USER (OPERATOR, OWNER) and DEVICE (BATTERY, SOLAR_ARRAY, EV_CHARGER). Option 8A avoids sparse NULL columns while keeping shared foreign keys on User_ID and Serial_number. Disjointness is enforced by BEFORE INSERT triggers (check_user_role and check_device_type), and totality is enforced inside backend transactions so a superclass row is never created without its subclass row.
9. Step 9 (Shared Subclasses / Categories): Not needed in this domain.

#### Significant Design Decisions

Several practical adjustments were made during conversion and implementation:

- Promoting ENROLLED_IN to ENROLLMENT: In Report 3 we added an end date so old enrollments would not be overwritten when a device moved portfolios, using (Serial_number, Enroll_date) as the key. During implementation we found that key breaks if a device moves portfolios twice on the same day. Switching to a surrogate key Enrollment_ID, TIMESTAMPTZ columns (Enrolled_at and Ended_at), and a partial unique index (CREATE UNIQUE INDEX one_open_enrollment ON ENROLLMENT (Serial_number) WHERE Ended_at IS NULL) keeps full history, allows a device to rejoin an earlier portfolio, and guarantees at most one open enrollment per device.
- Preserving audit history: Every foreign key uses ON DELETE RESTRICT, and the keep_history() trigger blocks DELETE on 15 of the 18 tables (leaving only USER_PHONE, empty SITE rows, and unused PORTFOLIO rows deletable). SETTLEMENT.Total_revenue and PAYMENT.Amount are stored permanently at settlement time rather than derived later so historical payouts never shift if a device later changes portfolios or revenue share.
- Keeping DURING (READING.Interval_ID): Even though an interval can be derived from timestamps, READING is the highest-volume table and settlement always groups readings by Interval_ID. Storing the foreign key with an index (idx_reading_interval) and checking (Start_time, End_time] in a trigger keeps settlement and payment traces fast.
- Indexing and query tuning: PostgreSQL does not automatically index foreign keys. We added 12 explicit B-tree and partial indexes across foreign keys and hot lookup paths (including idx_verification_latest, idx_enrollment_active_portfolio, idx_reading_interval, and idx_payment_owner) and used LEFT JOIN LATERAL for latest-verification and dispatch-history queries. Under an EXPLAIN (ANALYZE, BUFFERS) test with 1,000 devices, 50,000 readings, and 15,000+ payments, latest verification lookup runs in 0.01 ms, DELIVERED_ENERGY per interval in 0.09 ms, payment trace in 0.07 ms, and PORTFOLIO_CAPACITY in 0.83 ms.

### 3.2 DBMS Choice and Application Architecture

We chose PostgreSQL 16 (running in Docker with its timezone locked to America/Edmonton) [7]. It supports full ACID transactions for multi-table writes, native PL/pgSQL stored procedures (CALL) and row-level triggers, partial unique indexes (used for one_open_enrollment), exact fixed-point NUMERIC arithmetic for dollars, kW, and kWh, and the pgcrypto extension for real bcrypt password hashes in our seed data.

The backend is built with Python 3, FastAPI, and psycopg (v3) [8, 9]. We chose raw parameterized SQL instead of an ORM so that every view, trigger, explicit transaction (with conn.transaction()), and stored procedure call stays visible and easy to audit. A central error handler converts PostgreSQL UniqueViolation, ForeignKeyViolation, CheckViolation, and RaiseException errors into readable HTTP 400 and 409 messages. Authentication uses bcrypt password hashing and signed HTTP-only JWT cookies with role guards for owners, operators, and full-access operators.

The frontend is built with React 19, Vite, TypeScript, and Tailwind CSS 4 [10]. All charts and the home device illustration on the owner dashboard are written as plain inline SVG with no external charting package.

### 3.3 Core SQL Objects and Implemented Transactions

#### Views (db/schema.sql)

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
```

```sql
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
```

```sql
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

#### Stored Procedures (db/schema.sql)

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
```

```sql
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
```

```sql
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

#### Triggers (db/schema.sql)

- check_user_role() on OPERATOR and OWNER: stops a User_ID from being inserted into both role tables.
- check_device_type() on BATTERY, SOLAR_ARRAY, and EV_CHARGER: stops a serial number from having more than one device subtype.
- check_device_enrollable() on ENROLLMENT: blocks enrollment unless the device is not retired and its latest DEVICE_VERIFICATION row (ordered by Verified_on DESC, Verification_ID DESC) has Result = approved.
- check_reading_interval() on READING: requires Reading_time > Start_time and Reading_time <= End_time for the referenced interval.
- keep_history() on 15 tables (everything except USER_PHONE, SITE, and PORTFOLIO): raises an exception on any DELETE statement.

#### Application Transactions (SQL Examples)

```sql
-- 1. Owner signup (POST /api/auth/owner/signup)
BEGIN;
INSERT INTO app_user (email, password_hash, first_name, last_name)
VALUES ($1, $2, $3, $4) RETURNING user_id;
INSERT INTO owner (user_id, payout_method) VALUES ($user_id, $5);
INSERT INTO site (site_type, street, city, postal_code, owner_id)
VALUES ($6, $7, $8, $9, $user_id);
COMMIT;
```

```sql
-- 2. Register device (POST /api/owner/devices)
BEGIN;
INSERT INTO device (serial_number, manufacturer, model, rated_power_kw, install_date, status, site_id)
VALUES ($1, $2, $3, $4, $5, 'offline', $6);
INSERT INTO battery (serial_number, energy_capacity_kwh, state_of_charge)
VALUES ($1, $7, $8); -- or solar_array / ev_charger
COMMIT;
```

```sql
-- 3. Move device between portfolios (POST /api/operator/enrollments/move)
BEGIN;
UPDATE enrollment SET ended_at = CURRENT_TIMESTAMP
WHERE serial_number = $1 AND ended_at IS NULL;
INSERT INTO enrollment (serial_number, portfolio_id, revenue_share_pct)
VALUES ($1, $2, $3);
COMMIT;
```

```sql
-- 4. Retire device (POST /api/owner/devices/{serial}/retire)
BEGIN;
UPDATE device SET status = 'retired' WHERE serial_number = $1;
UPDATE enrollment SET ended_at = CURRENT_TIMESTAMP
WHERE serial_number = $1 AND ended_at IS NULL;
COMMIT;
```

```sql
-- 5. Deactivate owner account (POST /api/me/deactivate)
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
-- 6. Owner payment audit trace (GET /api/owner/payments/{payment_id}/trace)
SELECT de.serial_number, d.manufacturer, d.model, de.energy_kwh, de.revenue_share_pct,
       de.energy_kwh / 1000 * $pool_price * de.revenue_share_pct / 100 AS amount
FROM delivered_energy de
JOIN device d ON d.serial_number = de.serial_number
WHERE de.interval_id = $interval_id AND de.portfolio_id = $portfolio_id AND de.owner_id = $user_id
ORDER BY de.serial_number;
```

```sql
-- 7. Operator dispatch history report (GET /api/operator/reports/dispatch-history)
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
| Health & Auth (10) | GET /api/health, POST /api/auth/owner/signup, POST /api/auth/owner/login, POST /api/auth/operator/login, POST /api/auth/logout, GET /api/me, PATCH /api/me, POST /api/me/phones, DELETE /api/me/phones/{phone}, POST /api/me/deactivate |
| Owner (12) | PATCH /api/owner/payout-method, GET/POST /api/owner/sites, DELETE /api/owner/sites/{site_id}, GET/POST /api/owner/devices, PATCH /api/owner/devices/{serial}/status, POST /api/owner/devices/{serial}/retire, GET /api/owner/devices/{serial}/readings, GET /api/owner/dispatches, GET /api/owner/payments, GET /api/owner/payments/{id}/trace |
| Operator Verification (3) | GET /api/operator/verifications/queue, POST /api/operator/verifications, GET /api/operator/devices/{serial}/verifications |
| Operator Portfolios (9) | GET/POST /api/operator/portfolios, PATCH/DELETE /api/operator/portfolios/{id}, GET /api/operator/devices/enrollable, POST /api/operator/enrollments, POST /api/operator/enrollments/move, POST /api/operator/enrollments/{id}/end, GET /api/operator/devices/{serial}/enrollments |
| Operator Intervals & Payouts (11) | GET/POST /api/operator/intervals, GET /api/operator/intervals/{id}, POST /api/operator/intervals/{id}/offers, PATCH /api/operator/intervals/{id}/offers/{pid}, POST /api/operator/intervals/{id}/dispatch/{pid}, POST /api/operator/intervals/{id}/simulate-readings, POST /api/operator/intervals/{id}/clear, POST /api/operator/intervals/{id}/settle, GET /api/operator/payments, POST /api/operator/payments/pay-pending |
| Operator Reports & Staff (7) | GET /api/operator/reports/overview, GET /api/operator/reports/capacity, GET /api/operator/reports/dispatch-history, GET /api/operator/reports/revenue, GET/POST /api/operator/users, PATCH /api/operator/users/{id}/access |

---

## 4. Visual Interface and Usability

We designed the web interface around clean flat surfaces, one green accent color, full light and dark theme support (saved in localStorage), and minimal typing.

Wherever possible, users interact by clicking or tapping rather than typing. Site types (Residential or Commercial), payout methods (e-Transfer, Direct deposit, or Cheque), status filters, date ranges, and device categories all use segmented controls or selection cards. Core market actions like Prepare offer, Dispatch portfolio, Simulate readings, Settle interval, and Pay all pending run with a single button click and show confirmation dialogs before committing.

The layout adapts across three screen widths. Desktop screens (1024px and wider) display a 248px sidebar and open detail panels side-by-side next to data tables. Tablets (768px to 1023px) collapse the sidebar into a 72px icon rail with labels. Phones (below 768px) switch to a top header and a 5-tab bottom bar (with a More drawer for extra routes), turn every table into stacked cards, and open detail panels (device detail, payment trace, verification review, portfolio management, and interval control) as full pages with back navigation.

Interactive controls use at least 44x44px tap targets, form inputs use 16px text to prevent automatic mobile zoom, and status pills always pair color with text so status does not rely on color alone. Destructive or financial actions (Retire device, Move device, Settle interval, Pay all pending, Deactivate account) open a confirmation sheet explaining the exact impact before executing. When PostgreSQL rejects an action through a constraint or trigger, the API returns a clear message that displays in an error banner.

On the Owner Overview page, an inline SVG house graphic (HomeScene) draws only the non-retired devices registered at the selected site: rooftop solar panels when a solar array exists, a wall battery filled to its current State_of_charge, and an EV charger with a car when a charger is installed, along with animated grid export lines whenever a device is actively dispatched.

---

## 5. Quick User Guide

### 5.1 Running GridPool Locally

1. Start PostgreSQL 16 (with OrbStack or Docker Desktop running):

```bash
cp .env.example .env
docker compose up -d
```

Docker automatically runs db/schema.sql and db/seed.sql on first startup. To wipe and re-seed the database at any time, run:

```bash
docker compose down -v && docker compose up -d
```

2. Start the FastAPI backend:

```bash
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

3. Start the React frontend:

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173 in a browser. Interactive Swagger API docs are available at http://localhost:8000/docs.

### 5.2 Seeded Demo Accounts (Password: password123)

| Role | Email | Notes |
| :--- | :--- | :--- |
| Operator (full) | priya.sandhu@example.com | Full access; manages Calgary North and Airdrie Pilot |
| Operator (full) | marcus.olsen@example.com | Full access; manages Calgary South |
| Operator (view-only) | hannah.becker@example.com | Read-only analyst; write controls hidden and blocked with HTTP 403 |
| Owner | daniel.okafor@example.com | 1 site; Tesla Powerwall 3 and Canadian Solar array |
| Owner | mei.tanaka@example.com | 1 site; Enphase battery and bidirectional Wallbox EV charger |
| Owner | sofia.rossi@example.com | 2 sites; solar array, Powerwall, and a rejected duplicate serial |
| Owner | liam.carter@example.com | 1 site; non-bidirectional EV charger and a pending battery |

### 5.3 Walkthrough of Web Interface Functionalities

#### Owner Side (/login/owner or /signup/owner)

- Sign Up (/signup/owner): Enter contact details, pick a payout method, and fill in your first site address. Submitting creates your user account, owner record, and first site together.
- Overview (/owner): Switch between sites, check the HomeScene status illustration, and view monthly earnings, 30-day delivered energy, a 6-month earnings chart, recent dispatches, and pending payments.
- Sites (/owner/sites): Add new residential or commercial sites, or remove an empty site (the last remaining site cannot be removed).
- Devices (/owner/devices and /owner/devices/new): Register a battery, solar array, or EV charger; filter by status; click a device to view its specs, readings chart and table, and verification notes; toggle approved devices between Online and Offline; or permanently Retire a device.
- Dispatches (/owner/dispatches): Filter by 7 days, 30 days, or All to compare each commanded target (kW) against delivered energy (kWh) and clearing pool price.
- Payments (/owner/payments): View paid and pending totals and click Trace on any payment to inspect the exact device readings, revenue share, and pool price behind the payout.
- Profile (/profile): Edit your name or email, add or remove phone numbers, change payout method, or deactivate your account (requires typing DEACTIVATE to confirm).

#### Operator Side (/login/operator)

- Overview (/operator): View counts for pending verifications, total online exportable capacity, current interval status, pending payouts, and capacity broken down by portfolio.
- Verify (/operator/verifications): Select a pending or rejected device, check any same-owner duplicate-model warnings and past verification notes, and click Approve or Reject (a note is required when rejecting).
- Portfolios (/operator/portfolios): Create, rename, or delete unused portfolios. Click Manage on any portfolio to inspect enrolled devices, view any device's full enrollment history, remove a device, or enroll/move approved devices with a chosen revenue share percentage.
- Intervals (/operator/intervals): Click New interval to open a non-overlapping 1-hour window. Select an interval to step through Upcoming, Active, Cleared, and Settled: click Prepare offer, edit an offer price while upcoming, click Dispatch portfolio, click Simulate readings, enter the AESO clearing pool price to clear the interval, and click Settle interval after reviewing the payment preview.
- Payouts (/operator/payments): Filter payments by Pending, Paid, Failed, or All, and click Pay all pending (or mark individual payments as paid).
- Reports (/operator/reports): Filter by 7 days, 30 days, or All time to inspect online capacity, offered versus delivered energy, daily delivered kWh chart, capacity by device type, revenue versus GridPool fee table, and dispatch history table, or click Export CSV.
- Operators (/operator/users): Add new operator accounts and switch staff between View only and Full access.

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
