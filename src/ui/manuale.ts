// La stanza "Guida": ogni scelta della pagina spiegata per bene, con un esempio disegnato e un tasto che porta a quella scelta.
import type { Testi } from "../i18n/lingua.ts";
import { COMODITA, CAOS, RINFORZI, type Extra } from "../random/opzioni.ts";
import { bottone, paragrafi, type Crea } from "./campi.ts";
import type { Passo } from "./guida.ts";

export const GRUPPI_GUIDA = ["difficolta", "selvatici", "allenatori", "viaggio", "comodita", "sorprese", "altro"] as const;
export type GruppoGuida = (typeof GRUPPI_GUIDA)[number];
/** Come si disegna l'esempio: prima e dopo, un menu con la voce scelta tra asterischi, un elenco. */
type Esempio = "cambio" | "menu" | "elenco";
interface Voce {
  gruppo: GruppoGuida;
  titolo: (t: Testi) => string;
  /** Il passo e il campo a cui porta il tasto; senza, la voce è solo da leggere. */
  passo?: Passo;
  campo?: string;
  esempio?: Esempio;
}
export type NomeVoce = keyof Testi["manuale"]["voci"];

const novita = (gruppo: GruppoGuida, nomi: readonly Extra[], esempi: Partial<Record<Extra, Esempio>>) => Object.fromEntries(
  nomi.map((nome) => [nome, { gruppo, titolo: (t: Testi) => t.novita.voci[nome].nome, passo: "ritocchi", campo: `novita-${nome}`, esempio: esempi[nome] }]),
) as unknown as Record<Extra, Voce>;

/** In quest'ordine, che è quello dei passi. */
export const VOCI: Record<NomeVoce, Voce> = {
  difficolta: { gruppo: "difficolta", titolo: (t) => t.manuale.titoli.difficolta, passo: "difficolta", esempio: "elenco" },
  percorsi: { gruppo: "selvatici", titolo: (t) => t.percorsi, passo: "percorsi", esempio: "cambio" },
  tema: { gruppo: "selvatici", titolo: (t) => t.novita.tema.titolo, passo: "ritocchi", campo: "tema", esempio: "elenco" },
  leggendari: { gruppo: "selvatici", titolo: (t) => t.leggendari, passo: "ritocchi", campo: "leggendari" },
  lotte: { gruppo: "allenatori", titolo: (t) => t.lotte, passo: "lotte", esempio: "elenco" },
  aggiunte: { gruppo: "allenatori", titolo: (t) => t.aggiunte, passo: "ritocchi", campo: "aggiunte", esempio: "elenco" },
  livelli: { gruppo: "allenatori", titolo: (t) => t.livelli, passo: "ritocchi", campo: "livelli", esempio: "cambio" },
  starter: { gruppo: "viaggio", titolo: (t) => t.starter, passo: "ritocchi", campo: "starter" },
  evoluzioni: { gruppo: "viaggio", titolo: (t) => t.evoluzioni, passo: "ritocchi", campo: "evoluzioni", esempio: "cambio" },
  negozi: { gruppo: "viaggio", titolo: (t) => t.negozi, passo: "ritocchi", campo: "negozi", esempio: "elenco" },
  premi: { gruppo: "viaggio", titolo: (t) => t.premi, passo: "ritocchi", campo: "premi", esempio: "cambio" },
  regali: { gruppo: "viaggio", titolo: (t) => t.regali, passo: "ritocchi", campo: "regali" },
  ...novita("viaggio", RINFORZI, { mosse: "cambio" }),
  esperienza: { gruppo: "viaggio", titolo: (t) => t.esperienza, passo: "ritocchi", campo: "esperienza", esempio: "cambio" },
  ...novita("comodita", COMODITA, { testi: "menu", box: "elenco", condividi: "elenco" }),
  ...novita("sorprese", CAOS, { scambi: "cambio", tipi: "cambio" }),
  istruzioni: { gruppo: "altro", titolo: (t) => t.manuale.titoli.istruzioni },
  codice: { gruppo: "altro", titolo: (t) => t.manuale.titoli.codice, passo: "ritocchi", campo: "codice" },
  stile: { gruppo: "altro", titolo: (t) => t.manuale.titoli.stile },
};
const NOMI = Object.keys(VOCI) as NomeVoce[];

