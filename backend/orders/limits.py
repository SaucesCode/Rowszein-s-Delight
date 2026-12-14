"""How many orders one connection may send: scope 'OS' (saved orders), 'OR' (order requests) and 'ST' (status reads).

Only saved orders count against 'OS', so a customer correcting form mistakes is never locked out.
'OR' and 'ST' add higher-ceiling per-IP request caps so invalid floods and status scraping still
hit HTTP 429 before touching order locking or catalog queries.
"""
from rest_framework.exceptions import Throttled

from accounts import login_limiter
from accounts.session_database import database_time, set_transaction_bounds

SCOPE = 'OS'
REQUEST_SCOPE = 'OR'
STATUS_SCOPE = 'ST'
TOO_MANY = 'Too many orders from this connection. Try again in a few minutes.'
TOO_MANY_REQUESTS = 'Too many requests from this connection. Try again in a moment.'


class OrderGate:
    """Created outside any transaction (allocation needs its own); used inside the order's transaction."""

    @staticmethod
    def debit_request(request) -> None:
        try:
            login_limiter.debit(request, REQUEST_SCOPE)
        except Throttled as refused:
            raise Throttled(wait=refused.wait, detail=TOO_MANY_REQUESTS) from None

    @staticmethod
    def debit_status(request) -> None:
        try:
            login_limiter.debit(request, STATUS_SCOPE)
        except Throttled as refused:
            raise Throttled(wait=refused.wait, detail=TOO_MANY_REQUESTS) from None

    def __init__(self, request):
        self.wanted = login_limiter.keys(SCOPE, login_limiter.identity(request))
        login_limiter.allocate(self.wanted)
        self.rows = None

    def admit(self) -> None:
        """Lock this address's bucket and raise Throttled (customer message) when it is full."""
        set_transaction_bounds()
        self.rows = login_limiter.locked(self.wanted)
        try:
            login_limiter.check(self.rows, database_time())
        except Throttled as refused:
            raise Throttled(wait=refused.wait, detail=TOO_MANY) from None

    def record(self) -> None:
        """Count one saved order. Call after admit(), in the same transaction."""
        login_limiter.append(self.rows, database_time())
