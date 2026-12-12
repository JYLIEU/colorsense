"""A04 后处理：mask 修边、卡片标准化、原图裁剪与属性候选提取。

全部为像素保真操作（无生成式模型，规避 A03 的许可风险）：
- refine_mask：闭运算填小孔 + 开运算去毛刺 + alpha 边缘羽化
- make_card：修边后 bbox 裁剪 → 长边等比缩至 CARD_SIZE → 透明 pad 居中正方形
- make_crop：mask bbox 外扩后的原图 RGB 裁剪（保留原背景，与卡片图分开保存）
- extract_attributes：主色沿用中位数（不变），新增辅色 / 版型 / 图案候选（可用户修正）
"""

import base64

import cv2
import numpy as np
from scipy.ndimage import binary_fill_holes

CARD_SIZE = 800  # 标准化卡片边长（正方形，透明底）
CARD_MARGIN_RATIO = 0.04  # 卡片四周统一留白：主体长边缩至画布 92%，四边各留 4%
CROP_PAD_RATIO = 0.08  # 原图裁剪相对 mask bbox 短边的外扩比例
COLOR_BINS = 4  # 每通道量化桶数（4^3=64 桶）
SOLID_TOP1_RATIO = 0.85  # 主色桶占比 ≥85% 判纯色
SOLID_TOP2_RATIO = 0.92  # top1+top2 合计占比阈值（两峰相近色合并后仍算纯色）
CLOSE_COLOR_DIST = 48.0  # 桶中心 RGB 距离小于此值视为相近色
SECONDARY_MIN_RATIO = 0.08  # 候选辅色桶占比下限
SAMPLE_MIN_PIXELS = 64  # 属性采样的最小像素数

# 版型（fit_type）阈值：类别 → (短款上限, 长款下限)，基于 mask bbox 高/宽比
FIT_BY_CATEGORY: dict[str, tuple[float, float]] = {
    "top": (0.90, 1.25),
    "outerwear": (0.95, 1.30),
    "dress": (1.10, 1.60),
    "bottom": (1.30, 1.80),
}


def _png_data_uri(rgba: np.ndarray) -> str:
    # cv2.imencode + zlib 6 级：比 PIL optimize 快 5 倍，体积相当
    # cv2 按 BGRA 解释通道，输入是 RGBA 时必须先翻转 R/B，否则红蓝反色
    ok, buf = cv2.imencode(".png", cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA),
                           [cv2.IMWRITE_PNG_COMPRESSION, 6])
    if not ok:
        raise RuntimeError("png encode failed")
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _jpg_data_uri(rgb: np.ndarray, quality: int = 92) -> str:
    ok, buf = cv2.imencode(".jpg", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR),
                           [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise RuntimeError("jpeg encode failed")
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _to_alpha(mask: np.ndarray) -> np.ndarray:
    """mask 归一化为 uint8 0-255 alpha（兼容 bool / 0-1 / 0-255 输入）。"""
    m = np.asarray(mask)
    if m.dtype == bool:
        return m.astype(np.uint8) * 255
    return m.astype(np.uint8)


def refine_mask(mask: np.ndarray) -> np.ndarray:
    """二值 mask 修边，返回 uint8 0-255 的 alpha。

    闭运算填内部小孔（袖下/领口空隙），开运算去边缘毛刺，最后 1.5px 高斯
    羽化让卡片边缘不锯齿。输入可以是任意 0-255 alpha（isnet 原生羽化亦可）。
    """
    if mask is None or mask.size == 0:
        return np.zeros((0, 0), dtype=np.uint8)
    binary = (_to_alpha(mask) >= 128).astype(np.uint8) * 255
    if not binary.any():
        return np.zeros_like(binary)
    h, w = binary.shape
    k = max(3, int(round(0.01 * min(h, w))) | 1)  # 短边 1%，取奇数核
    kernel = np.ones((k, k), np.uint8)
    closed = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel)
    opened = cv2.morphologyEx(closed, cv2.MORPH_OPEN, kernel)
    if not opened.any():
        opened = closed  # 开运算全灭（极细条状物）时退回闭运算结果
    return cv2.GaussianBlur(opened, (3, 3), 1.2)


