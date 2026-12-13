# GridPool: Live TA Demonstration Guide

Per the CPSC 471 Group Project Specification (Section 3), the demonstration is a live walkthrough of the working application with the TA rather than a slide presentation. Both group members participate, walk through every feature on screen, and answer questions.

## Pre-Demo Setup (5 Minutes Before)

1. Reset the database so Interval #3 is upcoming, `SLE-HB-482206` is pending verification, and the demo accounts are clean:

```bash
docker compose down -v && docker compose up -d
```

On Windows (PowerShell): `docker compose down -v; docker compose up -d`

2. Start the backend and frontend:

```bash
# Terminal 1
cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000

# Terminal 2
cd frontend && npm run dev
```

On Windows (PowerShell):

```powershell
# Terminal 1
cd backend; .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 (use npm.cmd if PowerShell blocks npm)
cd frontend; npm run dev
```

3. Open `http://localhost:5173` in Chrome (1440px wide) and keep a second incognito window ready so one window can stay logged in as an Owner while the other stays logged in as an Operator. Also keep `db/schema.sql` open in your editor so you can show the stored procedures (`prepare_offer`, `dispatch_portfolio`, `settle_interval`) directly when asked.

## Grading Criteria Coverage

| Criterion from Specification | How We Show It Live |
| :--- | :--- |
| Scenario and system details described | 1-minute intro: Alberta AESO deregulated energy-only market, pooling home batteries/solar/EV chargers into one VPP, auditable settlement. |
| Well-designed and well-presented | Clean desktop/phone web UI (light and dark mode), normalized 18-table Postgres 16 schema, clear Owner vs. Operator separation. |
| Basic requirements met | 15 conceptual entities (18 tables, >= 8), 1 weak entity (`READING`), 20 relationships/specializations (>= 10), 2 end-user types (`OWNER`, `OPERATOR`). |
| User friendly with minimum typed input | Mostly buttons, segmented filters, selects, confirmation sheets, and one-click actions (Prepare offer, Dispatch, Simulate readings, Settle, Pay all pending). |
| Structure and results of stored procedures | Show SQL of `prepare_offer`, `dispatch_portfolio`, and `settle_interval` in `db/schema.sql`, then run all three live on Interval #3 and inspect the created rows. |
| Every group member participates | Kevin walks through Owner side, Verification, and UI/schema overview; Evan walks through Portfolios, Intervals/Stored Procedures, Payouts, Reports, and Staff/RBAC. |

## Live Demo Runsheet (~10 Minutes)

### Part 1: Intro and Owner Onboarding (Kevin, ~2.5 min)
1. **Landing page (`/`):** Briefly explain the Alberta VPP problem (individual home batteries are too small for the AESO wholesale market; pooling them creates a data and fair-settlement problem).
2. **Owner signup or login (`/login/owner`):** Log in as `liam.carter@example.com` (`password123`).
3. **Owner Overview (`/owner`) and Sites (`/owner/sites`):**
   - Show the site scene (`<HomeScene />`) and stats.
   - Try clicking **Remove site** on a site with devices (disabled/blocked by `ON DELETE RESTRICT` and the at-least-one-site rule).
4. **Devices (`/owner/devices`):**
   - Point out `SLE-HB-482206` (SolarEdge Home Battery), currently `offline` and `Pending` verification. Point out that it cannot be switched online before an operator approves it.
   - Optionally open **Register device** (`/owner/devices/new`) to show the Battery / Solar array / EV charger card selector and serial formatting (minimum typing).

### Part 2: Operator Verification and Portfolios (Kevin + Evan, ~2.5 min)
5. **Operator login (`/login/operator`):** In the second window, log in as `priya.sandhu@example.com` (`password123`, `full` access).
6. **Verify devices (`/operator/verifications`):**
   - Click Sofia's rejected duplicate Powerwall (`TSL-PW3-009826`) to show the same-owner duplicate-model warning and verification note history.
   - Click Liam's pending `SLE-HB-482206` and click **Approve** (add short note: `"Serial matches nameplate"`).
7. **Portfolios (`/operator/portfolios`):**
   - Open **Calgary North** and enroll `SLE-HB-482206` at `80%` revenue share (triggers `check_device_enrollable()`).
   - Click **History** on `WBX-Q2-071355` in **Calgary South** to show preserved enrollment move history (`ENROLLMENT` with `Enrolled_at` and `Ended_at`).
   - Point out **Calgary South** exportable capacity (`31.2 kW`): excludes Liam's non-bidirectional EV charger (`CPT-HF-660174`) because it only curtails.
   - Point out **Delete portfolio** is enabled on unused `Airdrie Pilot` and disabled on used portfolios (`ON DELETE RESTRICT`).

