# GridPool — Updated Logical Relational Model (RM)

This document defines the complete **18-table PostgreSQL 16 schema**, including keys, constraints, views, triggers, stored procedures, and the performance index strategy.

---

## 1. Relations (18 Tables)

> Notation: **PK** = Primary Key, **UK** = Unique Key, **FK** = Foreign Key. All foreign keys use `ON DELETE RESTRICT`.

1. **APP_USER** (`User_ID` **PK**, `Email` **UK**, `Password_hash`, `First_name`, `Last_name`, `Account_status`)
   - `Account_status IN ('active', 'deactivated')` (default `'active'`)
2. **USER_PHONE** (`User_ID` **PK, FK** → `APP_USER.User_ID`, `Phone_number` **PK**)
3. **OPERATOR** (`User_ID` **PK, FK** → `APP_USER.User_ID`, `Access_level`, `Job_title`)
   - `Access_level IN ('view_only', 'full')` (default `'view_only'`)
4. **OWNER** (`User_ID` **PK, FK** → `APP_USER.User_ID`, `Join_date`, `Payout_method`)
   - `Payout_method IN ('direct_deposit', 'e_transfer', 'cheque')`
5. **SITE** (`Site_ID` **PK**, `Site_type`, `Street`, `City`, `Postal_code`, `Owner_ID` **FK** → `OWNER.User_ID`)
   - `Site_type IN ('residential', 'commercial')`
6. **DEVICE** (`Serial_number` **PK**, `Manufacturer`, `Model`, `Rated_power_kW`, `Install_date`, `Status`, `Site_ID` **FK** → `SITE.Site_ID`)
   - `Rated_power_kW > 0`
   - `Status IN ('online', 'offline', 'retired')` (default `'offline'`)
   - `LENGTH(Serial_number) > 0 AND Serial_number = UPPER(REGEXP_REPLACE(Serial_number, '\s+', '', 'g'))`
7. **BATTERY** (`Serial_number` **PK, FK** → `DEVICE.Serial_number`, `Energy_capacity_kWh`, `State_of_charge`)
   - `Energy_capacity_kWh > 0`, `State_of_charge BETWEEN 0 AND 100`
8. **SOLAR_ARRAY** (`Serial_number` **PK, FK** → `DEVICE.Serial_number`, `Panel_count`, `Peak_output_kW`)
   - `Panel_count > 0`, `Peak_output_kW > 0`
9. **EV_CHARGER** (`Serial_number` **PK, FK** → `DEVICE.Serial_number`, `Max_charge_kW`, `Is_bidirectional`)
   - `Max_charge_kW > 0`, `Is_bidirectional` default `FALSE`
10. **DEVICE_VERIFICATION** (`Verification_ID` **PK**, `Serial_number` **FK** → `DEVICE.Serial_number`, `Operator_ID` **FK** → `OPERATOR.User_ID`, `Verified_on`, `Result`, `Notes`)
    - `Result IN ('approved', 'rejected')`
11. **PORTFOLIO** (`Portfolio_ID` **PK**, `Portfolio_name` **UK**, `Created_date`, `Operator_ID` **FK** → `OPERATOR.User_ID`)
12. **ENROLLMENT** (`Enrollment_ID` **PK**, `Serial_number` **FK** → `DEVICE.Serial_number`, `Portfolio_ID` **FK** → `PORTFOLIO.Portfolio_ID`, `Enrolled_at`, `Ended_at`, `Revenue_share_pct`)
    - `Revenue_share_pct BETWEEN 0 AND 100`
    - `Ended_at IS NULL OR Ended_at >= Enrolled_at`
    - Partial unique index: `UNIQUE (Serial_number) WHERE Ended_at IS NULL`
13. **DISPATCH_INTERVAL** (`Interval_ID` **PK**, `Start_time` **UK**, `End_time`, `Pool_price`, `Status`)
    - `End_time > Start_time`, `Pool_price >= 0`
    - `Status IN ('upcoming', 'active', 'cleared', 'settled')` (default `'upcoming'`)
    - `Status IN ('upcoming', 'active') OR Pool_price IS NOT NULL`