def fill_holes(
    rgb: np.ndarray,
    mask: np.ndarray,
    fill_max_frac: float = 0.01,
) -> tuple[np.ndarray, np.ndarray] | None:
    """补全前景内部的小空洞（袖下/腋下/被压住的衣角）。

    面积超过 fill_max_frac·(H·W) 的大开口（大领口、敞开的下摆）视为衣物固有
    结构，不补。RGB 用 cv2.inpaint 的 Navier-Stokes 算法从空洞边缘的真实像素
    插值——相比 Telea，NS 对大面积空洞的涂抹感更轻、过渡更平滑。

    返回 (rgb 修补后, alpha 合并空洞后，uint8 0-255)；无可补空洞返回 None。
    """
    if rgb is None or mask is None or rgb.size == 0 or mask.size == 0:
        return None
    binary = (_to_alpha(mask) >= 128)
    if not binary.any():
        return None
    h, w = binary.shape
    if rgb.shape[:2] != (h, w):
        return None
    filled = binary_fill_holes(binary)
    holes = filled & ~binary  # 空洞 = 补全后多出来的区域
    if not holes.any():
        return None
    # 按连通区域过滤：只补小空洞，保留大开口
    n, lab = cv2.connectedComponents(holes.astype(np.uint8), connectivity=8)
    max_area = fill_max_frac * h * w
    small = np.zeros_like(holes)
    for i in range(1, n):
        comp = lab == i
        if comp.sum() <= max_area:
            small |= comp
    if not small.any():
        return None
    # inpaint 需要单通道 8bit 掩码；在 RGB 上修补空洞，再合并 alpha
    small_u8 = small.astype(np.uint8) * 255
    inpainted = cv2.inpaint(
        cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR) if rgb.shape[2] == 3 else rgb,
        small_u8,
        3,
        cv2.INPAINT_NS,
    )
    if rgb.shape[2] == 3:
        inpainted = cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB)
    new_alpha = (binary | small).astype(np.uint8) * 255
    return inpainted, new_alpha


def make_card(
    rgb: np.ndarray,
    mask: np.ndarray,
    size: int = CARD_SIZE,
) -> tuple[str, list[int]] | None:
    """修边 + bbox 裁剪 + 长边等比缩 + 透明 pad 居中 → RGBA PNG data URI。

    长边缩至画布的 (1 - 2·CARD_MARGIN_RATIO)（四边各留 4% 白边），而不是贴满
    画布边缘——所有入库路径（拆分卡片/单件直传/AI 生成再抠）都走这里，统一
    留白后鞋与衣服在衣橱里的视觉占比协调，不会出现某一类顶到卡片边缘。
    返回 (data_uri, bbox)。像素不足（<32）返回 None。
    """
    alpha = refine_mask(mask)
    ys, xs = np.where(alpha > 0)
    if len(ys) < 32:
        return None
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    crop_rgb = rgb[y0:y1 + 1, x0:x1 + 1]
    crop_alpha = alpha[y0:y1 + 1, x0:x1 + 1]

    h, w = crop_alpha.shape
    target = size * (1 - 2 * CARD_MARGIN_RATIO)  # 主体长边目标：留白后居中
    scale = target / max(h, w)
    interp = cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    resized_rgb = cv2.resize(crop_rgb, (nw, nh), interpolation=interp)
    resized_alpha = cv2.resize(crop_alpha, (nw, nh), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)

    canvas = np.zeros((size, size, 4), dtype=np.uint8)
    ox, oy = (size - nw) // 2, (size - nh) // 2
    canvas[oy:oy + nh, ox:ox + nw, 0:3] = resized_rgb
    canvas[oy:oy + nh, ox:ox + nw, 3] = resized_alpha

    return _png_data_uri(canvas), [x0, y0, x1 - x0 + 1, y1 - y0 + 1]


def make_crop(rgb: np.ndarray, mask: np.ndarray) -> str | None:
    """mask bbox 外扩 CROP_PAD_RATIO 的原图 RGB 裁剪 → JPEG data URI。

    保留原拍摄背景与纹理细节，作为「原图裁剪」与标准化卡片分开保存。
    """
    alpha = _to_alpha(mask)
    ys, xs = np.where(alpha >= 128)
    if len(ys) < 32:
        return None
    h, w = alpha.shape
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    pad = int(round(CROP_PAD_RATIO * max(x1 - x0 + 1, y1 - y0 + 1)))
    x0, x1 = max(0, x0 - pad), min(w - 1, x1 + pad)
    y0, y1 = max(0, y0 - pad), min(h - 1, y1 + pad)
    return _jpg_data_uri(rgb[y0:y1 + 1, x0:x1 + 1])


