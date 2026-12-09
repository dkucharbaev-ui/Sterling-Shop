import uuid
from typing import List
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_current_user
from app.database import get_db
from app.config import get_settings
from app.core.logger import logger
from app.fulfillment.service import fulfillment_service
from app.models.order import Order, OrderEvent, OrderStatus, PaymentProviderType
from app.models.user import User
from app.payments.service import get_payment_provider, payment_service
from app.schemas.order import CreateOrderRequest, OrderResponse
from app.services.order_service import order_service

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_new_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Creates a new order. User identity is taken strictly from the verified JWT session.
    """
    gateway = payload.payment_provider
    settings = get_settings()
    gateway_name = None
    if gateway == PaymentProviderType.COINSO:
        gateway_name = "Coinso"
        configured = settings.COINSO_PROJECT_ID and settings.COINSO_SECRET_KEY
    elif gateway == PaymentProviderType.LAVAPAY:
        gateway_name = "Lava Pay"
        configured = (
            settings.LAVAPAY_SHOP_ID
            and not settings.LAVAPAY_SHOP_ID.startswith("your-shop")
            and settings.LAVAPAY_SECRET_KEY
            and settings.LAVAPAY_ADDITIONAL_KEY
        )
    if gateway_name and not configured:
        raise HTTPException(status_code=503, detail=f"{gateway_name} пока недоступен. Попробуйте позже.")
    try:
        order = await order_service.create_order(
            db=db,
            user=current_user,
            payload=payload,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    if gateway_name:
        try:
            await payment_service.initialize_payment(db, order)
        except (ValueError, httpx.HTTPError) as exc:
            logger.warning("invoice_creation_failed", provider=gateway.value, order_id=str(order.id), error_type=type(exc).__name__)
            await order_service.transition_order_status(
                db, order, OrderStatus.FAILED, "PAYMENT_INVOICE_FAILED"
            )
            raise HTTPException(status_code=502, detail=f"{gateway_name} не создал счёт. Попробуйте позже.") from exc

    return (await db.execute(
        select(Order).options(selectinload(Order.events)).where(Order.id == order.id)
    )).scalar_one()


@router.post("/{order_id}/payment/check")
async def check_coinso_payment(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(select(Order).where(Order.id == order_id, Order.user_id == current_user.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    if order.payment_provider != PaymentProviderType.COINSO or not order.payment_invoice_id:
        raise HTTPException(status_code=409, detail="Счёт Coinso для этого заказа отсутствует")
    if order.status != OrderStatus.AWAITING_PAYMENT:
        return {"status": order.status.value}

    try:
        provider = get_payment_provider(order.payment_provider)
        result = await provider.get_invoice_status(order.payment_invoice_id)
    except (ValueError, KeyError, TypeError, ArithmeticError, httpx.HTTPError) as exc:
        raise HTTPException(status_code=502, detail="Coinso временно не отвечает") from exc

    if not result.is_paid:
        return {"status": order.status.value}
    if (
        result.invoice_id != order.payment_invoice_id
        or (result.raw_response or {}).get("custom") != str(order.id)
        or result.currency != order.fiat_currency
        or result.paid_amount != order.fiat_amount
    ):
        raise HTTPException(status_code=409, detail="Данные оплаты не совпали с заказом")

    # Claim the paid order atomically so concurrent checks cannot both fulfill it.
    claimed = await db.execute(
        update(Order).where(Order.id == order.id, Order.status == OrderStatus.AWAITING_PAYMENT)
        .values(status=OrderStatus.PAID)
    )
    if claimed.rowcount != 1:
        await db.refresh(order)
        return {"status": order.status.value}

    db.add(OrderEvent(
        order_id=order.id,
        from_status=OrderStatus.AWAITING_PAYMENT,
        to_status=OrderStatus.PAID,
        event_type="PAYMENT_CONFIRMED",
        details={"provider": "COINSO", "invoice_id": order.payment_invoice_id},
    ))
    await db.commit()
    await db.refresh(order)
    await fulfillment_service.execute_order_fulfillment(db, order)
    return {"status": order.status.value}


@router.get("", response_model=List[OrderResponse])
async def get_my_orders(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves all orders placed by the currently authenticated user.
    """
    query = (
        select(Order)
        .options(selectinload(Order.events))
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    orders = (await db.execute(query)).scalars().all()
    return orders


@router.get("/{order_id}", response_model=OrderResponse)
async def get_order_by_id(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetches details of a specific order belonging to the current user.
    """
    query = (
        select(Order)
        .options(selectinload(Order.events))
        .where(Order.id == order_id, Order.user_id == current_user.id)
    )
    order = (await db.execute(query)).scalar_one_or_none()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заказ не найден",
        )
    return order


@router.get("/{order_id}/status")
async def get_order_status_poll(
    order_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fast polling endpoint for frontend real-time status updates.
    """
    query = select(Order.status, Order.payment_url, Order.fulfillment_error).where(
        Order.id == order_id,
        Order.user_id == current_user.id,
    )
    res = (await db.execute(query)).one_or_none()
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заказ не найден",
        )
    return {
        "order_id": str(order_id),
        "status": res[0].value,
        "payment_url": res[1],
        "fulfillment_error": res[2],
    }
