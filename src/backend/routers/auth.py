"""
Authentication endpoints for the High School Management System API
"""

from datetime import datetime, timedelta, timezone
from hashlib import sha256
from secrets import token_urlsafe

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from typing import Dict, Any

from ..database import sessions_collection, teachers_collection, verify_password

router = APIRouter(
    prefix="/auth",
    tags=["auth"]
)

SESSION_COOKIE = "school_session"
SESSION_DURATION = 8 * 60 * 60


def require_user(school_session: str | None = Cookie(default=None)) -> Dict[str, Any]:
    """Authenticate using a server-issued, expiring session rather than a username."""
    if school_session:
        session = sessions_collection.find_one({
            "_id": sha256(school_session.encode()).hexdigest(),
            "expires_at": {"$gt": datetime.now(timezone.utc)}
        })
        if session:
            teacher = teachers_collection.find_one({"_id": session["username"]})
            if teacher:
                return {
                    "username": teacher["username"],
                    "display_name": teacher["display_name"],
                    "role": teacher["role"]
                }
    raise HTTPException(status_code=401, detail="Please sign in to manage announcements.")


@router.post("/login")
def login(username: str, password: str, request: Request, response: Response) -> Dict[str, Any]:
    """Login a teacher account"""
    # Find the teacher in the database
    teacher = teachers_collection.find_one({"_id": username})

    # Verify password using Argon2 verifier from database.py
    if not teacher or not verify_password(teacher.get("password", ""), password):
        raise HTTPException(
            status_code=401, detail="Invalid username or password")

    token = token_urlsafe(32)
    sessions_collection.insert_one({
        "_id": sha256(token.encode()).hexdigest(),
        "username": teacher["username"],
        "expires_at": datetime.now(timezone.utc) + timedelta(seconds=SESSION_DURATION)
    })
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_DURATION, httponly=True,
        secure=request.url.scheme == "https", samesite="strict"
    )

    # Return teacher information (excluding password)
    return {
        "username": teacher["username"],
        "display_name": teacher["display_name"],
        "role": teacher["role"]
    }


@router.get("/check-session")
def check_session(user: Dict[str, Any] = Depends(require_user)) -> Dict[str, Any]:
    """Return the signed-in user for a valid session cookie."""
    return user


@router.post("/logout")
def logout(response: Response, school_session: str | None = Cookie(default=None)):
    if school_session:
        sessions_collection.delete_one({"_id": sha256(school_session.encode()).hexdigest()})
    response.delete_cookie(SESSION_COOKIE)
    return {"message": "Signed out"}
