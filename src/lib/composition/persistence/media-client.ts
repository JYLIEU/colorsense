import { SavedCompositionSchema, type SavedComposition } from "./contracts";
import {
    BACKGROUND_MEDIA_LIMITS,
    BACKGROUND_MEDIA_TYPES,
    type MediaSaveInput,
    type MediaStatusInput,
} from "./media-contracts";

async function authenticatedFetch(input: string, init?: RequestInit) {
    const { apiFetch } = await import("../../client/api");
    return apiFetch(input, init);
}

export class SaveRejected extends Error {}

export class MediaSaveUncertain extends Error {
    constructor() {
        super("保存结果尚未确认，请回查或重试同一操作；不要重新新建作品。请先核对我的搭配，避免重复保存。");
    }
}

function committed(value: unknown, input: MediaStatusInput) {
    const saved = SavedCompositionSchema.parse(value);
    if (
        saved.snapshot.media?.schemaVersion !== 4 || saved.snapshot.media.operationId !== input.operationId ||
        (input.compositionId && saved.compositionId !== input.compositionId)
    ) {
        throw new MediaSaveUncertain();
    }
    return saved;
}

export async function checkMediaSave(
    input: MediaStatusInput,
    signal?: AbortSignal,
    fetcher = authenticatedFetch,
) {
    const query = new URLSearchParams({
        operationId: input.operationId,
        clientRequestId: input.clientRequestId,
        ...(input.compositionId ? { compositionId: input.compositionId } : {}),
    });
    const response = await fetcher(
        "/api/compositions/save-with-media?" + query,
        { cache: "no-store", signal: signal ?? AbortSignal.timeout(15000) },
    );
    const value = await response.json().catch(() => null);
    if (!response.ok || value?.success !== true) throw new MediaSaveUncertain();
    return value.data?.state === "committed" ? committed(value.data.saved, input) : null;
}

export async function saveCompositionImages(
    input: MediaSaveInput,
    images: { preview: Blob; background?: File },
    signal?: AbortSignal,
    fetcher = authenticatedFetch,
) {
    if (images.background && (
        !BACKGROUND_MEDIA_TYPES.includes(images.background.type as (typeof BACKGROUND_MEDIA_TYPES)[number]) ||
        images.background.size === 0 ||
        images.background.size > BACKGROUND_MEDIA_LIMITS.maxBytes
    )) {
        throw new SaveRejected("自定义背景图片无效，未上传。");
    }

    if (!images.preview?.size || images.preview.type !== "image/png" || images.preview.size > 8 * 1024 * 1024)
        throw new SaveRejected("作品图片无效，请重新保存。");
    const form = new FormData();
    form.append("metadata", JSON.stringify(input));
    form.append("preview", images.preview, "composition-preview.png");
    if (images.background) form.append("background", images.background, "background");

    try {
        const response = await fetcher("/api/compositions/save-with-media", {
            method: "POST",
            body: form,
            signal,
        });
        const result = await response.json().catch(() => null);
        if (response.ok && result?.success === true) return committed(result.data, input);

        const code = result?.error?.code;
        if (["VALIDATION_ERROR", "AUTH_REQUIRED", "FORBIDDEN", "NOT_FOUND"].includes(code)) {
            throw new SaveRejected(code === "VALIDATION_ERROR"
                ? "图片或布局无效，请修改后保存。"
                : "登录或作品权限校验失败，请重新登录或核实作品。");
        }
        if (code === "CONFLICT") {
            const found = await checkMediaSave({
                operationId: input.operationId, clientRequestId: input.clientRequestId,
                compositionId: input.compositionId,
            }, undefined, fetcher).catch(() => null);
            if (found) return found;
            throw new SaveRejected("作品版本或并发保存冲突，请核实后重新打开最新版本。当前编辑已保留。");
        }
        throw new MediaSaveUncertain();
    } catch (error) {
        if (error instanceof SaveRejected) throw error;
        // Read-only recovery is separate from an aborted upload signal; never auto-resubmit a POST.
        const saved = await checkMediaSave({
            operationId: input.operationId,
            clientRequestId: input.clientRequestId,
            compositionId: input.compositionId,
        }, undefined, fetcher).catch(() => null);
        if (saved) return saved;
        if (signal?.aborted || error instanceof TypeError) throw new MediaSaveUncertain();
        throw error;
    }
}

/**
 * Load the optional private background original when opening a composition.
 * V1 records and V2 records without a background need no extra request.
 */
export async function readSavedCompositionBackground(
    saved: SavedComposition,
    fetcher = authenticatedFetch,
): Promise<File | null> {
    const media = saved.snapshot.media;
    if (!media || media.schemaVersion === 1 || !media.background) return null;

    const response = await fetcher(
        `/api/compositions/${saved.compositionId}/media/background?revision=${saved.revision}`,
        { cache: "no-store" },
    );
    if (!response.ok) {
        throw Error("自定义背景读取失败，未切换当前作品。请检查登录状态或稍后重试。");
    }

    const mediaType = response.headers.get("content-type")?.split(";")[0].trim();
    if (!mediaType || !BACKGROUND_MEDIA_TYPES.includes(mediaType as (typeof BACKGROUND_MEDIA_TYPES)[number])) {
        throw Error("服务器返回的背景图片格式不受支持，未切换当前作品。");
    }

    const blob = await response.blob();
    if (!blob.size || blob.size > BACKGROUND_MEDIA_LIMITS.maxBytes) {
        throw Error("服务器返回的背景图片大小无效，未切换当前作品。");
    }

    const extension: Record<(typeof BACKGROUND_MEDIA_TYPES)[number], string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };
    return new File([blob], `composition-background.${extension[mediaType as (typeof BACKGROUND_MEDIA_TYPES)[number]]}`, {
        type: mediaType,
    });
}

/** Detail view reads the exact private revision, never a public or signed URL. */
export async function readCompositionPreview(saved: SavedComposition, signal: AbortSignal, fetcher = authenticatedFetch) {
    const media = saved.snapshot.media;
    if (!media || media.schemaVersion === 3) return null;
    const response = await fetcher(`/api/compositions/${saved.compositionId}/media/preview?revision=${saved.revision}`,
        { cache: "no-store", signal });
    if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "image/png")
        throw Error("作品图片暂不可用，请刷新列表后重试。");
    const blob = await response.blob();
    if (!blob.size || blob.size > 8 * 1024 * 1024) throw Error("作品图片无效。");
    return blob;
}
