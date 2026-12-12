from collections.abc import Generator
from fastapi import HTTPException, status
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.config import DATABASE_URL

pool: ConnectionPool | None = None


def init_pool() -> None:
    global pool
    pool = ConnectionPool(
        conninfo=DATABASE_URL,
        min_size=1,
        max_size=10,
        kwargs={"row_factory": dict_row},
        open=True,
    )


def close_pool() -> None:
    global pool
    if pool is not None:
        pool.close()
        pool = None


def get_conn() -> Generator[psycopg.Connection, None, None]:
    if pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database pool is not initialized",
        )
    with pool.connection() as conn:
        yield conn


# readable messages for the unique constraints people actually run into
CONSTRAINT_MESSAGES = {
    "app_user_email_key": "An account with this email already exists",
    "user_phone_pkey": "You've already added that phone number",
    "device_pkey": "A device with that serial number is already registered",
    "portfolio_portfolio_name_key": "A portfolio with that name already exists",
    "dispatch_interval_start_time_key": "An interval already starts at that time",
    "one_open_enrollment": "This device is already enrolled in a portfolio. Move it instead",
    "offers_pkey": "This portfolio already has an offer for that interval",
    "dispatched_pkey": "Devices in this portfolio were already dispatched for that interval",
    "reading_pkey": "A reading for that device and timestamp already exists",
    "settlement_portfolio_id_interval_id_key": "That portfolio is already settled for this interval",
}


def pg_error_to_http(exc: psycopg.Error) -> HTTPException:
    """Turn Postgres constraint and trigger errors into clean API responses."""
    diag = getattr(exc, "diag", None)
    message = (diag.message_primary if diag and diag.message_primary else str(exc)).strip()
    constraint = diag.constraint_name if diag else None
    if constraint in CONSTRAINT_MESSAGES:
        message = CONSTRAINT_MESSAGES[constraint]

    if isinstance(exc, psycopg.errors.UniqueViolation):
        return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=message)
    if isinstance(exc, psycopg.errors.ForeignKeyViolation):
        return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=message)
    if isinstance(exc, (psycopg.errors.CheckViolation, psycopg.errors.NotNullViolation)):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)
    if isinstance(exc, psycopg.errors.RaiseException):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)
    return HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Database error")
