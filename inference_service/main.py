import base64
import io
import json
import logging
import os
import traceback
from functools import lru_cache
from pathlib import Path
from time import perf_counter

# rembg → pymatting → numba JIT：numba 编译缓存用原子写入（先写临时文件再
# rename），临时文件落在模块所在目录（anaconda site-packages）。受限环境下该
# 目录不可写会让 numba 无限重试并卡死整个 new_session()。三重规避：
#   1) NUMBA_DISABLE_JIT=1 —— 直接走纯 Python 路径，不产生任何编译缓存
#      （rembg 默认 alpha_matting=False，pymatting 不参与核心抠图，无性能损失）
#   2) NUMBA_CACHE_DIR / PYTHONPYCACHEPREFIX 兜底指到可写的临时目录
_SCRATCH = os.path.join(os.path.expanduser("~"), "AppData", "Local", "Temp", "colorsense_scratch")
os.makedirs(_SCRATCH, exist_ok=True)
os.environ.setdefault("NUMBA_DISABLE_JIT", "1")
os.environ.setdefault("NUMBA_CACHE_DIR", os.path.join(_SCRATCH, "numba"))
os.environ.setdefault("PYTHONPYCACHEPREFIX", os.path.join(_SCRATCH, "pycache"))

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
import numpy as np
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from face_detector import FACE_DETECTOR_MODEL_PATH, MIN_FACE_CONFIDENCE, detect_face_and_extract_skin
from human_parser import SCHP_MODEL_PATH, parse as parse_human, query_dominant_color
from postprocess import extract_attributes, fill_holes, make_card, make_crop
from preprocess import load_backend_model, load_metadata, predict_one_crop
from season_classifier import classify_hex, classify_season

logger = logging.getLogger(__name__)
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "best_model.pth"
METADATA_PATH = MODELS_DIR / "best_model_metadata.json"


def _trace(message: str) -> None:
    print(f"[diagnose] {message}", flush=True)


class LabFeatures(BaseModel):
    L: float
    a: float
    b: float


MODEL_UNAVAILABLE_RESPONSE = {
    "success": False,
    "error": "MODEL_UNAVAILABLE",
    "code": "MODEL_UNAVAILABLE",
    "message": "模型服务暂时不可用，请稍后重试。",
}

LOW_CONFIDENCE_WARNING = "结果置信度较低，建议上传自然光下的正面清晰人像照片重新诊断。"
NO_CLEAR_FACE_MESSAGE = "未检测到清晰人脸，请在自然光下重新上传或拍摄正面人像照片。"


app = FastAPI(title="ColorSense Inference Service")

allowed_origins = ["http://localhost:3000"]
frontend_origin = os.getenv("FRONTEND_ORIGIN", "").rstrip("/")
if frontend_origin and frontend_origin not in allowed_origins:
    allowed_origins.append(frontend_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, object]:
    metadata = _read_model_metadata()
    model_state = _get_model_state()
    return {
        "status": "ok" if model_state["modelLoaded"] else "degraded",
        "modelReady": MODEL_PATH.exists() and METADATA_PATH.exists(),
        "faceDetectorReady": FACE_DETECTOR_MODEL_PATH.exists(),
        "modelLoaded": model_state["modelLoaded"],
        "modelError": model_state["modelError"],
        "modelPath": str(MODEL_PATH),
        "metadataPath": str(METADATA_PATH),
        "faceDetectorPath": str(FACE_DETECTOR_MODEL_PATH),
        "selected_experiment": metadata.get("selected_experiment"),
        "base_model": metadata.get("selected_metrics", {}).get("base_model"),
        "use_color_features": metadata.get("selected_metrics", {}).get("use_color_features"),
        "classes": metadata.get("classes"),
        "confidence_policy": metadata.get("confidence_policy"),
    }


@app.post("/diagnose-lab")
def diagnose_lab(features: LabFeatures) -> dict[str, object]:
    if not 0 <= features.L <= 100:
        raise HTTPException(status_code=400, detail="L 明度必须在 0-100 之间")

    result = classify_season(features.model_dump())

    return {
        "season": result["season"],
        "confidence": result["confidence"],
        "scores": result["scores"],
        "lab_features": features.model_dump(),
        "source": "rules",
    }


class ColorHexRequest(BaseModel):
    hex: str


