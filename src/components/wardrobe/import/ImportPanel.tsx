"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ImageIcon,
  Loader2,
  RotateCcw,
  Shirt,
  Upload,
  Users,
  X,
} from "lucide-react";
import { getAuthToken } from "@/lib/client/api";
import { segmentClothImage } from "@/lib/client/wardrobe-segment";
import { ImageCropperModal } from "@/components/wardrobe/ImageCropperModal";
import { PersonPicker } from "@/components/wardrobe/import/PersonPicker";
import { ItemCard } from "@/components/wardrobe/import/ItemCard";
import { MaskBrushModal } from "@/components/wardrobe/import/MaskBrushModal";
import {
  dataUriToFile,
  fileToDataUri,
  type DraftItem,
  type ParseItem,
  type ParseResponse,
} from "@/components/wardrobe/import/types";
import {
  WARDROBE_CATEGORY_LABELS,
  SEASON_TAGS,
  WARDROBE_CATEGORIES,
  isClothingCategory,
  type WardrobeCategory,
  type WardrobeSeasonTag,
} from "@/lib/wardrobe-types";

type Stage = "idle" | "parsing" | "select_person" | "review" | "saving" | "done";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024; // 与 /parse 上限一致

/** 后端 category → 前端合法枚举（dress 需用户归入，见设计 §3/§8） */
function toDraftCategory(raw: string | null): { category: WardrobeCategory | ""; hint: string } {
  const legal = (WARDROBE_CATEGORIES as readonly string[]).includes(raw ?? "");
  if (legal) return { category: raw as WardrobeCategory, hint: "" };
  if (raw === "dress") {
    return { category: "", hint: "识别为连衣裙（dress），请从下列合法类别中选一个归入（如上装、外套）" };
  }
  return { category: "", hint: "未能自动识别类别，请手动选择类别" };
}

interface ImportPanelProps {
  /** 有单品入库成功后回调（首页据此刷新列表） */
  onSaved?: () => void;
  /** 收起面板 */
  onClose?: () => void;
}

