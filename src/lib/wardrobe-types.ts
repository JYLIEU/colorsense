import { z } from "zod";

/**
 * 衣橱模块的类型契约（Phase 0）。
 *
 * 设计要点：分类枚举与穿搭灵感的 6 个推荐槽位一一对应，
 * 这样 LLM 输出的槽位可以直接映射到衣橱实物照片。
 *
 * 季节维度说明：`seasonTag`（DB 列 wearable_weather）的语义是「适穿天气」
 * （什么时候能穿），由用户上传时**多选**（如 春+夏）；色彩季型（colorSeason，
 * DB 列 color_season）由主色推算后落库，上传时算一次写进去，避免两个维度互相污染。
 */

// --- 分类：与 OutfitAiOutputSchema.item_recommendations 的 6 个 key 一一对应 ---
export const WARDROBE_CATEGORIES = ["top", "bottom", "outerwear", "shoes", "bag", "accessories"] as const;
export type WardrobeCategory = (typeof WARDROBE_CATEGORIES)[number];

export const WARDROBE_CATEGORY_LABELS: Record<WardrobeCategory, string> = {
  top: "上装",
  bottom: "下装",
  outerwear: "外套",
  shoes: "鞋",
  bag: "包袋",
  accessories: "配饰",
};

/** 服装类：需要材质（映射薄厚）；鞋/包/配饰材质选填。 */
export const CLOTHING_CATEGORIES: readonly WardrobeCategory[] = ["top", "bottom", "outerwear"];

export function isClothingCategory(category: WardrobeCategory): boolean {
  return (CLOTHING_CATEGORIES as readonly string[]).includes(category);
}

// --- 适穿天气：用户上传时必选，表示「什么时候能穿」（与颜色无关） ---
export const SEASON_TAGS = ["spring", "summer", "autumn", "winter", "universal"] as const;
export type WardrobeSeasonTag = (typeof SEASON_TAGS)[number];

export const SEASON_TAG_LABELS: Record<WardrobeSeasonTag, string> = {
  spring: "春季",
  summer: "夏季",
  autumn: "秋季",
  winter: "冬季",
  universal: "四季通用",
};

// --- A04 版型候选：由 mask bbox 高/宽比推算，用户可修正 ---
export const FIT_TYPES = ["short", "regular", "long"] as const;
export type FitType = (typeof FIT_TYPES)[number];

export const FIT_TYPE_LABELS: Record<FitType, string> = {
  short: "短款",
  regular: "常规",
  long: "长款",
};

// --- A04 图案候选：由主色量化分布推算，用户可修正 ---
export const PATTERN_TYPES = ["solid", "patterned"] as const;
export type PatternType = (typeof PATTERN_TYPES)[number];

export const PATTERN_TYPE_LABELS: Record<PatternType, string> = {
  solid: "纯色",
  patterned: "印花/图案",
};

// --- 薄厚：不落库，由材质自动映射 ---
export const WARDROBE_THICKNESS = ["light", "medium", "heavy"] as const;
export type WardrobeThickness = (typeof WARDROBE_THICKNESS)[number];

export const WARDROBE_THICKNESS_LABELS: Record<WardrobeThickness, string> = {
  light: "轻薄",
  medium: "适中",
  heavy: "厚实",
};

/**
 * 服装材质（上装/下装/外套必选）：按薄厚分三组。
 * 列表已细到能锁死厚度——针织拆薄/粗、牛仔拆中磅/重磅。
 */
export const CLOTHING_MATERIALS_BY_THICKNESS: Record<WardrobeThickness, readonly string[]> = {
  // 轻薄：衬衫/连衣裙/夏装主体面料
  light: [
    "雪纺",
    "真丝",
    "亚麻",
    "府绸",
    "薄针织",
    "欧根纱",
    "泡泡纱",
    "天丝/莱赛尔",
    "莫代尔",
    "薄棉麻",
  ],
  // 适中：常规衬衫/夹克/裤装
  medium: [
    "常规棉",
    "牛津纺",
    "青年布",
    "法兰绒",
    "华夫格",
    "灯芯绒",
    "天鹅绒",
    "仿麂皮",
    "牛仔中磅",
    "化纤混纺",
  ],
  // 厚实：外套/冬装
  heavy: ["毛呢", "羊毛", "羊羔绒", "粗针织", "羽绒", "抓绒", "仿皮草", "皮毛一体", "重磅牛仔"],
};

/** 鞋类材质（选填，不映射薄厚） */
export const SHOE_MATERIALS = [
  "牛皮",
  "羊皮",
  "麂皮/反绒皮",
  "漆皮",
  "人造革",
  "帆布",
  "网面",
  "飞织/针织",
  "橡胶",
  "EVA/发泡底",
  "金属点缀",
] as const;

/** 包袋材质（选填，不映射薄厚） */
export const BAG_MATERIALS = [
  "牛皮",
  "羊皮",
  "麂皮/反绒皮",
  "人造革",
  "帆布",
  "尼龙",
  "斜纹布",
  "编织",
  "草编",
  "丝绒",
  "金属",
] as const;

/** 配饰材质（选填，不映射薄厚；帽/围巾/腰带/首饰/眼镜等） */
export const ACCESSORY_MATERIALS = [
  "金属",
  "合金",
  "珍珠",
  "水晶",
  "亚克力/树脂",
  "皮革",
  "帆布",
  "羊毛/羊绒",
  "真丝",
  "丝绒",
  "橡胶",
  "尼龙",
] as const;

