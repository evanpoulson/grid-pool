"""Track A: Owner sites, devices, readings, dispatches, payments, and payout trace.

See docs/functional-design.md for the exact endpoint list under /api/owner.
"""

from fastapi import APIRouter, Depends
import psycopg

from app.auth import CurrentUser, require_owner
from app.db import get_conn

router = APIRouter(prefix="/owner", tags=["owner"])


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
