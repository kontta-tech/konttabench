/**
 * Raster renderer: draws a text layout with the bitmap font, then degrades it the way a scanner or a
 * phone camera does (rotation, blur, paper texture, specks, uneven light and shadow, thermal fading,
 * JPEG-like block quantisation). Every random choice comes from the seeded `Rng`; every computation uses
 * IEEE-754 + − × ÷ and √ only (sine and cosine are computed here by series), so the pixels, and therefore
 * the PNG bytes, are identical on every machine.
 */
import { Rng } from '../sim/rng';
import { encodePngGray } from './bytes';
import { CELL_H, CELL_W, glyph } from './font';

export interface TextOp {
  kind: 'text';
  row: number;
  col: number;
  text: string;
  bold?: boolean;
}
export interface RuleOp {
  kind: 'rule';
  row: number;
  col0: number;
  col1: number;
}
export type LayoutOp = TextOp | RuleOp;

export interface GridLayout {
  cols: number;
  rows: number;
  ops: LayoutOp[];
}

/** The text drawn on the image, line by line (the sidecar the fidelity tests compare with the source facts). */
export function drawnLines(l: GridLayout): string[] {
  const byRow = new Map<number, TextOp[]>();
  for (const op of l.ops) if (op.kind === 'text') byRow.set(op.row, [...(byRow.get(op.row) ?? []), op]);
  return [...byRow.keys()]
    .sort((a, b) => a - b)
    .map((r) => {
      let line = '';
      for (const op of byRow.get(r)!.sort((a, b) => a.col - b.col)) line = `${line.padEnd(op.col, ' ')}${op.text}`;
      return line.trimEnd();
    });
}

const TAU = 6.283185307179586;

/** cos by range reduction and a Taylor series: + − × ÷ only, so the result is the same on every platform. */
export function detCos(x: number): number {
  const r = x - TAU * Math.round(x / TAU);
  const r2 = r * r;
  let term = 1;
  let sum = 1;
  for (let k = 1; k <= 18; k++) {
    term *= -r2 / ((2 * k - 1) * (2 * k));
    sum += term;
  }
  return sum;
}
export function detSin(x: number): number {
  return detCos(x - TAU / 4);
}

const unit = (rng: Rng): number => rng.int(0, 1_000_000) / 1_000_000;
const between = (rng: Rng, lo: number, hi: number): number => lo + (hi - lo) * unit(rng);

export type RasterStyle = 'scan' | 'photo' | 'thermal';

export interface Raster {
  width: number;
  height: number;
  pixels: Uint8Array;
}

interface Plane {
  w: number;
  h: number;
  v: Float64Array;
}

/** Ink coverage (0 paper … 1 ink) of the layout at `scale` pixels per font pixel. */
export function inkPlane(l: GridLayout, scale: number, margin: number, o: { dropout?: Rng; dropoutRate?: number } = {}): Plane {
  const w = l.cols * CELL_W * scale + 2 * margin;
  const h = l.rows * (CELL_H + 2) * scale + 2 * margin;
  const v = new Float64Array(w * h);
  const dot = (px: number, py: number): void => {
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const x = px + dx;
      const y = py + dy;
      if (x >= 0 && y >= 0 && x < w && y < h) v[y * w + x] = 1;
    }
  };
  for (const op of l.ops) {
    const y0 = margin + op.row * (CELL_H + 2) * scale;
    if (op.kind === 'rule') {
      const yy = y0 + Math.floor((CELL_H * scale) / 2);
      for (let x = margin + op.col0 * CELL_W * scale; x < margin + op.col1 * CELL_W * scale; x++) for (let t = 0; t < Math.max(1, scale - 1); t++) v[(yy + t) * w + x] = 1;
      continue;
    }
    let col = op.col;
    for (const ch of op.text) {
      const g = glyph(ch);
      const x0 = margin + col * CELL_W * scale;
      for (let gy = 0; gy < CELL_H; gy++) {
        const row = g[gy]!;
        for (let gx = 0; gx < 5; gx++) {
          if (row[gx] !== '#') continue;
          if (o.dropout !== undefined && o.dropout.int(1, 1000) <= (o.dropoutRate ?? 0)) continue;
          dot(x0 + gx * scale, y0 + gy * scale);
          if (op.bold === true) dot(x0 + gx * scale + 1, y0 + gy * scale);
        }
      }
      col++;
    }
  }
  return { w, h, v };
}

