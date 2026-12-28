// "Le mie partite": l'elenco delle ROM create su questo dispositivo, quante ne hai finite, e la pagina di ognuna.
import type { Icone } from "../dati/icone.ts";
import { riempi, type Lingua } from "../i18n/lingua.ts";
import { leggiAtlante, type Atlante } from "../random/atlante.ts";
import { nuzlockeDi } from "../random/sfide.ts";
import { bottone, sceltaFile, type Testo } from "./campi.ts";
import { conteggio } from "./compagno.ts";
import { figurina, mascotte } from "./creature.ts";
import { mettiAtlante, mettiIcone, prendiAtlante, prendiIcone, togliAtlante } from "./deposito.ts";
import { versioneDi } from "./differenze.ts";
import { mostraPartita, type AttrezziPartita } from "./partita.ts";
import {
  chiaveDi, classifica, leggiDiario, nomeCategoria, nomeDifficolta, nomePartita, nuovaPartita, riassumi, scriviDiario, unisci, type Conto, type Partita, type Sfida,
} from "./partite.ts";

const MEMORIA = "poke-forge-diario";
/** I dati di una partita pesano circa 50 kB: oltre, il file è quello sbagliato, magari la ROM. */
const COPIA_MASSIMA = 50_000_000;
interface Attrezzi extends Pick<AttrezziPartita, "testi" | "progetto" | "tastoCopia" | "link" | "rifai" | "sfide"> {
  lingua: () => Lingua;
  crea: (tag: string, testo: Testo, classe?: string) => HTMLElement;
  /** Porta alla pagina di una partita, o all'elenco se è null. */
  vai: (chiave: string | null) => void;
  /** Rifà i conti di una partita dalla ROM originale, senza scaricare niente. */
  rileggi: (file: File, partita: Partita, avanza: (percento: number) => void) => Promise<{ atlante: Atlante; icone: Icone | null } | string>;
}

interface Diario {
  /** Segna una ROM appena creata; con `sfida` aggiunge anche un avversario, ancora senza nome. Restituisce la sua chiave. */
  segna: (gioco: string, codice: string, sfida?: boolean, dati?: { atlante: Atlante; icone: Icone | null }) => string;
  /** Mostra una partita, o l'elenco se è "" o non esiste più. */
  mostra: (chiave: string) => void;
  partite: () => Partita[];
  /** La carta di una partita: dice l'essenziale e porta alla sua pagina. */
  scheda: (p: Partita) => HTMLElement;
}

