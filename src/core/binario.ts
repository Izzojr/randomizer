export type Byte = Uint8Array<ArrayBuffer>;

function vista(dati: Uint8Array): DataView {
  return new DataView(dati.buffer, dati.byteOffset, dati.byteLength);
}

// Si leggono milioni di volte per partita: creare una vista ogni volta costava mezzo secondo.
// Fuori dai dati l'errore resta quello della vista: serve a riconoscere le ROM rovinate.
export function u16(dati: Uint8Array, pos: number): number {
  if (!(pos >= 0 && pos + 2 <= dati.length)) return vista(dati).getUint16(pos, true);
  return dati[pos]! | dati[pos + 1]! << 8;
}
export function u32(dati: Uint8Array, pos: number): number {
  if (!(pos >= 0 && pos + 4 <= dati.length)) return vista(dati).getUint32(pos, true);
  return (dati[pos]! | dati[pos + 1]! << 8 | dati[pos + 2]! << 16 | dati[pos + 3]! << 24) >>> 0;
}
export const scriviU16 = (dati: Uint8Array, pos: number, v: number) =>
  vista(dati).setUint16(pos, v, true);
export const scriviU32 = (dati: Uint8Array, pos: number, v: number) =>
  vista(dati).setUint32(pos, v, true);

export const ascii = (dati: Uint8Array, inizio: number, fine: number) =>
  String.fromCharCode(...dati.subarray(inizio, fine));

export const allinea = (valore: number, passo: number) => Math.ceil(valore / passo) * passo;

export function uguali(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export async function leggi(blob: Blob, inizio: number, fine: number): Promise<Byte> {
  return new Uint8Array(await blob.slice(inizio, fine).arrayBuffer());
}

/** CRC-16 usato dall'intestazione Nintendo DS (polinomio 0xA001, valore iniziale 0xFFFF). */
export function crc16(dati: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of dati) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}
