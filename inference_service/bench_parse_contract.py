"""R4 前端链路依赖回归：直连推理服务 /parse，验证 worn11/多人/平铺图的契约。"""
import base64
import json
import sys
import time
import urllib.request

BASE = "http://localhost:8000"
IMG_DIR = "inference_service/test_images/a01"

CASES = [
    ("worn11.jpg", 0),   # 长西服
    ("multi01.jpg", 0),  # 多人（默认最大）
    ("multi01.jpg", 1),  # 多人切换第 2 人
    ("flat01.jpg", 0),   # 平铺
    ("worn12.jpg", 0),   # dress → 前端须手动归入
]

def parse(name: str, person_index: int) -> dict:
    boundary = "----r4regression"
    with open(f"{IMG_DIR}/{name}", "rb") as f:
        raw = f.read()
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\n"
        f"Content-Type: image/jpeg\r\n\r\n".encode() + raw + b"\r\n",
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"personIndex\"\r\n\r\n{person_index}\r\n".encode(),
        f"--{boundary}--\r\n".encode(),
    ]
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{BASE}/parse",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=120) as resp:
        payload = json.loads(resp.read().decode())
    return {**payload, "_ms": round((time.time() - t0) * 1000)}

ok = True
for name, idx in CASES:
    try:
        r = parse(name, idx)
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL {name}#{idx}: {exc}")
        ok = False
        continue
    items = r.get("items") or []
    persons = r.get("persons") or []
    image_size = r.get("imageSize") or {}
    item_summary = []
    for it in items:
        card = it.get("cardPng") or ""
        crop = it.get("cropJpg") or ""
        card_bytes = len(base64.b64decode(card.split(",", 1)[-1])) if card else 0
        crop_bytes = len(base64.b64decode(crop.split(",", 1)[-1])) if crop else 0
        item_summary.append(
            f"{it.get('category')}({','.join(it.get('rawLabels') or [])}) "
            f"maskRatio={it.get('maskRatio')} cardBytes={card_bytes} cropBytes={crop_bytes} "
            f"bbox={it.get('bbox')} color={it.get('dominantColor')} "
            f"secondary={it.get('secondaryColor')} fit={it.get('fitType')} pattern={it.get('patternType')}"
        )
    print(
        f"OK {name}#{idx}: {r['_ms']}ms fallback={r.get('fallbackUsed')} "
        f"persons={[p['id'] for p in persons]} selected={r.get('personSelected')} "
        f"size={image_size.get('width')}x{image_size.get('height')}"
    )
    for line in item_summary:
        print(f"    - {line}")
    # A04 契约：每件必有 cardPng，且常规件应有 cropJpg 与主色
    if not items or not image_size.get("width"):
        ok = False
    for it in items:
        if not it.get("cardPng") or not it.get("cropJpg") or not it.get("dominantColor"):
            print(f"FAIL {name}#{idx}: item missing A04 fields -> {sorted(it.keys())}")
            ok = False

sys.exit(0 if ok else 1)