/** Separable [1 2 1]/4 blur, `passes` times. */
function blur(p: Plane, passes: number): void {
  const tmp = new Float64Array(p.v.length);
  for (let k = 0; k < passes; k++) {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      const l = x > 0 ? p.v[i - 1]! : p.v[i]!;
      const r = x < p.w - 1 ? p.v[i + 1]! : p.v[i]!;
      tmp[i] = (l + 2 * p.v[i]! + r) / 4;
    }
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      const u = y > 0 ? tmp[i - p.w]! : tmp[i]!;
      const d = y < p.h - 1 ? tmp[i + p.w]! : tmp[i]!;
      p.v[i] = (u + 2 * tmp[i]! + d) / 4;
    }
  }
}

/** Smooth random field in [-1, 1] (bilinear value noise on a coarse grid). */
function valueNoise(rng: Rng, w: number, h: number, cell: number): Float64Array {
  const gw = Math.floor(w / cell) + 2;
  const gh = Math.floor(h / cell) + 2;
  const g = new Float64Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = between(rng, -1, 1);
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = Math.floor(y / cell);
    const fy = (y - gy * cell) / cell;
    for (let x = 0; x < w; x++) {
      const gx = Math.floor(x / cell);
      const fx = (x - gx * cell) / cell;
      const a = g[gy * gw + gx]!;
      const b = g[gy * gw + gx + 1]!;
      const c = g[(gy + 1) * gw + gx]!;
      const d = g[(gy + 1) * gw + gx + 1]!;
      out[y * w + x] = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    }
  }
  return out;
}

const JPEG_LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const DCT = (() => {
  const c = new Float64Array(64);
  for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) c[u * 8 + x] = (u === 0 ? Math.sqrt(1 / 8) : Math.sqrt(2 / 8)) * detCos(((2 * x + 1) * u * Math.PI) / 16);
  return c;
})();

/** JPEG-like loss: 8×8 DCT, quantisation with the standard luminance table at `quality`, inverse DCT. */
function jpegish(g: Float64Array, w: number, h: number, quality: number): void {
  const s = quality < 50 ? 50 / quality : (200 - 2 * quality) / 100;
  const q = JPEG_LUMA.map((x) => Math.max(1, Math.floor(x * s + 0.5)));
  const blk = new Float64Array(64);
  const tmp = new Float64Array(64);
  for (let by = 0; by + 8 <= h; by += 8) for (let bx = 0; bx + 8 <= w; bx += 8) {
    let mn = 255;
    let mx = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = g[(by + y) * w + bx + x]!;
      blk[y * 8 + x] = v - 128;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    if (mx - mn < 2) continue; // a flat block keeps only its DC term: unchanged
    for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) {
      let a = 0;
      for (let y = 0; y < 8; y++) a += DCT[u * 8 + y]! * blk[y * 8 + x]!;
      tmp[u * 8 + x] = a;
    }
    for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) {
      let a = 0;
      for (let x = 0; x < 8; x++) a += DCT[v * 8 + x]! * tmp[u * 8 + x]!;
      const qq = q[u * 8 + v]!;
      blk[u * 8 + v] = Math.round(a / qq) * qq;
    }
    for (let y = 0; y < 8; y++) for (let v = 0; v < 8; v++) {
      let a = 0;
      for (let u = 0; u < 8; u++) a += DCT[u * 8 + y]! * blk[u * 8 + v]!;
      tmp[y * 8 + v] = a;
    }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      let a = 0;
      for (let v = 0; v < 8; v++) a += DCT[v * 8 + x]! * tmp[y * 8 + v]!;
      g[(by + y) * w + bx + x] = a + 128;
    }
  }
}

export interface RasterParams {
  style: RasterStyle;
  rotationDeg: number;
  blurPasses: number;
  shadow: number;
  texture: number;
  specks: number;
  jpegQuality: number;
}

