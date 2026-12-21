import { prisma } from "@/lib/prisma";
import { toDateInputValue } from "@/lib/date";
import { beefRiceMaintenanceFrom } from "@/lib/nutrition";

/** Server-only: the day the ground beef and rice plan switched to maintenance for a profile (see beefRiceMaintenanceFrom), or null. */
export async function getBeefRiceMaintenanceFrom(profileId: string): Promise<string | null> {
  const logs = await prisma.weightLog.findMany({ where: { profileId }, select: { date: true, weightKg: true } });
  return beefRiceMaintenanceFrom(logs.map((l) => ({ date: toDateInputValue(l.date), weightKg: l.weightKg })));
}