### Part 3: Stored Procedures and Market Cycle (Evan, ~3 min)
8. **Intervals (`/operator/intervals`):** Select upcoming **Interval #3** (`Dec 15, 6:00 to 7:00 PM`).
   - Show `prepare_offer` in `db/schema.sql`, then click **Prepare offer** for **Calgary North** (`$130/MWh`) and **Calgary South** (`$135/MWh`).
   - Show editing an offer price (`$130 -> $128`) while the interval is still `upcoming`.
   - Show `dispatch_portfolio` in `db/schema.sql`, then click **Dispatch portfolio** for both portfolios. Interval moves to `Active`; show that `CPT-HF-660174` got `Curtail (0.0 kW)` while exportable devices got `Discharge`.
   - Click **Simulate readings** to insert hour-ending `READING` rows (validated by `check_reading_interval()`) and update `BATTERY.State_of_charge`. Point out solar arrays read `0.0 kWh` at 6 PM in December.
   - Enter AESO pool price `702.40` and click **Save & clear interval** (`Cleared`).
   - Show `settle_interval` in `db/schema.sql`, then click **Settle interval**. The confirmation sheet previews every owner payment before committing. Confirm to run `CALL settle_interval(3)`.
9. **Payouts (`/operator/payments`):** Click **Pay all pending** and confirm. All pending payments flip to `Paid` with today's date.

### Part 4: Audit Trace, Reports, Permissions, and Mobile View (Kevin + Evan, ~2 min)
10. **Owner Audit Trace (Kevin):** Switch back to Owner window, log in as `mei.tanaka@example.com` (`password123`).
    - Open **Dispatches** (`/owner/dispatches`) to show target vs. delivered energy.
    - Open **Payments** (`/owner/payments`) and click **Trace** on the new payment to show the exact formula (`kWh / 1000 * pool price * revenue share % = payment amount`).
    - Toggle **Chrome DevTools mobile view (390px)** to show the mobile tab bar, card-list tables, and full-page detail views.
11. **Reports and View-Only Operator (Evan):**
    - Open **Reports** (`/operator/reports`) to show fleet capacity, daily delivered kWh SVG chart, capacity by device type bar, revenue vs. GridPool fee table, and **Export CSV**.
    - Sign in as `hannah.becker@example.com` (`view_only`) to show that all write buttons are hidden and backend endpoints enforce `403`.

## Likely TA Questions and Short Answers

- **Why is `ENROLLMENT` a table/entity instead of an `N:1` relationship?**
  Once we added enrollment history (`Ended_at`) per Report 3, a device can move between portfolios multiple times (including twice on the same day or back to an earlier portfolio). A surrogate `Enrollment_ID` with `TIMESTAMPTZ` bounds and a partial unique index `WHERE Ended_at IS NULL` keeps full history while still allowing at most one active portfolio per device.
- **Why keep `Interval_ID` (`DURING`) on `READING` when it could be derived from timestamps?**
  `READING` is the highest-volume table and settlement queries always group readings by `Interval_ID`. Storing the FK with an index (`idx_reading_interval`) and checking `(Start_time, End_time]` via trigger (`check_reading_interval`) keeps `DELIVERED_ENERGY` under 0.1 ms at 50,000 readings.
- **Why store `Total_revenue` and `PAYMENT.Amount` instead of deriving them?**
  Financial records must be immutable audit snapshots. Storing the settled numbers guarantees past payouts never shift if a device later changes portfolios or revenue share.
- **How are disjoint and total specializations enforced?**
  Disjointness is enforced in PostgreSQL via `BEFORE INSERT` triggers (`check_user_role`, `check_device_type`). Totality (every user gets a role, every owner gets a first site, every device gets a subtype) is enforced atomically inside backend `BEGIN ... COMMIT` transactions.
- **Why no `ON DELETE CASCADE`?**
  Deleting a user or device would wipe out historical readings and payment records. Every FK uses `ON DELETE RESTRICT`, and `keep_history()` blocks `DELETE` on 15 of 18 tables. Accounts deactivate and devices retire instead.
- **How did you make sure queries stay fast?**
  We added 12 explicit B-tree and partial indexes on foreign keys and lookup paths (including `idx_verification_latest` and `idx_enrollment_active_portfolio`), replaced `NOT IN` and correlated subqueries with `LEFT JOIN LATERAL`, and verified plans with `EXPLAIN (ANALYZE, BUFFERS)` at 1,000 devices and 50,000 readings.
