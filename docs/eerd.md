# GridPool: Updated EERD

Updated version of the Progress Report 1 EERD. Includes the TA feedback from Report 3 plus a few fixes we made before building the app (mainly turning historical enrollment into its own `ENROLLMENT` entity).

## Diagram

GitHub renders Mermaid ER diagrams in crow's foot notation. Section 2 lists the exact Chen / Elmasri-Navathe notation (specializations, weak entity, ratios, and participation) to match when updating the diagram for the final report.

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

## Model Summary (Chen / Elmasri-Navathe Notation)

### Entities (15)

| Entity | Type | Key | Notes / Changes Since Report 1 |
| :--- | :--- | :--- | :--- |
| `USER` | Superclass | `User_ID` | Added `Password_hash` and `Account_status`; `Email` is unique; composite `Name (First_name, Last_name)`; multivalued `Phone_number`. Created as `APP_USER` in SQL. |
| `OPERATOR` | Subclass of `USER` | Inherited | `Access_level`, `Job_title`. |
| `OWNER` | Subclass of `USER` | Inherited | `Join_date`, `Payout_method`. |
| `SITE` | Strong | `Site_ID` | `Site_type`, composite `Address (Street, City, Postal_code)`. |
| `DEVICE` | Superclass | `Serial_number` | Must be non-empty uppercase with no whitespace. `Manufacturer`, `Model`, `Rated_power_kW`, `Install_date`, `Status`. |
| `BATTERY` | Subclass of `DEVICE` | Inherited | `Energy_capacity_kWh`, `State_of_charge`. |
| `SOLAR_ARRAY` | Subclass of `DEVICE` | Inherited | `Panel_count`, `Peak_output_kW`. |
| `EV_CHARGER` | Subclass of `DEVICE` | Inherited | `Max_charge_kW`, `Is_bidirectional`. |
| `DEVICE_VERIFICATION` | Strong (new) | `Verification_ID` | `Verified_on`, `Result`, `Notes`. Added after Report 2 per TA feedback. |
| `PORTFOLIO` | Strong | `Portfolio_ID` | `Portfolio_name` (unique), `Created_date`, derived `Total_capacity_kW` (dashed oval). |
| `ENROLLMENT` | Strong (new) | `Enrollment_ID` | Replaces the `ENROLLED_IN` relationship now that we keep enrollment history. `Enrolled_at`, `Ended_at`, `Revenue_share_pct`. |
| `INTERVAL` | Strong | `Interval_ID` | `Start_time` (unique), `End_time`, `Pool_price`, `Status`. Created as `DISPATCH_INTERVAL` in SQL. |
| `READING` | Weak (owner: `DEVICE`) | Partial key: `Reading_time` | Double rectangle; `Power_kW`, `Energy_kWh`. |
| `SETTLEMENT` | Strong | `Settlement_ID` | `Total_revenue`, `Settled_on`. |
| `PAYMENT` | Strong | `Payment_ID` | `Amount`, `Paid_on`, `Status`. |

### Relationships and Specializations

