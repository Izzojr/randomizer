// Chi gioca, visto dal randomizer: quali Pokémon può avere prima di ogni boss e quanto se la cava.
import { u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { inAcqua, posti, type Posto } from "../dati/incontri.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import type { Specie } from "../dati/specie.ts";
import type { Tappa } from "../giochi/profili.ts";
import { evolvi, type Famiglie } from "./famiglie.ts";
import { casuale, type Casuale } from "./rng.ts";
import {
  combattente, confronto, esitoLotta, LIBERO, POTENZIA_TIPO, scegliSei, type Campo, type Combattente, type Coppia,
} from "./stima.ts";
import { mosseHardcore } from "./strategia.ts";

/** "nuzlocke": una cattura per luogo e squadra scelta apposta; "comune": squadra fissa, senza calcoli. */
export type Stile = "nuzlocke" | "comune";
const PARTITE: Record<Stile, number> = { nuzlocke: 14, comune: 12 };
/** Da questa tappa si può andare in acqua, e gli strumenti che potenziano sono ormai comuni. */
const TAPPA_ACQUA = 5;

/** Probabilità di ogni posto (%), nell'ordine del gioco: erba e simili, poi acqua. */
const PESI_ERBA = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1];
const PESI_ACQUA = [60, 30, 5, 4, 1];

/** `campi`: che cosa c'è sul campo contro ognuno degli avversari. */
export type Valutatore = (suoi: readonly Combattente[], cure: number, campi?: readonly Campo[]) => number;
export type Sfidanti = (tappa: number, livello: number, stile: Stile) => Valutatore;

/** Specie che si incontrano in quei file, con la loro frequenza. */
export function incontriIn(incontri: Narc, file: readonly number[], acqua: boolean): Map<number, number> {
  const trovate = new Map<number, number>();
  for (const f of file) {
    const zona = incontri.file[f];
    if (!zona) continue;
    for (const p of posti(zona)) {
      const id = u16(zona, p.pos) & 0x7ff;
      if (id === 0 || (inAcqua(p) && !acqua)) continue;
      trovate.set(id, (trovate.get(id) ?? 0) + peso(p));
    }
  }
  return trovate;
}
/** Quanto è comune un posto. */
export const peso = (p: Posto) => (inAcqua(p) ? PESI_ACQUA : PESI_ERBA)[p.indice] ?? 1;

/**
 * Luoghi aperti prima di ogni tappa. Se il profilo non li conosce si usano i livelli originali: una zona
 * con selvatici più deboli del boss si visita prima di lui.
 */
export function luoghiPerTappa(
  tappe: readonly Tappa[], originali: Narc, livelloBoss: (tappa: Tappa) => number,
): number[][][] {
  if (tappe.some((t) => t.luoghi.length > 0)) return tappe.map((t) => t.luoghi.map((l) => [...l]));
  const minimi = originali.file.map((zona) => posti(zona).filter((p) => (u16(zona, p.pos) & 0x7ff) !== 0 && !inAcqua(p))
    .reduce((m, p) => Math.min(m, zona[p.pos + 2]!), 101));
  let fatto = 0;
  return tappe.map((t) => {
    const fino = Math.max(fatto, livelloBoss(t));
    const nuovi = minimi.flatMap((m, zona) => (m <= 100 && m >= fatto && m < fino ? [[zona]] : []));
    fatto = fino;
    return nuovi;
  });
}

