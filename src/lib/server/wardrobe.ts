/**
 * 衣橱单体的服务端数据访问层（仅可在 Node 运行时使用）。
 *
 * 表结构：cs_wardrobe_items（列名 snake_case，与队友的 cs_* 表约定一致）。
 * 本文件负责 DB 行（snake_case）与前端类型（camelCase）之间的映射。
 */
import type {
  FitType,
  PatternType,
  WardrobeCategory,
  WardrobeItem,
  WardrobeOwnership,
  WardrobeSeasonTag,
  WardrobeSourceType,
} from "@/lib/wardrobe-types";
import {
  FIT_TYPES,
  PATTERN_TYPES,
  SEASON_TAGS,
  WARDROBE_CATEGORIES,
} from "@/lib/wardrobe-types";
import {
  byId,
  byUser,
  pgDelete,
  pgInsert,
  pgSelect,
  pgSelectOne,
  pgUpdate,
  PostgrestError,
  type Filter,
} from "./pg";

function _logWardrobe(message: string): void {
  // A04 兼容降级的可观测性出口（和服务端其他模块的 console 日志一致）
  console.warn(`[wardrobe] ${message}`);
}

export const TABLE = "cs_wardrobe_items";
export const WISHLIST_TABLE = "cs_wardrobe_wishlist";

export interface WardrobeRow {
  id: string;
  user_id: string;
  name: string;
  category: string;
  color_hex: string;
  // 色彩季型：由主色推算后落库（spring/summer/autumn/winter/universal），空串表示未算出
  color_season: string | null;
  // 语义为「适穿天气」（用户上传时多选），不再是色彩季型
  wearable_weather: string[];
  image_url: string;
  material: string | null;
  occasions: string[] | null;
  // A04：原图裁剪（与标准化卡片 image_url 分开保存）
  crop_image_url: string | null;
  secondary_color: string | null;
  fit_type: string | null;
  pattern_type: string | null;
  brand: string | null;
  // A05 来源列（迁移前旧数据无这两列，读取时为 undefined）
  source_type?: string | null;
  source_post_id?: string | null;
  created_at: string;
  updated_at: string;
}

function isCategory(value: unknown): value is WardrobeCategory {
  return typeof value === "string" && (WARDROBE_CATEGORIES as readonly string[]).includes(value);
}

/** A04 列：迁移前的旧数据这些字段为 undefined/null，需类型守卫后才能返回。 */
function isFitType(value: unknown): value is FitType {
  return typeof value === "string" && (FIT_TYPES as readonly string[]).includes(value);
}

function isPatternType(value: unknown): value is PatternType {
  return typeof value === "string" && (PATTERN_TYPES as readonly string[]).includes(value);
}

function asIso(value: unknown) {
  return typeof value === "string" ? value : new Date().toISOString();
}

/** A05 来源列归一：迁移前旧数据无 source_type，统一归一为 'local'。 */
function normalizeSourceType(value: unknown): WardrobeSourceType {
  return value === "community" ? "community" : "local";
}

function toWardrobeItem(row: WardrobeRow): WardrobeItem {
  return {
    id: row.id,
    name: row.name ?? "",
    category: isCategory(row.category) ? row.category : "accessories",
    colorHex: /^#[0-9A-Fa-f]{6}$/.test(row.color_hex) ? row.color_hex : "#000000",
    colorSeason: typeof row.color_season === "string" ? row.color_season : "",
    seasonTag: Array.isArray(row.wearable_weather)
      ? row.wearable_weather.filter((tag): tag is WardrobeSeasonTag => isSeasonTag(tag))
      : [],
    imageUrl: row.image_url ?? "",
    material: typeof row.material === "string" ? row.material : "",
    occasions: Array.isArray(row.occasions) ? row.occasions.filter((o) => typeof o === "string") : [],
    // A04：旧数据无这些列（迁移前），统一归一为 undefined/空
    cropImageUrl: row.crop_image_url ?? undefined,
    secondaryColorHex: /^#[0-9A-Fa-f]{6}$/.test(row.secondary_color ?? "")
      ? (row.secondary_color as string)
      : undefined,
    fitType: isFitType(row.fit_type) ? (row.fit_type as FitType) : undefined,
    patternType: isPatternType(row.pattern_type) ? (row.pattern_type as PatternType) : undefined,
    brand: row.brand ?? "",
    // A05：来源列迁移前为 undefined，归一为 local
    sourceType: normalizeSourceType(row.source_type),
    sourcePostId: row.source_post_id ?? undefined,
    createdAt: asIso(row.created_at),
  };
}

/** 校验外部输入的 category / seasonTag，非法时返回 null。 */
/** 校验外部输入的 seasonTag，非法时返回 null。 */
export function isSeasonTag(value: unknown): value is WardrobeSeasonTag {
  return typeof value === "string" && (SEASON_TAGS as readonly string[]).includes(value);
}

