"use client";

import { useEffect } from "react";
import { DOCK_COOKIE, looksLikeDuo } from "@/lib/sideDock";

const hasCookie = () => document.cookie.split("; ").includes(`${DOCK_COOKIE}=side`);

// Keeps the dock cookie in step with the screen (reloading once when it
// changes, so the server marks the page from the start), then puts the tab
// bar in the status bar strip whenever iOS reports one on the right.
export default function DockMode() {
  useEffect(() => {
    const want = looksLikeDuo();
    if (want !== hasCookie()) {
      document.cookie = want ? `${DOCK_COOKIE}=side; path=/; max-age=31536000; samesite=lax` : `${DOCK_COOKIE}=; path=/; max-age=0`;
      // Only if it stuck, or a blocked cookie would reload forever.
      if (hasCookie() === want) window.location.reload();
      return;
    }
    if (!want) return;

    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;width:env(safe-area-inset-right)";
    document.body.appendChild(probe);
    const update = () => {
      if (probe.getBoundingClientRect().width >= 40) document.documentElement.dataset.dock = "side";
      else delete document.documentElement.dataset.dock;
    };
    update();

    // iOS can keep placing a fixed bar against the old screen after a
    // fold/unfold or rotation, so it scrolls with the page instead of
    // staying put, until something forces a fresh layout. Taking the bar
    // out of layout for an instant, plus a no-op scroll, re-anchors it.
    // Done a few times as the change settles (the scheduling app does the same).
    let timers: number[] = [];
    const reanchor = () => {
      const nav = document.getElementById("bottom-nav");
      if (!nav) return;
      nav.style.display = "none";
      void nav.offsetHeight;
      nav.style.display = "";
      window.scrollTo(window.scrollX, window.scrollY);
    };
    const onScreenChange = () => {
      update();
      timers.forEach((t) => window.clearTimeout(t));
      timers = [150, 400, 900, 1600].map((ms) => window.setTimeout(() => (update(), reanchor()), ms));
    };
    const vv = window.visualViewport;
    let lastWidth = vv ? Math.round(vv.width * vv.scale) : 0;
    const onVisualResize = () => {
      if (!vv) return;
      const width = Math.round(vv.width * vv.scale);
      if (Math.abs(width - lastWidth) < 2) return;
      lastWidth = width;
      onScreenChange();
    };
    reanchor();
    window.addEventListener("resize", onScreenChange);
    window.addEventListener("orientationchange", onScreenChange);
    window.addEventListener("pageshow", onScreenChange);
    vv?.addEventListener("resize", onVisualResize);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", onScreenChange);
      window.removeEventListener("orientationchange", onScreenChange);
      window.removeEventListener("pageshow", onScreenChange);
      vv?.removeEventListener("resize", onVisualResize);
      probe.remove();
    };
  }, []);

  return null;
}
