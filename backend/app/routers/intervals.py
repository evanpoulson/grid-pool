"""Track B: Dispatch intervals, offers, dispatch, telemetry simulator, settlement, and payouts."""

from datetime import datetime, timedelta
from decimal import Decimal
import random
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
import psycopg
from pydantic import BaseModel, Field

from app.auth import CurrentUser, require_full_operator, require_operator
from app.db import get_conn

router = APIRouter(prefix="/operator", tags=["intervals"])

EDMONTON_TZ = ZoneInfo("America/Edmonton")


class CreateIntervalRequest(BaseModel):
    start_time: datetime
    end_time: datetime | None = None


class PrepareOfferRequest(BaseModel):
    portfolio_id: int
    offer_price: Decimal = Field(ge=0, le=99999)


class UpdateOfferPriceRequest(BaseModel):
    offer_price: Decimal = Field(ge=0, le=99999)


class ClearIntervalRequest(BaseModel):
    pool_price: Decimal = Field(ge=0, le=99999)


class PayPendingRequest(BaseModel):
    payment_id: int | None = None


def _interval_detail(conn: psycopg.Connection, interval_id: int):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT interval_id, start_time, end_time,
                   pool_price::float AS pool_price,
                   status
            FROM dispatch_interval
            WHERE interval_id = %s
            """,
            (interval_id,),
        )
        interval = cur.fetchone()
        if not interval:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interval not found")

        cur.execute(
            """
            SELECT o.portfolio_id, p.portfolio_name,
                   o.offered_kw::float AS offered_kw,
                   o.offer_price::float AS offer_price,
                   (SELECT COUNT(*)
                    FROM dispatched x
                    JOIN enrollment e
                      ON e.serial_number = x.serial_number
                     AND e.portfolio_id = o.portfolio_id
                     AND e.enrolled_at <= i.end_time
                     AND (e.ended_at IS NULL OR e.ended_at > i.end_time)
                    WHERE x.interval_id = o.interval_id) AS dispatched_count,
                   (SELECT COUNT(DISTINCT r.serial_number)
                    FROM reading r
                    JOIN dispatched x
                      ON x.serial_number = r.serial_number
                     AND x.interval_id = r.interval_id
                    JOIN enrollment e
                      ON e.serial_number = r.serial_number
                     AND e.portfolio_id = o.portfolio_id
                     AND e.enrolled_at <= r.reading_time
                     AND (e.ended_at IS NULL OR e.ended_at > r.reading_time)
                    WHERE r.interval_id = o.interval_id) AS reading_count
            FROM offers o
            JOIN portfolio p ON p.portfolio_id = o.portfolio_id
            JOIN dispatch_interval i ON i.interval_id = o.interval_id
            WHERE o.interval_id = %s
            ORDER BY p.portfolio_id
            """,
            (interval_id,),
        )
        offers = cur.fetchall()

        cur.execute(
            """
            SELECT x.serial_number, d.manufacturer, d.model,
                   CASE
                       WHEN b.serial_number IS NOT NULL THEN 'battery'
                       WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
                       WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
                   END AS device_type,
                   p.portfolio_id, p.portfolio_name,
                   u.first_name || ' ' || u.last_name AS owner_name,
                   x.command,
                   x.target_kw::float AS target_kw,
                   r.power_kw::float AS power_kw,
                   r.energy_kwh::float AS energy_kwh,
                   r.reading_time
            FROM dispatched x
            JOIN dispatch_interval i ON i.interval_id = x.interval_id
            JOIN device d ON d.serial_number = x.serial_number
            JOIN site s ON s.site_id = d.site_id
            JOIN app_user u ON u.user_id = s.owner_id
            LEFT JOIN battery b ON b.serial_number = d.serial_number
            LEFT JOIN solar_array sa ON sa.serial_number = d.serial_number
            LEFT JOIN ev_charger ev ON ev.serial_number = d.serial_number
            LEFT JOIN enrollment e
                ON e.serial_number = x.serial_number
               AND e.enrolled_at <= i.end_time
               AND (e.ended_at IS NULL OR e.ended_at > i.end_time)
            LEFT JOIN portfolio p ON p.portfolio_id = e.portfolio_id
            LEFT JOIN LATERAL (
                SELECT r1.power_kw, r1.energy_kwh, r1.reading_time
                FROM reading r1
                WHERE r1.serial_number = x.serial_number
                  AND r1.interval_id = x.interval_id
                ORDER BY r1.reading_time DESC
                LIMIT 1
            ) r ON TRUE
            WHERE x.interval_id = %s
            ORDER BY p.portfolio_name NULLS LAST, x.serial_number
            """,
            (interval_id,),
        )
        dispatches = cur.fetchall()

        settlement_preview = []
        if interval["status"] == "cleared" and interval["pool_price"] is not None:
            cur.execute(
                """
                SELECT de.portfolio_id, p.portfolio_name,
                       de.owner_id,
                       u.first_name || ' ' || u.last_name AS owner_name,
                       SUM(de.energy_kwh)::float AS energy_kwh,
                       ROUND(SUM(de.energy_kwh / 1000 * i.pool_price * de.revenue_share_pct / 100), 2)::float AS amount
                FROM delivered_energy de
                JOIN dispatch_interval i ON i.interval_id = de.interval_id
                JOIN portfolio p ON p.portfolio_id = de.portfolio_id
                JOIN app_user u ON u.user_id = de.owner_id
                WHERE de.interval_id = %s
                GROUP BY de.portfolio_id, p.portfolio_name, de.owner_id, u.first_name, u.last_name
                ORDER BY de.portfolio_id, u.last_name, u.first_name
                """,
                (interval_id,),
            )
            settlement_preview = cur.fetchall()

        settlements = []
        if interval["status"] == "settled":
            cur.execute(
                """
                SELECT t.settlement_id, t.portfolio_id, p.portfolio_name, t.settled_on,
                       t.total_revenue::float AS total_revenue,
                       COALESCE(SUM(y.amount), 0)::float AS paid_to_owners,
                       (t.total_revenue - COALESCE(SUM(y.amount), 0))::float AS gridpool_fee,
                       COUNT(y.payment_id) AS payment_count
                FROM settlement t
                JOIN portfolio p ON p.portfolio_id = t.portfolio_id
                LEFT JOIN payment y ON y.settlement_id = t.settlement_id
                WHERE t.interval_id = %s
                GROUP BY t.settlement_id, t.portfolio_id, p.portfolio_name, t.settled_on, t.total_revenue
                ORDER BY t.portfolio_id
                """,
                (interval_id,),
            )
            settlements = cur.fetchall()

    return {
        "interval": interval,
        "offers": offers,
        "dispatches": dispatches,
        "settlement_preview": settlement_preview,
        "settlements": settlements,
    }


@router.get("/intervals")
def list_intervals(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT i.interval_id, i.start_time, i.end_time,
                   i.pool_price::float AS pool_price,
                   i.status,
                   (SELECT COUNT(*) FROM offers o WHERE o.interval_id = i.interval_id) AS offer_count,
                   (SELECT COUNT(*) FROM dispatched x WHERE x.interval_id = i.interval_id) AS dispatched_count,
                   (SELECT COUNT(DISTINCT r.serial_number) FROM reading r WHERE r.interval_id = i.interval_id) AS reading_count,
                   (SELECT COUNT(*) FROM settlement t WHERE t.interval_id = i.interval_id) AS settlement_count
            FROM dispatch_interval i
            ORDER BY i.start_time DESC
            """
        )
        return cur.fetchall()


