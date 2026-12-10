"""Track B: Operator account management (list, create, update access_level).

See docs/functional-design.md for the exact endpoint list under /api/operator/users.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/operator", tags=["operators"])
