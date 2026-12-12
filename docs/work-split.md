# GridPool: Work Split and Status

Target: Tuesday, December 15, 2026
Team: Evan Poulson and Kevin Hu (Group 26, T04)
Stack: PostgreSQL 16 (Docker) + FastAPI (`psycopg` raw SQL) + React (Vite, TypeScript, Tailwind CSS)

## Status Summary

All core software tracks are implemented, verified against PostgreSQL 16, and merged into `main`:

- **Shared Setup:** Done (`docker-compose.yml`, `db/schema.sql`, `db/seed.sql`, FastAPI pool/auth/error handling, React shell).
- **Track A (Owner Portal, Verification Queue, and UI Design System):** Done (Kevin, PRs #1 to #20).
- **Track B (Operator Portfolios, Intervals, Telemetry Simulator, Payouts, Reports, and Staff):** Done (Evan, PR #21).

## Ownership Breakdown

### Track A: Owner Side + Device Verification + Design System (Done)
- **Backend:** `backend/app/routers/owner.py`, `backend/app/routers/verifications.py`
- **Frontend:** `docs/design.md`, `frontend/src/components/ui/*`, `frontend/src/pages/owner/*`, `frontend/src/pages/operator/VerificationQueuePage.tsx`, `VerifyDevicePage.tsx`
- **Delivered:**
  1. Light/dark design tokens, responsive desktop/tablet/phone shell, and house SVG scene.
  2. Owner signup (user + owner + first site), profile and phone numbers, payout method, account deactivation.
  3. Sites CRUD (with empty-site and at-least-one-site guards).
  4. Device registration (Battery / Solar Array / EV Charger), status toggle (approved devices only), retire device.
  5. Owner views: devices with verification status/notes, device readings, dispatch history, payments + `OWNER_EARNINGS`, and payment-to-readings trace.
  6. Operator verification queue with duplicate-model warning and required rejection notes.

### Track B: Operator Side + Telemetry Simulator + Reports (Done)
- **Backend:** `backend/app/routers/portfolios.py`, `backend/app/routers/intervals.py`, `backend/app/routers/reports.py`, `backend/app/routers/operators.py`
- **Frontend:** `frontend/src/components/PortfolioPanel.tsx`, `IntervalPanel.tsx`, `frontend/src/pages/operator/OperatorDashboardPage.tsx`, `PortfoliosPage.tsx`, `PortfolioDetailPage.tsx`, `IntervalsPage.tsx`, `IntervalDetailPage.tsx`, `OperatorPaymentsPage.tsx`, `ReportsPage.tsx`, `OperatorsPage.tsx`
- **Delivered:**
  1. Operator accounts: list, create, toggle `view_only` / `full` access (protects the last active full-access operator).
  2. Portfolios: create, rename, delete unused, enroll/move/remove approved devices keeping history, view enrollment history.
  3. Intervals and market cycle: non-overlapping intervals, `CALL prepare_offer`, edit offer price while `upcoming`, `CALL dispatch_portfolio`, one-click telemetry simulator (updates battery SoC), pool price clearing, settlement preview, `CALL settle_interval`, and owner payouts.
  4. Reports: fleet capacity (`PORTFOLIO_CAPACITY`) + capacity by device type chart, dispatch history (offered vs. delivered), settlement revenue vs. owner payouts vs. GridPool fee, daily delivered energy chart, and CSV export.

## Remaining Before Tuesday (Dec 15)

- [ ] Export updated EERD and RM diagrams (Draw.io / Lucidchart matching `docs/eerd.md` and `docs/relational-model.md`) for the final report PDF.
- [ ] Assemble final report PDF (include updated diagrams, assumptions, and SQL summary).
- [ ] Capture screenshots for `docs/user-manual.md` / final submission package if required.
- [ ] Prepare presentation slides and run through the 8-step demo script in `docs/user-manual.md`.
- [ ] Submit peer evaluations on D2L.
