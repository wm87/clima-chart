"""Normalisiert DWD-Jahreswerte auf Station, Jahr, Temperatur und Niederschlag."""

import csv
import io

MISSING = "k.A."

_DATE_COLUMN = 1
_TEMPERATURE_COLUMN = 5
_PRECIPITATION_COLUMN = 14
_MISSING_VALUES = frozenset({"", "-999", "-999.0", "-999.00"})


def _clean(value: str) -> str:
    return "".join(value.split())


def _value(raw: str) -> str:
    cleaned = _clean(raw)
    return MISSING if cleaned in _MISSING_VALUES else cleaned


def normalize_product(text: str) -> str | None:
    """Wandelt eine DWD-Messdatei um; ``None``, wenn sie keine Jahreswerte enthält."""
    rows = []
    for row in csv.reader(io.StringIO(text), delimiter=";"):
        if len(row) <= _PRECIPITATION_COLUMN:
            continue
        year = _clean(row[_DATE_COLUMN])[:4]
        if len(year) != 4 or not year.isdigit():
            continue
        rows.append(
            (
                _clean(row[0]),
                year,
                _value(row[_TEMPERATURE_COLUMN]),
                _value(row[_PRECIPITATION_COLUMN]),
            )
        )
    if not rows:
        return None
    output = io.StringIO()
    csv.writer(output, delimiter=";").writerows(rows)
    return output.getvalue()
