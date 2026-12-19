import asyncio
import logging
import re
import os
import sys
from pathlib import Path
from weakref import WeakKeyDictionary

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "backend"))

from aiogram import Bot, Dispatcher, Router, types, F
from aiogram.enums import ChatType, ParseMode
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart, Command, StateFilter
from aiogram.types import FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from aiogram.client.default import DefaultBotProperties
from aiogram.client.session.aiohttp import AiohttpSession
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.fsm.context import FSMContext
from dotenv import load_dotenv
from pydantic import HttpUrl, ValidationError

load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
DEFAULT_MINI_APP_URL = "https://sterling-shop.vercel.app/"
ADMIN_IDS = [int(i.strip()) for i in os.getenv("ADMIN_IDS", "").split(",") if i.strip().isdigit()]
BOT_VERSION = "2.2.2"  # Для отслеживания деплоев

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("psycho_bot")

menu_router = Router()
fallback_router = Router()


TERMS_URL = "https://telegra.ph/Polzovatelskoe-soglashenie-11-17-65"
PRIVACY_URL = "https://telegra.ph/Politiki-konfidencialnosti-11-17"
WELCOME_ANIMATION = Path(__file__).resolve().parent / "assets" / "mirror-start-1080p.mp4"
_welcome_file_ids: WeakKeyDictionary[Bot, str] = WeakKeyDictionary()
WELCOME_CAPTION = (
    "Ну что, сравним? 👀\n\n"
    "Открывай Mirror Shop и смотри, сколько стоят привычные тебе Stars, Premium и VPN.\n\n"
    "Возможно, в следующий раз ты уже знаешь, куда зайти."
)


async def welcome_button(message: types.Message) -> InlineKeyboardButton:
    text = "Открыть мини-приложение"
    if message.chat.type != ChatType.PRIVATE:
        me = await message.bot.me()
        return InlineKeyboardButton(text=text, url=f"https://t.me/{me.username}?startapp")

    url = os.getenv("MINI_APP_URL", "").strip() or DEFAULT_MINI_APP_URL
    try:
        app = HttpUrl(url)
    except ValidationError:
        logger.warning("Некорректный MINI_APP_URL, открываю Mirror Shop")
        url = DEFAULT_MINI_APP_URL
    else:
        if app.scheme != "https" or app.host in {
            "localhost", "127.0.0.1", "store.example.com", "t.me", "telegram.me"
        }:
            url = DEFAULT_MINI_APP_URL
    return InlineKeyboardButton(text=text, web_app=WebAppInfo(url=url))


def legal_buttons() -> list[InlineKeyboardButton]:
    return [
        InlineKeyboardButton(text="📄 Соглашение", url=TERMS_URL),
        InlineKeyboardButton(text="🔒 Конфиденциальность", url=PRIVACY_URL),
    ]


def main_menu_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="🛡 Оформить VPN", callback_data="catalog")],
            [InlineKeyboardButton(text="📋 Мои заказы", callback_data="my_orders")],
            [InlineKeyboardButton(text="ℹ️ Помощь и тарифы", callback_data="help")],
            [InlineKeyboardButton(text="💬 Поддержка", url="tg://user?id=5996360364")],
            legal_buttons(),
        ]
    )


# ── Команда /start ──
@menu_router.message(CommandStart())
async def cmd_start(message: types.Message, state: FSMContext):
    await state.clear()
    vpn = re.fullmatch(r"/start(?:@\w+)? vpn_(1|3|6|12)_(ios|android|windows|macos|tv)", message.text or "")
    if vpn:
        months, device = vpn.groups()
        devices = {"ios": "iPhone / iPad", "android": "Android", "windows": "Windows",
                   "macos": "macOS", "tv": "Smart TV"}
        await state.update_data(vpn_device=devices[device])
        await message.answer(
            f"Ваш VPN · {months} мес. · {devices[device]}",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[[
                InlineKeyboardButton(text="Перейти к оформлению", callback_data=f"prod:vpn-{months}m")
            ]]),
        )
        return

    options = dict(
        width=1920,
        height=1080,
        duration=6,
        caption=WELCOME_CAPTION,
        reply_markup=InlineKeyboardMarkup(
            inline_keyboard=[[await welcome_button(message)], legal_buttons()]
        ),
        parse_mode=None,
    )
    cached = _welcome_file_ids.get(message.bot)
    if cached:
        try:
            await message.answer_animation(animation=cached, **options)
            return
        except TelegramBadRequest as exc:
            if "file" not in exc.message.lower():
                raise
            _welcome_file_ids.pop(message.bot, None)

    sent = await message.answer_animation(animation=FSInputFile(WELCOME_ANIMATION), **options)
    if sent.animation:
        _welcome_file_ids[message.bot] = sent.animation.file_id