/** Draws and degrades a layout. Returns the pixels and the parameters drawn (recorded for audit). */
export function rasterize(l: GridLayout, style: RasterStyle, rng: Rng): { raster: Raster; params: RasterParams } {
  const thermal = style === 'thermal';
  const scale = 2;
  const margin = thermal ? 12 : 40;
  const ink = inkPlane(l, scale, margin, thermal ? { dropout: rng.fork('dropout'), dropoutRate: rng.int(5, 30) } : {});
  const params: RasterParams = {
    style,
    rotationDeg: style === 'scan' ? between(rng, -1, 1) : between(rng, -2, 2),
    blurPasses: style === 'scan' ? 1 : rng.int(1, 2),
    shadow: style === 'scan' ? between(rng, 0.05, 0.15) : between(rng, 0.15, 0.32),
    texture: between(rng, 2, 6),
    specks: rng.int(2, 6),
    jpegQuality: rng.int(70, 88),
  };
  blur(ink, params.blurPasses);

  // Paper: tone, texture, ink darkness (thermal ink fades along the ticket).
  const paperTone = thermal ? between(rng, 236, 246) : between(rng, 238, 250);
  const inkTone = thermal ? between(rng, 60, 95) : between(rng, 20, 45);
  const fade = thermal ? valueNoise(rng.fork('fade'), ink.w, ink.h, 90) : undefined;
  const tex = valueNoise(rng.fork('texture'), ink.w, ink.h, 24);
  const paper = new Float64Array(ink.w * ink.h);
  for (let i = 0; i < paper.length; i++) {
    const it = fade === undefined ? inkTone : inkTone + 35 * (0.5 + 0.5 * fade[i]!);
    paper[i] = paperTone + params.texture * tex[i]! - ink.v[i]! * (paperTone - it);
  }

  // Canvas: a scan is the page itself; a photo shows the paper on a darker surface.
  const border = style === 'scan' ? 0 : 36;
  const W = ink.w + 2 * border;
  const H = ink.h + 2 * border;
  const bgTone = between(rng, 70, 120);
  const bgTex = valueNoise(rng.fork('bg'), W, H, 40);
  const a = (params.rotationDeg * Math.PI) / 180;
  const ca = detCos(a);
  const sa = detSin(a);
  const cx = W / 2;
  const cy = H / 2;
  const out = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // Inverse rotation about the canvas centre, then into paper coordinates.
    const dx = x - cx;
    const dy = y - cy;
    const px = ca * dx + sa * dy + ink.w / 2;
    const py = -sa * dx + ca * dy + ink.h / 2;
    let v: number;
    if (px < 0 || py < 0 || px > ink.w - 1 || py > ink.h - 1) {
      v = style === 'scan' ? paperTone : bgTone + 8 * bgTex[y * W + x]!;
    } else {
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const fx = px - x0;
      const fy = py - y0;
      const x1 = Math.min(x0 + 1, ink.w - 1);
      const y1 = Math.min(y0 + 1, ink.h - 1);
      v = paper[y0 * ink.w + x0]! * (1 - fx) * (1 - fy) + paper[y0 * ink.w + x1]! * fx * (1 - fy) + paper[y1 * ink.w + x0]! * (1 - fx) * fy + paper[y1 * ink.w + x1]! * fx * fy;
    }
    out[y * W + x] = v;
  }

  // Uneven light: a linear shadow from one side (a hand, the scanner lid) and a soft vignette.
  const dir = rng.int(0, 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = dir === 0 ? x / W : dir === 1 ? 1 - x / W : dir === 2 ? y / H : 1 - y / H;
    const ex = (x - cx) / cx;
    const ey = (y - cy) / cy;
    const vig = 1 - 0.06 * (ex * ex + ey * ey);
    out[y * W + x] = out[y * W + x]! * (1 - params.shadow * t * t) * vig;
  }

  // Specks of dust.
  const n = Math.floor((W * H * params.specks) / 100_000);
  for (let k = 0; k < n; k++) {
    const x = rng.int(0, W - 2);
    const y = rng.int(0, H - 2);
    const d = between(rng, 40, 110);
    out[y * W + x] = out[y * W + x]! - d;
    if (rng.chance(1, 2)) out[y * W + x + 1] = out[y * W + x + 1]! - d / 2;
  }

  jpegish(out, W, H, params.jpegQuality);
  const pixels = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) pixels[i] = Math.max(0, Math.min(255, Math.round(out[i]!)));
  return { raster: { width: W, height: H, pixels }, params };
}

export function rasterPng(r: Raster): Uint8Array {
  return encodePngGray(r.width, r.height, r.pixels);
}

/** An undegraded rendering (scale 1, no margin): the decoder test reads it back glyph by glyph. */
export function cleanRaster(l: GridLayout): Raster {
  const p = inkPlane(l, 1, 0);
  const pixels = new Uint8Array(p.w * p.h);
  for (let i = 0; i < pixels.length; i++) pixels[i] = p.v[i]! > 0 ? 0 : 255;
  return { width: p.w, height: p.h, pixels };
}
