// padTint.ts — classes Tailwind (écrites en entier pour que Tailwind les garde) d'un pad
// à partir de la couleur dominante de sa recette.
// PUR.

export interface PadTint {
  color: string;
  textColor: string;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function padTintFor(hex: string): PadTint {
  const { h, s, v } = hexToHsv(hex);
  if (s < 0.15 && v > 0.8) return { color: "bg-white", textColor: "text-slate-800" };
  if (h < 20 || h >= 340) return { color: "bg-red-500", textColor: "text-red-100" };
  if (h < 45) return { color: "bg-orange-500", textColor: "text-orange-100" };
  if (h < 70) return { color: "bg-yellow-400", textColor: "text-yellow-900" };
  if (h < 165) return { color: "bg-emerald-500", textColor: "text-emerald-100" };
  if (h < 200) return { color: "bg-cyan-500", textColor: "text-cyan-100" };
  if (h < 260) return { color: "bg-blue-500", textColor: "text-blue-100" };
  if (h < 290) return { color: "bg-purple-500", textColor: "text-purple-100" };
  return { color: "bg-pink-500", textColor: "text-pink-100" };
}