interface Attrezzi {
  testi: () => Testi;
  crea: Crea;
  /** Porta alla scelta di cui parla la voce. */
  porta: (passo: Passo, campo?: string) => void;
}
export interface Manuale { mostra: (gruppo: GruppoGuida | null) => void }

export function preparaManuale(dove: HTMLElement, { testi, crea, porta }: Attrezzi): Manuale {
  const t = () => testi().manuale;
  const titolo = crea("h2", () => t().titolo);
  titolo.id = "t-manuale";
  const filtri = crea("div", "", "filtri");
  filtri.setAttribute("role", "group");
  filtri.setAttribute("aria-labelledby", titolo.id);
  const tasti = ([null, ...GRUPPI_GUIDA] as const).map((gruppo) => {
    const tasto = bottone(crea, () => (gruppo ? t().gruppi[gruppo] : t().tutto), () => mostra(gruppo));
    filtri.append(tasto);
    return [tasto, gruppo] as const;
  });
  const gruppi = GRUPPI_GUIDA.map((gruppo) => {
    const blocco = crea("section", "", "capitolo");
    blocco.append(crea("h3", () => t().gruppi[gruppo]), ...NOMI.filter((nome) => VOCI[nome].gruppo === gruppo).map(scheda));
    return [blocco, gruppo] as const;
  });
  dove.append(titolo, crea("p", () => t().aiuto), filtri, ...gruppi.map(([blocco]) => blocco));

  function scheda(nome: NomeVoce): HTMLElement {
    const { titolo: suo, passo, campo, esempio } = VOCI[nome];
    const testo = () => t().voci[nome];
    const el = crea("details", "", "spiegata");
    el.append(crea("summary", () => suo(testi())));
    for (const parte of ["cosa", "come", "quando"] as const) {
      const riga = crea("div", "", "spiega");
      riga.append(crea("h4", () => t().parti[parte]), ...paragrafi(crea, () => testo()[parte]));
      el.append(riga);
      if (parte === "cosa" && esempio) el.append(disegno(nome, esempio));
    }
    if (passo) el.append(bottone(crea, () => t().porta, () => porta(passo, campo), "collegamento"));
    return el;
  }

  /** Gli esempi sono disegnati qui, non sono fotografie del gioco. */
  function disegno(nome: NomeVoce, tipo: Esempio): HTMLElement {
    const figura = crea("figure", "", `esempio ${tipo}`);
    // Le lingue hanno lo stesso numero di righe: lo controlla `test/manuale.test.ts`.
    const riga = (i: number, k: number) => t().esempi[nome as keyof Testi["manuale"]["esempi"]].righe[i]![k]!;
    const quante = t().esempi[nome as keyof Testi["manuale"]["esempi"]].righe.length;
    if (tipo === "cambio") {
      const testa = crea("div", "", "riga testa");
      testa.append(crea("span", () => t().prima), crea("span", () => t().dopo));
      figura.append(testa);
    }
    for (let i = 0; i < quante; i++) {
      const el = crea("div", "", "riga");
      if (tipo === "menu") {
        const scelte = crea("span", "", "scelte-menu");
        riga(i, 1).split(" | ").forEach((_, k) => {
          const pezzo = () => riga(i, 1).split(" | ")[k]!;
          scelte.append(crea("span", () => pezzo().replaceAll("*", ""), pezzo().startsWith("*") ? "qui" : ""));
        });
        el.append(crea("b", () => riga(i, 0)), scelte);
      } else el.append(crea(tipo === "cambio" ? "span" : "b", () => riga(i, 0)), crea("span", () => riga(i, 1)));
      figura.append(el);
    }
    figura.append(crea("figcaption", () => t().esempi[nome as keyof Testi["manuale"]["esempi"]].sotto));
    return figura;
  }

  function mostra(gruppo: GruppoGuida | null) {
    for (const [tasto, suo] of tasti) tasto.setAttribute("aria-pressed", String(suo === gruppo));
    for (const [blocco, suo] of gruppi) blocco.hidden = gruppo !== null && suo !== gruppo;
  }
  mostra(null);
  return { mostra };
}
