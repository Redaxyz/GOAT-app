import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { ProfileSlug } from "@/lib/types";

const COOKIE_NAME = "goat_profile";

// Jack no longer uses the app (2026-12-21), so it always opens as Reda: no
// profile picker, whatever cookie the browser still has. Jack's profile and
// data stay in the database untouched.
export async function getActiveProfileSlug(): Promise<ProfileSlug | null> {
  // Still reads the cookie store so every page stays rendered per request
  // (live data), as it was when the profile came from the cookie.
  await cookies();
  return "ME";
}

export async function getActiveProfile() {
  const slug = await getActiveProfileSlug();
  if (!slug) return null;
  return prisma.profile.findUnique({ where: { slug } });
}

/** For pages that require a profile to be picked first; bounces back to "/" otherwise. */
export async function requireActiveProfile() {
  const profile = await getActiveProfile();
  if (!profile) redirect("/");
  return profile;
}

export async function setActiveProfileCookie(slug: ProfileSlug) {
  const store = await cookies();
  store.set(COOKIE_NAME, slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    // No maxAge: session cookie, cleared when the browser closes so the login
    // screen shows again next time instead of staying signed in indefinitely.
  });
}

export async function clearActiveProfileCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Ensures the two fixed profiles (Me / Friend) exist. Safe to call repeatedly. */
export async function ensureProfilesSeeded() {
  await prisma.profile.upsert({
    where: { slug: "ME" },
    update: { name: "Reda" },
    create: { slug: "ME", name: "Reda" },
  });
  await prisma.profile.upsert({
    where: { slug: "FRIEND" },
    update: { name: "Jack" },
    create: { slug: "FRIEND", name: "Jack" },
  });
}
