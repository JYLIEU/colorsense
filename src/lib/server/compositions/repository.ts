import { createResourceService } from "../resources";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../shared/api-types";
import { pgSelect, pgInsert, pgUpdate, PostgrestError, isDatabaseConfigured } from "../pg";
import { SavedCompositionSchema, type SavedComposition, type CreateInput, type UpdateInput, type Snapshot, SnapshotSchema } from "../../composition/persistence/contracts";
export interface Row {
    id: string;
    user_id: string;
    name: string;
    snapshot: Snapshot;
    cover_resource_id: string | null;
    canvas_schema_version: number;
    revision: number;
    status: "active" | "deleted";
    created_at: string;
    updated_at: string;
    client_request_id: string;
}
export interface CompositionRepository {
    referencesMedia?(uid: string, id: string): Promise<boolean>;
    list(uid: string): Promise<Row[]>;
    get(uid: string, id: string): Promise<Row | null>;
    byRequest(uid: string, key: string): Promise<Row | null>;
    insert(row: Row): Promise<Row>;
    update(uid: string, id: string, revision: number, patch: Partial<Row>): Promise<Row | null>;
}
export const repository: CompositionRepository = {
    async referencesMedia(uid, id) {
        // Search all active works, including those beyond the first 100 displayed.
        for (const role of ["preview", "background", "cover"]) {
            const rows = await pgSelect("cs_compositions", { select: "id", limit: 1, filters: [
                ["user_id", "eq", uid], ["status", "eq", "active"],
                [`snapshot->media->${role}->>resourceId`, "eq", id],
            ] });
            if (rows.length) return true;
        }
        return false;
    },
    list: uid => pgSelect<Row>("cs_compositions", { filters: [["user_id", "eq", uid], ["status", "eq", "active"]], order: "updated_at.desc", limit: 100 }),
    get: async (uid, id) => (await pgSelect<Row>("cs_compositions", { filters: [["id", "eq", id], ["user_id", "eq", uid], ["status", "eq", "active"]], limit: 1 }))[0] ?? null,
    byRequest: async (uid, key) => (await pgSelect<Row>("cs_compositions", { filters: [["user_id", "eq", uid], ["client_request_id", "eq", key]], limit: 1 }))[0] ?? null,
    insert: async (row) => { const result = (await pgInsert<Row>("cs_compositions", row as unknown as Record<string, unknown>))[0]; if (!result)
        throw new ApiError("UPSTREAM_ERROR"); return result; },
    update: async (uid, id, revision, patch) => (await pgUpdate<Row>("cs_compositions", [["id", "eq", id], ["user_id", "eq", uid], ["revision", "eq", revision], ["status", "eq", "active"]], patch))[0] ?? null,
};
export function requireDatabaseReady() {
    // 迁移必须由维护者执行；未确认前不发起真实数据库请求。
    if (process.env.COMPOSITIONS_DB_READY !== "true" || !isDatabaseConfigured())
        throw new ApiError("UPSTREAM_ERROR");
}
export function fromRow(row: Row): SavedComposition {
    const iso = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : value;
    const parsed = SavedCompositionSchema.safeParse({ compositionId: row.id, ownerUserId: row.user_id, name: row.name, snapshot: row.snapshot, revision: row.revision, status: row.status, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) });
    if (!parsed.success || row.canvas_schema_version !== 1 || (parsed.data.snapshot.media?.schemaVersion === 1 && row.cover_resource_id !== parsed.data.snapshot.cover?.resourceId))
        throw new ApiError("RESOURCE_UNAVAILABLE");
    return parsed.data;
}
type CleanupStorage = Pick<ReturnType<typeof createResourceService>, "getMetadata" | "remove">;

