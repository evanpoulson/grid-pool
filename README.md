# GridPool

CPSC 471 (Group 26, T04)
Kevin Hu, Evan Poulson

GridPool is a mobile-friendly web app backed by PostgreSQL 16 for running a small virtual power plant (VPP). Owners register their sites and devices (batteries, solar arrays, EV chargers), operators verify devices and group them into portfolios, and the database handles offer capacity, dispatch instructions, telemetry readings, and revenue settlement per interval.

## Stack

- **Database:** PostgreSQL 16 in Docker (18 tables, 3 views, 5 trigger functions, 3 stored procedures, and indexes on foreign keys and lookup columns)
- **Backend:** Python, FastAPI, and `psycopg` (raw parameterized SQL so we call our views, triggers, transactions, and stored procedures directly)
- **Frontend:** React (Vite, TypeScript, Tailwind CSS), laid out for mobile first

## Quick Start

### 1. Start PostgreSQL 16

Make sure Docker Desktop is running, then from the repo root:

```bash
cp .env.example .env
docker compose up -d
```

On first boot, Docker automatically runs `db/schema.sql` and `db/seed.sql`.

To wipe and re-seed the database from scratch at any time:

```bash
docker compose down -v && docker compose up -d
```

### 2. Run the FastAPI backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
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

App runs at `http://localhost:5173` (Vite proxies `/api` to `http://localhost:8000`).

## Seeded Demo Accounts

All demo accounts use password `password123`:

- **Operator (full access):** `priya.sandhu@example.com`, `marcus.olsen@example.com`
- **Operator (view-only):** `hannah.becker@example.com`
- **Owners:** `daniel.okafor@example.com`, `mei.tanaka@example.com`, `sofia.rossi@example.com`, `liam.carter@example.com`

## Docs

Design diagrams, schema notes, API endpoints, and our work split are in [`docs/`](docs/README.md):

- [docs/README.md](docs/README.md): overview of the docs and what changed since Reports 1 to 3
- [docs/eerd.md](docs/eerd.md): updated EERD, entities, relationships, and assumptions
- [docs/relational-model.md](docs/relational-model.md): 18 tables, views, triggers, stored procedures, and indexes
- [docs/functional-design.md](docs/functional-design.md): use case diagram, user functionalities, permissions, and API routes
- [docs/work-split.md](docs/work-split.md): how we are splitting the work and git branches

## Repo Layout

```text
grid-pool/
├── docker-compose.yml       # PostgreSQL 16
├── db/
│   ├── schema.sql           # tables, indexes, views, triggers, stored procedures
│   └── seed.sql             # sample Alberta data with working bcrypt hashes
├── backend/                 # FastAPI + psycopg REST API
├── frontend/                # React + Vite + Tailwind web app
└── docs/                    # EERD, RM, functional design, work split
```
