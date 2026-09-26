/**
 * src/services/import/xls-reader.ts
 *
 * Lector mínim de fitxers Excel antics (.xls, format BIFF8 dins d'un «Compound
 * File»). Només llegeix el valor de les cel·les (text i números) de cada full.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: el GestIB exporta les rúbriques en .xls
 * generat amb «Java Excel API». L'app va treure la dependència de SheetJS
 * (vulnerabilitats sense correcció a npm) i un lector sencer d'Excel seria
 * massa pes per llegir quatre cel·les. Aquest cobreix el que fan servir
 * aquests fitxers: taula de cadenes compartides (SST, amb CONTINUE), LABEL,
 * LABELSST, NUMBER, RK, MULRK i el resultat en memòria de FORMULA.
 *
 * Lògica pura (sense DOM): rep els bytes i retorna les taules.
 */

export type XlsCell = string | number | null;

export interface XlsSheet {
  name: string;
  /** rows[fila][columna], sense forats: les cel·les buides són null. */
  rows: XlsCell[][];
}

export class XlsFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XlsFormatError';
  }
}

const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;

export function isXlsFile(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && CFB_SIGNATURE.every((b, i) => bytes[i] === b);
}

// ---------------------------------------------------------------- Compound File

function readWorkbookStream(bytes: Uint8Array): Uint8Array {
  if (!isXlsFile(bytes)) throw new XlsFormatError('No és un fitxer Excel .xls');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sectorSize = 1 << dv.getUint16(0x1e, true);
  const miniSectorSize = 1 << dv.getUint16(0x20, true);
  const firstDirSector = dv.getUint32(0x30, true);
  const miniCutoff = dv.getUint32(0x38, true);
  const firstMiniFatSector = dv.getUint32(0x3c, true);
  const firstDifatSector = dv.getUint32(0x44, true);
  const numDifatSectors = dv.getUint32(0x48, true);

  const sectorOffset = (s: number) => (s + 1) * sectorSize;
  const u32 = (off: number) => (off + 4 <= bytes.length ? dv.getUint32(off, true) : FREESECT);

  // Llista de sectors de la FAT (DIFAT a la capçalera + cadena DIFAT)
  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = u32(0x4c + i * 4);
    if (s !== FREESECT) fatSectors.push(s);
  }
  let difat = firstDifatSector;
  for (let n = 0; n < numDifatSectors && difat !== ENDOFCHAIN && difat !== FREESECT; n++) {
    const base = sectorOffset(difat);
    const perSector = sectorSize / 4 - 1;
    for (let i = 0; i < perSector; i++) {
      const s = u32(base + i * 4);
      if (s !== FREESECT) fatSectors.push(s);
    }
    difat = u32(base + perSector * 4);
  }

  const fat: number[] = [];
  for (const s of fatSectors) {
    const base = sectorOffset(s);
    for (let i = 0; i < sectorSize / 4; i++) fat.push(u32(base + i * 4));
  }

  const chain = (start: number, table: number[]): number[] => {
    const out: number[] = [];
    let s = start;
    const seen = new Set<number>();
    while (s !== ENDOFCHAIN && s !== FREESECT && s < table.length && !seen.has(s)) {
      seen.add(s);
      out.push(s);
      s = table[s];
    }
    return out;
  };

  const readChain = (start: number, size: number): Uint8Array => {
    const out = new Uint8Array(size);
    let pos = 0;
    for (const s of chain(start, fat)) {
      const off = sectorOffset(s);
      const n = Math.min(sectorSize, size - pos, bytes.length - off);
      if (n <= 0) break;
      out.set(bytes.subarray(off, off + n), pos);
      pos += n;
      if (pos >= size) break;
    }
    return out;
  };

  // Directori
  const dirSectors = chain(firstDirSector, fat);
  const dirBytes = new Uint8Array(dirSectors.length * sectorSize);
  dirSectors.forEach((s, i) => dirBytes.set(bytes.subarray(sectorOffset(s), sectorOffset(s) + sectorSize), i * sectorSize));
  const ddv = new DataView(dirBytes.buffer);
  type Entry = { name: string; type: number; start: number; size: number };
  const entries: Entry[] = [];
  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const nameLen = ddv.getUint16(off + 0x40, true);
    let name = '';
    for (let i = 0; i + 2 < nameLen && i < 64; i += 2) name += String.fromCharCode(ddv.getUint16(off + i, true));
    entries.push({ name, type: dirBytes[off + 0x42], start: ddv.getUint32(off + 0x74, true), size: ddv.getUint32(off + 0x78, true) });
  }
  const root = entries.find(e => e.type === 5);
  const wb = entries.find(e => e.type === 2 && (e.name === 'Workbook' || e.name === 'Book'));
  if (!wb) throw new XlsFormatError('El fitxer no conté cap llibre d\'Excel');

  if (wb.size >= miniCutoff || !root) return readChain(wb.start, wb.size);

  // Flux petit: viu dins del «mini stream» de l'arrel
  const miniStream = readChain(root.start, root.size);
  const miniFatBytes = readChain(firstMiniFatSector, chain(firstMiniFatSector, fat).length * sectorSize);
  const mdv = new DataView(miniFatBytes.buffer);
  const miniFat: number[] = [];
  for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) miniFat.push(mdv.getUint32(i, true));
  const out = new Uint8Array(wb.size);
  let pos = 0;
  for (const s of chain(wb.start, miniFat)) {
    const off = s * miniSectorSize;
    const n = Math.min(miniSectorSize, wb.size - pos);
    out.set(miniStream.subarray(off, off + n), pos);
    pos += n;
    if (pos >= wb.size) break;
  }
  return out;
}

