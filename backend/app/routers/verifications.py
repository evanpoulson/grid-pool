"""Track A: Operator device verification queue and approve/reject actions.

See docs/functional-design.md for the exact endpoint list under /api/operator/verifications.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/operator", tags=["verifications"])
