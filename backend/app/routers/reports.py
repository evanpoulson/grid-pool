"""Track B: Operator overview, fleet capacity, dispatch history, and revenue reports."""

from fastapi import APIRouter, Depends, Query
import psycopg

from app.auth import CurrentUser, require_operator
from app.db import get_conn

router = APIRouter(prefix="/operator", tags=["reports"])


@router.get("/reports/overview")
def operator_overview(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.serial_number, d.manufacturer, d.model,
                   u.first_name || ' ' || u.last_name AS owner_name,
                   COALESCE(v.result, 'pending') AS verification_status
            FROM device d
            JOIN site s ON s.site_id = d.site_id
            JOIN app_user u ON u.user_id = s.owner_id
            LEFT JOIN LATERAL (
                SELECT dv.result, dv.verified_on
                FROM device_verification dv
                WHERE dv.serial_number = d.serial_number
                ORDER BY dv.verified_on DESC, dv.verification_id DESC
                LIMIT 1
            ) v ON TRUE
            WHERE d.status <> 'retired'
              AND (v.result IS NULL OR v.result = 'rejected')
            ORDER BY v.result NULLS FIRST, d.install_date
            """
        )
        queue_rows = cur.fetchall()

        cur.execute(
            """
            SELECT portfolio_id, portfolio_name, online_devices,
                   total_capacity_kw::float AS total_capacity_kw
            FROM portfolio_capacity
            ORDER BY portfolio_id
            """
        )
        portfolios = cur.fetchall()

        cur.execute(
            """
            SELECT i.interval_id, i.start_time, i.end_time,
                   i.pool_price::float AS pool_price,
                   i.status,
                   (SELECT COUNT(*) FROM offers o WHERE o.interval_id = i.interval_id) AS offer_count,
                   (SELECT COUNT(*) FROM dispatched x WHERE x.interval_id = i.interval_id) AS dispatched_count
            FROM dispatch_interval i
            ORDER BY CASE i.status
                         WHEN 'active' THEN 0
                         WHEN 'cleared' THEN 1
                         WHEN 'upcoming' THEN 2
                         ELSE 3
                     END,
                     CASE WHEN i.status = 'upcoming' THEN i.start_time END ASC,
                     i.start_time DESC
            LIMIT 1
            """
        )
        current_interval = cur.fetchone()

        cur.execute(
            """
            SELECT COUNT(*) FILTER (WHERE status = 'pending') AS pending_count,
                   COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0)::float AS pending_total
            FROM payment
            """
        )
        payouts = cur.fetchone()

    return {
        "verification_count": len(queue_rows),
        "verification_preview": queue_rows[:5],
        "portfolios": portfolios,
        "total_online_devices": sum(p["online_devices"] for p in portfolios),
        "total_online_capacity_kw": round(sum(p["total_capacity_kw"] for p in portfolios), 2),
        "current_interval": current_interval,
        "pending_payouts_count": payouts["pending_count"],
        "pending_payouts_total": payouts["pending_total"],
    }


@router.get("/reports/capacity")
def capacity_report(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT portfolio_id, portfolio_name, online_devices,
                   total_capacity_kw::float AS total_capacity_kw
            FROM portfolio_capacity
            ORDER BY portfolio_id
            """
        )
        portfolios = cur.fetchall()

        cur.execute(
            """
            SELECT CASE
                       WHEN b.serial_number IS NOT NULL THEN 'battery'
                       WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
                       WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
                   END AS device_type,
                   COUNT(*) AS online_devices,
                   COALESCE(
                       SUM(CASE WHEN ev.is_bidirectional = FALSE THEN 0 ELSE d.rated_power_kw END),
                       0
                   )::float AS capacity_kw
            FROM enrollment e
            JOIN device d ON d.serial_number = e.serial_number
            LEFT JOIN battery b ON b.serial_number = d.serial_number
            LEFT JOIN solar_array sa ON sa.serial_number = d.serial_number
            LEFT JOIN ev_charger ev ON ev.serial_number = d.serial_number
            WHERE e.ended_at IS NULL
              AND d.status = 'online'
            GROUP BY 1
            ORDER BY 1
            """
        )
        by_device_type = cur.fetchall()

    return {
        "portfolios": portfolios,
        "by_device_type": by_device_type,
        "total_online_devices": sum(p["online_devices"] for p in portfolios),
        "total_capacity_kw": round(sum(p["total_capacity_kw"] for p in portfolios), 2),
    }


