// "Cosa cambia da un gioco all'altro": una scheda per funzione, con insieme i giochi che si comportano allo stesso modo.
import type { Profilo } from "../giochi/profili.ts";
import type { Testi } from "../i18n/lingua.ts";
import { paragrafi } from "./campi.ts";
import { figurina, type NomeCreatura } from "./creature.ts";

/** Giochi che funzionano allo stesso modo, con il testo che dà il nome a ognuno e la classe del suo colore. */
export const GRUPPI = {
  sinnoh: { diamante: "giocoDiamante", perla: "giocoPerla", platino: "giocoPlatino" },
  johto: { oro: "giocoOro", argento: "giocoArgento" },
  unima: { nero: "giocoNero", bianco: "giocoBianco" },
  unima2: { nero2: "giocoNero2", bianco2: "giocoBianco2" },
} as const;
export type Gruppo = keyof typeof GRUPPI;
export const gruppoDi = (profilo: Pick<Profilo, "codice"> & ({ generazione: 5 } | { generazione: 4; regione: Gruppo })): Gruppo => (
  profilo.generazione === 4 ? profilo.regione : /^IR[AB]/.test(profilo.codice) ? "unima" : "unima2");

/** Le prime tre lettere del codice prodotto, con la classe e il nome di quel gioco. */
const VERSIONI: Record<string, readonly [string, keyof Testi]> = {
  ADA: ["diamante", "giocoDiamante"], APA: ["perla", "giocoPerla"], CPU: ["platino", "giocoPlatino"],
  IPK: ["oro", "giocoOro"], IPG: ["argento", "giocoArgento"], IRB: ["nero", "giocoNero"], IRA: ["bianco", "giocoBianco"],
  IRE: ["nero2", "giocoNero2"], IRD: ["bianco2", "giocoBianco2"],
};
/** Colore e nome breve di un gioco; null se non si conosce. */
export const versioneDi = (codice: string) => VERSIONI[codice.slice(0, 3)] as readonly [string, "giocoNero"] | undefined ?? null;

type Scheda = keyof Testi["differenze"]["schede"];
const CREATURE: Record<Scheda, NomeCreatura> = {
  regalo: "vasolino", squadraPiena: "isolona", strumenti: "farolo", evoluzioni: "volpesole",
  speciali: "falena", iniziali: "fucinello", negozi: "stivalo", box: "muschione", comodita: "aquilone", unTipo: "sonnivolo", cambi: "volpeluna", prove: "lucciolo",
};

type Crea = (tag: string, testo: string | (() => string), classe?: string) => HTMLElement;

/** Riempie `dove` e restituisce la funzione che mostra un gruppo solo, oppure tutti con null. */
export function preparaDifferenze(dove: HTMLElement, testi: () => Testi, crea: Crea): (gruppo: Gruppo | null) => void {
  const cartucce = (gruppo: Gruppo) => Object.entries(GRUPPI[gruppo]).map(([classe, nome]) => crea("span", () => testi()[nome], `gioco ${classe}`));
  const filtri = crea("div", "", "filtri");
  filtri.setAttribute("role", "group");
  const tasti = ([null, ...Object.keys(GRUPPI)] as (Gruppo | null)[]).map((gruppo) => {
    const tasto = crea("button", gruppo === null ? () => testi().differenze.tutti : "") as HTMLButtonElement;
    tasto.type = "button";
    if (gruppo) tasto.append(...cartucce(gruppo));
    tasto.addEventListener("click", () => mostra(gruppo));
    filtri.append(tasto);
    return [tasto, gruppo] as const;
  });

  const schede = crea("div", "", "differenze");
  const voci: [HTMLElement, string[]][] = [];
  for (const nome of Object.keys(CREATURE) as Scheda[]) {
    const contenuto = () => testi().differenze.schede[nome];
    const scheda = crea("article", "", "differenza");
    const testa = crea("h3", () => contenuto().titolo);
    const figura = crea("span", "", "compagno");
    figura.setAttribute("aria-hidden", "true");
    figura.innerHTML = figurina(CREATURE[nome]);
    scheda.append(testa, figura);
    for (const gruppi of Object.keys(contenuto().voci)) {
      const quali = gruppi.split(" ");
      const voce = crea("div", "", "voce");
      const giochi = crea("div", "", "cartucce");
      giochi.append(...quali.flatMap((g) => cartucce(g as Gruppo)));
      voce.append(giochi, ...paragrafi(crea, () => (contenuto().voci as Record<string, string>)[gruppi]!));
      voci.push([voce, quali]);
      scheda.append(voce);
    }
    const posto = crea("div", "", "posto");
    posto.append(scheda);
    schede.append(posto);
  }
  dove.append(filtri, schede);

  function mostra(gruppo: Gruppo | null) {
    for (const [tasto, suo] of tasti) tasto.setAttribute("aria-pressed", String(suo === gruppo));
    for (const [voce, quali] of voci) voce.hidden = gruppo !== null && !quali.includes(gruppo);
    schede.classList.toggle("uno", gruppo !== null);
  }
  mostra(null);
  return mostra;
}
