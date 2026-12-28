// Un codice della lotta inventato per la quarta generazione: solo le chiamate e i numeri che servono per riconoscere le
// funzioni dell'esperienza, nell'ordine in cui li si cerca. Le funzioni chiamate sono vuote.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { chiama, chiamaArm } from "../src/core/thumb.ts";

const ARM = "VU";
export interface LottaQuarta { codice: Byte; posti: Record<string, number> }
/** `forma`: Platino, HeartGold e SoulSilver chiedono anche la forma della specie, e i loro numeri sono avanti di uno. */
export function lottaFintaQuarta(base: number, forma: boolean): LottaQuarta {
  const codice = new Uint8Array(0x3000) as Byte;
  for (let i = 0, n = 4321; i < codice.length; i += 2) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    scriviU16(codice, i, 0x1800 | n >>> 20 & 0x7ff);
  }
  const posti: Record<string, number> = {};
  const uno = forma ? 1 : 0;
  [..."TDIRPCMGFOBVAKLNXmcUslSEvpaqbkfj", "finito", "K2", "altra"].forEach((nome, i) => {
    const pos = posti[nome] = 0x100 + i * 0x20;
    if (ARM.includes(nome)) scriviU32(codice, pos, 0xe12fff1e);
    else scriviU32(codice, pos, 0xbd10b510);
  });
  let qui = 0;
  const metti = (...parole: number[]) => { for (const p of parole) { scriviU16(codice, qui, p); qui += 2; } };
  const chiamate = (nomi: string, prima: (i: number) => number[] = () => [0x1c28], dopo: (i: number) => number[] = () => []) => {
    [...nomi].forEach((nome, i) => {
      metti(...prima(i));
      codice.set((ARM.includes(nome) ? chiamaArm : chiama)(qui, posti[nome]!), qui);
      qui += 4;
      metti(...dopo(i));
    });
  };
  const inizia = (nome: string, pos: number) => { posti[nome] = qui = pos; metti(0xb5f8); };
  const numeri = (...valori: number[]) => { if (qui % 4) metti(0x46c0); for (const v of valori) { scriviU32(codice, qui, v); qui += 4; } };

  // Chi divide: PS prima della seconda "G", strumento confrontato dopo la "O".
  inizia("divide", 0x1000);
  chiamate("TDIRPCMGGFGOPCBVVVVI", (i) => (i === 8 ? [0x2100 | 0xa2 + uno, 0x1c28] : [0x1c28]), (i) => (i === 11 ? [0x2800 | 0x32 + uno] : []));
  metti(0x21a9, 0x0089, 0xbdf8);
  numeri(0x195, 0x2d74);
  inizia("avvia", 0x1000 + 380);
  chiamate("IAK");
  metti(0xbdf8);
  numeri(base + 0x1800 | 1);

  inizia("consegna", 0x1800);
  const firma = "LTNMGXFNNjGXGmcGGFUUsGUUGlSPEvp";
  [posti["E"], posti["v"]] = [0x1c00, 0x1e00];
  chiamate(firma, () => [0x1c28], (i) => {
    if (i === firma.lastIndexOf("F")) { posti["haLottato"] = qui - 4; return [0x309c, 0x30a0]; }
    if (i === firma.length - 1) { posti["annuncio"] = qui - 4; return [0x6320, 0x2014, 0x6360, 0x6aa0]; }
    return [];
  });
  codice.set(chiama(qui, posti["finito"]!), qui);
  qui = 0x1be0;
  metti(0x205e, 0x6849, 0x2200, 0x0080, 0x500a);
  codice.set(chiama(qui, posti["altra"]!), qui);
  qui += 4;
  metti(0x9805);
  posti["chiusura"] = qui;
  codice.set(chiama(qui, posti["K2"]!), qui);

  // I punti base: ogni statistica ha il suo strumento.
  inizia("E", 0x1c00);
  const strumenti = [5, 0, 1, 4, 2, 3];
  chiamate("aqGXXGbbbbbbFkS", (i) => (i === 0 ? [(forma ? 0x2200 : 0x2100) | 5] : [0x1c28]), (i) => (
    i >= 6 && i < 12 ? [0x9a04, 0x2a00 | 0x74 + uno + strumenti[i - 6]!] : i === 13 ? [0x2800 | 0x31 + uno] : []));
  while (qui < 0x1c00 + 448 - 14) metti(0x46c0);
  chiamate("f");
  metti(0xb005, 0xbdf0);
  numeri(0x1fe);

  // La velocità del testo si legge dalle opzioni, che stanno a 0x1b4 dai dati della lotta.
  inizia("v", 0x1e00);
  metti(0x216d, 0x0089, 0x5840);
  chiamate("m", () => []);
  metti(0xbdf8);

  // La cattura: 33 stati, qui contano il 9 e il 10.
  inizia("avviaCattura", 0x1f00);
  chiamate("IRAK");
  metti(0xbdf8);
  numeri(base + 0x2000 | 1);
  posti["indirizzoCattura"] = qui - 4;
  inizia("cattura", 0x2000);
  chiamate("LXNF");
  metti(0x4a00 | (0x2100 - (qui + 4 & ~3)) / 4);
  while (qui < 0x2040) metti(0x46c0);
  metti(0x4487);
  const tabella = qui;
  for (let i = 0; i < 33; i++) metti((i === 9 ? 0x2120 : i === 10 ? 0x2160 : 0x2180) - tabella - 2);
  scriviU32(codice, 0x2100, 0x3108);
  qui = 0x2120;
  codice.set(chiama(qui, posti["finito"]!), qui);
  qui += 4;
  metti(0x2800, 0xd100, 0x200a, 0x62a0);
  qui = 0x2160;
  metti(0x6b60, 0x1e40, 0x6360);
  return { codice, posti };
}