14. **OFFERS** (`Portfolio_ID` **PK, FK** → `PORTFOLIO.Portfolio_ID`, `Interval_ID` **PK, FK** → `DISPATCH_INTERVAL.Interval_ID`, `Offered_kW`, `Offer_price`)
    - `Offered_kW > 0`, `Offer_price >= 0`
15. **DISPATCHED** (`Serial_number` **PK, FK** → `DEVICE.Serial_number`, `Interval_ID` **PK, FK** → `DISPATCH_INTERVAL.Interval_ID`, `Target_kW`, `Command`)
    - `Target_kW >= 0`, `Command IN ('charge', 'discharge', 'curtail')`
16. **READING** (`Serial_number` **PK, FK** → `DEVICE.Serial_number`, `Reading_time` **PK**, `Power_kW`, `Energy_kWh`, `Interval_ID` **FK** → `DISPATCH_INTERVAL.Interval_ID`)
17. **SETTLEMENT** (`Settlement_ID` **PK**, `Total_revenue`, `Settled_on`, `Portfolio_ID` **FK** → `PORTFOLIO.Portfolio_ID`, `Interval_ID` **FK** → `DISPATCH_INTERVAL.Interval_ID`)
    - `UNIQUE (Portfolio_ID, Interval_ID)`, `Total_revenue >= 0`
18. **PAYMENT** (`Payment_ID` **PK**, `Amount`, `Paid_on`, `Status`, `Settlement_ID` **FK** → `SETTLEMENT.Settlement_ID`, `Owner_ID` **FK** → `OWNER.User_ID`)
    - `UNIQUE (Settlement_ID, Owner_ID)`, `Amount >= 0`
    - `Status IN ('pending', 'paid', 'failed')` (default `'pending'`)
    - `Status <> 'paid' OR Paid_on IS NOT NULL`

---

## 2. Database Views (3)

| View | Purpose | Key Logic |
| :--- | :--- | :--- |
| `PORTFOLIO_CAPACITY` | Derived `Total_capacity_kW` and `Online_devices` per portfolio | Joins `PORTFOLIO` → active `ENROLLMENT` (`Ended_at IS NULL`) → online `DEVICE` → `EV_CHARGER`; sums `Rated_power_kW` for export-capable devices (non-bidirectional EV chargers contribute `0` export kW). |
| `DELIVERED_ENERGY` | Auditable bridge between `READING` and `SETTLEMENT` / `PAYMENT` | Joins `READING`, `DISPATCHED`, `DISPATCH_INTERVAL`, `ENROLLMENT` (matching `Enrolled_at <= Start_time` and `Ended_at IS NULL OR Ended_at > Start_time`), `DEVICE`, and `SITE`; groups by `(Interval_ID, Portfolio_ID, Owner_ID, Serial_number, Revenue_share_pct)` with `HAVING SUM(Energy_kWh) > 0`. |
| `OWNER_EARNINGS` | Per-owner summary for dashboards | Aggregates `PAYMENT` counts, `Paid` total, and `Pending` total per `OWNER`. |

---

## 3. Triggers (5 Functions)

| Trigger Function | Tables | Rule Enforced |
| :--- | :--- | :--- |
| `check_user_role()` | `BEFORE INSERT ON OPERATOR, OWNER` | Enforces **disjoint** specialization (a user cannot be both an operator and an owner). |
| `check_device_type()` | `BEFORE INSERT ON BATTERY, SOLAR_ARRAY, EV_CHARGER` | Enforces **disjoint** specialization (a device has exactly one hardware subtype). |
| `check_device_enrollable()` | `BEFORE INSERT ON ENROLLMENT` | Blocks enrollment unless the device is **not retired** (`Status <> 'retired'`) AND its **latest** `DEVICE_VERIFICATION` (ordered by `Verified_on DESC, Verification_ID DESC`) has `Result = 'approved'`. |
| `check_reading_interval()` | `BEFORE INSERT OR UPDATE ON READING` | Enforces hour-ending interval membership (`Reading_time > Start_time AND Reading_time <= End_time`). |
| `keep_history()` | `BEFORE DELETE` on 15 tables (all except `USER_PHONE`, `SITE`, `PORTFOLIO`) | Preserves full operational and financial audit history; accounts deactivate and devices retire instead of being deleted. |

