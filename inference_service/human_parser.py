"""SCHP (LIP 20 类) 人体解析 —— A02 导入与服饰解析。

模型：pirocheto/schp-lip-20 INT8 static（ResNet-101 + SCHP，MIT 许可）
输入：473x473 RGB，归一化 mean=[0.406,0.456,0.485] / std=[0.225,0.224,0.229]（RGB 序、BGR 索引常量）
输出：(1, 20, 473, 473) logits → argmax 得 20 类部位图

R1 实测（18 核 CPU，intra_op_num_threads=8）：推理 p50 282ms，冷启动 244ms。
逐类像素占比见 docs/A02_导入解析_设计.md §10。
"""

from functools import lru_cache
from pathlib import Path
import base64
import io

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent
SCHP_MODEL_PATH = BASE_DIR / "models" / "schp_lip20_int8.onnx"
SCHP_INPUT_SIZE = 473
SCHP_THREADS = 8  # 实测最优：4 线程 951ms / 8 线程 282ms / 16 线程 789ms

# LIP 20 类标签（索引即 logits 通道）
LIP_LABELS = [
    "background", "hat", "hair", "glove", "sunglasses",
    "upper-clothes", "dress", "coat", "socks", "pants",
    "jumpsuits", "scarf", "skirt", "face", "left-arm",
    "right-arm", "left-leg", "right-leg", "left-shoe", "right-shoe",
]

# 部体部位标签（用于人物检测：平铺图没有这些）
BODY_LABELS = frozenset({2, 13, 14, 15, 16, 17})  # hair / face / arms / legs

# LIP 部位 → A 衣橱品类的映射（A02 设计 §3）
# 服装类：5→top, 9+12→bottom, 6→dress, 7→outerwear, 18+19→shoes, 1+3+4+11→accessories
CATEGORY_LABELS: dict[str, list[int]] = {
    "top": [5],
    "bottom": [9, 12],        # pants + skirt
    "dress": [6, 10],         # dress + jumpsuits（背带裤实测落在 5+9，10 兜底）
    "outerwear": [7],
    "shoes": [18, 19],        # 左右鞋合并为一件
    "accessories": [1, 3, 4, 11],  # 帽/手套/太阳镜/围巾合并为一件
}

ITEM_MIN_RATIO = 0.005  # 单品 mask 占全图 ≥0.5% 才算有效（设计 §5 L1）
PERSON_MIN_RATIO = 0.01  # 人物连通域占全图 ≥1% 才算候选
MERGE_KERNEL_RATIO = 0.02  # 连通域合并膨胀半径 = 2% 短边（吸收同一人的碎块）


@lru_cache(maxsize=1)
def schp_session() -> ort.InferenceSession:
    """惰性加载 SCHP ONNX 会话；模型缺失时抛 FileNotFoundError。"""
    if not SCHP_MODEL_PATH.exists():
        raise FileNotFoundError(f"SCHP 模型缺失：{SCHP_MODEL_PATH}")
    so = ort.SessionOptions()
    so.intra_op_num_threads = SCHP_THREADS
    so.inter_op_num_threads = 1
    return ort.InferenceSession(str(SCHP_MODEL_PATH), so, providers=["CPUExecutionProvider"])


def _preprocess(image: Image.Image) -> np.ndarray:
    img = image.convert("RGB").resize((SCHP_INPUT_SIZE, SCHP_INPUT_SIZE), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    mean = np.array([0.406, 0.456, 0.485], dtype=np.float32)
    std = np.array([0.225, 0.224, 0.229], dtype=np.float32)
    arr = (arr - mean) / std
    return arr.transpose(2, 0, 1)[None, :, :, :].copy()


def run_schp(image: Image.Image) -> np.ndarray:
    """对 PIL 图跑 SCHP，返回原始尺寸的部位图（int32，值 0-19）。

    内部先缩到 473x473 推理，再把 argmax 结果最近邻放回原尺寸——mask 边缘略
    有锯齿但 dominantColor 采样和 maskPng 都在原分辨率进行。
    """
    target_size = image.size  # (w, h)
    x = _preprocess(image)
    logits = schp_session().run(["logits"], {"pixel_values": x})[0]
    seg473 = logits.argmax(axis=1).squeeze().astype(np.uint8)  # 473,473
    if target_size == (SCHP_INPUT_SIZE, SCHP_INPUT_SIZE):
        return seg473.astype(np.int32)
    seg = cv2.resize(seg473, target_size, interpolation=cv2.INTER_NEAREST)
    return seg.astype(np.int32)


def detect_persons(seg: np.ndarray) -> tuple[list[dict[str, object]], np.ndarray | None]:
    """全前景（任意非 0 标签）连通域分人；按面积降序返回。

    先按短边 2% 膨胀再连通域，把同一人的碎块（袖子/裤腿/包等断开区域）吸
    收回同一人；再要求连通域含身体部位标签（hair/face/四肢）才算"人"——平
    铺图无身体部位，返回空走全图提取。返回连通域标签图供精确重建人物 mask。
    """
    h, w = seg.shape
    foreground = (seg > 0).astype(np.uint8)
    if not foreground.any():
        return [], None

    k = max(3, int(round(MERGE_KERNEL_RATIO * min(h, w))))
    kernel = np.ones((k, k), np.uint8)
    merged_fg = cv2.dilate(foreground, kernel, iterations=1)
    num, labels, stats, _ = cv2.connectedComponentsWithStats(merged_fg, connectivity=8)
    if num <= 1:
        return [], None

    # 膨胀只用于粘连归属；统计与 mask 都用原前景像素
    labels = labels.copy()
    labels[foreground == 0] = 0

    candidates: list[dict[str, object]] = []
    for idx in range(1, num):
        region = labels == idx
        area = int(region.sum())
        if area < PERSON_MIN_RATIO * h * w:
            continue
        ys, xs = np.where(region)
        candidates.append(
            {
                "componentId": int(idx),
                "bbox": [int(xs.min()), int(ys.min()),
                         int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)],
                "maskRatio": round(float(area / (h * w)), 4),
                "hasBody": bool(BODY_LABELS & set(np.unique(seg[region]).tolist())),
            }
        )
    # 只保留含身体部位的连通域为"人"（平铺/纯物体图过滤掉）
    candidates = [c for c in candidates if c["hasBody"]]
    candidates.sort(key=lambda p: -(p["maskRatio"] or 0))
    for i, p in enumerate(candidates):
        p["id"] = i
    return candidates, labels


