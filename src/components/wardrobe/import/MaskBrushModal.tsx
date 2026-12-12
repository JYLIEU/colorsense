"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, RotateCcw, X } from "lucide-react";

interface MaskBrushModalProps {
  /** 涂抹保留模式的底图：用户上传的原始照片 */
  imageSrc: string;
  /** 擦除模式的底图：当前抠图结果（透明 PNG）。传入才出现「擦除多余」开关 */
  eraseBase?: string;
  onConfirm: (maskDataUri: string) => void;
  onCancel: () => void;
}

/** natural 坐标系点列 */
interface Stroke {
  points: { x: number; y: number }[];
}

/** 加载图片 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}

/**
 * 抠图修正弹窗，两种画笔涂抹模式（两模式笔触坐标系不同，切换会清空已画笔触）：
 * - 涂抹保留：在原图上用画笔涂抹要留下的区域，可反复涂抹（重叠区域都保留），
 *   未涂部分全透明。适合模型把衣物漏抠、或多框了多件衣物时重画。
 * - 擦除多余：画在当前抠图上，涂到的区域变透明。
 *   适合检测多框了衣架、阴影、另一件衣物等。
 */
export function MaskBrushModal({ imageSrc, eraseBase, onConfirm, onCancel }: MaskBrushModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<{ ox: number; oy: number; scale: number; nw: number; nh: number } | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);
  const [producing, setProducing] = useState(false);
  /** 模式开关：有当前抠图才允许擦除，否则只有涂抹保留 */
  const [mode, setMode] = useState<"keep" | "erase">("keep");
  /** 笔刷粗细三档（按图片短边百分比折算，适配不同分辨率） */
  const [brushLevel, setBrushLevel] = useState<0 | 1 | 2>(1);
  const drawingRef = useRef(false);

  /** 笔刷直径（natural 像素）：短边 2%/5%/8% */
  const brushSize = view ? Math.max(6, Math.min(view.nw, view.nh) * (0.02 + 0.03 * brushLevel)) : 24;

  // 当前模式展示的底图（笔触与合成结果共用同一张图，坐标天然一致）
  const displaySrc = mode === "erase" && eraseBase ? eraseBase : imageSrc;

  function switchMode(next: "keep" | "erase") {
    if (next === mode) return;
    setMode(next);
    // 底图变了，旧笔触坐标系作废
    setStrokes([]);
    setCurrentStroke(null);
  }

  const measure = useCallback(() => {
    const el = containerRef.current;
    const img = imgRef.current;
    if (!el || !img || !img.naturalWidth) return;
    const rect = el.getBoundingClientRect();
    const cw = rect.width;
    const ch = rect.height;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const scale = Math.min(cw / nw, ch / nh);
    const rw = nw * scale;
    const rh = nh * scale;
    setView({ ox: (cw - rw) / 2, oy: (ch - rh) / 2, scale, nw, nh });
  }, []);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const toNatural = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      if (!view || !containerRef.current) return null;
      const rect = containerRef.current.getBoundingClientRect();
      const rx = (clientX - rect.left - view.ox) / view.scale;
      const ry = (clientY - rect.top - view.oy) / view.scale;
      return {
        x: Math.max(0, Math.min(view.nw, rx)),
        y: Math.max(0, Math.min(view.nh, ry)),
      };
    },
    [view],
  );

  /** 把已有笔触重绘到叠加画布（渲染坐标系，圆头笔迹 = 涂抹区域预览） */
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 擦除模式用红色笔触提示「涂到的地方会删掉」
    const tint = mode === "erase" ? "244,63,94" : "99,102,241";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize * view.scale;
    ctx.strokeStyle = `rgba(${tint},0.32)`;
    ctx.fillStyle = `rgba(${tint},0.32)`;
    const all = [...strokes, ...(currentStroke ? [currentStroke] : [])];
    for (const stroke of all) {
      if (stroke.points.length < 1) continue;
      const toScreen = (p: { x: number; y: number }) => ({
        x: p.x * view.scale + view.ox,
        y: p.y * view.scale + view.oy,
      });
      ctx.beginPath();
      if (stroke.points.length === 1) {
        // 单击：也落下一笔圆点（画笔语义）
        const p = toScreen(stroke.points[0]);
        ctx.arc(p.x, p.y, (brushSize * view.scale) / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const first = toScreen(stroke.points[0]);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < stroke.points.length; i++) {
        const p = toScreen(stroke.points[i]);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }, [strokes, currentStroke, view, brushSize, mode]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!view || producing) return;
    const p = toNatural(event.clientX, event.clientY);
    if (!p) return;
    containerRef.current?.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    setCurrentStroke({ points: [p] });
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!drawingRef.current || !view) return;
    const p = toNatural(event.clientX, event.clientY);
    if (!p) return;
    setCurrentStroke((prev) => {
      if (!prev) return prev;
      const last = prev.points[prev.points.length - 1];
      // 渲染 3px 以上的位移才记录，避免点列过长
      if (Math.hypot(p.x - last.x, p.y - last.y) * view.scale < 3) return prev;
      return { points: [...prev.points, p] };
    });
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    drawingRef.current = false;
    containerRef.current?.releasePointerCapture(event.pointerId);
    setCurrentStroke((prev) => {
      if (prev && prev.points.length >= 1) {
        setStrokes((strokes) => [...strokes, prev]);
      }
      return null;
    });
  }

  function undoLastStroke() {
    setStrokes((strokes) => strokes.slice(0, -1));
  }

  async function handleConfirm() {
    const image = await loadImage(displaySrc).catch(() => null);
    if (!image || strokes.length === 0) return;
    setProducing(true);
    try {
      const nw = image.naturalWidth;
      const nh = image.naturalHeight;

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = nw;
      maskCanvas.height = nh;
      const maskCtx = maskCanvas.getContext("2d");
      if (!maskCtx) throw new Error("mask canvas 不可用");
      maskCtx.fillStyle = "#000";
      maskCtx.fillRect(0, 0, nw, nh);
      // 按笔迹线条涂抹：圆头粗线，来回重叠的笔迹天然并集；单点也涂一个圆。
      maskCtx.fillStyle = "#fff";
      maskCtx.strokeStyle = "#fff";
      maskCtx.lineCap = "round";
      maskCtx.lineJoin = "round";
      maskCtx.lineWidth = brushSize;
      for (const stroke of strokes) {
        if (stroke.points.length < 1) continue;
        if (stroke.points.length === 1) {
          const p = stroke.points[0];
          maskCtx.beginPath();
          maskCtx.arc(p.x, p.y, brushSize / 2, 0, Math.PI * 2);
          maskCtx.fill();
          continue;
        }
        maskCtx.beginPath();
        const first = stroke.points[0];
        maskCtx.moveTo(first.x, first.y);
        for (let i = 1; i < stroke.points.length; i++) {
          const p = stroke.points[i];
          maskCtx.lineTo(p.x, p.y);
        }
        maskCtx.stroke();
      }

      const out = document.createElement("canvas");
      out.width = nw;
      out.height = nh;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("canvas 不可用");
      ctx.drawImage(image, 0, 0);
      // 涂抹保留：只留笔迹并集（destination-in）；擦除：删掉笔迹并集（destination-out）
      ctx.globalCompositeOperation = mode === "erase" ? "destination-out" : "destination-in";
      ctx.drawImage(maskCanvas, 0, 0);

      const dataUri = await new Promise<string>((resolve, reject) => {
        out.toBlob((blob) => {
          if (!blob) {
            reject(new Error("合成失败"));
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error("读取失败"));
          reader.readAsDataURL(blob);
        }, "image/png");
      });
      onConfirm(dataUri);
    } catch {
      onCancel();
    } finally {
      setProducing(false);
    }
  }

  const hasStrokes = strokes.length > 0 || currentStroke !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex w-full max-w-lg flex-col gap-4 overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-indigo-50 to-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              {mode === "erase" ? "擦除多余" : "涂抹保留"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {mode === "erase"
                ? "在当前抠图上涂抹，涂到的区域将变透明（如多框进来的衣架、阴影、另一件衣物）"
                : "按住并拖动画笔，涂到的地方都会保留；可反复涂抹衔接，没涂到的区域将变透明"}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="取消"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {eraseBase && (
          <div className="flex gap-1 px-5">
            <button
              type="button"
              onClick={() => switchMode("keep")}
              className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === "keep"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-indigo-100 bg-white text-indigo-700 hover:bg-indigo-50"
              }`}
            >
              涂抹保留
            </button>
            <button
              type="button"
              onClick={() => switchMode("erase")}
              className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === "erase"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "border border-rose-100 bg-white text-rose-700 hover:bg-rose-50"
              }`}
            >
              擦除多余
            </button>
          </div>
        )}

        <div className="flex items-center gap-3 px-5">
          <span className="text-xs font-semibold text-slate-500">笔刷粗细</span>
          <div className="flex gap-2">
            {([0, 1, 2] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setBrushLevel(lv)}
                aria-label={["细笔刷", "中笔刷", "粗笔刷"][lv]}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                  brushLevel === lv
                    ? "border-indigo-600 bg-indigo-50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <span
                  className={`block rounded-full ${brushLevel === lv ? "bg-indigo-600" : "bg-slate-400"}`}
                  style={{ width: 6 + lv * 4, height: 6 + lv * 4 }}
                />
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-400">来回反复涂，涂到的区域取并集</span>
        </div>

        <div
          ref={containerRef}
          className="relative h-96 w-full touch-none select-none overflow-hidden bg-slate-900"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={displaySrc}
            alt={mode === "erase" ? "擦除多余" : "涂抹保留"}
            onLoad={measure}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            draggable={false}
          />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>

        <div className="flex items-center justify-between gap-2 px-5 pb-5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium">
              已涂 {strokes.length} 笔
            </span>
            <button
              type="button"
              onClick={undoLastStroke}
              disabled={!hasStrokes || producing}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> 撤销
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={producing}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={producing || strokes.length === 0}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                mode === "erase"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              {producing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> 合成中…
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" /> {mode === "erase" ? "确认擦除" : "使用涂抹结果"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
