import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";
import {
  createUserWishlistItem,
  findWardrobeDuplicates,
  findWishlistDuplicates,
  inferColorSeason,
  normalizeCategory,
  normalizeSeasonTags,
} from "@/lib/server/wardrobe";
import type { WardrobeItemInput } from "@/lib/server/wardrobe";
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

/** 加入心愿清单：入参校验与实体 POST 一致；重复提示同表 + 跨表（实体衣橱）。 */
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

  // A05：心愿单是「想要的」，材质未知很常见，不强制（实体衣橱才必填）

  // 重复合并提示：心愿单同表 + 跨表实体衣橱；confirmDuplicate:true 时跳过
  if (root.confirmDuplicate !== true) {
    const duplicates = [
      ...(await findWishlistDuplicates(user.uid, category, colorHex)),
      ...(await findWardrobeDuplicates(user.uid, category, colorHex)),
    ];
    if (duplicates.length > 0) {
      return NextResponse.json(
        { success: false, error: "DUPLICATE_HINT", scope: "wishlist", duplicates },
        { status: 409 },
      );
    }
  }

  const colorSeason = await inferColorSeason(colorHex);
  // A04：原图裁剪与属性候选（全部可选；非法枚举直接丢弃）
  const cropImageUrl = asString(root.cropImageUrl);
  const secondaryColorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.secondaryColorHex))
    ? asString(root.secondaryColorHex).toLowerCase()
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
  try {
    const id = await createUserWishlistItem(user.uid, input);
    return NextResponse.json({ success: true, id });
  } catch (err) {
    // 心愿表不存在（云库未执行 A05 迁移）：写入明确报错，前端提示待迁移
    if (err instanceof PostgrestError) {
      console.warn(`[wardrobe] wishlist write failed (${err.code ?? err.status})`);
      return NextResponse.json(
        { success: false, error: "WISHLIST_UNAVAILABLE", message: "心愿单功能待数据库迁移" },
        { status: 503 },
      );
    }
    throw err;
  }
}
