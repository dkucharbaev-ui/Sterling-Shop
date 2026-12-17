import sys
from pathlib import Path
import pytest

# Import both app.* and bot.bot.* as in the running bot.
root = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(root / "backend"), str(root)]
