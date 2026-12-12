# GridPool: Functional Design and API Routes

Updated version of Progress Report 3 with the use case diagram, end-user functionalities, operator access rules, and the complete FastAPI route list implemented in `backend/app/routers/`.

## Use Case Diagram

```mermaid
flowchart LR
    Owner(["Owner"])
    Operator(["Operator"])
    Device(["Device / Telemetry Simulator"])

    subgraph GridPool["GridPool System"]
        subgraph Shared["Both Users"]
            UC_Login["Log in (Owner or Operator page)"]
            UC_Profile["Edit profile and phone numbers"]
            UC_Deactivate["Deactivate account"]
        end

        subgraph OwnerUC["Owner"]
            UC_Signup["Sign up with first site"]
            UC_Sites["Add or remove empty sites"]
            UC_RegDev["Register device (Battery / Solar / EV)"]
            UC_TrackVer["Track verification status"]
            UC_Readings["View device readings"]
            UC_DispHist["View dispatch history"]
            UC_Payments["View payments and total earnings"]
            UC_Trace["Trace payment to readings and pool price"]
            UC_Payout["Change payout method"]
            UC_Retire["Retire device"]
        end

        subgraph OperatorUC["Operator"]
            UC_Verify["Verify device (approve or reject + notes)"]
            UC_Portfolio["Create, rename, or delete unused portfolio"]
            UC_Enroll["Enroll, move, or unenroll device (keeps history)"]
            UC_Interval["Open intervals and record pool price"]
            UC_Offer["Submit or edit offer"]
            UC_Dispatch["Dispatch portfolio"]
            UC_Settle["Settle cleared interval"]
            UC_PayOut["Pay out owners (mark paid)"]
            UC_Reports["View fleet, dispatch, and revenue reports"]
            UC_AddOp["Create operator and change access level"]
        end

        subgraph SystemUC["Database Triggers and Procedures"]
            SYS_VerCheck["Trigger: check_device_enrollable()"]
            SYS_Cap["View/Proc: PORTFOLIO_CAPACITY + prepare_offer()"]
            SYS_Disp["Proc: dispatch_portfolio()"]
            SYS_Settle["Proc: settle_interval()"]
            SYS_Reading["Trigger: check_reading_interval()"]
        end
    end

    Owner --- UC_Login
    Owner --- UC_Profile
    Owner --- UC_Deactivate
    Owner --- UC_Signup
    Owner --- UC_Sites
    Owner --- UC_RegDev
    Owner --- UC_TrackVer
    Owner --- UC_Readings
    Owner --- UC_DispHist
    Owner --- UC_Payments
    Owner --- UC_Trace
    Owner --- UC_Payout
    Owner --- UC_Retire

    Operator --- UC_Login
    Operator --- UC_Profile
    Operator --- UC_Deactivate
    Operator --- UC_Verify
    Operator --- UC_Portfolio
    Operator --- UC_Enroll
    Operator --- UC_Interval
    Operator --- UC_Offer
    Operator --- UC_Dispatch
    Operator --- UC_Settle
    Operator --- UC_PayOut
    Operator --- UC_Reports
    Operator --- UC_AddOp

    Device --- SYS_Reading

    UC_Enroll -. "include" .-> SYS_VerCheck
    UC_Offer -. "include" .-> SYS_Cap
    UC_Dispatch -. "include" .-> SYS_Disp
    UC_Settle -. "include" .-> SYS_Settle
```

## How the Two Users Interact

```mermaid
sequenceDiagram
    participant O as Owner
    participant Op as Operator (full)
    participant D as Device / Simulator
    participant DB as PostgreSQL 16

    O->>DB: 1. Register device (DEVICE + subtype)
    Op->>DB: 2. Check nameplate and approve or reject (DEVICE_VERIFICATION)
    Note over O,DB: Owner sees result and notes
    Op->>DB: 3. Enroll device in a portfolio (ENROLLMENT)
    Note over DB: Trigger checks latest verification = approved and not retired
    Op->>DB: 4. CALL prepare_offer() and CALL dispatch_portfolio()
    Note over O,DB: Owner sees what their device was told to do
    D->>DB: 5. Send interval readings (READING + BATTERY SoC)
    Note over DB: Trigger checks Reading_time is inside the interval
    Op->>DB: 6. Enter Pool_price (status=cleared) and CALL settle_interval()
    Note over DB: Creates SETTLEMENT and owner PAYMENT rows
    Op->>DB: 7. Mark pending payments as paid
    O->>DB: View payment and trace it back to readings
    O->>DB: 8. Retire device (Status=retired, closes ENROLLMENT)
```

## End-User Functionalities

### Both Users
- Log in from separate Owner and Operator login pages (requires `Account_status = 'active'` and the matching role).
- Edit profile (`Email`, `First_name`, `Last_name`) and add or remove phone numbers (`USER_PHONE`).
- Deactivate account (`Account_status = 'deactivated'`). For an owner, this also retires their devices and closes open enrollments in the same transaction.

