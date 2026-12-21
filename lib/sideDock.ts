// The iPhone Duo keeps its status bar (clock, Wi-Fi) in a strip down the
// right edge, open or closed, and the tab bar goes in that strip instead of
// along the bottom, the same as the MOS scheduling app. It's told apart by
// shape: about 2:3, squarer than any other iPhone, and smaller than an
// iPad. The server can't measure the screen, so the browser leaves this
// cookie for it (app/components/DockMode.tsx) and the layout marks the page
// data-dock="side" from the first paint.
export const DOCK_COOKIE = "dock";

export function looksLikeDuo(): boolean {
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  return navigator.maxTouchPoints > 0 && long <= 1100 && short / long >= 0.6;
}
