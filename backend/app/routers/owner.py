"""Track A: Owner sites, devices, readings, dispatches, payments, and payout trace.

See docs/functional-design.md for the exact endpoint list under /api/owner.
"""

from typing import Literal

from fastapi import APIRouter, Depends, status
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
