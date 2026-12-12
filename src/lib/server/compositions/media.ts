import { createHash } from "node:crypto";
import sharp from "sharp";
import { ApiError } from "../../shared/api-types";
import type { ResourceMetadata } from "../../shared/resources";
import { SnapshotSchema, type Snapshot } from "../../composition/persistence/contracts";
import {
    BACKGROUND_MEDIA_LIMITS,
    BACKGROUND_MEDIA_TYPES,
    MediaSaveSchema,
    MediaStatusSchema,
    MEDIA_SIZES,
    type MediaReadRole,
    type MediaUploadRole,
} from "../../composition/persistence/media-contracts";
import { compositionService, releaseMedia, fromRow, type CompositionRepository } from "./repository";
import type { PersistentStorageAdapter } from "../resources/storage";

type Storage = Pick<PersistentStorageAdapter, "putWithId" | "getMetadata" | "read" | "remove">;
type BackgroundUpload = {
    bytes: Uint8Array;
    mediaType: (typeof BACKGROUND_MEDIA_TYPES)[number];
};
type MediaUploads = {
    preview: Uint8Array;
    background?: BackgroundUpload;
};
type MediaReadResult = {
    bytes: Uint8Array;
    mediaType: ResourceMetadata["mediaType"];
};

const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

function scopedId(...parts: string[]) {
    const b = Buffer.from(digest(JSON.stringify(parts)).slice(0, 32), "hex");
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const s = b.toString("hex");
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

async function validateBackground(background: BackgroundUpload) {
    const { bytes, mediaType } = background;
    if (!bytes.length || bytes.length > BACKGROUND_MEDIA_LIMITS.maxBytes) {
        throw new ApiError("VALIDATION_ERROR");
    }

    const expectedFormat: Record<(typeof BACKGROUND_MEDIA_TYPES)[number], string> = {
        "image/jpeg": "jpeg",
        "image/png": "png",
        "image/webp": "webp",
    };

    try {
        const image = sharp(bytes, { limitInputPixels: BACKGROUND_MEDIA_LIMITS.maxPixels });
        const meta = await image.metadata();
        const width = meta.width ?? 0;
        const height = meta.height ?? 0;
        if (
            meta.format !== expectedFormat[mediaType] ||
            width < 1 ||
            height < 1 ||
            width > BACKGROUND_MEDIA_LIMITS.maxWidth ||
            height > BACKGROUND_MEDIA_LIMITS.maxHeight ||
            width * height > BACKGROUND_MEDIA_LIMITS.maxPixels ||
            (meta.pages ?? 1) !== 1
        ) {
            throw new Error("Invalid background image");
        }
        await image.stats();
    } catch {
        throw new ApiError("VALIDATION_ERROR");
    }
}

function referenceOf(result: { resource: { resourceId: string; version: number } }) {
    return { resourceId: result.resource.resourceId, version: result.resource.version };
}

function assertPersisted(result: { persisted: boolean; mode: string }) {
    if (!result.persisted || result.mode !== "real") {
        throw new ApiError("UPSTREAM_ERROR");
    }
}

export function compositionMediaService(deps: {
    repo: CompositionRepository;
    storage: () => Storage;
    validateAssets: (snapshot: Snapshot, previous?: Snapshot) => Promise<void>;
}) {
    const compositions = compositionService(deps.repo, deps.storage);
    const authenticated = (uid: string) => {
        if (!uid.trim()) throw new ApiError("AUTH_REQUIRED");
    };

    async function status(uid: string, raw: unknown) {
        authenticated(uid);
        const parsed = MediaStatusSchema.safeParse(raw);
        if (!parsed.success) throw new ApiError("VALIDATION_ERROR");
        const input = parsed.data;
        const saved = input.compositionId
            ? await compositions.get(uid, input.compositionId)
            : await deps.repo.byRequest(uid, input.clientRequestId).then((row) => {
                if (!row) return null;
                if (row.user_id !== uid) throw new ApiError("NOT_FOUND");
                return fromRow(row);
            });

        if (saved?.status === "active" && saved.snapshot.media?.operationId === input.operationId) {
            return { state: "committed" as const, saved };
        }
        // An unconfirmed response is not proof that an in-flight write failed.
        return { state: "unconfirmed" as const };
    }

    async function save(uid: string, raw: unknown, images: MediaUploads) {
        authenticated(uid);
        const parsed = MediaSaveSchema.safeParse(raw);
        if (!parsed.success) throw new ApiError("VALIDATION_ERROR");
        const input = parsed.data;
        // Normalize the unavailable placeholder sent by legacy clients before hashing and binding.
        delete input.snapshot.cover;
        const hasBackgroundInSnapshot = input.snapshot.backgroundPersistence === "unavailable";
        if (hasBackgroundInSnapshot !== Boolean(images.background)) {
            throw new ApiError("VALIDATION_ERROR");
        }

        const prior = input.compositionId ? await compositions.get(uid, input.compositionId) : null;
        await deps.validateAssets(input.snapshot, prior?.snapshot);
        if (input.snapshot.items.some((item) => item.source !== "demo")) {
            throw new ApiError("FORBIDDEN");
        }

        if (Object.keys(images).some(key => key !== "background" && key !== "preview")) throw new ApiError("VALIDATION_ERROR");
        if (!images.preview?.length || images.preview.length > 8 * 1024 * 1024) throw new ApiError("VALIDATION_ERROR");
        try {
            const image = sharp(images.preview, { limitInputPixels: 1080 * 1350 });
            const meta = await image.metadata();
            if (meta.format !== "png" || meta.width !== MEDIA_SIZES.preview.width ||
                meta.height !== MEDIA_SIZES.preview.height || (meta.pages ?? 1) !== 1) throw Error();
            await image.stats();
        } catch { throw new ApiError("VALIDATION_ERROR"); }
        if (images.background) await validateBackground(images.background);

        const requestHash = digest(JSON.stringify([
            input, digest(images.preview),
            images.background
                ? [digest(images.background.bytes), images.background.mediaType]
                : null,
        ]));
        const target = {
            operationId: input.operationId,
            clientRequestId: input.clientRequestId,
            compositionId: input.compositionId,
        };
        const existing = await status(uid, target);
        if (existing.state === "committed") {
            if (
                existing.saved.snapshot.media?.schemaVersion !== 4 ||
                existing.saved.snapshot.media.requestHash !== requestHash
            ) {
                throw new ApiError("CONFLICT");
            }
            return existing.saved;
        }

        if (prior && prior.revision !== input.revision) throw new ApiError("CONFLICT");
        if (!input.compositionId && await deps.repo.byRequest(uid, input.clientRequestId)) {
            throw new ApiError("CONFLICT");
        }

        const id = input.compositionId ?? scopedId("composition-v4", uid, input.clientRequestId);
        const key = (role: MediaUploadRole) => scopedId("composition-media-v4", uid, id, input.operationId, requestHash, role);
        const context = { user: { uid }, purpose: "view" as const };
        const storage = deps.storage();
        const preview = await storage.putWithId(key("preview"), {
            bytes: images.preview, kind: "outfit_canvas", mediaType: "image/png", access: "private",
        }, context);
        assertPersisted(preview);
        let background = null;
        if (images.background) {
            try {
                background = await storage.putWithId(key("background"), {
                    bytes: images.background.bytes, kind: "outfit_background",
                    mediaType: images.background.mediaType, access: "private",
                }, context);
                assertPersisted(background);
            } catch (error) {
                // Only reclaim when the adapter confirms a terminal failure, never during a concurrent upload.
                const failed = await storage.getMetadata(key("background"), { uid }).catch(() => null);
                if (failed?.state === "failed") {
                    await releaseMedia(deps.repo, deps.storage, uid, referenceOf(preview), "outfit_canvas");
                }
                throw error;
            }
        }

        const snapshot = SnapshotSchema.parse({
            ...input.snapshot,
            backgroundPersistence: background ? "ready" : "none",
            media: {
                schemaVersion: 4,
                preview: referenceOf(preview),
                backgroundFit: "cover",
                operationId: input.operationId,
                requestHash,
                background: background ? referenceOf(background) : null,
            },
        });

        // Do not eagerly delete candidate objects after a timeout/CAS failure:
        // the write may have committed even when the client did not receive its response.
        try {
            return input.compositionId
                ? await compositions.update(uid, input.compositionId, {
                    name: input.name,
                    snapshot,
                    revision: input.revision!,
                })
                : await compositions.create(uid, {
                    name: input.name,
                    snapshot,
                    clientRequestId: input.clientRequestId,
                }, id);
        } catch (error) {
            const outcome = await status(uid, target).catch(() => null);
            if (
                outcome?.state === "committed" &&
                outcome.saved.snapshot.media?.schemaVersion === 4 &&
                outcome.saved.snapshot.media.requestHash === requestHash
            ) {
                return outcome.saved;
            }
            // A different winning revision makes these candidates unreachable. Unknown commits retain stable IDs.
            if (error instanceof ApiError && error.code === "CONFLICT" && outcome?.state === "unconfirmed") {
                const winner = input.compositionId ? await deps.repo.get(uid, id).catch(() => null)
                    : await deps.repo.byRequest(uid, input.clientRequestId).catch(() => null);
                if (winner && winner.user_id === uid && winner.revision > (input.revision ?? 0)) {
                    await releaseMedia(deps.repo, deps.storage, uid, referenceOf(preview), "outfit_canvas");
                    if (background) await releaseMedia(deps.repo, deps.storage, uid, referenceOf(background), "outfit_background");
                }
            }
            throw error;
        }
    }

    async function read(
        uid: string,
        compositionId: string,
        role: MediaReadRole,
        revision: number,
    ): Promise<MediaReadResult> {
        authenticated(uid);
        const saved = await compositions.get(uid, compositionId);
        if (saved.revision !== revision) throw new ApiError("CONFLICT");

        const media = saved.snapshot.media;
        if (!media) throw new ApiError("NOT_FOUND");

        let ref: { resourceId: string; version: number } | null = null;
        if (role === "cover") {
            if (media.schemaVersion !== 1) throw new ApiError("NOT_FOUND");
            ref = media.cover;
        } else if (role === "preview") {
            if (media.schemaVersion === 3) throw new ApiError("NOT_FOUND");
            ref = media.preview;
        } else {
            if (media.schemaVersion === 1 || !media.background) throw new ApiError("NOT_FOUND");
            ref = media.background;
        }

        const storage = deps.storage();
        const user = { uid };
        const metadata = await storage.getMetadata(ref.resourceId, user);
        if (metadata.ownerUserId !== uid || metadata.ownerUid !== uid) {
            throw new ApiError("FORBIDDEN");
        }

        const expectedKind = role === "cover"
            ? "outfit_cover"
            : role === "background"
                ? "outfit_background"
                : "outfit_canvas";
        if (
            metadata.kind !== expectedKind ||
            metadata.access !== "private" ||
            metadata.version !== ref.version ||
            metadata.status !== "active" ||
            metadata.state !== "ready"
        ) {
            throw new ApiError("RESOURCE_UNAVAILABLE");
        }

        if (role === "background") {
            if (
                !BACKGROUND_MEDIA_TYPES.includes(metadata.mediaType as (typeof BACKGROUND_MEDIA_TYPES)[number]) ||
                metadata.sizeBytes > BACKGROUND_MEDIA_LIMITS.maxBytes ||
                metadata.width < 1 ||
                metadata.height < 1 ||
                metadata.width > BACKGROUND_MEDIA_LIMITS.maxWidth ||
                metadata.height > BACKGROUND_MEDIA_LIMITS.maxHeight ||
                metadata.width * metadata.height > BACKGROUND_MEDIA_LIMITS.maxPixels
            ) {
                throw new ApiError("RESOURCE_UNAVAILABLE");
            }
        } else {
            const size = MEDIA_SIZES[role];
            if (
                metadata.mediaType !== "image/png" ||
                metadata.width !== size.width ||
                metadata.height !== size.height
            ) {
                throw new ApiError("RESOURCE_UNAVAILABLE");
            }
        }

        const loaded = await storage.read(ref, { user, purpose: "view" });
        const current = await compositions.get(uid, compositionId);
        const currentMedia = current.snapshot.media;
        let currentRef: { resourceId: string; version: number } | null = null;
        if (currentMedia) {
            if (role === "cover" && currentMedia.schemaVersion === 1) currentRef = currentMedia.cover;
            else if (role === "preview" && currentMedia.schemaVersion !== 3) currentRef = currentMedia.preview;
            else if (role === "background" && currentMedia.schemaVersion !== 1) currentRef = currentMedia.background;
        }
        if (
            current.revision !== revision ||
            JSON.stringify(currentRef) !== JSON.stringify(ref)
        ) {
            throw new ApiError("CONFLICT");
        }

        return { bytes: loaded.bytes, mediaType: metadata.mediaType };
    }

    return { save, status, read };
}