@router.get("/intervals/{interval_id}")
def get_interval(
    interval_id: int,
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    return _interval_detail(conn, interval_id)


@router.post("/intervals", status_code=status.HTTP_201_CREATED)
def create_interval(
    body: CreateIntervalRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    start = body.start_time
    if start.tzinfo is None:
        start = start.replace(tzinfo=EDMONTON_TZ)
    end = body.end_time
    if end is None:
        end = start + timedelta(hours=1)
    elif end.tzinfo is None:
        end = end.replace(tzinfo=EDMONTON_TZ)

    if end <= start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End time must be after start time",
        )

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT 1
                FROM dispatch_interval
                WHERE start_time < %s AND end_time > %s
                LIMIT 1
                """,
                (end, start),
            )
            if cur.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="That time overlaps with an existing dispatch interval",
                )

            cur.execute(
                """
                INSERT INTO dispatch_interval (start_time, end_time)
                VALUES (%s, %s)
                RETURNING interval_id, start_time, end_time,
                          pool_price::float AS pool_price, status
                """,
                (start, end),
            )
            row = cur.fetchone()

    return {
        **row,
        "offer_count": 0,
        "dispatched_count": 0,
        "reading_count": 0,
        "settlement_count": 0,
    }


@router.post("/intervals/{interval_id}/offers", status_code=status.HTTP_201_CREATED)
def submit_offer(
    interval_id: int,
    body: PrepareOfferRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "CALL prepare_offer(%s, %s, %s)",
                (body.portfolio_id, interval_id, body.offer_price),
            )
    return _interval_detail(conn, interval_id)


@router.patch("/intervals/{interval_id}/offers/{portfolio_id}")
def update_offer_price(
    interval_id: int,
    portfolio_id: int,
    body: UpdateOfferPriceRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "SELECT status FROM dispatch_interval WHERE interval_id = %s",
                (interval_id,),
            )
            interval = cur.fetchone()
            if not interval:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interval not found")
            if interval["status"] != "upcoming":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Offer prices can only be edited while the interval is upcoming",
                )

            cur.execute(
                """
                UPDATE offers
                SET offer_price = %s
                WHERE portfolio_id = %s AND interval_id = %s
                """,
                (body.offer_price, portfolio_id, interval_id),
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offer not found")

    return _interval_detail(conn, interval_id)


@router.post("/intervals/{interval_id}/dispatch/{portfolio_id}")
def dispatch_portfolio_endpoint(
    interval_id: int,
    portfolio_id: int,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "CALL dispatch_portfolio(%s, %s)",
                (portfolio_id, interval_id),
            )
    return _interval_detail(conn, interval_id)


@router.post("/intervals/{interval_id}/simulate-readings")
def simulate_readings(
    interval_id: int,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT interval_id, start_time, end_time, status
                FROM dispatch_interval
                WHERE interval_id = %s
                """,
                (interval_id,),
            )
            interval = cur.fetchone()
            if not interval:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interval not found")
            if interval["status"] != "active":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Readings can only be simulated while the interval is active",
                )

            cur.execute(
                """
                SELECT x.serial_number, x.command, x.target_kw::float AS target_kw,
                       CASE
                           WHEN b.serial_number IS NOT NULL THEN 'battery'
                           WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
                           WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
                       END AS device_type,
                       b.energy_capacity_kwh::float AS energy_capacity_kwh,
                       b.state_of_charge::float AS state_of_charge
                FROM dispatched x
                LEFT JOIN battery b ON b.serial_number = x.serial_number
                LEFT JOIN solar_array sa ON sa.serial_number = x.serial_number
                LEFT JOIN ev_charger ev ON ev.serial_number = x.serial_number
                WHERE x.interval_id = %s
                  AND NOT EXISTS (
                      SELECT 1 FROM reading r
                      WHERE r.serial_number = x.serial_number
                        AND r.interval_id = x.interval_id
                  )
                ORDER BY x.serial_number
                """,
                (interval_id,),
            )
            missing = cur.fetchall()
            if not missing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="All dispatched devices already have readings for this interval",
                )

            local_start = interval["start_time"].astimezone(EDMONTON_TZ)
            hours = max((interval["end_time"] - interval["start_time"]).total_seconds() / 3600.0, 0.25)
            is_dark = local_start.hour < 6 or local_start.hour >= 18

            inserted = 0
            for dev in missing:
                rng = random.Random(f"{interval_id}:{dev['serial_number']}")
                if dev["command"] == "curtail":
                    power_kw = round(-rng.uniform(0.15, 0.35), 2)
                    energy_kwh = round(power_kw * hours, 3)
                elif dev["device_type"] == "solar_array" and is_dark:
                    power_kw = 0.0
                    energy_kwh = 0.0
                elif dev["device_type"] == "solar_array":
                    factor = rng.uniform(0.55, 0.85)
                    power_kw = round(dev["target_kw"] * factor, 2)
                    energy_kwh = round(power_kw * hours * rng.uniform(0.94, 0.99), 3)
                else:
                    factor = rng.uniform(0.84, 0.97)
                    power_kw = round(dev["target_kw"] * factor, 2)
                    energy_kwh = round(power_kw * hours * rng.uniform(0.95, 0.99), 3)

                cur.execute(
                    """
                    INSERT INTO reading (serial_number, reading_time, power_kw, energy_kwh, interval_id)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (dev["serial_number"], interval["end_time"], power_kw, energy_kwh, interval_id),
                )
                inserted += 1

                if dev["device_type"] == "battery" and dev["energy_capacity_kwh"]:
                    current_soc = dev["state_of_charge"] if dev["state_of_charge"] is not None else 80.0
                    drop = (energy_kwh / dev["energy_capacity_kwh"]) * 100.0
                    new_soc = round(max(10.0, min(100.0, current_soc - drop)), 2)
                    cur.execute(
                        "UPDATE battery SET state_of_charge = %s WHERE serial_number = %s",
                        (new_soc, dev["serial_number"]),
                    )

    detail = _interval_detail(conn, interval_id)
    return {**detail, "simulated_count": inserted}


@router.post("/intervals/{interval_id}/clear")
def clear_interval(
    interval_id: int,
    body: ClearIntervalRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "SELECT status FROM dispatch_interval WHERE interval_id = %s",
                (interval_id,),
            )
            interval = cur.fetchone()
            if not interval:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interval not found")
            if interval["status"] == "settled":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This interval is already settled",
                )
            if interval["status"] == "upcoming":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Dispatch at least one portfolio before recording a pool price",
                )

            cur.execute(
                """
                UPDATE dispatch_interval
                SET pool_price = %s, status = 'cleared'
                WHERE interval_id = %s
                """,
                (body.pool_price, interval_id),
            )

    return _interval_detail(conn, interval_id)


@router.post("/intervals/{interval_id}/settle")
def settle_interval_endpoint(
    interval_id: int,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("CALL settle_interval(%s)", (interval_id,))
    return _interval_detail(conn, interval_id)


@router.get("/payments")
def list_operator_payments(
    payment_status: Literal["pending", "paid", "failed"] | None = Query(default=None, alias="status"),
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT COUNT(*) AS all_count,
                   COUNT(*) FILTER (WHERE status = 'pending') AS pending_count,
                   COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0)::float AS pending_total,
                   COUNT(*) FILTER (WHERE status = 'paid') AS paid_count,
                   COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::float AS paid_total,
                   COUNT(*) FILTER (
                       WHERE status = 'paid'
                         AND date_trunc('month', paid_on) = date_trunc('month', CURRENT_DATE)
                   ) AS paid_this_month_count,
                   COALESCE(SUM(amount) FILTER (
                       WHERE status = 'paid'
                         AND date_trunc('month', paid_on) = date_trunc('month', CURRENT_DATE)
                   ), 0)::float AS paid_this_month_total,
                   COUNT(*) FILTER (WHERE status = 'failed') AS failed_count,
                   COALESCE(SUM(amount) FILTER (WHERE status = 'failed'), 0)::float AS failed_total
            FROM payment
            """
        )
        summary = cur.fetchone()

        params: list[object] = []
        where_clause = ""
        if payment_status is not None:
            where_clause = "WHERE y.status = %s"
            params.append(payment_status)

        cur.execute(
            f"""
            SELECT y.payment_id, y.amount::float AS amount, y.status, y.paid_on,
                   y.settlement_id, t.settled_on,
                   y.owner_id,
                   u.first_name || ' ' || u.last_name AS owner_name,
                   o.payout_method,
                   i.interval_id, i.start_time, i.end_time,
                   p.portfolio_id, p.portfolio_name
            FROM payment y
            JOIN settlement t ON t.settlement_id = y.settlement_id
            JOIN dispatch_interval i ON i.interval_id = t.interval_id
            JOIN portfolio p ON p.portfolio_id = t.portfolio_id
            JOIN owner o ON o.user_id = y.owner_id
            JOIN app_user u ON u.user_id = y.owner_id
            {where_clause}
            ORDER BY CASE y.status WHEN 'pending' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END,
                     i.start_time DESC, y.payment_id DESC
            """,
            params,
        )
        payments = cur.fetchall()

    return {"summary": summary, "payments": payments}


@router.post("/payments/pay-pending")
def pay_pending_payments(
    body: PayPendingRequest | None = None,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    payment_id = body.payment_id if body else None
    with conn.transaction():
        with conn.cursor() as cur:
            if payment_id is not None:
                cur.execute(
                    """
                    UPDATE payment
                    SET status = 'paid', paid_on = CURRENT_DATE
                    WHERE payment_id = %s AND status IN ('pending', 'failed')
                    RETURNING payment_id, amount::float AS amount
                    """,
                    (payment_id,),
                )
                rows = cur.fetchall()
                if not rows:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Pending or failed payment not found",
                    )
            else:
                cur.execute(
                    """
                    UPDATE payment
                    SET status = 'paid', paid_on = CURRENT_DATE
                    WHERE status = 'pending'
                    RETURNING payment_id, amount::float AS amount
                    """
                )
                rows = cur.fetchall()

    total_paid = round(sum(r["amount"] for r in rows), 2)
    return {"paid_count": len(rows), "total_paid": total_paid}
