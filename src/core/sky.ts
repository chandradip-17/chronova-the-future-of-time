/** Sky colours as a function of solar altitude. The whole interface sits on this. */
type Rgb = [number, number, number];
export type SkyColors = [top: string, middle: string, low: string];

const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

const DARK: [number, string, string, string][] = [
  [-90, '#05070e', '#080b14', '#0b1224'],
  [-18, '#060913', '#090e1c', '#0f1830'],
  [-10, '#080d1f', '#111a3b', '#232a5a'],
  [-5, '#0c1533', '#2b2a62', '#633c76'],
  [-1, '#122047', '#473566', '#8f4d5c'],
  [4, '#143158', '#3a5276', '#885a4b'],
  [12, '#123a63', '#1e547d', '#336d8c'],
  [90, '#0f3d69', '#1a5a88', '#28698f'],
];
const LIGHT: [number, string, string, string][] = [
  [-90, '#c3cee6', '#d6deef', '#e9eef7'],
  [-10, '#c6cdea', '#dcdcf0', '#ede6f2'],
  [-2, '#cfd3ee', '#efd9e2', '#fbe4d2'],
  [6, '#c3def3', '#e3e9f0', '#fbecd6'],
  [90, '#b4d9f3', '#d3e9f8', '#ecf5fb'],
];

export function skyColors(altitude: number, dark: boolean): SkyColors {
  const stops = dark ? DARK : LIGHT;
  let i = stops.findIndex((s) => s[0] >= altitude);
  i = Math.max(1, i === -1 ? stops.length - 1 : i);
  const a = stops[i - 1]!;
  const b = stops[i]!;
  const t = Math.min(1, Math.max(0, (altitude - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map((n) => {
    const from = hex(a[n] as string);
    const to = hex(b[n] as string);
    return `rgb(${from.map((v, k) => Math.round(v + (to[k]! - v) * t)).join(' ')})`;
  }) as SkyColors;
}

/** WCAG contrast ratio between two `rgb(r g b)` or hex colours. */
export function contrast(a: string, b: string): number {
  const luminance = (c: string) => {
    const rgb = c.startsWith('#') ? hex(c) : (c.match(/\d+/g)!.map(Number) as Rgb);
    const [r, g, bl] = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as Rgb;
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
