// Come ragionano gli avversari di Difficile e Hardcore, al posto dello script che valuta soltanto i danni. Scritto da
// noi, una volta sola per tutti i giochi; il significato dei comandi viene dalle decompilazioni pokebw2 (GPL-3.0,
// https://github.com/fuddlesworth/pokebw2) e pokeplatinum (https://github.com/pret/pokeplatinum, solo consultata).
// Ogni mossa parte da 100 punti e il gioco usa quella che ne ha di più.
import type { DatiMosse } from "./mosse.ts";
import type { Voce } from "./script.ts";

/** I comandi hanno gli stessi significati nelle due generazioni, ma numeri e valori diversi. */
const COMUNI = {
  seCaso: 0, punti: 4, sePsSotto: 5, sePsSopra: 6, appenaEntrato: 67, salta: 76, fine: 77, seCompagno: 81, categoria: 93,
  ultimaCategoria: 94, compagnoFaDiPiu: 97, haSuperefficace: 98, potenziamenti: 100,
} as const;
const [AVVERSARIO, IO] = [0, 1];
export const LINGUE = {
  4: {
    ...COMUNI, seMinore: 17, seMaggiore: 18, seUguale: 19, seDiverso: 20, inTabella: 25, danno: 32, seVelocita: 36, squadraViva: 38,
    mossa: 39, effetto: 40, seEfficacia: 43, seMandaKo: 53,
    /** Sonno e congelamento insieme: qui si controllano i bit dello stato. */
    seIndifeso: [[9, AVVERSARIO, 7 | 32]],
    supporto: 2, fisica: 0, speciale: 1, doppia: 80, quadrupla: 160, ultimoEffetto: 276,
  },
  5: {
    ...COMUNI, seMinore: 19, seMaggiore: 20, seUguale: 21, seDiverso: 22, inTabella: 27, danno: 34, seVelocita: 38, squadraViva: 39,
    mossa: 40, effetto: 41, seEfficacia: 44, seMandaKo: 54,
    seIndifeso: [[11, AVVERSARIO, 2], [11, AVVERSARIO, 3]],
    supporto: 0, fisica: 1, speciale: 2, doppia: 4, quadrupla: 5, ultimoEffetto: 0xffff,
  },
} as const;
const PIU_LENTO = 1;
const [NON_MIGLIORE, MIGLIORE] = [1, 2];

/** Effetti delle mosse, raggruppati per come le userebbe una persona. */
export const EFFETTI = {
  esplode: [7],
  priorita: [103],
  /** Retromarcia e Invertivolt: colpisce e lascia il posto a un compagno. */
  perno: [228],
  /** Un turno per caricarsi, o il colpo arriva dopo: l'avversario fa in tempo a rispondere. */
  lente: [39, 75, 145, 148, 151, 155, 170, 255, 256, 263, 272],
  /** Il contraccolpo, il turno di riposo o le statistiche che calano: se basta un attacco pulito, meglio quello. */
  costose: [27, 45, 48, 80, 182, 198, 204, 229, 253, 262, 269, 334],
  cura: [32, 132, 214],
  /** Hanno senso anche con pochi PS. */
  ultimaSpiaggia: [32, 37, 98, 111, 116, 127, 132, 168, 179, 214, 220, 270],
  potenzia: [10, 13, 50, 52, 53, 208, 211, 212, 277, 284, 290, 308, 312, 316, 321, 322, 327],
  addormenta: [1],
  scotta: [167],
  /** Ruggito, Turbine e Nube: cancellano i potenziamenti dell'avversario. */
  annulla: [25, 28],
  trappole: [112, 249, 266],
  provoca: [175],
} as const;

/** Punti e probabilità (su 256) del ragionamento. */
export const PESI = {
  ko: 7, koPriorita: 2, koImprecisa: -2, koCostosa: -1, koLenta: -5,
  migliore: 1, efficace: 2, finisci: 1, allStretta: 1, debole: -1, imprecisa: -1, sorpresa: 26,
  prioritaDisperata: 3, perno: 4, esplode: 4,
  /** Il gioco toglie 8 punti alle cure di chi è più veloce, per una svista: qui si recuperano. */
  cura: 10, pochiPs: -3, quasiKo: -2, dorme: 3, potenziaMale: -3, potenziatoAbbastanza: -4,
  addormenta: 2, scotta: 2, scottaInutile: -1, annulla: 4, trappole: 2, provoca: 2,
} as const;
export type Pesi = { [K in keyof typeof PESI]: number };

/** Sotto questa precisione una mossa fallisce spesso. Zero vuol dire che non sbaglia mai. */
const PRECISA = 85;
export const mosseImprecise = (dati: Pick<DatiMosse, "mossa">, quante: number) => Array.from({ length: quante }, (_, m) => m)
  .filter((m) => { const { categoria, precisione } = dati.mossa(m); return categoria > 0 && precisione > 0 && precisione < PRECISA; });

