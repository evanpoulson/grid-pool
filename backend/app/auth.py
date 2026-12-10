from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

import bcrypt
from fastapi import Cookie, Depends, Header, HTTPException, Response, status
import jwt
import psycopg

from app.config import COOKIE_NAME, JWT_ALGORITHM, JWT_EXPIRE_MINUTES, JWT_SECRET
from app.db import get_conn


@dataclass
class CurrentUser:
    user_id: int
    email: str
    first_name: str
    last_name: str
    role: Literal["owner", "operator"]
    access_level: Literal["view_only", "full"] | None = None
    job_title: str | None = None
    payout_method: str | None = None


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(user_id: int, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=JWT_EXPIRE_MINUTES * 60,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=COOKIE_NAME, path="/")


def _extract_token(
    session_cookie: str | None = Cookie(default=None, alias=COOKIE_NAME),
    authorization: str | None = Header(default=None),
) -> str:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    if session_cookie:
        return session_cookie
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not logged in")


def get_current_user(
    token: str = Depends(_extract_token),
    conn: psycopg.Connection = Depends(get_conn),
) -> CurrentUser:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(payload["sub"])
        role = payload["role"]
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session")

    with conn.cursor() as cur:
        if role == "owner":
            cur.execute(
                """
                SELECT u.user_id, u.email, u.first_name, u.last_name, o.payout_method
                FROM app_user u
                JOIN owner o ON o.user_id = u.user_id
                WHERE u.user_id = %s AND u.account_status = 'active'
                """,
                (user_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account inactive or missing")
            return CurrentUser(
                user_id=row["user_id"],
                email=row["email"],
                first_name=row["first_name"],
                last_name=row["last_name"],
                role="owner",
                payout_method=row["payout_method"],
            )

        if role == "operator":
            cur.execute(
                """
                SELECT u.user_id, u.email, u.first_name, u.last_name,
                       op.access_level, op.job_title
                FROM app_user u
                JOIN operator op ON op.user_id = u.user_id
                WHERE u.user_id = %s AND u.account_status = 'active'
                """,
                (user_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account inactive or missing")
            return CurrentUser(
                user_id=row["user_id"],
                email=row["email"],
                first_name=row["first_name"],
                last_name=row["last_name"],
                role="operator",
                access_level=row["access_level"],
                job_title=row["job_title"],
            )

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown role")


def require_owner(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner access required")
    return user


def require_operator(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "operator":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Operator access required")
    return user


def require_full_operator(user: CurrentUser = Depends(require_operator)) -> CurrentUser:
    if user.access_level != "full":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Full operator access required (your account is view-only)",
        )
    return user