| # | Relationship | Entities | Ratio | Participation |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `OWNS` | `OWNER`, `SITE` | 1:N | Both total |
| 2 | `INSTALLED_AT` | `SITE`, `DEVICE` | 1:N | `DEVICE` total, `SITE` partial |
| 3 | `HAS_VERIFICATION` (new) | `DEVICE`, `DEVICE_VERIFICATION` | 1:N | `DEVICE_VERIFICATION` total, `DEVICE` partial |
| 4 | `PERFORMED_BY` (new) | `OPERATOR`, `DEVICE_VERIFICATION` | 1:N | `DEVICE_VERIFICATION` total, `OPERATOR` partial |
| 5 | `MANAGES` | `OPERATOR`, `PORTFOLIO` | 1:N | `PORTFOLIO` total, `OPERATOR` partial |
| 6 | `HAS_ENROLLMENT` (replaces `ENROLLED_IN`) | `DEVICE`, `ENROLLMENT` | 1:N | `ENROLLMENT` total, `DEVICE` partial |
| 7 | `IN_PORTFOLIO` (replaces `ENROLLED_IN`) | `PORTFOLIO`, `ENROLLMENT` | 1:N | `ENROLLMENT` total, `PORTFOLIO` partial |
| 8 | `OFFERS` | `PORTFOLIO`, `INTERVAL` | M:N | Both partial (`Offered_kW`, `Offer_price`) |
| 9 | `DISPATCHED` | `DEVICE`, `INTERVAL` | M:N | Both partial (`Target_kW`, `Command`) |
| 10 | `RECORDS` (Identifying, double diamond) | `DEVICE`, `READING` | 1:N | `READING` total, `DEVICE` partial |
| 11 | `DURING` | `INTERVAL`, `READING` | 1:N | `READING` total, `INTERVAL` partial |
| 12 | `SETTLES` | `PORTFOLIO`, `SETTLEMENT` | 1:N | `SETTLEMENT` total, `PORTFOLIO` partial |
| 13 | `FOR_INTERVAL` | `INTERVAL`, `SETTLEMENT` | 1:N | `SETTLEMENT` total, `INTERVAL` partial |
| 14 | `INCLUDES` | `SETTLEMENT`, `PAYMENT` | 1:N | `PAYMENT` total, `SETTLEMENT` partial |
| 15 | `PAID_TO` | `OWNER`, `PAYMENT` | 1:N | `PAYMENT` total, `OWNER` partial |
| 16 to 17 | `USER` to `OPERATOR`, `OWNER` | Specialization | Disjoint, Total | Circle `d`, double line from `USER` |
| 18 to 20 | `DEVICE` to `BATTERY`, `SOLAR_ARRAY`, `EV_CHARGER` | Specialization | Disjoint, Total | Circle `d`, double line from `DEVICE` |

## Revised Design Decisions and Assumptions

### Why `ENROLLMENT` is now an entity
In Report 1, `ENROLLED_IN` was an `N:1` relationship because we did not keep enrollment history. In Report 3 we added `End_date` so old enrollments are closed instead of overwritten. Once history is kept, a device can move between portfolios multiple times (including twice on the same day or back to a portfolio it used to be in). Modeling `ENROLLMENT` as a strong entity with `Enrollment_ID`, `Enrolled_at`, and `Ended_at`:

- Fixes the duplicate key error that happens with `(Serial_number, Enroll_date)` if a device moves portfolios on the same day it was enrolled.
- Uses `TIMESTAMPTZ` bounds so settlement matches `Enrolled_at <= Reading_time` and `Ended_at IS NULL OR Ended_at > Reading_time` cleanly without casting timestamps to dates.
- Still enforces one active portfolio at a time using a partial unique index on `ENROLLMENT (Serial_number) WHERE Ended_at IS NULL`.

### Other updated assumptions
- **Device verification:** New devices start `offline` and unverified. An operator records an approval or rejection in `DEVICE_VERIFICATION` with notes. A trigger blocks enrolling any device unless its latest verification is `approved` and its status is not `retired`.
- **Serial numbers:** `Serial_number` must be non-empty uppercase with no whitespace so the same physical device cannot be registered twice under different casing or spacing.
- **No cascading deletes:** Every foreign key uses `ON DELETE RESTRICT`, and a trigger blocks `DELETE` on 15 of the 18 tables so history is never wiped out. Only `USER_PHONE`, empty `SITE` rows, and unused `PORTFOLIO` rows can be deleted. Deactivating an owner switches `Account_status` to `deactivated`, retires their devices, and closes any open enrollments.
- **Portfolio capacity (`Total_capacity_kW`):** Derived in `PORTFOLIO_CAPACITY` by summing `Rated_power_kW` across online, actively enrolled devices that can export power. Non-bidirectional EV chargers are excluded from the export sum because `dispatch_portfolio` sends them `Command = 'curtail'` with `Target_kW = 0`.
- **Keeping `DURING`:** Even though an interval can be figured out from `Reading_time`, we keep `Interval_ID` directly on `READING` (with a trigger checking `Reading_time > Start_time AND Reading_time <= End_time`) so interval queries and settlement stay simple and fast.