# ── Команда /cancel ──
@menu_router.message(Command("cancel"))
async def cmd_cancel(message: types.Message, state: FSMContext):
    await state.clear()
    await message.answer("❌ Действие отменено.", reply_markup=main_menu_kb())


# ── Команда /help ──
@menu_router.message(Command("help"))
async def cmd_help(message: types.Message):
    await message.answer(
        "📖 <b>Команды бота:</b>\n\n"
        "/start — Главное меню\n"
        "/catalog — Тарифы VPN\n"
        "/orders — Список ваших заказов\n"
        "/cancel — Отменить текущее действие\n"
        "/status — Проверить статус работы бота\n\n"
        "💬 Поддержка: нажмите кнопку ниже для связи с администратором.\n\n"
        f"📄 <a href='{TERMS_URL}'>Пользовательское соглашение</a>\n"
        f"🔒 <a href='{PRIVACY_URL}'>Политика конфиденциальности</a>",
        reply_markup=main_menu_kb(),
        parse_mode=ParseMode.HTML,
        disable_web_page_preview=True,
    )


# ── Callback "Помощь" ──
@menu_router.callback_query(F.data == "help")
async def cb_help(cb: types.CallbackQuery):
    await cb.message.edit_text(
        "📖 <b>Как оформить VPN:</b>\n\n"
        "1️⃣ Нажмите <b>«🛡 Оформить VPN»</b>\n"
        "2️⃣ Выберите подходящий тариф (1, 3, 6 или 12 месяцев)\n"
        "3️⃣ Укажите ваш @username\n"
        "4️⃣ Выберите способ оплаты (Карты РФ / СБП или Крипта)\n"
        "5️⃣ Оплатите по ссылке и нажмите <b>«🔄 Проверить оплату»</b>\n"
        "6️⃣ VPN-ключ и инструкция будут отправлены вам в этот чат!\n\n"
        f"📄 <a href='{TERMS_URL}'>Пользовательское соглашение</a>\n"
        f"🔒 <a href='{PRIVACY_URL}'>Политика конфиденциальности</a>",
        reply_markup=InlineKeyboardMarkup(
            inline_keyboard=[
                legal_buttons(),
                [InlineKeyboardButton(text="🛡 Оформить VPN", callback_data="catalog")],
                [InlineKeyboardButton(text="⬅️ Главное меню", callback_data="main_menu")],
            ]
        ),
        parse_mode="HTML",
        disable_web_page_preview=True,
    )


# ── Callback "Главное меню" ──
@menu_router.callback_query(F.data == "main_menu")
async def cb_main_menu(cb: types.CallbackQuery, state: FSMContext):
    await state.clear()
    name = cb.from_user.first_name if cb.from_user else "друг"
    await cb.message.edit_text(
        f"👋 <b>{name}</b>, выберите нужное действие 👇",
        reply_markup=main_menu_kb(),
        parse_mode="HTML",
        disable_web_page_preview=True,
    )


