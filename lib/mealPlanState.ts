import { prisma } from "@/lib/prisma";
import { toDateInputValue } from "@/lib/date";
import { beefRiceSwitches, type BeefRiceSwitches } from "@/lib/nutrition";

/** Server-only: when the ground beef and rice plan eased off for a profile (see beefRiceSwitches). */
export async function getBeefRiceSwitches(profileId: string): Promise<BeefRiceSwitches> {
  const logs = await prisma.weightLog.findMany({ where: { profileId }, select: { date: true, weightKg: true } });
  return beefRiceSwitches(logs.map((l) => ({ date: toDateInputValue(l.date), weightKg: l.weightKg })));
}