def _query_dominant_color(rgb: np.ndarray, mask: np.ndarray) -> str | None:
    """mask 内像素取中位数颜色 → hex；像素不足返回 None。"""
    pixels = rgb[mask]
    if len(pixels) < 32:
        return None
    median = np.median(pixels, axis=0)
    return "#{:02X}{:02X}{:02X}".format(*(int(round(v)) for v in median))


def _crop_mask_png(rgb: np.ndarray, mask: np.ndarray) -> tuple[str, list[int]] | None:
    """mask 的 bbox 区域裁剪成透明背景 PNG（base64 data URI）；mask 太小返回 None。"""
    ys, xs = np.where(mask)
    if len(ys) < 32:
        return None
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    crop_rgb = rgb[y0:y1 + 1, x0:x1 + 1]
    crop_mask = mask[y0:y1 + 1, x0:x1 + 1]

    # 轻微腐蚀（3x3，1 次）去锯齿边缘再采样，空了就退回原 mask
    eroded = cv2.erode(crop_mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1) > 0
    sample_mask = eroded if eroded.sum() >= 32 else crop_mask

    rgba = np.dstack([crop_rgb, (crop_mask * 255).astype(np.uint8)])
    pil = Image.fromarray(rgba, mode="RGBA")
    buf = io.BytesIO()
    pil.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}", [x0, y0, x1 - x0 + 1, y1 - y0 + 1]


def extract_items(seg: np.ndarray, rgb: np.ndarray, person_mask: np.ndarray | None) -> list[dict[str, object]]:
    """从部位图按品类聚合出单品列表。

    person_mask 非 None 时（穿着照），只取该人物连通域内的标签；为 None 时
    （平铺图）取全图。每类出一件（左右鞋/配饰各合并）。
    """
    h, w = seg.shape
    total = float(h * w)
    region = seg if person_mask is None else np.where(person_mask, seg, 0)

    items: list[dict[str, object]] = []
    for category, label_ids in CATEGORY_LABELS.items():
        cat_mask = np.isin(region, label_ids)
        if person_mask is not None:
            cat_mask &= person_mask
        ratio = float(cat_mask.sum() / total)
        if ratio < ITEM_MIN_RATIO:
            continue
        png = _crop_mask_png(rgb, cat_mask)
        if png is None:
            continue
        mask_png, bbox = png
        raw = [LIP_LABELS[i] for i in label_ids if (region == i).any()]
        item: dict[str, object] = {
            "category": category,
            "rawLabels": raw,
            "bbox": bbox,
            "maskRatio": round(ratio, 4),
            "maskPng": mask_png,
        }
        color = _query_dominant_color(rgb, cat_mask)
        if color:
            item["dominantColor"] = color
        items.append(item)
    return items


def parse(image: Image.Image, person_index: int | None = None) -> dict[str, object]:
    """端到端解析：SCHP → 分人 → 单品拆解。供 main.py /parse 调用。"""
    seg = run_schp(image)
    rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
    persons, comp_labels = detect_persons(seg)

    if not persons:
        # 平铺图（无身体部位）或 SCHP 整图无输出：全图取服装单品
        items = extract_items(seg, rgb, None)
        return {"persons": [], "items": items, "personSelected": None}

    selected = persons[min(person_index or 0, len(persons) - 1)]
    person_mask = comp_labels == selected["componentId"]
    items = extract_items(seg, rgb, person_mask)
    return {"persons": persons, "items": items, "personSelected": selected["id"]}