@app.post("/color-to-season")
def color_to_season(request: ColorHexRequest) -> dict[str, object]:
    """衣橱模块用：把衣物主色 hex 转成季型标签（低饱和中性色归为 universal）。"""
    try:
        season, lab, chroma = classify_hex(request.hex)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result = classify_season(lab)

    return {
        "success": True,
        "season": season,
        "confidence": result["confidence"],
        "scores": result["scores"],
        "lab": lab,
        "chroma": chroma,
        "source": "rules",
    }


@app.post("/detect-face", response_model=None)
async def detect_face(image: UploadFile = File(...)) -> dict[str, object]:
    if image.content_type not in {"image/jpeg", "image/png", "image/webp", "image.heic", "image/heif"}:
        raise HTTPException(status_code=400, detail="仅支持 JPG、PNG、HEIC 或 WebP 图片")

    image_bytes = await image.read()
    if len(image_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="图片不能超过 10MB")

    try:
        result = detect_face_and_extract_skin(image_bytes)
    except Exception as exc:
        _trace(f"Face detection preview failed: {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=503, detail="人脸检测服务暂时不可用") from exc

    return {
        "success": result.get("success") is True and result.get("faceDetected") is True,
        "faceDetected": result.get("faceDetected") is True,
        "faceConfidence": result.get("face_confidence", 0),
        "boundingBox": result.get("bounding_box"),
        "error": result.get("error"),
    }


def _read_model_metadata() -> dict[str, object]:
    if not METADATA_PATH.exists():
        return {}
    try:
        return load_metadata(METADATA_PATH)
    except (OSError, json.JSONDecodeError) as exc:
        _trace(f"Model metadata read failed type={type(exc).__name__} message={exc}")
        return {}


@lru_cache(maxsize=1)
def _load_model_bundle():
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model file not found: {MODEL_PATH}")
    if not METADATA_PATH.exists():
        raise FileNotFoundError(f"Model metadata file not found: {METADATA_PATH}")
    model, ckpt, device = load_backend_model(MODEL_PATH)
    metadata = load_metadata(METADATA_PATH)
    return model, ckpt, device, metadata


def _get_model_state() -> dict[str, object]:
    try:
        model, ckpt, device, metadata = _load_model_bundle()
        return {
            "modelLoaded": model is not None,
            "modelError": None,
            "device": str(device),
            "checkpointBaseModel": ckpt.get("base_model"),
            "checkpointUseColorFeatures": ckpt.get("use_color_features"),
            "selectedExperiment": metadata.get("selected_experiment"),
        }
    except Exception as exc:
        return {
            "modelLoaded": False,
            "modelError": f"{type(exc).__name__}: {exc}",
            "device": None,
            "checkpointBaseModel": None,
            "checkpointUseColorFeatures": None,
            "selectedExperiment": None,
        }


def _low_confidence_warning(metadata: dict[str, object]) -> str:
    policy = metadata.get("confidence_policy")
    if isinstance(policy, dict) and isinstance(policy.get("message"), str):
        return policy["message"]
    return LOW_CONFIDENCE_WARNING


@app.post("/diagnose", response_model=None)
async def diagnose(image: UploadFile = File(...)) -> dict[str, object] | JSONResponse:
    request_started_at = perf_counter()
    _trace(f"Upload received filename={image.filename!r} content_type={image.content_type!r}")
    if image.content_type not in {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}:
        raise HTTPException(status_code=400, detail="仅支持 JPG、PNG、HEIC 或 WebP 图片")

    image_bytes = await image.read()
    _trace(f"Upload bytes size={len(image_bytes)}")

    if len(image_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="图片不能超过 10MB")

    try:
        original_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        original_image.load()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="图片无法读取，请上传有效图片")

    _trace(f"Pillow decoded image.size={original_image.size} image.mode={original_image.mode}")
    original_bgr = np.asarray(original_image)[:, :, ::-1].copy()
    _trace(f"Numpy image shape={original_bgr.shape} format=BGR dtype={original_bgr.dtype}")
    _trace("Entering face detection with encoded upload; detector decodes BGR and converts input to RGB for MediaPipe.")
    try:
        face_result = detect_face_and_extract_skin(image_bytes)
    except Exception as exc:
        _trace("Face detection failed: mediapipe_exception.")
        _trace(f"exception type={type(exc).__name__} exception message={exc}")
        traceback.print_exc()
        face_result = {
            "success": False,
            "face_confidence": 0.0,
            "face_rgb": None,
            "faceDetected": False,
            "usedOriginalImage": True,
        }

    face_confidence = float(face_result.get("face_confidence") or 0.0)
    face_crop = face_result.get("face_rgb")
    face_error = face_result.get("error")
    has_valid_face_crop = isinstance(face_crop, np.ndarray) and face_crop.size > 0
    has_clear_face = (
        face_result.get("success") is True
        and face_result.get("faceDetected") is True
        and face_result.get("usedOriginalImage") is False
        and face_confidence >= MIN_FACE_CONFIDENCE
        and has_valid_face_crop
    )

    if not has_clear_face:
        if face_error == "low_confidence" or (
            face_result.get("success") is True and face_confidence < MIN_FACE_CONFIDENCE
        ):
            _trace("Face confidence too low; aborting diagnosis.")
            _trace(f"face_confidence={face_confidence:.3f} minimum_required={MIN_FACE_CONFIDENCE:.2f}")
        elif face_error in {
            "multiple_faces",
            "face_too_small",
            "missing_keypoints",
            "keypoints_outside_bbox",
            "invalid_eye_spacing",
            "invalid_eye_alignment",
            "invalid_nose_alignment",
            "invalid_feature_order",
            "invalid_mouth_alignment",
            "invalid_keypoints",
        }:
            _trace("Human face validation failed; aborting diagnosis.")
            _trace(f"validation_error={face_error}")
        _trace("No clear face detected; aborting diagnosis.")
        _trace("Returning 422 NO_CLEAR_FACE.")
        return JSONResponse(
            status_code=422,
            content={
                "error": "NO_CLEAR_FACE",
                "message": NO_CLEAR_FACE_MESSAGE,
                "quality": {
                    "faceDetected": bool(face_result.get("faceDetected") is True),
                    "usedOriginalImage": bool(face_result.get("usedOriginalImage") is not False),
                    "faceConfidence": face_confidence,
                },
            },
        )

    lab_features = face_result["lab_mean"]
    model_image = Image.fromarray(face_crop)
    face_detected = True
    used_original_image = False

    try:
        model, ckpt, device, metadata = _load_model_bundle()
        _trace(
            "Model input source=face crop "
            f"size={model_image.size} faceDetected={face_detected} "
            f"usedOriginalImage={used_original_image} "
            f"selected_experiment={metadata.get('selected_experiment')}"
        )
        inference_started_at = perf_counter()
        result = predict_one_crop(model_image, model, ckpt, device=device)
        logger.info(
            "Model inference completed predicted_label=%s confidence=%.4f duration_ms=%.1f.",
            result["predicted_label"],
            result["confidence"],
            (perf_counter() - inference_started_at) * 1000,
        )
    except Exception as exc:
        _trace("Model inference failed; aborting diagnosis without rules fallback.")
        _trace(f"exception type={type(exc).__name__} exception message={exc}")
        traceback.print_exc()
        return JSONResponse(status_code=503, content=MODEL_UNAVAILABLE_RESPONSE)

    season = str(result["predicted_label"])
    confidence = float(result["confidence"])
    scores = {
        str(label): round(float(score), 6)
        for label, score in dict(result["scores"]).items()
    }
    low_confidence = bool(result.get("low_confidence"))

    response = {
        "season": season,
        "confidence": round(confidence, 6),
        "scores": scores,
        "source": "model",
        "lab_features": lab_features,
        "face_confidence": face_confidence,
        "faceDetected": face_detected,
        "usedOriginalImage": used_original_image,
        "predicted_label": season,
        "predicted_idx": int(result["predicted_idx"]),
        "top2_gap": round(float(result["top2_gap"]), 6),
        "low_confidence": low_confidence,
        "model_version": metadata.get("selected_metrics", {}).get("best_epoch"),
        "selected_experiment": metadata.get("selected_experiment"),
        "base_model": metadata.get("selected_metrics", {}).get("base_model", ckpt.get("base_model")),
        "use_color_features": metadata.get("selected_metrics", {}).get("use_color_features", ckpt.get("use_color_features")),
    }
    if low_confidence:
        response["warning"] = _low_confidence_warning(metadata)

    _trace(
        f"Diagnosis response source=model predicted_label={season} "
        f"confidence={confidence:.4f} top2_gap={float(result['top2_gap']):.4f} "
        f"low_confidence={low_confidence} faceDetected={face_detected} "
        f"usedOriginalImage={used_original_image} face_confidence={face_confidence}"
    )
    logger.info(
        "Diagnosis request completed source=%s duration_ms=%.1f.",
        "model",
        (perf_counter() - request_started_at) * 1000,
    )
    return response


