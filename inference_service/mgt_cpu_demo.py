"""A03 MGT 本地实测（CPU）：tryoffdiffv2_multi 单张穿着照 → 平铺商品图。

目的：亲眼看 MGT 生成的平铺图与真实衣物的差异（A03「MGT 三类实测、原图对照」）。
CPU 环境绕过官方脚本的 device_map="cuda"，用同一张穿着照跑 0/1/2 三个类别标签，
并排输出三张结果，外加一张输入图参考。因无 Dress Code pairs 文件，label 数值
映射未知，故三个都跑，由人工对照。
"""

import os

os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")
os.environ.setdefault("HF_HUB_OFFLINE", "0")

import torch
import torchvision.transforms.v2 as transforms
from PIL import Image
from torchvision.io import read_image

from diffusers import AutoencoderKL, PNDMScheduler, UNet2DConditionModel
from transformers import SiglipImageProcessor, SiglipVisionModel

import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "_mgt_repo"))

CKPT = os.path.join("models", "tryoffdiffv2_multi.pth")
SD14 = "CompVis/stable-diffusion-v1-4"
SIGLIP = "google/siglip-base-patch16-512"
STEPS = int(os.environ.get("MGT_STEPS", "8"))
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_mgt_out")


class PadToSquare:
    def __call__(self, img):
        _, h, w = img.shape
        max_side = max(h, w)
        pad_h = (max_side - h) // 2
        pad_w = (max_side - w) // 2
        padding = (pad_w, pad_h, max_side - w - pad_w, max_side - h - pad_h)
        return transforms.functional.pad(img, padding, padding_mode="edge")


TRANSFORM = transforms.Compose(
    [
        PadToSquare(),
        transforms.Resize((512, 512)),
        transforms.ToDtype(torch.float32, scale=True),
        transforms.Normalize(mean=[0.5], std=[0.5]),
    ]
)


def log(msg: str) -> None:
    print(msg, flush=True)


# pth 只含 unet+proj+norm；VAE 与 SigLIP 需另下（合计约 740MB）。
# UNet 结构照官方 TryOffDiffv2Multi（class_embed_type=None / num_class_embeds=3）。


def main() -> None:
    import sys

    img_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join("test_images", "a01", "worn01.jpg")
    os.makedirs(OUT_DIR, exist_ok=True)
    torch.set_num_threads(os.cpu_count() or 4)

    log("[1/6] loading vae + siglip (cpu) + unet from local pth ...")
    unet = UNet2DConditionModel(
        sample_size=64,
        in_channels=4,
        out_channels=4,
        layers_per_block=2,
        block_out_channels=(320, 640, 1280, 1280),
        down_block_types=(
            "CrossAttnDownBlock2D",
            "CrossAttnDownBlock2D",
            "CrossAttnDownBlock2D",
            "DownBlock2D",
        ),
        up_block_types=(
            "UpBlock2D",
            "CrossAttnUpBlock2D",
            "CrossAttnUpBlock2D",
            "CrossAttnUpBlock2D",
        ),
        cross_attention_dim=768,
        class_embed_type=None,
        num_class_embeds=3,
    )

    vae = AutoencoderKL.from_pretrained(SD14, subfolder="vae").eval()
    scheduler = PNDMScheduler.from_pretrained(SD14, subfolder="scheduler")

    image_processor = SiglipImageProcessor.from_pretrained(
        SIGLIP, do_resize=False, do_rescale=False, do_normalize=False
    )
    image_encoder = SiglipVisionModel.from_pretrained(SIGLIP).eval()
    image_encoder.requires_grad_(False)

    log("[2/6] loading tryoffdiffv2_multi.pth (unet+proj+norm) ...")
    raw = torch.load(CKPT, map_location="cpu", weights_only=True)
    inner = raw.get("state_dict", raw) if isinstance(raw, dict) else raw
    # torch.compile 产物带 _orig_mod. 前缀，剥掉再加载
    sd = {
        (k[len("_orig_mod."):] if k.startswith("_orig_mod.") else k): v
        for k, v in inner.items()
    }
    unet_sd = {k[len("unet."):]: v for k, v in sd.items() if k.startswith("unet.")}
    unet.load_state_dict(unet_sd, strict=True)
    proj_w = torch.nn.Linear(1024, 77)
    norm_w = torch.nn.LayerNorm(768)
    proj_w.load_state_dict({"weight": sd["proj.weight"], "bias": sd["proj.bias"]})
    norm_w.load_state_dict({"weight": sd["norm.weight"], "bias": sd["norm.bias"]})
    unet.eval()
    proj_w.eval()
    norm_w.eval()
    for p in list(unet.parameters()) + list(proj_w.parameters()) + list(norm_w.parameters()):
        p.requires_grad_(False)

    log(f"[3/6] conditioning image: {img_path} (cpu, {STEPS} steps)")
    ref = read_image(img_path)
    cond_img = TRANSFORM(ref).unsqueeze(0)  # [1,3,512,512], 范围 [-1,1]

    with torch.no_grad():
        inputs = image_processor(images=cond_img, return_tensors="pt")
        cond = image_encoder(**inputs).last_hidden_state  # [1,1024,768]
        cond_emb = norm_w(proj_w(cond.transpose(1, 2)).transpose(1, 2))  # [1,77,768]
        uncond_emb = torch.zeros_like(cond_emb)

    guidance = 2.5
    generator = torch.Generator().manual_seed(42)

    labels = [0, 1, 2]
    outputs = []
    for label in labels:
        log(f"[4/6] denoising label={label} ({STEPS} steps, cpu) ...")
        x = torch.randn(1, 4, 64, 64, generator=generator)
        scheduler.set_timesteps(STEPS)
        cls = torch.tensor([label])
        with torch.no_grad():
            for t in scheduler.timesteps:
                noise_pred = unet(
                    torch.cat([x, x]),
                    t,
                    encoder_hidden_states=torch.cat([uncond_emb, cond_emb]),
                    class_labels=torch.cat([cls, cls]),
                ).sample
                un, cnd = noise_pred.chunk(2)
                noise_pred = un + guidance * (cnd - un)
                x = scheduler.step(noise_pred, t, x).prev_sample
            img = vae.decode(1 / vae.config.scaling_factor * x).sample.cpu()
        img = torch.clamp((img + 1) / 2, 0, 1)  # [-1,1] -> [0,1]
        outputs.append(img[0])
        fname = os.path.join(OUT_DIR, f"mgt_label{label}.png")
        transforms.functional.to_pil_image(img[0]).save(fname)
        log(f"    saved {fname}")

    log("[5/6] building side-by-side comparison ...")
    ref_pil = Image.open(img_path).convert("RGB")
    panels = [ref_pil.resize((512, 512), Image.LANCZOS)]
    titles = ["输入穿着照", "label 0", "label 1", "label 2"]
    for t in outputs:
        panels.append(transforms.functional.to_pil_image(t))

    canvas = Image.new("RGB", (512 * 4 + 30, 512 + 40), (255, 255, 255))
    from PIL import ImageDraw

    draw = ImageDraw.Draw(canvas)
    for i, (panel, title) in enumerate(zip(panels, titles)):
        canvas.paste(panel, (i * (512 + 10), 34))
        draw.text((i * (512 + 10) + 8, 8), title, fill=(0, 0, 0))
    cmp_path = os.path.join(OUT_DIR, "mgt_compare.png")
    canvas.save(cmp_path)
    log(f"[6/6] done -> {cmp_path}")


if __name__ == "__main__":
    main()