// ---------------------------------------------------------------------- BIFF8

interface BiffRecord {
  type: number;
  data: Uint8Array;
}

function readRecords(stream: Uint8Array): BiffRecord[] {
  const out: BiffRecord[] = [];
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  let pos = 0;
  while (pos + 4 <= stream.length) {
    const type = dv.getUint16(pos, true);
    const len = dv.getUint16(pos + 2, true);
    out.push({ type, data: stream.subarray(pos + 4, pos + 4 + len) });
    pos += 4 + len;
  }
  return out;
}

/**
 * Lector de cadenes BIFF8 que pot travessar registres CONTINUE: quan els
 * caràcters d'una cadena continuen al registre següent, aquest comença amb un
 * byte d'opcions nou (comprimit o UTF-16).
 */
class ChunkReader {
  private i = 0;
  private p = 0;
  constructor(private chunks: Uint8Array[]) {}

  private ensure() {
    while (this.i < this.chunks.length && this.p >= this.chunks[this.i].length) {
      this.i++;
      this.p = 0;
    }
  }
  get done(): boolean {
    this.ensure();
    return this.i >= this.chunks.length;
  }
  u8(): number {
    this.ensure();
    if (this.i >= this.chunks.length) throw new XlsFormatError('Taula de textos truncada');
    return this.chunks[this.i][this.p++];
  }
  u16(): number {
    return this.u8() | (this.u8() << 8);
  }
  u32(): number {
    return (this.u16() | (this.u16() << 16)) >>> 0;
  }
  skip(n: number) {
    for (let k = 0; k < n; k++) this.u8();
  }
  string(): string {
    const len = this.u16();
    let flags = this.u8();
    const rich = flags & 0x08 ? this.u16() : 0;
    const ext = flags & 0x04 ? this.u32() : 0;
    let s = '';
    let remaining = len;
    while (remaining > 0) {
      this.ensure();
      if (this.i >= this.chunks.length) break;
      const chunk = this.chunks[this.i];
      const wide = (flags & 0x01) === 1;
      const bytesLeft = chunk.length - this.p;
      const charsHere = Math.min(remaining, wide ? Math.floor(bytesLeft / 2) : bytesLeft);
      for (let k = 0; k < charsHere; k++) {
        if (wide) {
          s += String.fromCharCode(chunk[this.p] | (chunk[this.p + 1] << 8));
          this.p += 2;
        } else {
          s += String.fromCharCode(chunk[this.p]);
          this.p += 1;
        }
      }
      remaining -= charsHere;
      if (remaining > 0) {
        // Continua al registre següent, que comença amb un byte d'opcions nou
        this.i++;
        this.p = 0;
        if (this.i >= this.chunks.length) break;
        flags = this.chunks[this.i][this.p++];
      }
    }
    this.skip(rich * 4 + ext);
    return s;
  }
}

function readInlineString(data: Uint8Array, offset: number): string {
  return new ChunkReader([data.subarray(offset)]).string();
}

function rkToNumber(rk: number): number {
  const div100 = rk & 1;
  const isInt = rk & 2;
  let value: number;
  if (isInt) {
    value = rk >> 2; // enter de 30 bits amb signe
  } else {
    const buf = new DataView(new ArrayBuffer(8));
    buf.setUint32(4, rk & 0xfffffffc, true);
    buf.setUint32(0, 0, true);
    value = buf.getFloat64(0, true);
  }
  return div100 ? value / 100 : value;
}

