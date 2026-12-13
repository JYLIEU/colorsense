"use client";

import { useEffect, useState } from "react";
import type { SavedComposition } from "@/lib/composition/persistence/contracts";
import { readCompositionPreview, readSavedCompositionBackground } from "@/lib/composition/persistence/media-client";
import { renderCompositionImages } from "@/lib/composition/persistence/render-image";
import { demoWardrobeProvider } from "@/lib/composition/demo-assets";
import { hydrateComposition } from "@/lib/composition/persistence/mapping";

export function SavedCompositionImages({ saved }: { saved: SavedComposition }) {
    const [image, setImage] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const historical = !saved.snapshot.media || saved.snapshot.media.schemaVersion === 3;

    useEffect(() => {
        const controller = new AbortController();
        let objectUrl: string | null = null;
        setImage(null);
        setFailed(false);

        async function load() {
            const { signal } = controller;
            let blob = await readCompositionPreview(saved, signal);
            if (!blob) {
                if (saved.snapshot.backgroundPersistence === "unavailable") throw Error("Missing background");
                const wardrobe = await demoWardrobeProvider.load(signal);
                const background = await readSavedCompositionBackground(saved);
                const restored = hydrateComposition(saved, wardrobe, {}, background);
                if (restored.issues.length || !saved.snapshot.items.some(item => item.visible)) throw Error("Missing assets");
                blob = (await renderCompositionImages(saved.snapshot, restored.wardrobe, signal, background)).preview;
            }
            if (signal.aborted) return;
            objectUrl = URL.createObjectURL(blob);
            const decoded = new Image();
            decoded.src = objectUrl;
            await decoded.decode();
            if (!signal.aborted) setImage(objectUrl);
        }
        void load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [saved]);

    return (
        <figure className="mx-auto mt-5 rounded-2xl bg-gradient-to-b from-blue-50 to-slate-50 p-3 text-center">
            {image ? (
                <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image} alt={saved.name + "的搭配作品"} className="mx-auto block max-h-[55dvh] w-full rounded-xl object-contain"
                        onError={() => { setImage(null); setFailed(true); }} />
                    {historical && <figcaption className="mt-2 text-xs text-slate-500">根据历史布局和现有素材重绘</figcaption>}
                </>
            ) : (
                <p role="status" className="px-4 py-8 text-sm text-slate-600">{failed
                    ? historical ? "这套历史搭配没有完整的成图或素材，可继续编辑查看保留的布局。" : "作品图片暂时无法读取，请刷新列表后重试。"
                    : "正在加载搭配作品…"}</p>
            )}
        </figure>
    );
}
