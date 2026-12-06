from calendar import monthrange
from datetime import datetime, timezone
from urllib.parse import parse_qsl
import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.dependencies import get_current_user
from app.core.logger import logger
from app.core.security import create_access_token, validate_telegram_init_data
from app.database import get_db
from app.models.user import Referral, User
from app.models.order import Order, OrderEvent, OrderStatus
from app.models.catalog import Product
from app.schemas.auth import AuthInitDataRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


@router.post("/telegram", response_model=TokenResponse)
async def auth_telegram(
    payload: AuthInitDataRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Authenticates a user via Telegram WebApp initData string.
    Validates HMAC signature and creates/updates the user profile.
    """
    try:
        tg_user = validate_telegram_init_data(
            init_data=payload.init_data,
            bot_token=settings.BOT_TOKEN,
        )
    except ValueError as e:
        logger.warning("auth_failed_invalid_init_data", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Telegram authentication failed: {str(e)}",
        )

    # Upsert user in database
    result = await db.execute(select(User).where(User.id == tg_user.id))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            id=tg_user.id,
            first_name=tg_user.first_name,
            last_name=tg_user.last_name,
            username=tg_user.username,
            language_code=tg_user.language_code,
            is_premium=bool(tg_user.is_premium),
        )
        db.add(user)
        # start_param is covered by the initData signature verified above.
        param = dict(parse_qsl(payload.init_data)).get("start_param", "")
        match = re.fullmatch(r"ref_([1-9][0-9]{0,15})", param)
        if match and (inviter := int(match[1])) != user.id:
            if await db.get(User, inviter):
                await db.flush()
                db.add(Referral(inviter_id=inviter, invitee_id=user.id))
        logger.info("new_user_registered", user_id=user.id, username=user.username)
    else:
        # Update details if changed
        user.first_name = tg_user.first_name
        user.last_name = tg_user.last_name
        user.username = tg_user.username
        user.language_code = tg_user.language_code
        user.is_premium = bool(tg_user.is_premium)

    if user.is_blocked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been blocked",
        )

    await db.commit()
    await db.refresh(user)

    is_admin = user.id in settings.admin_ids
    token = create_access_token(
        subject=user.id,
        extra_claims={
            "username": user.username,
            "is_admin": is_admin,
        },
    )

    user_response = UserResponse(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        username=user.username,
        is_premium=user.is_premium,
        is_blocked=user.is_blocked,
        is_admin=is_admin,
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=user_response,
    )


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
):
    """
    Returns current authenticated user profile.
    """
    return UserResponse(
        id=current_user.id,
        first_name=current_user.first_name,
        last_name=current_user.last_name,
        username=current_user.username,
        is_premium=current_user.is_premium,
        is_blocked=current_user.is_blocked,
        is_admin=current_user.id in settings.admin_ids,
    )

def subscription_days(periods, today):
    """Elapsed calendar days of coverage, carrying early renewals forward."""
    total = 0
    previous_end = None
    for activation, months in periods:
        start = activation.date()
        start = max(start, previous_end) if previous_end else start
        if start >= today:
            break
        year, month = divmod(start.year * 12 + start.month - 1 + months, 12)
        end = start.replace(year=year, month=month + 1,
                            day=min(start.day, monthrange(year, month + 1)[1]))
        total += (min(end, today) - start).days
        previous_end = end
    return total


@router.get("/me/overview")
async def profile_overview(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    completed = Order.status == OrderStatus.COMPLETED
    orders, stars, premium = (await db.execute(
        select(func.count(Order.id),
               func.sum(case((completed & Product.product_type.in_(["STARS_CUSTOM", "STARS_FIXED"]), Order.quantity), else_=0)),
               func.sum(case((completed & (Product.product_type == "PREMIUM_MONTHS"), 1), else_=0)))
        .join(Product, Product.id == Order.product_id).where(Order.user_id == current_user.id)
    )).one()
    delivered = (select(func.min(OrderEvent.created_at))
                 .where(OrderEvent.order_id == Order.id, OrderEvent.to_status == OrderStatus.COMPLETED)
                 .scalar_subquery())
    activation = func.coalesce(delivered, Order.updated_at)
    periods = (await db.execute(
        select(activation, Order.quantity).join(Product, Product.id == Order.product_id)
        .where(Order.user_id == current_user.id, completed, Order.is_gift.is_(False),
               Product.product_type == "VPN_SUBSCRIPTION").order_by(activation, Order.id)
    )).all()
    invited = await db.scalar(select(func.count()).select_from(Referral).where(Referral.inviter_id == current_user.id))
    return {"orders": orders, "stars": stars or 0, "premium": premium or 0,
            "vpn_days": subscription_days(periods, datetime.now(timezone.utc).date()),
            "invited": invited, "invite_url": f"https://t.me/{settings.BOT_USERNAME.lstrip('@')}?startapp=ref_{current_user.id}"}
