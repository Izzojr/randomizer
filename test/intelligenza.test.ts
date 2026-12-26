import { describe, expect, it } from "vitest";
import { u16 } from "../src/core/binario.ts";
import { preferisciAttaccoMigliore } from "../src/dati/intelligenza.ts";
import { Script } from "../src/dati/script.ts";

interface Mossa { danno: 0 | 1 | 2; efficacia: number }

/** Come lo script del gioco: chi non è l'attacco migliore perde un punto, poi si guarda la debolezza quadrupla. */
function valutaAttacchi() {
  const b = new Script(0);
  const seNumero = (comando: number, valore: number) => { b.comando(comando); b.numero(valore); return b.salto(); };
  b.comando(34); b.numero(0);
  const debole = seNumero(21, 1);
  const quadrupla = seNumero(44, 5);
  b.comando(77);
  quadrupla(b.qui);
  const niente = seNumero(0, 80);
  b.comando(4); b.numero(2);
  niente(b.qui);
  b.comando(77);
  debole(b.qui);
  b.comando(4); b.numero(-1); b.comando(77);
  return Uint8Array.from(b.byte);
}

/** Interprete dei comandi usati qui, con il comportamento del gioco. */
function punti(script: Uint8Array, mossa: Mossa, caso: number): number {
  const v = new DataView(script.buffer);
  let [pc, voto, letto] = [0, 100, 0];
  for (let passi = 0; passi < 40; passi++) {
    const c = u16(script, pc);
    pc += 2;
    if (c === 77) return voto;
    const a = v.getInt32(pc, true);
    pc += 4;
    if (c === 34) { letto = mossa.danno; continue; }
    if (c === 4) { voto += a; continue; }
    if (c === 76) { pc += a; continue; }
    const distanza = v.getInt32(pc, true);
    pc += 4;
    const vero = c === 0 ? caso < a : c === 21 ? letto === a : c === 22 ? letto !== a : c === 44 ? mossa.efficacia === a : null;
    if (vero === null) throw new Error(`Comando ${c} inatteso`);
    if (vero) pc += distanza;
  }
  throw new Error("Lo script non finisce");
}

describe("scelta dell'attacco migliore", () => {
  const nuovo = preferisciAttaccoMigliore(valutaAttacchi())!;
  const media = (m: Mossa) => Array.from({ length: 256 }, (_, k) => punti(nuovo, m, k)).reduce((a, b) => a + b) / 256;

  it("premia solo l'attacco più forte contro una debolezza", () => {
    expect(media({ danno: 2, efficacia: 4 })).toBeCloseTo(100 + 2 * 205 / 256);
    expect(media({ danno: 2, efficacia: 5 })).toBeCloseTo(100 + 2 * 205 / 256);
    expect(media({ danno: 2, efficacia: 3 })).toBe(100);
    expect(media({ danno: 2, efficacia: 2 })).toBe(100);
    expect(media({ danno: 1, efficacia: 4 })).toBe(99);
    // Le mosse di supporto non fanno danno: restano a 100 e perdono contro l'attacco premiato.
    expect(media({ danno: 0, efficacia: 5 })).toBe(100);
  });

  it("non tocca uno script diverso", () => {
    expect(preferisciAttaccoMigliore(new Uint8Array(64))).toBeNull();
    expect(preferisciAttaccoMigliore(nuovo)).toBeNull();
  });
});
