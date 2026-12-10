# GridPool — Updated Extended Entity-Relationship Diagram (EERD)

This document updates the **Progress Report 1 EERD** to incorporate all **Progress Report 3** TA feedback changes plus pre-implementation modeling fixes (specifically promoting historical enrollment to an `ENROLLMENT` entity).

---

## 1. Visual Diagram (Mermaid)

> Note: GitHub/Markdown renders this as Crow's Foot (`erDiagram`). Section 2 below gives the exact **Elmasri & Navathe (Chen)** notation details (disjoint/total specializations, weak entity, double lines, and participation constraints) so you can keep your PDF/Draw.io diagram 100% aligned for the Final Report.

```mermaid
erDiagram
    APP_USER {
        int User_ID PK
        string Email UK
        string Password_hash
        string First_name
        string Last_name
        string Account_status
    }

    USER_PHONE {
        int User_ID PK, FK
        string Phone_number PK
    }

    OPERATOR {
        int User_ID PK, FK
        string Access_level
        string Job_title
    }

    OWNER {
        int User_ID PK, FK
        date Join_date
        string Payout_method
    }

    SITE {
        int Site_ID PK
        string Site_type
        string Street
        string City
        string Postal_code
        int Owner_ID FK
    }

    DEVICE {
        string Serial_number PK
        string Manufacturer
        string Model
        decimal Rated_power_kW
        date Install_date
        string Status
        int Site_ID FK
    }

    BATTERY {
        string Serial_number PK, FK
        decimal Energy_capacity_kWh
        decimal State_of_charge
    }

    SOLAR_ARRAY {
        string Serial_number PK, FK
        int Panel_count
        decimal Peak_output_kW
    }

    EV_CHARGER {
        string Serial_number PK, FK
        decimal Max_charge_kW
        boolean Is_bidirectional
    }

    DEVICE_VERIFICATION {
        int Verification_ID PK
        string Serial_number FK
        int Operator_ID FK
        timestamptz Verified_on
        string Result
        string Notes
    }

    PORTFOLIO {
        int Portfolio_ID PK
        string Portfolio_name UK
        date Created_date
        int Operator_ID FK
    }

    ENROLLMENT {
        int Enrollment_ID PK
        string Serial_number FK
        int Portfolio_ID FK
        timestamptz Enrolled_at
        timestamptz Ended_at
        decimal Revenue_share_pct
    }

    DISPATCH_INTERVAL {
        int Interval_ID PK
        timestamptz Start_time UK
        timestamptz End_time
        decimal Pool_price
        string Status
    }

    OFFERS {
        int Portfolio_ID PK, FK
        int Interval_ID PK, FK
        decimal Offered_kW
        decimal Offer_price
    }

    DISPATCHED {
        string Serial_number PK, FK
        int Interval_ID PK, FK
        decimal Target_kW
        string Command
    }

    READING {
        string Serial_number PK, FK
        timestamptz Reading_time PK
        decimal Power_kW
        decimal Energy_kWh
        int Interval_ID FK
    }

    SETTLEMENT {
        int Settlement_ID PK
        decimal Total_revenue
        timestamptz Settled_on
        int Portfolio_ID FK
        int Interval_ID FK
    }

    PAYMENT {
        int Payment_ID PK
        decimal Amount
        date Paid_on
        string Status
        int Settlement_ID FK
        int Owner_ID FK
    }

    APP_USER ||--o{ USER_PHONE : "has"
    APP_USER ||--o| OPERATOR : "is_a (disjoint, total)"
    APP_USER ||--o| OWNER : "is_a (disjoint, total)"

    OWNER ||--|{ SITE : "OWNS"
    SITE ||--o{ DEVICE : "INSTALLED_AT"

    DEVICE ||--o| BATTERY : "is_a (disjoint, total)"
    DEVICE ||--o| SOLAR_ARRAY : "is_a (disjoint, total)"
    DEVICE ||--o| EV_CHARGER : "is_a (disjoint, total)"

    DEVICE ||--o{ DEVICE_VERIFICATION : "HAS_VERIFICATION"
    OPERATOR ||--o{ DEVICE_VERIFICATION : "PERFORMED_BY"

    OPERATOR ||--o{ PORTFOLIO : "MANAGES"
    DEVICE ||--o{ ENROLLMENT : "HAS_ENROLLMENT"
    PORTFOLIO ||--o{ ENROLLMENT : "IN_PORTFOLIO"

    PORTFOLIO ||--o{ OFFERS : "submits"
    DISPATCH_INTERVAL ||--o{ OFFERS : "receives"

    DEVICE ||--o{ DISPATCHED : "receives"
    DISPATCH_INTERVAL ||--o{ DISPATCHED : "issues"

    DEVICE ||--o{ READING : "RECORDS (weak)"
    DISPATCH_INTERVAL ||--o{ READING : "DURING"

    PORTFOLIO ||--o{ SETTLEMENT : "SETTLES"
    DISPATCH_INTERVAL ||--o{ SETTLEMENT : "FOR_INTERVAL"

    SETTLEMENT ||--o{ PAYMENT : "INCLUDES"
    OWNER ||--o{ PAYMENT : "PAID_TO"
```

