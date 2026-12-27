import { allinea, scriviU32, u16, u32, type Byte } from "./binario.ts";
import { ErroreRom } from "./errori.ts";

const nonValida = (motivo: string) => new ErroreRom("formato_inatteso", `Compressione: ${motivo}.`);

/** Decomprime LZ11 (primo byte 0x11), usato per i disegni dei Pokémon. */
export function apriLz11(dati: Uint8Array): Byte {
  if (dati[0] !== 0x11) throw nonValida("firma LZ11 assente");
  const uscita = new Uint8Array(u32(dati, 0) >>> 8);
  let da = 4;
  let a = 0;
  const leggi = () => {
    const b = dati[da++];
    if (b === undefined) throw nonValida("dati LZ11 incompleti");
    return b;
  };
  while (a < uscita.length) {
    const segni = leggi();
    for (let bit = 0x80; bit && a < uscita.length; bit >>= 1) {
      if (!(segni & bit)) {
        uscita[a++] = leggi();
        continue;
      }
      let b = leggi();
      let lunghezza = b >> 4;
      if (lunghezza === 0) {
        const c = leggi();
        lunghezza = ((b & 15) << 4 | c >> 4) + 0x11;
        b = c;
      } else if (lunghezza === 1) {
        const c = leggi();
        const d = leggi();
        lunghezza = ((b & 15) << 12 | c << 4 | d >> 4) + 0x111;
        b = d;
      } else lunghezza++;
      const distanza = ((b & 15) << 8 | leggi()) + 1;
      if (distanza > a || a + lunghezza > uscita.length) throw nonValida("riferimento LZ11 non valido");
      for (; lunghezza > 0; lunghezza--, a++) uscita[a] = uscita[a - distanza]!;
    }
  }
  return uscita;
}

/** Decomprime BLZ, la compressione "al contrario" del codice del gioco (overlay). */
export function apriBlz(dati: Uint8Array): Byte {
  const n = dati.length;
  if (n < 8) throw nonValida("overlay troppo corto");
  const extra = u32(dati, n - 4);
  if (extra === 0) return dati.slice() as Byte;
  const compressi = u16(dati, n - 8) | dati[n - 6]! << 16;
  const coda = dati[n - 5]!;
  if (compressi > n || coda < 8 || coda > compressi || extra > 0x400000) throw nonValida("coda BLZ non valida");
  const uscita = new Uint8Array(n + extra);
  uscita.set(dati);
  const fine = n - compressi;
  let da = n - coda;
  let a = uscita.length;
  while (da > fine) {
    const segni = dati[--da]!;
    for (let bit = 0x80; bit && da > fine; bit >>= 1) {
      if (!(segni & bit)) {
        uscita[--a] = dati[--da]!;
        continue;
      }
      if (da - 2 < fine) throw nonValida("dati BLZ incompleti");
      const v = dati[--da]! << 8 | dati[--da]!;
      const distanza = (v & 0xfff) + 3;
      let lunghezza = (v >> 12) + 3;
      if (a + distanza > uscita.length || a - lunghezza < fine) throw nonValida("riferimento BLZ non valido");
      for (; lunghezza > 0; lunghezza--) {
        a--;
        uscita[a] = uscita[a + distanza]!;
      }
    }
  }
  if (a !== fine) throw nonValida("lunghezza BLZ non coerente");
  return uscita;
}

const [MINIMO, MASSIMO, LONTANO] = [3, 18, 0x1002];
/** Peso in bit di un byte copiato e di un riferimento, segno compreso. */
const [PESO_BYTE, PESO_RIFERIMENTO] = [9, 17];

/**
 * Comprime in BLZ scegliendo la combinazione più corta, perché il risultato deve stare dove stava l'originale.
 * Il gioco decomprime sul posto, dalla fine all'inizio: la parte iniziale in cui la scrittura raggiungerebbe
 * i dati ancora da leggere resta così com'è.
 */
export function chiudiBlz(dati: Uint8Array): Byte {
  const n = dati.length;
  // Il taglio migliore: fino a qui i byte compressi, da qui in poi i byte lasciati com'erano.
  let taglio: Taglio = { compressi: 0, letti: 0 };
  const uscita = comprimi(dati, (t) => {
    if (t.compressi - t.letti < taglio.compressi - taglio.letti) taglio = t;
    return false;
  });
  const intera = new Uint8Array(allinea(n, 4) + 4); // non conviene comprimere: coda con tutti zeri
  intera.set(dati);
  const lungo = allinea(n - taglio.letti + taglio.compressi, 4) + CODA_BLZ;
  return lungo >= n ? intera : componiBlz(dati, uscita, taglio, lungo);
}

