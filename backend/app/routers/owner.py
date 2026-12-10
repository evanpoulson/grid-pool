"""Track A: Owner sites, devices, readings, dispatches, payments, and payout trace.

See docs/functional-design.md for the exact endpoint list under /api/owner.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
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