---

## 2. Elmasri & Navathe (Chen) EERD Specification

Use these tables to update your Draw.io / Lucidchart diagram for the Final Report.

### Entities (15 Conceptual Entities)

| Entity | Type | Key | Notes / Changes Since Report 1 |
| :--- | :--- | :--- | :--- |
| `USER` | Superclass | `User_ID` | Added `Password_hash`, `Account_status`; `Email` unique; composite `Name (First_name, Last_name)`; multivalued `Phone_number`. Mapped to `APP_USER` in SQL. |
| `OPERATOR` | Subclass of `USER` | Inherited | `Access_level`, `Job_title`. |
| `OWNER` | Subclass of `USER` | Inherited | `Join_date`, `Payout_method`. |
| `SITE` | Strong | `Site_ID` | `Site_type`, composite `Address (Street, City, Postal_code)`. |
| `DEVICE` | Superclass | `Serial_number` | Normalized uppercase, no whitespace, non-empty. `Manufacturer`, `Model`, `Rated_power_kW`, `Install_date`, `Status`. |
| `BATTERY` | Subclass of `DEVICE` | Inherited | `Energy_capacity_kWh`, `State_of_charge`. |
| `SOLAR_ARRAY` | Subclass of `DEVICE` | Inherited | `Panel_count`, `Peak_output_kW`. |
| `EV_CHARGER` | Subclass of `DEVICE` | Inherited | `Max_charge_kW`, `Is_bidirectional`. |
| `DEVICE_VERIFICATION` | Strong *(new)* | `Verification_ID` | `Verified_on`, `Result`, `Notes`. Added in Report 3 per TA feedback. |
| `PORTFOLIO` | Strong | `Portfolio_ID` | `Portfolio_name` (unique), `Created_date`, derived `Total_capacity_kW` (dashed oval). |
| `ENROLLMENT` | Strong *(new)* | `Enrollment_ID` | Promoted from `ENROLLED_IN` relationship so enrollment history and same-day/repeat portfolio moves are cleanly modeled. `Enrolled_at`, `Ended_at`, `Revenue_share_pct`. |
| `INTERVAL` | Strong | `Interval_ID` | `Start_time` (unique), `End_time`, `Pool_price`, `Status`. Mapped to `DISPATCH_INTERVAL` in SQL. |
| `READING` | Weak (owner: `DEVICE`) | Partial key: `Reading_time` | Double rectangle; `Power_kW`, `Energy_kWh`. |
| `SETTLEMENT` | Strong | `Settlement_ID` | `Total_revenue`, `Settled_on`. |
| `PAYMENT` | Strong | `Payment_ID` | `Amount`, `Paid_on`, `Status`. |

### Relationships & Specializations (20 Total)

