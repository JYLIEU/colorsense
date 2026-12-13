
import { z } from "zod";
import { WriteSchema } from "./contracts";

/**
 * 保存请求只接收尚未绑定媒体资源的布局快照。
 * 图片由独立 multipart 字段传入，资源引用由服务端生成。
 */
export const MediaSaveSchema = WriteSchema.extend({
    operationId: z.uuid(),
    clientRequestId: z.uuid(),
    compositionId: z.uuid().nullable(),
    revision: z.number().int().positive().nullable(),
}).superRefine((value, ctx) => {
    if (
        (value.compositionId === null) !== (value.revision === null) ||
        value.snapshot.media !== undefined ||
        value.snapshot.cover?.status === "ready" ||
        value.snapshot.backgroundPersistence === "ready"
    ) {
        ctx.addIssue({
            code: "custom",
            message: "Invalid save request",
        });
    }
});

export type MediaSaveInput = z.infer<typeof MediaSaveSchema>;

/**
 * 保存状态回查。
 * 不确定的网络结果不能直接认定为保存失败。
 */
export const MediaStatusSchema = z.strictObject({
    operationId: z.uuid(),
    clientRequestId: z.uuid(),
    compositionId: z.uuid().nullable(),
});

export type MediaStatusInput = z.infer<typeof MediaStatusSchema>;

/**
 * 历史资源尺寸：
 * cover：旧版 540×675
 * preview：新版完整画布 1080×1350
 */
export const MEDIA_SIZES = {
    cover: {
        width: 540,
        height: 675,
    },
    preview: {
        width: 1080,
        height: 1350,
    },
} as const;

/**
 * 背景原图允许的格式。
 */
export const BACKGROUND_MEDIA_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
] as const;

/**
 * 背景原图上传限制。
 * 与现有资源存储限制保持一致。
 */
export const BACKGROUND_MEDIA_LIMITS = {
    maxBytes: 8 * 1024 * 1024,
    maxWidth: 8000,
    maxHeight: 8000,
    maxPixels: 40_000_000,
} as const;

/**
 * 历史封面和预览读取角色。
 */
export type MediaRole = keyof typeof MEDIA_SIZES;

/**
 * 读取接口支持的全部媒体类型。
 */
export type MediaReadRole = MediaRole | "background";

/**
 * 作品成图和可选背景原图。
 */
export type MediaUploadRole = "preview" | "background";
