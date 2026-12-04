"""„Mów na głos” — ćwiczenie mówienia w stylu metody Callana.

Nic tu nie zapisuje się w harmonogramie fiszek: mówienie zdaniami to inna
umiejętność niż rozpoznanie słowa, a samoocena „powiedziałem dobrze” jest
zbyt miękka, żeby przesuwać na jej podstawie terminy powtórek. Wynik zestawu
liczy się za to do punktów i do odznaki „Na głos”.
"""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import SpeakingRound, User
from app.services import motivation, speaking, tts
from app.services import stats as stats_service

router = APIRouter(prefix="/api/speaking", tags=["speaking"])


@router.get("/drill")
def drill(
    count: int = Query(default=12, ge=3, le=30),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    drills = speaking.build_drills(db, user, count)
    voice = user.settings.tts_voice
    missing = speaking.attach_audio(db, drills, voice)
    if missing and tts.is_configured():
        # Nagrywamy od razu, zanim zestaw trafi na ekran: pytania mają brzmieć
        # tym samym głosem co fiszki. Wcześniej dogrywały się w tle, więc
        # pierwszy zestaw czytał inny, wbudowany w telefon głos.
        try:
            if tts.speak_many(db, missing, voice):
                db.commit()
                speaking.attach_audio(db, drills, voice)
        except tts.TTSError:
            db.rollback()
    return {"drills": [d.as_dict() for d in drills], "known_words": len(speaking.started_words(db, user))}


class RoundIn(BaseModel):
    # Identyfikator nadaje urządzenie — ponowne wysłanie tego samego zestawu
    # nie liczy się drugi raz.
    id: uuid.UUID
    good: int = Field(ge=0, le=60)
    almost: int = Field(ge=0, le=60)
    bad: int = Field(ge=0, le=60)


@router.post("/rounds")
def save_round(
    body: RoundIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Zapisuje wynik zestawu i mówi, ile punktów przyniósł."""
    gained = motivation.speaking_xp(body.good, body.almost, body.bad)
    existing = db.get(SpeakingRound, body.id)
    if existing is None:
        db.add(
            SpeakingRound(
                id=body.id,
                user_id=user.id,
                date=stats_service.local_day(user, datetime.now(timezone.utc)),
                good=body.good,
                almost=body.almost,
                bad=body.bad,
            )
        )
        db.commit()
    elif existing.user_id != user.id:
        # Cudzy identyfikator — nic nie zapisujemy i nic nie zdradzamy.
        return {"xp_gained": 0}
    return {"xp_gained": gained}
