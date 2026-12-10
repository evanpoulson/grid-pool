"""Track A: Owner sites, devices, readings, dispatches, payments, and payout trace.

See docs/functional-design.md for the exact endpoint list under /api/owner.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/owner", tags=["owner"])