export function readXls(input: ArrayBuffer | Uint8Array): XlsSheet[] {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const stream = readWorkbookStream(bytes);
  const records = readRecords(stream);

  // Taula de cadenes compartides (SST + CONTINUE)
  const sst: string[] = [];
  const sstIdx = records.findIndex(r => r.type === 0x00fc);
  if (sstIdx >= 0) {
    const chunks = [records[sstIdx].data.subarray(8)];
    for (let k = sstIdx + 1; k < records.length && records[k].type === 0x003c; k++) chunks.push(records[k].data);
    const unique = new DataView(records[sstIdx].data.buffer, records[sstIdx].data.byteOffset).getUint32(4, true);
    const reader = new ChunkReader(chunks);
    for (let n = 0; n < unique && !reader.done; n++) sst.push(reader.string());
  }

  // Fulls: BOUNDSHEET dona el nom; cada BOF de tipus «full» obre el següent
  const sheetNames: string[] = [];
  for (const r of records) {
    if (r.type === 0x0085) {
      const dv = new DataView(r.data.buffer, r.data.byteOffset, r.data.byteLength);
      const nameLen = r.data[6];
      const wide = r.data[7] & 1;
      let name = '';
      for (let k = 0; k < nameLen; k++) {
        name += String.fromCharCode(wide ? dv.getUint16(8 + k * 2, true) : r.data[8 + k]);
      }
      sheetNames.push(name);
    }
  }

  const sheets: XlsSheet[] = [];
  let current: Map<string, XlsCell> | null = null;
  let maxRow = -1;
  let maxCol = -1;
  let pendingFormula: { row: number; col: number } | null = null;

  const set = (row: number, col: number, value: XlsCell) => {
    if (!current) return;
    current.set(`${row},${col}`, value);
    if (row > maxRow) maxRow = row;
    if (col > maxCol) maxCol = col;
  };
  const finish = () => {
    if (!current) return;
    const rows: XlsCell[][] = [];
    for (let r = 0; r <= maxRow; r++) {
      const row: XlsCell[] = [];
      for (let c = 0; c <= maxCol; c++) row.push(current.get(`${r},${c}`) ?? null);
      rows.push(row);
    }
    sheets.push({ name: sheetNames[sheets.length] ?? `Full ${sheets.length + 1}`, rows });
    current = null;
  };

  let bofDepth = 0;
  for (const r of records) {
    const dv = new DataView(r.data.buffer, r.data.byteOffset, r.data.byteLength);
    switch (r.type) {
      case 0x0809: { // BOF
        const kind = r.data.length >= 4 ? dv.getUint16(2, true) : 0;
        bofDepth++;
        if (kind === 0x0010) {
          current = new Map();
          maxRow = -1;
          maxCol = -1;
        }
        break;
      }
      case 0x000a: // EOF
        bofDepth--;
        if (current) finish();
        break;
      case 0x00fd: // LABELSST
        set(dv.getUint16(0, true), dv.getUint16(2, true), sst[dv.getUint32(6, true)] ?? '');
        break;
      case 0x0204: // LABEL
        set(dv.getUint16(0, true), dv.getUint16(2, true), readInlineString(r.data, 6));
        break;
      case 0x0203: // NUMBER
        set(dv.getUint16(0, true), dv.getUint16(2, true), dv.getFloat64(6, true));
        break;
      case 0x027e: // RK
        set(dv.getUint16(0, true), dv.getUint16(2, true), rkToNumber(dv.getUint32(6, true)));
        break;
      case 0x00bd: { // MULRK
        const row = dv.getUint16(0, true);
        const first = dv.getUint16(2, true);
        const count = (r.data.length - 6) / 6;
        for (let k = 0; k < count; k++) set(row, first + k, rkToNumber(dv.getUint32(4 + k * 6 + 2, true)));
        break;
      }
      case 0x0006: { // FORMULA: resultat en memòria
        const row = dv.getUint16(0, true);
        const col = dv.getUint16(2, true);
        if (dv.getUint16(12, true) === 0xffff) {
          if (r.data[6] === 0) pendingFormula = { row, col }; // el text ve en un registre STRING
        } else {
          set(row, col, dv.getFloat64(6, true));
        }
        break;
      }
      case 0x0207: // STRING (resultat de fórmula de text)
        if (pendingFormula) {
          set(pendingFormula.row, pendingFormula.col, readInlineString(r.data, 0));
          pendingFormula = null;
        }
        break;
    }
  }
  if (bofDepth > 0 && current) finish();
  return sheets;
}