export async function releaseMedia(repo: CompositionRepository, storage: () => CleanupStorage, uid: string,
    ref: { resourceId: string; version: number }, kind: "outfit_background" | "outfit_canvas") {
    if (!repo.referencesMedia) return;
    try {
        const adapter = storage();
        const meta = await adapter.getMetadata(ref.resourceId, { uid });
        if (meta.ownerUid !== uid || meta.ownerUserId !== uid || meta.access !== "private" ||
            meta.kind !== kind || meta.version !== ref.version || meta.resourceId !== ref.resourceId) return;
        if (!await repo.referencesMedia(uid, ref.resourceId)) await adapter.remove(ref, { uid });
    } catch {
        // Never turn a committed revision into a failed save or delete on an uncertain reference check.
        console.warn("Composition media cleanup deferred", ref.resourceId);
    }
}

export function compositionService(repo: CompositionRepository, storage: () => CleanupStorage = createResourceService) {
    async function retire(uid: string, previous: Snapshot) {
        const m = previous.media;
        if (!m || m.schemaVersion === 1) return;
        await Promise.all([
            m.background && releaseMedia(repo, storage, uid, m.background, "outfit_background"),
            m.schemaVersion === 4 && releaseMedia(repo, storage, uid, m.preview, "outfit_canvas"),
        ]);
    }
    function requireUid(uid: string) { if (!uid.trim()) throw new ApiError("AUTH_REQUIRED"); }
    function owned(uid: string, row: Row) { if (row.user_id !== uid) throw new ApiError("NOT_FOUND"); return fromRow(row); }
    async function get(uid: string, id: string) { requireUid(uid); const row = await repo.get(uid, id); if (!row)
        throw new ApiError("NOT_FOUND"); return owned(uid, row); }
    return {
        get,
        list: async (uid: string) => { requireUid(uid); return (await repo.list(uid)).map(row => owned(uid, row)); },
        async create(uid: string, input: CreateInput, assignedId: string = randomUUID()) {
            requireUid(uid);
            const existing = await repo.byRequest(uid, input.clientRequestId);
            const replay = (row: Row) => { const result = owned(uid, row); if (row.status !== "active" || row.name !== input.name || JSON.stringify(SnapshotSchema.parse(row.snapshot)) !== JSON.stringify(input.snapshot))
                throw new ApiError("CONFLICT"); return result; };
            if (existing)
                return replay(existing);
            const now = new Date().toISOString();
            try {
                return owned(uid, await repo.insert({ id: assignedId, user_id: uid, name: input.name, snapshot: input.snapshot, client_request_id: input.clientRequestId, cover_resource_id: null, canvas_schema_version: 1, revision: 1, status: "active", created_at: now, updated_at: now }));
            }
            catch (error) {
                if (error instanceof PostgrestError && error.code === "23505") {
                    const row = await repo.byRequest(uid, input.clientRequestId);
                    if (row)
                        return replay(row);
                }
                throw error;
            }
        },
        async update(uid: string, id: string, input: UpdateInput) {
            const prior = await get(uid, id);
            if (prior.revision !== input.revision) throw new ApiError("CONFLICT");
            // A legacy layout-only PATCH must not silently discard a saved artwork or background.
            if (prior.snapshot.media && !input.snapshot.media) throw new ApiError("CONFLICT");
            const row = await repo.update(uid, id, input.revision, {
                name: input.name, snapshot: input.snapshot, cover_resource_id: null,
                revision: input.revision + 1, updated_at: new Date().toISOString(),
            });
            if (!row) throw new ApiError("CONFLICT");
            const saved = owned(uid, row);
            await retire(uid, prior.snapshot);
            return saved;
        },
        async remove(uid: string, id: string, revision: number) {
            const prior = await get(uid, id);
            if (prior.revision !== revision) throw new ApiError("CONFLICT");
            const row = await repo.update(uid, id, revision, {
                status: "deleted", revision: revision + 1, updated_at: new Date().toISOString(),
            });
            if (!row) throw new ApiError("CONFLICT");
            owned(uid, row);
            await retire(uid, prior.snapshot);
            return { compositionId: id, status: "deleted" as const, revision: row.revision };
        },
    };
}
