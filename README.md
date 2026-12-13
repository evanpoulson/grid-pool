# GridPool

CPSC 471 (Group 26, T04)
Kevin Hu, Evan Poulson

GridPool is a mobile-friendly web app backed by PostgreSQL 16 for running a virtual power plant (VPP) in Alberta's wholesale electricity market. Owners register their sites and devices (batteries, solar arrays, EV chargers), operators verify devices and group them into portfolios, and PostgreSQL handles offer capacity, dispatch instructions, telemetry readings, and auditable revenue settlement per interval.

## Stack

- **Database:** PostgreSQL 16 in Docker (18 tables, 3 views, 5 trigger functions, 3 stored procedures, and 12 explicit indexes)
- **Backend:** Python, FastAPI, and `psycopg` (raw parameterized SQL calling views, triggers, transactions, and stored procedures directly)
- **Frontend:** React 19 (Vite, TypeScript, Tailwind CSS 4) with light/dark mode and desktop, tablet, and phone layouts

## Quick Start

### 1. Start PostgreSQL 16

Make sure Docker is running (OrbStack or Docker Desktop on macOS; Docker Desktop with WSL 2 on Windows), then from the repo root:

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

On first boot, Docker automatically runs `db/schema.sql` and `db/seed.sql`.

To wipe and re-seed the database from scratch at any time:

macOS / Linux:

```bash
docker compose down -v && docker compose up -d
```

Windows (PowerShell 5.1 doesn't support `&&`, so use `;`):

```powershell
docker compose down -v; docker compose up -d
```

### 2. Run the FastAPI backend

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

Swagger docs: `http://localhost:8000/docs`
Health check: `http://localhost:8000/api/health`

### 3. Run the React frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Windows: the same commands work in PowerShell. If PowerShell says running scripts is disabled, use `npm.cmd install` and `npm.cmd run dev`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

App runs at `http://localhost:5173` (Vite proxies `/api` to `http://localhost:8000`).

## Seeded Demo Accounts

All demo accounts use password `password123`:

- **Operator (full access):** `priya.sandhu@example.com`, `marcus.olsen@example.com`
- **Operator (view-only):** `hannah.becker@example.com`
- **Owners:** `daniel.okafor@example.com`, `mei.tanaka@example.com`, `sofia.rossi@example.com`, `liam.carter@example.com`

## Docs

Final report, demo guide, design diagrams, schema notes, API endpoints, UI spec, and the user manual are in [`docs/`](docs/README.md):

- [docs/GridPool_Final_Report.pdf](docs/GridPool_Final_Report.pdf): compiled CPSC 471 Final Report PDF
- [docs/final-report.md](docs/final-report.md): Final Report source
- [docs/demo-guide.md](docs/demo-guide.md): live TA demonstration guide and runsheet
- [docs/README.md](docs/README.md): overview of the docs and changelog since Reports 1 to 3
- [docs/user-manual.md](docs/user-manual.md): step-by-step user manual and live demo walkthrough
- [docs/eerd.md](docs/eerd.md): updated EERD, entities, relationships, and assumptions
- [docs/relational-model.md](docs/relational-model.md): 18 tables, views, triggers, stored procedures, and indexes
- [docs/functional-design.md](docs/functional-design.md): use case diagram, user functionalities, permissions, and all 45 API routes
- [docs/design.md](docs/design.md): UI design tokens, component spec, and responsive behavior
- [docs/work-split.md](docs/work-split.md): team ownership, completion status, and final checklist

## Repo Layout

```text
grid-pool/
├── docker-compose.yml       # PostgreSQL 16
├── db/
│   ├── schema.sql           # 18 tables, 12 indexes, 3 views, 5 trigger functions, 3 procedures
│   └── seed.sql             # sample Alberta data with working bcrypt hashes
├── backend/                 # FastAPI + psycopg REST API (45 endpoints)
├── frontend/                # React + Vite + Tailwind web app
└── docs/                    # final report PDF, demo guide, SVG diagrams, and design docs
```