export function normalizeCategory(value: unknown): WardrobeCategory | null {
  return isCategory(value) ? value : null;
}

/** 校验并归一化 color_season（允许空串，表示未推算）。 */
export function normalizeColorSeason(value: unknown): string {
  return typeof value === "string" && (SEASON_TAGS as readonly string[]).includes(value) ? value : "";
}

export function normalizeSeasonTag(value: unknown): WardrobeSeasonTag | null {
  return isSeasonTag(value) ? value : null;
}

/** 由主色推算色彩季型（落库用）。推理服务不可用时返回空串，不阻塞写入。 */
export async function inferColorSeason(colorHex: string): Promise<string> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.INFERENCE_SERVICE_URL ?? "http://localhost:8000";
  try {
    const response = await fetch(`${base}/color-to-season`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hex: colorHex }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return "";
    const data = (await response.json()) as { season?: string };
    const season = typeof data.season === "string" ? data.season : "";
    return (SEASON_TAGS as readonly string[]).includes(season) ? season : "";
  } catch {
    return "";
  }
}

/** 校验适穿天气数组：去重后只保留合法枚举值，返回去重后的新数组。 */
export function normalizeSeasonTags(value: unknown): WardrobeSeasonTag[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<WardrobeSeasonTag>();
  for (const item of value) {
    if (isSeasonTag(item)) seen.add(item);
  }
  return Array.from(seen);
}

export async function listUserWardrobeItems(userId: string): Promise<WardrobeItem[]> {
  const rows = await pgSelect<WardrobeRow>(TABLE, {
    filters: [byUser(userId)],
    order: "created_at.desc",
  });
  return rows.map((row) => toWardrobeItem(row));
}

export interface WardrobeItemInput {
  name: string;
  category: WardrobeCategory;
  colorHex: string;
  colorSeason: string;
  // 适穿天气：可多选，至少 1 个（前端校验，后端 POST/PATCH 也会校验）
  seasonTag: WardrobeSeasonTag[];
  imageUrl: string;
  material: string;
  occasions: string[];
  // A04：原图裁剪与属性候选（全部可选，空则不写或落空串）
  cropImageUrl?: string;
  secondaryColorHex?: string;
  fitType?: FitType;
  patternType?: PatternType;
  brand?: string;
  // A05：来源（由服务端写入，本阶段 manual/import 均为 local；A08 社区导入填 community）
  sourceType?: WardrobeSourceType;
  sourcePostId?: string;
}

/** A04 五列（db/migrations/20261207_a04_wardrobe_attributes_up.sql）。 */
const A04_COLUMNS = {
  crop_image_url: (i: WardrobeItemInput) => i.cropImageUrl ?? null,
  secondary_color: (i: WardrobeItemInput) => i.secondaryColorHex ?? "",
  fit_type: (i: WardrobeItemInput) => i.fitType ?? "",
  pattern_type: (i: WardrobeItemInput) => i.patternType ?? "",
  brand: (i: WardrobeItemInput) => i.brand ?? "",
} as const;

export async function createUserWardrobeItem(
  userId: string,
  input: WardrobeItemInput,
): Promise<string> {
  const base: Record<string, unknown> = {
    user_id: userId,
    name: input.name,
    category: input.category,
    color_hex: input.colorHex,
    color_season: input.colorSeason || null,
    wearable_weather: input.seasonTag,
    image_url: input.imageUrl,
    material: input.material,
    occasions: input.occasions,
  };
  const withA04: Record<string, unknown> = { ...base };
  for (const [column, value] of Object.entries(A04_COLUMNS)) {
    withA04[column] = value(input);
  }
  const withSource: Record<string, unknown> = {
    ...withA04,
    source_type: input.sourceType ?? "local",
    source_post_id: input.sourcePostId ?? null,
  };

  let rows: { id: string }[];
  try {
    rows = await pgInsert<{ id: string }>(TABLE, withSource, { select: "id" });
  } catch (err) {
    // A05 来源列不存在（云库未执行 20261207_a05 迁移，PGRST 列缺失错误）→ 去来源列重试
    if (!(err instanceof PostgrestError)) throw err;
    _logWardrobe(`source columns insert failed (${err.code ?? err.status}); retrying without them`);
    try {
      rows = await pgInsert<{ id: string }>(TABLE, withA04, { select: "id" });
    } catch (err2) {
      // A04 属性列也不存在 → 再去 A04 列重试，保证主流程可用
      if (!(err2 instanceof PostgrestError)) throw err2;
      _logWardrobe(`A04 columns insert failed (${err2.code ?? err2.status}); retrying without them`);
      rows = await pgInsert<{ id: string }>(TABLE, base, { select: "id" });
    }
  }

  return rows[0]?.id ?? "";
}

