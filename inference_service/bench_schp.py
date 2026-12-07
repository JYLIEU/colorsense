# R1 实测：SCHP (LIP 20类) ONNX CPU 耗时基准
# 模型：pirocheto/schp-lip-20 INT8 static（MIT，ResNet-101 + SCHP，473x473 输入）
# 用途：为 A02 /parse 接口选定同步/异步形态提供真实耗时依据
#
# 输出：每张图的预处理 / 推理 / argmax 耗时，分位数统计，及逐类像素占比（质量校验）

import os
import sys
import time
import glob

import numpy as np
import onnxruntime as ort
from PIL import Image

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
IMAGE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_images", "a01")
MODEL_PATH = os.path.join(MODELS_DIR, "schp_lip20_int8.onnx")

# LIP 20 类
LIP_LABELS = [
    "Background", "Hat", "Hair", "Glove", "Sunglasses",
    "Upper-clothes", "Dress", "Coat", "Socks", "Pants",
    "Jumpsuits", "Scarf", "Skirt", "Face", "Left-arm",
    "Right-arm", "Left-leg", "Right-leg", "Left-shoe", "Right-shoe",
]

MEAN = np.array([0.406, 0.456, 0.485], dtype=np.float32)  # RGB 序，BGR 索引常量
STD = np.array([0.225, 0.224, 0.229], dtype=np.float32)


def preprocess(path):
    img = Image.open(path).convert("RGB")
    img = img.resize((473, 473), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float32) / 255.0  # HWC [0,1]
    arr = (arr - MEAN) / STD
    return arr.transpose(2, 0, 1)[None, :, :, :].copy()  # 1,3,473,473


def main():
    threads = int(sys.argv[1]) if len(sys.argv) > 1 else 8
    repeat = int(sys.argv[2]) if len(sys.argv) > 2 else 3

    images = sorted(glob.glob(os.path.join(IMAGE_DIR, "*.jpg")))
    if not images:
        print(f"[ERR] no images under {IMAGE_DIR}")
        sys.exit(1)

    so = ort.SessionOptions()
    so.intra_op_num_threads = threads
    so.inter_op_num_threads = 1
    sess = ort.InferenceSession(MODEL_PATH, so, providers=["CPUExecutionProvider"])

    # 预处理全部图（计时）
    t0 = time.perf_counter()
    batch = [(os.path.basename(p), preprocess(p)) for p in images]
    pre_total = time.perf_counter() - t0
    print(f"[info] images={len(batch)} threads={threads} repeat={repeat} pre_all={pre_total:.2f}s "
          f"({pre_total / len(batch) * 1000:.0f}ms/张)")

    # 热身（首张跑 2 次，触发线程池/算子初始化）
    sess.run(["logits"], {"pixel_values": batch[0][1]})
    sess.run(["logits"], {"pixel_values": batch[0][1]})

    rows = []
    stats = {k: [] for k in ("model_ms", "argmax_ms", "total_ms")}
    for name, x in batch:
        for r in range(repeat):
            t0 = time.perf_counter()
            logits = sess.run(["logits"], {"pixel_values": x})[0]
            t1 = time.perf_counter()
            seg = logits.argmax(axis=1).squeeze()  # 473,473
            t2 = time.perf_counter()
            if r == 0:
                rows.append((name, (t1 - t0) * 1000, (t2 - t1) * 1000, seg))
            stats["model_ms"].append((t1 - t0) * 1000)
            stats["argmax_ms"].append((t2 - t1) * 1000)
            stats["total_ms"].append((t2 - t0) * 1000)

    print("\n== 单张耗时（首次记录值）==")
    for name, m, a, _ in rows:
        print(f"  {name:14s} model={m:7.1f}ms argmax={a:6.1f}ms total={m + a:7.1f}ms")

    print("\n== 聚合统计（全部 repeat 次，毫秒）==")
    for k in ("model_ms", "argmax_ms", "total_ms"):
        v = np.array(stats[k])
        print(f"  {k:10s} min={v.min():7.1f} p50={np.percentile(v, 50):7.1f} "
              f"mean={v.mean():7.1f} p95={np.percentile(v, 95):7.1f} max={v.max():7.1f}")

    print("\n== 逐类像素占比（%，473x473 全图，首次结果）==")
    header = "  " + " ".join(f"{n[:6]:>7s}" for n in LIP_LABELS)
    print(header)
    for name, _, _, seg in rows:
        counts = np.bincount(seg.flatten(), minlength=20)
        total = counts.sum()
        print(f"  {name[:14]:14s} " + " ".join(f"{100 * c / total:7.2f}" for c in counts))

    # 端到端口径：预处理+推理+argmax 单张
    v = np.array(stats["total_ms"])
    print(f"\n== 结论口径（threads={threads}）==")
    print(f"  单张端到端（不含预处理）：p50={np.percentile(v, 50):.0f}ms mean={v.mean():.0f}ms")
    print(f"  单张端到端（含预处理~{pre_total / len(batch) * 1000:.0f}ms）："
          f"p50={np.percentile(v, 50) + pre_total / len(batch) * 1000:.0f}ms")


if __name__ == "__main__":
    main()
