// La pagina di una partita sola: chi si trova nei percorsi, i propri Pokémon, la ricerca e il diario. Legge e cambia
// solo la partita che le è stata data.
import { leggi as leggiByte } from "../core/binario.ts";
import { disegnaIcona, LATO, type Icone } from "../dati/icone.ts";
import { leggiSalvataggio, PESO_MASSIMO, type Avanzamento } from "../dati/salvataggio.ts";
import { TUTTI_I_PROFILI } from "../giochi/profili.ts";
import { nomeTappa, riempi, type Testi } from "../i18n/lingua.ts";
import type { Atlante, Luogo, Presenza } from "../random/atlante.ts";
import { codiceAttuale, opzioniDa } from "../random/opzioni.ts";
import { regoleDi, sfidaDelCodice } from "../random/sfide.ts";
import { bottone, sceltaFile, type Crea } from "./campi.ts";
import {
  avvisi, cerca, conSalvataggio, conteggio, diChi, doveSiTrova, famigliaDi, parenti, presaIn, prossimoBoss, type Passaggio,
} from "./compagno.ts";
import { versioneDi } from "./differenze.ts";
import {
  chiaveDi, conTappa, daSalvataggio, ESITI, linkRacconto, LUNGHEZZA_NOME, LUNGHEZZA_NOTE, nomePartita, nomeSalvataggio, ORIGINI, racconto, ricomincia, RISULTATI,
  SFIDE_MASSIME, tappaTraguardo, tappeDi, vinta, VOTI, type Cattura, type Partita, type Sfida, type Stato,
} from "./partite.ts";

export interface AttrezziPartita {
  testi: () => Testi;
  progetto: string;
  crea: Crea;
  tastoCopia: (nome: () => string, contenuto: () => string, scritto: HTMLElement) => HTMLButtonElement;
  link: (gioco: string, codice: string) => string;
  rifai: (gioco: string, codice: string) => void;
  /** Rilegge la ROM originale per una partita creata prima che esistessero i percorsi; restituisce l'errore da mostrare. */
  rileggi: (file: File, partita: Partita, avanza: (percento: number) => void) => Promise<string | null>;
  partite: () => Partita[];
  /** Cambia questa partita e la restituisce com'è adesso. */
  cambia: (novita: Partial<Partita>) => Partita | undefined;
  togli: () => void;
  /** Passa a un'altra partita, o all'elenco se è null. */
  apri: (chiave: string | null) => void;
  idAmici: string;
  /** Porta alla stanza delle sfide. */
  sfide: () => void;
}
export const SCHEDE = ["percorsi", "pokemon", "cerca", "diario"] as const;
type Scheda = (typeof SCHEDE)[number];
/** Per distinguere una lotta che si chiude con un boss da una qualsiasi: chi supera il limite si vede subito. */
const IN_SQUADRA = 6;

