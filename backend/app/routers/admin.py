"""Tymczasowy eksport danych na czas przeprowadzki na Cloudflare.

Baza na Railway nie ma publicznego adresu, więc dane wychodzą przez API —
tabela po tabeli, porcjami, w formacie, który przyjmuje Worker (UUID jako
tekst, czas jako ISO 8601 UTC z milisekundami, JSON jako tekst). Bajty
nagrań nie wychodzą tędy: są i tak dostępne pod /api/audio/<klucz>.mp3.

Trasy istnieją tylko wtedy, gdy ustawiona jest zmienna ADMIN_EXPORT_KEY,
i wymagają jej w nagłówku `x-admin-key`. Bez zmiennej odpowiadają 404.
"""

import hmac
import json
import os
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import forbidden, not_found

router = APIRouter(prefix="/api/admin", tags=["admin"], include_in_schema=False)

TABLES = [
    "users", "user_settings", "items", "examples", "decks", "deck_items", "study_sessions",
    "user_item_state", "reviews", "daily_stats", "speaking_rounds", "quizzes", "quiz_attempts",
    "quiz_answers", "audio_assets", "ai_generation_jobs", "ai_cache",
]
JSON_COLUMNS = {
    ("user_settings", "enabled_modes"), ("items", "pl_alt"), ("items", "pt_alt"), ("items", "extra"),
    ("study_sessions", "deck_ids"), ("study_sessions", "payload"), ("quizzes", "config"),
    ("quiz_attempts", "questions"), ("ai_generation_jobs", "result"), ("ai_cache", "payload"),
}
# Klucz porządku dla stronicowania — w każdej tabeli coś stałego.
ORDER = {
    "user_settings": "user_id", "deck_items": "deck_id, item_id", "user_item_state": "user_id, item_id, direction",
    "daily_stats": "user_id, date",
}


def _guard(x_admin_key: str | None = Header(default=None)) -> None:
    expected = os.environ.get("ADMIN_EXPORT_KEY", "")
    if not expected:
        raise not_found("NOT_FOUND", "Not Found")
    if not x_admin_key or not hmac.compare_digest(x_admin_key, expected):
        raise forbidden("FORBIDDEN", "Brak dostępu.")


def _ts(value: datetime) -> str:
    value = value.astimezone(timezone.utc)
    return value.strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"


def _convert(table: str, column: str, value):
    if value is None:
        return None
    if (table, column) in JSON_COLUMNS:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, datetime):
        return _ts(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, bool):
        return 1 if value else 0
    return value


@router.get("/export/{table}", dependencies=[Depends(_guard)])
def export_table(
    table: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=500, ge=1, le=2000),
    db: Session = Depends(get_db),
) -> dict:
    if table not in TABLES:
        raise not_found("TABLE_UNKNOWN", f"Nieznana tabela {table}.")
    order = ORDER.get(table, "id")
    total = db.execute(text(f'SELECT count(*) FROM "{table}"')).scalar_one()
    result = db.execute(text(f'SELECT * FROM "{table}" ORDER BY {order} OFFSET :o LIMIT :l'), {"o": offset, "l": limit})
    columns = list(result.keys())
    rows = []
    for record in result:
        rows.append(
            {
                column: _convert(table, column, value)
                for column, value in zip(columns, record)
                if not (table == "audio_assets" and column == "data")
            }
        )
    return {"table": table, "total": total, "offset": offset, "rows": rows}