/** `imprecise`: numeri delle mosse che falliscono spesso. Le etichette diventano distanze in `script.ts`. */
export function scriviRagionamento(generazione: 4 | 5, imprecise: readonly number[], p: Pesi = PESI): Voce[] {
  const C = LINGUE[generazione];
  const voci: Voce[] = [];
  const r = {
    qui: (nome: string) => voci.push(`${nome}:`),
    leggi: (...comando: number[]) => voci.push(comando),
    /** Se la condizione è vera va a `nome`, altrimenti prosegue. */
    se: (comando: number, valori: readonly number[], nome: string) => voci.push([comando, ...valori, nome]),
    /** Se il numero appena letto è nell'elenco va a `nome`. */
    seIn: (elenco: keyof typeof EFFETTI, nome: string) => {
      const { [elenco]: [primo, ...altri] } = EFFETTI;
      voci.push(altri.length === 0 ? [C.seUguale, primo, nome] : [C.inTabella, `#${elenco}`, nome]);
    },
    seImprecisa: (nome: string) => voci.push([C.mossa], [C.inTabella, "#imprecise", nome]),
    vai: (nome: string) => voci.push([C.salta, nome]),
    punti: (n: number) => { if (n) voci.push([C.punti, n]); },
    fine: () => voci.push([C.fine]),
    elenco: (nome: string, numeri: readonly number[]) => voci.push(`#${nome}:`, { elenco: numeri }),
  };
  r.se(C.seCompagno, [], "fine");
  r.se(C.seMandaKo, [0], "ko");
  r.leggi(C.categoria);
  r.se(C.seUguale, [C.supporto], "supporto");

  /* ---- Un attacco che non basta per il KO ---- */
  r.leggi(C.effetto);
  r.seIn("esplode", "esplosione");
  r.seIn("perno", "perno");
  r.seIn("lente", "lenta");
  r.qui("attacco");
  r.leggi(C.danno, 0);
  r.se(C.seUguale, [NON_MIGLIORE], "debole");
  r.se(C.seDiverso, [MIGLIORE], "fine");
  // Ogni tanto sceglie altro: chi fa sempre la cosa giusta è prevedibile.
  r.se(C.seCaso, [p.sorpresa], "fine");
  r.punti(p.migliore);
  r.se(C.seEfficacia, [C.doppia], "efficace");
  r.se(C.seEfficacia, [C.quadrupla], "efficace");
  r.vai("dopoEfficace");
  r.qui("efficace");
  r.punti(p.efficace);
  r.qui("dopoEfficace");
  r.se(C.sePsSopra, [AVVERSARIO, 40], "nonFinisce");
  r.punti(p.finisci);
  r.qui("nonFinisce");
  r.se(C.sePsSopra, [IO, 35], "controllaPrecisione");
  r.punti(p.allStretta);
  r.qui("controllaPrecisione");
  r.seImprecisa("imprecisa");
  r.fine();
  r.qui("imprecisa");
  r.se(C.seCaso, [128], "fine");
  r.punti(p.imprecisa);
  r.fine();

  r.qui("debole");
  r.punti(p.debole);
  // Con pochi PS e più lento, l'ultima occasione è un attacco che parte per primo.
  r.leggi(C.effetto);
  r.seIn("priorita", "disperata");
  r.fine();
  r.qui("disperata");
  r.se(C.sePsSopra, [IO, 30], "fine");
  r.se(C.seVelocita, [PIU_LENTO], "colpoVeloce");
  r.fine();
  r.qui("colpoVeloce");
  r.punti(p.prioritaDisperata);
  r.fine();

  // Lascia il posto a chi fa più male, ma solo se lui non ha un attacco adatto.
  r.qui("perno");
  r.se(C.haSuperefficace, [], "attacco");
  r.se(C.sePsSotto, [AVVERSARIO, 25], "attacco");
  r.se(C.compagnoFaDiPiu, [0], "lasciaIlPosto");
  r.vai("attacco");
  r.qui("lasciaIlPosto");
  r.se(C.seCaso, [51], "attacco");
  r.punti(p.perno);
  r.fine();

  r.qui("lenta");
  r.se(C.seCaso, [51], "attacco");
  r.punti(-2);
  r.vai("attacco");

  // Esplodere conviene quando è quasi finito e ha ancora compagni.
  r.qui("esplosione");
  r.leggi(C.squadraViva, IO);
  r.se(C.seUguale, [0], "sprecata");
  r.se(C.sePsSopra, [IO, 30], "sprecata");
  r.se(C.seCaso, [90], "fine");
  r.punti(p.esplode);
  r.fine();
  r.qui("sprecata");
  r.punti(-3);
  r.fine();

  /* ---- L'attacco che manda KO ---- */
  r.qui("ko");
  r.leggi(C.effetto);
  r.seIn("esplode", "koEsplosivo");
  r.punti(p.ko);
  r.seIn("lente", "koLento");
  r.seIn("costose", "koCostoso");
  r.seIn("priorita", "koVeloce");
  r.vai("koPreciso");
  r.qui("koEsplosivo");
  r.leggi(C.squadraViva, IO);
  r.se(C.seUguale, [0], "sprecata");
  r.se(C.sePsSopra, [IO, 45], "fine");
  r.punti(p.esplode);
  r.fine();
  r.qui("koLento");
  r.punti(p.koLenta);
  r.fine();
  r.qui("koCostoso");
  r.punti(p.koCostosa);
  r.vai("koPreciso");
  r.qui("koVeloce");
  r.se(C.seVelocita, [PIU_LENTO], "anticipa");
  r.vai("koPreciso");
  r.qui("anticipa");
  r.punti(p.koPriorita);
  r.qui("koPreciso");
  r.seImprecisa("koImpreciso");
  r.fine();
  r.qui("koImpreciso");
  r.punti(p.koImprecisa);
  r.fine();

  /* ---- Mosse di supporto ---- */
  r.qui("supporto");
  r.leggi(C.effetto);
  r.seIn("cura", "cura");
  r.seIn("ultimaSpiaggia", "fine");
  // Con pochi PS, o con l'avversario quasi KO, prepararsi è un turno regalato.
  r.se(C.sePsSopra, [IO, 35], "abbastanzaPs");
  r.punti(p.pochiPs);
  r.qui("abbastanzaPs");
  r.se(C.sePsSopra, [AVVERSARIO, 30], "avversarioInForma");
  r.punti(p.quasiKo);
  r.qui("avversarioInForma");
  r.seIn("potenzia", "potenzia");
  r.seIn("addormenta", "addormenta");
  r.seIn("scotta", "scotta");
  r.seIn("annulla", "annulla");
  r.seIn("trappole", "trappole");
  r.seIn("provoca", "provoca");
  r.fine();

  r.qui("cura");
  r.se(C.seVelocita, [PIU_LENTO], "fine");
  r.se(C.sePsSopra, [IO, 50], "fine");
  r.se(C.seCaso, [40], "fine");
  r.punti(p.cura);
  r.fine();

  r.qui("potenzia");
  r.leggi(C.potenziamenti, IO);
  r.se(C.seMaggiore, [3], "potenziatoAbbastanza");
  // Un avversario che dorme regala un turno.
  for (const [comando, ...valori] of C.seIndifeso) r.se(comando, valori, "turnoLibero");
  r.se(C.sePsSopra, [IO, 70], "fine");
  r.se(C.seVelocita, [PIU_LENTO], "potenziaMale");
  r.fine();
  r.qui("potenziatoAbbastanza");
  r.punti(p.potenziatoAbbastanza);
  r.fine();
  r.qui("turnoLibero");
  r.punti(p.dorme);
  r.fine();
  r.qui("potenziaMale");
  r.punti(p.potenziaMale);
  r.fine();

  const spesso = (punti: number, salta = 64) => {
    r.se(C.seCaso, [salta], "fine");
    r.punti(punti);
    r.fine();
  };
  r.qui("addormenta");
  r.se(C.sePsSotto, [AVVERSARIO, 45], "fine");
  spesso(p.addormenta);

  // Scottare serve contro chi attacca da vicino, non contro chi usa mosse speciali.
  r.qui("scotta");
  r.leggi(C.ultimaCategoria);
  r.se(C.seUguale, [C.fisica], "scottaSi");
  r.se(C.seUguale, [C.speciale], "scottaNo");
  r.fine();
  r.qui("scottaSi");
  spesso(p.scotta);
  r.qui("scottaNo");
  r.punti(p.scottaInutile);
  r.fine();

  r.qui("annulla");
  r.leggi(C.potenziamenti, AVVERSARIO);
  r.se(C.seMinore, [2], "fine");
  spesso(p.annulla, 40);

  // Le trappole rendono se l'avversario ha ancora tanti Pokémon da far entrare.
  r.qui("trappole");
  r.leggi(C.squadraViva, AVVERSARIO);
  r.se(C.seMinore, [3], "fine");
  r.leggi(C.appenaEntrato, IO);
  r.se(C.seUguale, [0], "fine");
  spesso(p.trappole, 77);

  r.qui("provoca");
  r.leggi(C.ultimaCategoria);
  r.se(C.seDiverso, [C.supporto], "fine");
  spesso(p.provoca, 100);

  r.qui("fine");
  r.fine();
  for (const [nome, effetti] of Object.entries(EFFETTI)) if (effetti.length > 1) r.elenco(nome, effetti.filter((e) => e <= C.ultimoEffetto));
  r.elenco("imprecise", imprecise);
  return voci;
}
