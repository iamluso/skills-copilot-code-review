"""Database-backed announcements with authenticated management."""

from datetime import date, datetime, timezone
from typing import Annotated, Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..database import announcements_collection
from .auth import require_user

router = APIRouter(prefix="/announcements", tags=["announcements"])
SignedInUser = Annotated[dict[str, Any], Depends(require_user)]


class AnnouncementInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    message: str = Field(min_length=1, max_length=2000)
    start_date: date | None = None
    expiration_date: date

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.start_date > self.expiration_date:
            raise ValueError("Expiration date must be on or after the start date.")
        return self


def serialize_announcement(document: dict[str, Any]) -> dict[str, Any]:
    return {"id": document["_id"], **{key: value for key, value in document.items() if key != "_id"}}


@router.get("")
def active_announcements():
    today = datetime.now(timezone.utc).date().isoformat()
    documents = announcements_collection.find({
        "expiration_date": {"$gte": today},
        "$or": [{"start_date": None}, {"start_date": {"$lte": today}}]
    }).sort([("expiration_date", 1), ("_id", 1)])
    return [serialize_announcement(document) for document in documents]


@router.get("/manage")
def all_announcements(user: SignedInUser):
    documents = announcements_collection.find().sort([("expiration_date", -1), ("_id", 1)])
    return [serialize_announcement(document) for document in documents]


@router.post("", status_code=201)
def create_announcement(announcement: AnnouncementInput, user: SignedInUser):
    document = {"_id": uuid4().hex, **announcement.model_dump(mode="json")}
    announcements_collection.insert_one(document)
    return serialize_announcement(document)


@router.put("/{announcement_id}")
def update_announcement(announcement_id: str, announcement: AnnouncementInput, user: SignedInUser):
    document = announcement.model_dump(mode="json")
    result = announcements_collection.update_one({"_id": announcement_id}, {"$set": document})
    if not result.matched_count:
        raise HTTPException(status_code=404, detail="Announcement not found.")
    return {"id": announcement_id, **document}


@router.delete("/{announcement_id}", status_code=204)
def delete_announcement(announcement_id: str, user: SignedInUser):
    result = announcements_collection.delete_one({"_id": announcement_id})
    if not result.deleted_count:
        raise HTTPException(status_code=404, detail="Announcement not found.")
    return Response(status_code=204)
