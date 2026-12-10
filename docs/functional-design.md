# GridPool — Updated Functional Design & API Contract

This document updates **Progress Report 3 (Functional Design)** with a Mermaid Use Case Diagram, the end-to-end interaction flow, permission matrix, and the exact **FastAPI REST API contract** mapped to the underlying PostgreSQL operations.

---

## 1. Use Case Diagram

```mermaid
flowchart LR
    Owner(["Owner"])
    Operator(["Operator"])
    Device(["Device / Telemetry Simulator"])

    subgraph GridPool["GridPool System"]
        subgraph Shared["Shared User Use Cases"]
            UC_Login["Log in (Owner or Operator page)"]
            UC_Profile["Edit profile & phone numbers"]
            UC_Deactivate["Deactivate account"]
        end

        subgraph OwnerUC["Owner Use Cases"]
            UC_Signup["Sign up with first site"]
            UC_Sites["Add or remove empty sites"]
            UC_RegDev["Register device (Battery / Solar / EV)"]
            UC_TrackVer["Track verification status"]
            UC_Readings["View device readings"]
            UC_DispHist["View dispatch history"]
            UC_Payments["View payments & total earnings"]
            UC_Trace["Trace payment to readings & pool price"]
            UC_Payout["Change payout method"]
            UC_Retire["Retire device"]
        end

        subgraph OperatorUC["Operator Use Cases"]
            UC_Verify["Verify device (approve / reject + notes)"]
            UC_Portfolio["Create, rename, or delete unused portfolio"]
            UC_Enroll["Enroll or move device (keeps history)"]
            UC_Interval["Open intervals & record pool price"]
            UC_Offer["Submit or edit offer"]
            UC_Dispatch["Dispatch portfolio"]
            UC_Settle["Settle cleared interval"]
            UC_PayOut["Pay out owners (mark paid)"]
            UC_Reports["View fleet, dispatch & revenue reports"]
            UC_AddOp["Create operator & change access level"]
        end

        subgraph SystemUC["Database Triggers & Stored Procedures"]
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

---

## 2. End-to-End 8-Step Interaction Lifecycle

```mermaid
sequenceDiagram
    participant O as Owner
    participant Op as Operator (full)
    participant D as Device / Simulator
    participant DB as PostgreSQL 16

    O->>DB: 1. Register device (DEVICE + subtype)
    Op->>DB: 2. Inspect & approve (DEVICE_VERIFICATION)
    Note over O,DB: Owner sees approved/rejected status + notes
    Op->>DB: 3. Enroll device into portfolio (ENROLLMENT)
    Note over DB: Trigger verifies latest check = approved & not retired
    Op->>DB: 4. CALL prepare_offer() & CALL dispatch_portfolio()
    Note over O,DB: Owner views dispatch instructions
    D->>DB: 5. Submit interval readings (READING + BATTERY SoC)
    Note over DB: Trigger verifies Reading_time inside interval
    Op->>DB: 6. Record Pool_price (status=cleared) & CALL settle_interval()
    Note over DB: Creates SETTLEMENT + owner PAYMENT rows
    Op->>DB: 7. Mark pending payments as paid
    O->>DB: View payment & trace back to DELIVERED_ENERGY readings
    O->>DB: 8. Retire device (Status=retired, closes ENROLLMENT)
