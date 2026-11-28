#!/usr/bin/env python3
"""校验微信游戏圈按钮图片格式与 <= 50KB 门禁（跨平台替代 check-game-club-asset.ps1）"""
import sys
import json
from pathlib import Path

MAX_BYTES = 50 * 1024
ALLOWED = {'.png', '.jpg', '.jpeg'}

def check_asset(file_path: str) -> dict:
    p = Path(file_path).resolve()
    if not p.is_file():
        raise FileNotFoundError(f"未找到按钮图片: {p}")
    ext = p.suffix.lower()
    if ext not in ALLOWED:
        raise ValueError(f"不支持的图片格式 {ext}，仅允许 PNG/JPG/JPEG")
    size = p.stat().st_size
    return {
        "path": str(p),
        "extension": ext,
        "bytes": size,
        "kibibytes": round(size / 1024.0, 2),
        "maxBytes": MAX_BYTES,
        "withinLimit": size <= MAX_BYTES,
    }

if __name__ == "__main__":
    if len(sys.argv) > 1:
        target = sys.argv[1]
    else:
        repo_icon = Path(__file__).resolve().parent.parent / "assets" / "ui" / "btn_game_club.png"
        target = str(repo_icon) if repo_icon.is_file() else "shanhai-archery-miniapp/assets/ui/btn_game_club.png"
    res = check_asset(target)
    print(json.dumps(res, ensure_ascii=False))
    sys.exit(0 if res["withinLimit"] else 2)
