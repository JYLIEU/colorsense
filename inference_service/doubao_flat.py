"""A03/A07：Seedream 图生图补全（穿着照拆出的单品 → 完整平铺商品图）。

链路位置：SCHP 拆分出单品的 mask/rgb 之后，生成白底孤立参考图，调豆包
Seedream 重绘为完整平铺图，再做颜色校正把主色线性拉回真实值。

产物字段：
- flatImage：Data URI JPEG（白底平铺图，给穿搭创作当素材）
- 保留 cardPng / dominantColor：主色一律只从真实像素取，不被生成图污染

失败不阻断主链路（返回 None，调用方按 V-A07 降级为仅卡片）。
"""

import base64
import json
import os
import urllib.request
from time import perf_counter

import cv2
import numpy as np

CARD_JPEG_QUALITY = 90

CAT_CN = {
    "top": "上衣",
    "bottom": "下装",
    "outerwear": "外套",
    "dress": "连衣裙",
    "shoes": "鞋",
    "bag": "箱包",
    "accessories": "配饰",
}
FIT_CN = {"short": "短款", "regular": "常规版型", "long": "长款"}
# fit_name 只对服装类有意义（按长宽比判版型）
_CLOTH_CATS = {"top", "bottom", "outerwear", "dress"}

ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env.local")

_LBL_TO_CAT = {"top": 5, "bottom": 9, "outerwear": 7, "dress": 6}


def _env(name: str) -> str:
    if not os.path.exists(ENV_PATH):
        return os.environ.get(name, "")
    with open(ENV_PATH, encoding="utf-8") as f:
        for line in f:
            if line.startswith(name + "="):
                return line.split("=", 1)[1].strip().strip('"')
    return os.environ.get(name, "")


def _trace(msg: str) -> None:
    print(f"[flat] {msg}", flush=True)


def _to_b64_jpeg(rgb: np.ndarray) -> str:
    # cv2 按 BGR 解释通道，RGB 输入必须先翻转 R/B，否则红蓝反色
    ok, buf = cv2.imencode(".jpg", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR),
                           [cv2.IMWRITE_JPEG_QUALITY, CARD_JPEG_QUALITY])
    if not ok:
        raise RuntimeError("jpeg encode failed")
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def color_name(r: int, g: int, b: int) -> str:
    import colorsys

    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    h = h * 360
    if v < 0.12:
        return "黑色"
    if s < 0.12 and v > 0.85:
        return "白色"
    if s < 0.15:
        return "浅灰色" if v > 0.55 else "深灰色"
    pre = "深" if v < 0.5 else ("浅" if v > 0.75 else "")
    if h < 15 or h >= 345:
        return pre + "红色"
    if h < 45:
        return pre + ("橙色" if s > 0.45 and v > 0.45 else "咖色")
    if h < 70:
        return pre + "卡其色"
    if h < 160:
        return pre + "绿色"
    if h < 200:
        return pre + "青色"
    if h < 260:
        return pre + "蓝色"
    return pre + "紫红色"


def pattern_type(rgb: np.ndarray, mask: np.ndarray) -> str:
    """从真实像素判图案：格子/条纹/印花/纯色。返回英文（喂提示词）。"""
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    k = max(3, (int(0.04 * min(rgb.shape[:2])) | 1))
    inner = cv2.erode(mask.astype(np.uint8), np.ones((k, k), np.uint8)).astype(bool)
    if inner.sum() < 500:
        inner = mask
    edges = cv2.Canny(gray, 60, 150)
    density = float(edges[inner].mean()) / 255.0 if inner.any() else 0.0
    if density <= 0.08:
        return "plain solid"
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx ** 2 + gy ** 2)
    ang = np.abs(np.arctan2(gy, gx)) * 180 / np.pi
    ang = np.where(ang > 90, 180 - ang, ang)
    sel = inner & (mag > 80)
    if sel.sum() < 50:
        return "plain solid"
    hist, _ = np.histogram(ang[sel], bins=18, range=(0, 90))
    total = max(float(hist.sum()), 1.0)
    horiz = hist[:3].sum() / total
    vert = hist[-3:].sum() / total
    if horiz > 0.14 and vert > 0.14:
        return "plaid checkered pattern"
    if max(horiz, vert) > 0.28:
        return "striped pattern"
    return "printed pattern"


def fit_name(rgb: np.ndarray, mask: np.ndarray, category: str | None) -> str:
    """服装类按长宽比给版型描述；非服装类（鞋/包/配饰）返回空串，不硬套版型。"""
    h_ = rgb.shape[0] / max(1, rgb.shape[1])
    thr = {"top": (0.90, 1.25), "outerwear": (0.95, 1.30), "dress": (1.10, 1.60), "bottom": (1.30, 1.80)}
    lo, hi = thr.get(category or "", (0.95, 1.25))
    return FIT_CN["short"] if h_ <= lo else (FIT_CN["long"] if h_ >= hi else FIT_CN["regular"])


