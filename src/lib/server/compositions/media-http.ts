import { z } from "zod";
import { runApi, apiSuccess, callUpstream } from "../../shared/api";
import { ApiError } from "../../shared/api-types";
import { requireAuthenticatedUser } from "../../shared/auth";
import { createResourceService } from "../resources";
import { repository, requireDatabaseReady } from "./repository";
import { validateAssets } from "./http";
import { compositionMediaService } from "./media";
import { BACKGROUND_MEDIA_LIMITS, BACKGROUND_MEDIA_TYPES } from "../../composition/persistence/media-contracts";

const MAX_BODY = 17 * 1024 * 1024;
type BackgroundMime = (typeof BACKGROUND_MEDIA_TYPES)[number];

export async function parseMediaBody(request: Request) {
    const type = request.headers.get("content-type") ?? "";
    if (
        !type.startsWith("multipart/form-data;") ||
        Number(request.headers.get("content-length")) > MAX_BODY
    ) {
        throw new ApiError("VALIDATION_ERROR");
    }

    const reader = request.body?.getReader();
    if (!reader) throw new ApiError("VALIDATION_ERROR");
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
        const next = await reader.read();
        if (next.done) break;
        length += next.value.length;
        if (length > MAX_BODY) {
            await reader.cancel();
            throw new ApiError("VALIDATION_ERROR");
        }
        chunks.push(next.value);
    }

    try {
        const form = await new Response(Buffer.concat(chunks), {
            headers: { "Content-Type": type },
        }).formData();
        const names = [...form.keys()];
        const metadata = form.get("metadata");
        const backgroundValue = form.get("background");
        const background = backgroundValue && typeof backgroundValue !== "string"
            ? backgroundValue
            : null;

        const preview = form.get("preview");
        if (names.length !== (background ? 3 : 2) || form.getAll("metadata").length !== 1 ||
            form.getAll("preview").length !== 1 || form.getAll("background").length > 1 ||
            typeof metadata !== "string" || Buffer.byteLength(metadata) > 131072 ||
            !preview || typeof preview === "string" || preview.type !== "image/png" ||
            !preview.size || preview.size > 8 * 1024 * 1024) throw new Error("Invalid multipart fields");

        if (backgroundValue !== null && !background) {
            throw new Error("Invalid background image");
        }
        if (
            background &&
            (
                !BACKGROUND_MEDIA_TYPES.includes(background.type as BackgroundMime) ||
                background.size === 0 ||
                background.size > BACKGROUND_MEDIA_LIMITS.maxBytes
            )
        ) {
            throw new Error("Invalid background image");
        }

        return {
            metadata: JSON.parse(metadata) as unknown,
            images: {
                preview: new Uint8Array(await preview.arrayBuffer()),
                ...(background
                    ? {
                        background: {
                            bytes: new Uint8Array(await background.arrayBuffer()),
                            mediaType: background.type as BackgroundMime,
                        },
                    }
                    : {}),
            },
        };
    } catch {
        throw new ApiError("VALIDATION_ERROR");
    }
}

const defaults = {
    user: requireAuthenticatedUser as () => Promise<{ uid: string } | null>,
    ready: requireDatabaseReady,
    service: compositionMediaService({
        repo: repository,
        storage: createResourceService,
        validateAssets,
    }),
};

export function mediaHandlers(deps = defaults) {
    async function actor() {
        const user = await deps.user();
        if (!user) throw new ApiError("AUTH_REQUIRED");
        deps.ready();
        return user;
    }

    return {
        save: (request: Request) => runApi(async ({ requestId }) => {
            const user = await actor();
            const body = await parseMediaBody(request);
            return apiSuccess(
                await callUpstream(() => deps.service.save(user.uid, body.metadata, body.images)),
                { requestId },
            );
        }),
        status: (request: Request) => runApi(async ({ requestId }) => {
            const user = await actor();
            const url = new URL(request.url);
            const entries = [...url.searchParams];
            if (new Set(entries.map(([key]) => key)).size !== entries.length) {
                throw new ApiError("VALIDATION_ERROR");
            }
            const query = Object.fromEntries(entries);
            return apiSuccess(
                await callUpstream(() => deps.service.status(user.uid, {
                    ...query,
                    compositionId: query.compositionId || null,
                })),
                { requestId },
            );
        }),
        read: (request: Request, id: string, role: string) => runApi(async () => {
            const user = await actor();
            const parsed = z.object({
                id: z.uuid(),
                role: z.enum(["cover", "preview", "background"]),
                revision: z.coerce.number().int().positive(),
            }).safeParse({
                id,
                role,
                revision: new URL(request.url).searchParams.get("revision"),
            });
            if (!parsed.success) throw new ApiError("VALIDATION_ERROR");

            const media = await callUpstream(() => deps.service.read(
                user.uid,
                parsed.data.id,
                parsed.data.role,
                parsed.data.revision,
            ));
            return new Response(new Uint8Array(media.bytes), {
                headers: {
                    "Content-Type": media.mediaType,
                    "Content-Length": String(media.bytes.length),
                    "Cache-Control": "private, no-store",
                    "X-Content-Type-Options": "nosniff",
                    "Content-Disposition": "inline",
                },
            });
        }),
    };
}