/**
 * Come `chiudiBlz`, ma il risultato è lungo proprio `lungo` byte e i primi `fermi` restano com'erano: così il codice
 * principale torna al suo posto e tutto quello che ne indica la fine resta giusto. Null se non ci sta.
 */
export function chiudiBlzEsatto(dati: Uint8Array, lungo: number, fermi: number): Byte | null {
  const n = dati.length;
  // Ci si ferma appena basta. Ogni passo toglie al massimo 16 byte, quindi in coda ne avanzano pochi.
  let taglio: Taglio | undefined;
  const uscita = comprimi(dati, (t) => {
    if (allinea(n - t.letti + t.compressi, 4) + CODA_BLZ > lungo) return false;
    taglio = t;
    return true;
  });
  return taglio && n - taglio.letti >= fermi ? componiBlz(dati, uscita, taglio, lungo) : null;
}

const CODA_BLZ = 8;
interface Taglio { compressi: number; letti: number }

function componiBlz(dati: Uint8Array, uscita: readonly number[], { compressi, letti }: Taglio, lungo: number): Byte {
  const testa = dati.length - letti;
  const corpo = testa + compressi;
  const finale = new Uint8Array(lungo).fill(0xff);
  finale.set(dati.subarray(0, testa));
  for (let k = 0; k < compressi; k++) finale[corpo - 1 - k] = uscita[k]!;
  scriviU32(finale, lungo - 8, (lungo - testa) | (lungo - corpo) << 24);
  scriviU32(finale, lungo - 4, dati.length - lungo);
  return finale;
}

/** Byte compressi, dalla fine all'inizio. Dopo ogni passo chiede a `basta` se fermarsi. */
function comprimi(dati: Uint8Array, basta: (taglio: Taglio) => boolean): number[] {
  const n = dati.length;
  const verso = dati.slice().reverse(); // si lavora al contrario
  const ultimo = new Int32Array(1 << 16).fill(-1);
  const prima = new Int32Array(n).fill(-1);
  const lunghezze = new Uint8Array(n);
  const distanze = new Uint16Array(n);
  for (let i = 0; i + MINIMO <= n; i++) {
    const k = (verso[i]! * 0x1f35 ^ verso[i + 1]! * 0x3b ^ verso[i + 2]! << 8) & 0xffff;
    const limite = Math.min(MASSIMO, n - i);
    let lunga = 0;
    for (let j = ultimo[k]!; j >= 0 && i - j <= LONTANO && lunga < limite; j = prima[j]!) {
      // Può battere la migliore solo se è uguale anche nel punto dove quella finisce.
      if (i - j < MINIMO || verso[j + lunga] !== verso[i + lunga]) continue;
      let l = 0;
      while (l < limite && verso[j + l] === verso[i + l]) l++;
      if (l >= MINIMO && l > lunga) {
        lunga = l;
        distanze[i] = i - j;
      }
    }
    lunghezze[i] = lunga;
    prima[i] = ultimo[k]!;
    ultimo[k] = i;
  }
  // Dal fondo: quanto costa finire da ogni punto, e qual è il passo migliore.
  const costo = new Float64Array(n + 1);
  const passo = new Uint8Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let minore = PESO_BYTE + costo[i + 1]!;
    let quanti = 1;
    for (let l = MINIMO; l <= lunghezze[i]!; l++) {
      const c = PESO_RIFERIMENTO + costo[i + l]!;
      if (c < minore) {
        minore = c;
        quanti = l;
      }
    }
    costo[i] = minore;
    passo[i] = quanti;
  }

  const uscita: number[] = [];
  let [segno, bit] = [0, 0];
  for (let i = 0; i < n; bit >>= 1) {
    if (bit === 0) {
      segno = uscita.length;
      uscita.push(0);
      bit = 0x80;
    }
    if (passo[i] === 1) uscita.push(verso[i]!);
    else {
      uscita[segno]! |= bit;
      uscita.push((passo[i]! - 3) << 4 | (distanze[i]! - 3) >> 8, (distanze[i]! - 3) & 255);
    }
    i += passo[i]!;
    if (basta({ compressi: uscita.length, letti: i })) break;
  }
  return uscita;
}