def _color_correct(out_rgb: np.ndarray, target: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """把生成图非背景区的中位数线性拉回真实主色。"""
    gray = out_rgb.mean(axis=2)
    fg = gray < 240
    if fg.sum() < 64:
        return out_rgb, np.median(out_rgb.reshape(-1, 3).astype(np.float64), axis=0)
    origin = np.median(out_rgb[fg].astype(np.float64), axis=0)
    scale = np.maximum(target, 8.0) / np.maximum(origin, 8.0)
    corrected = np.clip(out_rgb.astype(np.float64) * scale, 0, 255).astype(np.uint8)
    return corrected, np.median(corrected[fg].astype(np.float64), axis=0)


def gen_flat_from_card(card_png_b64: str, category: str | None) -> dict[str, object] | None:
    """从标准化卡片（透明底 PNG，A04 make_card 产物）生成完整平铺图。

    拆分阶段不调 API；用户在导入页确认要入库的单件，前端回传 cardPng，
    这里从 alpha 通道恢复 mask、从 RGB 恢复真实像素，再走 gen_flat_image。
    """
    try:
        raw = base64.b64decode(card_png_b64.split(",", 1)[-1])
        rgba = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
        if rgba is None or rgba.ndim != 3 or rgba.shape[2] != 4:
            return None
        rgb = cv2.cvtColor(rgba, cv2.COLOR_BGRA2RGB)
        mask = rgba[:, :, 3] >= 128
        if mask.sum() < 32:
            return None
        return gen_flat_image(rgb, mask, category)
    except Exception:
        return None


def gen_flat_image(rgb: np.ndarray, mask: np.ndarray, category: str | None) -> dict[str, object] | None:
    """穿着照单件 → 完整平铺商品图。

    成功返回 {"flatImage": jpegDataUri, "flatColor": "#RRGGBB"}；失败返回 None。
    """
    key = _env("DOUBAO_IMAGE_API_KEY")
    if not key:
        return None
    if rgb is None or mask is None or rgb.size == 0 or mask.size == 0:
        return None
    binary = mask if mask.dtype == bool else mask >= 128
    ys, xs = np.where(binary)
    if len(ys) < 32:
        return None
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    crop_rgb = rgb[y0:y1 + 1, x0:x1 + 1]
    crop_mask = binary[y0:y1 + 1, x0:x1 + 1]
    if crop_mask.sum() < 32:
        return None
    # 白底孤立参考图（真实像素，模型可看到真实颜色/款式/图案）
    ref = np.full_like(crop_rgb, 255)
    ref[crop_mask] = crop_rgb[crop_mask]

    pixels = crop_rgb[crop_mask].astype(np.float64)
    med = np.median(pixels, axis=0)
    tr, tg, tb = float(med[0]), float(med[1]), float(med[2])
    cat = category if category in CAT_CN else "top"
    cn = color_name(int(tr), int(tg), int(tb))
    fit = fit_name(crop_rgb, crop_mask, cat) if cat in _CLOTH_CATS else ""
    pat = pattern_type(crop_rgb, crop_mask)

    # 按品类给结构化描述：绝不能对裤子提 neckline/sleeves，否则模型会画成上衣，
    # 甚至把两条裤腿各画成一件独立上衣。数量约束同样按品类：鞋按「双」计
    # （左右各一只），其余按「单件不可拆分」计——若对鞋也喊「只画一个物品」，
    # 模型为服从该指令会只画一只鞋（曾经的实际现象）。
    if cat == "bottom":
        structure = (
            "a single lower-body garment with a waistband, two complete trouser legs "
            "(or one continuous skirt) joined together at the crotch and waist"
        )
        completeness = "the waistband and both trouser legs fully visible and connected"
        quantity = (
            "Crucial: one item only, all parts connected as a single piece, "
            "do not draw two separate items and do not split the garment into pieces; "
            "no sleeves, no neckline, no collar, no shirt bodice."
        )
    elif cat == "dress":
        structure = (
            "a single one-piece dress with a neckline, one connected bodice and skirt"
        )
        completeness = "the whole dress from neckline to hem fully visible"
        quantity = (
            "Crucial: one item only, all parts connected as a single piece, "
            "do not draw two separate items; not two separate garments."
        )
    elif cat == "shoes":
        structure = "one pair of shoes, a left shoe and a right shoe shown side by side"
        completeness = "both shoes complete with soles, heels, toe boxes and any laces or straps"
        quantity = (
            "Crucial: exactly one pair of shoes — a left shoe and a right shoe of the same "
            "pair, side by side. The reference photo may show only one shoe of the pair; "
            "you must still draw the complete matching pair. "
            "Do not draw only a single shoe, and do not draw extra shoes beyond this pair."
        )
    elif cat == "bag":
        structure = "a single bag with its main body fully formed"
        completeness = "the whole bag including handles or strap and any hardware fully visible"
        quantity = (
            "Crucial: one item only, do not draw two separate items; "
            "not multiple bags, no missing handle or strap."
        )
    elif cat == "accessories":
        structure = "a single fashion accessory item (hat, scarf, belt, jewelry or similar)"
        completeness = "the whole accessory complete and intact, nothing cut off"
        quantity = (
            "Crucial: one item only, do not draw two separate items; "
            "not multiple accessories, no broken or missing parts."
        )
    else:  # top / outerwear
        structure = (
            "a single upper-body garment with one neckline, two connected sleeves and one hem"
        )
        completeness = "both sleeves and the full hem fully visible and connected to the body"
        quantity = (
            "Crucial: one item only, all parts connected as a single piece, "
            "do not draw two separate items and do not split the garment into pieces; "
            "not a pair of pants, no trouser legs."
        )

    # 非服装类（鞋/包/配饰）没有「摊开」的形态，模型容易把单体画得充满画面，
    # 导致最终卡片主体占比偏大（实测鞋 alpha 占画布 65%、上装仅 47%）。
    # 对它们明确要求四周留白、主体约占画面 2/3；服装类保持原约束即可。
    if cat in _CLOTH_CATS:
        item_word = "garment"
        margin_hint = "with even white margins"
        unfold = (
            f"The {item_word} must be fully unfolded and stretched out straight, "
            f"no folds, no creases, no rolled-up cuffs or hems, no tucked or overlapping parts, "
            f"every part spread out flat and visible. "
        )
    else:
        # 鞋/包/配饰没有「摊开」的形态，不提 unfold，避免把鞋画扁
        item_word = "item"
        margin_hint = (
            "centered with clearly visible white margins on all four sides, "
            "the item occupying at most two-thirds of the frame area, drawn at a moderate size"
        )
        unfold = ""

    prompt = (
        f"Refer to the reference garment photo. Redraw it as exactly one complete "
        f"{CAT_CN[cat]} product ({structure}), laid flat as an e-commerce product photo. "
        f"{quantity} "
        f"Show {completeness}, unobstructed. "
        f"{unfold}"
        f"The entire {item_word} must fit completely inside the frame, {margin_hint}, "
        f"nothing cropped or cut off at the edges. "
        f"Keep the exact same silhouette and cut as the reference, "
        f"keep the exact same color {int(tr)},{int(tg)},{int(tb)} (do NOT change color), "
        f"same pattern scale and density{f', {fit}' if fit else ''}. "
        f"Pure white background, top-down flat-lay view, even soft lighting, catalog style."
    )

    # 按品类选画幅：裤/裙是竖向长条，用竖幅；上衣/外套两袖展开是横向。画幅与
    # 衣物形状一致才不会被迫折叠或裁切。
    default_size = "1584x2816" if cat in ("bottom", "dress") else "2816x1584"
    body = {
        "model": _env("DOUBAO_IMAGE_MODEL") or "doubao-seedream-5-0-flash-260915",
        "prompt": prompt,
        "size": _env("DOUBAO_IMAGE_SIZE") or default_size,
        "image": _to_b64_jpeg(ref),
        "response_format": "url",
    }
    base = _env("DOUBAO_IMAGE_BASE_URL") or "https://ark.cn-beijing.volces.com/api/v3"
    req = urllib.request.Request(
        base.rstrip("/") + "/images/generations",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
        method="POST",
    )
    _trace(f"Seedream API call start model={body['model']} size={body['size']}")
    t_api = perf_counter()
    with urllib.request.urlopen(req, timeout=240) as r:
        resp = json.loads(r.read().decode())
    _trace(f"Seedream API returned in {(perf_counter() - t_api):.1f}s")
    out_url = (resp.get("data") or [{}])[0].get("url")
    if not out_url:
        return None
    t_dl = perf_counter()
    with urllib.request.urlopen(out_url, timeout=180) as r:
        out_rgb = cv2.cvtColor(cv2.imdecode(np.frombuffer(r.read(), np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
    _trace(f"Seedream image downloaded in {(perf_counter() - t_dl):.1f}s shape={out_rgb.shape}")

    corrected, out_med = _color_correct(out_rgb, np.array([tr, tg, tb]))
    try:
        return {
            "flatImage": _to_b64_jpeg(corrected),
            "flatColor": "#{:02X}{:02X}{:02X}".format(*(int(round(v)) for v in out_med)),
        }
    except Exception:
        return None