def _bucket_center(idx: int) -> np.ndarray:
    """64 桶量化空间中某桶的 RGB 中心色。"""
    step = 256 // COLOR_BINS
    r = (idx >> 4) & (COLOR_BINS - 1)
    g = (idx >> 2) & (COLOR_BINS - 1)
    b = idx & (COLOR_BINS - 1)
    return np.array([r, g, b], dtype=np.float32) * step + step / 2


def _bucket_dist(a: int, b: int) -> float:
    return float(np.linalg.norm(_bucket_center(a) - _bucket_center(b)))


def _inner_mask(mask: np.ndarray) -> np.ndarray:
    """腐蚀采样区：短边 2%，避免边缘像素混入背景色。"""
    m = (_to_alpha(mask) >= 128).astype(np.uint8)
    k = max(3, int(round(0.02 * min(m.shape))) | 1)
    eroded = cv2.erode(m, np.ones((k, k), np.uint8), iterations=1)
    return eroded.astype(bool) if eroded.sum() >= SAMPLE_MIN_PIXELS else m.astype(bool)


def extract_attributes(
    rgb: np.ndarray,
    mask: np.ndarray,
    category: str | None,
) -> dict[str, object]:
    """从原图像素给属性候选：secondaryColor / fitType / patternType。

    全部为低置信候选（前端展示为可点选 chip，用户可修正），材质/品牌不在
    此处推算（ uncertain → 前端标未知）。
    """
    out: dict[str, object] = {}
    binary = _to_alpha(mask) >= 128
    if binary.sum() < SAMPLE_MIN_PIXELS:
        return out

    # --- 辅色 + 图案：64 桶量化直方图 ---
    inner = _inner_mask(mask)
    pixels = rgb[inner]
    if len(pixels) >= SAMPLE_MIN_PIXELS:
        step = 256 // COLOR_BINS
        q = np.clip(pixels // step, 0, COLOR_BINS - 1)
        flat = (q[:, 0] << 4) | (q[:, 1] << 2) | q[:, 2]
        counts = np.bincount(flat, minlength=COLOR_BINS**3)
        order = counts.argsort()[::-1]
        total = len(pixels)

        # 辅色：除主峰外占比 ≥8% 且与主峰颜色距离足够大的最大桶
        top1 = int(order[0])
        secondary = None
        for cand in order[1:]:
            cand = int(cand)
            if counts[cand] / total < SECONDARY_MIN_RATIO:
                break
            if _bucket_dist(top1, cand) >= CLOSE_COLOR_DIST:
                sel = pixels[flat == cand]
                if len(sel) >= 8:
                    med = np.median(sel, axis=0)
                    secondary = "#{:02X}{:02X}{:02X}".format(*(int(round(v)) for v in med))
                    break
        if secondary:
            out["secondaryColor"] = secondary

        # 图案：主峰独占或「双相近峰合并」后仍 ≥92% → 纯色，否则印花/图案
        ratio1 = counts[top1] / total
        top2 = int(order[1]) if len(order) > 1 else top1
        ratio2 = counts[top2] / total
        if ratio1 >= SOLID_TOP1_RATIO:
            out["patternType"] = "solid"
        elif ratio1 + ratio2 >= SOLID_TOP2_RATIO and _bucket_dist(top1, top2) < CLOSE_COLOR_DIST:
            out["patternType"] = "solid"
        else:
            out["patternType"] = "patterned"

    # --- 版型：类别 + mask bbox 高/宽比 ---
    thr = FIT_BY_CATEGORY.get(category or "")
    if thr:
        ys, xs = np.where(binary)
        bbox_h = int(ys.max() - ys.min() + 1)
        bbox_w = int(xs.max() - xs.min() + 1)
        if bbox_w > 0 and bbox_h * bbox_w >= 64:
            whr = bbox_h / bbox_w
            lo, hi = thr
            out["fitType"] = "short" if whr <= lo else ("long" if whr >= hi else "regular")
    return out
