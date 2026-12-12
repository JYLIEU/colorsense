"use client";

import { Users } from "lucide-react";
import type { ParsePerson } from "./types";

interface PersonPickerProps {
  imageUrl: string;
  persons: ParsePerson[];
  imageSize: { width: number; height: number } | null;
  onSelect: (personIndex: number) => void;
  disabled?: boolean;
}

/**
 * 多人图选择目标人物：叠加每个连通域的 bbox（imageSize 坐标系按百分比换算，
 * 等比缩放下与渲染尺寸无关），点击框或列表选人。
 */
export function PersonPicker({ imageUrl, persons, imageSize, onSelect, disabled }: PersonPickerProps) {
  const iw = imageSize?.width ?? 1;
  const ih = imageSize?.height ?? 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-sm text-indigo-700">
        <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>检测到 {persons.length} 位人物，点击图中框线或下方按钮选择要导入衣橱的人。</span>
      </div>

      <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="待选择人物" className="block h-auto w-full select-none" draggable={false} />
        {persons.map((person, index) => {
          const [x, y, w, h] = person.bbox;
          const active = !disabled;
          return (
            <button
              key={person.id}
              type="button"
              onClick={() => active && onSelect(index)}
              disabled={disabled}
              aria-label={`选择人物 ${index + 1}（占比 ${(person.maskRatio * 100).toFixed(0)}%）`}
              className="group absolute border-2 border-indigo-400 bg-indigo-400/15 transition hover:border-indigo-300 hover:bg-indigo-400/30 focus:border-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                left: `${(x / iw) * 100}%`,
                top: `${(y / ih) * 100}%`,
                width: `${(w / iw) * 100}%`,
                height: `${(h / ih) * 100}%`,
              }}
            >
              <span className="absolute left-1.5 top-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-xs font-bold text-white shadow">
                {index + 1}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        {persons.map((person, index) => (
          <button
            key={person.id}
            type="button"
            onClick={() => onSelect(index)}
            disabled={disabled}
            className="rounded-full border border-indigo-200 bg-white px-4 py-1.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            人物 {index + 1}
            <span className="ml-1.5 font-normal text-slate-400">
              占比 {(person.maskRatio * 100).toFixed(0)}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
