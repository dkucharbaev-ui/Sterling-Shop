import pytest
from aiogram import Bot
from aiogram.dispatcher.event.bases import UNHANDLED
from aiogram.fsm.context import FSMContext
from aiogram.fsm.storage.base import StorageKey
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.methods import SendAnimation, SendMessage
from aiogram.types import Message

from bot.bot import main
from bot.bot.handlers.catalog import router as catalog_router
from bot.bot.states import OrderFlow


pytestmark = pytest.mark.asyncio
APP_URL = "https://shop.example.org/app?lang=ru"


async def send_start(monkeypatch, text="/start", chat="private", step=None):
    sent = []

    async def record(bot, method, **kwargs):
        sent.append(method)

    bot = Bot("123456:test")
    monkeypatch.setattr(bot.session, "make_request", record)
    monkeypatch.setattr(main, "BOT_USERNAME", "@TestShopBot")
    message = Message.model_validate({
        "message_id": 1, "date": 1700000000, "text": text,
        "chat": {"id": 42, "type": chat},
        "from": {"id": 42, "is_bot": False, "first_name": "<Аня> & Макс"},
    }).as_(bot)
    state = FSMContext(MemoryStorage(), StorageKey(bot_id=bot.id, chat_id=42, user_id=42))
    await state.set_state(step)
    for router in (catalog_router, main.menu_router):
        result = await router.propagate_event(
            "message", message, bot=bot, state=state, raw_state=await state.get_state()
        )
        if result is not UNHANDLED:
            break
    assert len(sent) == 1
    return sent[0], state


@pytest.mark.parametrize("step", [None, OrderFlow.entering_quantity, OrderFlow.entering_recipient])
async def test_start_opens_shop_even_during_checkout(monkeypatch, step):
    monkeypatch.setenv("MINI_APP_URL", APP_URL)
    reply, state = await send_start(monkeypatch, step=step)
    assert isinstance(reply, SendAnimation)
    assert reply.animation.path.name == "mirror-start.mp4"
    with reply.animation.path.open("rb") as stream:
        assert stream.read(8)[4:] == b"ftyp"
    assert await state.get_state() is None
    assert reply.caption == (
        "Ну что, сравним? 👀\n\n"
        "Открывай Mirror Shop и смотри, сколько стоят привычные тебе Stars, Premium и VPN.\n\n"
        "Возможно, в следующий раз ты уже знаешь, куда зайти."
    )
    [[button], [terms, privacy]] = reply.reply_markup.inline_keyboard
    assert button.text == "Открыть мини-приложение"
    assert button.web_app.url == APP_URL
    assert (terms.url, privacy.url) == (main.TERMS_URL, main.PRIVACY_URL)


@pytest.mark.parametrize("chat,url", [
    ("group", APP_URL), ("private", ""), ("private", "http://localhost:5173"),
    ("private", "https://store.example.com"),
])
async def test_start_uses_telegram_link_when_web_app_unavailable(monkeypatch, chat, url):
    monkeypatch.setenv("MINI_APP_URL", url)
    reply, _ = await send_start(monkeypatch, chat=chat)
    button = reply.reply_markup.inline_keyboard[0][0]
    assert button.url == "https://t.me/TestShopBot?startapp"
    assert button.web_app is None


async def test_vpn_start_keeps_device_and_selected_plan(monkeypatch):
    reply, state = await send_start(monkeypatch, "/start vpn_6_ios")
    assert isinstance(reply, SendMessage)
    assert (await state.get_data())["vpn_device"] == "iPhone / iPad"
    assert reply.reply_markup.inline_keyboard[0][0].callback_data == "prod:vpn-6m"
