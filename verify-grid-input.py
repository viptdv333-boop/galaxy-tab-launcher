# Windows driver for verify-grid-input.cjs. Never send input to a different window.
import ctypes as c
import os
import sys
import time
from ctypes import wintypes as w

u = c.windll.user32
u.SetProcessDpiAwarenessContext(c.c_void_p(-4))
h = int(sys.argv[1])
pid = w.DWORD()
rect = w.RECT()
if not u.GetWindowRect(h, c.byref(rect)):
    raise RuntimeError("Missing test window")
xy = (((rect.left + rect.right) // 2) & 65535) | (((rect.top + rect.bottom) // 2) << 16)


def post(msg, wp, lp):
    u.GetWindowThreadProcessId(h, c.byref(pid))
    if pid.value != os.getppid() or not u.IsWindowVisible(h):
        raise RuntimeError("Test window changed")
    if not u.PostMessageW(h, msg, wp, lp):
        raise RuntimeError("PostMessage failed")


u.WindowFromPoint.argtypes = [w.POINT]
if sys.argv[2].startswith('h'):
    center = w.POINT((rect.left+rect.right)//2, (rect.top+rect.bottom)//2)
    target = u.GetAncestor(u.WindowFromPoint(center), 2)
    if target != h or u.GetForegroundWindow() != h:
        raise RuntimeError(f"Window obscured {target} active {u.GetForegroundWindow()} expected {h}")
for token in sys.argv[2:]:
    value = int(token[1:])
    if token.startswith('p'):
        time.sleep(value / 1000)
    elif token.startswith('k') and value in (13, 37, 38, 39, 40, 46):
        scan = (u.MapVirtualKeyW(value, 0) << 16) | 1
        if value != 13:
            scan |= 1 << 24
        post(0x100, value, scan)
        time.sleep(.025)
        post(0x101, value, scan | 0xc0000000)
    elif token.startswith('h'):
        post(0x20e, value << 16, xy)
    else:
        raise ValueError(token)
