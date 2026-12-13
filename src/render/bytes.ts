/**
 * Byte formats of the renderer, written by hand so the output is the same on every machine.
 *
 * Node's zlib is not used: its output depends on the bundled zlib build and on CPU features (match
 * finding differs between builds), so the sha256 of a PNG or an XLSX would not be reproducible. This
 * module has a small deterministic DEFLATE (greedy LZ77 over a hash chain, one block with the fixed
 * Huffman code of RFC 1951 §3.2.6), CRC-32, Adler-32, a grayscale PNG encoder and a ZIP writer with
 * fixed timestamps. Any standard inflater reads the result.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** LSB-first bit writer (DEFLATE bit order). */
class BitWriter {
  private buf: Uint8Array;
  private len = 0;
  private acc = 0;
  private nbits = 0;
  constructor(capacity: number) {
    this.buf = new Uint8Array(Math.max(64, capacity));
  }
  private push(byte: number): void {
    if (this.len === this.buf.length) {
      const next = new Uint8Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    this.buf[this.len++] = byte;
  }
  bits(value: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.acc |= ((value >>> i) & 1) << this.nbits;
      this.nbits++;
      if (this.nbits === 8) {
        this.push(this.acc);
        this.acc = 0;
        this.nbits = 0;
      }
    }
  }
  /** A Huffman code is defined MSB-first: write its bits from the most significant one. */
  code(code: number, length: number): void {
    for (let i = length - 1; i >= 0; i--) this.bits((code >>> i) & 1, 1);
  }
  finish(): Uint8Array {
    if (this.nbits > 0) this.push(this.acc);
    this.acc = 0;
    this.nbits = 0;
    return this.buf.slice(0, this.len);
  }
}

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

function writeLitLen(w: BitWriter, sym: number): void {
  if (sym <= 143) w.code(0x30 + sym, 8);
  else if (sym <= 255) w.code(0x190 + (sym - 144), 9);
  else if (sym <= 279) w.code(sym - 256, 7);
  else w.code(0xc0 + (sym - 280), 8);
}

function writeMatch(w: BitWriter, length: number, dist: number): void {
  let li = LEN_BASE.length - 1;
  while (LEN_BASE[li]! > length) li--;
  writeLitLen(w, 257 + li);
  w.bits(length - LEN_BASE[li]!, LEN_EXTRA[li]!);
  let di = DIST_BASE.length - 1;
  while (DIST_BASE[di]! > dist) di--;
  w.code(di, 5);
  w.bits(dist - DIST_BASE[di]!, DIST_EXTRA[di]!);
}

const WINDOW = 32768;
const HASH_BITS = 15;
const MAX_CHAIN = 48;

/** Raw DEFLATE (RFC 1951), one final block with fixed Huffman codes. Deterministic by construction. */
export function deflateRaw(data: Uint8Array): Uint8Array {
  const w = new BitWriter(data.length / 2 + 64);
  w.bits(1, 1); // BFINAL
  w.bits(1, 2); // BTYPE = 01 (fixed Huffman)
  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const prev = new Int32Array(Math.max(1, data.length)).fill(-1);
  const hashAt = (i: number): number => ((data[i]! << 10) ^ (data[i + 1]! << 5) ^ data[i + 2]!) & ((1 << HASH_BITS) - 1);
  const insert = (i: number): void => {
    if (i + 2 >= data.length) return;
    const h = hashAt(i);
    prev[i] = head[h]!;
    head[h] = i;
  };
  let i = 0;
  while (i < data.length) {
    let bestLen = 0;
    let bestDist = 0;
    if (i + 2 < data.length) {
      let cand = head[hashAt(i)]!;
      let chain = 0;
      const maxLen = Math.min(258, data.length - i);
      while (cand >= 0 && i - cand <= WINDOW && chain < MAX_CHAIN) {
        let l = 0;
        while (l < maxLen && data[cand + l] === data[i + l]) l++;
        if (l > bestLen) {
          bestLen = l;
          bestDist = i - cand;
          if (l === maxLen) break;
        }
        cand = prev[cand]!;
        chain++;
      }
    }
    if (bestLen >= 3) {
      writeMatch(w, bestLen, bestDist);
      for (let k = 0; k < bestLen; k++) insert(i + k);
      i += bestLen;
    } else {
      writeLitLen(w, data[i]!);
      insert(i);
      i++;
    }
  }
  writeLitLen(w, 256);
  return w.finish();
}

