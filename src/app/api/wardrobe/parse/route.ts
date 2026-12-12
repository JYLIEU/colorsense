import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth-server";

export const runtime = "nodejs";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024; // 与推理服务 /parse 的上限一致

/** 代理推理服务 POST /parse：SCHP 人体解析 + 单品拆解（A02 导入流程）。 */
export async function POST(request: Request) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_FORM_DATA" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: "MISSING_FILE" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ success: false, error: "UNSUPPORTED_IMAGE_TYPE" }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ success: false, error: "IMAGE_TOO_LARGE" }, { status: 400 });
  }

  const rawPersonIndex = formData.get("personIndex");
  const personIndex =
    typeof rawPersonIndex === "string" && /^\d+$/.test(rawPersonIndex) ? Number(rawPersonIndex) : 0;

  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.INFERENCE_SERVICE_URL ?? "http://localhost:8000";
  try {
    const upstream = new FormData();
    upstream.append("image", file, file.name || "wardrobe.jpg");
    upstream.append("personIndex", String(personIndex));

    const response = await fetch(`${base}/parse`, {
      method: "POST",
      body: upstream,
      signal: AbortSignal.timeout(90000), // SCHP 同步解析 p50≈0.35s；首次调用含模型惰性加载
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json({ success: false, error: "PARSE_FAILED" }, { status: 502 });
    }

    const payload = (await response.json()) as {
      success?: boolean;
      persons?: unknown[];
      items?: unknown[];
      fallbackUsed?: string;
      personSelected?: number | null;
      imageSize?: { width: number; height: number };
      durationMs?: number;
    };

    if (!payload.success || !Array.isArray(payload.items)) {
      return NextResponse.json({ success: false, error: "PARSE_FAILED" }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      persons: Array.isArray(payload.persons) ? payload.persons : [],
      items: payload.items,
      fallbackUsed: payload.fallbackUsed ?? "none",
      personSelected: payload.personSelected ?? null,
      imageSize: payload.imageSize ?? null,
    });
  } catch {
    // 推理服务未启动 / 网络不可达：提示用户稍后重试
    return NextResponse.json({ success: false, error: "INFERENCE_UNAVAILABLE" }, { status: 502 });
  }
}
