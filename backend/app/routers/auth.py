from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
import psycopg
from pydantic import BaseModel, EmailStr, Field

from app.auth import (
    CurrentUser,
    clear_session_cookie,
    create_access_token,
    get_current_user,
    hash_password,
    set_session_cookie,
    verify_password,
)
from app.db import get_conn

router = APIRouter(tags=["auth"])


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class FirstSiteInput(BaseModel):
    site_type: Literal["residential", "commercial"]
    street: str = Field(min_length=1, max_length=100)
    city: str = Field(min_length=1, max_length=50)
    postal_code: str = Field(min_length=6, max_length=7)


class OwnerSignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=100)
    first_name: str = Field(min_length=1, max_length=50)
    last_name: str = Field(min_length=1, max_length=50)
    payout_method: Literal["direct_deposit", "e_transfer", "cheque"]
    phone_number: str | None = Field(default=None, max_length=20)
    site: FirstSiteInput


class ProfileUpdateRequest(BaseModel):
    email: EmailStr | None = None
    first_name: str | None = Field(default=None, min_length=1, max_length=50)
    last_name: str | None = Field(default=None, min_length=1, max_length=50)


class PhoneRequest(BaseModel):
    phone_number: str = Field(min_length=7, max_length=20)


def _format_postal_code(raw: str) -> str:
    cleaned = raw.strip().upper().replace(" ", "")
    if len(cleaned) != 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Postal code must be 6 characters (for example, T2N 1N4)",
        )
    return f"{cleaned[:3]} {cleaned[3:]}"


def _fetch_phones(conn: psycopg.Connection, user_id: int) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT phone_number FROM user_phone WHERE user_id = %s ORDER BY phone_number",
            (user_id,),
        )
        return [row["phone_number"] for row in cur.fetchall()]


@router.post("/auth/owner/signup", status_code=status.HTTP_201_CREATED)
def owner_signup(
    body: OwnerSignupRequest,
    response: Response,
    conn: psycopg.Connection = Depends(get_conn),
):
    postal_code = _format_postal_code(body.site.postal_code)
    pw_hash = hash_password(body.password)

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO app_user (email, password_hash, first_name, last_name)
                VALUES (%s, %s, %s, %s)
                RETURNING user_id, email, first_name, last_name
                """,
                (body.email.lower(), pw_hash, body.first_name.strip(), body.last_name.strip()),
            )
            user = cur.fetchone()
            user_id = user["user_id"]

            cur.execute(
                "INSERT INTO owner (user_id, payout_method) VALUES (%s, %s)",
                (user_id, body.payout_method),
            )
            cur.execute(
                """
                INSERT INTO site (site_type, street, city, postal_code, owner_id)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING site_id
                """,
                (
                    body.site.site_type,
                    body.site.street.strip(),
                    body.site.city.strip(),
                    postal_code,
                    user_id,
                ),
            )
            site = cur.fetchone()

            if body.phone_number and body.phone_number.strip():
                cur.execute(
                    "INSERT INTO user_phone (user_id, phone_number) VALUES (%s, %s)",
                    (user_id, body.phone_number.strip()),
                )

    token = create_access_token(user_id, "owner")
    set_session_cookie(response, token)
    return {
        "user": {
            "user_id": user_id,
            "email": user["email"],
            "first_name": user["first_name"],
            "last_name": user["last_name"],
            "role": "owner",
            "payout_method": body.payout_method,
            "phones": _fetch_phones(conn, user_id),
        },
        "site_id": site["site_id"],
        "access_token": token,
    }


@router.post("/auth/owner/login")
def owner_login(
    body: LoginRequest,
    response: Response,
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.user_id, u.email, u.password_hash, u.first_name, u.last_name,
                   o.payout_method
            FROM app_user u
            JOIN owner o ON o.user_id = u.user_id
            WHERE LOWER(u.email) = LOWER(%s) AND u.account_status = 'active'
            """,
            (body.email,),
        )
        row = cur.fetchone()

    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(row["user_id"], "owner")
    set_session_cookie(response, token)
    return {
        "user": {
            "user_id": row["user_id"],
            "email": row["email"],
            "first_name": row["first_name"],
            "last_name": row["last_name"],
            "role": "owner",
            "payout_method": row["payout_method"],
            "phones": _fetch_phones(conn, row["user_id"]),
        },
        "access_token": token,
    }


