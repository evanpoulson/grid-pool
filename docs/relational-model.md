# GridPool: Logical Relational Model

Full 18-table PostgreSQL 16 schema, including constraints, views, triggers, stored procedures, and indexes.

## Relations (18 Tables)

All foreign keys use `ON DELETE RESTRICT`.

1. **APP_USER** (`User_ID` PK, `Email` UNIQUE, `Password_hash`, `First_name`, `Last_name`, `Account_status`)
   - `Account_status IN ('active', 'deactivated')`, default `'active'`
2. **USER_PHONE** (`User_ID` PK/FK -> `APP_USER.User_ID`, `Phone_number` PK)
3. **OPERATOR** (`User_ID` PK/FK -> `APP_USER.User_ID`, `Access_level`, `Job_title`)
   - `Access_level IN ('view_only', 'full')`, default `'view_only'`
4. **OWNER** (`User_ID` PK/FK -> `APP_USER.User_ID`, `Join_date`, `Payout_method`)
   - `Payout_method IN ('direct_deposit', 'e_transfer', 'cheque')`
5. **SITE** (`Site_ID` PK, `Site_type`, `Street`, `City`, `Postal_code`, `Owner_ID` FK -> `OWNER.User_ID`)
   - `Site_type IN ('residential', 'commercial')`
6. **DEVICE** (`Serial_number` PK, `Manufacturer`, `Model`, `Rated_power_kW`, `Install_date`, `Status`, `Site_ID` FK -> `SITE.Site_ID`)
   - `Rated_power_kW > 0`
   - `Status IN ('online', 'offline', 'retired')`, default `'offline'`
   - `LENGTH(Serial_number) > 0 AND Serial_number = UPPER(REGEXP_REPLACE(Serial_number, '\s+', '', 'g'))`
7. **BATTERY** (`Serial_number` PK/FK -> `DEVICE.Serial_number`, `Energy_capacity_kWh`, `State_of_charge`)
   - `Energy_capacity_kWh > 0`, `State_of_charge BETWEEN 0 AND 100`
8. **SOLAR_ARRAY** (`Serial_number` PK/FK -> `DEVICE.Serial_number`, `Panel_count`, `Peak_output_kW`)
   - `Panel_count > 0`, `Peak_output_kW > 0`
9. **EV_CHARGER** (`Serial_number` PK/FK -> `DEVICE.Serial_number`, `Max_charge_kW`, `Is_bidirectional`)
   - `Max_charge_kW > 0`, `Is_bidirectional` default `FALSE`
10. **DEVICE_VERIFICATION** (`Verification_ID` PK, `Serial_number` FK -> `DEVICE.Serial_number`, `Operator_ID` FK -> `OPERATOR.User_ID`, `Verified_on`, `Result`, `Notes`)
    - `Result IN ('approved', 'rejected')`
11. **PORTFOLIO** (`Portfolio_ID` PK, `Portfolio_name` UNIQUE, `Created_date`, `Operator_ID` FK -> `OPERATOR.User_ID`)
12. **ENROLLMENT** (`Enrollment_ID` PK, `Serial_number` FK -> `DEVICE.Serial_number`, `Portfolio_ID` FK -> `PORTFOLIO.Portfolio_ID`, `Enrolled_at`, `Ended_at`, `Revenue_share_pct`)
    - `Revenue_share_pct BETWEEN 0 AND 100`
    - `Ended_at IS NULL OR Ended_at >= Enrolled_at`
    - Partial unique index: `UNIQUE (Serial_number) WHERE Ended_at IS NULL`
13. **DISPATCH_INTERVAL** (`Interval_ID` PK, `Start_time` UNIQUE, `End_time`, `Pool_price`, `Status`)
    - `End_time > Start_time`, `Pool_price >= 0`
    - `Status IN ('upcoming', 'active', 'cleared', 'settled')`, default `'upcoming'`
    - `Status IN ('upcoming', 'active') OR Pool_price IS NOT NULL`
    - Non-overlapping windows (`start_time < new_end AND end_time > new_start`) are checked before insert in the backend
14. **OFFERS** (`Portfolio_ID` PK/FK -> `PORTFOLIO.Portfolio_ID`, `Interval_ID` PK/FK -> `DISPATCH_INTERVAL.Interval_ID`, `Offered_kW`, `Offer_price`)
    - `Offered_kW > 0`, `Offer_price >= 0`
15. **DISPATCHED** (`Serial_number` PK/FK -> `DEVICE.Serial_number`, `Interval_ID` PK/FK -> `DISPATCH_INTERVAL.Interval_ID`, `Target_kW`, `Command`)
    - `Target_kW >= 0`, `Command IN ('charge', 'discharge', 'curtail')`
16. **READING** (`Serial_number` PK/FK -> `DEVICE.Serial_number`, `Reading_time` PK, `Power_kW`, `Energy_kWh`, `Interval_ID` FK -> `DISPATCH_INTERVAL.Interval_ID`)
17. **SETTLEMENT** (`Settlement_ID` PK, `Total_revenue`, `Settled_on`, `Portfolio_ID` FK -> `PORTFOLIO.Portfolio_ID`, `Interval_ID` FK -> `DISPATCH_INTERVAL.Interval_ID`)
    - `UNIQUE (Portfolio_ID, Interval_ID)`, `Total_revenue >= 0`
