import { ErroreRom } from "../core/errori.ts";
import type { PotenzaMassima } from "../dati/mosse.ts";
import type { Specie } from "../dati/specie.ts";
import type { Terna } from "../dati/starter.ts";
import { analizzaFamiglie, evolvi, tettoForza } from "./famiglie.ts";
import type { Opzioni } from "./opzioni.ts";
import { poolSpecie } from "./percorsi.ts";
import { casuale } from "./rng.ts";

const LIVELLO_STARTER = 5;

/** I tre starter nuovi, oppure null se restano quelli del gioco. */
export function scegliStarter(specie: readonly Specie[], o: Opzioni, potenza: PotenzaMassima, ultimaSpecie: number): Terna | null {
  if (o.starter === "originali") return null;
  if (o.starter === "scelti") {
    const [a, b, c] = o.starterScelti;
    if (!a || !b || !c || new Set(o.starterScelti).size !== 3) throw new Error("Servono tre starter diversi.");
    // Può succedere con un codice preso da un gioco più recente.
    if (o.starterScelti.some((id) => id > ultimaSpecie)) throw new ErroreRom("starter_inesistente", "Starter di un altro gioco.");
    return [a, b, c];
  }
  const caso = casuale(o.seme, "starter");
  const famiglie = analizzaFamiglie(specie);
  const evoluti = new Set(specie.flatMap((s) => s.evoluzioni.map((e) => e.specie)));
  const primo = { numero: () => 0, scegli: <T>(elenco: readonly T[]) => elenco[0]! };
  const finale = (s: Specie) => specie[evolvi(s.id, 100, specie, primo)]!;
  // Lo prende anche il rivale: nelle prime lotte serve un attacco vero, ma non esagerato.
  const attaccoGiusto = (id: number) => [5, 6, 7, 8, 9].every((l) => potenza(id, l) >= 35 && potenza(id, l) <= 60);
  // Sempre forme base e non troppo forti.
  let adatti = poolSpecie(specie, false).filter((s) => !evoluti.has(s.id) &&
    s.forza <= tettoForza(LIVELLO_STARTER) && attaccoGiusto(s.id));
  if (o.starter === "equilibrati") {
    // Come gli starter veri: due evoluzioni e una forza finale simile.
    adatti = adatti.filter((s) => s.evoluzioni.some((e) => specie[e.specie]?.evoluzioni.length) &&
      finale(s).forza >= 470 && finale(s).forza <= 545);
  }
  if (o.tema !== null) {
    // Sfida "un solo tipo": almeno tre famiglie diverse, altrimenti si sceglie tra tutti.
    const giusti = adatti.filter((s) => s.tipi.includes(o.tema!));
    if (new Set(giusti.map((s) => famiglie.famiglia[s.id])).size >= 3) adatti = giusti;
  }
  const scelti: Specie[] = [];
  while (scelti.length < 3) {
    const altri = adatti.filter((s) => scelti.every((x) => famiglie.famiglia[x.id] !== famiglie.famiglia[s.id]));
    const diversi = altri.filter((s) => scelti.every((x) => !x.tipi.some((t) => s.tipi.includes(t))));
    scelti.push(caso.scegli(diversi.length > 0 ? diversi : altri));
  }
  return [scelti[0]!.id, scelti[1]!.id, scelti[2]!.id];
}
