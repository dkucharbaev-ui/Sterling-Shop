import hmac
import json
from decimal import Decimal
from typing import Any, Dict, Optional
import httpx

from app.config import get_settings
from app.core.logger import logger
from app.payments.base import (
    PaymentInvoiceResult,
    PaymentProvider,
    PaymentStatusResult,
    WebhookVerificationResult,
)

settings = get_settings()


class PlategaProvider(PaymentProvider):
    """Platega payment gateway (SBP, RF cards, SberPay via payplatform.cc)."""

    def __init__(
        self,
        merchant_id: Optional[str] = None,
        secret_key: Optional[str] = None,
        base_url: Optional[str] = None,
    ):
        self.merchant_id = merchant_id or settings.PLATEGA_MERCHANT_ID
        self.secret_key = secret_key or settings.PLATEGA_SECRET_KEY
        self.base_url = (base_url or settings.PLATEGA_BASE_URL or "https://api.payplatform.cc").rstrip("/")

    def _get_headers(self) -> Dict[str, str]:
        return {
            "X-MerchantId": self.merchant_id,
            "X-Secret": self.secret_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    @staticmethod
    def _build_customer_metadata(metadata: Optional[Dict[str, Any]]) -> Dict[str, str]:
        meta = metadata or {}
        raw_user_id = str(meta.get("user_id") or "").strip()
        raw_username = str(meta.get("username") or "").strip().lstrip("@")

        # Platega recommends numeric Telegram ID with @telegram.org for Telegram stores.
        if raw_user_id.isdigit():
            user_email = f"{raw_user_id}@telegram.org"
            user_id_str = raw_user_id
        else:
            user_email = "guest@telegram.org"
            user_id_str = raw_user_id or "guest"

        customer_meta: Dict[str, str] = {
            "user_email": user_email,
            "userId": user_id_str,
        }
        if raw_username:
            customer_meta["userName"] = f"@{raw_username}"
        return customer_meta

    async def create_invoice(
        self,
        order_id: str,
        order_number: int,
        amount: Decimal,
        currency: str,
        description: str,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> PaymentInvoiceResult:
        """Creates a Platega transaction using /v2/transaction/process with fallback to /transaction/process."""
        if not self.merchant_id or not self.secret_key:
            raise ValueError("Platega не настроен: укажите PLATEGA_MERCHANT_ID и PLATEGA_SECRET_KEY.")

        bot_username = (settings.BOT_USERNAME or "SterlingStarBot").lstrip("@")
        return_url = f"https://t.me/{bot_username}"
        customer_meta = self._build_customer_metadata(metadata)

        v2_payload = {
            "paymentDetails": {
                "amount": float(amount),
                "currency": currency.upper(),
            },
            "description": description[:255],
            "return": return_url,
            "failedUrl": return_url,
            "payload": str(order_id),
            "orderId": str(order_id),
            "metadata": customer_meta,
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.base_url}/v2/transaction/process",
                json=v2_payload,
                headers=self._get_headers(),
            )
            data = self._safe_json(resp)

            # Fallback to v1 /transaction/process with SBP (2) if v2 is unavailable or rejected
            if resp.status_code not in (200, 201) or not (data.get("url") or data.get("redirect")):
                logger.warning(
                    "platega_v2_create_fallback",
                    status=resp.status_code,
                    data=data,
                )
                payment_method = int((metadata or {}).get("payment_method", 2))
                v1_payload = {
                    "paymentMethod": payment_method,
                    **v2_payload,
                }
                resp = await client.post(
                    f"{self.base_url}/transaction/process",
                    json=v1_payload,
                    headers=self._get_headers(),
                )
                data = self._safe_json(resp)

            if resp.status_code not in (200, 201):
                logger.error("platega_create_invoice_failed", status=resp.status_code, data=data)
                err = data.get("message") or data.get("error") or f"HTTP {resp.status_code}"
                raise ValueError(f"Platega error: {err}")

            tx_id = str(data.get("transactionId") or data.get("id") or "")
            payment_url = data.get("url") or data.get("redirect") or ""
            if not tx_id or not payment_url:
                logger.error("platega_incomplete_response", data=data)
                raise ValueError("Platega вернула неполный ответ (отсутствует ссылка на оплату).")

            return PaymentInvoiceResult(
                invoice_id=tx_id,
                payment_url=payment_url,
                amount=amount,
                currency=currency.upper(),
                raw_response=data,
            )

    async def verify_webhook(
        self,
        headers: Dict[str, str],
        raw_body: bytes,
    ) -> WebhookVerificationResult:
        """Verifies Platega X-MerchantId and X-Secret headers and parses callback payload."""
        normalized_headers = {k.lower(): v for k, v in headers.items()}
        recv_merchant = normalized_headers.get("x-merchantid", "")
        recv_secret = normalized_headers.get("x-secret", "")

        if (
            not self.merchant_id
            or not self.secret_key
            or not hmac.compare_digest(recv_merchant, self.merchant_id)
            or not hmac.compare_digest(recv_secret, self.secret_key)
        ):
            logger.warning("platega_webhook_auth_mismatch", merchant=recv_merchant)
            return WebhookVerificationResult(
                is_valid=False,
                order_id="",
                provider_tx_id="",
                status="FAILED",
                paid_amount=Decimal("0"),
                paid_currency="",
                raw_payload={},
                error_message="Invalid Platega X-MerchantId or X-Secret",
            )

        try:
            payload_data = json.loads(raw_body.decode("utf-8"))
        except Exception as e:
            return WebhookVerificationResult(
                is_valid=False,
                order_id="",
                provider_tx_id="",
                status="FAILED",
                paid_amount=Decimal("0"),
                paid_currency="",
                raw_payload={},
                error_message=f"Invalid JSON: {e}",
            )

        tx_id = str(payload_data.get("id") or "")
        order_id = str(payload_data.get("payload") or payload_data.get("orderId") or "")
        amount_val = Decimal(str(payload_data.get("amount", "0")))
        currency = str(payload_data.get("currency") or "RUB").upper()
        raw_status = str(payload_data.get("status") or "").upper()

        if raw_status == "CONFIRMED":
            mapped_status = "PAID"
        elif raw_status in ("CANCELED", "CANCELLED"):
            mapped_status = "EXPIRED"
        else:
            mapped_status = raw_status or "FAILED"

        return WebhookVerificationResult(
            is_valid=True,
            order_id=order_id,
            provider_tx_id=tx_id,
            status=mapped_status,
            paid_amount=amount_val,
            paid_currency=currency,
            raw_payload=payload_data,
        )

    async def get_invoice_status(self, invoice_id: str) -> PaymentStatusResult:
        """Fetches current transaction status from GET /transaction/{id}."""
        if not self.merchant_id or not self.secret_key:
            raise ValueError("Platega не настроен: укажите PLATEGA_MERCHANT_ID и PLATEGA_SECRET_KEY.")

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.base_url}/transaction/{invoice_id}",
                headers=self._get_headers(),
            )
            data = self._safe_json(resp)
            if resp.status_code != 200:
                logger.error("platega_status_failed", invoice_id=invoice_id, status=resp.status_code, data=data)
                err = data.get("message") or f"HTTP {resp.status_code}"
                raise ValueError(f"Platega status error: {err}")

            status_val = str(data.get("status") or "PENDING").upper()
            details = data.get("paymentDetails") or {}
            paid_amount = Decimal(str(details.get("amount", "0")))
            currency = str(details.get("currency") or "RUB").upper()

            return PaymentStatusResult(
                invoice_id=invoice_id,
                status=status_val,
                is_paid=(status_val == "CONFIRMED"),
                paid_amount=paid_amount,
                currency=currency,
                raw_response=data,
            )

    @staticmethod
    def _safe_json(resp: httpx.Response) -> Dict[str, Any]:
        try:
            return resp.json()
        except Exception:
            return {"raw_text": resp.text}
