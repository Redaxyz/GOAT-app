import { today, dateOnly } from "@/lib/date";

// The masthead: a small dateline over the paper's name in blackletter,
// between a thin and a thick rule, like the front page of a newspaper.
export default function Nav() {
  const date = dateOnly(today());
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const issue = Math.round((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86400000);
  const dateline = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const volume = date.getUTCFullYear() - 2025;

  return (
    <header className="masthead max-w-3xl mx-auto w-full px-4 pt-4">
      <div className="news-kicker flex items-center justify-between gap-2 border-b border-theme-accent/60 pb-1">
        <span>Vol. {volume} · No. {issue}</span>
        <span className="hidden sm:inline">{dateline}</span>
        <span>Price: one rep</span>
      </div>
      <h1 className="masthead-title text-center leading-none py-2">The GOAT</h1>
      <div className="news-kicker flex items-center justify-center gap-2 border-y-4 border-double border-theme-accent py-1">
        <span className="sm:hidden">{dateline}</span>
        <span className="hidden sm:inline">The daily gazette of gains · Est. 2026</span>
      </div>
    </header>
  );
}
