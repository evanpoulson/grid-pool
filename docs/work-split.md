# GridPool: Work Split and Schedule

Target: done before Tuesday, December 15, 2026
Team: Evan Poulson and Kevin Hu (Group 26, T04)
Stack: PostgreSQL 16 (Docker) + FastAPI (`psycopg` raw SQL) + React (Vite, TypeScript, Tailwind CSS)

## Shared Setup (First)

We get one shared starter setup onto `main` first so neither of us is blocked:

1. `docker-compose.yml` running PostgreSQL 16, plus `db/schema.sql` and `db/seed.sql` (with real bcrypt passwords for demo accounts).
2. `backend/` starter: FastAPI app, `psycopg` connection pool, auth middleware (`require_owner`, `require_operator`, `require_full_operator`), DB error mapping, `/api/auth/*` and `/api/me/*` routes, and stub routers for both tracks.
3. `frontend/` starter: React + Vite + Tailwind layout, API client, auth context, Owner and Operator login pages, Owner signup, and stubbed routes.

## Who Owns What

Instead of splitting strictly frontend vs. backend, each person owns both the FastAPI routes and the React pages for their half.

### Track A: Owner Side + Device Verification
- **Backend:** `backend/app/routers/owner.py`, `backend/app/routers/verifications.py`
- **Frontend:** `frontend/src/pages/owner/*`, `frontend/src/pages/operator/VerificationQueuePage.tsx`
- **Tasks:**
  1. Owner signup (user + owner + first site in one transaction), profile & phone numbers, payout method, account deactivation.
  2. Sites list, add site, delete empty site (show clean error when a site still has devices).
  3. Register device form (Battery / Solar Array / EV Charger fields + serial formatting), online/offline toggle, retire device.
  4. Owner views: devices with verification status/notes, device readings, dispatch history (target vs. delivered), payments + `OWNER_EARNINGS` totals, and the payment-to-readings trace page.
  5. Operator verification queue: pending and rejected devices, duplicate-model warning for the same owner, approve/reject with notes.
- **Report/Deliverables:**
  - Updated EERD and RM diagrams (matching `docs/eerd.md` and `docs/relational-model.md`).
  - Final report updates.

### Track B: Operator Side + Telemetry Simulator + Reports
- **Backend:** `backend/app/routers/portfolios.py`, `backend/app/routers/intervals.py`, `backend/app/routers/reports.py`, `backend/app/routers/operators.py`
- **Frontend:** `frontend/src/pages/operator/PortfoliosPage.tsx`, `IntervalsPage.tsx`, `PaymentsPage.tsx`, `ReportsPage.tsx`, `OperatorsPage.tsx`
- **Tasks:**
  1. Operator accounts: list operators, add operator, switch `view_only` / `full` access, hide write buttons for `view_only`.
  2. Portfolios: create, rename, delete unused, enroll verified devices (`Revenue_share_pct`), move devices between portfolios, view enrollment history.
  3. Intervals and market cycle:
     - Open new intervals
     - `CALL prepare_offer(...)` and edit offer price while `upcoming`
     - `CALL dispatch_portfolio(...)`
     - Telemetry simulator: button to insert realistic hour-ending `READING` rows for dispatched devices and update `BATTERY.State_of_charge`
     - Enter `Pool_price` (mark `cleared`) and `CALL settle_interval(...)`
     - Mark pending payments as `paid`
  4. Reports: fleet capacity (`PORTFOLIO_CAPACITY`), dispatch history (offered vs. delivered), settlement revenue vs. owner payouts vs. GridPool fee.
- **Report/Deliverables:**
  - User manual with screenshots.
  - Presentation slides and demo walkthrough.

## Git Rules

- Keep `main` working at all times.
- Make a branch per feature (`feat/owner-devices`, `feat/operator-intervals`, etc.).
- Stay inside your own router and page folders to avoid merge conflicts.
- Small, clear commits (`feat:`, `fix:`, `docs:`, `chore:`).

## Schedule (Thu Dec 10 to Mon Dec 14)

| Day | Target |
| :--- | :--- |
| **Wed night / Thu morning** | Shared setup on `main` (Docker Postgres, `schema.sql`, `seed.sql`, FastAPI auth skeleton, React shell). Both laptops running locally. |
| **Thu afternoon to Fri** | Core CRUD for Track A (sites, devices, verification) and Track B (portfolios, enrollments, intervals, offers, dispatch). |
| **Sat** | Telemetry simulator, `settle_interval`, payouts, payment trace, and reports. Full 8-step flow working end to end. |
| **Sun** | Mobile layout cleanup, test DB constraint/trigger errors in the UI (blocked deletes, duplicate serials, unverified enrollments, `view_only` restrictions), bug fixes. |
| **Mon** | Updated EERD & RM diagrams, final report, user manual screenshots, slides, peer evals, and full demo dry run. |
