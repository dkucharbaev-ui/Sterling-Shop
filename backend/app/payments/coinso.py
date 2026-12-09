from decimal import Decimal
from urllib.parse import urlsplit

import httpx

from app.config import get_settings
from app.payments.base import PaymentInvoiceResult, PaymentProvider, PaymentStatusResult

COINSO_MIN_AMOUNT = Decimal("100")


class CoinsoProvider(PaymentProvider):
    base_url = "https://coinso.io/api/payment"

    async def create_invoice(self, order_id, order_number, amount, currency, description, metadata=None):
        settings = get_settings()
        if not settings.COINSO_SECRET_KEY or not settings.COINSO_PROJECT_ID:
            raise ValueError("Coinso не настроен")
        if currency != "RUB" or amount < COINSO_MIN_AMOUNT:
            raise ValueError("Оплата через Coinso доступна от 100 ₽")
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f"{self.base_url}/create",
                headers={"Authorization": f"Bearer {settings.COINSO_SECRET_KEY}"},
                json={"project_id": settings.COINSO_PROJECT_ID, "amount": float(amount),
                      "amount_currency": currency, "method": "crypto", "integration_type": "standard",
                      "description": description, "custom": str(order_id)},
            )
        if not response.is_success:
            raise ValueError(f"Coinso отклонил создание счёта (HTTP {response.status_code})")
        data = response.json()
        url = urlsplit(data.get("payment_url") or "")
        if (data.get("success") is not True or not data.get("invoice_id") or data.get("test_mode")
                or url.scheme != "https" or url.hostname != "coinso.io"):
            raise ValueError("Coinso не вернул рабочую платёжную ссылку")
        return PaymentInvoiceResult(invoice_id=data["invoice_id"], payment_url=url.geturl(),
                                    amount=amount, currency=currency)

    async def get_invoice_status(self, invoice_id):
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(f"{self.base_url}/status", params={"uuid": invoice_id})
        response.raise_for_status()
        data = response.json()
        if data.get("success") is not True or data.get("invoice_id") != invoice_id:
            raise ValueError("Не удалось подтвердить номер счёта Coinso")
        paid = (data.get("status") == "paid" and not data.get("test_mode")
                and data.get("payment_method") == "crypto" and data.get("invoice_currency", "RUB") == "RUB")
        return PaymentStatusResult(invoice_id=invoice_id, status=data["status"], is_paid=paid,
                                   paid_amount=Decimal(str(data["amount"])) if paid else Decimal(0),
                                   currency="RUB", raw_response={"custom": data.get("custom")})

    async def verify_webhook(self, headers, raw_body):
        # The Telegram service polls the stored invoice ID and exposes no inbound endpoint.
        raise NotImplementedError("Coinso uses invoice status polling")