export function mostraPartita(dove: HTMLElement, iniziale: Partita, atlante: Atlante | null, icone: Icone | null, a: AttrezziPartita) {
  const { crea } = a;
  let p = iniziale;
  const testi = a.testi();
  const t = testi.partita;
  const d = testi.diario;
  const [classe, chiaveGioco] = versioneDi(p.gioco)!;
  const gioco = testi[chiaveGioco];
  const nuzlocke = () => p.nuzlocke === "si";
  /** Nella Nuzlocke, o se lo chiede la sfida, non si supera il livello del prossimo boss. */
  const conLimite = () => nuzlocke() || regoleDi(p.codice).includes("limite");
  const tasto = (testo: string, fai: () => void, nome = "") => bottone(crea, testo, fai, nome);
  /** Ricorda dove si era: dopo un cambio la pagina si ridisegna e il tasto premuto va ritrovato. */
  const fuoco = <T extends HTMLElement>(el: T, chiave: string): T => { el.dataset.fuoco = chiave; return el; };

  let scheda: Scheda = "percorsi";
  /** Gruppi e luoghi aperti. Si parte da dove si è arrivati nel viaggio. */
  const aperti = new Set<string>();
  let cercato = "";
  let trovato = 0;
  let bossSvelato = false;
  /** Qualcosa da decidere prima di andare avanti, scritto accanto a ciò che si è toccato. */
  let domanda: { dove: string; disegna: () => HTMLElement } | null = null;

  const cambia = (novita: Partial<Partita>) => { p = a.cambia(novita) ?? p; };
  const segnaCatture = (catture: Cattura[]) => cambia({ catture, ...(p.esito === "daIniziare" ? { esito: "inCorso" as const } : {}) });

  // Nomi e figure
  const nomeDi = (specie: number) => atlante?.nomi[specie] || (specie ? riempi(testi.riepilogo.pokemonNumero, { id: specie }) : t.ignoto);
  const nomeLuogo = (l: Luogo) => (l.speciale
    ? (l.nome ? riempi(testi.riepilogo.speciali[l.speciale], { luogo: l.nome }) : testi.riepilogo.speciali[l.speciale].replace(" ({luogo})", ""))
    : l.nome || `${testi.riepilogo.zona} ${l.zona + 1}`);
  const luogoDi = (zona: number) => atlante?.luoghi.find((l) => l.zona === zona);
  const chiama = (c: Cattura) => c.soprannome || nomeDi(c.specie);
  const boss = (tappa: string) => nomeTappa(testi, tappa);

  function ritratto(specie: number): HTMLElement {
    const punti = icone && disegnaIcona(icone, specie);
    if (!punti) {
      const el = crea("span", specie ? nomeDi(specie).slice(0, 1) : "?", `icona tipo-${atlante?.tipi[specie]?.[0] ?? "x"}`);
      el.setAttribute("aria-hidden", "true");
      return el;
    }
    const tela = document.createElement("canvas");
    tela.width = tela.height = LATO;
    tela.className = "icona";
    tela.setAttribute("aria-hidden", "true");
    tela.getContext("2d")!.putImageData(new ImageData(punti, LATO, LATO), 0, 0);
    return tela;
  }
  function tipi(specie: number): HTMLElement {
    const el = crea("span", "", "tipi");
    el.append(...(atlante?.tipi[specie] ?? []).map((n) => crea("span", testi.tipi[n] ?? "", `tipo-${n}`)));
    return el;
  }
  const livelli = (minimo: number, massimo: number) => riempi(t.livello, { livello: minimo === massimo ? minimo : `${minimo}-${massimo}` });
  /** Il nome di un Pokémon porta alla sua scheda nella ricerca. */
  const rimando = (specie: number) => tasto(nomeDi(specie), () => { cercato = nomeDi(specie); trovato = specie; vai("cerca"); }, "rimando");

  // Testata: sempre in vista
  const testata = crea("header", "", "testata");
  const pannello = crea("div", "", "pannello");
  pannello.tabIndex = -1;
  pannello.id = "pannello-partita";
  pannello.setAttribute("role", "tabpanel");

  function disegnaTestata() {
    const scelta = document.createElement("select");
    scelta.setAttribute("aria-label", t.cambia);
    const nomi = a.partite().map((x) => [chiaveDi(x), `${testi[versioneDi(x.gioco)![1]]} · ${nomePartita(testi, x)}`, x.codice.split(".").at(-1)!] as const);
    for (const [chiave, nome, seme] of nomi) {
      // Due partite con lo stesso nome si distinguono dalla fine del codice.
      scelta.add(new Option(nomi.filter((x) => x[1] === nome).length > 1 ? `${nome} (${seme})` : nome, chiave, false, chiave === chiaveDi(p)));
    }
    scelta.addEventListener("change", () => a.apri(scelta.value));
    const indietro = tasto("←", () => a.apri(null), "indietro");
    indietro.setAttribute("aria-label", t.tutte);
    const prossimo = atlante && prossimoBoss(p, atlante);
    const sotto = crea("p", "", "limite");
    sotto.append(crea("span", gioco, `gioco ${classe}`));
    if (prossimo) sotto.append(crea("strong", riempi(conLimite() ? t.boss.limite : t.boss.forte, { boss: boss(prossimo.nome), livello: prossimo.livello })));
    if (p.tentativi.length) sotto.append(crea("span", riempi(t.tentativo, { numero: p.tentativi.length + 1 })));
    const schede = crea("div", "", "schede");
    schede.setAttribute("role", "tablist");
    schede.append(...SCHEDE.map((nome) => {
      const el = fuoco(tasto(t.schede[nome], () => vai(nome)), `scheda-${nome}`);
      el.setAttribute("role", "tab");
      el.setAttribute("aria-selected", String(nome === scheda));
      el.setAttribute("aria-controls", pannello.id);
      return el;
    }));
    const riga = crea("div", "", "riga");
    riga.append(indietro, scelta);
    testata.replaceChildren(riga, sotto, schede);
  }

  function vai(nuova: Scheda) {
    scheda = nuova;
    domanda = null;
    disegna();
    // Si riparte dall'inizio della scheda, sotto la testata.
    if (dove.getBoundingClientRect().top < 0) dove.scrollIntoView({ block: "start" });
  }

  function disegna() {
    const chiave = (document.activeElement as HTMLElement | null)?.dataset?.fuoco;
    disegnaTestata();
    pannello.replaceChildren(...(p.nuzlocke === "chiedi" ? [chiediNuzlocke()] : []), ...{
      percorsi: schedaPercorsi, pokemon: schedaPokemon, cerca: schedaCerca, diario: schedaDiario,
    }[scheda]());
    if (chiave) dove.querySelector<HTMLElement>(`[data-fuoco="${chiave}"]`)?.focus({ preventScroll: true });
  }

  function chiediNuzlocke(): HTMLElement {
    const el = crea("section", "", "avviso-partita");
    const risposte = crea("div", "", "codice");
    const rispondi = (nuzlocke: "si" | "no") => {
      cambia({ nuzlocke });
      // Chi segue una partita ci tiene: si chiede al browser di non cancellarla quando gli serve spazio.
      navigator.storage?.persist?.().catch(() => {});
      disegna();
      pannello.focus({ preventScroll: true });
    };
    risposte.append(tasto(t.nuzlocke.si, () => rispondi("si"), "forte"), tasto(t.nuzlocke.no, () => rispondi("no")));
    el.append(crea("h3", t.nuzlocke.domanda), crea("p", t.nuzlocke.aiuto), risposte);
    return el;
  }

  /** Al posto di percorsi e ricerca, finché mancano i dati della partita. */
  function serveLaRom(): HTMLElement {
    const el = crea("section", "", "avviso-partita");
    if (!codiceAttuale(p.codice)) {
      el.append(crea("h3", t.manca.titolo), crea("p", t.manca.vecchia));
      return el;
    }
    const risposta = crea("p", "");
    risposta.setAttribute("role", "status");
    const scelta = sceltaFile(crea, t.manca.tasto, "", async (file) => {
      scelta.hidden = true;
      risposta.className = "";
      const errore = await a.rileggi(file, p, (percento) => { risposta.textContent = riempi(t.manca.leggo, { percento }); });
      if (errore === null) return;
      scelta.hidden = false;
      risposta.className = "errore";
      risposta.textContent = errore;
    });
    el.append(crea("h3", t.manca.titolo), crea("p", riempi(t.manca.aiuto, { gioco: riempi(d.giocoInLingua, { gioco, lingua: testi.lingue[TUTTI_I_PROFILI.find((x) => x.codice === p.gioco)!.lingua as "italiano"] }) })), scelta, risposta);
    return el;
  }

  /** Dove finisce la sfida; quando ci si arriva, la porta per la prossima. */
  function traguardo(): HTMLElement[] {
    const sfida = sfidaDelCodice(p.codice);
    if (!sfida?.traguardo) return [];
    const el = crea("section", "", "regola traguardo");
    el.append(crea("strong", `🏁 ${riempi(testi.sfide.traguardo, { cosa: testi.sfide.traguardi[sfida.traguardo] })}`));
    if (vinta(p)) el.append(crea("p", testi.sfide.traguardoFatto), tasto(testi.sfide.altraSfida, a.sfide));
    else el.append(crea("p", riempi(testi.sfide.traguardoManca, { boss: boss(tappaTraguardo(p.gioco, sfida.traguardo)) })));
    return [el];
  }

  /** Le regole della sfida e quella di un solo tipo: la ROM non le conosce, quindi si ricordano qui. */
  function regole(): HTMLElement[] {
    const squadra = p.catture.filter((c) => c.stato === "squadra").length;
    const tema = opzioniDa(p.codice)?.tema ?? null;
    const unTipo = tema === null ? [] : [crea("section", "", "regola")];
    if (tema !== null) {
      const tipo = { tipo: testi.tipi[tema]! };
      unTipo[0]!.append(crea("strong", riempi(testi.novita.tema.regola, tipo)), crea("p", riempi(testi.novita.tema.testo, tipo)));
    }
    return unTipo.concat(regoleDi(p.codice).map((regola) => {
      const el = crea("section", "", "regola");
      const { nome, testo } = testi.sfide.varianti[regola];
      el.append(crea("strong", riempi(testi.sfide.regola, { nome })), crea("p", testo));
      if (regola === "tre" && squadra > 3) el.append(crea("p", riempi(testi.sfide.troppi, { quanti: squadra })));
      return el;
    }));
  }

  // Percorsi
  function schedaPercorsi(): HTMLElement[] {
    if (!atlante) return [serveLaRom()];
    const tutto = crea("label", "", "campo interruttore");
    const interruttore = fuoco(document.createElement("input"), "tutto");
    interruttore.type = "checkbox";
    interruttore.setAttribute("role", "switch");
    interruttore.checked = p.mostraTutto;
    interruttore.addEventListener("change", () => { cambia({ mostraTutto: interruttore.checked }); disegna(); });
    const scritte = crea("span", "");
    scritte.append(crea("strong", t.percorsi.mostraTutto), crea("small", t.percorsi.mostraTuttoAiuto));
    tutto.append(interruttore, scritte);

    const prossimo = prossimoBoss(p, atlante)?.tappa ?? -1;
    const gruppi = [...atlante.tappe.keys(), -1].flatMap((tappa) => {
      const qui = atlante.luoghi.filter((l) => l.tappa === tappa);
      // Dove si trova qualcosa solo in acqua si torna più avanti, con Surf o una canna: quei luoghi vanno in fondo.
      const soloAcqua = (l: (typeof qui)[number]) => l.chi.every(([, , , dove]) => dove >= 2);
      const luoghi = [...qui.filter((l) => !soloAcqua(l)), ...qui.filter(soloAcqua)];
      if (luoghi.length === 0) return [];
      const passata = tappa >= 0 && (prossimo < 0 || tappa < prossimo);
      const titolo = tappa < 0 ? t.percorsi.altri : riempi(t.percorsi.fino, { boss: boss(atlante.tappe[tappa]!.nome) });
      const usate = luoghi.filter((l) => presaIn(p.catture, l.zona)).length;
      return [apribile(`g${tappa}`, "gruppo", [
        crea("span", passata ? `✓ ${titolo}` : titolo, "titolo"),
        crea("span", nuzlocke() ? riempi(t.percorsi.usate, { usate, quante: luoghi.length }) : riempi(t.percorsi.luoghi, { quanti: luoghi.length }), "nota"),
      ], () => luoghi.map(riquadroLuogo))];
    });
    const conti = conteggio(p.catture);
    return [
      ...traguardo(), ...regole(), riquadroBoss(),
      ...(nuzlocke() ? [crea("p", riempi(t.percorsi.conti, conti), "conti-nuzlocke")] : []),
      crea("p", t.percorsi.aiuto), tutto, ...gruppi,
    ];
  }

  /** Un riquadro che si apre: il contenuto nasce solo quando serve, perché i luoghi sono più di cento. */
  function apribile(chiave: string, nome: string, testa: HTMLElement[], contenuto: () => HTMLElement[], sempre = false): HTMLElement {
    const el = document.createElement("details");
    el.className = nome;
    const sommario = fuoco(document.createElement("summary"), chiave);
    sommario.append(...testa);
    el.append(sommario);
    let pieno = false;
    const riempiLo = () => {
      if (pieno) return;
      pieno = true;
      el.append(...contenuto());
    };
    el.open = sempre || aperti.has(chiave);
    if (el.open) riempiLo();
    el.addEventListener("toggle", () => {
      if (el.open) {
        aperti.add(chiave);
        riempiLo();
      } else aperti.delete(chiave);
    });
    return el;
  }

  function riquadroBoss(): HTMLElement {
    const prossimo = prossimoBoss(p, atlante!);
    const el = crea("section", "", "prossimo");
    if (!prossimo) {
      el.append(crea("p", t.boss.finiti));
      return el;
    }
    const squadre = atlante!.boss.filter((b) => b.tappa === prossimo.tappa);
    const tasti = crea("div", "", "codice");
    if (squadre.length) tasti.append(fuoco(tasto(bossSvelato ? t.boss.copri : t.boss.svela, () => { bossSvelato = !bossSvelato; disegna(); }), "svela"));
    tasti.append(fuoco(tasto(t.boss.battuto, () => {
      bossSvelato = false;
      cambia(conTappa(p, prossimo.nome));
      aperti.delete(`g${prossimo.tappa}`);
      const dopo = prossimoBoss(p, atlante!);
      if (dopo) aperti.add(`g${dopo.tappa}`);
      disegna();
    }, "forte"), "battuto"));
    el.append(crea("h3", riempi(t.boss.prossimo, { boss: boss(prossimo.nome) })),
      crea("p", riempi(nuzlocke() ? t.boss.regola : conLimite() ? testi.sfide.massimo : t.boss.consiglio, { livello: prossimo.livello })));
    if (prossimo.tipo !== undefined) el.append(crea("p", riempi(t.boss.nuovoTipo, { tipo: testi.tipi[prossimo.tipo]! })));
    el.append(tasti);
    if (bossSvelato) {
      for (const { nome, pokemon } of squadre) {
        const elenco = crea("ul", "", "presenze");
        elenco.append(...pokemon.map((x) => {
          const riga = crea("li", "");
          const chi = crea("div", "", "chi");
          chi.append(rimando(x.specie), tipi(x.specie), crea("span", livelli(x.livello, x.livello)));
          const dettagli = [x.strumento && riempi(t.boss.strumento, { strumento: x.strumento }), x.mosse.join(", ")].filter(Boolean).join(" · ");
          if (dettagli) chi.append(crea("small", dettagli));
          riga.append(ritratto(x.specie), chi);
          return riga;
        }));
        if (squadre.length > 1 && nome) el.append(crea("h4", nome));
        el.append(elenco);
      }
    }
    return el;
  }

  function riquadroLuogo(l: Luogo): HTMLElement {
    const chiave = `l${l.zona}`;
    const usata = nuzlocke() ? presaIn(p.catture, l.zona) : undefined;
    const testa = [crea("span", nomeLuogo(l), "titolo"), crea("span", usata
      ? (usata.stato === "mancato" ? t.percorsi.sfumato : `${usata.stato === "caduto" ? "🪦" : "✅"} ${chiama(usata)}`)
      : riempi(t.percorsi.quanti, { quanti: new Set(l.chi.map(([specie]) => specie)).size }), usata ? "usata" : "nota")];
    return apribile(chiave, "luogo", testa, () => {
      const contenuto: HTMLElement[] = [];
      if (domanda?.dove === chiave) contenuto.push(domanda.disegna());
      const gruppi = [["terra", l.chi.filter((c) => c[3] < 2)], ["acqua", l.chi.filter((c) => c[3] >= 2)]] as const;
      for (const [quale, chi] of gruppi) {
        if (chi.length === 0) continue;
        if (!l.speciale && (quale === "acqua" || gruppi[1][1].length > 0)) contenuto.push(crea("h4", t.percorsi[quale]));
        const elenco = crea("ul", "", "presenze");
        elenco.append(...chi.map((c) => presenza(l, c)));
        contenuto.push(elenco);
      }
      if (nuzlocke() && !usata) {
        contenuto.push(fuoco(tasto(t.percorsi.scappato, () => {
          segnaCatture([...p.catture, nuova({ specie: 0, luogo: l.zona, stato: "mancato" })]);
          disegna();
        }, "tenue"), `via-${chiave}`));
      }
      return contenuto;
    }, p.mostraTutto);
  }

  function presenza(l: Luogo, [specie, minimo, massimo, comeSta]: Presenza): HTMLElement {
    const riga = crea("li", "");
    const chi = crea("div", "", "chi");
    chi.append(rimando(specie), tipi(specie), crea("span", livelli(minimo, massimo)));
    if (comeSta % 2) chi.append(crea("span", t.percorsi.raro, "raro"));
    if (nuzlocke() && p.catture.some((c) => c.stato !== "mancato" && parenti(atlante!, c.specie, specie))) chi.append(crea("span", t.percorsi.famiglia, "raro"));
    riga.append(ritratto(specie), chi);
    if (nuzlocke()) {
      const preso = fuoco(tasto(t.percorsi.preso, () => prendi(`l${l.zona}`, { specie, luogo: l.zona, origine: "zona" })), `p${l.zona}-${specie}-${comeSta}`);
      preso.setAttribute("aria-label", riempi(t.percorsi.presoChi, { nome: nomeDi(specie) }));
      riga.append(preso);
    }
    return riga;
  }

  // Catture
  const nuova = (cosa: Partial<Cattura>): Cattura => {
    let ora = Date.now();
    while (p.catture.some((c) => c.id === `m${ora}`)) ora++;
    const posto: Stato = p.catture.filter((c) => c.stato === "squadra").length < IN_SQUADRA ? "squadra" : "box";
    return { id: `m${ora}`, specie: 0, soprannome: "", luogo: -1, origine: "zona", stato: posto, livello: 0, ...cosa };
  };

  /** Segna una cattura; se qualcosa non torna con le regole prima lo dice, e decide chi gioca. */
  function prendi(qui: string, cosa: Pick<Cattura, "specie" | "luogo" | "origine">) {
    const c = nuova(cosa);
    const segna = () => {
      segnaCatture([...p.catture, c]);
      domanda = { dove: qui, disegna: () => battesimo(c) };
      disegna();
      dove.querySelector<HTMLElement>(".avviso-partita input")?.focus();
    };
    const { giaPresa, doppione } = nuzlocke() ? avvisi(p.catture, atlante!, c) : { giaPresa: null, doppione: null };
    const motivi = [
      giaPresa && (giaPresa.stato === "mancato" ? t.avvisi.giaMancata : riempi(t.avvisi.giaPresa, { nome: chiama(giaPresa) })),
      doppione && doppione !== giaPresa && riempi(t.avvisi.doppione, { nome: chiama(doppione) }),
    ].filter((x): x is string => Boolean(x));
    if (motivi.length === 0) return segna();
    domanda = { dove: qui, disegna: () => chiedi(motivi, [[t.avvisi.segna, segna], [t.avvisi.lascia, chiudiDomanda]]) };
    disegna();
    dove.querySelector<HTMLElement>(".avviso-partita button")?.focus();
  }
  function chiudiDomanda() {
    domanda = null;
    disegna();
  }
  function chiedi(righe: string[], risposte: [string, () => void][]): HTMLElement {
    const el = crea("section", "", "avviso-partita");
    el.setAttribute("role", "alert");
    const tasti = crea("div", "", "codice");
    tasti.append(...risposte.map(([testo, fai]) => tasto(testo, fai)));
    el.append(...righe.map((r) => crea("p", r)), tasti);
    return el;
  }
  function battesimo(c: Cattura): HTMLElement {
    const el = crea("section", "", "avviso-partita");
    const riga = crea("div", "", "codice");
    riga.append(campoNome(c), tasto(t.avvisi.fatto, chiudiDomanda, "forte"));
    el.append(crea("p", riempi(t.avvisi.battesimo, { nome: nomeDi(c.specie) })), riga);
    return el;
  }
  function campoNome(c: Cattura): HTMLInputElement {
    const el = document.createElement("input");
    el.type = "text";
    el.maxLength = LUNGHEZZA_NOME;
    el.value = c.soprannome;
    el.autocomplete = "off";
    el.setAttribute("aria-label", t.pokemon.soprannome);
    el.placeholder = t.pokemon.soprannome;
    el.addEventListener("input", () => cambia({ catture: p.catture.map((x) => (x.id === c.id ? { ...x, soprannome: el.value } : x)) }));
    el.addEventListener("keydown", (evento) => { if (evento.key === "Enter") chiudiDomanda(); });
    return el;
  }

  // Pokémon
  function schedaPokemon(): HTMLElement[] {
    const parti: HTMLElement[] = [...regole(), leggiDalSalvataggio()];
    const gruppo = (stato: Stato, titolo: string, vuoto: string) => {
      const chi = p.catture.filter((c) => c.stato === stato);
      if (chi.length === 0 && !vuoto) return;
      const el = crea("section", "", `gruppo-pokemon ${stato}`);
      el.append(crea("h3", chi.length ? `${titolo} (${chi.length})` : titolo));
      const elenco = crea("div", "", "mostri");
      elenco.append(...chi.map(mostro));
      el.append(chi.length ? elenco : crea("p", vuoto));
      parti.push(el);
    };
    gruppo("squadra", t.pokemon.squadra, t.pokemon.vuota);
    gruppo("box", t.pokemon.box, "");
    if (nuzlocke()) gruppo("caduto", t.pokemon.cimitero, t.pokemon.cimiteroVuoto);
    if (atlante) parti.push(aggiungiAMano());
    return parti;
  }

  function mostro(c: Cattura): HTMLElement {
    const limite = conLimite() && atlante ? prossimoBoss(p, atlante)?.livello ?? 100 : 100;
    const testo = crea("span", "", "chi");
    testo.append(crea("strong", chiama(c)), ...(c.soprannome ? [crea("span", nomeDi(c.specie))] : []), ...(c.livello ? [crea("span", livelli(c.livello, c.livello))] : []), tipi(c.specie));
    if (c.stato === "squadra" && c.livello > limite) testo.append(crea("span", t.pokemon.sopra, "sopra"));
    return apribile(`c${c.id}`, "mostro", [ritratto(c.specie), testo], () => {
      const dentro = crea("div", "", "dentro");
      const cambiaLa = (novita: Partial<Cattura>) => { cambia({ catture: p.catture.map((x) => (x.id === c.id ? { ...x, ...novita } : x)) }); disegna(); };
      const luogo = luogoDi(c.luogo);
      const dove = c.origine === "zona" ? (luogo ? riempi(t.pokemon.presoIn, { luogo: nomeLuogo(luogo) }) : "") : t.pokemon.origini[c.origine];
      if (dove) dentro.append(crea("p", dove));
      const stati = crea("div", "", "stati");
      stati.setAttribute("role", "group");
      stati.append(...(["squadra", "box", ...(nuzlocke() ? ["caduto" as const] : [])] as const).map((stato) => {
        const el = fuoco(tasto(t.pokemon.stati[stato], () => cambiaLa({ stato })), `${stato}-${c.id}`);
        el.setAttribute("aria-pressed", String(c.stato === stato));
        return el;
      }));
      const tasti = crea("div", "", "codice");
      if (atlante) tasti.append(tasto(t.pokemon.cerca, () => { cercato = nomeDi(c.specie); trovato = c.specie; vai("cerca"); }));
      tasti.append(tasto(t.pokemon.togli, () => {
        if (!confirm(riempi(t.pokemon.togliSicuro, { nome: chiama(c) }))) return;
        cambia({ catture: p.catture.filter((x) => x.id !== c.id) });
        disegna();
      }, "tenue"));
      dentro.append(campoNome(c), stati, tasti);
      return [dentro];
    });
  }

  function aggiungiAMano(): HTMLElement {
    return apribile("aggiungi", "aggiungi", [crea("span", t.aggiungi.titolo, "titolo")], () => {
      const nomi = document.createElement("datalist");
      nomi.id = "nomi-pokemon";
      nomi.append(...atlante!.nomi.filter(Boolean).map((nome) => new Option("", nome)));
      const campo = (titolo: string, dentro: HTMLElement) => {
        const el = crea("label", "", "campo");
        el.append(crea("strong", titolo), dentro);
        return el;
      };
      const chi = document.createElement("input");
      chi.type = "text";
      chi.setAttribute("list", nomi.id);
      chi.autocomplete = "off";
      const origine = document.createElement("select");
      for (const o of ORIGINI) origine.add(new Option(t.pokemon.origini[o], o));
      const zona = document.createElement("select");
      for (const l of atlante!.luoghi) zona.add(new Option(nomeLuogo(l), String(l.zona)));
      const campoZona = campo(t.aggiungi.zona, zona);
      origine.addEventListener("change", () => { campoZona.hidden = origine.value !== "zona"; });
      const errore = crea("p", "", "errore");
      errore.setAttribute("role", "status");
      const modulo = crea("div", "", "campi");
      modulo.append(campo(t.aggiungi.chi, chi), campo(t.aggiungi.origine, origine), campoZona);
      const el = crea("div", "", "dentro");
      if (domanda?.dove === "aggiungi") el.append(domanda.disegna());
      el.append(modulo, nomi, errore, fuoco(tasto(t.aggiungi.tasto, () => {
        const voluto = chi.value.trim().toLowerCase();
        const specie = atlante!.nomi.findIndex((nome) => nome && nome.toLowerCase() === voluto);
        if (specie < 1) {
          errore.textContent = t.aggiungi.sconosciuto;
          return;
        }
        const da = origine.value as Cattura["origine"];
        prendi("aggiungi", { specie, luogo: da === "zona" ? Number(zona.value) : -1, origine: da });
      }, "forte"), "aggiungi-tasto"));
      return [el];
    });
  }

  function leggiDalSalvataggio(): HTMLElement {
    const el = crea("section", "", "salvataggio");
    const risposta = crea("p", p.salvataggio ? riempi(d.salvataggio.letto, { cosa: nomeSalvataggio(testi, p.salvataggio) }) : "", "letto");
    risposta.setAttribute("role", "status");
    const errore = (testo: string) => {
      risposta.className = "letto errore";
      risposta.textContent = testo;
    };
    const usa = (letto: Avanzamento, prima: Partial<Partita> = {}) => {
      domanda = null;
      if (Object.keys(prima).length) cambia(prima);
      const novita = daSalvataggio(p, letto);
      if (!novita) return;
      cambia({
        ...novita, allenatore: letto.allenatore,
        ...(atlante ? { catture: conSalvataggio(p.catture, letto.pokemon, atlante) } : {}),
      });
      disegna();
    };
    const scelta = sceltaFile(crea, d.salvataggio.tasto, "", async (file) => {
      if (file.size > PESO_MASSIMO) return errore(d.salvataggio.grande);
      const byte = await leggiByte(file, 0, file.size).catch(() => null);
      const letto = byte && leggiSalvataggio(byte);
      if (!letto) return errore(riempi(d.salvataggio.sconosciuto, { peso: file.size }));
      if (!daSalvataggio(p, letto)) {
        return errore(riempi(d.salvataggio.altro, { suo: letto.giochi.map((g) => testi[versioneDi(g)![1]]).join(" / "), gioco }));
      }
      const chi = diChi(p, a.partite(), letto);
      if (chi.come === "suo") return usa(letto);
      const qui: [string, () => void] = [t.dichi.qui, () => usa(letto)];
      const annulla: [string, () => void] = [t.dichi.annulla, chiudiDomanda];
      const numero = p.tentativi.length + 2;
      const [testo, risposte] = chi.come === "altra"
        ? [riempi(t.dichi.altra, { nome: nomePartita(testi, chi.partita) }), [[t.dichi.apri, () => a.apri(chiaveDi(chi.partita))], qui, annulla]] as const
        : chi.come === "vecchio" ? [riempi(t.dichi.vecchio, { numero: chi.tentativo }), [qui, annulla]] as const
        : [riempi(t.dichi.nuovo, { nome: letto.allenatore.nome || "?" }), [[riempi(t.dichi.tentativo, { numero }), () => usa(letto, ricomincia(p, Date.now()))], qui, annulla]] as const;
      domanda = { dove: "salvataggio", disegna: () => chiedi([testo], [...risposte] as [string, () => void][]) };
      disegna();
      dove.querySelector<HTMLElement>(".avviso-partita button")?.focus();
    });
    el.append(crea("h3", d.salvataggio.titolo), crea("p", d.salvataggio.aiuto), scelta, risposta);
    if (domanda?.dove === "salvataggio") el.append(domanda.disegna());
    return el;
  }

  // Ricerca
  function schedaCerca(): HTMLElement[] {
    if (!atlante) return [serveLaRom()];
    const campo = crea("label", "", "campo cerca");
    const testo = document.createElement("input");
    testo.type = "search";
    testo.value = cercato;
    testo.autocomplete = "off";
    testo.spellcheck = false;
    campo.append(crea("strong", t.cerca.campo), testo);
    const esiti = crea("div", "", "esiti");
    esiti.setAttribute("aria-live", "polite");
    const mostra = () => {
      const trovati = trovato ? [trovato] : cerca(atlante, cercato);
      if (trovati.length === 1) return esiti.replaceChildren(ritrovamento(trovati[0]!));
      const elenco = crea("div", "", "trovati");
      elenco.append(...trovati.map((specie) => {
        const el = tasto("", () => {
          [cercato, trovato] = [nomeDi(specie), specie];
          testo.value = cercato;
          mostra();
        });
        el.append(ritratto(specie), crea("span", nomeDi(specie)));
        return el;
      }));
      esiti.replaceChildren(trovati.length ? elenco : crea("p", cercato.trim() ? t.cerca.niente : t.cerca.aiuto));
    };
    testo.addEventListener("input", () => { [cercato, trovato] = [testo.value, 0]; mostra(); });
    mostra();
    return [campo, esiti];
  }

  function ritrovamento(specie: number): HTMLElement {
    const el = crea("article", "", "ritrovamento");
    const testa = crea("div", "", "testa");
    testa.append(ritratto(specie), crea("h3", nomeDi(specie)), tipi(specie));
    el.append(testa, crea("h4", t.cerca.dove));
    const posti = doveSiTrova(atlante!, specie);
    if (posti.length) {
      const elenco = crea("ul", "", "posti");
      elenco.append(...posti.map((x) => {
        const riga = crea("li", "");
        // Un luogo può essere vicino a casa, ma per la sua acqua serve Surf o la canna giusta: "prima di" ingannerebbe.
        riga.append(crea("strong", nomeLuogo(x.luogo)), crea("span", [
          livelli(x.minimo, x.massimo), ...(x.raro ? [t.percorsi.raro] : []), ...(x.acqua ? [t.cerca.inAcqua] : []),
          ...(x.luogo.tappa < 0 ? [t.cerca.dopo] : x.acqua ? [] : [riempi(t.cerca.prima, { boss: boss(atlante!.tappe[x.luogo.tappa]!.nome) })]),
        ].join(" · ")));
        return riga;
      }));
      el.append(elenco);
    } else {
      // Non c'è in natura: forse c'è uno più piccolo della stessa famiglia.
      const piccoli = [...new Set(antenati(specie))].filter((x) => doveSiTrova(atlante!, x).length);
      el.append(crea("p", atlante!.starter.includes(specie) ? t.cerca.starter : atlante!.regali.some((x) => x.specie === specie) ? t.cerca.regalo : piccoli.length ? riempi(t.cerca.daPrima, { nome: nomeDi(piccoli[0]!) }) : t.cerca.daNessuna));
      if (piccoli.length) el.append(tasto(nomeDi(piccoli[0]!), () => { [cercato, trovato] = [nomeDi(piccoli[0]!), piccoli[0]!]; disegna(); }));
    }
    const passaggi = famigliaDi(atlante!, specie);
    el.append(crea("h4", t.cerca.evolve));
    if (!passaggi.length) el.append(crea("p", t.cerca.nonEvolve));
    const elenco = crea("ul", "", "evoluzioni");
    elenco.append(...passaggi.map((x) => {
      const riga = crea("li", "");
      const testo = crea("p", "");
      testo.append(crea("strong", `${nomeDi(x.da)} → ${nomeDi(x.a)}`), ` ${comeEvolve(x)}`);
      riga.append(ritratto(x.da), ritratto(x.a), testo);
      return riga;
    }));
    if (passaggi.length) el.append(elenco);
    const impara = atlante!.apprese?.elenchi[specie];
    if (impara?.length) {
      const mosse = crea("ul", "", "impara");
      mosse.append(...impara.map(([livello, mossa, nuova]) => {
        const riga = crea("li", "");
        riga.append(crea("strong", atlante!.apprese!.nomi[mossa] || riempi(testi.riepilogo.numero, { id: mossa })),
          ` ${[riempi(t.cerca.quando, { livello }), ...(nuova ? [t.cerca.nuova] : [])].join(" · ")}`);
        return riga;
      }));
      el.append(crea("h4", t.cerca.impara), mosse);
    }
    return el;
  }
  /** Da chi nasce una specie, dal più vicino. */
  function antenati(specie: number): number[] {
    const prima = atlante!.evoluzioni.filter(([, arrivo]) => arrivo === specie).map(([da]) => da);
    return prima.flatMap((da) => [da, ...antenati(da)]);
  }
  function comeEvolve({ metodo, valore }: Passaggio): string {
    const modo = (t.evolve as Record<string, string>)[metodo] ?? t.evolve.altro;
    const strumento = atlante!.strumenti[valore] || riempi(testi.riepilogo.numero, { id: valore });
    const negozi = [...new Set(modo.includes("{strumento}") ? atlante!.vendita.filter((v) => v.strumenti.includes(valore))
      .map((v) => (testi.riepilogo.luoghi as Record<string, string>)[v.negozio]).filter(Boolean) : [])];
    return riempi(modo, { valore, strumento, mossa: atlante!.mosse[valore] || riempi(testi.riepilogo.numero, { id: valore }), specie: nomeDi(valore) })
      + (negozi.length ? ` ${riempi(t.cerca.inVendita, { dove: negozi.join(", ") })}` : "");
  }

  // Diario
  function schedaDiario(): HTMLElement[] {
    const campo = (titolo: string, dentro: HTMLElement, aiuto = "") => {
      const el = crea("label", "", "campo");
      el.append(crea("strong", titolo), dentro, ...(aiuto ? [crea("small", aiuto)] : []));
      return el;
    };
    const scelta = (chiave: string, voci: (readonly [string, string])[], valore: string, scelto: (v: string) => void) => {
      const el = fuoco(document.createElement("select"), chiave);
      el.append(...voci.map(([v, nome]) => new Option(nome, v)));
      el.value = valore;
      el.addEventListener("change", () => { scelto(el.value); disegna(); });
      return el;
    };
    const nome = document.createElement("input");
    nome.type = "text";
    nome.maxLength = LUNGHEZZA_NOME;
    nome.value = p.nome;
    nome.autocomplete = "off";
    nome.placeholder = nomePartita(testi, { ...p, nome: "" });
    nome.addEventListener("input", () => { cambia({ nome: nome.value }); disegnaTestata(); });

    const regole = crea("label", "", "campo interruttore");
    const acceso = fuoco(document.createElement("input"), "nuzlocke");
    acceso.type = "checkbox";
    acceso.setAttribute("role", "switch");
    acceso.checked = nuzlocke();
    acceso.addEventListener("change", () => { cambia({ nuzlocke: acceso.checked ? "si" : "no" }); disegna(); });
    const scritte = crea("span", "");
    scritte.append(crea("strong", t.nuzlocke.interruttore), crea("small", t.nuzlocke.interruttoreAiuto));
    regole.append(acceso, scritte);

    const area = document.createElement("textarea");
    area.rows = 3;
    area.maxLength = LUNGHEZZA_NOTE;
    area.value = p.note;
    const note = campo(d.note, area, d.noteAiuto);
    note.classList.add("largo");

    const iniziata = p.esito !== "daIniziare";
    const campi = crea("div", "", "campi");
    campi.append(
      campo(t.diario.nome, nome, t.diario.nomeAiuto), regole,
      campo(d.esito, scelta("esito", ESITI.map((e) => [e, d.esiti[e]]), p.esito, (v) => cambia({ esito: v as Partita["esito"] }))),
      ...(iniziata && p.esito !== "finita" ? [campo(d.tappa, scelta("tappa", [["", d.nessunBoss], ...tappeDi(p.gioco).map((x) => [x, boss(x)] as const)], p.tappa, (v) => cambia(conTappa(p, v))))] : []),
      ...(iniziata ? [campo(d.voto, scelta("voto", VOTI.map((v) => [v, d.voti[v]]), p.voto, (v) => cambia({ voto: v as Partita["voto"] })))] : []),
      note,
    );

    const parte = (titolo: string, ...contenuto: HTMLElement[]) => {
      const el = crea("div", "", "parte");
      el.append(crea("strong", titolo), ...contenuto);
      return el;
    };
    const storia = crea("pre", racconto(p, testi), "storia");
    const manda = crea("a", d.manda) as HTMLAnchorElement;
    manda.href = linkRacconto(a.progetto, p, testi);
    manda.target = "_blank";
    manda.rel = "noopener";
    const invio = crea("div", "", "codice");
    invio.append(manda, a.tastoCopia(() => d.copiaRacconto, () => racconto(p, testi), storia));
    area.addEventListener("input", () => {
      cambia({ note: area.value });
      storia.textContent = racconto(p, testi);
      manda.href = linkRacconto(a.progetto, p, testi);
    });

    const numero = p.tentativi.length + 2;
    const daCapo = parte(t.diario.ricomincia, crea("p", riempi(t.diario.ricominciaAiuto, { numero })), tasto(riempi(t.diario.ricominciaTasto, { numero }), () => {
      if (!confirm(t.diario.ricominciaSicuro)) return;
      cambia(ricomincia(p, Date.now()));
      aperti.clear();
      preparaAperti();
      vai("percorsi");
    }));
    if (p.tentativi.length) {
      const elenco = document.createElement("ol");
      elenco.append(...p.tentativi.map((x) => {
        const conti = conteggio(x.catture);
        return crea("li", [
          d.esiti[x.esito], x.esito !== "finita" && (x.tappa ? riempi(t.diario.finoA, { boss: boss(x.tappa) }) : d.nessunBoss),
          x.catture.length > 0 && riempi(t.diario.conti, conti), x.salvataggio && nomeSalvataggio(testi, x.salvataggio),
        ].filter(Boolean).join(" · "));
      }));
      daCapo.append(crea("strong", t.diario.storia), elenco);
    }

    const codice = crea("code", p.codice);
    const attuale = codiceAttuale(p.codice);
    const altro = crea("div", "", "codice");
    altro.append(tasto(d.rifai, () => a.rifai(p.gioco, p.codice)), a.tastoCopia(() => testi.condividi.copia, () => a.link(p.gioco, p.codice), codice),
      tasto(d.togli, () => { if (confirm(riempi(d.togliSicuro, { nome: `${gioco}, ${nomePartita(testi, p)}` }))) a.togli(); }, "togli"));
    return [
      campi, ...(iniziata || p.tentativi.length ? [daCapo] : []), sfide(),
      ...(iniziata ? [parte(d.raccontalo, crea("p", d.mandaAiuto), storia, invio)] : []),
      // Con un generatore più recente lo stesso codice può dare un'altra ROM: quella vecchia va tenuta.
      parte(d.spazio, crea("p", attuale ? d.spazioAiuto : d.spazioVecchia), codice, altro),
    ];
  }

  function sfide(): HTMLElement {
    const el = crea("div", "", "sfide");
    const righe = crea("div", "", "righe");
    righe.append(...p.sfide.map((sfida, i) => {
      const cambiaLa = (novita: Partial<Sfida>) => cambia({ sfide: p.sfide.map((s, k) => (k === i ? { ...s, ...novita } : s)) });
      const riga = crea("div", "", "sfida");
      const nome = document.createElement("input");
      nome.type = "text";
      nome.maxLength = LUNGHEZZA_NOME;
      nome.value = sfida.amico;
      nome.setAttribute("list", a.idAmici);
      nome.autocomplete = "off";
      nome.addEventListener("input", () => cambiaLa({ amico: nome.value }));
      const chi = crea("label", "");
      chi.append(crea("span", d.sfide.contro), nome);
      const scelta = document.createElement("select");
      scelta.append(...RISULTATI.map((r) => new Option(d.sfide.risultati[r], r)));
      scelta.value = sfida.risultato;
      scelta.addEventListener("change", () => cambiaLa({ risultato: scelta.value as Sfida["risultato"] }));
      const come = crea("label", "");
      come.append(crea("span", d.sfide.finita), scelta);
      riga.append(chi, come, tasto(d.sfide.togli, () => { cambia({ sfide: p.sfide.filter((_, k) => k !== i) }); disegna(); }));
      return riga;
    }));
    el.append(crea("strong", d.sfide.titolo), righe);
    if (p.sfide.length < SFIDE_MASSIME) {
      el.append(fuoco(tasto(d.sfide.aggiungi, () => {
        cambia({ sfide: [...p.sfide, { amico: "", risultato: "aperta" }] });
        disegna();
        dove.querySelector<HTMLElement>(".sfida:last-child input")?.focus();
      }), "nuova-sfida"));
    }
    el.append(crea("small", d.sfide.aiuto));
    return el;
  }

  const preparaAperti = () => { if (atlante) aperti.add(`g${prossimoBoss(p, atlante)?.tappa ?? -1}`); };
  preparaAperti();
  dove.replaceChildren(testata, pannello);
  disegna();
}
