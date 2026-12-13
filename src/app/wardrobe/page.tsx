"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, PenLine, Shirt, Sparkles, Trash2, Upload } from "lucide-react";
import { buildCreateHref } from "@/lib/create-workbench";
import { Navbar } from "@/components/Navbar";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { FooterGradient } from "@/components/home/FooterGradient";
import { getAuthToken } from "@/lib/client/api";
import { OutfitInspirationForm } from "@/components/outfit/OutfitInspirationForm";
import { ImportPanel } from "@/components/wardrobe/import/ImportPanel";
import { ItemPatchModal } from "@/components/wardrobe/ItemPatchModal";
import { ItemEditModal } from "@/components/wardrobe/ItemEditModal";
import { WishlistConfirmModal } from "@/components/wardrobe/WishlistConfirmModal";
import { useAuth } from "@/lib/useAuth";
import {
  SEASON_TAGS,
  SEASON_TAG_LABELS,
  WARDROBE_CATEGORIES,
  WARDROBE_CATEGORY_LABELS,
  WARDROBE_OWNERSHIP_LABELS,
  WARDROBE_SCOPES,
  WARDROBE_THICKNESS_LABELS,
  isClothingCategory,
  thicknessOfMaterial,
  type WardrobeCategory,
  type WardrobeItem,
  type WardrobeScope,
  type WardrobeSeasonTag,
} from "@/lib/wardrobe-types";

type CategoryFilter = WardrobeCategory | "all";

// 卡片上的适穿天气短文案：适穿 春 / 夏 / 秋 / 冬 / 四季
const WEARABLE_SEASON_SHORT: Record<WardrobeSeasonTag, string> = {
  spring: "春",
  summer: "夏",
  autumn: "秋",
  winter: "冬",
  universal: "四季",
};

// 色系（由 colorHex 实时计算）的短标签，用于色系筛选与卡片/分组文案
const COLOR_SEASON_LABELS: Record<string, string> = {
  spring: "春型",
  summer: "夏型",
  autumn: "秋型",
  winter: "冬型",
  universal: "通用",
};

interface ListPayload {
  success?: boolean;
  items?: WardrobeItem[];
  error?: string;
}

function isValidSeasonKey(value: string): value is WardrobeSeasonTag {
  return (SEASON_TAGS as readonly string[]).includes(value);
}

