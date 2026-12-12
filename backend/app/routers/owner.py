"""Track A: Owner sites, devices, readings, dispatches, payments, and payout trace.

See docs/functional-design.md for the exact endpoint list under /api/owner.
"""

from datetime import date
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
import psycopg
from pydantic import BaseModel, Field

from app.auth import CurrentUser, require_owner
from app.db import get_conn
from app.routers.auth import _format_postal_code

router = APIRouter(prefix="/owner", tags=["owner"])


class SiteRequest(BaseModel):
    site_type: Literal["residential", "commercial"]
    street: str = Field(min_length=1, max_length=100)
    city: str = Field(min_length=1, max_length=50)
    postal_code: str = Field(min_length=6, max_length=7)


class DeviceRequest(BaseModel):
    device_type: Literal["battery", "solar_array", "ev_charger"]
    serial_number: str = Field(min_length=1, max_length=40)
    manufacturer: str = Field(min_length=1, max_length=50)
    model: str = Field(min_length=1, max_length=50)
    rated_power_kw: float = Field(gt=0)
    install_date: date
    site_id: int
    # subtype fields, only the ones for device_type are used
    energy_capacity_kwh: float | None = Field(default=None, gt=0)
    state_of_charge: float | None = Field(default=None, ge=0, le=100)
    panel_count: int | None = Field(default=None, gt=0)
    peak_output_kw: float | None = Field(default=None, gt=0)
    max_charge_kw: float | None = Field(default=None, gt=0)
    is_bidirectional: bool = False


class DeviceStatusRequest(BaseModel):
    status: Literal["online", "offline"]


class PayoutMethodRequest(BaseModel):
    payout_method: Literal["direct_deposit", "e_transfer", "cheque"]


@router.patch("/payout-method")
def update_payout_method(
    body: PayoutMethodRequest,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE owner SET payout_method = %s WHERE user_id = %s",
                (body.payout_method, user.user_id),
            )
    return {"payout_method": body.payout_method}


@router.get("/sites")
def list_sites(
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT s.site_id, s.site_type, s.street, s.city, s.postal_code,
                   COUNT(d.serial_number)::int AS device_count
            FROM site s
            LEFT JOIN device d ON d.site_id = s.site_id
            WHERE s.owner_id = %s
            GROUP BY s.site_id
            ORDER BY s.site_id
            """,
            (user.user_id,),
        )
        return cur.fetchall()


@router.post("/sites", status_code=status.HTTP_201_CREATED)
def add_site(
    body: SiteRequest,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    postal_code = _format_postal_code(body.postal_code)

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO site (site_type, street, city, postal_code, owner_id)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING site_id, site_type, street, city, postal_code
                """,
                (body.site_type, body.street.strip(), body.city.strip(), postal_code, user.user_id),
            )
            site = cur.fetchone()

    return {**site, "device_count": 0}


@router.delete("/sites/{site_id}")
def delete_site(
    site_id: int,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            # lock this owner's sites so two deletes at once can't remove the last one
            cur.execute(
                "SELECT site_id FROM site WHERE owner_id = %s FOR UPDATE",
                (user.user_id,),
            )
            owned = [row["site_id"] for row in cur.fetchall()]
            if site_id not in owned:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Site not found")

            cur.execute("SELECT COUNT(*)::int AS n FROM device WHERE site_id = %s", (site_id,))
            device_count = cur.fetchone()["n"]
            if device_count > 0:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"This site still has {device_count} device(s) registered, so it can't be deleted",
                )

            if len(owned) == 1:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="You can't delete your only site. Add another site first",
                )

            cur.execute("DELETE FROM site WHERE site_id = %s", (site_id,))

    return {"ok": True}


DEVICE_SELECT = """
    SELECT d.serial_number, d.manufacturer, d.model, d.rated_power_kw, d.install_date,
           d.status, d.site_id, s.street AS site_street,
           CASE
               WHEN b.serial_number IS NOT NULL THEN 'battery'
               WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
               WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
           END AS device_type,
           b.energy_capacity_kwh, b.state_of_charge,
           sa.panel_count, sa.peak_output_kw,
           ev.max_charge_kw, ev.is_bidirectional,
           COALESCE(v.result, 'pending') AS verification_status,
           v.notes AS verification_notes,
           v.verified_on,
           p.portfolio_name
    FROM device d
    JOIN site s ON s.site_id = d.site_id
    LEFT JOIN battery b ON b.serial_number = d.serial_number
    LEFT JOIN solar_array sa ON sa.serial_number = d.serial_number
    LEFT JOIN ev_charger ev ON ev.serial_number = d.serial_number
    LEFT JOIN LATERAL (
        SELECT dv.result, dv.notes, dv.verified_on
        FROM device_verification dv
        WHERE dv.serial_number = d.serial_number
        ORDER BY dv.verified_on DESC, dv.verification_id DESC
        LIMIT 1
    ) v ON TRUE
    LEFT JOIN enrollment e ON e.serial_number = d.serial_number AND e.ended_at IS NULL
    LEFT JOIN portfolio p ON p.portfolio_id = e.portfolio_id
    WHERE s.owner_id = %s
"""