# --- 衣物抠图（衣橱模块用）---

U2NET_CLOTH_MODEL = "u2net_cloth_seg"
ISNET_GENERAL_MODEL = "isnet-general-use"  # 通用显著物体模型：单件直传与生成图再抠统一用它
CLOTH_CATEGORIES = ("upper", "lower", "full", "attire")
# 衣橱上传表单的品类（仅做参数校验，不再参与抠图模型路由）
WARDROBE_CATEGORIES = ("top", "bottom", "outerwear", "shoes", "bag", "accessories")
# 衣橱品类 → u2net_cloth_seg 的 cloth_category 参数
# outerwear 用 attire（upper+lower+full 并集）：长外套既不在 upper 也不在 lower，
# full（连衣裙语义）会漏主体；实测长西服 top/bottom 双空、旧测 full 输出仅 isnet 的 1/14
# （见 docs/A01_能力盘点.md §2）
WARDROBE_CATEGORY_TO_CLOTH_CATEGORY = {"top": "upper", "bottom": "lower", "outerwear": "attire"}
SEGMENT_MAX_BYTES = 10 * 1024 * 1024
SEGMENT_MAX_SIDE = 1536  # 超长边的原图先等比缩小，控制输出 PNG 体积与耗时
SEGMENT_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


@lru_cache(maxsize=1)
def _cloth_remover():
    """惰性加载 rembg 的 u2net_cloth_seg 会话；模型缺失时抛出异常。"""
    from rembg import new_session, remove

    return new_session(model_name=U2NET_CLOTH_MODEL), remove