/** 类别未定时的兜底材质表：三张非服装表的并集（去重） */
export const DEFAULT_MATERIALS: readonly string[] = Array.from(
  new Set([...SHOE_MATERIALS, ...BAG_MATERIALS, ...ACCESSORY_MATERIALS]),
);

/**
 * 非服装类按品类取材质候选：鞋→鞋材（皮/帆布/网面/橡胶底…）、包→包材
 * （皮/尼龙/编织…）、配饰→配饰材（金属/珍珠/羊毛…）。类别未定或非枚举值
 * 时用并集兜底。服装类走 CLOTHING_MATERIALS_BY_THICKNESS，不走这里。
 */
export function nonClothingMaterials(
  category: WardrobeCategory | "" | null | undefined,
): readonly string[] {
  switch (category) {
    case "shoes":
      return SHOE_MATERIALS;
    case "bag":
      return BAG_MATERIALS;
    case "accessories":
      return ACCESSORY_MATERIALS;
    default:
      return DEFAULT_MATERIALS;
  }
}

export const MATERIAL_THICKNESS: Record<string, WardrobeThickness> = {
  // light
  雪纺: "light",
  真丝: "light",
  亚麻: "light",
  府绸: "light",
  薄针织: "light",
  欧根纱: "light",
  泡泡纱: "light",
  "天丝/莱赛尔": "light",
  莫代尔: "light",
  薄棉麻: "light",
  // medium
  常规棉: "medium",
  牛津纺: "medium",
  青年布: "medium",
  法兰绒: "medium",
  华夫格: "medium",
  灯芯绒: "medium",
  天鹅绒: "medium",
  仿麂皮: "medium",
  牛仔中磅: "medium",
  化纤混纺: "medium",
  // heavy
  毛呢: "heavy",
  羊毛: "heavy",
  羊羔绒: "heavy",
  粗针织: "heavy",
  羽绒: "heavy",
  抓绒: "heavy",
  仿皮草: "heavy",
  皮毛一体: "heavy",
  重磅牛仔: "heavy",
};

/** 材质 → 薄厚，未知材质返回空串。 */
export function thicknessOfMaterial(material: string): WardrobeThickness | "" {
  const found = MATERIAL_THICKNESS[material];
  return found ?? "";
}

// --- 拥有状态（A05 实体衣橱与心愿清单；D 契约三态：全部/已拥有/心愿清单） ---
// 双表下由表区分：cs_wardrobe_items = owned，cs_wardrobe_wishlist = wished；
// ownership 由 API 层投影，真实推荐只取 owned（GET /api/wardrobe 默认 scope=owned）。
export const WARDROBE_OWNERSHIPS = ["owned", "wished"] as const;
export type WardrobeOwnership = (typeof WARDROBE_OWNERSHIPS)[number];

export const WARDROBE_OWNERSHIP_LABELS: Record<WardrobeOwnership, string> = {
  owned: "已拥有",
  wished: "心愿清单",
};

/** GET /api/wardrobe 的查询范围：默认 owned（真实推荐链路零改动）。 */
export const WARDROBE_SCOPES = ["owned", "wished", "all"] as const;
export type WardrobeScope = (typeof WARDROBE_SCOPES)[number];

// --- 来源（A02 预留：本阶段只有 local，community 留给 A08 社区导入） ---
export const WARDROBE_SOURCE_TYPES = ["local", "community"] as const;
export type WardrobeSourceType = (typeof WARDROBE_SOURCE_TYPES)[number];

// --- 衣橱单品（完整形态，前端展示用） ---
export const WardrobeItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(WARDROBE_CATEGORIES),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  colorSeason: z.string().default(""),
  // 适穿天气：可多选（如 ["spring","summer"]），至少 1 个
  seasonTag: z.array(z.enum(SEASON_TAGS)).default([]),
  imageUrl: z.string(),
  material: z.string().default(""),
  occasions: z.array(z.string()).default([]),
  // A04：原图裁剪（与标准化卡片 imageUrl 分开保存）
  cropImageUrl: z.string().optional(),
  secondaryColorHex: z.string().optional(),
  fitType: z.enum(FIT_TYPES).optional(),
  patternType: z.enum(PATTERN_TYPES).optional(),
  brand: z.string().optional(),
  // A05：拥有状态（API 层投影，实体衣橱=owned / 心愿单=wished）与来源
  ownership: z.enum(WARDROBE_OWNERSHIPS).optional(),
  sourceType: z.enum(WARDROBE_SOURCE_TYPES).optional(),
  sourcePostId: z.string().optional(),
  createdAt: z.string().optional(),
});
export type WardrobeItem = z.infer<typeof WardrobeItemSchema>;

// --- 发给 LLM 的衣橱摘要（去掉图片等大字段，只保留决策所需信息） ---
// seasonTag = 适穿天气（可多选）；thickness 由 material 映射得出；colorSeason 为落库的色彩季型
export const WardrobeItemSummarySchema = z.object({
  itemId: z.string(),
  name: z.string(),
  category: z.enum(WARDROBE_CATEGORIES),
  colorHex: z.string(),
  colorSeason: z.string().default(""),
  seasonTag: z.array(z.enum(SEASON_TAGS)).default([]),
  material: z.string().default(""),
  thickness: z.string().default(""),
});
export type WardrobeItemSummary = z.infer<typeof WardrobeItemSummarySchema>;

export function toWardrobeSummary(item: WardrobeItem): WardrobeItemSummary {
  return {
    itemId: item.id,
    name: item.name,
    category: item.category,
    colorHex: item.colorHex,
    colorSeason: item.colorSeason ?? "",
    seasonTag: item.seasonTag,
    material: item.material ?? "",
    thickness: thicknessOfMaterial(item.material ?? ""),
  };
}
