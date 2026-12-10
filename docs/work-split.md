# GridPool — Two-Person Work Split & Delivery Plan

**Target Deadline:** Before Tuesday, **December 15, 2026** (5 days: Thu Dec 10 – Mon Dec 14)  
**Team:** Evan Poulson & Kevin Hu (Group 26, T04)  
**Stack:** PostgreSQL 16 (Docker) + FastAPI (`psycopg` v3, raw SQL) + React (Vite + TypeScript + Tailwind CSS)

---

## 1. Shared Foundation (Do First — Already Scaffolds Both Tracks)

Before splitting into parallel feature branches, land one shared foundation on `main`:
1. `docker-compose.yml` (PostgreSQL 16 container) + patched & indexed `db/schema.sql` + `db/seed.sql` (with real bcrypt demo hashes).
2. `backend/` skeleton: FastAPI app, `psycopg` connection pool + transaction helper, JWT/cookie auth + role guards (`require_owner`, `require_operator`, `require_full_operator`), PostgreSQL exception → clean HTTP 400/409 error mapper, and `/api/auth/*` + `/api/me/*` routes.
3. `frontend/` skeleton: React + Vite + Tailwind mobile-first shell, API client wrapper, Auth context, Owner/Operator login pages, and shared navigation layout.

Once this foundation is on `main`, both teammates can work completely independently with almost zero merge conflicts.

---

## 2. Parallel Work Split (Vertical Slices)

Each person owns **both the FastAPI router and the React pages** for their track—no waiting on the other person's endpoints.

### Track A — Owner Portal + Device Verification Queue
- **Backend routers:** `backend/app/routers/owner.py` + `backend/app/routers/verifications.py`
- **Frontend pages:** `frontend/src/pages/owner/*` + `frontend/src/pages/operator/VerificationQueuePage.tsx`
- **Features owned:**
  1. Owner signup (atomic user + owner + first site), profile & phone management, payout method, account deactivation (retires devices + closes open enrollments).
  2. Sites CRUD (list, add site, delete empty site—surfaces clean error when DB blocks deleting a site with devices).
  3. Device registration form (Battery / Solar Array / EV Charger conditional fields + serial normalization), status toggle (`online`/`offline`), and retire device.
  4. Owner dashboard: devices + verification badge/notes, device readings table, dispatch history (target vs. delivered), payments + `OWNER_EARNINGS` summary, and **Payment → Readings audit trace**.
  5. Operator Verification Queue: pending & rejected devices, same-owner duplicate-model warning, approve/reject with notes.
- **Final Deliverables owned:**
  - Updated EERD & RM diagrams (exported from Draw.io/Lucidchart matching `docs/eerd.md` & `docs/relational-model.md`).
  - Final Report sections & updated assumptions.

### Track B — Operator Market Engine + Telemetry Simulator + Reports
- **Backend routers:** `backend/app/routers/portfolios.py`, `backend/app/routers/intervals.py`, `backend/app/routers/reports.py`, `backend/app/routers/operators.py`
- **Frontend pages:** `frontend/src/pages/operator/PortfoliosPage.tsx`, `IntervalsPage.tsx`, `PaymentsPage.tsx`, `ReportsPage.tsx`, `OperatorsPage.tsx`
- **Features owned:**
  1. Operator user management: list operators, create operator, toggle `view_only` vs. `full` access (and hide/disable mutating controls for `view_only`).
  2. Portfolio CRUD (create, rename, delete unused) + enroll verified devices (`Revenue_share_pct`), move devices between portfolios (preserving history), and view enrollment history.
  3. Dispatch Interval workflow:
     - Open new intervals
     - `CALL prepare_offer(...)` + edit offer price while `'upcoming'`
     - `CALL dispatch_portfolio(...)`
     - **Telemetry Simulator:** one-click "Simulate Interval Readings" (inserts hour-ending `READING` rows + updates `BATTERY.State_of_charge`) + manual single reading form
     - Enter `Pool_price` (mark `'cleared'`) → `CALL settle_interval(...)`
     - Payout queue: mark pending payments as `'paid'`
  4. Operator Reports: Fleet capacity (`PORTFOLIO_CAPACITY`), portfolio dispatch history (offered vs. delivered), and settlement revenue breakdown (total revenue vs. owner payouts vs. GridPool fee).
- **Final Deliverables owned:**
  - User Manual (screenshots + walkthrough of Owner and Operator flows).
  - Presentation slides + live 8-step demo script.

---

## 3. Git Workflow (Avoid Merge Conflicts)

- Keep `main` always runnable.
- Branch per feature: `feat/owner-sites-devices`, `feat/operator-intervals`, `docs/final-report`, etc.
- Never edit the other person's router or page folder without a quick heads-up.
- Only `backend/app/main.py` (registering routers) and `frontend/src/App.tsx` (registering routes) are shared—we will wire all router/route stubs in the shared scaffold so even those rarely conflict.
- Commit small, meaningful increments (`feat:`, `fix:`, `docs:`, `chore:`).

---

## 4. Day-by-Day Schedule (Thu Dec 10 – Mon Dec 14)

| Day | Goal |
| :--- | :--- |
| **Wed Night / Thu AM** | Shared foundation on `main`: Docker Postgres 16 + `db/schema.sql` + `db/seed.sql` + FastAPI auth/pool skeleton + React shell. Verify both laptops boot cleanly in 2 commands. |
| **Thu PM – Fri** | Build core CRUD & APIs for Track A (sites, devices, verification) and Track B (portfolios, enrollments, intervals, offers, dispatch). |
| **Sat** | Finish Telemetry Simulator, `settle_interval`, payouts, owner payment trace, and operator reports. End-to-end 8-step walkthrough works live. |
| **Sun** | Mobile-responsive polish, constraint/trigger error UX (test illegal deletes, duplicate serials, unverified enrollments, `view_only` blocks), fix any integration bugs. |
| **Mon** | Updated EERD & RM diagrams, Final Report, User Manual screenshots, presentation deck, peer evaluations, and 2 full dry runs of the live demo. |
