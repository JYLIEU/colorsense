import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { compositionMediaService } from "../src/lib/server/compositions/media";
import type { CompositionRepository, Row } from "../src/lib/server/compositions/repository";
import type { Snapshot } from "../src/lib/composition/persistence/contracts";
import { SnapshotSchema } from "../src/lib/composition/persistence/contracts";
import { parseMediaBody } from "../src/lib/server/compositions/media-http";

type StoredObject = {
    metadata: {
        resourceId: string;
        version: number;
        ownerUserId: string;
        ownerUid: string;
        kind: string;
        mediaType: string;
        access: "private";
        status: "active";
        state: "ready";
        width: number;
        height: number;
        sizeBytes: number;
    };
    bytes: Uint8Array;
};

function createRepo(seed: Row[] = []) {
    const rows = [...seed];
    const repo: CompositionRepository = {
        list: async (uid) => rows.filter((row) => row.user_id === uid && row.status === "active"),
        get: async (uid, id) => rows.find((row) => row.id === id && row.user_id === uid && row.status === "active") ?? null,
        byRequest: async (uid, key) => rows.find((row) => row.user_id === uid && row.client_request_id === key) ?? null,
        insert: async (row) => {
            rows.push(row);
            return row;
        },
        update: async (uid, id, revision, patch) => {
            const row = rows.find((candidate) => candidate.id === id && candidate.user_id === uid && candidate.revision === revision && candidate.status === "active");
            if (!row) return null;
            Object.assign(row, patch);
            return row;
        },
    };
    return { repo, rows };
}

function createStorage(ownerUid: string) {
    const objects = new Map<string, StoredObject>();
    const writes: Array<{ id: string; kind: string; mediaType: string }> = [];
    const storage = {
        putWithId: async (id: string, input: { bytes: Uint8Array; kind: string; mediaType: string; access: "private" }) => {
            const metadata = {
                resourceId: id,
                version: 1,
                ownerUserId: ownerUid,
                ownerUid,
                kind: input.kind,
                mediaType: input.mediaType,
                access: input.access,
                status: "active" as const,
                state: "ready" as const,
                width: input.kind === "outfit_canvas" ? 1080 : input.kind === "outfit_cover" ? 540 : 64,
                height: input.kind === "outfit_canvas" ? 1350 : input.kind === "outfit_cover" ? 675 : 64,
                sizeBytes: input.bytes.length,
            };
            objects.set(id, { metadata, bytes: new Uint8Array(input.bytes) });
            writes.push({ id, kind: input.kind, mediaType: input.mediaType });
            return { persisted: true, mode: "real" as const, resource: metadata };
        },
        getMetadata: async (id: string) => {
            const stored = objects.get(id);
            if (!stored) throw Error("missing resource");
            return stored.metadata;
        },
        read: async (reference: { resourceId: string }) => {
            const stored = objects.get(reference.resourceId);
            if (!stored) throw Error("missing resource");
            return { bytes: new Uint8Array(stored.bytes) };
        },
    };
    return { storage: () => storage, objects, writes };
}

function emptySnapshot(backgroundPersistence: "none" | "unavailable" = "none"): Snapshot {
    return SnapshotSchema.parse({
        canvasWidth: 1080,
        canvasHeight: 1350,
        canvasSchemaVersion: 1,
        backgroundColor: "#FFFFFF",
        backgroundResourceId: null,
        backgroundPersistence,
        canvasConfig: { coordinateSystem: "logical-center", activeCanvasId: "canvas-1" },
        items: [],
        cover: { resourceId: null, mediaType: null, width: 1080, height: 1350, status: "unavailable" },
    });
}

function serviceFixture(seed: Row[] = []) {
    const ownerUid = "test-owner";
    const { repo, rows } = createRepo(seed);
    const stored = createStorage(ownerUid);
    const service = compositionMediaService({
        repo,
        storage: stored.storage as never,
        validateAssets: async () => undefined,
    });
    return { ownerUid, repo, rows, ...stored, service };
}

async function jpegBackground() {
    return new Uint8Array(await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 180, b: 160 } },
    }).jpeg().toBuffer());
}

function saveInput(background = false) {
    return {
        name: "测试搭配",
        snapshot: emptySnapshot(background ? "unavailable" : "none"),
        operationId: randomUUID(),
        clientRequestId: randomUUID(),
        compositionId: null,
        revision: null,
    };
}

const previewBytesV4 = new Uint8Array(await sharp({ create: {
    width: 1080, height: 1350, channels: 3, background: "#ffffff",
} }).png().toBuffer());

test("V4 saves an artwork without cover fields", async () => {
    const fixture = serviceFixture();
    const data = saveInput();
    delete data.snapshot.cover;
    const saved = await fixture.service.save(fixture.ownerUid, data, { preview: previewBytesV4 });
    assert.equal(saved.snapshot.media?.schemaVersion, 4);
    assert.equal(saved.snapshot.cover, undefined);
    assert.deepEqual(fixture.writes.map(w => w.kind), ["outfit_canvas"]);
    for (const role of ["cover", "background"] as const)
        await assert.rejects(() => fixture.service.read(fixture.ownerUid, saved.compositionId, role, saved.revision));
});

