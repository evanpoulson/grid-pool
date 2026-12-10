"""Track A: Operator device verification queue and approve/reject actions.

See docs/functional-design.md for the exact endpoint list under /api/operator/verifications.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
import psycopg
from pydantic import BaseModel, Field

from app.auth import CurrentUser, require_full_operator, require_operator
from app.db import get_conn
from app.routers.owner import _format_serial

router = APIRouter(prefix="/operator", tags=["verifications"])


class VerificationRequest(BaseModel):
    serial_number: str = Field(min_length=1, max_length=40)
    result: Literal["approved", "rejected"]
    notes: str | None = Field(default=None, max_length=200)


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


@router.post("/verifications", status_code=status.HTTP_201_CREATED)
def record_verification(
    body: VerificationRequest,
    user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    serial = _format_serial(body.serial_number)
    notes = body.notes.strip() if body.notes and body.notes.strip() else None
    if body.result == "rejected" and not notes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add a note explaining the rejection so the owner knows what to fix",
        )

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("SELECT status FROM device WHERE serial_number = %s", (serial,))
            device = cur.fetchone()
            if not device:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
            if device["status"] == "retired":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This device is retired and can't be verified",
                )

            cur.execute(
                """
                INSERT INTO device_verification (serial_number, operator_id, result, notes)
                VALUES (%s, %s, %s, %s)
                RETURNING verification_id, serial_number, verified_on, result, notes
                """,
                (serial, user.user_id, body.result, notes),
            )
            return cur.fetchone()


@router.get("/devices/{serial_number}/verifications")
def device_verifications(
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
            SELECT dv.verification_id, dv.verified_on, dv.result, dv.notes,
                   u.first_name || ' ' || u.last_name AS operator_name
            FROM device_verification dv
            JOIN app_user u ON u.user_id = dv.operator_id
            WHERE dv.serial_number = %s
            ORDER BY dv.verified_on DESC, dv.verification_id DESC
            """,
            (serial,),
        )
        return cur.fetchall()
