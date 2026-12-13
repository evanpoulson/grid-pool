# GridPool User Manual

CPSC 471 (Group 26, T04)
Kevin Hu, Evan Poulson

This manual explains how to start GridPool locally, sign in as an Owner or Operator, use every feature in the app, and run an end-to-end virtual power plant demo.

## 1. Setup and Running Locally

### Prerequisites
- Docker (OrbStack or Docker Desktop on macOS; Docker Desktop with WSL 2 on Windows)
- Python 3.12+
- Node.js 20+ and npm

### Start the Database
From the repository root.

macOS / Linux:

```bash
cp .env.example .env
docker compose up -d
```

Windows (PowerShell):

```powershell
copy .env.example .env
docker compose up -d
```

PostgreSQL 16 starts on port `5432` and automatically loads `db/schema.sql` and `db/seed.sql` on first boot. To wipe all data and reset back to the seeded state at any time:

macOS / Linux:

```bash
docker compose down -v && docker compose up -d
```

Windows (PowerShell 5.1 doesn't support `&&`, so use `;`):

```powershell
docker compose down -v; docker compose up -d
```

### Start the Backend (FastAPI)

macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Windows (PowerShell). Use `py` because plain `python` may point at an older install:

```powershell
cd backend
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/health`
- Interactive API docs (Swagger): `http://localhost:8000/docs`

### Start the Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Windows: the same commands work in PowerShell. If PowerShell says running scripts is disabled, use `npm.cmd install` and `npm.cmd run dev`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Open `http://localhost:5173`. Vite proxies all `/api` requests to `http://localhost:8000`.

### Seeded Demo Accounts

Every seeded account uses the password `password123`.

| Role | Access | Email | Notes |
| :--- | :--- | :--- | :--- |
| Operator | Full | `priya.sandhu@example.com` | Operations Lead; manages Calgary North and Airdrie Pilot |
| Operator | Full | `marcus.olsen@example.com` | Dispatch Analyst; manages Calgary South |
| Operator | View only | `hannah.becker@example.com` | Settlement Analyst; read-only across all operator screens |
| Owner | Owner | `daniel.okafor@example.com` | 1 residential site; Tesla Powerwall 3 + Canadian Solar array |
| Owner | Owner | `mei.tanaka@example.com` | 1 residential site; Enphase battery + bidirectional Wallbox EV charger |
| Owner | Owner | `sofia.rossi@example.com` | 2 sites (house + shop); LONGi solar + Tesla Powerwall + rejected duplicate serial |
| Owner | Owner | `liam.carter@example.com` | 1 site; non-bidirectional ChargePoint EV charger + pending SolarEdge battery |

## 2. Owner Guide

Owners sign in at `/login/owner` or create a new account at `/signup/owner`.

### Sign Up (`/signup/owner`)
1. Enter your name, email, password, optional phone number, and preferred payout method (`e-Transfer`, `Direct deposit`, or `Cheque`).
2. Enter your first site address (`Residential` or `Commercial`, street, city, and Canadian postal code).
3. Select **Create account**. Your user account, owner profile, and first site are saved together in one database transaction.

### Overview (`/owner`)
- Shows your site scene (which devices are installed and whether any are currently dispatched to the grid), earnings this month, energy delivered over the last 30 days, online device count, 6-month earnings bar chart, recent dispatches, and pending payments.
- If you own multiple sites, switch between them using the site selector in the top card.

### Sites (`/owner/sites`)
- Select **Add site** to register another residential or commercial property.
- Select **Remove site** on an empty site to delete it. GridPool blocks deleting a site that still has devices registered or deleting your last remaining site.

### Devices (`/owner/devices` and `/owner/devices/new`)
- Select **Register device**, pick **Battery**, **Solar array**, or **EV charger**, and enter its serial number, manufacturer, model, rated power (kW), install date, site, and hardware-specific specs.
- Serial numbers are automatically uppercased with spaces stripped to block duplicate registrations.
- New devices start `offline` with verification status `pending`. Once an operator approves the device, you can switch it between **Online** and **Offline**.
- Click any device row to view its specs, recent telemetry readings, verification notes, and the **Retire device** action. Retiring permanently closes its active portfolio enrollment while keeping all historical readings and payments.

### Dispatches (`/owner/dispatches`)
- Filter by `7 days`, `30 days`, or `All` to see every interval where your devices were dispatched, the command (`Discharge`, `Curtail`, or `Charge`), target kW, actual delivered kWh, and clearing pool price.

### Payments and Audit Trace (`/owner/payments`)
- Shows total paid and pending earnings from the `OWNER_EARNINGS` view, your payout method, and every individual payment.
- Select **Trace** (or tap a payment card on mobile) to see the exact breakdown behind that dollar amount: each device's delivered kWh, revenue share percentage, and the interval's AESO pool price.

### Profile (`/profile`)
- Update your name and email, add or remove phone numbers, change your payout method, or deactivate your account.
- Deactivating sets `Account_status = 'deactivated'`, retires your active devices, and closes open portfolio enrollments while preserving all payment and telemetry records.

## 3. Operator Guide

Operators sign in at `/login/operator`. Accounts with `view_only` access can inspect every screen and report, while write actions are hidden in the UI and blocked (`403`) by the API.

### Overview (`/operator`)
- Shows counts of devices waiting for verification, total online exportable capacity (kW), the current or next dispatch interval, pending owner payouts, and capacity by portfolio.

### Verify Devices (`/operator/verifications`)
- Lists non-retired devices that have not been checked yet or whose latest check was a rejection.
- Click a device to inspect its specs, owner/site details, any same-owner duplicate-model warning, and past verification notes.
- Full-access operators can click **Approve** (optional note) or **Reject** (note required so the owner knows what to fix).

### Portfolios (`/operator/portfolios`)
- Create new portfolios, rename existing ones, and delete portfolios that have never been used (used portfolios are protected for audit history).
- Click **Manage** on a portfolio to view enrolled devices, remove a device from the portfolio, view any device's full enrollment history, or enroll/move approved devices with a chosen owner revenue share (%).
- Moving a device automatically closes its previous enrollment with an end timestamp and creates a new enrollment row so history is never overwritten.

### Intervals (`/operator/intervals`)
Each dispatch interval moves through four stages: `Upcoming -> Active -> Cleared -> Settled`.

1. **Open an interval:** Click **New interval** and pick a start time (end time defaults to +1 hour). Overlapping intervals are rejected.
2. **Prepare offers (`Upcoming`):** Select a portfolio and offer price ($/MWh), then click **Prepare offer**. This calls `prepare_offer()` in PostgreSQL, using the portfolio's exportable capacity from `PORTFOLIO_CAPACITY`. Offer prices can be edited while the interval stays `upcoming`.
3. **Dispatch (`Upcoming` or `Active`):** Click **Dispatch portfolio** on an offered portfolio. This calls `dispatch_portfolio()`, sending `discharge` commands to exportable online devices and `curtail` (`0 kW`) to non-bidirectional EV chargers, and transitions the interval to `active`.
4. **Simulate readings (`Active`):** Click **Simulate readings** to insert realistic hour-ending `READING` rows for all dispatched devices and update `BATTERY.State_of_charge`.
5. **Record pool price (`Active`):** Enter the clearing AESO pool price ($/MWh) and click **Save & clear interval** (`status = 'cleared'`).
6. **Settle (`Cleared`):** Review the per-owner payout preview and click **Settle interval**. Confirming runs `CALL settle_interval()`, creating `SETTLEMENT` and pending `PAYMENT` rows and marking the interval `settled`.

### Payouts (`/operator/payments`)
- Filter by `Pending`, `Paid`, `Failed`, or `All`.
- Click **Pay all pending** to mark all pending payments as paid today, or mark individual pending/failed payments paid per row.

### Reports (`/operator/reports`)
- Switch between `7 days`, `30 days`, and `All time` to view online capacity, delivered vs. offered energy, total revenue, GridPool fee, daily delivered energy bar chart, exportable capacity by device type, revenue per settlement, and offered vs. delivered dispatch history.
- Click **Export CSV** to download the settlement revenue table.

### Operators (`/operator/users`)
- View all staff accounts and their access levels.
- Full-access operators can add new operator accounts and switch access between `View only` and `Full access` (GridPool prevents removing full access from the last active full-access operator).

## 4. Live Demo Walkthrough (8-Step Cycle)

Use this sequence to demonstrate the full system cleanly:

1. **Owner registration:** Sign in as `liam.carter@example.com` (`password123`). Point out his pending SolarEdge battery (`SLE-HB-482206`) on **Devices** (cannot be turned online while pending).
2. **Operator verification:** Sign out and sign in as `priya.sandhu@example.com` (`password123`). Open **Verify**, review `SLE-HB-482206`, and approve it. (Also show the duplicate-model warning on Sofia's rejected Powerwall `TSL-PW3-009826`.)
3. **Portfolio enrollment:** Open **Portfolios** -> **Calgary North** -> enroll `SLE-HB-482206` at 80% revenue share. Show **History** on `WBX-Q2-071355` to demonstrate preserved move history.
4. **Offer and dispatch:** Open **Intervals** -> select upcoming Interval #3 -> **Prepare offer** for Calgary North ($130/MWh) and Calgary South ($135/MWh) -> click **Dispatch portfolio** on both.
5. **Telemetry:** Click **Simulate readings** to generate hour-ending `READING` rows and update battery charge levels.
6. **Clear and settle:** Enter pool price `702.40` ($/MWh) -> **Save & clear interval** -> click **Settle interval** -> confirm the previewed payments.
7. **Payout and owner trace:** Open **Payouts** -> click **Pay all pending**. Sign back in as `mei.tanaka@example.com` -> open **Payments** -> click **Trace** on the new payment to verify the exact kWh readings and pool price math.
8. **Database integrity checks:**
   - Sign in as `hannah.becker@example.com` (`view_only`) to show read-only mode.
   - Try deleting a site with devices or a used portfolio to show `ON DELETE RESTRICT`.
   - Try opening an overlapping interval to show overlap validation.
   - Retire a device on the Owner side and check **Portfolios** to see capacity drop while historical payments stay intact.
