
import { z } from "zod";
import {
    CompositionItemSchema,
    CategorySchema,
} from "../../shared/compositions";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);

const mediaReference = z.strictObject({
    resourceId: z.uuid(),
    version: z.number().int().positive(),
});

const requestHash = z.string().regex(/^[a-f0-9]{64}$/);

/**
 * V1：历史作品的数据结构。
 * 保留旧版封面 + 完整预览双图片引用。
 */
const LegacyCompositionMediaSchema = z.strictObject({
    schemaVersion: z.literal(1),
    operationId: z.uuid(),
    requestHash,
    cover: mediaReference,
    preview: mediaReference,
});

/**
 * V2：历史作品的数据结构。
 * 只保存一张完整预览图，背景原图按需保存。
 * cover 为 null，避免产生独立封面资源。
 */
const CurrentCompositionMediaSchema = z.strictObject({
    schemaVersion: z.literal(2),
    operationId: z.uuid(),
    requestHash,
    cover: z.null(),
    preview: mediaReference,
    background: mediaReference.nullable(),
    backgroundFit: z.literal("cover"),
});

export const CompositionMediaSchema = z.discriminatedUnion(
    "schemaVersion",
    [
        z.strictObject({
            schemaVersion: z.literal(4),
            operationId: z.uuid(),
            requestHash,
            preview: mediaReference,
            background: mediaReference.nullable(),
            backgroundFit: z.literal("cover"),
        }),
        LegacyCompositionMediaSchema,
        CurrentCompositionMediaSchema,
        z.strictObject({
            schemaVersion: z.literal(3),
            operationId: z.uuid(),
            requestHash,
            background: mediaReference.nullable(),
        }),
    ],
);

export const SavedItemSchema = CompositionItemSchema.extend({
    itemId: id,
    resourceId: id.nullable(),
    slot: CategorySchema,
    name: z.string().trim().min(1).max(100),
    source: z.enum(["demo", "wardrobe"]),
    sourceOwnerUserId: id,
});

export const SnapshotSchema = z.strictObject({
    canvasWidth: z.literal(1080),
    canvasHeight: z.literal(1350),
    canvasSchemaVersion: z.literal(1),

    backgroundColor: z.string().regex(/^#[a-fA-F0-9]{6}$/),

    /**
     * 历史字段，继续保留为 null。
     * 新背景资源引用保存在 media.background 中。
     */
    backgroundResourceId: z.null(),

    /**
     * none：没有自定义背景。
     * unavailable：本地背景没有持久化。
     * ready：背景原图已成功上传并绑定。
     */
    backgroundPersistence: z.enum([
        "none",
        "unavailable",
        "ready",
    ]),

    canvasConfig: z.strictObject({
        coordinateSystem: z.literal("logical-center"),
        activeCanvasId: z.literal("canvas-1"),
    }),

    items: z.array(SavedItemSchema).max(6),

    /**
     * 旧版作品保留原封面信息。
     * 新版作品不再单独生成封面。
     */
    cover: z.union([
        z.strictObject({
            resourceId: z.null(),
            mediaType: z.null(),
            width: z.literal(1080),
            height: z.literal(1350),
            status: z.literal("unavailable"),
        }),
        z.strictObject({
            resourceId: z.uuid(),
            version: z.number().int().positive(),
            mediaType: z.literal("image/png"),
            width: z.literal(540),
            height: z.literal(675),
            status: z.literal("ready"),
        }),
    ]).optional(),

    media: CompositionMediaSchema.optional(),
}).superRefine((s, ctx) => {
    const media = s.media;

    // 没有持久化媒体：必须保持封面不可用。
    if (!media) {
        if (
            s.cover?.status === "ready" ||
            s.backgroundPersistence === "ready"
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Invalid media binding",
            });
        }
    }

    // V1：旧版封面和完整预览必须分别存在。
    else if (media.schemaVersion === 1) {
        if (
            s.cover?.status !== "ready" ||
            s.cover.resourceId !== media.cover.resourceId ||
            s.cover.version !== media.cover.version ||
            media.cover.resourceId === media.preview.resourceId ||
            s.backgroundPersistence === "ready"
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Invalid legacy media binding",
            });
        }
    }

    // V3 只有背景引用，V2 和 V4 有完整作品图。
    else {
        const hasBackground = media.background !== null;

        if (
            (media.schemaVersion === 4 && (s.cover !== undefined || s.backgroundPersistence === "unavailable")) ||
            s.cover?.status === "ready" ||
            (media.schemaVersion === 2 && media.cover !== null) ||
            hasBackground !== (s.backgroundPersistence === "ready") ||
            (
                media.schemaVersion !== 3 && media.background !== null &&
                media.background.resourceId === media.preview.resourceId
            )
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Invalid current media binding",
            });
        }
    }

    // 检查单品分类、ID 和连衣裙冲突。
    const categories = s.items.map(i => i.category);

    if (
        new Set(categories).size !== categories.length ||
        new Set(s.items.map(i => i.itemId)).size !== s.items.length ||
        (
            categories.includes("dress") &&
            (categories.includes("top") || categories.includes("bottom"))
        )
    ) {
        ctx.addIssue({
            code: "custom",
            message: "Invalid slots",
        });
    }

    // 检查画布坐标和素材变换范围。
    for (const i of s.items) {
        if (
            i.slot !== i.category ||
            i.x < 0 ||
            i.x > 1080 ||
            i.y < 0 ||
            i.y > 1350 ||
            i.scale < 0.35 ||
            i.scale > 2.25 ||
            i.rotation < -180 ||
            i.rotation >= 180 ||
            i.width > 2160 ||
            i.height > 2700
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Invalid layout",
            });
        }
    }
});

export const WriteSchema = z.strictObject({
    name: z.string().trim().min(1).max(80),
    snapshot: SnapshotSchema,
});

export const CreateSchema = WriteSchema.extend({
    clientRequestId: z.uuid(),
});

export const UpdateSchema = WriteSchema.extend({
    revision: z.number().int().positive(),
});

export const DeleteSchema = z.strictObject({
    revision: z.number().int().positive(),
});

export const SavedCompositionSchema = WriteSchema.extend({
    compositionId: z.uuid(),
    ownerUserId: z.string().min(1),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    revision: z.number().int().positive(),
    status: z.enum(["active", "deleted"]),
});

export type Snapshot = z.infer<typeof SnapshotSchema>;
export type SavedComposition = z.infer<typeof SavedCompositionSchema>;
export type CreateInput = z.infer<typeof CreateSchema>;
export type UpdateInput = z.infer<typeof UpdateSchema>;
