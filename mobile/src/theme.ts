/** Convert "#rrggbb" to "rgba(r,g,b,a)". Other formats are returned unchanged. */
export function hexAlpha(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
