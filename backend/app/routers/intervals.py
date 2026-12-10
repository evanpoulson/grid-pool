"""Track B: Dispatch intervals, prepare_offer, dispatch_portfolio, telemetry simulator, settle_interval, and payouts.

See docs/functional-design.md for the exact endpoint list under /api/operator/intervals and /payments.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/operator", tags=["intervals"])