@router.get("/devices")
def list_devices(
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(DEVICE_SELECT + " ORDER BY s.site_id, d.install_date", (user.user_id,))
        return cur.fetchall()


def _format_serial(raw: str) -> str:
    serial = re.sub(r"\s+", "", raw).upper()
    if not serial or len(serial) > 30:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Serial number must be 1 to 30 characters (spaces are removed)",
        )
    return serial


SERIAL_PATTERN = re.compile(r"^[A-Z0-9-]{6,30}$")


def _check_serial_format(serial: str) -> None:
    # only for new registrations; lookups just use _format_serial
    if not SERIAL_PATTERN.match(serial) or not any(c.isdigit() for c in serial):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Serial numbers are 6 to 30 letters, numbers or dashes with at least one number, like TSL-PW3-004417",
        )


@router.post("/devices", status_code=status.HTTP_201_CREATED)
def register_device(
    body: DeviceRequest,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(body.serial_number)
    _check_serial_format(serial)
    if body.install_date > date.today():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Install date can't be in the future",
        )
    if body.install_date.year < 1990:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Install date should be 1990 or later",
        )

    missing = {
        "battery": [("energy_capacity_kwh", "Energy capacity")],
        "solar_array": [("panel_count", "Panel count"), ("peak_output_kw", "Peak output")],
        "ev_charger": [("max_charge_kw", "Max charge rate")],
    }[body.device_type]
    for field, label in missing:
        if getattr(body, field) is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{label} is required")

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM site WHERE site_id = %s AND owner_id = %s",
                (body.site_id, user.user_id),
            )
            if not cur.fetchone():
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Site not found")

            cur.execute("SELECT 1 FROM device WHERE serial_number = %s", (serial,))
            if cur.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"A device with serial {serial} is already registered",
                )

            cur.execute(
                """
                INSERT INTO device
                    (serial_number, manufacturer, model, rated_power_kw, install_date, status, site_id)
                VALUES (%s, %s, %s, %s, %s, 'offline', %s)
                """,
                (
                    serial,
                    body.manufacturer.strip(),
                    body.model.strip(),
                    body.rated_power_kw,
                    body.install_date,
                    body.site_id,
                ),
            )

            if body.device_type == "battery":
                cur.execute(
                    """
                    INSERT INTO battery (serial_number, energy_capacity_kwh, state_of_charge)
                    VALUES (%s, %s, %s)
                    """,
                    (serial, body.energy_capacity_kwh, body.state_of_charge),
                )
            elif body.device_type == "solar_array":
                cur.execute(
                    "INSERT INTO solar_array (serial_number, panel_count, peak_output_kw) VALUES (%s, %s, %s)",
                    (serial, body.panel_count, body.peak_output_kw),
                )
            else:
                cur.execute(
                    "INSERT INTO ev_charger (serial_number, max_charge_kw, is_bidirectional) VALUES (%s, %s, %s)",
                    (serial, body.max_charge_kw, body.is_bidirectional),
                )

            cur.execute(DEVICE_SELECT + " AND d.serial_number = %s", (user.user_id, serial))
            return cur.fetchone()


def _lock_owned_device(cur: psycopg.Cursor, serial: str, owner_id: int) -> str:
    cur.execute(
        """
        SELECT d.status
        FROM device d
        JOIN site s ON s.site_id = d.site_id
        WHERE d.serial_number = %s AND s.owner_id = %s
        FOR UPDATE OF d
        """,
        (serial, owner_id),
    )
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    return row["status"]


@router.patch("/devices/{serial_number}/status")
def set_device_status(
    serial_number: str,
    body: DeviceStatusRequest,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(serial_number)

    with conn.transaction():
        with conn.cursor() as cur:
            current = _lock_owned_device(cur, serial, user.user_id)
            if current == "retired":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This device is retired, so its status can't be changed",
                )
            if body.status == "online":
                cur.execute(
                    """
                    SELECT result
                    FROM device_verification
                    WHERE serial_number = %s
                    ORDER BY verified_on DESC, verification_id DESC
                    LIMIT 1
                    """,
                    (serial,),
                )
                latest = cur.fetchone()
                if not latest or latest["result"] != "approved":
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="This device has to be approved by an operator before it can go online",
                    )
            cur.execute(
                "UPDATE device SET status = %s WHERE serial_number = %s",
                (body.status, serial),
            )
            cur.execute(DEVICE_SELECT + " AND d.serial_number = %s", (user.user_id, serial))
            return cur.fetchone()


@router.post("/devices/{serial_number}/retire")
def retire_device(
    serial_number: str,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(serial_number)

    with conn.transaction():
        with conn.cursor() as cur:
            current = _lock_owned_device(cur, serial, user.user_id)
            if current == "retired":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This device is already retired",
                )
            cur.execute(
                "UPDATE device SET status = 'retired' WHERE serial_number = %s",
                (serial,),
            )
            # leaving the portfolio keeps the old enrollment row as history
            cur.execute(
                """
                UPDATE enrollment
                SET ended_at = CURRENT_TIMESTAMP
                WHERE serial_number = %s AND ended_at IS NULL
                """,
                (serial,),
            )
            cur.execute(DEVICE_SELECT + " AND d.serial_number = %s", (user.user_id, serial))
            return cur.fetchone()


