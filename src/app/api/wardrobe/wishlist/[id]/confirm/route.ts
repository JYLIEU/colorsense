import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";
import {
  getWishlistItem,
  inferColorSeason,
  moveWishlistItemToWardrobe,
  normalizeCategory,
  normalizeSeasonTags,
  type WishlistConfirmOverrides,
} from "@/lib/server/wardrobe";
import { PostgrestError } from "@/lib/server/pg";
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

/**
 * 确认拥有：心愿条目转入实体衣橱（跨表移动）。
 * 请求体全部可选：imageUrl / cropImageUrl（换实际照片，新图先经 /api/wardrobe/upload）
 * + name / category / colorHex / seasonTag / material / occasions 与 A04 属性修正。
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = params;
  if (!id) {
    return NextResponse.json({ success: false, error: "INVALID_PAYLOAD" }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const root = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>) : {};

  // 覆盖项严格校验（非法枚举/格式直接 400，不静默丢弃：确认是显式修正动作）
  const hasCategory = root.category !== undefined;
  const hasColorHex = root.colorHex !== undefined;
  const hasSeason = root.seasonTag !== undefined;
  const hasMaterial = root.material !== undefined;
  const hasFitType = root.fitType !== undefined;
  const hasPatternType = root.patternType !== undefined;
  const hasSecondaryColor = root.secondaryColorHex !== undefined;

  const category = normalizeCategory(root.category);
  const colorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.colorHex))
    ? asString(root.colorHex).toLowerCase()
    : "";
  const seasonTags = normalizeSeasonTags(root.seasonTag);
  const material = asString(root.material);
  const fitType = asString(root.fitType);
  const patternType = asString(root.patternType);
  const secondaryColorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.secondaryColorHex))
    ? asString(root.secondaryColorHex).toLowerCase()
    : "";

  if (hasCategory && !category) {
    return NextResponse.json({ success: false, error: "INVALID_CATEGORY" }, { status: 400 });
  }
  if (hasColorHex && !colorHex) {
    return NextResponse.json({ success: false, error: "INVALID_COLOR_HEX" }, { status: 400 });
  }
  if (hasSeason && seasonTags.length === 0) {
    return NextResponse.json({ success: false, error: "INVALID_SEASON_TAG" }, { status: 400 });
  }
  if (hasSecondaryColor && root.secondaryColorHex !== "" && !secondaryColorHex) {
    return NextResponse.json({ success: false, error: "INVALID_SECONDARY_COLOR" }, { status: 400 });
  }
  if (hasFitType && fitType !== "" && !FIT_TYPES.includes(fitType as FitType)) {
    return NextResponse.json({ success: false, error: "INVALID_FIT_TYPE" }, { status: 400 });
  }
  if (hasPatternType && patternType !== "" && !PATTERN_TYPES.includes(patternType as PatternType)) {
    return NextResponse.json({ success: false, error: "INVALID_PATTERN_TYPE" }, { status: 400 });
  }

  // 取原心愿条目做合并校验（服装类材质必填、适穿天气至少 1 个）
  const item = await getWishlistItem(id, user.uid);
  if (!item) {
    return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
  }
  const nextCategory = hasCategory && category ? category : item.category;
  const nextMaterial = hasMaterial ? material : item.material;
  const nextSeason = hasSeason ? seasonTags : item.seasonTag;
  if (isClothingCategory(nextCategory) && !nextMaterial) {
    return NextResponse.json({ success: false, error: "MISSING_MATERIAL" }, { status: 400 });
  }
  if (nextSeason.length === 0) {
    return NextResponse.json({ success: false, error: "INVALID_SEASON_TAG" }, { status: 400 });
  }

  const overrides: WishlistConfirmOverrides = {
    imageUrl: asString(root.imageUrl),
    cropImageUrl: asString(root.cropImageUrl),
    name: asString(root.name),
    material,
    occasions: asStringList(root.occasions),
    ...(hasCategory && category ? { category } : {}),
    ...(hasColorHex ? { colorHex } : {}),
    ...(hasSeason ? { seasonTag: nextSeason as WardrobeSeasonTag[] } : {}),
    ...(hasSecondaryColor && secondaryColorHex ? { secondaryColorHex } : {}),
    ...(hasFitType && fitType ? { fitType: fitType as FitType } : {}),
    ...(hasPatternType && patternType ? { patternType: patternType as PatternType } : {}),
    ...(root.brand !== undefined ? { brand: asString(root.brand) } : {}),
  };
  // 改主色：重算色彩季型（推理服务不可用时落空串，不阻塞转入）
  if (hasColorHex) {
    overrides.colorSeason = await inferColorSeason(colorHex);
  }

  try {
    const newId = await moveWishlistItemToWardrobe(id, user.uid, overrides);
    if (!newId) {
      return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ success: true, id: newId });
  } catch (err) {
    // 跨表移动无事务：插入成功但心愿条目移除失败 → 心愿条目保留，前端重试前先 GET 校验
    if (err instanceof Error && err.message === "WISHLIST_CONFIRM_INCONSISTENT") {
      return NextResponse.json(
        {
          success: false,
          error: "CONFIRM_INCONSISTENT",
          message: "已转入实体衣橱，但心愿单移除失败，请刷新后重试",
        },
        { status: 409 },
      );
    }
    if (err instanceof PostgrestError) {
      console.warn(`[wardrobe] wishlist confirm write failed (${err.code ?? err.status})`);
      return NextResponse.json(
        { success: false, error: "WISHLIST_UNAVAILABLE", message: "心愿单功能待数据库迁移" },
        { status: 503 },
      );
    }
    throw err;
  }
}
