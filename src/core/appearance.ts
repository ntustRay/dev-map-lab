export const appearanceKey = "dev-map-lab.appearance";
export type Appearance = "system" | "light" | "dark";

export function appearanceFrom(value: string | null | undefined): Appearance {
  return value === "dark" || value === "light" ? value : "system";
}

// The exported HTML restores an explicit choice before the first paint.
export const restoreAppearance = `try {
  const value = localStorage.getItem("${appearanceKey}");
  if (value === "light" || value === "dark") document.documentElement.dataset.appearance = value;
} catch {}`;
