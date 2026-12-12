import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";
import {
  deleteUserWishlistItem,
  inferColorSeason,
  listUserWishlistItems,
  normalizeCategory,
  normalizeSeasonTags,
  WISHLIST_TABLE,
} from "@/lib/server/wardrobe";
import { byId, byUser, pgUpdate, PostgrestError, type Filter } from "@/lib/server/pg";
import { FIT_TYPES, PATTERN_TYPES, isClothingCategory } from "@/lib/wardrobe-types";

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
 * 编辑心愿条目：可编辑字段与实体 PATCH 对齐（name/category/colorHex/seasonTag/material/occasions
 * + A04 属性列），越权返回 404。
 */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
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
  const hasName = root.name !== undefined;
  const hasCategory = root.category !== undefined;
  const hasColorHex = root.colorHex !== undefined;
  const hasSeason = root.seasonTag !== undefined;
  const hasMaterial = root.material !== undefined;
  const hasOccasions = root.occasions !== undefined;
  const hasCropImage = root.cropImageUrl !== undefined;
  const hasSecondaryColor = root.secondaryColorHex !== undefined;
  const hasFitType = root.fitType !== undefined;
  const hasPatternType = root.patternType !== undefined;
  const hasBrand = root.brand !== undefined;
  if (
    !hasName &&
    !hasCategory &&
    !hasColorHex &&
    !hasSeason &&
    !hasMaterial &&
    !hasOccasions &&
    !hasCropImage &&
    !hasSecondaryColor &&
    !hasFitType &&
    !hasPatternType &&
    !hasBrand
  ) {
    return NextResponse.json({ success: false, error: "INVALID_PAYLOAD" }, { status: 400 });
  }

  const name = asString(root.name);
  const category = normalizeCategory(root.category);
  const colorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.colorHex))
    ? asString(root.colorHex).toLowerCase()
    : "";
  const seasonTags = normalizeSeasonTags(root.seasonTag);
  const material = asString(root.material);
  const occasions = asStringList(root.occasions);
  const cropImageUrl = asString(root.cropImageUrl);
  const secondaryColorHex = /^#[0-9A-Fa-f]{6}$/.test(asString(root.secondaryColorHex))
    ? asString(root.secondaryColorHex).toLowerCase()
    : "";
  const fitType = asString(root.fitType);
  const patternType = asString(root.patternType);
  const brand = asString(root.brand);

  if (hasName && !name) {
    return NextResponse.json({ success: false, error: "INVALID_NAME" }, { status: 400 });
  }
  if (hasCategory && !category) {
    return NextResponse.json({ success: false, error: "INVALID_CATEGORY" }, { status: 400 });
  }
  if (hasColorHex && !colorHex) {
    return NextResponse.json({ success: false, error: "INVALID_COLOR_HEX" }, { status: 400 });
  }
  // 适穿天气多选：传了就必须至少 1 个合法值
  if (hasSeason && seasonTags.length === 0) {
    return NextResponse.json({ success: false, error: "INVALID_SEASON_TAG" }, { status: 400 });
  }
  if (hasSecondaryColor && root.secondaryColorHex !== "" && !secondaryColorHex) {
    return NextResponse.json({ success: false, error: "INVALID_SECONDARY_COLOR" }, { status: 400 });
  }
  if (hasFitType && fitType !== "" && !FIT_TYPES.includes(fitType as (typeof FIT_TYPES)[number])) {
    return NextResponse.json({ success: false, error: "INVALID_FIT_TYPE" }, { status: 400 });
  }
  if (hasPatternType && patternType !== "" && !PATTERN_TYPES.includes(patternType as (typeof PATTERN_TYPES)[number])) {
    return NextResponse.json({ success: false, error: "INVALID_PATTERN_TYPE" }, { status: 400 });
  }

  // 取原记录，确认归属与材质必填校验
  const items = await listUserWishlistItems(user.uid);
  const item = items.find((row) => row.id === id);
  if (!item) {
    return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
  }

  const nextCategory = hasCategory && category ? category : item.category;
  const isClothing = isClothingCategory(nextCategory);
  const nextMaterial = hasMaterial ? material : item.material;
  const nextSeason = hasSeason ? seasonTags : item.seasonTag;
  if (isClothing && !nextMaterial) {
    return NextResponse.json({ success: false, error: "MISSING_MATERIAL" }, { status: 400 });
  }
  if (!Array.isArray(nextSeason) || nextSeason.length === 0) {
    return NextResponse.json({ success: false, error: "INVALID_SEASON_TAG" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (hasName) patch.name = name;
  if (hasCategory) patch.category = nextCategory;
  if (hasSeason) patch.wearable_weather = seasonTags;
  if (hasMaterial) patch.material = material;
  if (hasOccasions) patch.occasions = occasions;
  if (hasCropImage) patch.crop_image_url = cropImageUrl || null;
  if (hasSecondaryColor) patch.secondary_color = secondaryColorHex;
  if (hasFitType) patch.fit_type = fitType;
  if (hasPatternType) patch.pattern_type = patternType;
  if (hasBrand) patch.brand = brand;
  // 改主色：重算色彩季型落库（推理服务不可用时落空串，不阻塞保存）
  if (hasColorHex) {
    patch.color_hex = colorHex;
    patch.color_season = await inferColorSeason(colorHex);
  }

  const filters: Filter[] = [...byId(id), byUser(user.uid)];
  try {
    const updated = await pgUpdate<{ id: string }>(WISHLIST_TABLE, filters, patch, { select: "id" });
    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ success: true, id });
  } catch (err) {
    // 心愿表不存在（云库未执行 A05 迁移）：写入明确报错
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

/** 从心愿单移除（与实体 DELETE 同样的越权保护）。 */
export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = params;
  if (!id) {
    return NextResponse.json({ success: false, error: "INVALID_PAYLOAD" }, { status: 400 });
  }

  // user_id 过滤已内置于删除条件，越权删除返回 404 而非泄露存在性
  try {
    const deleted = await deleteUserWishlistItem(id, user.uid);
    if (!deleted) {
      return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ success: true, id });
  } catch (err) {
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
