"""Track B: Operator portfolio CRUD and device enrollments / moves."""

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
import psycopg
from pydantic import BaseModel, Field

from app.auth import CurrentUser, require_full_operator, require_operator
from app.db import get_conn
from app.routers.owner import _format_serial

router = APIRouter(prefix="/operator", tags=["portfolios"])


class PortfolioNameRequest(BaseModel):
    portfolio_name: str = Field(min_length=1, max_length=60)


class EnrollDeviceRequest(BaseModel):
    serial_number: str = Field(min_length=1, max_length=40)
    portfolio_id: int
    revenue_share_pct: Decimal = Field(ge=0, le=100)


def _fetch_portfolio(conn: psycopg.Connection, portfolio_id: int):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p.portfolio_id, p.portfolio_name, p.created_date, p.operator_id,
                   u.first_name || ' ' || u.last_name AS operator_name,
                   pc.online_devices,
                   pc.total_capacity_kw::float AS total_capacity_kw,
                   (SELECT COUNT(*) FROM enrollment e
                    WHERE e.portfolio_id = p.portfolio_id AND e.ended_at IS NULL) AS enrolled_devices,
                   (NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.portfolio_id = p.portfolio_id)
                    AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.portfolio_id = p.portfolio_id)
                    AND NOT EXISTS (SELECT 1 FROM settlement s WHERE s.portfolio_id = p.portfolio_id)
                   ) AS can_delete
            FROM portfolio p
            JOIN app_user u ON u.user_id = p.operator_id
            JOIN portfolio_capacity pc ON pc.portfolio_id = p.portfolio_id
            WHERE p.portfolio_id = %s
            """,
            (portfolio_id,),
        )
        return cur.fetchone()


@router.get("/portfolios")
def list_portfolios(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p.portfolio_id, p.portfolio_name, p.created_date, p.operator_id,
                   u.first_name || ' ' || u.last_name AS operator_name,
                   pc.online_devices,
                   pc.total_capacity_kw::float AS total_capacity_kw,
                   (SELECT COUNT(*) FROM enrollment e
                    WHERE e.portfolio_id = p.portfolio_id AND e.ended_at IS NULL) AS enrolled_devices,
                   (NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.portfolio_id = p.portfolio_id)
                    AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.portfolio_id = p.portfolio_id)
                    AND NOT EXISTS (SELECT 1 FROM settlement s WHERE s.portfolio_id = p.portfolio_id)
                   ) AS can_delete
            FROM portfolio p
            JOIN app_user u ON u.user_id = p.operator_id
            JOIN portfolio_capacity pc ON pc.portfolio_id = p.portfolio_id
            ORDER BY p.portfolio_id
            """
        )
        return cur.fetchall()


@router.post("/portfolios", status_code=status.HTTP_201_CREATED)
def create_portfolio(
    body: PortfolioNameRequest,
    user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    name = body.portfolio_name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Portfolio name is required")

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO portfolio (portfolio_name, operator_id)
                VALUES (%s, %s)
                RETURNING portfolio_id
                """,
                (name, user.user_id),
            )
            portfolio_id = cur.fetchone()["portfolio_id"]

    return _fetch_portfolio(conn, portfolio_id)


@router.patch("/portfolios/{portfolio_id}")
def rename_portfolio(
    portfolio_id: int,
    body: PortfolioNameRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    name = body.portfolio_name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Portfolio name is required")

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE portfolio SET portfolio_name = %s WHERE portfolio_id = %s",
                (name, portfolio_id),
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")

    return _fetch_portfolio(conn, portfolio_id)


@router.delete("/portfolios/{portfolio_id}")
def delete_portfolio(
    portfolio_id: int,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    try:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("DELETE FROM portfolio WHERE portfolio_id = %s", (portfolio_id,))
                if cur.rowcount == 0:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")
    except psycopg.errors.ForeignKeyViolation:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This portfolio has enrollment, offer, or settlement history, so it can't be deleted",
        )
    return {"ok": True}


@router.get("/devices/enrollable")
def list_enrollable_devices(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.serial_number, d.manufacturer, d.model,
                   d.rated_power_kw::float AS rated_power_kw,
                   d.status,
                   s.street AS site_street, s.city AS site_city,
                   u.user_id AS owner_id,
                   u.first_name || ' ' || u.last_name AS owner_name,
                   CASE
                       WHEN b.serial_number IS NOT NULL THEN 'battery'
                       WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
                       WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
                   END AS device_type,
                   ev.is_bidirectional,
                   e.enrollment_id,
                   e.portfolio_id,
                   p.portfolio_name,
                   e.enrolled_at,
                   e.revenue_share_pct::float AS revenue_share_pct
            FROM device d
            JOIN site s ON s.site_id = d.site_id
            JOIN app_user u ON u.user_id = s.owner_id
            LEFT JOIN battery b ON b.serial_number = d.serial_number
            LEFT JOIN solar_array sa ON sa.serial_number = d.serial_number
            LEFT JOIN ev_charger ev ON ev.serial_number = d.serial_number
            JOIN LATERAL (
                SELECT dv.result
                FROM device_verification dv
                WHERE dv.serial_number = d.serial_number
                ORDER BY dv.verified_on DESC, dv.verification_id DESC
                LIMIT 1
            ) v ON v.result = 'approved'
            LEFT JOIN enrollment e
                ON e.serial_number = d.serial_number AND e.ended_at IS NULL
            LEFT JOIN portfolio p ON p.portfolio_id = e.portfolio_id
            WHERE d.status <> 'retired'
            ORDER BY p.portfolio_name NULLS LAST, d.manufacturer, d.model, d.serial_number
            """
        )
        return cur.fetchall()


