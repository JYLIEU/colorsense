"use client";

import { Loader2, Paintbrush, RotateCcw, Scissors, Trash2 } from "lucide-react";
import {
  CLOTHING_MATERIALS_BY_THICKNESS,
  FIT_TYPES,
  FIT_TYPE_LABELS,
  PATTERN_TYPES,
  PATTERN_TYPE_LABELS,
  SEASON_TAGS,
  SEASON_TAG_LABELS,
  WARDROBE_CATEGORIES,
  WARDROBE_CATEGORY_LABELS,
  WARDROBE_THICKNESS,
  WARDROBE_THICKNESS_LABELS,
  isClothingCategory,
  nonClothingMaterials,
  thicknessOfMaterial,
  type FitType,
  type PatternType,
  type WardrobeCategory,
  type WardrobeSeasonTag,
} from "@/lib/wardrobe-types";
import type { DraftItem } from "./types";

// 棋盘格背景：让透明背景的 mask 在页面上可见（同 wardrobe/page.tsx）
const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0,0 8px,8px -8px,-8px 0",
};

interface ItemCardProps {
  item: DraftItem;
  index: number;
  onChange: (patch: Partial<DraftItem>) => void;
  onRemove: () => void;
  onRemask: () => void;
  onCropImage: () => void;
  /** 该卡是否正在上传 mask 文件（L4 等异步场景） */
  busy?: boolean;
  /** A07：服装类按需生成/重新生成完整平铺图（每件最多 3 次，拆分阶段零 API） */
  onRegenerate?: () => void;
  /** A05：「仍要添加」= 用户确认放行重复项，立即按当前属性强制提交该件 */
  onForceAdd?: () => void;
}

/** 季节多选：「四季通用」与具体季节互斥，同 wardrobe/page.tsx */
function toggleSeasonTag(
  prev: WardrobeSeasonTag[],
  value: WardrobeSeasonTag,
): WardrobeSeasonTag[] {
  if (value === "universal") {
    return prev.includes("universal") ? prev.filter((tag) => tag !== "universal") : ["universal"];
  }
  const rest = prev.filter((tag) => tag !== "universal");
  return rest.includes(value) ? rest.filter((tag) => tag !== value) : [...rest, value];
}

