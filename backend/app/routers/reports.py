"""Track B: Operator fleet capacity, dispatch history, and settlement revenue reports.

See docs/functional-design.md for the exact endpoint list under /api/operator/reports.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/operator", tags=["reports"])