@router.get("/reports/dispatch-history")
def dispatch_history_report(
    days: int | None = Query(default=None, ge=1, le=3650),
    portfolio_id: int | None = Query(default=None),
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    clauses: list[str] = []
    params: list[object] = []

    if days is not None:
        clauses.append("i.start_time >= CURRENT_TIMESTAMP - make_interval(days => %s)")
        params.append(days)
    if portfolio_id is not None:
        clauses.append("f.portfolio_id = %s")
        params.append(portfolio_id)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT i.interval_id, i.start_time, i.end_time, i.status,
                   f.portfolio_id, p.portfolio_name,
                   f.offered_kw::float AS offered_kw,
                   f.offer_price::float AS offer_price,
                   i.pool_price::float AS pool_price,
                   COALESCE(SUM(e.energy_kwh), 0)::float AS delivered_kwh
            FROM offers f
            JOIN dispatch_interval i ON i.interval_id = f.interval_id
            JOIN portfolio p ON p.portfolio_id = f.portfolio_id
            LEFT JOIN delivered_energy e
                ON e.interval_id = f.interval_id
               AND e.portfolio_id = f.portfolio_id
            {where_sql}
            GROUP BY i.interval_id, i.start_time, i.end_time, i.status,
                     f.portfolio_id, p.portfolio_name,
                     f.offered_kw, f.offer_price, i.pool_price
            ORDER BY i.start_time DESC, p.portfolio_id
            """,
            params,
        )
        return cur.fetchall()


@router.get("/reports/revenue")
def revenue_report(
    days: int | None = Query(default=None, ge=1, le=3650),
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    date_filter = ""
    params: list[object] = []
    if days is not None:
        date_filter = "WHERE i.start_time >= CURRENT_TIMESTAMP - make_interval(days => %s)"
        params.append(days)

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT t.settlement_id, i.interval_id, i.start_time, i.end_time,
                   t.portfolio_id, p.portfolio_name,
                   t.total_revenue::float AS total_revenue,
                   COALESCE(SUM(y.amount), 0)::float AS paid_to_owners,
                   (t.total_revenue - COALESCE(SUM(y.amount), 0))::float AS gridpool_fee
            FROM settlement t
            JOIN dispatch_interval i ON i.interval_id = t.interval_id
            JOIN portfolio p ON p.portfolio_id = t.portfolio_id
            LEFT JOIN payment y ON y.settlement_id = t.settlement_id
            {date_filter}
            GROUP BY t.settlement_id, i.interval_id, i.start_time, i.end_time,
                     t.portfolio_id, p.portfolio_name, t.total_revenue
            ORDER BY i.start_time DESC, p.portfolio_name
            """,
            params,
        )
        settlements = cur.fetchall()

        cur.execute(
            f"""
            SELECT TO_CHAR(i.start_time AT TIME ZONE 'America/Edmonton', 'YYYY-MM-DD') AS day,
                   COALESCE(SUM(e.energy_kwh), 0)::float AS delivered_kwh
            FROM delivered_energy e
            JOIN dispatch_interval i ON i.interval_id = e.interval_id
            {date_filter}
            GROUP BY 1
            ORDER BY 1
            """,
            params,
        )
        daily_delivered = cur.fetchall()

        cur.execute(
            f"""
            SELECT COALESCE(SUM(f.offered_kw), 0)::float AS total_offered_kw,
                   COALESCE((
                       SELECT SUM(de.energy_kwh)
                       FROM delivered_energy de
                       JOIN dispatch_interval i2 ON i2.interval_id = de.interval_id
                       {"WHERE i2.start_time >= CURRENT_TIMESTAMP - make_interval(days => %s)" if days is not None else ""}
                   ), 0)::float AS total_delivered_kwh
            FROM offers f
            JOIN dispatch_interval i ON i.interval_id = f.interval_id
            {date_filter}
            """,
            (params + params) if days is not None else [],
        )
        delivery_totals = cur.fetchone()

    total_revenue = round(sum(s["total_revenue"] for s in settlements), 2)
    paid_to_owners = round(sum(s["paid_to_owners"] for s in settlements), 2)
    gridpool_fee = round(sum(s["gridpool_fee"] for s in settlements), 2)

    return {
        "settlements": settlements,
        "daily_delivered": daily_delivered,
        "totals": {
            "total_revenue": total_revenue,
            "paid_to_owners": paid_to_owners,
            "gridpool_fee": gridpool_fee,
            "total_offered_kw": delivery_totals["total_offered_kw"],
            "total_delivered_kwh": delivery_totals["total_delivered_kwh"],
        },
    }