### Owner
- Sign up as an owner with their first site created in the same transaction.
- Add more sites, or delete a site that has no devices yet (owners must keep at least one site).
- Register a device (`BATTERY`, `SOLAR_ARRAY`, or `EV_CHARGER`) at one of their sites. Serial numbers are uppercased with spaces stripped before insert; new devices start `offline` waiting for verification.
- Switch an approved device between `online` and `offline`, or retire a device (closes its active enrollment, keeps all history). Pending, rejected, and retired devices cannot be switched `online`.
- See whether each device is `pending`, `approved`, or `rejected`, along with the latest operator note.
- View readings for each device and dispatch history (what it was told to do vs. what it delivered).
- View payments (`pending`, `paid`, `failed`), totals from `OWNER_EARNINGS`, and trace any payment back to the readings, revenue share %, and pool price.
- Change payout method (`direct_deposit`, `e_transfer`, `cheque`).

### Operator (`view_only` vs. `full`)

| Action | `view_only` | `full` |
| :--- | :---: | :---: |
| View fleet capacity, dispatch history, and revenue reports | Yes | Yes |
| View portfolios, intervals, devices, and verification queue | Yes | Yes |
| Approve or reject devices (`DEVICE_VERIFICATION`) | No | Yes |
| Create, rename, or delete unused portfolios | No | Yes |
| Enroll, move, or remove devices from portfolios | No | Yes |
| Open intervals, submit/edit offers, dispatch, simulate readings | No | Yes |
| Enter pool price, run `settle_interval`, mark payments as paid | No | Yes |
| Create operator accounts and change operator access levels | No | Yes |

## REST API Routes (FastAPI)

All 45 endpoints live under `/api`. Authenticated routes read an HTTP-only session cookie or `Authorization: Bearer` token.

### Health, Auth, and Profile (Shared)

| Method | Endpoint | Access | SQL / DB Action |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Verify database connection (`SELECT 1`) |
| `POST` | `/api/auth/owner/signup` | Public | Transaction: insert `APP_USER` + `OWNER` + first `SITE` (+ optional `USER_PHONE`) |
| `POST` | `/api/auth/owner/login` | Public | Check bcrypt password on `APP_USER JOIN OWNER` (`active`) |
| `POST` | `/api/auth/operator/login` | Public | Check bcrypt password on `APP_USER JOIN OPERATOR` (`active`) |
| `POST` | `/api/auth/logout` | Any auth | Clear session cookie |
| `GET` | `/api/me` | Any auth | Get user profile, role, and phone numbers |
| `PATCH` | `/api/me` | Any auth | Update `APP_USER` (`Email`, `First_name`, `Last_name`) |
| `POST` | `/api/me/phones` | Any auth | Insert into `USER_PHONE` |
| `DELETE` | `/api/me/phones/{phone_number}` | Any auth | Delete from `USER_PHONE` |
| `POST` | `/api/me/deactivate` | Any auth | Transaction: deactivate `APP_USER` (and retire devices + close open `ENROLLMENT` rows for owners) |

### Owner Routes (Track A)