@router.post("/auth/operator/login")
def operator_login(
    body: LoginRequest,
    response: Response,
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.user_id, u.email, u.password_hash, u.first_name, u.last_name,
                   op.access_level, op.job_title
            FROM app_user u
            JOIN operator op ON op.user_id = u.user_id
            WHERE LOWER(u.email) = LOWER(%s) AND u.account_status = 'active'
            """,
            (body.email,),
        )
        row = cur.fetchone()

    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(row["user_id"], "operator")
    set_session_cookie(response, token)
    return {
        "user": {
            "user_id": row["user_id"],
            "email": row["email"],
            "first_name": row["first_name"],
            "last_name": row["last_name"],
            "role": "operator",
            "access_level": row["access_level"],
            "job_title": row["job_title"],
            "phones": _fetch_phones(conn, row["user_id"]),
        },
        "access_token": token,
    }


@router.post("/auth/logout")
def logout(response: Response):
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/me")
def get_me(
    user: CurrentUser = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    return {
        "user_id": user.user_id,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": user.role,
        "access_level": user.access_level,
        "job_title": user.job_title,
        "payout_method": user.payout_method,
        "phones": _fetch_phones(conn, user.user_id),
    }


@router.patch("/me")
def update_me(
    body: ProfileUpdateRequest,
    user: CurrentUser = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    new_email = body.email.lower() if body.email is not None else user.email
    new_first = body.first_name.strip() if body.first_name is not None else user.first_name
    new_last = body.last_name.strip() if body.last_name is not None else user.last_name

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE app_user
                SET email = %s, first_name = %s, last_name = %s
                WHERE user_id = %s
                RETURNING user_id, email, first_name, last_name
                """,
                (new_email, new_first, new_last, user.user_id),
            )
            row = cur.fetchone()

    return {
        "user_id": row["user_id"],
        "email": row["email"],
        "first_name": row["first_name"],
        "last_name": row["last_name"],
        "role": user.role,
        "access_level": user.access_level,
        "job_title": user.job_title,
        "payout_method": user.payout_method,
        "phones": _fetch_phones(conn, user.user_id),
    }


@router.post("/me/phones", status_code=status.HTTP_201_CREATED)
def add_phone(
    body: PhoneRequest,
    user: CurrentUser = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO user_phone (user_id, phone_number) VALUES (%s, %s)",
                (user.user_id, body.phone_number.strip()),
            )
    return {"phones": _fetch_phones(conn, user.user_id)}


@router.delete("/me/phones/{phone_number}")
def delete_phone(
    phone_number: str,
    user: CurrentUser = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM user_phone WHERE user_id = %s AND phone_number = %s",
                (user.user_id, phone_number),
            )
            if cur.rowcount == 0:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Phone number not found",
                )
    return {"phones": _fetch_phones(conn, user.user_id)}


@router.post("/me/deactivate")
def deactivate_account(
    response: Response,
    user: CurrentUser = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE app_user SET account_status = 'deactivated' WHERE user_id = %s",
                (user.user_id,),
            )
            if user.role == "owner":
                cur.execute(
                    """
                    UPDATE enrollment e
                    SET ended_at = CURRENT_TIMESTAMP
                    FROM device d
                    JOIN site s ON s.site_id = d.site_id
                    WHERE e.serial_number = d.serial_number
                      AND s.owner_id = %s
                      AND e.ended_at IS NULL
                    """,
                    (user.user_id,),
                )
                cur.execute(
                    """
                    UPDATE device d
                    SET status = 'retired'
                    FROM site s
                    WHERE s.site_id = d.site_id
                      AND s.owner_id = %s
                      AND d.status <> 'retired'
                    """,
                    (user.user_id,),
                )

    clear_session_cookie(response)
    return {"ok": True, "status": "deactivated"}