| # | Relationship | Entities | Ratio | Participation |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `OWNS` | `OWNER`, `SITE` | 1:N | **Both total** |
| 2 | `INSTALLED_AT` | `SITE`, `DEVICE` | 1:N | `DEVICE` total, `SITE` partial |
| 3 | `HAS_VERIFICATION` *(new)* | `DEVICE`, `DEVICE_VERIFICATION` | 1:N | `DEVICE_VERIFICATION` total, `DEVICE` partial |
| 4 | `PERFORMED_BY` *(new)* | `OPERATOR`, `DEVICE_VERIFICATION` | 1:N | `DEVICE_VERIFICATION` total, `OPERATOR` partial |
| 5 | `MANAGES` | `OPERATOR`, `PORTFOLIO` | 1:N | `PORTFOLIO` total, `OPERATOR` partial |
| 6 | `HAS_ENROLLMENT` *(replaces `ENROLLED_IN`)* | `DEVICE`, `ENROLLMENT` | 1:N | `ENROLLMENT` total, `DEVICE` partial |
| 7 | `IN_PORTFOLIO` *(replaces `ENROLLED_IN`)* | `PORTFOLIO`, `ENROLLMENT` | 1:N | `ENROLLMENT` total, `PORTFOLIO` partial |
| 8 | `OFFERS` | `PORTFOLIO`, `INTERVAL` | M:N | Both partial (`Offered_kW`, `Offer_price`) |
| 9 | `DISPATCHED` | `DEVICE`, `INTERVAL` | M:N | Both partial (`Target_kW`, `Command`) |
| 10 | `RECORDS` *(Identifying — double diamond)* | `DEVICE`, `READING` | 1:N | `READING` total, `DEVICE` partial |
| 11 | `DURING` | `INTERVAL`, `READING` | 1:N | `READING` total, `INTERVAL` partial |
| 12 | `SETTLES` | `PORTFOLIO`, `SETTLEMENT` | 1:N | `SETTLEMENT` total, `PORTFOLIO` partial |
| 13 | `FOR_INTERVAL` | `INTERVAL`, `SETTLEMENT` | 1:N | `SETTLEMENT` total, `INTERVAL` partial |
| 14 | `INCLUDES` | `SETTLEMENT`, `PAYMENT` | 1:N | `PAYMENT` total, `SETTLEMENT` partial |
| 15 | `PAID_TO` | `OWNER`, `PAYMENT` | 1:N | `PAYMENT` total, `OWNER` partial |
| 16–17 | `USER` → `{OPERATOR, OWNER}` | Specialization | Disjoint, Total | Circle `d`, double line from `USER` |
| 18–20 | `DEVICE` → `{BATTERY, SOLAR_ARRAY, EV_CHARGER}` | Specialization | Disjoint, Total | Circle `d`, double line from `DEVICE` |

---

## 3. Updated Key Design Decisions & Assumptions

### Why `ENROLLMENT` is now an Entity (Revision to Report 1)
In Report 1, `ENROLLED_IN` was an `N:1` relationship because enrollment history was overwritten. Report 3 introduced `End_date` to preserve history, which means a device can move between portfolios over time—including moving twice in the same day or rejoining a previous portfolio later. Promoting it to a strong entity `ENROLLMENT (Enrollment_ID, Enrolled_at, Ended_at, Revenue_share_pct)`:
- Eliminates same-day primary key collisions that occurred with `(Serial_number, Enroll_date)`.
- Uses `TIMESTAMPTZ` bounds so interval settlement (`Enrolled_at <= Start_time` and `Ended_at IS NULL OR Ended_at > Start_time`) attributes mid-day moves accurately without timezone `DATE` casts.
- Still guarantees at most **one active portfolio at a time** via the partial unique index `UNIQUE (Serial_number) WHERE Ended_at IS NULL`.

### Updated Assumptions Summary
- **Verification before enrollment:** Every device starts unverified (`Status = 'offline'`). An operator inspects the serial number and records a `DEVICE_VERIFICATION` (`approved` or `rejected` + `Notes`). Only devices whose latest check is `'approved'` and whose `Status <> 'retired'` can be enrolled (enforced by database trigger).
- **Serial normalization:** `Serial_number` must be non-empty uppercase with no whitespace, preventing duplicate registrations of the same hardware.
- **Immutability / No Cascading Deletes:** All foreign keys use `ON DELETE RESTRICT`, and triggers block `DELETE` on 15 of 18 tables. Accounts are soft-deactivated (`Account_status = 'deactivated'`, which also retires their devices and closes active enrollments), and devices are retired (`Status = 'retired'`). Only `USER_PHONE`, empty `SITE`s, and unused `PORTFOLIO`s can be deleted.
- **Exportable Capacity (`Total_capacity_kW`):** Derived in `PORTFOLIO_CAPACITY` as the sum of `Rated_power_kW` for online, actively enrolled devices capable of exporting power (excluding non-bidirectional EV chargers, which participate via `Command = 'curtail'`, `Target_kW = 0`).
- **Keeping `DURING`:** Retained as an explicit FK on `READING` (`Interval_ID`) with a trigger verifying `Reading_time > Start_time AND Reading_time <= End_time` (hour-ending convention) to keep interval settlement fast and clean.
