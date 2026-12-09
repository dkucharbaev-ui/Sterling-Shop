import httpx
import pytest

from app.payments.coinso import CoinsoProvider


@pytest.mark.asyncio
@pytest.mark.parametrize(("status", "test_mode", "expected"), [
    ("paid", False, True), ("paid", True, False), ("pending", False, False),
])
async def test_coinso_status(monkeypatch, status, test_mode, expected):
    async def get(client, url, params):
        assert params == {"uuid": "invoice"}
        return httpx.Response(200, request=httpx.Request("GET", url), json={
            "success": True, "invoice_id": "invoice", "status": status, "test_mode": test_mode,
            "payment_method": "crypto", "custom": "order", "amount": "199.00",
        })

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    result = await CoinsoProvider().get_invoice_status("invoice")
    assert result.is_paid == expected
    assert result.paid_amount == (199 if expected else 0)