test("V4 optional background is stored privately and can be read with its original MIME type", async () => {
    const fixture = serviceFixture();
    const saved = await fixture.service.save(fixture.ownerUid, saveInput(true), {
        preview: previewBytesV4,
        background: { bytes: await jpegBackground(), mediaType: "image/jpeg" },
    });

    assert.equal(saved.snapshot.media?.schemaVersion, 4);
    assert.ok(saved.snapshot.media?.background);
    assert.equal(saved.snapshot.backgroundPersistence, "ready");
    assert.deepEqual(fixture.writes.map((write) => write.kind), ["outfit_canvas", "outfit_background"]);

    const loaded = await fixture.service.read(fixture.ownerUid, saved.compositionId, "background", saved.revision);
    assert.equal(loaded.mediaType, "image/jpeg");
    assert.ok(loaded.bytes.length > 0);
});

test("V1 historical cover and preview remain readable", async () => {
    const ownerUid = "test-owner";
    const coverId = randomUUID();
    const previewId = randomUUID();
    const operationId = randomUUID();
    const clientRequestId = randomUUID();
    const snapshot = SnapshotSchema.parse({
        canvasWidth: 1080,
        canvasHeight: 1350,
        canvasSchemaVersion: 1,
        backgroundColor: "#FFFFFF",
        backgroundResourceId: null,
        backgroundPersistence: "none",
        canvasConfig: { coordinateSystem: "logical-center", activeCanvasId: "canvas-1" },
        items: [],
        cover: { resourceId: coverId, version: 1, mediaType: "image/png", width: 540, height: 675, status: "ready" },
        media: {
            schemaVersion: 1,
            operationId,
            requestHash: "a".repeat(64),
            cover: { resourceId: coverId, version: 1 },
            preview: { resourceId: previewId, version: 1 },
        },
    });
    const row: Row = {
        id: randomUUID(),
        user_id: ownerUid,
        name: "历史作品",
        snapshot,
        cover_resource_id: coverId,
        canvas_schema_version: 1,
        revision: 3,
        status: "active",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        client_request_id: clientRequestId,
    };
    const fixture = serviceFixture([row]);
    const coverBytes = new Uint8Array([1, 2, 3]);
    const previewBytes = new Uint8Array([4, 5, 6]);
    fixture.objects.set(coverId, {
        metadata: { resourceId: coverId, version: 1, ownerUserId: ownerUid, ownerUid, kind: "outfit_cover", mediaType: "image/png", access: "private", status: "active", state: "ready", width: 540, height: 675, sizeBytes: coverBytes.length },
        bytes: coverBytes,
    });
    fixture.objects.set(previewId, {
        metadata: { resourceId: previewId, version: 1, ownerUserId: ownerUid, ownerUid, kind: "outfit_canvas", mediaType: "image/png", access: "private", status: "active", state: "ready", width: 1080, height: 1350, sizeBytes: previewBytes.length },
        bytes: previewBytes,
    });

    assert.deepEqual((await fixture.service.read(ownerUid, row.id, "cover", row.revision)).bytes, coverBytes);
    assert.deepEqual((await fixture.service.read(ownerUid, row.id, "preview", row.revision)).bytes, previewBytes);
    await assert.rejects(() => fixture.service.read(ownerUid, row.id, "background", row.revision));
    row.cover_resource_id = null;
    row.snapshot = SnapshotSchema.parse({ ...snapshot, cover: undefined, media: {
        schemaVersion: 2, operationId, requestHash: "b".repeat(64), cover: null,
        preview: { resourceId: previewId, version: 1 }, background: null, backgroundFit: "cover",
    } });
    assert.deepEqual((await fixture.service.read(ownerUid, row.id, "preview", row.revision)).bytes, previewBytes);
});

test("multipart requires artwork, accepts optional background and rejects cover or duplicate fields", async () => {
    const preview = new File([new Uint8Array([1, 2, 3])], "preview.png", { type: "image/png" });
    const form = new FormData();
    form.append("metadata", JSON.stringify({ test: true }));

    form.append("preview", preview);
    form.append("background", new File([new Uint8Array([4, 5])], "background.jpg", { type: "image/jpeg" }));

    const parsed = await parseMediaBody(new Request("http://localhost/api/compositions/save-with-media", { method: "POST", body: form }));
    assert.equal(parsed.images.preview.length, 3);
    assert.equal(parsed.images.background?.mediaType, "image/jpeg");
    assert.equal("cover" in parsed.images, false);

    const oldForm = new FormData();
    oldForm.append("metadata", JSON.stringify({ test: true }));
    oldForm.append("preview", preview);
    oldForm.append("cover", new File([new Uint8Array([1])], "cover.png", { type: "image/png" }));
    oldForm.append("background", preview);
    await assert.rejects(() => parseMediaBody(new Request("http://localhost", { method: "POST", body: oldForm })));
    oldForm.delete("cover");
    oldForm.append("preview", preview);
    await assert.rejects(() => parseMediaBody(new Request("http://localhost/api/compositions/save-with-media", { method: "POST", body: oldForm })));
});

test("V3 historical background-only snapshot remains valid without a preview", () => {
    const snapshot = SnapshotSchema.parse({ ...emptySnapshot(), backgroundPersistence: "ready", media: {
        schemaVersion: 3, operationId: randomUUID(), requestHash: "a".repeat(64),
        background: { resourceId: randomUUID(), version: 1 },
    } });
    assert.equal(snapshot.media?.schemaVersion, 3);
});
