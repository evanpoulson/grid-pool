# GridPool Docs

Updated design docs and user manual for GridPool (CPSC 471, Group 26, T04). These combine Progress Reports 1 to 3 with the fixes we made during implementation and testing, and match the current codebase on `main`.

## Files

- [GridPool_Final_Report.pdf](GridPool_Final_Report.pdf): compiled CPSC 471 Final Report PDF ready for submission
- [final-report.md](final-report.md): markdown source for the Final Report
- [demo-guide.md](demo-guide.md): live TA demonstration runsheet, reset steps, and Q&A notes
- [diagrams/eerd.svg](diagrams/eerd.svg) & [diagrams/relational-model.svg](diagrams/relational-model.svg): vector EERD and logical relational model diagrams
- [eerd.md](eerd.md): updated EERD diagram, entity and relationship tables, and revised assumptions
- [relational-model.md](relational-model.md): all 18 tables, constraints, views, triggers, stored procedures, and indexes
- [functional-design.md](functional-design.md): use case diagram, end-user feature list, operator access rules, and all 45 REST API routes
- [design.md](design.md): UI design spec, color tokens, light/dark mode, and responsive layout rules
- [user-manual.md](user-manual.md): setup guide, Owner and Operator walkthroughs, and end-to-end demo script
- [work-split.md](work-split.md): task split, completion status, and final submission checklist

## What Changed Since Reports 1 to 3

| Change | When | Reason |
| :--- | :--- | :--- |
| Added `DEVICE_VERIFICATION` | Report 3 (TA feedback) | Operators have to approve a device against its nameplate before it can be enrolled, and we keep every approval and rejection. |
| Added uppercase/no-spaces check on `DEVICE.Serial_number` | Report 3 + implementation | Stops the same serial from being added twice in different formats (and blocks empty strings). |
| Changed `ENROLLED_IN` to an `ENROLLMENT` entity with `Enrollment_ID`, `Enrolled_at`, and `Ended_at` (`TIMESTAMPTZ`) | Implementation | Using `(Serial_number, Enroll_date)` as the primary key breaks if a device moves portfolios twice in one day. A surrogate key + timestamps + partial unique index on `Ended_at IS NULL` keeps full history and still limits a device to one open enrollment. |
| Matched `DELIVERED_ENERGY` enrollments against `Reading_time` | Implementation | Avoids dropping deliveries when a device is enrolled and dispatched during the current hour, and removes a redundant join to `DISPATCH_INTERVAL`. |
| Added `Password_hash`, `Account_status`, and unique `Email` to `APP_USER`; renamed `INTERVAL` to `DISPATCH_INTERVAL` | Report 3 | Needed for login, deactivating accounts without deleting history, and avoiding PostgreSQL reserved words. |
| Excluded non-bidirectional EV chargers from `PORTFOLIO_CAPACITY` | Implementation | `dispatch_portfolio` gives non-bidirectional chargers `Target_kW = 0` (`curtail`), so counting their rated power in `Offered_kW` did not match what gets dispatched. |
| Blocked enrolling `retired` devices and going `online` before approval; deactivating an owner retires their devices and closes open enrollments | Implementation | Keeps unverified, retired, or deactivated hardware out of live offers and payouts. |
| Enforced non-overlapping dispatch intervals in `POST /api/operator/intervals` | Implementation | Matches Report 1 Assumption 28 so two intervals cannot overlap in time. |
| Added 12 indexes on foreign keys and lookup columns + `LATERAL` joins | Implementation | Postgres does not auto-index foreign keys. Indexing `DEVICE_VERIFICATION`, `SITE`, `DEVICE`, `ENROLLMENT`, `OFFERS`, `DISPATCHED`, `READING`, `SETTLEMENT`, and `PAYMENT` keeps all hot queries under 1 ms at 50,000 readings. |
