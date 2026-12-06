// Forces all grey / dark text in PDF HTML to pure black (#000).
// Keeps white text (on dark bars) and vivid accent colours (red, gold, green) as they are.

function toRgb(c: string): [number, number, number] | null {
  const s = c.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split('').map((h) => parseInt(h + h, 16)) as [number, number, number];
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as [number, number, number];
  m = s.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (m) return [+m[1], +m[2], +m[3]];
  return null;
}

function shouldBeBlack(c: string): boolean {
  const rgb = toRgb(c);
  if (!rgb) return false;
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  if (l >= 0.9) return false; // white / near-white text on dark backgrounds
  if (l < 0.35) return true; // dark navy / charcoal → black
  return sat < 0.25; // greys → black; keep vivid accents
}

const COLOR_RE = /(^|[;{\s"'])color\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g;

export function inkBlack(html: string): string {
  const out = html.replace(COLOR_RE, (all, pre, col) =>
    shouldBeBlack(col) ? `${pre}color:#000` : all,
  );
  const css = `<style>
    .text-muted-foreground,[class*="text-gray-"],[class*="text-slate-"],[class*="text-zinc-"],[class*="text-neutral-"]{color:#000 !important}
    body{color:#000;-webkit-font-smoothing:antialiased}
    td,li,p,label{font-weight:500}
  </style>`;
  return /<\/head>/i.test(out) ? out.replace(/<\/head>/i, `${css}</head>`) : css + out;
}
