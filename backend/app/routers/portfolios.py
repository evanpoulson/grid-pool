"""Track B: Operator portfolio CRUD and device enrollments / moves.

See docs/functional-design.md for the exact endpoint list under /api/operator/portfolios and /enrollments.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/operator", tags=["portfolios"])
