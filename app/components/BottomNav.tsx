"use client";

import type { ComponentType } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { switchProfile } from "@/app/actions";
import { HomeIcon, ChartIcon, CartIcon, DumbbellIcon, SwitchProfileIcon } from "@/app/components/icons";

// No Switch tab while the app only has one user (see lib/session.ts); flip
// back to true to bring it back.
const SHOW_SWITCH = false;
import SubmitButton from "@/app/components/SubmitButton";

type IconType = ComponentType<{ className?: string }>;
type TabItem =
  | { key: string; kind: "link"; href: string; label: string; Icon: IconType }
  | { key: string; kind: "switch"; label: string; Icon: IconType };

const HOME: TabItem = { key: "home", kind: "link", href: "/", label: "Home", Icon: HomeIcon };
const PROGRESS: TabItem = { key: "progress", kind: "link", href: "/progress", label: "Progress", Icon: ChartIcon };
const GROCERY: TabItem = { key: "grocery", kind: "link", href: "/grocery", label: "Grocery", Icon: CartIcon };
const FITNESS: TabItem = { key: "fitness", kind: "link", href: "/fitness", label: "Fitness", Icon: DumbbellIcon };
const SWITCH: TabItem = { key: "switch", kind: "switch", label: "Switch", Icon: SwitchProfileIcon };

export default function BottomNav({ mirrored }: { mirrored: boolean }) {
  const pathname = usePathname();
  const order: TabItem[] = (mirrored ? [GROCERY, FITNESS, HOME, PROGRESS, SWITCH] : [SWITCH, PROGRESS, HOME, FITNESS, GROCERY]).filter(
    (item) => SHOW_SWITCH || item.kind !== "switch"
  );

  return (
    <nav
      id="bottom-nav"
      className="news-bottom-nav fixed bottom-0 inset-x-0 z-40 border-t-4 border-double border-theme-accent bg-background"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="max-w-3xl mx-auto flex items-start">
        {order.map((item) => {
          if (item.kind === "switch") {
            return (
              <form key={item.key} action={switchProfile} className="flex-1">
                <SubmitButton
                  swapLabel={false}
                  className="w-full flex flex-col items-center gap-1.5 py-3.5 text-xs font-bold opacity-60 hover:opacity-100 active:scale-95 transition"
                  aria-label="Switch profile"
                  title="Switch profile"
                >
                  <SwitchProfileIcon className="w-7 h-7" />
                  {item.label}
                </SubmitButton>
              </form>
            );
          }

          // The page you're on pops up out of the bar as a filled box (white
          // in dark mode, black in light); the rest sit flat. Both take the
          // same room in the row (h-9 vs h-16 less -mt-7), so labels line up.
          const active = pathname === item.href;

          return (
            <Link
              key={item.key}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={`flex-1 flex flex-col items-center gap-1.5 py-3.5 text-xs font-bold transition-opacity ${
                active ? "opacity-100" : "opacity-60 hover:opacity-100"
              }`}
            >
              <span
                className={`nav-chip flex items-center justify-center transition-all duration-200 ${
                  active ? "-mt-7 w-16 h-16 border-4 bg-theme-accent text-theme-own" : "w-16 h-9"
                }`}
              >
                <item.Icon className="w-7 h-7" />
              </span>
              <span className="nav-label">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
