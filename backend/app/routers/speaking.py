"""„Mów na głos” — prototyp ćwiczenia mówienia w stylu metody Callana.

Nic tu nie zapisuje się w harmonogramie fiszek: mówienie zdaniami to inna
umiejętność niż rozpoznanie słowa, a samoocena „powiedziałem dobrze” jest
zbyt miękka, żeby przesuwać na jej podstawie terminy powtórek.
"""

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.services import speaking, voice_library

router = APIRouter(prefix="/api/speaking", tags=["speaking"])


@router.get("/drill")
def drill(
    background: BackgroundTasks,
    count: int = Query(default=12, ge=3, le=30),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    drills = speaking.build_drills(db, user, count)
    voice = user.settings.tts_voice
    missing = speaking.attach_audio(db, drills, voice)
    if missing:
        # Pierwszy raz pytanie zabrzmi głosem telefonu; w tle powstaje
        # nagranie, więc następnym razem będzie już głos z ustawień.
        background.add_task(voice_library.synthesize_texts, missing, voice)
    return {"drills": [d.as_dict() for d in drills], "known_words": len(speaking.started_words(db, user))}
