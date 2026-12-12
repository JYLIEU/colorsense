import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";

export const runtime = "nodejs";

/**
 * 代理推理服务 POST /flat：用户确认入库的单件卡片 → 完整平铺商品图。
 *
 * 拆分阶段（/parse）零 API 消耗；只有用户确定要入库的单品才在此调
 * Seedream，按需省额度（A03/A07）。
 */
export async function POST(request: Request) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let payload: { cardPng?: unknown; category?: unknown };
  try {
    payload = (await request.json()) as { cardPng?: unknown; category?: unknown };
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const { cardPng, category } = payload;
  if (typeof cardPng !== "string" || !cardPng.startsWith("data:image/")) {
    return NextResponse.json({ success: false, error: "MISSING_CARD_PNG" }, { status: 400 });
  }
  if (category != null && typeof category !== "string") {
    return NextResponse.json({ success: false, error: "INVALID_CATEGORY" }, { status: 400 });
  }

  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.INFERENCE_SERVICE_URL ?? "http://localhost:8000";
  try {
    const response = await fetch(`${base}/flat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardPng, category }),
      signal: AbortSignal.timeout(240000), // Seedream 生成 + 颜色校正
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json({ success: false, error: "FLAT_FAILED" }, { status: 502 });
    }

    const upstream = (await response.json()) as {
      success?: boolean;
      flatImage?: string;
      flatColor?: string;
      fallback?: string;
    };
    return NextResponse.json(upstream);
  } catch {
    // 推理服务不可达：降级，前端用真实像素卡片入库
    return NextResponse.json({ success: false, fallback: "cardPng", error: "INFERENCE_UNAVAILABLE" });
  }
}
