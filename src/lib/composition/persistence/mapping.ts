import { CANVAS } from "../selection";
import type { EditorDocument } from "../editor";
import type { WardrobeSnapshot } from "../demo-assets";
import { SnapshotSchema, SavedCompositionSchema, type SavedComposition } from "./contracts";
export function snapshotForSave(document: EditorDocument, wardrobe: WardrobeSnapshot) {
    const canvas = document.canvases['canvas-1'];
    return SnapshotSchema.parse({ canvasWidth: CANVAS.width, canvasHeight: CANVAS.height, canvasSchemaVersion: canvas.canvasVersion,
        backgroundColor: canvas.backgroundColor, backgroundResourceId: null, backgroundPersistence: canvas.backgroundImagePreview ? "unavailable" : "none",
        canvasConfig: { coordinateSystem: "logical-center", activeCanvasId: "canvas-1" },
        items: canvas.items.map(item => { const asset = wardrobe.assets.find(a => a.itemId === item.itemId); if (!asset)
            throw Error("单品资料缺失，无法保存引用"); return { ...item, slot: item.category, name: asset.name, source: wardrobe.mode === "demo" ? "demo" : "wardrobe", sourceOwnerUserId: asset.ownerUserId }; }),
    });
}
export type AssetAvailability = "available" | "not_found" | "forbidden" | "expired" | "integration_unavailable" | "network_error";
export function hydrateComposition(value: SavedComposition, wardrobe: WardrobeSnapshot, resolution: Readonly<Record<string, AssetAvailability>> = {}, backgroundFile: File | null = null) {
    const saved = SavedCompositionSchema.parse(value), issues: Array<{
        itemId: string;
        status: AssetAvailability;
    }> = [];
    const visuals = { ...wardrobe.visuals };
    const assets = saved.snapshot.items.map(item => {
        const asset = wardrobe.assets.find(a => a.itemId === item.itemId);
        const projected: AssetAvailability = (item.source !== "demo" ? "integration_unavailable" : !asset ? "not_found" : asset.status === "revoked" ? "forbidden" : asset.status === "expired" ? "expired" : asset.status === "deleted" ? "not_found" : asset.resourceId !== item.resourceId ? "integration_unavailable" : "available");
        const status = resolution[item.itemId] && resolution[item.itemId] !== "available" ? resolution[item.itemId] : projected;
        if (status !== "available") {
            issues.push({ itemId: item.itemId, status });
            if (item.resourceId)
                delete visuals[item.resourceId];
            return { itemId: item.itemId, ownerUserId: wardrobe.ownerUserId, name: item.name, category: item.category, resourceId: item.resourceId, ownership: item.ownership, status: "deleted" as const };
        }
        return asset!;
    });
    const document: EditorDocument = { compositionId: saved.compositionId, canvases: { 'canvas-1': {
                canvasVersion: saved.snapshot.canvasSchemaVersion, backgroundColor: saved.snapshot.backgroundColor, backgroundResourceId: null, backgroundImagePreview: backgroundFile,
                items: saved.snapshot.items.map(({ itemId, category, resourceId, x, y, width, height, scale, rotation, zIndex, visible, locked, ownership }) => ({ itemId, category, resourceId, x, y, width, height, scale, rotation, zIndex, visible, locked, ownership })),
            } } };
    return { document, wardrobe: { ...wardrobe, assets: [...wardrobe.assets.filter(a => !assets.some(b => b.itemId === a.itemId)), ...assets], visuals }, issues };
}
/** 保留当前内存中的背景File作为编辑基线；服务端持久化的是独立私有资源引用。 */
export function savedBaseline(document: EditorDocument, compositionId: string): EditorDocument {
    return { ...document, compositionId };
}
