from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import psycopg

from app.config import CORS_ORIGINS
from app.db import close_pool, get_conn, init_pool, pg_error_to_http
from app.routers import auth, intervals, operators, owner, portfolios, reports, verifications


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_pool()
    try:
        yield
    finally:
        close_pool()


app = FastAPI(title="GridPool API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(psycopg.Error)
async def handle_psycopg_error(_request: Request, exc: psycopg.Error):
    http_exc = pg_error_to_http(exc)
    return JSONResponse(status_code=http_exc.status_code, content={"detail": http_exc.detail})


@app.get("/api/health", tags=["health"])
def health(conn: psycopg.Connection = Depends(get_conn)):
    with conn.cursor() as cur:
        cur.execute("SELECT 1 AS ok")
        row = cur.fetchone()
    return {"status": "ok", "db": bool(row and row["ok"] == 1)}


app.include_router(auth.router, prefix="/api")
app.include_router(owner.router, prefix="/api")
app.include_router(verifications.router, prefix="/api")
app.include_router(portfolios.router, prefix="/api")
app.include_router(intervals.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(operators.router, prefix="/api")
