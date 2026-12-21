"use client";

import { useState } from "react";
import { TEXT_SCALE_COOKIE, TEXT_SCALE_DEFAULT, TEXT_SCALE_MAX, TEXT_SCALE_MIN } from "@/lib/textScale";

// The slider at the bottom of the Progress tab: resizes the app's text as
// it moves and remembers the choice (see lib/textScale.ts).
export default function TextSizeSlider({ initial }: { initial: number }) {
  const [scale, setScale] = useState(initial);

  const apply = (next: number) => {
    setScale(next);
    document.documentElement.style.fontSize = `${next * 100}%`;
    document.cookie = `${TEXT_SCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="text-xs font-bold" aria-hidden>A</span>
        <input
          type="range"
          aria-label="Text size"
          min={TEXT_SCALE_MIN}
          max={TEXT_SCALE_MAX}
          step={0.025}
          value={scale}
          onChange={(e) => apply(Number(e.target.value))}
          className="flex-1 accent-current"
        />
        <span className="text-xl font-bold" aria-hidden>A</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs opacity-70">
        <span>{Math.round(scale * 16)}px text ({Math.round((scale / TEXT_SCALE_DEFAULT) * 100)}% of standard)</span>
        <button type="button" onClick={() => apply(TEXT_SCALE_DEFAULT)} className="border border-theme-accent/50 px-2 py-0.5">
          Standard
        </button>
      </div>
    </div>
  );
}
