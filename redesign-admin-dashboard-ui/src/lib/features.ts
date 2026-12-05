export function hasFeature(code?: string): boolean {
  if (!code) return true;
  if (typeof window === "undefined") return true;
  const f = (window as any).CONFIG?.FEATURES as Record<string, boolean> | undefined;
  if (!f) return true;
  return f[code] !== false;
}