```

---

## 3. End-User Functionalities & Access Control

### Both Users
- Log in through separate Owner and Operator login pages (checks `Account_status = 'active'` and role membership).
- Edit profile (`Email`, `First_name`, `Last_name`) and add or remove phone numbers (`USER_PHONE`).
- Deactivate account (`Account_status = 'deactivated'`). For Owners, deactivation atomically retires active devices and closes open enrollments while keeping all history intact.

### Owner
- Sign up as an Owner with their first Site registered atomically in one transaction.
- Add additional sites or delete a site that has no devices (`ON DELETE RESTRICT` enforces safety).
- Register a device (`BATTERY`, `SOLAR_ARRAY`, or `EV_CHARGER`) at one of their sites (serial auto-normalized uppercase without whitespace; defaults to `offline` pending verification).
- Toggle device `online` / `offline` (once verified) or permanently `retire` a device (closes active enrollment; records preserved).
- Check verification status (`pending`, `approved`, `rejected` + latest operator note).
- View incoming telemetry readings per device and dispatch history (commanded target vs. actual delivered energy).
- View payments (`pending`, `paid`, `failed`), lifetime earnings (`OWNER_EARNINGS`), and **trace any payment back to the exact readings, revenue share %, and pool price**.
- Update payout method (`direct_deposit`, `e_transfer`, `cheque`).

### Operator (`view_only` vs. `full`)
| Capability | `view_only` | `full` |
| :--- | :---: | :---: |
| View fleet capacity, dispatch history & settlement revenue reports | Yes | Yes |
| View portfolios, intervals, devices & verification queue (read-only) | Yes | Yes |
| Approve or reject devices (`DEVICE_VERIFICATION`) | No | Yes |
| Create, rename, or delete unused portfolios | No | Yes |
| Enroll devices or move devices between portfolios | No | Yes |
| Open intervals, submit/edit offers, dispatch, simulate readings | No | Yes |
| Record pool prices, run `settle_interval`, mark payments as paid | No | Yes |
| Create operator accounts & change operator access levels | No | Yes |

---

## 4. REST API Contract (FastAPI)

Base prefix: `/api`. All authenticated routes read a signed HTTP-only session cookie (or `Authorization: Bearer <token>` JWT).

### Auth & Profile (`/api/auth`, `/api/me`) — Shared
| Method | Endpoint | Access | DB Operation |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/owner/signup` | Public | Transaction: insert `APP_USER` + `OWNER` + first `SITE` |
| `POST` | `/api/auth/owner/login` | Public | Verify bcrypt against `APP_USER JOIN OWNER` (`active`) |
| `POST` | `/api/auth/operator/login` | Public | Verify bcrypt against `APP_USER JOIN OPERATOR` (`active`) |
| `POST` | `/api/auth/logout` | Any auth | Clear auth session |
| `GET` | `/api/me` | Any auth | Current user profile + role + phones |
| `PATCH` | `/api/me` | Any auth | Update `APP_USER` (`Email`, `First_name`, `Last_name`) |
| `POST` | `/api/me/phones` | Any auth | Insert `USER_PHONE` |
| `DELETE` | `/api/me/phones/{phone}` | Any auth | Delete `USER_PHONE` |
| `POST` | `/api/me/deactivate` | Any auth | Transaction: deactivate `APP_USER` (+ retire owner's devices & close open `ENROLLMENT`s) |

### Owner Routes (`/api/owner/...`) — Track A
| Method | Endpoint | DB Operation |
| :--- | :--- | :--- |
| `PATCH` | `/api/owner/payout-method` | Update `OWNER.Payout_method` |
| `GET` | `/api/owner/sites` | Select owner's `SITE` rows + device count |
| `POST` | `/api/owner/sites` | Insert `SITE` |
| `DELETE` | `/api/owner/sites/{site_id}` | Delete `SITE` (DB refuses via `ON DELETE RESTRICT` if devices exist) |
| `GET` | `/api/owner/devices` | Owner's `DEVICE`s + subtype specs + `LEFT JOIN LATERAL` latest `DEVICE_VERIFICATION` + active `ENROLLMENT` |
| `POST` | `/api/owner/devices` | Transaction: insert `DEVICE` + subtype (`BATTERY`/`SOLAR_ARRAY`/`EV_CHARGER`) |
| `PATCH` | `/api/owner/devices/{serial}/status` | Toggle `online`/`offline` (blocked if `retired`) |
| `POST` | `/api/owner/devices/{serial}/retire` | Transaction: set `Status = 'retired'` + set `Ended_at = NOW()` on open `ENROLLMENT` |
| `GET` | `/api/owner/devices/{serial}/readings` | Select `READING` ordered by `Reading_time DESC` |
| `GET` | `/api/owner/dispatches` | Join `DISPATCHED`, `DISPATCH_INTERVAL`, `DEVICE`, `SITE`, `LEFT JOIN READING` |
| `GET` | `/api/owner/payments` | Owner's `PAYMENT`s + `OWNER_EARNINGS` totals |
| `GET` | `/api/owner/payments/{payment_id}/trace` | Join `PAYMENT`, `SETTLEMENT`, `DELIVERED_ENERGY`, `DISPATCH_INTERVAL` |

### Operator Verification Routes (`/api/operator/verifications/...`) — Track A
| Method | Endpoint | Access | DB Operation |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/operator/verifications/queue` | Any operator | Non-retired devices whose latest `DEVICE_VERIFICATION` is `NULL` or `'rejected'` (`LEFT JOIN LATERAL`), plus same-owner duplicate-model matches |
| `POST` | `/api/operator/verifications` | `full` only | Insert `DEVICE_VERIFICATION` (`approved` or `rejected` + `Notes`) |
| `GET` | `/api/operator/devices/{serial}/verifications` | Any operator | Full verification audit log for a device |

### Operator Portfolios, Market & Reporting Routes (`/api/operator/...`) — Track B
| Method | Endpoint | Access | DB Operation |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/operator/users` | Any operator | List all operators (`APP_USER JOIN OPERATOR`) |
| `POST` | `/api/operator/users` | `full` only | Transaction: insert `APP_USER` + `OPERATOR` |
| `PATCH` | `/api/operator/users/{user_id}/access` | `full` only | Update `OPERATOR.Access_level` |
| `GET` | `/api/operator/portfolios` | Any operator | List `PORTFOLIO` joined with `PORTFOLIO_CAPACITY` |
| `POST` | `/api/operator/portfolios` | `full` only | Insert `PORTFOLIO` |
| `PATCH` | `/api/operator/portfolios/{id}` | `full` only | Rename `PORTFOLIO` |
| `DELETE` | `/api/operator/portfolios/{id}` | `full` only | Delete unused `PORTFOLIO` (`ON DELETE RESTRICT` blocks used ones) |
| `GET` | `/api/operator/devices/enrollable` | Any operator | Approved, non-retired devices + current enrollment |
| `POST` | `/api/operator/enrollments` | `full` only | Enroll verified device into portfolio (`ENROLLMENT` trigger validates) |
| `POST` | `/api/operator/enrollments/move` | `full` only | Transaction: close active `ENROLLMENT` (`Ended_at = NOW()`) + insert new `ENROLLMENT` |
| `GET` | `/api/operator/devices/{serial}/enrollments` | Any operator | Full enrollment history for device |
| `GET` | `/api/operator/intervals` | Any operator | List `DISPATCH_INTERVAL` + offers + dispatch counts |
| `POST` | `/api/operator/intervals` | `full` only | Insert new `DISPATCH_INTERVAL` |
| `POST` | `/api/operator/intervals/{id}/offers` | `full` only | `CALL prepare_offer(portfolio_id, interval_id, offer_price)` |
| `PATCH` | `/api/operator/intervals/{id}/offers/{portfolio_id}` | `full` only | Update `OFFERS.Offer_price` while interval is `'upcoming'` |
| `POST` | `/api/operator/intervals/{id}/dispatch/{portfolio_id}` | `full` only | `CALL dispatch_portfolio(portfolio_id, interval_id)` |
| `POST` | `/api/operator/intervals/{id}/simulate-readings` | `full` only | Insert realistic `READING` rows (stamped at `End_time`) for dispatched devices + update `BATTERY.State_of_charge` |
| `POST` | `/api/operator/intervals/{id}/clear` | `full` only | Update `DISPATCH_INTERVAL` (`Pool_price`, `Status = 'cleared'`) |
| `POST` | `/api/operator/intervals/{id}/settle` | `full` only | `CALL settle_interval(interval_id)` |
| `GET` | `/api/operator/payments` | Any operator | List payments (filterable by `status=pending/paid/failed`) |
| `POST` | `/api/operator/payments/pay-pending` | `full` only | Update `PAYMENT SET Status = 'paid', Paid_on = CURRENT_DATE WHERE Status = 'pending'` (or single payment ID) |
| `GET` | `/api/operator/reports/capacity` | Any operator | `SELECT * FROM PORTFOLIO_CAPACITY` |
| `GET` | `/api/operator/reports/dispatch-history` | Any operator | Offered vs. delivered kWh per portfolio (`OFFERS` + `DELIVERED_ENERGY`) |
| `GET` | `/api/operator/reports/revenue` | Any operator | Per-settlement `Total_revenue`, `Paid_to_owners`, and `GridPool_fee` |