export async function deleteUserWardrobeItem(id: string, userId: string): Promise<boolean> {
  const filters: Filter[] = [...byId(id), byUser(userId)];
  const deleted = await pgDelete<{ id: string }>(TABLE, filters);
  return deleted.length > 0;
}

// ============================================================================
// A05 心愿单（cs_wardrobe_wishlist）：与 cs_wardrobe_items 同构（字段完全复用）
// 拥有状态由表区分：实体衣橱 = 已拥有，心愿单 = 未拥有（API 层投影 ownership）
// ============================================================================

/** 心愿表行：与 WardrobeRow 同构 + A05 来源列（心愿表建表即含来源列，不做列级降级）。 */
export interface WishlistRow extends WardrobeRow {}

function toWishlistItem(row: WishlistRow): WardrobeItem {
  return {
    ...toWardrobeItem(row),
    sourceType: normalizeSourceType(row.source_type),
    sourcePostId: row.source_post_id ?? undefined,
  };
}

/**
 * 心愿单读取：表不存在（云库未执行 A05 迁移）时降级为空列表，
 * 页面正常显示「心愿清单为空」，不阻断衣橱主流程。
 */
export async function listUserWishlistItems(userId: string): Promise<WardrobeItem[]> {
  try {
    const rows = await pgSelect<WishlistRow>(WISHLIST_TABLE, {
      filters: [byUser(userId)],
      order: "created_at.desc",
    });
    return rows.map((row) => toWishlistItem(row));
  } catch (err) {
    if (err instanceof PostgrestError) {
      _logWardrobe(`wishlist read failed (${err.code ?? err.status}); returning empty list`);
      return [];
    }
    throw err;
  }
}

/** 心愿单写入：不做列级降级（建表即含全部列）；表不存在时抛错，由路由提示待迁移。 */
export async function createUserWishlistItem(
  userId: string,
  input: WardrobeItemInput,
): Promise<string> {
  const base: Record<string, unknown> = {
    user_id: userId,
    name: input.name,
    category: input.category,
    color_hex: input.colorHex,
    color_season: input.colorSeason || null,
    wearable_weather: input.seasonTag,
    image_url: input.imageUrl,
    material: input.material,
    occasions: input.occasions,
  };
  const withA04: Record<string, unknown> = { ...base };
  for (const [column, value] of Object.entries(A04_COLUMNS)) {
    withA04[column] = value(input);
  }
  const withSource: Record<string, unknown> = {
    ...withA04,
    source_type: input.sourceType ?? "local",
    source_post_id: input.sourcePostId ?? null,
  };

  let rows: { id: string }[];
  try {
    rows = await pgInsert<{ id: string }>(WISHLIST_TABLE, withSource, { select: "id" });
  } catch (err) {
    // 来源列不存在（云库未执行 A05 迁移）→ 去来源列重试
    if (!(err instanceof PostgrestError)) throw err;
    _logWardrobe(`wishlist source columns insert failed (${err.code ?? err.status}); retrying without them`);
    try {
      rows = await pgInsert<{ id: string }>(WISHLIST_TABLE, withA04, { select: "id" });
    } catch (err2) {
      // A04 属性列也不存在 → 再去 A04 列重试，保证心愿单写入可用（与实体表降级一致）
      if (!(err2 instanceof PostgrestError)) throw err2;
      _logWardrobe(`wishlist A04 columns insert failed (${err2.code ?? err2.status}); retrying without them`);
      rows = await pgInsert<{ id: string }>(WISHLIST_TABLE, base, { select: "id" });
    }
  }
  return rows[0]?.id ?? "";
}

export async function deleteUserWishlistItem(id: string, userId: string): Promise<boolean> {
  const filters: Filter[] = [...byId(id), byUser(userId)];
  const deleted = await pgDelete<{ id: string }>(WISHLIST_TABLE, filters);
  return deleted.length > 0;
}

/** 按 id + user 读取单个心愿条目（越权/不存在返回 null；表不存在时抛 PostgrestError）。 */
export async function getWishlistItem(id: string, userId: string): Promise<WardrobeItem | null> {
  const row = await pgSelectOne<WishlistRow>(WISHLIST_TABLE, {
    filters: [...byId(id), byUser(userId)],
  });
  return row ? toWishlistItem(row) : null;
}

// --- A05 重复合并提示：同 user + 同 category + 同 color_hex 视为重复条目 ---

export interface DuplicateHint {
  id: string;
  name: string;
  category: string;
  colorHex: string;
  ownership: WardrobeOwnership;
}

