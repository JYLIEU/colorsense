
"use client";

import Link from "next/link";
import {
    useCallback,
    useEffect,
    useState,
} from "react";
import {
    ArrowLeft,
    Eye,
    RefreshCw,
    Shirt,
    X,
} from "lucide-react";

import { useAuth } from "@/lib/useAuth";
import { SavedCompositionImages } from "./SavedCompositionImages";
import { Navbar } from "@/components/Navbar";
import { listSaved } from "@/lib/composition/persistence/client";
import type { SavedComposition } from "@/lib/composition/persistence/contracts";


function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "时间未知";
    }

    return new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).format(date);
}

function CompositionCard({
    saved,
    onPreview,
}: {
    saved: SavedComposition;
    onPreview: (saved: SavedComposition) => void;
}) {
    const itemCount = saved.snapshot.items.filter(
        (item) => item.visible,
    ).length;

    return (
        <article className="group overflow-hidden rounded-2xl border border-[#e8eef5] bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
            <div className="mt-3 min-w-0">
                <h3
                    className="truncate text-sm font-semibold text-[#344761]"
                    title={saved.name}
                >
                    {saved.name}
                </h3>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>{itemCount} 件单品</span>
                    <span>版本 {saved.revision}</span>
                </div>

                <p className="mt-2 text-[11px] text-slate-400">
                    创建于 {formatDate(saved.createdAt)}<br />修改于 {formatDate(saved.updatedAt)}
                </p>

                <Link href={`/studio?open=${saved.compositionId}`} className="mt-3 flex min-h-10 items-center justify-center rounded-xl bg-blue-600 text-sm text-white">继续编辑</Link>
                <button
                    type="button"
                    onClick={() => onPreview(saved)}
                    className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl bg-[#edf4ff] px-3 text-xs font-medium text-[#527fbd] transition hover:bg-[#e1edff]"
                >
                    <Eye className="h-3.5 w-3.5" />
                    查看详情
                </button>
            </div>
        </article>
    );
}

export function CompositionLibrary() {
    const { currentUser } = useAuth();
    return <UserLibrary key={currentUser?.uid} />;
}

function UserLibrary() {
    const [records, setRecords] = useState<SavedComposition[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] =
        useState<SavedComposition | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const data = await listSaved();
            setRecords(data);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "暂时无法读取作品，请稍后重试。",
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (!selected) return;

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setSelected(null);
            }
        }

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [selected]);

    return (
        <main className="home-dashboard-shell min-h-screen text-[var(--color-primary-deep)]">
            <Navbar />

            <div className="mx-auto max-w-[1320px] px-4 pb-16 pt-8 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/studio"
                            className="inline-flex items-center gap-2 text-xs text-slate-500 transition hover:text-[#578af4]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            返回搭配创作
                        </Link>

                        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[#30445f]">
                            我的搭配
                        </h1>

                        <p className="mt-2 text-sm text-slate-500">
                            显示最近保存的 100 套搭配。
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void refresh()}
                            disabled={loading}
                            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#e4ebf3] bg-white px-4 text-sm text-slate-600 transition hover:bg-[#f5f8fc] disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`h-4 w-4 ${
                                    loading ? "animate-spin" : ""
                                }`}
                            />
                            刷新
                        </button>

                        <Link
                            href="/studio"
                            className="inline-flex min-h-10 items-center rounded-full bg-[var(--color-primary)] px-5 text-sm text-white transition hover:opacity-90"
                        >
                            开始创作
                        </Link>
                    </div>
                </div>

                <div className="mt-8">
                    {loading ? (
                        <div
                            role="status"
                            className="flex min-h-[320px] items-center justify-center rounded-3xl bg-white text-sm text-slate-400"
                        >
                            正在加载搭配…
                        </div>
                    ) : error ? (
                        <section
                            role="alert"
                            className="rounded-3xl bg-white px-6 py-16 text-center"
                        >
                            <h2 className="font-medium text-[#344761]">
                                暂时无法读取作品
                            </h2>

                            <p className="mt-3 text-sm text-slate-500">
                                {error}
                            </p>

                            <button
                                type="button"
                                onClick={() => void refresh()}
                                className="mt-5 rounded-full bg-[var(--color-primary)] px-5 py-2 text-sm text-white"
                            >
                                重新加载
                            </button>
                        </section>
                    ) : records.length === 0 ? (
                        <section className="rounded-3xl bg-white px-6 py-20 text-center shadow-sm">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#edf4ff]">
                                <Shirt className="h-7 w-7 text-[#7298cc]" />
                            </div>

                            <h2 className="mt-5 text-lg font-semibold text-[#344761]">
                                还没有保存的搭配
                            </h2>

                            <p className="mt-2 text-sm text-slate-500">
                                去创作工作台组合你的第一套搭配吧。
                            </p>

                            <Link
                                href="/studio"
                                className="mt-6 inline-flex rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm text-white"
                            >
                                开始搭配
                            </Link>
                        </section>
                    ) : (
                        <>
                            <div className="mb-5 flex items-center justify-between">
                                <p className="text-sm text-slate-500">
                                    共 {records.length} 套搭配
                                </p>
                                <p className="text-xs text-slate-400">
                                    显示最近保存的作品
                                </p>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {records.map((saved) => (
                                    <CompositionCard
                                        key={saved.compositionId}
                                        saved={saved}
                                        onPreview={setSelected}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {selected && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setSelected(null);
                        }
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="composition-preview-title"
                        className="my-auto max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7"
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <h2
                                    id="composition-preview-title"
                                    className="truncate text-xl font-semibold text-[#344761]"
                                >
                                    {selected.name}
                                </h2>

                                <p className="mt-2 text-xs text-slate-500">
                                    {selected.snapshot.items.filter(
                                        (item) => item.visible,
                                    ).length} 件单品 · 创建于 {formatDate(selected.createdAt)} · 修改于
                                    {formatDate(selected.updatedAt)}
                                </p>
                            </div>

                            <button
                                type="button"
                                aria-label="关闭详情"
                                onClick={() => setSelected(null)}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <SavedCompositionImages key={selected.compositionId + ":" + selected.revision} saved={selected} />
                        <div className="mt-5 flex flex-wrap gap-2">
                            {selected.snapshot.items
                                .filter((item) => item.visible)
                                .map((item) => (
                                    <span
                                        key={item.itemId}
                                        className="rounded-full bg-[#f0f5fb] px-3 py-2 text-xs text-slate-600"
                                    >
                                        {item.name}
                                    </span>
                                ))}
                        </div>

                        <div className="mt-7 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setSelected(null)}
                                className="rounded-full bg-slate-100 px-6 py-2.5 text-sm text-slate-600 hover:bg-slate-200"
                            >
                                关闭详情
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
