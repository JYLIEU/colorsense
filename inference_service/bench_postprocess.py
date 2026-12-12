"""A04 后处理分步计时：定位 refine/card/crop/attributes 的单件开销。"""

import io
import sys
import time

import numpy as np
from PIL import Image

from human_parser import CATEGORY_LABELS, run_schp
from postprocess import extract_attributes, make_card, make_crop, refine_mask

name = sys.argv[1] if len(sys.argv) > 1 else "worn11.jpg"
path = f"inference_service/test_images/a01/{name}"
image = Image.open(path).convert("RGB")
t0 = time.perf_counter()
seg = run_schp(image)
t_parse = time.perf_counter() - t0
print(f"schp: {t_parse*1000:.0f}ms")

rgb = np.asarray(image, dtype=np.uint8)

for cat, ids in CATEGORY_LABELS.items():
    m = np.isin(seg, ids)
    if m.sum() < 5000:
        continue
    t = time.perf_counter(); refine_mask(m); t1 = time.perf_counter() - t
    t = time.perf_counter(); make_card(rgb, m); t2 = time.perf_counter() - t
    t = time.perf_counter(); make_crop(rgb, m); t3 = time.perf_counter() - t
    t = time.perf_counter(); extract_attributes(rgb, m, cat); t4 = time.perf_counter() - t
    print(f"  {cat:12s} px={m.sum():8d} refine={t1*1000:5.0f} card={t2*1000:5.0f} crop={t3*1000:5.0f} attrs={t4*1000:5.0f} ms")
