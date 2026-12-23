"""Safe CSV import utilities for learner rosters and course/question bank data."""

from __future__ import annotations

import csv
import io
from typing import Dict, List, Literal, Set

from pydantic import BaseModel, Field

ImportType = Literal["roster", "questions"]

REQUIRED_COLUMNS: Dict[ImportType, List[str]] = {
    "roster": ["learner_id", "email", "display_name", "course_code"],
    "questions": ["question_id", "prompt", "correct_option_id", "points"],
}

UNIQUE_KEY_COLUMN: Dict[ImportType, str] = {
    "roster": "learner_id",
    "questions": "question_id",
}

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: str) -> str:
    """Neutralize spreadsheet formula-injection characters when exporting CSV cells."""
    if value and value[0] in FORMULA_PREFIXES:
        return f"'{value}"
    return value


class CsvRowError(BaseModel):
    row_number: int
    reason: str


class CsvImportRequest(BaseModel):
    import_type: ImportType
    csv_content: str = Field(..., description="UTF-8 CSV text payload")


class CsvImportReport(BaseModel):
    import_type: ImportType
    total_rows: int
    imported_count: int
    skipped_count: int
    imported_rows: List[Dict[str, str]]
    errors: List[CsvRowError]


def import_csv(req: CsvImportRequest) -> CsvImportReport:
    """Parse and validate CSV content safely with row-level error reporting."""
    raw = req.csv_content.strip()
    if not raw:
        raise ValueError("CSV content cannot be empty")

    stream = io.StringIO(raw)
    reader = csv.DictReader(stream)

    if not reader.fieldnames:
        raise ValueError("CSV header row is missing")

    normalized_headers = [h.strip() for h in reader.fieldnames if h is not None]
    required = REQUIRED_COLUMNS[req.import_type]
    missing = [col for col in required if col not in normalized_headers]
    if missing:
        raise ValueError(f"Missing required column(s): {', '.join(missing)}")

    unique_col = UNIQUE_KEY_COLUMN[req.import_type]
    seen_ids: Set[str] = set()
    imported_rows: List[Dict[str, str]] = []
    errors: List[CsvRowError] = []
    skipped_count = 0
    total_rows = 0

    for row_number, raw_row in enumerate(reader, start=2):
        total_rows += 1
        # Reject extra unmapped columns (malformed CSV row)
        if None in raw_row and raw_row[None]:
            errors.append(
                CsvRowError(row_number=row_number, reason="Malformed row: extra columns detected")
            )
            skipped_count += 1
            continue

        cleaned = {
            (k.strip() if k else ""): (v.strip() if isinstance(v, str) else "")
            for k, v in raw_row.items()
            if k is not None
        }

        missing_values = [col for col in required if not cleaned.get(col)]
        if missing_values:
            errors.append(
                CsvRowError(
                    row_number=row_number,
                    reason=f"Missing value(s) for: {', '.join(missing_values)}",
                )
            )
            skipped_count += 1
            continue

        record_id = cleaned[unique_col]
        if record_id in seen_ids:
            errors.append(
                CsvRowError(
                    row_number=row_number,
                    reason=f"Duplicate {unique_col}: '{record_id}'",
                )
            )
            skipped_count += 1
            continue

        if req.import_type == "roster":
            email = cleaned["email"]
            if "@" not in email or "." not in email.split("@")[-1]:
                errors.append(
                    CsvRowError(
                        row_number=row_number,
                        reason=f"Invalid email format: '{email}'",
                    )
                )
                skipped_count += 1
                continue

        if req.import_type == "questions":
            try:
                pts = float(cleaned["points"])
                if pts <= 0 or pts > 1000:
                    raise ValueError()
            except ValueError:
                errors.append(
                    CsvRowError(
                        row_number=row_number,
                        reason=f"Invalid points value: '{cleaned['points']}' (must be in (0, 1000])",
                    )
                )
                skipped_count += 1
                continue

        seen_ids.add(record_id)
        imported_rows.append(cleaned)

    return CsvImportReport(
        import_type=req.import_type,
        total_rows=total_rows,
        imported_count=len(imported_rows),
        skipped_count=skipped_count,
        imported_rows=imported_rows,
        errors=errors,
    )
