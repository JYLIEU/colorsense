import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";
import {
  createUserWardrobeItem,
  findWardrobeDuplicates,
  inferColorSeason,
  listUserWardrobeItems,
  listUserWishlistItems,
  normalizeCategory,
  normalizeSeasonTags,
} from "@/lib/server/wardrobe";
import type { WardrobeItemInput } from "@/lib/server/wardrobe";
import {
  FIT_TYPES,
  PATTERN_TYPES,
  isClothingCategory,
  type FitType,
  type PatternType,
  type WardrobeSeasonTag,
} from "@/lib/wardrobe-types";

export const runtime = "nodejs";

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asStringList(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
    : [];
}

// 由主色推算色彩季型（落库用）：见 lib/server/wardrobe.ts 的 inferColorSeason

/**
 * GET：默认 scope=owned（真实推荐链路 /api/outfit-inspiration 零改动即天然排除未拥有）
 * scope=wished 只取心愿单；scope=all 两表合并按 created_at 降序，附 ownership 字段。
 */
export async function GET(request: Request) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  const scope = new URL(request.url).searchParams.get("scope");
  if (scope === "wished") {
    const items = (await listUserWishlistItems(user.uid)).map((item) => ({ ...item, ownership: "wished" as const }));
    return NextResponse.json({ success: true, items });
  }

  const owned = (await listUserWardrobeItems(user.uid)).map((item) => ({ ...item, ownership: "owned" as const }));
  if (scope === "all") {
    const wished = (await listUserWishlistItems(user.uid)).map((item) => ({ ...item, ownership: "wished" as const }));
    const items = [...owned, ...wished].sort((a, b) =>
      (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    );
    return NextResponse.json({ success: true, items });
  }

  return NextResponse.json({ success: true, items: owned });
}

export async function POST(request: Request) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const root = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>) : {};

  const category = normalizeCategory(root.category);
  // 适穿天气可多选；前端校验至少 1 个，后端容错：空时回落 universal
  const seasons = normalizeSeasonTags(root.seasonTag);
  const seasonTag: WardrobeSeasonTag[] = seasons.length > 0 ? seasons : ["universal"];
  const name = asString(root.name);
  // 统一小写后落库，保证重复检测（category + color_hex 精确匹配）不受大小写影响
  const colorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.colorHex))
    ? asString(root.colorHex).toLowerCase()
    : "";
  const imageUrl = asString(root.imageUrl);
  const material = asString(root.material);
  const occasions = asStringList(root.occasions);

  if (!name || !category || !colorHex || !imageUrl) {
    return NextResponse.json({ success: false, error: "INVALID_PAYLOAD" }, { status: 400 });
  }

  // 重复合并提示：同 user + 同 category + 同 color_hex；confirmDuplicate:true 时跳过
  if (root.confirmDuplicate !== true) {
    const duplicates = await findWardrobeDuplicates(user.uid, category, colorHex);
    if (duplicates.length > 0) {
      return NextResponse.json(
        { success: false, error: "DUPLICATE_HINT", scope: "wardrobe", duplicates },
        { status: 409 },
      );
    }
  }

  // 服装类（上装/下装/外套）材质必选：材质决定薄厚，是穿搭 AI 判断天气适配的关键
  if (isClothingCategory(category) && !material) {
    return NextResponse.json({ success: false, error: "MISSING_MATERIAL" }, { status: 400 });
  }

  const colorSeason = await inferColorSeason(colorHex);
  // A04：原图裁剪与属性候选（全部可选；非法枚举直接丢弃）
  const cropImageUrl = asString(root.cropImageUrl);
  const secondaryColorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.secondaryColorHex))
    ? asString(root.secondaryColorHex)
    : "";
  const fitType = asString(root.fitType);
  const patternType = asString(root.patternType);
  const brand = asString(root.brand);
  const input: WardrobeItemInput = {
    name,
    category,
    colorHex,
    colorSeason,
    seasonTag,
    imageUrl,
    material,
    occasions,
    ...(cropImageUrl ? { cropImageUrl } : {}),
    ...(secondaryColorHex ? { secondaryColorHex } : {}),
    ...(FIT_TYPES.includes(fitType as FitType) ? { fitType: fitType as FitType } : {}),
    ...(PATTERN_TYPES.includes(patternType as PatternType) ? { patternType: patternType as PatternType } : {}),
    ...(brand ? { brand } : {}),
  };
  const id = await createUserWardrobeItem(user.uid, input);

  return NextResponse.json({ success: true, id });
}
