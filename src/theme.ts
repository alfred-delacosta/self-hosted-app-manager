import type { ResolvedTheme, ThemePreference } from "./types.js";

export function resolveTheme(preference: ThemePreference, osDark: boolean): ResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return osDark ? "dark" : "light";
}

export function isThemePreference(value: string): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}