@lru_cache(maxsize=1)
def _general_remover():
    """惰性加载 rembg 的 isnet-general-use 会话（通用显著物体）；模型缺失时抛出异常。"""
    from rembg import new_session, remove

    return new_session(model_name=ISNET_GENERAL_MODEL), remove


@app.post("/segment", response_model=None)
def segment_image(
    image: UploadFile = File(...),
    cloth_category: str = Form("attire"),
    category: str = Form(""),
) -> Response:
    """衣橱模块用：识别并抠出衣物，返回透明背景 PNG。

    单件直传统一走 isnet-general-use（通用显著物体检测）：输入多为平铺/挂拍
    商品图，这正是显著物体检测的训练分布；u2net_cloth_seg 为真人穿着照训练，
    对平铺图常出现主体残缺。category 仅用于校验与出参，不再参与模型路由。
    """
    request_started_at = perf_counter()
    _trace(
        f"Segment upload received filename={image.filename!r} "
        f"content_type={image.content_type!r} category={category!r} cloth_category={cloth_category!r}"
    )

    if image.content_type not in SEGMENT_ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="仅支持 JPG、PNG 或 WebP 图片")
    if category:
        if category not in WARDROBE_CATEGORIES:
            raise HTTPException(
                status_code=400,
                detail=f"category 只能是 {', '.join(WARDROBE_CATEGORIES)}",
            )
    elif cloth_category not in CLOTH_CATEGORIES:
        raise HTTPException(
            status_code=400,
            detail=f"cloth_category 只能是 {', '.join(CLOTH_CATEGORIES)}",
        )

    image_bytes = image.file.read()
    _trace(f"Segment upload bytes size={len(image_bytes)}")

    if len(image_bytes) > SEGMENT_MAX_BYTES:
        raise HTTPException(status_code=400, detail="图片不能超过 10MB")

    try:
        source_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        source_image.load()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="图片无法读取，请上传有效图片")

    max_side = max(source_image.size)
    if max_side > SEGMENT_MAX_SIDE:
        scale = SEGMENT_MAX_SIDE / max_side
        target = (round(source_image.width * scale), round(source_image.height * scale))
        _trace(f"Segment downscale {source_image.size} -> {target}")
        source_image = source_image.resize(target, Image.Resampling.LANCZOS)

    try:
        # 统一用通用显著物体模型：平铺/挂拍商品图是其训练分布，输出最完整稳定
        session, remove_image = _general_remover()
        used_model = ISNET_GENERAL_MODEL
    except Exception as exc:
        _trace(f"Segmentation model unavailable: {type(exc).__name__} {exc}")
        raise HTTPException(status_code=503, detail="抠图模型不可用，请稍后重试") from exc

    try:
        # isnet 不支持（也不需要）cloth_category 参数
        cutout = remove_image(source_image, session=session)
    except Exception as exc:
        _trace(f"Segmentation failed: {type(exc).__name__} {exc}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="抠图失败，请更换图片重试") from exc

    if cutout.mode != "RGBA":
        cutout = cutout.convert("RGBA")

    # 透明通道面积占比：供下游判断抠图是否异常（几乎没抠出来 / 几乎全抠）
    alpha_ratio = float((np.asarray(cutout)[:, :, 3] >= 128).mean())

    # 统一到 800×800 透明卡片（与拆分卡片、生成图同规格），保证同品类视觉大小一致
    card_uri = _card_png_data_uri(cutout)
    if card_uri:
        png_bytes = base64.b64decode(card_uri.split(",", 1)[-1])
    else:
        output_buffer = io.BytesIO()
        cutout.save(output_buffer, format="PNG")
        png_bytes = output_buffer.getvalue()

    _trace(
        f"Segment completed size={source_image.size} out_bytes={len(png_bytes)} "
        f"model={used_model} alpha_ratio={alpha_ratio:.3f} "
        f"duration_ms={(perf_counter() - request_started_at) * 1000:.1f}"
    )

    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"X-Mask-Ratio": f"{alpha_ratio:.4f}", "X-Segment-Model": used_model},
    )