async function findDuplicates(
  table: string,
  userId: string,
  category: string,
  colorHex: string,
  ownership: WardrobeOwnership,
): Promise<DuplicateHint[]> {
  const filters: Filter[] = [
    byUser(userId),
    ["category", "eq", category],
    ["color_hex", "eq", colorHex],
  ];
  const rows = await pgSelect<{ id: string; name: string; category: string; color_hex: string }>(
    table,
    { filters },
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name ?? "",
    category: row.category ?? "",
    colorHex: row.color_hex ?? "",
    ownership,
  }));
}

/** 实体衣橱内的重复条目（POST 实体 / 心愿写入选前跨表检查均会用到）。 */
export function findWardrobeDuplicates(
  userId: string,
  category: string,
  colorHex: string,
): Promise<DuplicateHint[]> {
  return findDuplicates(TABLE, userId, category, colorHex, "owned");
}

/** 心愿单内的重复条目。 */
export function findWishlistDuplicates(
  userId: string,
  category: string,
  colorHex: string,
): Promise<DuplicateHint[]> {
  return findDuplicates(WISHLIST_TABLE, userId, category, colorHex, "wished");
}

/** 确认拥有：心愿条目覆盖项（换实际照片 / 属性修正），全部可选。 */
export interface WishlistConfirmOverrides {
  imageUrl?: string;
  cropImageUrl?: string;
  name?: string;
  category?: WardrobeCategory;
  colorHex?: string;
  colorSeason?: string;
  seasonTag?: WardrobeSeasonTag[];
  material?: string;
  occasions?: string[];
  secondaryColorHex?: string;
  fitType?: FitType;
  patternType?: PatternType;
  brand?: string;
}

/**
 * 确认拥有：心愿条目跨表移动到实体衣橱（先插后删）。
 * PostgREST 无事务：插入成功而删除失败时抛错并保留心愿条目，
 * 用户重试前由前端先 GET 校验条目是否仍在，避免重复插入实体衣橱。
 *
 * @returns 新实体单品 id；心愿条目不存在或不属于该用户时返回 null
 */
export async function moveWishlistItemToWardrobe(
  id: string,
  userId: string,
  overrides: WishlistConfirmOverrides,
): Promise<string | null> {
  const row = await pgSelectOne<WishlistRow>(WISHLIST_TABLE, {
    filters: [...byId(id), byUser(userId)],
  });
  if (!row) return null;

  const input: WardrobeItemInput = {
    name: overrides.name ?? row.name ?? "",
    category: overrides.category ?? (isCategory(row.category) ? row.category : "accessories"),
    colorHex: /^#[0-9A-Fa-f]{6}$/.test(overrides.colorHex ?? "")
      ? (overrides.colorHex as string)
      : /^#[0-9A-Fa-f]{6}$/.test(row.color_hex ?? "")
        ? row.color_hex
        : "#000000",
    // 改主色时由路由重算季型并作为覆盖传入；未覆盖时沿用心愿条目已落库的季型
    colorSeason: overrides.colorSeason ?? row.color_season ?? "",
    seasonTag: Array.isArray(overrides.seasonTag) && overrides.seasonTag.length > 0
      ? overrides.seasonTag
      : Array.isArray(row.wearable_weather)
        ? row.wearable_weather.filter((tag): tag is WardrobeSeasonTag => isSeasonTag(tag))
        : [],
    imageUrl: overrides.imageUrl || row.image_url || "",
    material: overrides.material ?? (typeof row.material === "string" ? row.material : ""),
    occasions: Array.isArray(overrides.occasions)
      ? overrides.occasions
      : Array.isArray(row.occasions)
        ? row.occasions.filter((o) => typeof o === "string")
        : [],
    ...(overrides.cropImageUrl ? { cropImageUrl: overrides.cropImageUrl } : {}),
    ...(overrides.secondaryColorHex ? { secondaryColorHex: overrides.secondaryColorHex } : {}),
    ...(overrides.fitType ? { fitType: overrides.fitType } : {}),
    ...(overrides.patternType ? { patternType: overrides.patternType } : {}),
    ...(overrides.brand ? { brand: overrides.brand } : {}),
    // 来源沿用原心愿条目（本阶段 local；A08 社区导入的心愿转入后保留 community 引用）
    ...(row.source_type ? { sourceType: normalizeSourceType(row.source_type) } : {}),
    ...(row.source_post_id ? { sourcePostId: row.source_post_id } : {}),
  };
  const newId = await createUserWardrobeItem(userId, input);

  const filters: Filter[] = [...byId(id), byUser(userId)];
  const deleted = await pgDelete<{ id: string }>(WISHLIST_TABLE, filters, { select: "id" });
  if (deleted.length === 0) {
    _logWardrobe(
      `confirm: wishlist ${id} inserted into wardrobe as ${newId}, but delete failed; wishlist row kept intact for retry`,
    );
    throw new Error("WISHLIST_CONFIRM_INCONSISTENT");
  }
  return newId;
}