export function preparaSfidanti(
  incontri: Narc, luoghi: readonly (readonly (readonly number[])[])[], specie: readonly Specie[],
  famiglie: Famiglie, mosse: DatiMosse, starter: readonly number[], seme: string,
): Sfidanti {
  const primaScelta: Casuale = { numero: () => 0, scegli: (elenco) => elenco[0]! };
  const cresciuto = (id: number, livello: number) => evolvi(id, livello, specie, primaScelta);
  const pronti = new Map<number, Combattente>();
  const pronto = (id: number, livello: number, tappa: number, campo: Campo) => {
    const chiave = (((id * 128 + livello) * 2 + Number(tappa >= TAPPA_ACQUA)) * 8 + campo.clima) * 2 + Number(campo.distorta ?? false);
    let c = pronti.get(chiave);
    if (!c) {
      const s = specie[id]!;
      const { mosse: quattro } = mosseHardcore(s, livello, mosse, "attacco", tappa >= TAPPA_ACQUA);
      c = combattente({
        specie: id, livello, mosse: quattro, abilita: s.abilita[id % 2] || s.abilita[0]!,
        strumento: tappa >= TAPPA_ACQUA ? POTENZIA_TIPO[mosse.mossa(quattro[0] ?? 0).tipo]! : 0,
        valori: 15, allenamento: Math.min(85, Math.round(livello * 1.3)),
      }, specie, mosse, campo);
      pronti.set(chiave, c);
    }
    return c;
  };

  /** Una cattura per luogo, mai due della stessa famiglia. */
  const nuzlocke = (n: number): number[][] => {
    const caso = casuale(seme, `sfidante/nuzlocke/${n}`);
    const presi = [starter[n % starter.length]!];
    const viste = new Set(presi.map((s) => famiglie.famiglia[s]));
    return luoghi.map((elenco, tappa) => {
      for (const luogo of elenco) {
        const possibili = [...incontriIn(incontri, luogo, tappa >= TAPPA_ACQUA)].filter(([s]) => specie[s] && !viste.has(famiglie.famiglia[s]));
        let resto = caso.numero() * possibili.reduce((t, [, p]) => t + p, 0);
        const preso = possibili.find(([, p]) => (resto -= p) <= 0) ?? possibili[0];
        if (!preso) continue;
        presi.push(preso[0]);
        viste.add(famiglie.famiglia[preso[0]]);
      }
      return [...presi];
    });
  };
  /** I sei che piacciono di più tra tutti quelli visti: forti, ma non scelti contro quel boss. */
  const comune = (n: number): number[][] => {
    const caso = casuale(seme, `sfidante/comune/${n}`);
    const iniziale = starter[n % starter.length]!;
    const visti = new Map<number, number>();
    return luoghi.map((elenco, tappa) => {
      for (const luogo of elenco) {
        for (const s of incontriIn(incontri, luogo, tappa >= TAPPA_ACQUA).keys()) {
          if (specie[s] && !visti.has(s)) visti.set(s, famiglie.forzaFinale[s]! * (0.8 + caso.numero() * 0.4));
        }
      }
      const viste = new Set([famiglie.famiglia[iniziale]]);
      const altri = [...visti].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([s]) => s)
        .filter((s) => !viste.has(famiglie.famiglia[s]) && viste.add(famiglie.famiglia[s]));
      return [iniziale, ...altri.slice(0, 5)];
    });
  };
  const scatole = new Map<Stile, number[][][]>();
  const scatoleDi = (stile: Stile) => {
    let s = scatole.get(stile);
    if (!s) scatole.set(stile, s = Array.from({ length: PARTITE[stile] }, (_, n) => (stile === "nuzlocke" ? nuzlocke : comune)(n)));
    return s;
  };

  return (tappa, livello, stile) => {
    const gruppi = scatoleDi(stile).map((partita) => partita[Math.min(tappa, luoghi.length - 1)]!
      .map((s) => cresciuto(s, livello)));
    // Ogni Pokémon conta una volta sola, anche se è in più partite: i gruppi dicono solo che posto ha nell'elenco.
    const diversi = [...new Set(gruppi.flat())];
    const indici = gruppi.map((gruppo) => gruppo.map((id) => diversi.indexOf(id)));
    // Da una prova all'altra cambia di solito un avversario solo: gli scontri con gli altri si ricordano.
    const scontri = new Map<Combattente, { campo: Campo; coppie: Coppia[] }>();
    return (suoi, cure, campi) => {
      const colonne = suoi.map((suo, j) => {
        const campo = campi?.[j] ?? LIBERO;
        let colonna = scontri.get(suo);
        if (colonna?.campo !== campo) {
          scontri.set(suo, colonna = { campo, coppie: diversi.map((id) => confronto(pronto(id, livello, tappa, campo), suo, campo)) });
        }
        return colonna!.coppie;
      });
      const righe = diversi.map((_, i) => colonne.map((colonna) => colonna[i]!));
      const totale = indici.reduce((t, gruppo) => {
        const coppie = gruppo.map((i) => righe[i]!);
        const sei = stile === "nuzlocke" ? scegliSei(coppie).map((i) => coppie[i]!) : coppie;
        return t + esitoLotta(sei, suoi, cure);
      }, 0);
      return totale / gruppi.length;
    };
  };
}
