"""Track B: Operator account management (list, create, update access_level)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
import psycopg
from pydantic import BaseModel, EmailStr, Field

from app.auth import CurrentUser, hash_password, require_full_operator, require_operator
from app.db import get_conn

router = APIRouter(prefix="/operator", tags=["operators"])


class CreateOperatorRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)
    first_name: str = Field(min_length=1, max_length=50)
    last_name: str = Field(min_length=1, max_length=50)
    access_level: Literal["view_only", "full"] = "view_only"
    job_title: str | None = Field(default=None, max_length=50)


class AccessLevelRequest(BaseModel):
    access_level: Literal["view_only", "full"]


@router.get("/users")
def list_operators(
    _user: CurrentUser = Depends(require_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.user_id, u.email, u.first_name, u.last_name, u.account_status,
                   op.access_level, op.job_title
            FROM operator op
            JOIN app_user u ON u.user_id = op.user_id
            ORDER BY u.account_status ASC,
                     CASE WHEN op.access_level = 'full' THEN 0 ELSE 1 END,
                     u.last_name, u.first_name
            """
        )
        return cur.fetchall()


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_operator(
    body: CreateOperatorRequest,
    _user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    first_name = body.first_name.strip()
    last_name = body.last_name.strip()
    if not first_name or not last_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="First name and last name are required",
        )
    job_title = body.job_title.strip() if body.job_title and body.job_title.strip() else None
    pw_hash = hash_password(body.password)

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO app_user (email, password_hash, first_name, last_name)
                VALUES (%s, %s, %s, %s)
                RETURNING user_id, email, first_name, last_name, account_status
                """,
                (body.email.lower(), pw_hash, first_name, last_name),
            )
            user_row = cur.fetchone()
            cur.execute(
                """
                INSERT INTO operator (user_id, access_level, job_title)
                VALUES (%s, %s, %s)
                RETURNING access_level, job_title
                """,
                (user_row["user_id"], body.access_level, job_title),
            )
            op_row = cur.fetchone()

    return {**user_row, **op_row}


@router.patch("/users/{user_id}/access")
def update_operator_access(
    user_id: int,
    body: AccessLevelRequest,
    user: CurrentUser = Depends(require_full_operator),
    conn: psycopg.Connection = Depends(get_conn),
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.user_id, u.account_status, op.access_level
                FROM operator op
                JOIN app_user u ON u.user_id = op.user_id
                WHERE op.user_id = %s
                """,
                (user_id,),
            )
            target = cur.fetchone()
            if not target:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Operator not found")

            # Do not let the last active full-access operator lock everyone out
            if target["access_level"] == "full" and body.access_level == "view_only":
                cur.execute(
                    """
                    SELECT COUNT(*) AS cnt
                    FROM operator op
                    JOIN app_user u ON u.user_id = op.user_id
                    WHERE op.access_level = 'full' AND u.account_status = 'active'
                    """
                )
                if cur.fetchone()["cnt"] <= 1:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="At least one active operator must keep full access",
                    )

            cur.execute(
                """
                UPDATE operator
                SET access_level = %s
                WHERE user_id = %s
                """,
                (body.access_level, user_id),
            )
            cur.execute(
                """
                SELECT u.user_id, u.email, u.first_name, u.last_name, u.account_status,
                       op.access_level, op.job_title
                FROM operator op
                JOIN app_user u ON u.user_id = op.user_id
                WHERE op.user_id = %s
                """,
                (user_id,),
            )
            return cur.fetchone()
