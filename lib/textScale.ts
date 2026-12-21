// Text size for the whole app, from the slider at the bottom of the Progress
// tab. Everything is sized in rem, so it's set as the page's root font size:
// a share of the browser's 16px. The default, 87.5% (14px), puts most text
// near the iPhone's own size. Kept in a cookie so the server renders it at
// the right size from the first paint.
export const TEXT_SCALE_COOKIE = "text-scale";
export const TEXT_SCALE_DEFAULT = 0.875;
export const TEXT_SCALE_MIN = 0.7;
export const TEXT_SCALE_MAX = 1.2;

export function parseTextScale(value: string | undefined): number {
  const n = Number(value);
  if (!value || !Number.isFinite(n)) return TEXT_SCALE_DEFAULT;
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, n));
}