# ── Команда /orders ──
@menu_router.message(Command("orders"))
async def cmd_orders(message: types.Message):
    from bot.bot.db import async_session, get_user_orders
    from app.models.order import OrderStatus

    async with async_session() as db:
        orders = await get_user_orders(db, message.from_user.id)

    if not orders:
        await message.answer(
            "📭 У вас пока нет оформленных заказов.\n\nНажмите кнопку ниже, чтобы перейти в каталог 👇",
            reply_markup=InlineKeyboardMarkup(
                inline_keyboard=[[InlineKeyboardButton(text="🛒 В каталог", callback_data="catalog")]]
            ),
        )
        return

    status_emoji = {
        "CREATED": "🆕",
        "AWAITING_PAYMENT": "⏳ Ожидает оплаты",
        "PAID": "✅ Оплачен",
        "FULFILLING": "🔄 Доставляется",
        "COMPLETED": "🎉 Выполнен",
        "FAILED": "❌ Ошибка",
        "CANCELLED": "🚫 Отменён",
        "REFUNDED": "💸 Возврат",
    }

    lines = []
    rows = []
    for o in orders:
        emoji_st = status_emoji.get(o.status.value, o.status.value)
        pname = o.product.name if o.product else "Товар"
        lines.append(
            f"<b>Заказ #{o.order_number}</b>\n"
            f"  • {pname} × {o.quantity}\n"
            f"  • Получатель: @{o.recipient_username}\n"
            f"  • Сумма: {o.fiat_amount}₽ ({o.payment_provider.value})\n"
            f"  • Статус: {emoji_st}"
        )
        if o.status == OrderStatus.AWAITING_PAYMENT and o.payment_url:
            rows.append([
                InlineKeyboardButton(text=f"💳 Оплатить #{o.order_number}", url=o.payment_url),
                InlineKeyboardButton(text="🔄 Проверить", callback_data=f"check_order:{o.id}"),
            ])

    rows.append([InlineKeyboardButton(text="🛒 В каталог", callback_data="catalog")])

    text = "📋 <b>Ваши последние заказы:</b>\n\n" + "\n\n".join(lines)
    await message.answer(
        text,
        reply_markup=InlineKeyboardMarkup(inline_keyboard=rows),
        parse_mode=ParseMode.HTML,
        disable_web_page_preview=True,
    )


# ── Команда /status ──
@menu_router.message(Command("status"))
async def cmd_status(message: types.Message):
    from bot.bot.db import async_session, get_products_by_category
    vpn_count = 0
    db_status = "❌ Ошибка"
    try:
        async with async_session() as db:
            prods = await get_products_by_category(db, "vpn")
            vpn_count = len(prods) if prods else 0
        db_status = f"✅ OK ({vpn_count} VPN тарифов)"
    except Exception as e:
        db_status = f"❌ {e}"

    await message.answer(
        f"🟢 <b>Бот работает в штатном режиме</b>\n\n"
        f"🔖 <b>Версия:</b> {BOT_VERSION}\n"
        f"🗄 <b>База данных:</b> {db_status}\n"
        f"⚡ <b>Платёжные шлюзы:</b> CryptoBot & Lava Pay (подключены)\n"
        f"⭐ <b>Курс:</b> 1.65₽ за 1 звезду\n"
        f"📦 <b>Доставка звёзд:</b> активна",
        parse_mode=ParseMode.HTML,
        disable_web_page_preview=True,
    )


# ── Fallback для неизвестных сообщений вне FSM-состояний ──
@fallback_router.message(StateFilter(None), F.text)
async def fallback_unknown_text(message: types.Message):
    await message.answer(
        "🤔 Я не понял эту команду.\n\n"
        "Используйте кнопки меню ниже или команду /start 👇",
        reply_markup=main_menu_kb(),
    )


async def wait_for_previous_poller():
    # Allow Railway to retire the previous container and its 20-second long poll.
    if os.getenv("RAILWAY_DEPLOYMENT_ID"):
        await asyncio.sleep(30)


async def main():
    if not BOT_TOKEN:
        logger.error("BOT_TOKEN не задан!")
        return

    # 1. Инициализация базы данных и каталога
    from bot.bot.db import init_db
    await init_db()
    logger.info("База данных проверена и готова к работе")

    storage = MemoryStorage()
    dp = Dispatcher(storage=storage)

    # 2. Подключение роутеров в строгом порядке:
    #    Каталог и FSM-обработчики ДОЛЖНЫ быть первыми,
    #    а fallback для вне-FSM сообщений — в самом конце!
    from bot.bot.handlers.catalog import router as catalog_router
    dp.include_router(catalog_router)
    dp.include_router(menu_router)
    dp.include_router(fallback_router)

    session = AiohttpSession()
    bot = Bot(
        token=BOT_TOKEN,
        session=session,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )

    # 3. Сброс зависших вебхуков
    await bot.delete_webhook(drop_pending_updates=True)
    await wait_for_previous_poller()
    me = await bot.me()
    logger.info(f"Бот запущен: @{me.username} (ID: {me.id}), версия {BOT_VERSION}")

    try:
        await dp.start_polling(bot, polling_timeout=20)
    finally:
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