@router.get("/devices/{serial_number}/readings")
def device_readings(
    serial_number: str,
    limit: int = Query(default=100, ge=1, le=1000),
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(serial_number)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT 1 FROM device d
            JOIN site s ON s.site_id = d.site_id
            WHERE d.serial_number = %s AND s.owner_id = %s
            """,
            (serial, user.user_id),
        )
        if not cur.fetchone():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")

        cur.execute(
            """
            SELECT r.reading_time, r.power_kw, r.energy_kwh, r.interval_id,
                   i.start_time AS interval_start, i.end_time AS interval_end
            FROM reading r
            JOIN dispatch_interval i ON i.interval_id = r.interval_id
            WHERE r.serial_number = %s
            ORDER BY r.reading_time DESC
            LIMIT %s
            """,
            (serial, limit),
        )
        return cur.fetchall()


@router.get("/dispatches")
def list_dispatches(
    days: int | None = Query(default=None, ge=1, le=3650),
    serial_number: str | None = None,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    filters = ["s.owner_id = %s"]
    params: list = [user.user_id]
    if days is not None:
        filters.append("i.start_time >= CURRENT_TIMESTAMP - make_interval(days => %s)")
        params.append(days)
    if serial_number:
        filters.append("d.serial_number = %s")
        params.append(_format_serial(serial_number))

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT dp.interval_id, i.start_time, i.end_time, i.status AS interval_status, i.pool_price,
                   d.serial_number, d.manufacturer, d.model, s.street AS site_street,
                   dp.command, dp.target_kw,
                   -- delivered stays null until the interval has readings
                   CASE WHEN COUNT(r.reading_time) = 0 THEN NULL ELSE SUM(r.energy_kwh) END AS delivered_kwh
            FROM dispatched dp
            JOIN dispatch_interval i ON i.interval_id = dp.interval_id
            JOIN device d ON d.serial_number = dp.serial_number
            JOIN site s ON s.site_id = d.site_id
            LEFT JOIN reading r ON r.serial_number = dp.serial_number AND r.interval_id = dp.interval_id
            WHERE {" AND ".join(filters)}
            GROUP BY dp.interval_id, dp.serial_number, i.interval_id, d.serial_number, s.site_id
            ORDER BY i.start_time DESC, d.serial_number
            """,
            params,
        )
        return cur.fetchall()


@router.get("/payments")
def list_payments(
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p.payment_id, p.amount, p.status, p.paid_on,
                   st.settlement_id, st.settled_on, st.interval_id,
                   i.start_time, i.end_time, i.pool_price,
                   pf.portfolio_name
            FROM payment p
            JOIN settlement st ON st.settlement_id = p.settlement_id
            JOIN dispatch_interval i ON i.interval_id = st.interval_id
            JOIN portfolio pf ON pf.portfolio_id = st.portfolio_id
            WHERE p.owner_id = %s
            ORDER BY st.settled_on DESC, p.payment_id DESC
            """,
            (user.user_id,),
        )
        payments = cur.fetchall()

        cur.execute(
            "SELECT payments, paid, pending FROM owner_earnings WHERE owner_id = %s",
            (user.user_id,),
        )
        totals = cur.fetchone()

    return {"payments": payments, "totals": totals}


@router.get("/payments/{payment_id}/trace")
def trace_payment(
    payment_id: int,
    user: CurrentUser = Depends(require_owner),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p.payment_id, p.amount, p.status, p.paid_on,
                   st.settlement_id, st.settled_on, st.interval_id, st.portfolio_id,
                   i.start_time, i.end_time, i.pool_price,
                   pf.portfolio_name
            FROM payment p
            JOIN settlement st ON st.settlement_id = p.settlement_id
            JOIN dispatch_interval i ON i.interval_id = st.interval_id
            JOIN portfolio pf ON pf.portfolio_id = st.portfolio_id
            WHERE p.payment_id = %s AND p.owner_id = %s
            """,
            (payment_id, user.user_id),
        )
        payment = cur.fetchone()
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")

        # same rows settle_interval used to work out this payment
        cur.execute(
            """
            SELECT de.serial_number, d.manufacturer, d.model,
                   de.energy_kwh, de.revenue_share_pct,
                   de.energy_kwh / 1000 * %s * de.revenue_share_pct / 100 AS amount
            FROM delivered_energy de
            JOIN device d ON d.serial_number = de.serial_number
            WHERE de.interval_id = %s AND de.portfolio_id = %s AND de.owner_id = %s
            ORDER BY de.serial_number
            """,
            (payment["pool_price"], payment["interval_id"], payment["portfolio_id"], user.user_id),
        )
        devices = cur.fetchall()

    return {**payment, "devices": devices}
