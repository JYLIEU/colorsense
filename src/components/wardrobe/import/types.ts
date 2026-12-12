import type { FitType, PatternType, WardrobeCategory, WardrobeSeasonTag } from "@/lib/wardrobe-types";

/** /parse 返回的候选人物（连通域分人）。bbox 为 imageSize 坐标系。 */
export interface ParsePerson {
  id: number;
  bbox: [number, number, number, number];
  maskRatio: number;
}

/** /parse 返回的单品。bbox/cardPng 为 imageSize 坐标系（后端封顶 1536）。 */
export interface ParseItem {
  category: string | null;
  rawLabels: string[];
  bbox: [number, number, number, number] | null;
  maskRatio: number;
  /** A04：标准化卡片（透明底正方形，保存用） */
  cardPng?: string;
  /** A03/A07：Seedream 图生图补全的完整平铺图（失败时缺失，降级用 cardPng） */
  flatImage?: string;
  flatColor?: string;
  /** A04：原图裁剪（含背景，与卡片图分开保存） */
  cropJpg?: string;
  dominantColor?: string | null;
  secondaryColor?: string | null;
  fitType?: string | null;
  patternType?: string | null;
}

export interface ParseResponse {
  success?: boolean;
  persons?: ParsePerson[];
  items?: ParseItem[];
  fallbackUsed?: string;
  personSelected?: number | null;
  imageSize?: { width: number; height: number } | null;
  error?: string;
}

/**
 * 前端确认态单品：解析结果 + 用户编辑。
 * category 为空串表示需要用户归入合法枚举（dress 或 null）。
 */
export interface DraftItem {
  /** 前端临时 key，不落库 */
  key: string;
  category: WardrobeCategory | "";
  /** 需要用户归类的提示文案（dress / null 时非空） */
  categoryHint: string;
  rawLabels: string[];
  name: string;
  nameTouched: boolean;
  colorHex: string;
  secondaryColorHex: string;
  material: string;
  seasonTags: WardrobeSeasonTag[];
  /** 透明背景 PNG data URI（标准化卡片，L3/L4 可替换） */
  maskPng: string;
  /** A04：原图裁剪 JPEG data URI（可为空：L3 涂抹重画时复用旧值） */
  cropJpg?: string;
  /** A03/A07：Seedream 补全的完整平铺 JPEG data URI（缺则降级 maskPng 存主图） */
  flatImage?: string;
  /** A07：生成图经 isnet 再抠的透明底 PNG（入库主图统一格式；预览与重试均用它） */
  flatCardPng?: string;
  /** A07：每件最多重试 3 次（防刷额度），0 表示未生成过 */
  flatRetries?: number;
  /** A07：生成中（按钮置灰、禁止重试） */
  flatLoading?: boolean;
  /** A03/A07：生成图校正后主色（不落库，仅调试对照） */
  flatColor?: string;
  fitType: FitType | "";
  patternType: PatternType | "";
  brand: string;
  maskRatio: number;
  /** A05：勾选后该件入心愿清单（默认入实体衣橱） */
  toWishlist?: boolean;
  /** A05：409 重复合并提示命中的已有条目名称（内联展示 + 「仍要添加」放行） */
  duplicateNames?: string[];
  /** A05：用户点过「仍要添加」，重试提交时带 confirmDuplicate:true */
  confirmDuplicate?: boolean;
  saveError?: string;
}

/** data:image/...;base64,... → File */
export function dataUriToFile(dataUri: string, fileName: string): File {
  const [meta, base64] = dataUri.split(",");
  const mime = /data:([^;,]+)/.exec(meta)?.[1] ?? "image/png";
  const binary = atob(base64 ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mime });
}

/** File → data URI（L3/L4 产物统一转成 data URI 存入 DraftItem） */
export function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsDataURL(file);
  });
}