> **Total specialization enforcement:** Because PostgreSQL does not support subqueries in `CHECK` constraints, total participation (`APP_USER` → `OPERATOR`/`OWNER`, `OWNER` → first `SITE`, `DEVICE` → subtype) is enforced atomically inside backend database transactions (`BEGIN ... COMMIT`).

---

## 4. Stored Procedures (3)

| Procedure | Parameters | Behavior |
| :--- | :--- | :--- |
| `prepare_offer` | `(p_portfolio INT, p_interval INT, p_price NUMERIC)` | Validates interval is `'upcoming'`, reads exportable capacity from `PORTFOLIO_CAPACITY`, ensures capacity > 0, and inserts into `OFFERS`. |
| `dispatch_portfolio` | `(p_portfolio INT, p_interval INT)` | Validates an offer exists for `(p_portfolio, p_interval)` and interval is `'upcoming'` or `'active'`; inserts one `DISPATCHED` instruction per actively enrolled online device (`curtail` / `0 kW` for non-bidirectional EV chargers, `discharge` / `Rated_power_kW` for everything else), using `ON CONFLICT DO NOTHING` guard or rejecting re-dispatch cleanly, and transitions interval `'upcoming' → 'active'`. |
| `settle_interval` | `(p_interval INT)` | Validates interval is `'cleared'` with non-null `Pool_price`. For each portfolio in `OFFERS` for that interval, computes delivered energy once, inserts `SETTLEMENT (Total_revenue)`, inserts one `PAYMENT` per earning owner (`Energy_kWh / 1000 * Pool_price * Revenue_share_pct / 100`), and marks interval `'settled'`. |

---

## 5. Index Strategy (PostgreSQL 16)

PostgreSQL automatically creates B-tree indexes for `PRIMARY KEY` and `UNIQUE` constraints, but **does not** automatically index foreign keys. The following explicit indexes eliminate sequential scans across all hot queries, triggers, and joins:

| Index Name | Table & Columns | Why It Exists |
| :--- | :--- | :--- |
| `one_open_enrollment` *(unique partial)* | `ENROLLMENT (Serial_number) WHERE Ended_at IS NULL` | Enforces at most one active portfolio per device. |
| `idx_enrollment_active_portfolio` *(partial)* | `ENROLLMENT (Portfolio_ID) WHERE Ended_at IS NULL` | Speeds up `PORTFOLIO_CAPACITY` and `dispatch_portfolio`. |
| `idx_enrollment_device_window` | `ENROLLMENT (Serial_number, Enrolled_at, Ended_at)` | Speeds up historical enrollment lookup in `DELIVERED_ENERGY` and device enrollment history. |
| `idx_verification_latest` | `DEVICE_VERIFICATION (Serial_number, Verified_on DESC, Verification_ID DESC)` | Makes `check_device_enrollable()` trigger and latest-status queries an `O(log N)` index lookup instead of scan+sort. |
| `idx_site_owner` | `SITE (Owner_ID)` | Speeds up every owner-scoped query (`SITE` → `DEVICE` → `READING`/`DISPATCHED`). |
| `idx_device_site` | `DEVICE (Site_ID)` | Speeds up site-to-device joins and `ON DELETE RESTRICT` checks on `SITE`. |
| `idx_portfolio_operator` | `PORTFOLIO (Operator_ID)` | Speeds up operator portfolio listings and FK checks. |
| `idx_offers_interval` | `OFFERS (Interval_ID)` | PK starts with `Portfolio_ID`; `settle_interval` filters by `Interval_ID`. |
| `idx_dispatched_interval` | `DISPATCHED (Interval_ID)` | PK starts with `Serial_number`; `DELIVERED_ENERGY` and interval views join by `Interval_ID`. |
| `idx_reading_interval` | `READING (Interval_ID)` | `READING` is the highest-volume table; settlement always pulls readings by `Interval_ID`. |
| `idx_settlement_interval` | `SETTLEMENT (Interval_ID)` | `UNIQUE (Portfolio_ID, Interval_ID)` leads with `Portfolio_ID`; interval reports filter by `Interval_ID`. |
| `idx_payment_owner` | `PAYMENT (Owner_ID)` | Speeds up owner payment history and `OWNER_EARNINGS`. |
