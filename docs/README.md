# GridPool Docs

Updated design docs for GridPool (CPSC 471, Group 26, T04). These combine Progress Reports 1 to 3 with a few schema fixes we made before starting the code, and will be used to update the diagrams for the final report.

## Files

- [eerd.md](eerd.md): updated EERD diagram, entity and relationship tables, and revised assumptions
- [relational-model.md](relational-model.md): all 18 tables, constraints, views, triggers, stored procedures, and indexes
- [functional-design.md](functional-design.md): use case diagram, end-user feature list, operator access rules, and REST API routes
- [work-split.md](work-split.md): two-person task split, git branch rules, and schedule before Tuesday

## What Changed Since Reports 1 to 3

| Change | When | Reason |
| :--- | :--- | :--- |
| Added `DEVICE_VERIFICATION` | Report 3 (TA feedback) | Operators have to approve a device against its nameplate before it can be enrolled, and we keep every approval and rejection. |
| Added uppercase/no-spaces check on `DEVICE.Serial_number` | Report 3 + pre-code fix | Stops the same serial from being added twice in different formats (and blocks empty strings). |
| Changed `ENROLLED_IN` to an `ENROLLMENT` entity with `Enrollment_ID`, `Enrolled_at`, and `Ended_at` (`TIMESTAMPTZ`) | Pre-code fix | Using `(Serial_number, Enroll_date)` as the primary key breaks if a device moves portfolios twice in one day, and makes same-day delivery matching drop rows. A surrogate key + timestamps + partial unique index on `Ended_at IS NULL` keeps full history and still limits a device to one open enrollment. |
| Added `Password_hash`, `Account_status`, and unique `Email` to `APP_USER`; renamed `INTERVAL` to `DISPATCH_INTERVAL` | Report 3 | Needed for login, deactivating accounts without deleting history, and avoiding PostgreSQL reserved words. |
| Excluded non-bidirectional EV chargers from `PORTFOLIO_CAPACITY` | Pre-code fix | `dispatch_portfolio` gives non-bidirectional chargers `Target_kW = 0` (`curtail`), so counting their rated power in `Offered_kW` did not match what gets dispatched. |
| Blocked enrolling `retired` devices; deactivating an owner retires their devices and closes open enrollments | Pre-code fix | Keeps deactivated owners and retired devices from still getting dispatched or paid. |
| Added indexes on foreign keys and lookup columns | Pre-code fix | Postgres does not auto-index foreign keys. Adding indexes on `DEVICE_VERIFICATION`, `SITE`, `DEVICE`, `ENROLLMENT`, `OFFERS`, `DISPATCHED`, and `SETTLEMENT` avoids full table scans on joins, triggers, and settlement. |
