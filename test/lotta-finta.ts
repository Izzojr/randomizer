// Un codice della lotta inventato: ha solo le chiamate e i confronti che servono per riconoscere le funzioni
// dell'esperienza, nelle posizioni in cui stanno nel gioco. Le funzioni chiamate sono vuote.
import { scriviU16, type Byte } from "../src/core/binario.ts";
import { chiama, chiamaArm } from "../src/core/thumb.ts";

type Passo = [pos: number, funzione: string];
/** Le chiamate della funzione che divide l'esperienza. In Nero e Bianco manca la prima. */
const DIVIDE: Passo[] = [
  [0xe, "S"], [0x1e, "B"], [0x26, "N"], [0x32, "T"], [0x42, "D"], [0x56, "F"], [0x70, "M"], [0x76, "X"], [0x80, "H"], [0xaa, "D"], [0xc2, "M"],
  [0xc8, "X"], [0xd2, "H"], [0xee, "C"], [0x102, "I"], [0x10c, "P"], [0x110, "X"], [0x12c, "D"], [0x14c, "M"], [0x152, "X"], [0x15c, "G"],
  [0x174, "I"], [0x1b8, "L"], [0x1c4, "M"], [0x1ca, "K"], [0x1d4, "V"], [0x1e2, "V"], [0x20a, "Z"], [0x214, "O"], [0x222, "J"], [0x22a, "R"],
  [0x23e, "A"], [0x24a, "H"], [0x258, "A"], [0x264, "W"], [0x29a, "Q"], [0x2a2, "E"],
];
const ARM = new Set(["D", "F"]);

export interface LottaFinta { codice: Byte; posti: Record<string, number>; spazio: number }
export function lottaFinta(seguiti: boolean): LottaFinta {
  const codice = new Uint8Array(0x4000) as Byte;
  // Somme e sottrazioni sempre diverse: come il codice vero, si comprimono poco.
  for (let i = 0, n = 12345; i < codice.length; i += 2) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    scriviU16(codice, i, 0x1800 | n >>> 20 & 0x7ff);
  }
  const posti: Record<string, number> = {};
  const vuota = (nome: string, pos: number) => {
    posti[nome] = pos;
    if (ARM.has(nome)) {
      scriviU16(codice, pos, 0xff1e); // BX LR in ARM
      scriviU16(codice, pos + 2, 0xe12f);
    } else {
      scriviU16(codice, pos, 0xb510);
      scriviU16(codice, pos + 2, 0xbd10);
    }
  };
  const nomi = [..."SBNTDFMXHCIPGLKVOJRAWQ", "messaggio", "ordine", "cresce", "permessa", "inCampo", "posizione", "espandi", "lato", "cliente", "dati", "conta", "gestito", "chi", "segna"];
  nomi.forEach((nome, i) => vuota(nome, 0x100 + i * 16));
  const [divide, spazio] = [0x1000, seguiti ? 704 : 648];
  Object.assign(posti, { divide, guadagna: 0x2000, consegna: 0x207c, controlla: 0x1800, giro: 0x1a00, lancio: 0x2400 });
  vuota("Z", divide + spazio);
  vuota("E", divide + spazio + 0x80);
  const funzione = (nome: string, passi: Passo[]) => {
    scriviU16(codice, posti[nome]!, 0xb5f8);
    for (const [distanza, f] of passi) {
      const pos = posti[nome]! + distanza;
      codice.set(ARM.has(f) ? chiamaArm(pos, posti[f]!) : chiama(pos, posti[f]!), pos);
    }
  };
  const passi = seguiti ? DIVIDE : DIVIDE.slice(1).map(([d, f]): Passo => [d - (d < 0x200 ? 0x10 : 0x30), f]);
  funzione("divide", passi);
  const strumenti = passi.filter(([, f]) => f === "H");
  strumenti.forEach(([d], i) => scriviU16(codice, divide + d + 4, i < 2 ? 0x28d8 : 0x28e7));
  funzione("guadagna", [[8, "G"], [0xc, "lato"], [0x16, "cliente"], [0x1e, "dati"], [0x2e, "divide"], [0x60, "segna"], [0x6c, "consegna"]]);
  funzione("consegna", [[0x28, "Q"], [0x30, "V"], [0x4a, "G"], [0x62, "messaggio"], [0x82, "ordine"], [0x92, "cresce"], [0xa2, "ordine"], [0xac, "segna"]]);
  funzione("controlla", [[0xe, "P"], [0x12, "segna"], [0x18, "permessa"], [0x28, "conta"], [0x50, "gestito"], [0x60, "chi"], [0x68, "P"], [0x7c, "T"], [0xc2, "guadagna"], [0xd6, "segna"]]);
  scriviU16(codice, posti["controlla"]! + 0x1c, 0x2800);
  scriviU16(codice, posti["controlla"]! + 0x1e, 0xd050);
  // Tre funzioni fanno quel controllo; solo il giro delle mosse poi guarda se c'è stata una cattura.
  funzione("giro", [[0x5e, "controlla"], [0x6c, "P"], [0x70, "segna"]]);
  scriviU16(codice, posti["giro"]! + 0x5c, 0x1c28); // MOVS R0, R5
  scriviU16(codice, posti["giro"]! + 0x7e, 0x6968); // LDR R0, [R5, #0x14]
  scriviU16(codice, posti["giro"]! + 0x80, 0x2806); // CMP R0, #6
  posti["altroGiro"] = 0x1c00;
  funzione("altroGiro", [[0x20, "controlla"], [0x40, "lancio"]]);
  funzione("lancio", [[0x12, "G"], [0x1c, "posizione"], [0x30, "espandi"], [0x44, "inCampo"], [0x4a, "X"], [0x66, "T"]]);
  scriviU16(codice, posti["lancio"]! + 0xa0, 0x2006); // MOVS R0, #6
  scriviU16(codice, posti["lancio"]! + 0xa2, 0x6168); // STR R0, [R5, #0x14]
  return { codice, posti, spazio };
}