18. **PAYMENT** (`Payment_ID` PK, `Amount`, `Paid_on`, `Status`, `Settlement_ID` FK -> `SETTLEMENT.Settlement_ID`, `Owner_ID` FK -> `OWNER.User_ID`)
    - `UNIQUE (Settlement_ID, Owner_ID)`, `Amount >= 0`
    - `Status IN ('pending', 'paid', 'failed')`, default `'pending'`
    - `Status <> 'paid' OR Paid_on IS NOT NULL`

## Views (3)

| View | What it does |
| :--- | :--- |
| `PORTFOLIO_CAPACITY` | Counts online enrolled devices and sums exportable `Rated_power_kW` per portfolio (non-bidirectional EV chargers count as 0 kW export). |
| `DELIVERED_ENERGY` | Joins `READING`, `DISPATCHED`, `ENROLLMENT` (matching `Enrolled_at <= Reading_time` and `Ended_at IS NULL OR Ended_at > Reading_time`), `DEVICE`, and `SITE`. Groups net positive `Energy_kWh` per device per interval with the portfolio and `Revenue_share_pct` active at that reading time. |
| `OWNER_EARNINGS` | Summarizes payment count, total paid, and total pending per owner. |

## Triggers (5)

| Function | Runs on | What it enforces |
| :--- | :--- | :--- |
| `check_user_role()` | `BEFORE INSERT ON OPERATOR, OWNER` | A user is either an operator or an owner, never both. |
| `check_device_type()` | `BEFORE INSERT ON BATTERY, SOLAR_ARRAY, EV_CHARGER` | A device has only one hardware subtype. |
| `check_device_enrollable()` | `BEFORE INSERT ON ENROLLMENT` | Blocks enrollment if the device is `retired` or if its latest `DEVICE_VERIFICATION` (by `Verified_on DESC, Verification_ID DESC`) is not `approved`. |
| `check_reading_interval()` | `BEFORE INSERT OR UPDATE ON READING` | Checks `Reading_time > Start_time AND Reading_time <= End_time` (hour-ending). |
| `keep_history()` | `BEFORE DELETE` on 15 tables (all except `USER_PHONE`, `SITE`, `PORTFOLIO`) | Stops rows from being deleted so operational and payment history stays intact. |

Total participation (every `APP_USER` gets a role row, every `OWNER` registers a first `SITE`, every `DEVICE` gets a subtype row) is enforced in the backend using database transactions (`BEGIN ... COMMIT`).

## Stored Procedures (3)

| Procedure | Parameters | What it does |
| :--- | :--- | :--- |
| `prepare_offer` | `(p_portfolio INT, p_interval INT, p_price NUMERIC)` | Checks that the interval is `upcoming`, pulls `Total_capacity_kW` from `PORTFOLIO_CAPACITY` (must be > 0), and inserts into `OFFERS`. |
| `dispatch_portfolio` | `(p_portfolio INT, p_interval INT)` | Checks that the portfolio made an offer and the interval is `upcoming` or `active`, inserts a `DISPATCHED` row for each online enrolled device (`curtail` / `0 kW` for non-bidirectional EV chargers, `discharge` / `Rated_power_kW` for everything else), and moves the interval from `upcoming` to `active`. |
| `settle_interval` | `(p_interval INT)` | Checks that the interval is `cleared` with a non-null `Pool_price`. For each portfolio in `OFFERS`, inserts a `SETTLEMENT` row with `Total_revenue`, inserts one `PAYMENT` per owner who delivered energy (`Energy_kWh / 1000 * Pool_price * Revenue_share_pct / 100`), and sets the interval to `settled`. |

## Indexes

PostgreSQL creates indexes automatically for `PRIMARY KEY` and `UNIQUE` constraints, but not for foreign keys. We add these explicitly:

| Index | Table and Columns | Used for |
| :--- | :--- | :--- |
| `one_open_enrollment` (unique partial) | `ENROLLMENT (Serial_number) WHERE Ended_at IS NULL` | Enforces at most one open enrollment per device |
| `idx_enrollment_active_portfolio` (partial) | `ENROLLMENT (Portfolio_ID) WHERE Ended_at IS NULL` | `PORTFOLIO_CAPACITY` and `dispatch_portfolio` |
| `idx_enrollment_device_window` | `ENROLLMENT (Serial_number, Enrolled_at, Ended_at)` | `DELIVERED_ENERGY` and device enrollment history |
| `idx_verification_latest` | `DEVICE_VERIFICATION (Serial_number, Verified_on DESC, Verification_ID DESC)` | `check_device_enrollable()` trigger and latest device status queries |
| `idx_site_owner` | `SITE (Owner_ID)` | Owner-scoped device, dispatch, and site lookups |
| `idx_device_site` | `DEVICE (Site_ID)` | Site-to-device joins and `ON DELETE RESTRICT` checks on `SITE` |
| `idx_portfolio_operator` | `PORTFOLIO (Operator_ID)` | Listing portfolios by operator |
| `idx_offers_interval` | `OFFERS (Interval_ID)` | `settle_interval` loop (PK starts with `Portfolio_ID`) |
| `idx_dispatched_interval` | `DISPATCHED (Interval_ID)` | Interval dispatch lookups (PK starts with `Serial_number`) |
| `idx_reading_interval` | `READING (Interval_ID)` | Settlement queries on the highest-volume table |
| `idx_settlement_interval` | `SETTLEMENT (Interval_ID)` | Interval revenue reports (unique constraint starts with `Portfolio_ID`) |
| `idx_payment_owner` | `PAYMENT (Owner_ID)` | Owner payment history and `OWNER_EARNINGS` |