export default function WardrobePage() {
  const { currentUser } = useAuth();

  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<"skin" | "category" | "color">("skin");
  // 色系：color_season 已落库，直接从单品字段派生，不再逐条调推理服务
  const colorSeasons = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of items) {
      const season = item.colorSeason;
      if (season) map[item.id] = season;
    }
    return map;
  }, [items]);
  const [patchItem, setPatchItem] = useState<WardrobeItem | null>(null);
  const [editItem, setEditItem] = useState<WardrobeItem | null>(null);
  // 确认拥有弹窗：心愿条目转入实体衣橱（可换实际照片 + 修正属性）
  const [confirmItem, setConfirmItem] = useState<WardrobeItem | null>(null);
  // 拥有状态筛选（全部/已拥有/心愿清单，D 契约三态）：切换即按 scope 重新请求
  const [ownershipFilter, setOwnershipFilter] = useState<WardrobeScope>("all");
  const [activeTab, setActiveTab] = useState<"closet" | "inspire">("closet");
  // 导入面板：与首页合并，展开即进入导入流程（穿搭照拆解 / 单件抠图）
  const [importOpen, setImportOpen] = useState(false);
  const [userSeason, setUserSeason] = useState("");

  const accountName = currentUser?.displayName?.trim() || currentUser?.email || "ColorSense 用户";

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (filter !== "all" && item.category !== filter) return false;
        if (seasonFilter !== "all" && colorSeasons[item.id] !== seasonFilter) return false;
        return true;
      }),
    [items, filter, seasonFilter, colorSeasons],
  );

  const groupedItems = useMemo(() => {
    if (groupBy === "category") {
      return WARDROBE_CATEGORIES.map((value) => ({
        title: WARDROBE_CATEGORY_LABELS[value],
        items: filteredItems.filter((item) => item.category === value),
      })).filter((group) => group.items.length > 0);
    }

    if (groupBy === "color") {
      return SEASON_TAGS.map((value) => ({
        title: `${COLOR_SEASON_LABELS[value]}色系`,
        items: filteredItems.filter((item) => colorSeasons[item.id] === value),
      })).filter((group) => group.items.length > 0);
    }

    // 衬肤色（默认）：未完成色彩诊断时不分组，平铺展示
    if (!userSeason || !isValidSeasonKey(userSeason)) {
      return [{ title: "", items: filteredItems }];
    }

    const fit: WardrobeItem[] = [];
    const neutral: WardrobeItem[] = [];
    const others: WardrobeItem[] = [];
    for (const item of filteredItems) {
      const colorSeason = colorSeasons[item.id] ?? "";
      if (colorSeason === "universal") {
        neutral.push(item);
      } else if (colorSeason === userSeason) {
        fit.push(item);
      } else {
        others.push(item);
      }
    }

    return [
      { title: `适合你的季型（${SEASON_TAG_LABELS[userSeason]}）`, items: fit },
      { title: "通用百搭", items: neutral },
      { title: "其他季型", items: others },
    ].filter((group) => group.items.length > 0);
  }, [filteredItems, groupBy, colorSeasons, userSeason]);

  async function loadItems() {
    setLoading(true);
    setError("");
    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/wardrobe?scope=${ownershipFilter}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await response.json()) as ListPayload;
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "读取衣橱失败，请稍后重试。");
      }
      setItems(payload.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取衣橱失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownershipFilter]);

  // 读取用户最新一次色彩诊断的季型，用于衣橱分组（无诊断则不分组）
  useEffect(() => {
    let active = true;

    async function loadUserSeason() {
      try {
        const token = await getAuthToken();
        const response = await fetch("/api/user-profile/latest-diagnosis", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await response.json()) as { success?: boolean; diagnosis?: { seasonType?: string } | null };
        if (active && payload.success) {
          setUserSeason(payload.diagnosis?.seasonType ?? "");
        }
      } catch {
        // 读取失败不影响衣橱基础功能
      }
    }

    void loadUserSeason();

    return () => {
      active = false;
    };
  }, []);

  async function handleDelete(id: string, ownership?: "owned" | "wished") {
    if (!window.confirm(ownership === "wished" ? "确定要从心愿单移除这件单品吗？" : "确定要删除这件衣物吗？")) {
      return;
    }
    setError("");
    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/wardrobe/${ownership === "wished" ? `wishlist/${id}` : id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? "删除失败，请稍后重试。");
      }
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败，请稍后重试。");
    }
  }

  const filterOptions: { value: CategoryFilter; label: string }[] = [
    { value: "all", label: "全部" },
    ...WARDROBE_CATEGORIES.map((value) => ({ value, label: WARDROBE_CATEGORY_LABELS[value] })),
  ];

  const seasonFilterOptions: { value: string; label: string }[] = [
    { value: "all", label: "全部" },
    ...SEASON_TAGS.map((value) => ({ value, label: COLOR_SEASON_LABELS[value] })),
  ];

  const groupByOptions: { value: typeof groupBy; label: string }[] = [
    { value: "skin", label: "衬肤色" },
    { value: "category", label: "按类型" },
    { value: "color", label: "按色系" },
  ];

  return (
    <ProtectedRoute>
      <main className="home-dashboard-shell min-h-screen text-[#181698]">
        <Navbar />
        <section className="mx-auto max-w-5xl px-6 py-8">
          <div className="flex flex-col gap-5 glass-card-strong rounded-[20px] p-5 md:p-7">
            <header>
              <p className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-700">
                <Shirt className="h-4 w-4" aria-hidden="true" />
                个人衣橱
              </p>
              <h1 className="mt-3 break-all text-3xl font-bold text-slate-950">{accountName} 的衣橱</h1>
              <p className="mt-2 text-sm text-slate-600">
                上传<b className="font-semibold text-indigo-600">穿搭照</b>自动拆解成多件单品，
                或上传<b className="font-semibold text-indigo-600">单件平铺/挂拍图</b>自动抠图去背景；
                逐件确认名称、品类、颜色与材质后统一入库。
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={buildCreateHref({ source: "wardrobe", mode: "manual" })}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />用衣橱去创作
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    // 导入面板挂在「我的衣物」标签下，展开时确保切回该标签
                    setActiveTab("closet");
                    setImportOpen((prev) => !prev);
                  }}
                  aria-expanded={importOpen}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {importOpen ? "收起导入" : "导入单品"}
                </button>
              </div>
            </header>

            {/* --- 双标签切换 --- */}
            <div className="flex gap-2 rounded-2xl bg-indigo-50/60 p-1.5" role="tablist">
              {([
                { key: "closet", label: "我的衣物", icon: Shirt },
                { key: "inspire", label: "穿搭灵感", icon: Sparkles },
              ] as const).map((tab) => {
                const active = activeTab === tab.key;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${
                      active ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-indigo-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeTab === "closet" && (
              <>
                {importOpen && (
                  <ImportPanel
                    onSaved={() => void loadItems()}
                    onClose={() => {
                      setImportOpen(false);
                      void loadItems();
                    }}
                  />
                )}

                {error && (
                  <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
                )}

                {/* --- 筛选与分组 --- */}
                <div className="flex flex-col gap-3">
                  {/* 拥有状态筛选（全部/已拥有/心愿清单，D 契约三态） */}
                  <div className="flex w-fit gap-1 rounded-full bg-rose-50/60 p-1">
                    {WARDROBE_SCOPES.map((value) => {
                      const active = ownershipFilter === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setOwnershipFilter(value)}
                          aria-pressed={active}
                          className={`rounded-full px-4 py-1 text-xs font-semibold transition ${
                            active ? "bg-white text-rose-700 shadow-sm" : "text-slate-500 hover:text-rose-700"
                          }`}
                        >
                          {value === "all" ? "全部" : WARDROBE_OWNERSHIP_LABELS[value]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {filterOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFilter(option.value)}
                        className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                          filter === option.value
                            ? "bg-indigo-600 text-white"
                            : "border border-indigo-100 bg-white/70 text-indigo-700 hover:bg-indigo-50"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">色系</span>
                    {seasonFilterOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setSeasonFilter(option.value)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          seasonFilter === option.value
                            ? "bg-violet-600 text-white"
                            : "border border-violet-100 bg-white/70 text-violet-700 hover:bg-violet-50"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-full bg-indigo-50/60 p-1">
                    {groupByOptions.map((option) => {
                      const active = groupBy === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setGroupBy(option.value)}
                          aria-pressed={active}
                          className={`rounded-full px-4 py-1 text-xs font-semibold transition ${
                            active ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-indigo-700"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* --- 季型分组提示 --- */}
                {!loading && items.length > 0 && !userSeason && groupBy === "skin" && (
                  <p className="rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-sm text-indigo-700">
                    完成一次 AI 色彩诊断后，衣橱将按「适合你的季型」智能分组。
                    <Link href="/upload" className="ml-1 font-semibold underline underline-offset-2">
                      前往诊断
                    </Link>
                  </p>
                )}

                {/* --- 衣物网格（按所选方式分组） --- */}
                {loading ? (
                  <div className="flex items-center justify-center py-12 text-slate-400">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-indigo-200 bg-white/50 px-6 py-12 text-center text-sm text-slate-500">
                    <p>
                      {items.length === 0
                        ? ownershipFilter === "wished"
                          ? "心愿清单还是空的，把喜欢的单品先加入心愿吧。"
                          : ownershipFilter === "all"
                            ? "衣橱还是空的，导入第一件衣物，或先把喜欢的单品加入心愿。"
                            : "衣橱还是空的，导入第一件衣物吧。"
                        : "没有符合条件的衣物。"}
                    </p>
                    {items.length === 0 && (
                      <div className="mt-4 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setImportOpen(true)}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                        >
                          导入单品
                        </button>
                        <Link
                          href={buildCreateHref({ source: "wardrobe", mode: "manual" })}
                          className="rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          使用虚拟方案
                        </Link>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-6">
                    {groupedItems.map((group) => (
                      <div key={group.title || "all"} className="flex flex-col gap-3">
                        {group.title && (
                          <h2 className="flex items-baseline gap-2 text-base font-bold text-slate-950">
                            {group.title}
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                              {group.items.length} 件
                            </span>
                          </h2>
                        )}
                        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                          {group.items.map((item) => {
                            const colorSeason = colorSeasons[item.id] ?? "";
                            const thickness = thicknessOfMaterial(item.material ?? "");
                            const needsPatch = isClothingCategory(item.category) && !(item.material ?? "");
                            const wished = item.ownership === "wished";
                            return (
                              <div
                                key={item.id}
                                className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-indigo-100 bg-white/80"
                              >
                                <div className="relative aspect-square overflow-hidden bg-white">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img loading="lazy" src={item.imageUrl} alt={item.name} className="h-full w-full object-contain" />
                                  {wished && (
                                    <span className="absolute left-2 top-2 inline-flex items-center rounded-full bg-rose-500/90 px-2 py-0.5 text-[11px] font-bold text-white shadow">
                                      心愿
                                    </span>
                                  )}
                                  <div className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition group-hover:opacity-100">
                                    <button
                                      type="button"
                                      onClick={() => setEditItem(item)}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-indigo-600 shadow transition hover:bg-white"
                                      aria-label="编辑"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(item.id, item.ownership)}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-rose-600 shadow transition hover:bg-white"
                                      aria-label="删除"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                                <div className="flex flex-col gap-1.5 p-3">
                                  <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                                      {WARDROBE_CATEGORY_LABELS[item.category]}
                                    </span>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                                      {`适穿 ${item.seasonTag.map((tag) => WEARABLE_SEASON_SHORT[tag]).join("/")}`}
                                    </span>
                                    {colorSeason && (
                                      <span className="rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700">
                                        {`${COLOR_SEASON_LABELS[colorSeason]}色系`}
                                      </span>
                                    )}
                                    {thickness && (
                                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                                        {WARDROBE_THICKNESS_LABELS[thickness]}
                                      </span>
                                    )}
                                    {needsPatch && !wished && (
                                      <button
                                        type="button"
                                        onClick={() => setPatchItem(item)}
                                        className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 transition hover:bg-amber-200"
                                      >
                                        待补录
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="inline-block h-4 w-4 rounded-full border border-slate-200"
                                      style={{ backgroundColor: item.colorHex }}
                                      aria-hidden="true"
                                    />
                                    <span className="text-[11px] font-mono uppercase text-slate-500">{item.colorHex}</span>
                                  </div>
                                  {wished ? (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmItem(item)}
                                      className="mt-1 inline-flex items-center justify-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
                                    >
                                      确认拥有 · 转入衣橱
                                    </button>
                                  ) : (
                                    <Link
                                      href={buildCreateHref({ source: "wardrobe", mode: "manual", itemId: item.id })}
                                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                                    >
                                      <PenLine className="h-3 w-3" aria-hidden="true" />用于创作
                                    </Link>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {patchItem && (
              <ItemPatchModal
                item={patchItem}
                onClose={() => setPatchItem(null)}
                onSaved={() => {
                  setPatchItem(null);
                  void loadItems();
                }}
              />
            )}

            {editItem && (
              <ItemEditModal
                item={editItem}
                wishlist={editItem.ownership === "wished"}
                onClose={() => setEditItem(null)}
                onSaved={() => {
                  setEditItem(null);
                  void loadItems();
                }}
              />
            )}

            {confirmItem && (
              <WishlistConfirmModal
                item={confirmItem}
                onClose={() => setConfirmItem(null)}
                onSaved={() => {
                  setConfirmItem(null);
                  void loadItems();
                }}
              />
            )}

            {activeTab === "inspire" && <OutfitInspirationForm />}
          </div>
        </section>
        <FooterGradient />
      </main>
    </ProtectedRoute>
  );
}
