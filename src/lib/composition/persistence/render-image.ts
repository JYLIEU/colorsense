import type { Snapshot } from "./contracts";
import type { WardrobeSnapshot } from "../demo-assets";

/** Pure logical-coordinate plan, independent of viewport and editing controls. */
export function artworkPlan(snapshot: Snapshot, wardrobe: WardrobeSnapshot) {
    if (wardrobe.mode !== "demo") throw Error("真实衣橱素材尚未接入导出，请等待接口确认。");
    return snapshot.items.filter(item => item.visible).map((item, order) => {
        const asset = wardrobe.assets.find(a => a.itemId === item.itemId);
        const visual = item.resourceId ? wardrobe.visuals[item.resourceId] : undefined;
        if (!asset || asset.status !== "active" || asset.resourceId !== item.resourceId || !visual || !visual.src.startsWith("/mock/d02/")) {
            throw Error("有素材缺失或失效，无法导出完整图片。请移除该素材或恢复后再保存。");
        }
        return { ...item, order, visual, drawWidth: item.width * item.scale, drawHeight: item.height * item.scale };
    }).sort((a, b) => a.zIndex - b.zIndex || a.order - b.order);
}

function cancelled(signal?: AbortSignal) {
    signal?.throwIfAborted();
}

async function waitForAsset<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    cancelled(signal);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abort: () => void = () => {};
    try {
        return await Promise.race([
            promise,
            new Promise<never>((_, reject) => {
                abort = () => reject(Error("导出已取消，未上传图片。"));
                signal?.addEventListener("abort", abort, { once: true });
                timer = setTimeout(() => reject(Error("图片加载超时，未上传图片。")), 30000);
            }),
        ]);
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
    }
}

function canvasBlob(canvas: HTMLCanvasElement) {
    return new Promise<Blob>((resolve, reject) => {
        try {
            canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG导出失败，未上传图片。")), "image/png");
        } catch {
            reject(Error("图片跨域或画布导出受限，未上传不完整图片。"));
        }
    });
}

async function loadLocalImage(file: File, signal: AbortSignal | undefined, urls: string[]) {
    if (!file.size || file.size > 8 * 1024 * 1024) throw Error("背景图片为空或超过8MiB，未上传。");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("背景图片仅支持JPG、PNG或WebP，未上传。");
    const url = URL.createObjectURL(file);
    urls.push(url);
    const image = new Image();
    image.src = url;
    try {
        await waitForAsset(image.decode(), signal);
    } catch {
        throw Error("背景图片无法解码或导出已取消，未上传图片。");
    }
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 8000 || image.naturalHeight > 8000 || image.naturalWidth * image.naturalHeight > 40_000_000) {
        throw Error("背景图片尺寸无效，未上传图片。");
    }
    return image;
}

export async function renderCompositionImages(
    snapshot: Snapshot,
    wardrobe: WardrobeSnapshot,
    signal?: AbortSignal,
    backgroundFile?: File | null,
) {
    if ((snapshot.backgroundPersistence !== "none") !== Boolean(backgroundFile)) throw Error("背景原图不完整，无法生成作品图片。");
    const plan = artworkPlan(snapshot, wardrobe);
    cancelled(signal);
    const urls: string[] = [];
    try {
        const images = new Map<string, HTMLImageElement>();
        let backgroundImage: HTMLImageElement | null = null;
        if (backgroundFile) backgroundImage = await loadLocalImage(backgroundFile, signal, urls);

        for (const item of plan) {
            cancelled(signal);
            const url = new URL(item.visual.src, location.origin);
            if (url.origin !== location.origin || !url.pathname.startsWith("/mock/d02/")) {
                throw Error("素材跨域访问尚未获准，无法导出。");
            }
            const response = await fetch(url, { signal, cache: "no-store", redirect: "error" });
            if (!response.ok) throw Error("素材加载失败，未上传不完整图片。");
            const objectUrl = URL.createObjectURL(await response.blob());
            urls.push(objectUrl);
            const image = new Image();
            image.src = objectUrl;
            try {
                await waitForAsset(image.decode(), signal);
            } catch {
                throw Error("素材解码失败或导出已取消，未上传图片。");
            }
            if (!image.naturalWidth || !image.naturalHeight) throw Error("素材尺寸无效，未上传图片。");
            images.set(item.itemId, image);
        }

        cancelled(signal);
        const canvas = document.createElement("canvas");
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error("无法创建PNG画布。");

        // Keep the selected solid color visible through transparent pixels in PNG backgrounds.
        ctx.fillStyle = snapshot.backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (backgroundImage) {
            // Match the editor's object-fit: cover background behavior.
            const ratio = Math.max(canvas.width / backgroundImage.naturalWidth, canvas.height / backgroundImage.naturalHeight);
            const width = backgroundImage.naturalWidth * ratio;
            const height = backgroundImage.naturalHeight * ratio;
            ctx.drawImage(backgroundImage, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        }

        for (const item of plan) {
            const image = images.get(item.itemId)!;
            ctx.save();
            ctx.translate(item.x, item.y);
            ctx.rotate(item.rotation * Math.PI / 180);
            const w = item.drawWidth;
            const h = item.drawHeight;
            const padding = item.visual.transparent ? 0 : 16;
            if (!item.visual.transparent) {
                ctx.fillStyle = "#edf5fe";
                ctx.fillRect(-w / 2, -h / 2, w, h);
            }
            const ratio = Math.min((w - padding * 2) / image.naturalWidth, (h - padding * 2) / image.naturalHeight);
            if (ratio <= 0) throw Error("素材显示尺寸无效，无法导出。");
            ctx.drawImage(image, -image.naturalWidth * ratio / 2, -image.naturalHeight * ratio / 2, image.naturalWidth * ratio, image.naturalHeight * ratio);
            ctx.restore();
        }

        const preview = await canvasBlob(canvas);
        if (!preview.size || preview.size > 8 * 1024 * 1024) {
            throw Error("完整预览图片超过8MiB，请减少素材或调整图片后重试。");
        }
        cancelled(signal);
        // No cover is generated. The optional original background is uploaded separately by the caller.
        return { preview };
    } finally {
        urls.forEach(url => URL.revokeObjectURL(url));
    }
}
