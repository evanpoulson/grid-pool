# GridPool Documentation

This directory holds the updated, authoritative design documentation for **GridPool (CPSC 471 — Group 26, T04)**. It reconciles Progress Report 1 (EERD), Progress Report 2 (Logical RM), Progress Report 3 (Functional Design & SQL), and pre-implementation bug fixes into a single source of truth for both the codebase and the Final Report.

## Documents

1. **[Updated EERD (`eerd.md`)](eerd.md)** — Conceptual Extended Entity-Relationship Diagram (Mermaid + Chen / Elmasri–Navathe reference tables), entity/relationship specs, updated assumptions, and full changelog since Report 1.
2. **[Updated Logical Relational Model (`relational-model.md`)](relational-model.md)** — All 18 relations, primary/foreign keys, `CHECK` constraints, `ON DELETE RESTRICT` + immutability policy, views, triggers, stored procedures, and PostgreSQL index strategy.
3. **[Functional Design & API Contract (`functional-design.md`)](functional-design.md)** — Updated Use Case Diagram, Owner & Operator functionalities, `view_only` vs. `full` access matrix, 8-step lifecycle, and FastAPI REST endpoint map.
4. **[Team Work Split (`work-split.md`)](work-split.md)** — Independent two-person vertical slices (Evan & Kevin), Git branching conventions, and milestone checklist ahead of Tuesday, Dec 15, 2026.

## Summary of Changes Since Progress Reports 1–3

| Change | Origin | Why |
| :--- | :--- | :--- |
| Added `DEVICE_VERIFICATION` entity/table | Report 3 (TA feedback) | Operators must approve a device against its nameplate before enrollment; all approvals and rejections are audited. |
| Normalized `DEVICE.Serial_number` (`CHECK` uppercase, no whitespace, non-empty) | Report 3 + pre-impl fix | Prevents duplicate registration via casing or whitespace variants (e.g., `tsl-pw3-004417` vs `TSL-PW3-004417`). |
| Promoted `ENROLLED_IN` to `ENROLLMENT` entity with `Enrollment_ID`, `Enrolled_at`, `Ended_at` (`TIMESTAMPTZ`) | Pre-impl fix (extends Report 3) | Report 3's `PK (Serial_number, Enroll_date)` crashes on same-day portfolio moves and makes same-day delivery matching drop rows. Surrogate PK + timestamps + partial unique index `WHERE Ended_at IS NULL` preserve full history cleanly and allow a device to rejoin a prior portfolio. |
| Added `APP_USER` (`Password_hash`, `Account_status`, `Email UNIQUE`) and renamed `INTERVAL` → `DISPATCH_INTERVAL` | Report 3 | Supports authentication, soft-deactivation, and avoids PostgreSQL reserved words. |
| Excluded non-bidirectional EV chargers from `PORTFOLIO_CAPACITY` export sum | Pre-impl fix | Aligns `Offered_kW` with `dispatch_portfolio`, which sets non-bidirectional chargers to `Target_kW = 0, Command = 'curtail'`. |
| Blocked enrolling `retired` devices; retire devices & close open enrollments on owner deactivation | Pre-impl fix | Prevents deactivated owners or retired hardware from being dispatched or paid. |
| Added missing FK & composite indexes (`DEVICE_VERIFICATION`, `SITE`, `DEVICE`, `ENROLLMENT`, `OFFERS`, `DISPATCHED`, `SETTLEMENT`) | Pre-impl perf audit | Eliminates sequential scans on joins, triggers, and settlement loops; replaces `NOT IN` and N+1 correlated subqueries. |
