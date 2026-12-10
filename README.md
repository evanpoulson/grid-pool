# GridPool — Virtual Power Plant Management System

**CPSC 471 (Group 26, T04)** — Evan Poulson & Kevin Hu

GridPool is a mobile-friendly web application backed by PostgreSQL 16 that lets an aggregator pool distributed residential and commercial energy devices (batteries, solar arrays, and EV chargers) into a single virtual power plant (VPP), submit wholesale market offers in Alberta's energy-only market (AESO), dispatch devices per interval, ingest telemetry readings, and settle auditable owner payouts directly in the database.

---

## Tech Stack

- **Database:** PostgreSQL 16 (via Docker Compose) — 18 tables, 3 reporting/settlement views, 5 trigger functions, 3 stored procedures (`prepare_offer`, `dispatch_portfolio`, `settle_interval`), and targeted B-tree + partial indexes.
- **Backend:** Python 3.12 + **FastAPI** + **`psycopg` (v3)** using raw parameterized SQL (no ORM, keeping all DB views, triggers, transactions, and `CALL` procedures explicit).
- **Frontend:** **React** (Vite + TypeScript + Tailwind CSS), designed mobile-first.

---

## Documentation

All updated design diagrams, schema specifications, API contracts, and team workflow docs live in [`docs/`](docs/README.md):

| Document | Contents |
| :--- | :--- |
| [docs/README.md](docs/README.md) | Documentation index and changelog summary |
| [docs/eerd.md](docs/eerd.md) | Updated Extended Entity-Relationship Diagram (EERD), entities, relationships, and revised assumptions |
| [docs/relational-model.md](docs/relational-model.md) | Updated Logical Relational Model (18 relations), views, triggers, stored procedures, and index strategy |
| [docs/functional-design.md](docs/functional-design.md) | Updated Use Case Diagram, end-user functionalities, 8-step lifecycle, and REST API contract |
| [docs/work-split.md](docs/work-split.md) | Two-person work split (Evan & Kevin), branching workflow, and pre-Tuesday milestone checklist |

---

## Planned Repository Structure

```text
grid-pool/
├── docker-compose.yml       # PostgreSQL 16 service
├── db/
│   ├── schema.sql           # 18 tables, indexes, views, triggers, stored procedures
│   └── seed.sql             # Sample Alberta VPP data with real bcrypt demo hashes
├── backend/                 # FastAPI + psycopg (v3) REST API
├── frontend/                # React + Vite + Tailwind mobile-friendly web app
└── docs/                    # Updated EERD, RM, Functional Design, and Work Split
```
