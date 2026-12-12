"use client";

import { useState, type ChangeEvent } from "react";
import { Loader2, Upload } from "lucide-react";
import { getAuthToken } from "@/lib/client/api";
import {
  CLOTHING_MATERIALS_BY_THICKNESS,
  SEASON_TAGS,
  SEASON_TAG_LABELS,
  WARDROBE_CATEGORIES,
  WARDROBE_CATEGORY_LABELS,
  WARDROBE_THICKNESS,
  WARDROBE_THICKNESS_LABELS,
  isClothingCategory,
  nonClothingMaterials,
  thicknessOfMaterial,
  type WardrobeCategory,
  type WardrobeItem,
} from "@/lib/wardrobe-types";

interface WishlistConfirmModalProps {
  item: WardrobeItem;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * 确认拥有：心愿条目转入实体衣橱。
 * 可上传实际照片替换心愿图（新图先经 /api/wardrobe/upload），
 * 可修正名称/品类/主色/适穿天气/材质/场合后调 confirm 接口。
 */
export function WishlistConfirmModal({ item, onClose, onSaved }: WishlistConfirmModalProps) {
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState<WardrobeCategory>(item.category);
  const [colorHex, setColorHex] = useState(item.colorHex);
  const [seasonTags, setSeasonTags] = useState<string[]>(item.seasonTag ?? []);
  const [material, setMaterial] = useState(item.material ?? "");
  const [occasionsText, setOccasionsText] = useState((item.occasions ?? []).join("、"));
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  const clothing = isClothingCategory(category);
  const materialThickness = thicknessOfMaterial(material);

  /** 适穿天气多选切换：「四季通用」与具体季节互斥。 */
  function toggleSeasonTag(value: string) {
    setSeasonTags((prev) => {
      if (value === "universal") {
        return prev.includes("universal") ? prev.filter((tag) => tag !== "universal") : ["universal"];
      }
      const rest = prev.filter((tag) => tag !== "universal");
      return rest.includes(value) ? rest.filter((tag) => tag !== value) : [...rest, value];
    });
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    setError("");
    if (!picked) {
      setPhotoFile(null);
      setPhotoPreview("");
      return;
    }
    if (!picked.type.startsWith("image/")) {
      setError("请选择图片文件。");
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(picked);
    setPhotoPreview(URL.createObjectURL(picked));
  }

  async function handleConfirm() {
    setError("");
    setWarning("");
    if (!name.trim()) {
      setError("请填写衣物名称。");
      return;
    }
    if (seasonTags.length === 0) {
      setError("请选择适穿天气（可多选）。");
      return;
    }
    if (clothing && !material) {
      setError("服装类请选择材质。");
      return;
    }

    setSaving(true);
    try {
      const token = await getAuthToken();

      // 换实际照片：先走现有上传接口拿 URL（不上传则沿用心愿图）
      let imageUrl: string | undefined;
      if (photoFile) {
        const uploadForm = new FormData();
        uploadForm.append("file", photoFile);
        const uploadResponse = await fetch("/api/wardrobe/upload", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: uploadForm,
        });
        const uploadPayload = (await uploadResponse.json()) as { success?: boolean; url?: string; error?: string };
        if (!uploadResponse.ok || !uploadPayload.success || !uploadPayload.url) {
          throw new Error(uploadPayload.error ?? "图片上传失败，请稍后重试。");
        }
        imageUrl = uploadPayload.url;
      }

      // 只发送与心愿条目不同的字段作为覆盖项
      const newOccasions = occasionsText
        .split(/[，,、\s]+/)
        .map((part) => part.trim())
        .filter(Boolean);
      const overrides: Record<string, unknown> = {};
      if (name.trim() !== item.name) overrides.name = name.trim();
      if (category !== item.category) overrides.category = category;
      if (colorHex !== item.colorHex) overrides.colorHex = colorHex;
      if (seasonTags.join(",") !== (item.seasonTag ?? []).join(",")) overrides.seasonTag = seasonTags;
      if (material !== (item.material ?? "")) overrides.material = material;
      if (newOccasions.join(",") !== (item.occasions ?? []).join(",")) overrides.occasions = newOccasions;
      if (imageUrl) overrides.imageUrl = imageUrl;

      const response = await fetch(`/api/wardrobe/wishlist/${item.id}/confirm`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(overrides),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string; message?: string };
      if (!response.ok || !payload.success) {
        // 跨表移动不一致：实体已入库但心愿条目移除失败，提示用户检查后手动移除
        if (payload.error === "CONFIRM_INCONSISTENT") {
          setWarning(payload.message ?? "已转入实体衣橱，但心愿单移除失败，请检查后在心愿单手动移除该条目。");
          return;
        }
        throw new Error(payload.error ?? "确认失败，请稍后重试。");
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "确认失败，请稍后重试。");
    } finally {
      if (!warning) setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={warning ? undefined : onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-indigo-100 bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 bg-gradient-to-r from-indigo-50 to-white px-5 py-4">
          <h2 className="text-lg font-bold text-slate-950">确认拥有 · 转入实体衣橱</h2>
          <p className="mt-1 truncate text-sm text-slate-500">{item.name}</p>
        </div>

        <div className="grid gap-4 p-5">
          {/* 换实际照片（可选） */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-600">实际照片（可选，替换心愿图）</span>
            <div className="flex items-center gap-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-indigo-200 bg-white">
                {photoPreview || item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoPreview || item.imageUrl} alt="单品预览" className="h-full w-full object-contain" />
                ) : null}
              </div>
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                选择照片
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                  disabled={saving || !!warning}
                />
              </label>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">
              名称<span className="ml-0.5 font-normal text-rose-500">*</span>
            </span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="如：白色牛津纺衬衫"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
              disabled={saving || !!warning}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">品类</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as WardrobeCategory)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
              disabled={saving || !!warning}
            >
              {WARDROBE_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {WARDROBE_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">主色</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colorHex}
                onChange={(event) => setColorHex(event.target.value)}
                className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                disabled={saving || !!warning}
                aria-label="选择主色"
              />
              <input
                type="text"
                value={colorHex}
                onChange={(event) => setColorHex(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-indigo-400"
                disabled={saving || !!warning}
              />
            </div>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-600">
              适穿天气<span className="ml-1 font-normal text-slate-400">可多选</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {SEASON_TAGS.map((value) => {
                const active = seasonTags.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => toggleSeasonTag(value)}
                    disabled={saving || !!warning}
                    className={`rounded-full border px-4 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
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

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">
              材质
              {clothing && <span className="ml-0.5 font-normal text-rose-500">*</span>}
            </span>
            {clothing ? (
              <select
                value={material}
                onChange={(event) => setMaterial(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
                disabled={saving || !!warning}
              >
                <option value="" disabled>
                  请选择材质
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
              </select>
            ) : (
              <select
                value={material}
                onChange={(event) => setMaterial(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
                disabled={saving || !!warning}
              >
                <option value="">选填（不映射薄厚）</option>
                {nonClothingMaterials(category).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
            {materialThickness && (
              <span className="text-xs text-slate-500">{`薄厚：${WARDROBE_THICKNESS_LABELS[materialThickness]}`}</span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">穿着场合（选填）</span>
            <input
              type="text"
              value={occasionsText}
              onChange={(event) => setOccasionsText(event.target.value)}
              placeholder="如：日常、通勤、约会（可逗号/顿号分隔）"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
              disabled={saving || !!warning}
            />
          </label>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
          )}
          {warning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {warning}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={warning ? onSaved : onClose}
              disabled={saving}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {warning ? "知道了" : "取消"}
            </button>
            {!warning && (
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> 转入中…
                  </>
                ) : (
                  "确认拥有"
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