export function preparaDiario(dove: HTMLElement, a: Attrezzi): Diario {
  const { crea } = a;
  const t = () => a.testi().diario;
  /** Usata solo se il browser non permette di ricordare niente: il diario vale per questa visita. */
  let inMemoria: Partita[] = [];
  let siRicorda = true;

  function leggi(): Partita[] {
    try {
      return siRicorda ? leggiDiario(localStorage.getItem(MEMORIA) ?? "") ?? [] : inMemoria;
    } catch {
      siRicorda = false;
      return inMemoria;
    }
  }
  function scrivi(partite: Partita[]) {
    inMemoria = partite;
    try {
      if (siRicorda) localStorage.setItem(MEMORIA, scriviDiario(partite));
    } catch {
      siRicorda = false;
    }
    avviso.hidden = siRicorda;
  }
  /** Si rilegge ogni volta: il diario può essere aperto anche in un'altra scheda. */
  function cambia(chiave: string, novita: Partial<Partita>): Partita | undefined {
    const partite = leggi().map((p) => (chiaveDi(p) === chiave ? { ...p, ...novita, cambiata: Date.now() } : p));
    scrivi(partite);
    return partite.find((p) => chiaveDi(p) === chiave);
  }

  const vuoto = crea("p", () => t().vuoto, "nota");
  const avviso = crea("p", () => t().nonSiRicorda, "nota");
  avviso.hidden = true;
  const conti = crea("div", "", "conti");
  const giochi = crea("p", "", "usate");
  const amici = crea("div", "", "amici");
  const nomi = document.createElement("datalist");
  nomi.id = "nomi-amici";
  const elenco = crea("div", "", "partite");
  const risposta = crea("p", "");
  risposta.setAttribute("role", "status");
  const titolo = crea("h2", () => t().titolo);
  titolo.id = "t-diario";
  titolo.tabIndex = -1;
  // La stanza ha due facce: l'elenco e una partita sola.
  const lista = crea("div", "", "lista-partite");
  const installa = crea("div", "", "installa");
  installa.hidden = true;
  lista.append(titolo, crea("p", () => t().aiuto), avviso, vuoto, elenco, conti, giochi, amici, copie(), risposta, installa);
  const titoloPartita = crea("h2", "", "solo-voce");
  const pagina = crea("div", "", "una-partita");
  const sola = crea("div", "");
  sola.append(titoloPartita, pagina);
  sola.hidden = true;
  dove.append(lista, sola, nomi);

  function disegnaConti(partite: Partita[]) {
    const { difficolta, giochi: usati } = riassumi(partite);
    disegnaAmici(partite);
    vuoto.hidden = partite.length > 0;
    const numeri = (c: Conto) => (["create", "finite", "perse"] as const).map((quale) => {
      const riga = crea("span", "", c[quale] ? "" : "zero");
      riga.append(crea("b", String(c[quale])), " ", crea("span", () => t().conti[quale]));
      return riga;
    });
    conti.replaceChildren(...difficolta.filter(([nome, c]) => partite.length > 0 && (nome !== "personalizzata" || c.create > 0)).map(([nome, c]) => {
      const scheda = crea("div", "", "conto");
      const figura = crea("span", "", "ritratto");
      figura.setAttribute("aria-hidden", "true");
      figura.innerHTML = nome === "personalizzata" ? figurina("stivalo") : mascotte(nome);
      const righe = crea("p", "");
      righe.append(...numeri(c));
      scheda.append(figura, crea("h3", () => nomeCategoria(a.testi(), nome)), righe);
      return scheda;
    }));
    giochi.hidden = partite.length === 0;
    giochi.replaceChildren(crea("span", () => t().giochi), ...usati.flatMap(([gioco, quante]) => {
      const [classe, nome] = versioneDi(gioco)!;
      return [crea("span", () => `${a.testi()[nome]} × ${quante}`, `gioco ${classe}`)];
    }));
  }

  /** Chi hai sfidato e com'è finita. */
  function disegnaAmici(partite: Partita[]) {
    const righe = classifica(partite);
    amici.hidden = righe.length === 0;
    nomi.replaceChildren(...righe.filter(([nome]) => nome).map(([nome]) => new Option("", nome)));
    if (!righe.length) return;
    const tabella = document.createElement("table");
    const testa = tabella.createTHead().insertRow();
    const colonne = ["vinta", "persa", "pari", "aperta"] as const;
    for (const testo of [() => t().sfide.amico, ...colonne.map((c) => () => t().sfide.colonne[c])]) {
      const cella = crea("th", testo) as HTMLTableCellElement;
      cella.scope = "col";
      testa.append(cella);
    }
    const corpo = tabella.createTBody();
    for (const [nome, punti] of righe) {
      const riga = corpo.insertRow();
      const chi = crea("th", nome || (() => t().sfide.senzaNome)) as HTMLTableCellElement;
      chi.scope = "row";
      riga.append(chi, ...colonne.map((c) => crea("td", String(punti[c]), punti[c] ? "" : "zero")));
    }
    amici.replaceChildren(crea("h3", () => t().sfide.titolo), tabella);
  }

  /** Una partita nell'elenco: dice l'essenziale e porta alla sua pagina. */
  function scheda(p: Partita): HTMLElement {
    const [classe, nome] = versioneDi(p.gioco)!;
    const el = bottone(crea, "", () => a.vai(chiaveDi(p)), "partita");
    const stato = crea("span", () => t().esiti[p.esito], "stato");
    stato.dataset.esito = p.esito;
    const { vivi, caduti } = conteggio(p.catture);
    const dati = [
      p.creata && (() => new Intl.DateTimeFormat(a.lingua(), { dateStyle: "medium" }).format(p.creata)),
      p.tentativi.length > 0 && (() => riempi(a.testi().partita.tentativo, { numero: p.tentativi.length + 1 })),
      p.salvataggio && (() => `🏅 ${p.salvataggio!.medaglie}`),
      vivi + caduti > 0 && (() => `❤️ ${vivi}`), caduti > 0 && (() => `🪦 ${caduti}`),
      p.sfide.length > 0 && (() => `⚔️ ${p.sfide.length}`),
    ].filter((x): x is () => string => Boolean(x));
    const righe = crea("span", "", "data");
    righe.append(...dati.map((testo) => crea("span", testo)));
    el.append(crea("span", () => a.testi()[nome], `gioco ${classe}`), crea("strong", () => nomePartita(a.testi(), p)), stato,
      ...(nomePartita(a.testi(), p) !== nomeDifficolta(a.testi(), p.codice) ? [crea("span", () => nomeDifficolta(a.testi(), p.codice), "data")] : []), righe);
    return el;
  }

  /** Toglie una partita con tutti i suoi dati. Le iconcine restano: servono alle altre partite dello stesso gioco. */
  function elimina(chiave: string) {
    scrivi(leggi().filter((x) => chiaveDi(x) !== chiave));
    void togliAtlante(chiave);
  }
  /** Nell'elenco delle partite, accanto alla carta c'è il tasto per eliminarla. */
  function voce(p: Partita, tutte: readonly Partita[]): HTMLElement {
    const el = crea("div", "", "voce-partita");
    const comeSiChiama = (x: Partita) => `${a.testi()[versioneDi(x.gioco)![1]]}, ${nomePartita(a.testi(), x)}`;
    // Due partite con lo stesso nome si distinguono dalla fine del codice, come nella pagina di ognuna.
    const gemelle = tutte.filter((x) => comeSiChiama(x) === comeSiChiama(p)).length > 1;
    const nome = () => (gemelle ? `${comeSiChiama(p)} (${p.codice.split(".").at(-1)!})` : comeSiChiama(p));
    const via = bottone(crea, "", () => {
      if (!confirm(riempi(t().togliSicuro, { nome: nome() }))) return;
      const posto = [...elenco.children].indexOf(el);
      elimina(chiaveDi(p));
      disegna();
      const tolta = nome();
      risposta.replaceChildren(crea("span", () => riempi(t().tolta, { nome: tolta })));
      // Il tasto premuto non c'è più: si resta sulla partita che ha preso il suo posto.
      (elenco.children[Math.min(posto, elenco.children.length - 1)]?.querySelector("button") ?? titolo).focus();
    }, "elimina");
    const cestino = crea("span", "🗑️");
    cestino.setAttribute("aria-hidden", "true");
    via.append(cestino, crea("span", () => riempi(t().togliNome, { nome: nome() }), "solo-voce"));
    el.append(scheda(p), via);
    return el;
  }

  /** Il browser può cancellare tutto: una copia si salva e si ricarica, anche su un altro dispositivo. */
  function copie(): HTMLElement {
    const riga = crea("div", "", "codice copie");
    const salva = crea("button", () => t().salvaCopia) as HTMLButtonElement;
    salva.type = "button";
    salva.addEventListener("click", async () => {
      const indirizzo = URL.createObjectURL(new Blob([await copia()], { type: "application/json" }));
      const file = document.createElement("a");
      file.href = indirizzo;
      file.download = "poke-forge-diario.json";
      file.click();
      setTimeout(() => URL.revokeObjectURL(indirizzo), 10_000);
    });
    const carica = sceltaFile(crea, () => t().caricaCopia, ".json,application/json", async (file) => {
      const testo = file.size > COPIA_MASSIMA ? "" : await file.text().catch(() => "");
      const altre = leggiDiario(testo);
      if (altre) {
        const { atlanti } = JSON.parse(testo) as { atlanti?: Record<string, unknown> | null };
        for (const chiave of altre.map(chiaveDi)) {
          const atlante = leggiAtlante(atlanti?.[chiave]);
          if (atlante) await mettiAtlante(chiave, atlante);
        }
        scrivi(unisci(leggi(), altre));
        disegna();
      }
      risposta.className = altre ? "" : "errore";
      risposta.replaceChildren(crea("span", () => (altre ? riempi(t().copiaCaricata, { quante: altre.length }) : t().copiaSbagliata)));
    });
    riga.append(salva, carica, crea("small", () => t().copieAiuto));
    return riga;
  }

  /** Il diario con i percorsi di ogni partita. Le iconcine no: vengono dalla ROM e restano su questo dispositivo. */
  async function copia(): Promise<string> {
    const partite = leggi();
    const atlanti: Record<string, Atlante> = {};
    for (const chiave of partite.map(chiaveDi)) {
      const atlante = await prendiAtlante(chiave);
      if (atlante) atlanti[chiave] = atlante;
    }
    return JSON.stringify({ ...JSON.parse(scriviDiario(partite)), atlanti });
  }

  function disegna() {
    const partite = leggi();
    avviso.hidden = siRicorda;
    disegnaConti(partite);
    // Chi segue più partite trova in cima quella toccata per ultima.
    elenco.replaceChildren(...[...partite].sort((x, y) => y.cambiata - x.cambiata).map((p) => voce(p, partite)));
  }

  /** La partita aperta; "" se si vede l'elenco. */
  let aperta = "";
  let richiesta = 0;
  async function mostra(chiave: string) {
    const p = leggi().find((x) => chiaveDi(x) === chiave);
    // Se mentre si leggono i dati se ne apre un'altra, questa non deve comparire al suo posto.
    const mia = ++richiesta;
    aperta = p ? chiave : "";
    lista.hidden = p !== undefined;
    sola.hidden = p === undefined;
    if (!p) {
      pagina.replaceChildren();
      disegna();
      return;
    }
    titoloPartita.textContent = `${a.testi()[versioneDi(p.gioco)![1]]}, ${nomePartita(a.testi(), p)}`;
    pagina.replaceChildren();
    const [atlante, icone] = await Promise.all([prendiAtlante(chiave), prendiIcone(p.gioco)]);
    if (mia !== richiesta) return;
    mostraPartita(pagina, leggi().find((x) => chiaveDi(x) === chiave) ?? p, atlante, icone, {
      ...a, partite: leggi, apri: a.vai, idAmici: nomi.id,
      cambia: (novita) => cambia(chiave, novita),
      togli() {
        elimina(chiave);
        a.vai(null);
      },
      async rileggi(file, partita, avanza) {
        const letto = await a.rileggi(file, partita, avanza);
        if (typeof letto === "string") return letto;
        await conserva(chiave, partita.gioco, letto);
        if (aperta === chiave) await mostra(chiave);
        return null;
      },
    });
  }
  async function conserva(chiave: string, gioco: string, { atlante, icone }: { atlante: Atlante; icone: Icone | null }) {
    await Promise.all([mettiAtlante(chiave, atlante), ...(icone ? [mettiIcone(gioco, icone)] : [])]);
  }
  disegna();
  // Un'altra scheda ha cambiato il diario.
  addEventListener("storage", (evento) => { if (evento.key === MEMORIA || evento.key === null) void mostra(aperta); });

  return {
    mostra: (chiave) => void mostra(chiave),
    partite: leggi,
    scheda,
    segna(gioco, codice, sfida = false, dati) {
      const partite = leggi();
      const chiave = chiaveDi({ gioco, codice });
      // Rifare la stessa partita non la conta due volte.
      const p = partite.find((x) => chiaveDi(x) === chiave) ?? {
        ...nuovaPartita(gioco, codice, Date.now()),
        // Per le sfide può averlo già deciso la regola.
        nuzlocke: nuzlockeDi(codice),
      };
      const sfide: Sfida[] = sfida && !p.sfide.length ? [{ amico: "", risultato: "aperta" }] : p.sfide;
      scrivi(unisci(partite.filter((x) => x !== p), [{ ...p, sfide }]));
      if (dati) void conserva(chiave, gioco, dati);
      disegna();
      return chiave;
    },
  };
}