# --- 导入与服饰解析（A02）---


@app.post("/parse", response_model=None)
def parse_image(
    image: UploadFile = File(...),
    personIndex: int = Form(0),
) -> JSONResponse:
    """A02 导入与服饰解析：SCHP 人体解析 + 连通域分人 + 部位→品类拆解。

    同步接口（R1 实测 p50≈0.35s/张）。返回 persons 供多人选择、items 为选中
    人物的单品卡片（类别/bbox/主色/透明 PNG）；SCHP 整人无输出时用 isnet
    对人物区域做 L2 降级（docs/A02_导入解析_设计.md §5）。
    """
    request_started_at = perf_counter()
    _trace(f"Parse upload received filename={image.filename!r} content_type={image.content_type!r}")

    if image.content_type not in SEGMENT_ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="仅支持 JPG、PNG 或 WebP 图片")
    if personIndex < 0:
        raise HTTPException(status_code=400, detail="personIndex 不能为负数")

    image_bytes = image.file.read()
    if len(image_bytes) > SEGMENT_MAX_BYTES:
        raise HTTPException(status_code=400, detail="图片不能超过 10MB")

    try:
        source_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        source_image.load()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="图片无法读取，请上传有效图片")

    max_side = max(source_image.size)
    if max_side > SEGMENT_MAX_SIDE:
        scale = SEGMENT_MAX_SIDE / max_side
        target = (round(source_image.width * scale), round(source_image.height * scale))
        _trace(f"Parse downscale {source_image.size} -> {target}")
        source_image = source_image.resize(target, Image.Resampling.LANCZOS)

    if not SCHP_MODEL_PATH.exists():
        raise HTTPException(status_code=503, detail="解析模型不可用，请稍后重试")

    try:
        result = parse_human(source_image, personIndex if personIndex else None)
    except Exception as exc:
        _trace(f"Human parsing failed: {type(exc).__name__} {exc}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="解析失败，请更换图片重试") from exc

    fallback_used = "none"
    items = result["items"]

    # L2 降级：选中人物（或平铺全图）SCHP 一件服装都没识别出 → isnet 抠该区域前景
    if not items:
        try:
            session, remove_image = _general_remover()
            persons = result["persons"]
            if persons:
                x, y, w, h = persons[result["personSelected"] or 0]["bbox"]
                crop = source_image.crop((x, y, x + w, y + h))
            else:
                crop = source_image
            cutout = remove_image(crop, session=session)
            if cutout.mode != "RGBA":
                cutout = cutout.convert("RGBA")
            rgba = np.asarray(cutout)
            alpha = rgba[:, :, 3]
            if float((alpha >= 128).mean()) > 0.005:
                # A04：降级产物同样走卡片标准化 + 原图裁剪（rgb 需为不透明底）
                fallback_item: dict[str, object] = {
                    "category": None,  # isnet 不分类，前端让用户选
                    "rawLabels": ["isnet-foreground"],
                    "maskRatio": round(float((alpha >= 128).mean()), 4),
                }
                crop_arr = np.asarray(crop.convert("RGB"))
                # A03：降级产物同样先做空洞补全（isnet 抠图常留袖下/边缘破洞）
                filled = fill_holes(crop_arr, alpha)
                if filled is not None:
                    crop_arr, alpha = filled
                card = make_card(crop_arr, alpha)
                if card:
                    fallback_item["cardPng"], fallback_item["bbox"] = card
                crop_jpg = make_crop(crop_arr, alpha)
                if crop_jpg:
                    fallback_item["cropJpg"] = crop_jpg
                if "cardPng" in fallback_item:
                    fallback_item.update(extract_attributes(crop_arr, alpha, None))
                    color = query_dominant_color(crop_arr, alpha >= 128)
                    if color:
                        fallback_item["dominantColor"] = color
                    items.append(fallback_item)
                    fallback_used = "isnet"
        except Exception as exc:
            _trace(f"isnet fallback failed: {type(exc).__name__} {exc}")

    response = {
        "success": True,
        "persons": [
            {k: v for k, v in p.items() if k != "componentId"} for p in result["persons"]
        ],
        "items": items,
        "fallbackUsed": fallback_used,
        "personSelected": result["personSelected"],
        "imageSize": result.get("imageSize"),  # 解析所用尺寸（已封顶），前端按此缩放 bbox 叠加
        "durationMs": round((perf_counter() - request_started_at) * 1000, 1),
    }
    _trace(
        f"Parse completed size={source_image.size} persons={len(response['persons'])} "
        f"items={len(items)} fallback={fallback_used} "
        f"duration_ms={(perf_counter() - request_started_at) * 1000:.1f}"
    )
    return JSONResponse(content=response)


@app.post("/flat")
def flat_image(payload: dict) -> JSONResponse:
    """A03/A07：把已确认导入的单件卡片 → 完整平铺商品图（按需才调 API 省额度）。

    拆分阶段只出真实像素 cardPng；用户在导入页确认要入库的单件，前端回传
    cardPng + category，此处从 alpha 恢复 mask 后调 Seedream。失败返回降级
    标记，前端继续用 cardPng 入库（V-A07「不强制生成」）。
    """
    card_png = (payload or {}).get("cardPng") or ""
    category = (payload or {}).get("category")
    if not isinstance(card_png, str) or not card_png.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="cardPng 必须是 PNG data URI")
    if category is not None and not isinstance(category, str):
        raise HTTPException(status_code=400, detail="category 必须是字符串或 null")

    started = perf_counter()
    _trace(f"Flat start category={category}")
    try:
        from doubao_flat import gen_flat_from_card

        result = gen_flat_from_card(card_png, category)
    except Exception as exc:
        _trace(f"flat failed: {type(exc).__name__} {exc}")
        result = None

    if not result:
        return JSONResponse(content={"success": False, "fallback": "cardPng", "reason": "生成未返回结果"})

    # 生成图是白底 JPEG；用 u2net_cloth_seg 再抠一次 → 透明底卡片，格式与直传单品统一
    # 后台异步 + 60s 硬超时：recut 首次要加载 isnet 模型（~15s），慢但不应阻塞
    # 主链路。超时/失败按 V-A07 降级：仅返回 flatImage（白底图），cardPng 保持
    # Seedream 前的真实像素卡片。
    flat_img = result.get("flatImage")
    if isinstance(flat_img, str) and flat_img.startswith("data:image/"):
        import threading
        recut_box: dict[str, str | None] = {"value": None}
        recut_error: dict[str, str] = {}

        def _recut_worker() -> None:
            try:
                recut_box["value"] = _recut_flat(flat_img, category)
            except Exception as exc:
                recut_error["err"] = f"{type(exc).__name__}: {exc}"

        t_recut = perf_counter()
        # daemon=True：卡死也不阻塞主进程退出
        worker = threading.Thread(target=_recut_worker, daemon=True)
        worker.start()
        worker.join(timeout=60)
        if worker.is_alive():
            _trace("Flat recut timed out (>60s), abandoning thread (daemon)")
        elif recut_error:
            _trace(f"Flat recut exception: {recut_error['err']}")
        else:
            recut = recut_box["value"]
            _trace(f"Flat recut took {(perf_counter() - t_recut):.1f}s")
            if recut:
                result["cardPng"] = recut

    _trace(f"Flat done category={category} duration_ms={(perf_counter() - started) * 1000:.0f}")
    return JSONResponse(content={"success": True, **result})


