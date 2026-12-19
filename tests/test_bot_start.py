import pytest
from aiogram import Bot
from aiogram.dispatcher.event.bases import UNHANDLED
from aiogram.fsm.context import FSMContext
from aiogram.fsm.storage.base import StorageKey
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.methods import GetMe, SendAnimation, SendMessage
from aiogram.types import Message, User

from bot.bot import main
from bot.bot.handlers.catalog import router as catalog_router
from bot.bot.states import OrderFlow


pytestmark = pytest.mark.asyncio
APP_URL = "https://shop.example.org/app?lang=ru"


@pytest.fixture(autouse=True)
def clear_welcome_cache():
    main._welcome_file_ids.clear()


async def send_start(monkeypatch, text="/start", chat="private", step=None, bot=None):
    sent = []

    async def record(bot, method, **kwargs):
        if isinstance(method, GetMe):
            return User(id=bot.id, is_bot=True, first_name="Mirror Shop", username="Ska1LStarsBot")
        sent.append(method)
        if isinstance(method, SendAnimation):
            return Message.model_validate({
                "message_id": 2, "date": 1700000000, "chat": {"id": 42, "type": chat},
                "animation": {"file_id": "welcome-id", "file_unique_id": "welcome",
                              "width": 1920, "height": 1080, "duration": 6},
            })

    bot = bot or Bot("123456:test")
    monkeypatch.setattr(bot.session, "make_request", record)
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
    assert reply.animation.path.name == "mirror-start-1080p.mp4"
    with reply.animation.path.open("rb") as stream:
        header = stream.read(8192)
        assert header[4:8] == b"ftyp"
        assert b"avc1" in header
    assert (reply.width, reply.height) == (1920, 1080)
    assert reply.duration == 6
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


@pytest.mark.parametrize("url", [
    None, "", "http://localhost:5173", "https://store.example.com",
    "https://t.me/AnotherBot?startapp", "not a URL",
])
async def test_private_start_opens_mirror_shop_directly(monkeypatch, url):
    if url is None:
        monkeypatch.delenv("MINI_APP_URL", raising=False)
    else:
        monkeypatch.setenv("MINI_APP_URL", url)
    reply, _ = await send_start(monkeypatch)
    button = reply.reply_markup.inline_keyboard[0][0]
    assert button.web_app is not None
    assert button.web_app.url == "https://sterling-shop.vercel.app/"
    assert button.url is None


async def test_group_start_uses_mirror_bot(monkeypatch):
    monkeypatch.setenv("MINI_APP_URL", APP_URL)
    reply, _ = await send_start(monkeypatch, chat="group")
    button = reply.reply_markup.inline_keyboard[0][0]
    assert button.url == "https://t.me/Ska1LStarsBot?startapp"
    assert button.web_app is None


async def test_vpn_start_keeps_device_and_selected_plan(monkeypatch):
    reply, state = await send_start(monkeypatch, "/start vpn_6_ios")
    assert isinstance(reply, SendMessage)
    assert (await state.get_data())["vpn_device"] == "iPhone / iPad"
    assert reply.reply_markup.inline_keyboard[0][0].callback_data == "prod:vpn-6m"


async def test_repeat_start_reuses_telegram_animation_for_this_bot(monkeypatch):
    bot = Bot("123456:test")
    first, _ = await send_start(monkeypatch, bot=bot)
    again, _ = await send_start(monkeypatch, bot=bot)
    assert first.animation.path.name == "mirror-start-1080p.mp4"
    assert again.animation == "welcome-id"
    assert (again.caption, again.reply_markup) == (first.caption, first.reply_markup)


async def test_railway_handoff_waits_for_previous_poll(monkeypatch):
    from unittest.mock import AsyncMock

    sleep = AsyncMock()
    monkeypatch.setattr(main.asyncio, "sleep", sleep)
    monkeypatch.delenv("RAILWAY_DEPLOYMENT_ID", raising=False)
    await main.wait_for_previous_poller()
    sleep.assert_not_awaited()
    monkeypatch.setenv("RAILWAY_DEPLOYMENT_ID", "test-deploy")
    await main.wait_for_previous_poller()
    sleep.assert_awaited_once_with(30)
