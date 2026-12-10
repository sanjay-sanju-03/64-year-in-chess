import type { CollectedYear } from "./types";
export const LAB_TABS = ["Overview", "Ratings", "Openings", "Activity", "Opponents", "Endings", "Games", "Share"] as const;
export type LabTab = (typeof LAB_TABS)[number];
export type RecapView = "intro" | "story" | "lab";
/** Reads the recap view from a query string: "?view=lab&tab=Ratings". Unknown values fall back to the intro. */
export function readRecapUrl(search: string): { view: RecapView; tab: LabTab } {
  const q = new URLSearchParams(search);
  const v = q.get("view");
  const t = q.get("tab");
  const tab = (LAB_TABS as readonly string[]).includes(t ?? "") ? (t as LabTab) : "Overview";
  return { view: v === "story" || v === "lab" ? v : "intro", tab };
}
export function recapSearch(view: RecapView, tab: LabTab): string {
  if (view === "intro") return "";
  if (view === "story") return "?view=story";
  return `?view=lab&tab=${encodeURIComponent(tab)}`;
}
/**
 * Collected years kept in memory for this tab, so Back/Forward or returning to a recap doesn't
 * download it again. Only the most recent few are kept: a busy year can be tens of MB.
 */
const MAX_CACHED_YEARS = 2;
const years = new Map<string, CollectedYear>();
const yearKey = (username: string, year: number) => `${username.toLowerCase()}/${year}`;
export function recallYear(username: string, year: number): CollectedYear | undefined {
  return years.get(yearKey(username, year));
}
export function rememberYear(username: string, year: number, data: CollectedYear): void {
  const k = yearKey(username, year);
  years.delete(k);
  years.set(k, data);
  while (years.size > MAX_CACHED_YEARS) years.delete(years.keys().next().value as string);
}
export function forgetYear(username: string, year: number): void {
  years.delete(yearKey(username, year));
}
