"""Track A: Operator device verification queue and approve/reject actions.

See docs/functional-design.md for the exact endpoint list under /api/operator/verifications.
"""

from fastapi import APIRouter, Depends
import psycopg

from app.auth import CurrentUser, require_operator
from app.db import get_conn

router = APIRouter(prefix="/operator", tags=["verifications"])


@router.get("/verifications/queue")
def verification_queue(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.serial_number, d.manufacturer, d.model, d.rated_power_kw, d.install_date,
                   d.status, s.street AS site_street, s.city AS site_city,
                   u.user_id AS owner_id, u.first_name || ' ' || u.last_name AS owner_name,
                   CASE
                       WHEN b.serial_number IS NOT NULL THEN 'battery'
                       WHEN sa.serial_number IS NOT NULL THEN 'solar_array'
                       WHEN ev.serial_number IS NOT NULL THEN 'ev_charger'
                   END AS device_type,
                   b.energy_capacity_kwh, sa.panel_count, sa.peak_output_kw,
                   ev.max_charge_kw, ev.is_bidirectional,
                   COALESCE(v.result, 'pending') AS verification_status,
                   v.notes AS verification_notes,
                   v.verified_on,
                   COALESCE(dup.serials, '{}') AS same_model_serials
            FROM device d
            JOIN site s ON s.site_id = d.site_id
            JOIN app_user u ON u.user_id = s.owner_id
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
            -- other devices this owner already has with the same make and model
            LEFT JOIN LATERAL (
                SELECT ARRAY_AGG(d2.serial_number ORDER BY d2.serial_number) AS serials
                FROM device d2
                JOIN site s2 ON s2.site_id = d2.site_id
                WHERE s2.owner_id = s.owner_id
                  AND d2.serial_number <> d.serial_number
                  AND LOWER(d2.manufacturer) = LOWER(d.manufacturer)
                  AND LOWER(d2.model) = LOWER(d.model)
            ) dup ON TRUE
            WHERE d.status <> 'retired'
              AND (v.result IS NULL OR v.result = 'rejected')
            ORDER BY v.result NULLS FIRST, d.install_date
            """
        )
        return cur.fetchall()
