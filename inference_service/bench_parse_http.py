# /parse HTTP 端点验证（同步调用，覆盖难例 + personIndex 切人）
import io
import json
import sys
import time
from pathlib import Path

import requests
from PIL import Image

BASE = "http://127.0.0.1:8000"
IMG_DIR = Path(__file__).resolve().parent / "test_images" / "a01"

CASES = [
    ("worn11.jpg", 0, "长西服"),
    ("worn12.jpg", 0, "背心+裙"),
    ("multi01.jpg", 0, "双人-选人0"),
    ("multi01.jpg", 1, "双人-选人1"),
    ("flat01.jpg", 0, "平铺图"),
]

for name, idx, note in CASES:
    path = IMG_DIR / name
    img = Image.open(path).convert("RGB")
    if max(img.size) > 1536:
        scale = 1536 / max(img.size)
        img = img.resize((round(img.width * scale), round(img.height * scale)),
                         Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    t0 = time.perf_counter()
    r = requests.post(
        f"{BASE}/parse",
        files={"image": (name, buf.getvalue(), "image/jpeg")},
        data={"personIndex": str(idx)},
        timeout=120,
    )
    dt = (time.perf_counter() - t0) * 1000
    print(f"\n{name} personIndex={idx} [{note}] http={r.status_code} {dt:.0f}ms")
    if r.status_code != 200:
        print("  body:", r.text[:300])
        continue
    d = r.json()
    print(f"  success={d['success']} persons={len(d['persons'])} selected={d['personSelected']} "
          f"fallback={d['fallbackUsed']} durationMs={d['durationMs']} imageSize={d.get('imageSize')}")
    assert d.get("imageSize") == {"width": img.width, "height": img.height}, \
        f"imageSize={d.get('imageSize')} 应等于发送尺寸 {img.size}"
    for i in d["items"]:
        png = i.get("maskPng", "")
        print(f"  item: {i['category']} labels={i['rawLabels']} ratio={i['maskRatio']} "
              f"color={i.get('dominantColor')} bbox={i['bbox']} pngBytes={len(png) * 3 // 4}")

# imageSize 校验：发送未缩放大图，服务端应封顶到 1536 并回传封顶后尺寸
print("\n== imageSize 校验（原图 3000x4500，预期 1024x1536）==")
r = requests.post(f"{BASE}/parse",
                  files={"image": ("worn03-raw.jpg", (IMG_DIR / "worn03.jpg").read_bytes(), "image/jpeg")},
                  data={"personIndex": "0"}, timeout=180)
d = r.json()
print(f"  status={r.status_code} imageSize={d.get('imageSize')}")
assert d.get("imageSize") == {"width": 1024, "height": 1536}, \
    f"服务端封顶尺寸应为 1024x1536，实际 {d.get('imageSize')}"
print("  OK")

# 边界用例
print("\n== 边界 ==")
r = requests.post(f"{BASE}/parse", files={"image": ("x.txt", b"hello", "text/plain")}, timeout=30)
print(f"  wrong mime -> {r.status_code} {r.json().get('detail')}")
r = requests.post(f"{BASE}/parse", files={"image": ("x.jpg", b"hello", "image/jpeg")}, timeout=30)
print(f"  corrupt image -> {r.status_code} {r.json().get('detail')}")
buf = io.BytesIO()
Image.new("RGB", (100, 100), "white").save(buf, format="JPEG")
r = requests.post(f"{BASE}/parse", files={"image": ("w.jpg", buf.getvalue(), "image/jpeg")},
                  data={"personIndex": "-1"}, timeout=30)
print(f"  negative personIndex -> {r.status_code} {r.json().get('detail')}")
r = requests.post(f"{BASE}/parse", files={"image": ("w.jpg", buf.getvalue(), "image/jpeg")}, timeout=120)
print(f"  blank white image -> {r.status_code} items={len(r.json().get('items', []))} "
      f"fallback={r.json().get('fallbackUsed')} persons={len(r.json().get('persons', []))}")
