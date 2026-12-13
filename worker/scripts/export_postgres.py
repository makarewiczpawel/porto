"""Zrzut bazy Porto z PostgreSQL do plików JSON gotowych dla D1.

    DATABASE_URL=postgresql://... python worker/scripts/export_postgres.py OUT_DIR

Każda tabela trafia do OUT_DIR/<tabela>.json jako lista wierszy w formacie,
który zapisuje Worker: UUID jako tekst, czas jako ISO 8601 UTC z
milisekundami i „Z”, daty jako 'YYYY-MM-DD', JSON jako tekst. Bajty nagrań
idą osobno do OUT_DIR/audio/<cache_key>.mp3 — w D1 zostają same metadane.

Skrypt tylko czyta bazę.
"""

import json
import os
import sys
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path

import psycopg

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


def ts(value: datetime) -> str:
    value = value.astimezone(timezone.utc)
    return value.strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"


def convert(table: str, column: str, value):
    if value is None:
        return None
    if (table, column) in JSON_COLUMNS:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, datetime):
        return ts(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, bool):
        return 1 if value else 0
    return value


def main() -> None:
    out = Path(sys.argv[1])
    (out / "audio").mkdir(parents=True, exist_ok=True)
    url = os.environ["DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://")
    with psycopg.connect(url) as conn:
        for table in TABLES:
            with conn.cursor() as cur:
                cur.execute(f'SELECT * FROM "{table}"')
                columns = [d.name for d in cur.description]
                rows = []
                for record in cur:
                    row = {}
                    for column, value in zip(columns, record):
                        if table == "audio_assets" and column == "data":
                            key = record[columns.index("cache_key")]
                            (out / "audio" / f"{key}.mp3").write_bytes(bytes(value))
                            continue
                        row[column] = convert(table, column, value)
                    rows.append(row)
            (out / f"{table}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            print(f"{table}: {len(rows)}")


if __name__ == "__main__":
    main()