| Method | Endpoint | SQL / DB Action |
| :--- | :--- | :--- |
| `PATCH` | `/api/owner/payout-method` | Update `OWNER.Payout_method` |
| `GET` | `/api/owner/sites` | Owner's `SITE` rows with device counts |
| `POST` | `/api/owner/sites` | Insert into `SITE` |
| `DELETE` | `/api/owner/sites/{site_id}` | Delete from `SITE` (blocked if devices exist or if it is the owner's last site) |
| `GET` | `/api/owner/devices` | Owner's `DEVICE` rows + subtype details + `LEFT JOIN LATERAL` latest `DEVICE_VERIFICATION` + open `ENROLLMENT` |
| `POST` | `/api/owner/devices` | Transaction: insert `DEVICE` + subtype (`BATTERY`, `SOLAR_ARRAY`, or `EV_CHARGER`) |
| `PATCH` | `/api/owner/devices/{serial_number}/status` | Toggle `online` / `offline` (blocked if `retired`, or if setting `online` before approval) |
| `POST` | `/api/owner/devices/{serial_number}/retire` | Transaction: set `Status = 'retired'` and `Ended_at = CURRENT_TIMESTAMP` on open `ENROLLMENT` |
| `GET` | `/api/owner/devices/{serial_number}/readings` | Select `READING` joined with `DISPATCH_INTERVAL`, ordered by `Reading_time DESC` |
| `GET` | `/api/owner/dispatches` | Join `DISPATCHED`, `DISPATCH_INTERVAL`, `DEVICE`, `SITE`, `LEFT JOIN READING` |
| `GET` | `/api/owner/payments` | Owner's `PAYMENT` rows + totals from `OWNER_EARNINGS` |
| `GET` | `/api/owner/payments/{payment_id}/trace` | Fetch payment + `DELIVERED_ENERGY` rows for `(Interval_ID, Portfolio_ID, Owner_ID)` |

### Operator Verification Routes (Track A)

| Method | Endpoint | Access | SQL / DB Action |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/operator/verifications/queue` | Any operator | Non-retired devices whose latest `DEVICE_VERIFICATION` is `NULL` or `rejected` (`LEFT JOIN LATERAL`), plus same-owner duplicate-model matches |
| `POST` | `/api/operator/verifications` | `full` | Insert `DEVICE_VERIFICATION` (`approved` or `rejected` + required `Notes` on reject) |
| `GET` | `/api/operator/devices/{serial_number}/verifications` | Any operator | Full verification log for a device |

### Operator Portfolio, Market, and Report Routes (Track B)

| Method | Endpoint | Access | SQL / DB Action |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/operator/users` | Any operator | List operators (`APP_USER JOIN OPERATOR`) |
| `POST` | `/api/operator/users` | `full` | Transaction: insert `APP_USER` + `OPERATOR` |
| `PATCH` | `/api/operator/users/{user_id}/access` | `full` | Update `OPERATOR.Access_level` (blocks demoting the last active `full` operator) |
| `GET` | `/api/operator/portfolios` | Any operator | `PORTFOLIO` joined with `PORTFOLIO_CAPACITY` + enrolled counts and `can_delete` flag |
| `POST` | `/api/operator/portfolios` | `full` | Insert `PORTFOLIO` |
| `PATCH` | `/api/operator/portfolios/{portfolio_id}` | `full` | Rename `PORTFOLIO` |
| `DELETE` | `/api/operator/portfolios/{portfolio_id}` | `full` | Delete unused `PORTFOLIO` (`ON DELETE RESTRICT` blocks used ones) |
| `GET` | `/api/operator/devices/enrollable` | Any operator | Approved, non-retired devices and their active enrollment |
| `POST` | `/api/operator/enrollments` | `full` | Insert into `ENROLLMENT` (trigger checks latest verification and status) |
| `POST` | `/api/operator/enrollments/move` | `full` | Transaction: set `Ended_at = CURRENT_TIMESTAMP` on active `ENROLLMENT` and insert new `ENROLLMENT` |
| `POST` | `/api/operator/enrollments/{enrollment_id}/end` | `full` | Set `Ended_at = CURRENT_TIMESTAMP` on an active `ENROLLMENT` |
| `GET` | `/api/operator/devices/{serial_number}/enrollments` | Any operator | Device enrollment history |
| `GET` | `/api/operator/intervals` | Any operator | List `DISPATCH_INTERVAL` with offer, dispatch, reading, and settlement counts |
| `GET` | `/api/operator/intervals/{interval_id}` | Any operator | Interval detail with offers, dispatched devices + readings, settlement preview, and settled totals |
| `POST` | `/api/operator/intervals` | `full` | Check for overlapping windows and insert new `DISPATCH_INTERVAL` |
| `POST` | `/api/operator/intervals/{interval_id}/offers` | `full` | `CALL prepare_offer(portfolio_id, interval_id, offer_price)` |
| `PATCH` | `/api/operator/intervals/{interval_id}/offers/{portfolio_id}` | `full` | Update `OFFERS.Offer_price` while interval is `upcoming` |
| `POST` | `/api/operator/intervals/{interval_id}/dispatch/{portfolio_id}` | `full` | `CALL dispatch_portfolio(portfolio_id, interval_id)` |
| `POST` | `/api/operator/intervals/{interval_id}/simulate-readings` | `full` | Insert hour-ending `READING` rows for dispatched devices and update `BATTERY.State_of_charge` |
| `POST` | `/api/operator/intervals/{interval_id}/clear` | `full` | Set `Pool_price` and `Status = 'cleared'` on `DISPATCH_INTERVAL` |
| `POST` | `/api/operator/intervals/{interval_id}/settle` | `full` | `CALL settle_interval(interval_id)` |
| `GET` | `/api/operator/payments` | Any operator | List payments (optional `status` filter) + pending/paid/failed summary totals |
| `POST` | `/api/operator/payments/pay-pending` | `full` | Mark all pending payments (or a specific pending/failed `payment_id`) as `paid` with `Paid_on = CURRENT_DATE` |
| `GET` | `/api/operator/reports/overview` | Any operator | Overview metrics: verification queue preview, total online capacity, current interval, pending payouts |
| `GET` | `/api/operator/reports/capacity` | Any operator | `PORTFOLIO_CAPACITY` plus exportable online kW grouped by device type |
| `GET` | `/api/operator/reports/dispatch-history` | Any operator | Offered vs. delivered kWh per portfolio (`OFFERS` + `LEFT JOIN LATERAL` `DELIVERED_ENERGY`) |
| `GET` | `/api/operator/reports/revenue` | Any operator | Per-settlement `Total_revenue`, `Paid_to_owners`, `GridPool_fee`, and daily delivered kWh |
