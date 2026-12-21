import { prisma } from "@/lib/prisma";
import { getFitnessData } from "@/lib/fitnessData";
import { buildMorningWorkoutMessage } from "@/lib/morningWorkout";
import { today } from "@/lib/date";
import type { ProfileSlug } from "@/lib/types";

/**
 * Morning workout push notification, sent through ntfy (https://ntfy.sh).
 *
 * Vercel Cron calls this daily at 11:00 and 12:00 UTC (see vercel.json),
 * since 7:00 in New York is 11:00 UTC in summer and 12:00 UTC in winter. Only
 * the call that lands in the 7 o'clock hour Eastern actually sends, so the
 * notification stays at 7 AM across the daylight-saving switch.
 *
 * Env:
 * - CRON_SECRET: Vercel sends it as a Bearer token on cron calls. Required.
 * - NTFY_TOPIC_ME / NTFY_TOPIC_FRIEND: the ntfy topic to notify for each
 *   profile. A profile with no topic set gets nothing. A topic name on the
 *   public ntfy.sh server works like a password, so keep it long and random.
 * - NTFY_SERVER: optional, defaults to https://ntfy.sh.
 *
 * Query params, for testing by hand with the same Bearer token:
 * - ?dry=1 returns the messages without sending them.
 * - ?force=1 sends right away, whatever the hour.
 */
const SEND_HOUR_ET = 7;
const PROFILE_SLUGS: ProfileSlug[] = ["ME"]; // Jack no longer uses the app

function easternHour(): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date()));
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry") === "1";
  const force = url.searchParams.get("force") === "1";
  const hour = easternHour();
  if (!dryRun && !force && hour !== SEND_HOUR_ET) {
    return Response.json({ skipped: `It's the ${hour}:00 hour in New York; this only sends in the ${SEND_HOUR_ET}:00 hour.` });
  }

  const server = (process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/+$/, "");
  const dateStr = today();
  const results: { profile: ProfileSlug; status: string; title?: string; body?: string }[] = [];

  for (const slug of PROFILE_SLUGS) {
    const topic = process.env[`NTFY_TOPIC_${slug}`];
    if (!topic) continue;

    const profile = await prisma.profile.findUnique({ where: { slug } });
    if (!profile) {
      results.push({ profile: slug, status: "no such profile" });
      continue;
    }

    const data = await getFitnessData(profile.id, slug);
    const message = buildMorningWorkoutMessage(data, dateStr, profile.morningMessage);
    if (dryRun) {
      results.push({ profile: slug, status: "dry run", ...message });
      continue;
    }

    // JSON publishing (rather than ntfy's header-based form) so titles and
    // bodies can hold any Unicode, like "×", without header encoding.
    const res = await fetch(server, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, title: message.title, message: message.body, tags: message.tags, click: `${url.origin}/`, priority: 4 }),
    });
    results.push({ profile: slug, status: res.ok ? "sent" : `ntfy error ${res.status}: ${await res.text()}` });
  }

  const failed = results.some((r) => r.status.startsWith("ntfy error"));
  return Response.json({ date: dateStr, results }, { status: failed ? 502 : 200 });
}
