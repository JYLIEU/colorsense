# /parse 功能验证：直接调 human_parser.parse，覆盖 A01 全部难例
import json
import sys
import time
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from human_parser import parse  # noqa: E402

IMG_DIR = Path(__file__).resolve().parent / "test_images" / "a01"

CASES = [
    ("worn11.jpg", "长西服（u2net 双空）"),
    ("worn12.jpg", "背心+裙（u2net bottom 空）"),
    ("worn03.jpg", "背带裤（u2net bottom 空）"),
    ("worn05.jpg", "短裤+长靴（u2net bottom 空）"),
    ("worn06.jpg", "半长裙（u2net bottom 空）"),
    ("worn07.jpg", "标准真人照"),
    ("multi01.jpg", "双人合照（u2net top 空）"),
    ("flat01.jpg", "平铺图"),
]

MAX_SIDE = 1536  # 与 /parse 端点一致

for name, note in CASES:
    path = IMG_DIR / name
    if not path.exists():
        print(f"[skip] {name} 不存在")
        continue
    img = Image.open(path).convert("RGB")
    if max(img.size) > MAX_SIDE:
        scale = MAX_SIDE / max(img.size)
        img = img.resize((round(img.width * scale), round(img.height * scale)),
                         Image.Resampling.LANCZOS)
    t0 = time.perf_counter()
    r = parse(img, 0)
    dt = (time.perf_counter() - t0) * 1000
    items = [
        f"{i['category']}({'+'.join(i['rawLabels'])}) ratio={i['maskRatio']} color={i.get('dominantColor')}"
        for i in r["items"]
    ]
    print(f"\n{name} [{note}] {dt:.0f}ms size={img.size}")
    print(f"  persons={len(r['persons'])} selected={r['personSelected']} "
          f"personRatios={[p['maskRatio'] for p in r['persons']]}")
    for it in items:
        print(f"  item: {it}")