def _card_png_data_uri(cutout: Image.Image) -> str | None:
    """RGBA 抠图 → 800×800 透明卡片 data URI（与拆分卡片 make_card 完全同规格）。

    统一画布是「同一品类大小一致」的前提：无论直传原图多大、生成图多宽，都按
    alpha bbox 长边等比缩至 CARD_SIZE 居中，前端按同尺寸展示即自然对齐。
    """
    if cutout.mode != "RGBA":
        cutout = cutout.convert("RGBA")
    arr = np.asarray(cutout)
    card = make_card(
        np.ascontiguousarray(arr[:, :, :3]),
        np.ascontiguousarray(arr[:, :, 3]),
    )
    return card[0] if card else None


def _recut_alpha_ok(cutout: Image.Image, used_model: str) -> str | None:
    """抠图结果校验 + 标准化卡片；alpha 占比异常（<2% 没抠出来 / >98% 整张当前景）返回 None。"""
    if cutout.mode != "RGBA":
        cutout = cutout.convert("RGBA")
    ratio = float((np.asarray(cutout)[:, :, 3] >= 128).mean())
    _trace(f"Flat recut {used_model} alpha_ratio={ratio:.3f}")
    if ratio < 0.02 or ratio > 0.98:
        return None
    # 生成图也走 make_card，与拆分卡片、直传单品保持同一 800×800 规格
    return _card_png_data_uri(cutout)