export function ItemCard({
  item,
  index,
  onChange,
  onRemove,
  onRemask,
  onCropImage,
  busy,
  onRegenerate,
  onForceAdd,
}: ItemCardProps) {
  const materialRequired = isClothingCategory(item.category as WardrobeCategory);
  const materialThickness = thicknessOfMaterial(item.material);
  // A07：flat API 每件最多 3 次（含首次生成）；按钮据此禁用并提示剩余次数
  const flatLeft = 3 - (item.flatRetries ?? 0);

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border bg-white/80 p-4 ${
        item.categoryHint ? "border-amber-200" : "border-indigo-100"
      }`}
    >
      <div className="flex gap-3">
        <div
          className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200"
          style={CHECKERBOARD_STYLE}
        >
          {/* Q3：预览即最终入库的样子——优先 AI 补全后再抠的透明底卡片，棋盘格透出透明底 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.flatCardPng ?? item.maskPng}
            alt={`单品 ${index + 1}`}
            className={`h-full w-full object-contain ${item.flatLoading ? "opacity-40" : ""}`}
          />
          {item.flatLoading && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          )}
          <span className="absolute left-1.5 top-1.5 rounded-full bg-slate-900/70 px-2 py-0.5 text-[11px] font-bold text-white">
            {index + 1}
          </span>
          {item.maskRatio <= 0 && (
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-rose-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
              未抠图·用的原图
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">名称</span>
            <input
              type="text"
              value={item.name}
              onChange={(event) => onChange({ name: event.target.value, nameTouched: true })}
              maxLength={40}
              placeholder="例如：米色针织开衫"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">
              类别
              {item.categoryHint && <span className="ml-1 font-normal text-rose-500">*</span>}
            </span>
            <select
              value={item.category}
              onChange={(event) => onChange({ category: event.target.value as WardrobeCategory | "" })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
            >
              <option value="">请选择类别</option>
              {WARDROBE_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {WARDROBE_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {item.categoryHint && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {item.categoryHint}
        </p>
      )}

      {/* A05：导入勾选只入心愿（V-A06）；默认入实体衣橱 */}
      <label className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3 py-2 text-xs font-semibold text-slate-700">
        <input
          type="checkbox"
          checked={item.toWishlist === true}
          onChange={(event) => onChange({ toWishlist: event.target.checked })}
          disabled={busy}
          className="h-4 w-4 accent-indigo-600"
        />
        存入心愿清单（我还没有这件）
      </label>

      {/* A05：重复合并提示内联展示：修正属性或「仍要添加」放行 */}
      {item.duplicateNames && item.duplicateNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>
            与已有单品重复：{item.duplicateNames.join("、")}。可修正主色/品类，或
          </span>
          <button
            type="button"
            onClick={() => onForceAdd?.()}
            disabled={busy}
            className="rounded-full border border-amber-300 bg-white px-3 py-0.5 font-semibold text-amber-700 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "提交中…" : "仍要添加"}
          </button>
        </div>
      )}

      {item.saveError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          保存失败：{item.saveError}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-600">
          版型<span className="ml-1 font-normal text-slate-400">AI 候选，可修正</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {FIT_TYPES.map((value) => {
            const active = item.fitType === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onChange({ fitType: active ? "" : value })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? "border-indigo-600 bg-indigo-600 font-semibold text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50"
                }`}
              >
                {FIT_TYPE_LABELS[value]}
              </button>
            );
          })}
          {item.fitType === "" && (
            <span className="inline-flex items-center rounded-full border border-dashed border-slate-200 px-3 py-1 text-xs text-slate-400">
              未识别
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-600">
          图案<span className="ml-1 font-normal text-slate-400">AI 候选，可修正</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PATTERN_TYPES.map((value) => {
            const active = item.patternType === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onChange({ patternType: active ? "" : value })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? "border-indigo-600 bg-indigo-600 font-semibold text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50"
                }`}
              >
                {PATTERN_TYPE_LABELS[value]}
              </button>
            );
          })}
          {item.patternType === "" && (
            <span className="inline-flex items-center rounded-full border border-dashed border-slate-200 px-3 py-1 text-xs text-slate-400">
              未识别
            </span>
          )}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-slate-600">品牌（不确定留空 = 未知）</span>
        <input
          type="text"
          value={item.brand}
          onChange={(event) => onChange({ brand: event.target.value })}
          maxLength={40}
          placeholder="例如：Uniqlo"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-600">主色</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={item.colorHex}
              onChange={(event) => onChange({ colorHex: event.target.value })}
              className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
              aria-label="主色"
            />
            <input
              type="text"
              value={item.colorHex}
              onChange={(event) => onChange({ colorHex: event.target.value })}
              maxLength={7}
              className="w-20 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs uppercase outline-none focus:border-indigo-400"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-600">辅色（可选）</span>
          {item.secondaryColorHex ? (
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={item.secondaryColorHex}
                onChange={(event) => onChange({ secondaryColorHex: event.target.value })}
                className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                aria-label="辅色"
              />
              <input
                type="text"
                value={item.secondaryColorHex}
                onChange={(event) => onChange({ secondaryColorHex: event.target.value })}
                maxLength={7}
                className="w-20 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs uppercase outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={() => onChange({ secondaryColorHex: "" })}
                aria-label="清除辅色"
                className="text-xs text-slate-400 underline hover:text-rose-500"
              >
                清除
              </button>
            </div>
          ) : (
            <span className="inline-flex h-9 items-center rounded-xl border border-dashed border-slate-200 px-3 text-xs text-slate-400">
              未识别
            </span>
          )}
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-600">
            材质
            {materialRequired && <span className="ml-0.5 font-normal text-rose-500">*</span>}
          </span>
          {materialRequired ? (
            <select
              value={item.material}
              onChange={(event) => onChange({ material: event.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-indigo-400"
            >
              <option value="" disabled>
                请选择
              </option>
              {WARDROBE_THICKNESS.map((thickness) => (
                <optgroup key={thickness} label={WARDROBE_THICKNESS_LABELS[thickness]}>
                  {CLOTHING_MATERIALS_BY_THICKNESS[thickness].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value="未知">未知</option>
            </select>
          ) : (
            <select
              value={item.material}
              onChange={(event) => onChange({ material: event.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-indigo-400"
            >
              <option value="">选填</option>
              {nonClothingMaterials(item.category).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
          {materialThickness && (
            <span className="text-[11px] text-slate-500">{`薄厚：${WARDROBE_THICKNESS_LABELS[materialThickness]}`}</span>
          )}
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-600">
          适穿天气<span className="ml-0.5 font-normal text-rose-500">*</span>
          <span className="ml-1 font-normal text-slate-400">可多选</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {SEASON_TAGS.map((value) => {
            const active = item.seasonTags.includes(value);
            return (
              <button
                key={value}
                type="button"
                onClick={() => onChange({ seasonTags: toggleSeasonTag(item.seasonTags, value) })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? "border-indigo-600 bg-indigo-600 font-semibold text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50"
                }`}
              >
                {SEASON_TAG_LABELS[value]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={busy || item.flatLoading || flatLeft <= 0}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/60 px-3 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {item.flatLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            {item.flatLoading
              ? "生成中…"
              : flatLeft <= 0
                ? "已生成 3 次"
                : item.flatImage
                  ? `AI 重新生成（还可 ${flatLeft} 次）`
                  : "AI 生成完整图"}
          </button>
        )}
        <button
          type="button"
          onClick={onRemask}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Paintbrush className="h-3.5 w-3.5" /> 修正抠图
        </button>
        <button
          type="button"
          onClick={onCropImage}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Scissors className="h-3.5 w-3.5" /> 裁剪图片
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} 删除
        </button>
      </div>
    </div>
  );
}