@router.post("/enrollments", status_code=status.HTTP_201_CREATED)
def enroll_device(
    body: EnrollDeviceRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(body.serial_number)
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM portfolio WHERE portfolio_id = %s", (body.portfolio_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")

            cur.execute("SELECT 1 FROM device WHERE serial_number = %s", (serial,))
            if not cur.fetchone():
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")

            cur.execute(
                """
                INSERT INTO enrollment (serial_number, portfolio_id, revenue_share_pct)
                VALUES (%s, %s, %s)
                RETURNING enrollment_id, serial_number, portfolio_id, enrolled_at,
                          ended_at, revenue_share_pct::float AS revenue_share_pct
                """,
                (serial, body.portfolio_id, body.revenue_share_pct),
            )
            return cur.fetchone()


@router.post("/enrollments/move", status_code=status.HTTP_201_CREATED)
def move_device(
    body: EnrollDeviceRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(body.serial_number)
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM portfolio WHERE portfolio_id = %s", (body.portfolio_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")

            cur.execute("SELECT 1 FROM device WHERE serial_number = %s", (serial,))
            if not cur.fetchone():
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")

            # Close any currently open enrollment before inserting the new one
            cur.execute(
                """
                UPDATE enrollment
                SET ended_at = CURRENT_TIMESTAMP
                WHERE serial_number = %s AND ended_at IS NULL
                """,
                (serial,),
            )

            cur.execute(
                """
                INSERT INTO enrollment (serial_number, portfolio_id, revenue_share_pct)
                VALUES (%s, %s, %s)
                RETURNING enrollment_id, serial_number, portfolio_id, enrolled_at,
                          ended_at, revenue_share_pct::float AS revenue_share_pct
                """,
                (serial, body.portfolio_id, body.revenue_share_pct),
            )
            return cur.fetchone()


@router.post("/enrollments/{enrollment_id}/end")
def end_enrollment(
    enrollment_id: int,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE enrollment
                SET ended_at = CURRENT_TIMESTAMP
                WHERE enrollment_id = %s AND ended_at IS NULL
                RETURNING enrollment_id, serial_number, portfolio_id, enrolled_at,
                          ended_at, revenue_share_pct::float AS revenue_share_pct
                """,
                (enrollment_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Active enrollment not found",
                )
            return row


@router.get("/devices/{serial_number}/enrollments")
def device_enrollment_history(
    serial_number: str,
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(serial_number)
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM device WHERE serial_number = %s", (serial,))
        if not cur.fetchone():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")

        cur.execute(
            """
            SELECT e.enrollment_id, e.portfolio_id, p.portfolio_name,
                   e.enrolled_at, e.ended_at,
                   e.revenue_share_pct::float AS revenue_share_pct
            FROM enrollment e
            JOIN portfolio p ON p.portfolio_id = e.portfolio_id
            WHERE e.serial_number = %s
            ORDER BY e.enrolled_at DESC, e.enrollment_id DESC
            """,
            (serial,),
        )
        return cur.fetchall()