def _recut_flat(flat_data_uri: str, category: str | None) -> str | None:
    """白底生成图 → 透明底 PNG data URI（入库主图统一格式）。

    主抠 u2net_cloth_seg：与单品直传同模型，保证衣橱里生成图与直传图格式统一；
    生成图本就是白底平铺服装，正是它的训练分布。u2net 输出 alpha 占比异常或
    不可用时自动换 isnet-general-use 兜底（同为本地模型，不费 token）。
    """
    try:
        raw = base64.b64decode(flat_data_uri.split(",", 1)[-1])
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        img.load()
        if max(img.size) > SEGMENT_MAX_SIDE:
            scale = SEGMENT_MAX_SIDE / max(img.size)
            img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.LANCZOS)

        # 生成图是白底平铺商品图 → isnet-general-use 主抠（通用显著物体，白底
        # 商品正是它的训练分布）；u2net_cloth_seg 是给真人穿着照训练的，对白底
        # 平铺图实测 alpha 占比 0（抠不出来），仅作兜底。
        try:
            session, remove_image = _general_remover()
            cutout = remove_image(img, session=session)
            recut = _recut_alpha_ok(cutout, ISNET_GENERAL_MODEL)
            if recut:
                return recut
        except Exception as exc:
            _trace(f"Flat recut isnet failed: {type(exc).__name__} {exc}")

        # 兜底：u2net_cloth_seg（仅服装类；鞋/包/配饰它没有对应语义，回退无意义）
        if category not in WARDROBE_CATEGORY_TO_CLOTH_CATEGORY:
            return None
        cloth_category = WARDROBE_CATEGORY_TO_CLOTH_CATEGORY[category]
        session, remove_image = _cloth_remover()
        cutout = remove_image(img, session=session, cloth_category=cloth_category)
        return _recut_alpha_ok(cutout, U2NET_CLOTH_MODEL)
    except Exception as exc:
        _trace(f"Flat recut failed: {type(exc).__name__} {exc}")
        return None
