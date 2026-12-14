"""Helpers for safe CSV/PDF financial exports."""
from django.utils import timezone

from .date_filters import MANILA

_FORMULA_PREFIXES = ('=', '+', '-', '@', '\t', '\r')


def csv_safe(value):
    """Neutralize spreadsheet formula triggers in exported CSV text cells."""
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value


def pdf_generated_date() -> str:
    """Today's date in Asia/Manila for generated PDF headers."""
    return timezone.localdate(timezone=MANILA).strftime('%B %d, %Y')