/** zlib stream (RFC 1950) around `deflateRaw`. */
export function zlibWrap(data: Uint8Array): Uint8Array {
  const body = deflateRaw(data);
  const out = new Uint8Array(body.length + 6);
  out[0] = 0x78;
  out[1] = 0x01;
  out.set(body, 2);
  const a = adler32(data);
  out[out.length - 4] = (a >>> 24) & 0xff;
  out[out.length - 3] = (a >>> 16) & 0xff;
  out[out.length - 2] = (a >>> 8) & 0xff;
  out[out.length - 1] = a & 0xff;
  return out;
}

function u32be(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const t = new TextEncoder().encode(type);
  const crc = crc32(concat([t, data]));
  return concat([new Uint8Array(u32be(data.length)), t, data, new Uint8Array(u32be(crc))]);
}

/** 8-bit grayscale PNG. Row 0 uses filter None, every other row filter Up (good on scanned paper). */
export function encodePngGray(width: number, height: number, pixels: Uint8Array): Uint8Array {
  if (pixels.length !== width * height) throw new RangeError('pixel buffer does not match width × height');
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (width + 1);
    raw[o] = y === 0 ? 0 : 2;
    for (let x = 0; x < width; x++) {
      const v = pixels[y * width + x]!;
      raw[o + 1 + x] = y === 0 ? v : (v - pixels[(y - 1) * width + x]!) & 0xff;
    }
  }
  const ihdr = new Uint8Array([...u32be(width), ...u32be(height), 8, 0, 0, 0, 0]);
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibWrap(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ]);
}

function le16(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff];
}
function le32(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
}

/** ZIP archive (deflated entries, 1980-01-01 00:00 timestamps, UTF-8 names), entries in the given order. */
export function writeZip(entries: ReadonlyArray<{ name: string; data: Uint8Array }>): Uint8Array {
  const DOS_TIME = 0;
  const DOS_DATE = (0 << 9) | (1 << 5) | 1;
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name);
    const comp = deflateRaw(e.data);
    const crc = crc32(e.data);
    const common = [...le16(20), ...le16(0x0800), ...le16(8), ...le16(DOS_TIME), ...le16(DOS_DATE), ...le32(crc), ...le32(comp.length), ...le32(e.data.length), ...le16(name.length), ...le16(0)];
    const local = concat([new Uint8Array([...le32(0x04034b50), ...common]), name, comp]);
    centrals.push(concat([new Uint8Array([...le32(0x02014b50), ...le16(20), ...common, ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(offset)]), name]));
    locals.push(local);
    offset += local.length;
  }
  const central = concat(centrals);
  const eocd = new Uint8Array([...le32(0x06054b50), ...le16(0), ...le16(0), ...le16(entries.length), ...le16(entries.length), ...le32(central.length), ...le32(offset), ...le16(0)]);
  return concat([...locals, central, eocd]);
}

/** Reads a ZIP written by any tool (stored or deflated entries). Used by tests and by the XLSX reader. */
export function readZip(zip: Uint8Array, inflateRaw: (d: Uint8Array) => Uint8Array): Map<string, Uint8Array> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let eocd = zip.length - 22;
  while (eocd >= 0 && dv.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a zip archive');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let k = 0; k < count; k++) {
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nlen));
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const body = zip.subarray(start, start + csize);
    out.set(name, method === 0 ? body.slice() : inflateRaw(body));
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