/** 导入面板：穿搭照拆解 / 单件平铺图抠图，复核后统一入库 */
export function ImportPanel({ onSaved, onClose }: ImportPanelProps) {
  const [stage, setStage] = useState<Stage>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState("");
  const [error, setError] = useState("");
  const [persons, setPersons] = useState<ParseResponse["persons"]>([]);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState("none");
  const [cachedPersonIndex, setCachedPersonIndex] = useState(0);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [brushTarget, setBrushTarget] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  /** A05：「仍要添加」单件强制提交中卡片的 key（批量保存该字段为 null） */
  const [savingKey, setSavingKey] = useState<string | null>(null);
  /** items 的同步引用：force-add 成功后判断剩余卡片需读最新值，避免闭包陈旧 */
  const itemsRef = useRef<DraftItem[]>(items);
  itemsRef.current = items;
  /** 第 0 步：选择导入方式（穿搭照拆解 / 单件平铺图直接抠图） */
  const [uploadMode, setUploadMode] = useState<"wear" | "single" | null>(null);
  /** 单件模式下用户先选品类，抠图模型据此选择（服装类 / 鞋包配饰） */
  const [singleCategory, setSingleCategory] = useState<WardrobeCategory>("top");
  const objectUrlRef = useRef("");

  useEffect(() => {
    objectUrlRef.current = objectUrl;
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [objectUrl]);

  function pickFile(picked: File | null) {
    setError("");
    if (!picked) return;
    if (!ALLOWED_MIME.has(picked.type)) {
      setError("仅支持 JPG、PNG 或 WebP 图片。");
      return;
    }
    if (picked.size <= 0 || picked.size > MAX_BYTES) {
      setError("图片大小需在 10MB 以内。");
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    setFile(picked);
    setObjectUrl(URL.createObjectURL(picked));
    setItems([]);
    setPersons([]);
    setImageSize(null);
    setSavedCount(0);
    void startParse(picked, 0);
  }

  function blobToDataUri(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("图片读取失败"));
      reader.readAsDataURL(blob);
    });
  }

  /** 从单件原图取主色（缩略图直方图中位数，排除白底/纯黑），失败返回灰色兜底 */
  async function dominantColorFromFile(target: File): Promise<string> {
    const url = URL.createObjectURL(target);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("图片加载失败"));
        el.src = url;
      });
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return "#888888";
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      const rs: number[] = [];
      const gs: number[] = [];
      const bs: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r > 240 && g > 240 && b > 240) continue; // 跳过白底
        if (r < 25 && g < 25 && b < 25) continue; // 跳过纯黑
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
      if (rs.length < 16) return "#888888";
      const median = (arr: number[]) => {
        arr.sort((a, b) => a - b);
        return arr[Math.floor(arr.length / 2)];
      };
      const hex = (v: number) => v.toString(16).padStart(2, "0").toUpperCase();
      return `#${hex(median(rs))}${hex(median(gs))}${hex(median(bs))}`;
    } catch {
      return "#888888";
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** 第 0 步·单件模式：本地抠图 → 直接进复核（不调 /parse，也不消耗生成额度） */
  async function handleSingleFile(picked: File | null, category: WardrobeCategory) {
    setError("");
    if (!picked) return;
    if (!ALLOWED_MIME.has(picked.type)) {
      setError("仅支持 JPG、PNG 或 WebP 图片。");
      return;
    }
    if (picked.size <= 0 || picked.size > MAX_BYTES) {
      setError("图片大小需在 10MB 以内。");
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    setFile(picked);
    setObjectUrl(URL.createObjectURL(picked));
    setItems([]);
    setPersons([]);
    setImageSize(null);
    setSavedCount(0);
    setStage("parsing");
    try {
      const [seg, colorHex] = await Promise.all([
        segmentClothImage(picked, category),
        dominantColorFromFile(picked),
      ]);
      const maskPng = seg ? await blobToDataUri(seg.blob) : await blobToDataUri(picked);
      if (!seg) {
        // 抠图服务不可用：回退用原图，提示用户可手动涂抹/裁剪，或稍后重试
        setError("自动抠图暂不可用，已先使用原图；可在核对时手动涂抹修正、裁剪，或稍后重试。");
      }
      setItems([
        {
          key: `${Date.now()}-0`,
          category,
          categoryHint: "",
          rawLabels: [],
          name: WARDROBE_CATEGORY_LABELS[category],
          nameTouched: false,
          colorHex,
          secondaryColorHex: "",
          material: "",
          seasonTags: [],
          maskPng,
          fitType: "",
          patternType: "",
          brand: "",
          maskRatio: seg?.maskRatio ?? 0,
        },
      ]);
      setStage("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "抠图失败，请换张图片重试。");
      setStage("idle");
    }
  }

  async function startParse(targetFile: File, personIndex: number) {
    setStage("parsing");
    setError("");
    try {
      const token = await getAuthToken();
      if (!token) {
        setError("登录态失效，请重新登录后再试。");
        setStage("idle");
        return;
      }
      const formData = new FormData();
      formData.append("file", targetFile);
      formData.append("personIndex", String(personIndex));
      const response = await fetch("/api/wardrobe/parse", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as ParseResponse | null;
      if (!response.ok || !payload?.success) {
        const code = payload?.error ?? (response.status === 502 ? "INFERENCE_UNAVAILABLE" : "PARSE_FAILED");
        throw new Error(
          code === "INFERENCE_UNAVAILABLE"
            ? "解析服务暂时不可用，请稍后重试。"
            : code === "UNSUPPORTED_IMAGE_TYPE"
              ? "图片格式不受支持，请换 JPG/PNG/WebP。"
              : "解析失败，请稍后重试。",
        );
      }

      setPersons(payload.persons ?? []);
      setImageSize(payload.imageSize ?? null);
      setFallbackUsed(payload.fallbackUsed ?? "none");
      setCachedPersonIndex(payload.personSelected ?? personIndex);
      setItems(buildDrafts(payload.items ?? []));

      // 多人 → 让用户选目标人物；单/零人直接复核
      if ((payload.persons?.length ?? 0) > 1) {
        setStage("select_person");
      } else {
        setStage("review");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "解析失败，请稍后重试。");
      setStage("idle");
    }
  }

  function buildDrafts(parseItems: ParseItem[]): DraftItem[] {
    // 同类别去重序号：第二件「上装」自动编号为「上装 2」
    const nameCount = new Map<string, number>();
    return parseItems.map((parseItem, index) => {
      const { category, hint } = toDraftCategory(parseItem.category);
      const baseName = category ? WARDROBE_CATEGORY_LABELS[category] : "未分类单品";
      const count = (nameCount.get(baseName) ?? 0) + 1;
      nameCount.set(baseName, count);
      return {
        key: `${Date.now()}-${index}`,
        category,
        categoryHint: hint,
        rawLabels: parseItem.rawLabels,
        name: count > 1 ? `${baseName} ${count}` : baseName,
        nameTouched: false,
        colorHex: parseItem.dominantColor ?? "#888888",
        secondaryColorHex: parseItem.secondaryColor ?? "",
        material: "",
        seasonTags: [],
        maskPng: parseItem.cardPng ?? "",
        cropJpg: parseItem.cropJpg ?? undefined,
        flatImage: parseItem.flatImage ?? undefined,
        flatColor: parseItem.flatColor ?? undefined,
        fitType: (parseItem.fitType as DraftItem["fitType"]) ?? "",
        patternType: (parseItem.patternType as DraftItem["patternType"]) ?? "",
        brand: "",
        maskRatio: parseItem.maskRatio,
      };
    });
  }

  function patchItem(key: string, patch: Partial<DraftItem>) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const next: DraftItem = { ...item, ...patch, saveError: undefined };
        // 用户未手改名称时，类别变化自动更新默认名
        if (patch.category !== undefined && !item.nameTouched) {
          const base = next.category ? WARDROBE_CATEGORY_LABELS[next.category] : "未分类单品";
          next.name = base;
        }
        return next;
      }),
    );
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  /** 用户在多人图里选人物：当前已解析的直接进入复核，其他人重新解析 */
  function handleSelectPerson(personIndex: number) {
    if (personIndex === cachedPersonIndex && items.length > 0) {
      setStage("review");
      return;
    }
    if (file) void startParse(file, personIndex);
  }

  function validateItems(): boolean {
    return items.every(
      (item) =>
        item.category !== "" &&
        item.name.trim() !== "" &&
        // A05：心愿单是「想要的」，材质/适穿天气未知很常见，均不强制（后端未填的天气落 universal、材质留空）；
        // 实体衣橱是「已拥有」，材质与适穿天气可查所以必填
        (item.toWishlist || (!isClothingCategory(item.category) || item.material !== "") && item.seasonTags.length > 0),
    );
  }

  async function regenerateFlat(key: string) {
    const item = items.find((it) => it.key === key);
    if (!item || item.flatLoading) return;
    const retries = item.flatRetries ?? 0;
    if (retries >= 3) {
      setError("该件已重新生成 3 次，仍不满意可先以当前图入库，或删除后重新上传。");
      return;
    }
    if (!item.category) return;
    patchItem(key, { flatLoading: true, saveError: undefined });
    setError("");
    const token = await getAuthToken();
    if (!token) {
      patchItem(key, { flatLoading: false });
      setError("登录态失效，请重新登录后再试。");
      return;
    }
    try {
      const flatRes = await fetch("/api/wardrobe/flat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cardPng: item.maskPng, category: item.category, regen: true }),
      });
      const flatPayload = (await flatRes.json().catch(() => null)) as {
        success?: boolean;
        flatImage?: string;
        cardPng?: string;
      } | null;
      // cardPng = 生成图再去背景的透明卡片；缺它说明 recut 失败，白底 flatImage 不能入库，
      // 按失败处理（计入次数）并保留原抠图
      if (flatPayload?.success && flatPayload.flatImage && flatPayload.cardPng) {
        patchItem(key, {
          flatImage: flatPayload.flatImage,
          flatCardPng: flatPayload.cardPng,
          flatRetries: retries + 1,
          flatLoading: false,
        });
        return;
      }
      patchItem(key, { flatLoading: false, flatRetries: retries + 1 });
      setError(
        !flatPayload?.success
          ? "AI 生成失败，已保留当前抠图。"
          : "AI 生成成功，但去背景失败，已保留当前抠图（可再试一次）。",
      );
    } catch {
      patchItem(key, { flatLoading: false });
      setError("重新生成失败（网络错误），已保留当前图。");
    }
  }

  /** 单件入库：上传主图（+原图裁剪）后按勾选分流写入实体衣橱或心愿清单。
   *  confirmDuplicate=true 时跳过后端重复合并提示（用户已点「仍要添加」）。
   *  失败时抛出带用户可读文案的 Error；409 时顺手把已有条目名称写回卡片。 */
  async function saveItem(item: DraftItem, confirmDuplicate: boolean): Promise<void> {
    const token = await getAuthToken();
    if (!token) {
      throw new Error("登录态失效，请重新登录后再试。");
    }

    // 主图只允许是透明底：用户点过「AI 生成完整图」且再抠成功才用生成图，
    // 否则一律用真实像素抠图（绝不把白底生成图当主图入库）。
    const mainImageDataUri = item.flatCardPng ?? item.maskPng;
    const mainFile = dataUriToFile(mainImageDataUri, `import-${item.key}.png`);
    const uploadForm = new FormData();
    uploadForm.append("file", mainFile);
    const uploadResponse = await fetch("/api/wardrobe/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: uploadForm,
    });
    const uploadPayload = (await uploadResponse.json().catch(() => null)) as {
      success?: boolean;
      url?: string;
      error?: string;
    } | null;
    if (!uploadResponse.ok || !uploadPayload?.success || !uploadPayload.url) {
      throw new Error(uploadPayload?.error ?? "图片上传失败");
    }
    const imageUrl = uploadPayload.url;

    let cropImageUrl = "";
    if (item.cropJpg) {
      const cropFile = dataUriToFile(item.cropJpg, `import-${item.key}-crop.jpg`);
      const cropForm = new FormData();
      cropForm.append("file", cropFile);
      const cropResponse = await fetch("/api/wardrobe/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: cropForm,
      });
      const cropPayload = (await cropResponse.json().catch(() => null)) as {
        success?: boolean;
        url?: string;
        error?: string;
      } | null;
      if (cropResponse.ok && cropPayload?.success && cropPayload.url) {
        cropImageUrl = cropPayload.url;
      }
    }

    const seasonTag: WardrobeSeasonTag[] = item.seasonTags.filter((tag): tag is WardrobeSeasonTag =>
      (SEASON_TAGS as readonly string[]).includes(tag),
    );
    // A05：按勾选分流——未勾选入实体衣橱，勾选入心愿清单（V-A06）
    const endpoint = item.toWishlist ? "/api/wardrobe/wishlist" : "/api/wardrobe";
    const createResponse = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: item.name.trim(),
        category: item.category,
        colorHex: item.colorHex,
        secondaryColorHex: item.secondaryColorHex || undefined,
        fitType: item.fitType || undefined,
        patternType: item.patternType || undefined,
        brand: item.brand || undefined,
        seasonTag,
        imageUrl,
        cropImageUrl: cropImageUrl || undefined,
        material: item.material,
        occasions: [],
        // A05：用户在重复提示里点过「仍要添加」，本次提交放行
        ...(confirmDuplicate ? { confirmDuplicate: true } : {}),
      }),
    });
    const createPayload = (await createResponse.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
      message?: string;
      duplicates?: { id: string; name: string }[];
    } | null;
    // A05：重复合并提示（同表 + 跨表）：记录已有条目名称供卡片内联展示
    if (createResponse.status === 409 && createPayload?.error === "DUPLICATE_HINT") {
      const names = (createPayload.duplicates ?? [])
        .map((duplicate) => duplicate.name)
        .filter((name) => name.trim() !== "");
      setItems((prev) =>
        prev.map((prevItem) =>
          prevItem.key === item.key
            ? { ...prevItem, duplicateNames: names, confirmDuplicate: false }
            : prevItem,
        ),
      );
      throw new Error(
        names.length > 0
          ? `与已有单品重复：${names.join("、")}，可修正或点「仍要添加」`
          : "与已有单品重复（同品类同主色），可修正或点「仍要添加」",
      );
    }
    if (createResponse.status === 503 && createPayload?.error === "WISHLIST_UNAVAILABLE") {
      throw new Error(createPayload.message ?? "心愿单功能待数据库迁移，请取消勾选后重试。");
    }
    if (!createResponse.ok || !createPayload?.success) {
      throw new Error(createPayload?.error ?? "保存失败");
    }
  }

  async function handleSave() {
    if (!validateItems()) {
      setError("请补全每件单品的类别与名称；入实体衣橱的服装类还需填材质与适穿天气。");
      return;
    }
    setError("");
    setStage("saving");
    let saved = 0;
    let firstErrorMessage = "";
    const failedKeys: string[] = [];

    try {
      for (const item of items) {
        try {
          await saveItem(item, item.confirmDuplicate === true);
          saved += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : "保存失败";
          if (!firstErrorMessage) firstErrorMessage = message;
          failedKeys.push(item.key);
          setItems((prev) =>
            prev.map((prevItem) => (prevItem.key === item.key ? { ...prevItem, saveError: message } : prevItem)),
          );
        }
      }

      setSavedCount(saved);
      if (saved > 0) onSaved?.();
      if (failedKeys.length > 0) {
        // 移除已成功入库的卡片，只留失败项供修正重试
        setItems((prev) => prev.filter((prevItem) => failedKeys.includes(prevItem.key)));
        setError(
          `${saved} 件已入库，${failedKeys.length} 件失败（${firstErrorMessage}），可修正后重试。`,
        );
        setStage("review");
      } else {
        setStage("done");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请稍后重试。");
      setStage("review");
    }
  }

  /** A05：「仍要添加」= 用户确认放行重复项：立即按当前属性强制提交该件，不再依赖二次点「全部保存」 */
  async function handleForceAdd(key: string) {
    const item = items.find((it) => it.key === key);
    if (!item || stage === "saving" || savingKey) return;
    patchItem(key, { confirmDuplicate: true, duplicateNames: undefined, saveError: undefined });
    setSavingKey(key);
    setError("");
    try {
      await saveItem(item, true);
      setSavingKey(null);
      setSavedCount((count) => count + 1);
      setItems((prev) => prev.filter((prevItem) => prevItem.key !== key));
      onSaved?.();
      // 没有剩余卡片时进完成页；否则留在复核态继续处理其余件（读最新值，避免闭包陈旧）
      if (itemsRef.current.filter((prevItem) => prevItem.key !== key).length === 0) setStage("done");
    } catch (err) {
      setSavingKey(null);
      const message = err instanceof Error ? err.message : "保存失败";
      // 409 时 saveItem 已写回 duplicateNames；这里补 saveError 便于卡片内联提示
      setItems((prev) =>
        prev.map((prevItem) => (prevItem.key === key ? { ...prevItem, saveError: message } : prevItem)),
      );
      setError(message);
    }
  }

  function handleCropConfirm(croppedFile: File) {
    const target = cropTarget;
    setCropTarget(null);
    void fileToDataUri(croppedFile).then((dataUri) => {
      if (target === "whole") {
        setItems([
          {
            key: `${Date.now()}-crop`,
            category: "",
            categoryHint: "整图裁剪（未拆解），请手动选择类别",
            rawLabels: [],
            name: "未分类单品",
            nameTouched: false,
            colorHex: "#888888",
            secondaryColorHex: "",
            material: "",
            seasonTags: [],
            maskPng: dataUri,
            cropJpg: undefined,
            fitType: "",
            patternType: "",
            brand: "",
            maskRatio: 1,
          },
        ]);
        setStage("review");
      } else if (target) {
        patchItem(target, { maskPng: dataUri });
      }
    });
  }

  const hasItems = items.length > 0;
  const personSelectedLabel =
    persons && persons.length > 1 ? `默认已选画面中占比最大的人物 ${cachedPersonIndex + 1}` : "";
  // 步骤条：idle=选择方式，parsing/select_person/review/saving=核对单品，done=完成入库
  const stepIndex = stage === "idle" ? 0 : stage === "done" ? 2 : 1;
  const steps = ["选择方式", "核对单品", "完成入库"];

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-indigo-100 bg-white/80 p-4 shadow-sm md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1 text-sm font-semibold text-white shadow-sm">
            <Shirt className="h-4 w-4" aria-hidden="true" />
            导入单品
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            两种方式：
            <b className="font-semibold text-indigo-600">穿搭照</b>经人体解析拆成多件单品；
            <b className="font-semibold text-indigo-600">单件平铺/挂拍图</b>由通用显著物体检测自动抠图去背景。
            逐件核对名称、品类、颜色与材质后统一入库。
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
          >
            <X className="h-4 w-4" aria-hidden="true" /> 收起
          </button>
        )}
      </header>

      {/* 步骤条 */}
      <ol className="flex items-center gap-2">
        {steps.map((label, index) => {
          const reached = index <= stepIndex;
          const current = index === stepIndex;
          return (
            <li key={label} className="flex flex-1 items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                  current
                    ? "bg-indigo-600 text-white"
                    : reached
                      ? "bg-indigo-100 text-indigo-700"
                      : "bg-slate-100 text-slate-400"
                }`}
              >
                {index + 1}
              </span>
              <span
                className={`text-xs font-semibold transition ${
                  current ? "text-indigo-700" : reached ? "text-slate-600" : "text-slate-400"
                }`}
              >
                {label}
              </span>
              {index < steps.length - 1 && (
                <span
                  className={`ml-1 h-px flex-1 transition ${
                    index < stepIndex ? "bg-indigo-300" : "bg-slate-200"
                  }`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>

      {error && stage !== "done" && (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
      )}

      {/* --- idle：第 0 步选导入方式 --- */}
      {stage === "idle" && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setUploadMode("wear")}
              className={`group flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition ${
                uploadMode === "wear"
                  ? "border-indigo-500 bg-indigo-50/80 shadow-sm ring-2 ring-indigo-200"
                  : "border-indigo-100 bg-white/70 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 transition group-hover:bg-indigo-200">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-base font-semibold text-slate-900">上传穿搭照</span>
              <span className="text-xs leading-relaxed text-slate-500">
                单人穿着照或多人合影：自动识别每个人物与服装部位，拆解成多件单品
              </span>
            </button>
            <button
              type="button"
              onClick={() => setUploadMode("single")}
              className={`group flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition ${
                uploadMode === "single"
                  ? "border-indigo-500 bg-indigo-50/80 shadow-sm ring-2 ring-indigo-200"
                  : "border-indigo-100 bg-white/70 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 transition group-hover:bg-indigo-200">
                <Shirt className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-base font-semibold text-slate-900">上传单件平铺/挂拍图</span>
              <span className="text-xs leading-relaxed text-slate-500">
                平铺或挂拍的单件衣物、鞋、包、配饰：自动检测主体轮廓并抠图去背景
              </span>
            </button>
          </div>

          {uploadMode === "wear" && (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-indigo-200 bg-white/60 px-6 py-10">
              <ImageIcon className="h-10 w-10 text-indigo-300" aria-hidden="true" />
              <p className="text-sm text-slate-500">支持 JPG、PNG、WebP，单张不超过 10MB</p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                <Upload className="h-4 w-4" /> 选择穿搭照
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
              <p className="text-xs text-slate-400">多人合影会先让你选择要导入的人物</p>
              {objectUrl && (
                <div className="mt-2 flex flex-col items-center gap-2">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={objectUrl} alt="待解析" className="max-h-44 w-auto object-contain" />
                  </div>
                  <p className="flex items-center gap-2 text-xs text-slate-500">
                    {file?.name}
                    <button
                      type="button"
                      onClick={() => file && void startParse(file, cachedPersonIndex)}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 transition hover:text-indigo-800"
                    >
                      <RotateCcw className="h-3 w-3" /> 重新解析
                    </button>
                  </p>
                </div>
              )}
            </div>
          )}

          {uploadMode === "single" && (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-indigo-200 bg-white/60 px-6 py-10">
              <Shirt className="h-10 w-10 text-indigo-300" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">先选择品类，便于自动命名与材质校验</p>
              <div className="flex flex-wrap justify-center gap-2">
                {WARDROBE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSingleCategory(cat)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                      singleCategory === cat
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
                    }`}
                  >
                    {WARDROBE_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                <Upload className="h-4 w-4" /> 选择单件图
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => void handleSingleFile(event.target.files?.[0] ?? null, singleCategory)}
                  className="hidden"
                />
              </label>
              <p className="text-xs text-slate-400">
                支持 JPG、PNG、WebP，单张不超过 10MB；一次只处理一件
              </p>
              {objectUrl && (
                <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={objectUrl} alt="待抠图" className="max-h-40 w-auto object-contain" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- parsing --- */}
      {stage === "parsing" && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-indigo-100 bg-white/60 px-6 py-14 text-indigo-700">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm font-semibold">
            {uploadMode === "single" ? "正在检测主体并抠图…" : "正在解析穿搭照…"}
          </p>
          <p className="text-xs text-slate-400">
            {uploadMode === "single"
              ? "通用显著物体检测，通常数秒内完成"
              : "识别每个人物与服装部位，通常数秒内完成"}
          </p>
        </div>
      )}

      {/* --- select_person --- */}
      {stage === "select_person" && objectUrl && (
        <div className="flex flex-col gap-4">
          <PersonPicker
            imageUrl={objectUrl}
            persons={persons ?? []}
            imageSize={imageSize}
            onSelect={handleSelectPerson}
          />
          {personSelectedLabel && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">{personSelectedLabel}，点击其他人可切换。</p>
              <button
                type="button"
                onClick={() => setStage("review")}
                className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                用当前人物继续
              </button>
            </div>
          )}
        </div>
      )}

      {/* --- review / saving --- */}
      {(stage === "review" || stage === "saving") && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {uploadMode === "single" ? `已抠出 ${items.length} 件` : `已拆解 ${items.length} 件`}
            </span>
            {fallbackUsed !== "none" && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                {fallbackUsed === "isnet"
                  ? "部分单品由通用前景识别兜底，请核对边缘"
                  : "部分单品识别降级，请核对结果"}
              </span>
            )}
            <button
              type="button"
              onClick={() => setCropTarget("whole")}
              disabled={stage === "saving"}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImageIcon className="h-3 w-3" />
              {uploadMode === "single" ? "框选裁剪图片" : "放弃拆解 · 整图裁剪"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (objectUrl) URL.revokeObjectURL(objectUrl);
                setFile(null);
                setObjectUrl("");
                setItems([]);
                setPersons([]);
                setImageSize(null);
                setSavedCount(0);
                setCropTarget(null);
                setBrushTarget(null);
                setStage("idle");
                setError("");
              }}
              disabled={stage === "saving"}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" /> 重新上传图片
            </button>
          </div>

          {hasItems ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {items.map((item, index) => (
                <ItemCard
                  key={item.key}
                  item={item}
                  index={index}
                  onChange={(patch) => patchItem(item.key, patch)}
                  onRemove={() => removeItem(item.key)}
                  onRemask={() => setBrushTarget(item.key)}
                  onCropImage={() => setCropTarget(item.key)}
                  onRegenerate={() => void regenerateFlat(item.key)}
                  onForceAdd={() => void handleForceAdd(item.key)}
                  busy={stage === "saving" || savingKey === item.key}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-indigo-200 bg-white/50 px-6 py-10 text-center text-sm text-slate-500">
              没有识别到可入库的单品。你可以尝试「整图裁剪」手动框选，或重新上传一张图。
            </div>
          )}

          {hasItems && stage === "review" && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="max-w-prose text-xs leading-relaxed text-slate-500">
                核对每件单品的名称、品类、主色与材质。入实体衣橱的服装类（上装/下装/外套）材质必填；
                心愿单材质选填。适穿天气每件必选。抠图不准时：「修正抠图」可涂抹保留或擦除多余，
                「AI 生成完整图」可补全缺失部分。
              </p>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                {items.some((item) => item.toWishlist) ? "全部保存（含心愿清单）" : "全部保存到衣橱"}
              </button>
            </div>
          )}
          {stage === "saving" && (
            <div className="flex items-center gap-2 border-t border-slate-100 pt-4 text-sm font-semibold text-indigo-700">
              <Loader2 className="h-4 w-4 animate-spin" /> 正在逐件入库…
            </div>
          )}
        </div>
      )}

      {/* --- done --- */}
      {stage === "done" && (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-6 py-12">
          <CheckCircle2 className="h-10 w-10 text-emerald-500" aria-hidden="true" />
          <p className="text-lg font-bold text-slate-950">
            {savedCount > 0 ? `${savedCount} 件单品已入库` : "保存完成"}
          </p>
          <p className="text-sm text-slate-500">可在下方列表查看，或继续导入下一张。</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              完成
            </button>
            <button
              type="button"
              onClick={() => {
                setStage("idle");
                setItems([]);
                setError("");
                setSavedCount(0);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              <Upload className="h-4 w-4" /> 再导一张
            </button>
          </div>
        </div>
      )}

      {brushTarget && objectUrl && (
        <MaskBrushModal
          imageSrc={objectUrl}
          eraseBase={items.find((it) => it.key === brushTarget)?.maskPng}
          onConfirm={(maskDataUri) => {
            patchItem(brushTarget, { maskPng: maskDataUri });
            setBrushTarget(null);
          }}
          onCancel={() => setBrushTarget(null)}
        />
      )}

      {cropTarget && objectUrl && file && (
        <ImageCropperModal
          imageSrc={objectUrl}
          fileName={file.name}
          onConfirm={handleCropConfirm}
          onSkip={() => setCropTarget(null)}
          onCancel={() => setCropTarget(null)}
        />
      )}
    </div>
  );
}
