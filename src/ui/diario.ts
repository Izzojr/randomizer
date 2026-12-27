// "Il tuo diario": le partite create su questo dispositivo, quante ne hai finite e come raccontarcele.
import { leggi as leggiByte } from "../core/binario.ts";
import { leggiSalvataggio, PESO_MASSIMO } from "../dati/salvataggio.ts";
import { nomeTappa, riempi, type Lingua, type Testi } from "../i18n/lingua.ts";
import { MOTORE, motoreDi } from "../random/opzioni.ts";
import { figurina, mascotte } from "./creature.ts";
import { versioneDi } from "./differenze.ts";
import {
  categoriaDi, chiaveDi, classifica, daSalvataggio, ESITI, leggiDiario, linkRacconto, LUNGHEZZA_NOME, LUNGHEZZA_NOTE, nomeCategoria, nomeSalvataggio, nuovaPartita, racconto,
  riassumi, RISULTATI, scriviDiario, SFIDE_MASSIME, tappeDi, unisci, VOTI, type Conto, type Partita, type Sfida,
} from "./partite.ts";

const MEMORIA = "poke-forge-diario";
type Testo = string | (() => string);
interface Attrezzi {
  testi: () => Testi;
  lingua: () => Lingua;
  progetto: string;
  crea: (tag: string, testo: Testo, classe?: string) => HTMLElement;
  opzione: (testo: () => string, valore: string, scelta?: boolean) => HTMLOptionElement;
  tastoCopia: (nome: () => string, contenuto: () => string, scritto: HTMLElement) => HTMLButtonElement;
  link: (gioco: string, codice: string) => string;
  /** Prepara la pagina per rifare la stessa ROM. */
  rifai: (gioco: string, codice: string) => void;
}

interface Diario {
  /** Segna una ROM appena creata; con `sfida` aggiunge anche un avversario, ancora senza nome. */
  segna: (gioco: string, codice: string, sfida?: boolean) => void;
}

export function preparaDiario(dove: HTMLElement, a: Attrezzi): Diario {
  const { crea, opzione } = a;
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
    disegnaConti(partite);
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
  dove.append(
    crea("h2", () => t().titolo), crea("p", () => t().aiuto), avviso, vuoto, conti, giochi, amici, nomi, elenco, copie(), risposta,
  );
  const titolo = dove.querySelector("h2")!;
  titolo.id = "t-diario";
  titolo.tabIndex = -1;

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

  /** Una partita: chiusa dice l'essenziale, aperta si può aggiornare e raccontare. */
  function scheda(iniziale: Partita): HTMLElement {
    let p = iniziale;
    const chiave = chiaveDi(p);
    const [classe, nome] = versioneDi(p.gioco)!;
    const riquadro = document.createElement("details");
    riquadro.className = "partita";
    const testa = document.createElement("summary");
    const stato = crea("span", "", "stato");
    const spade = crea("span", "", "data");
    const progressi = crea("span", "", "data");
    testa.append(
      crea("span", () => a.testi()[nome], `gioco ${classe}`), crea("strong", () => nomeCategoria(a.testi(), categoriaDi(p.codice))),
      crea("span", () => (p.creata ? new Intl.DateTimeFormat(a.lingua(), { dateStyle: "medium" }).format(p.creata) : ""), "data"), progressi, spade, stato,
    );
    const mostraStato = () => {
      stato.replaceChildren(crea("span", () => t().esiti[p.esito]));
      stato.dataset.esito = p.esito;
      const iniziata = p.esito !== "daIniziare";
      tappa.hidden = !iniziata || p.esito === "finita";
      voto.hidden = racconta.hidden = !iniziata;
      esito.querySelector("select")!.value = p.esito;
      tappa.querySelector("select")!.value = p.tappa;
      progressi.textContent = p.salvataggio ? `🏅 ${p.salvataggio.medaglie}` : "";
      manda.href = linkRacconto(a.progetto, p, a.testi());
      storia.textContent = racconto(p, a.testi());
      spade.textContent = p.sfide.length ? `⚔️ ${p.sfide.length}` : "";
    };
    const aggiorna = (novita: Partial<Partita>) => {
      p = cambia(chiave, novita) ?? p;
      mostraStato();
    };
    const campo = (titolo: () => string, voci: HTMLOptionElement[], valore: string, scelto: (v: string) => void) => {
      const el = crea("label", "", "campo");
      const scelta = document.createElement("select");
      scelta.append(...voci);
      scelta.value = valore;
      scelta.addEventListener("change", () => scelto(scelta.value));
      el.append(crea("strong", titolo), scelta);
      return el;
    };
    const tappa = campo(() => t().tappa, [
      opzione(() => t().nessunBoss, ""), ...tappeDi(p.gioco).map((boss) => opzione(() => nomeTappa(a.testi(), boss), boss)),
    ], p.tappa, (v) => aggiorna({ tappa: v }));
    const note = crea("label", "", "campo largo");
    const area = document.createElement("textarea");
    area.rows = 3;
    area.maxLength = LUNGHEZZA_NOTE;
    area.value = p.note;
    area.addEventListener("input", () => aggiorna({ note: area.value }));
    note.append(crea("strong", () => t().note), area, crea("small", () => t().noteAiuto));

    const voto = campo(() => t().voto, VOTI.map((v) => opzione(() => t().voti[v], v)), p.voto, (v) => aggiorna({ voto: v as Partita["voto"] }));
    const campi = crea("div", "", "campi");
    const esito = campo(() => t().esito, ESITI.map((e) => opzione(() => t().esiti[e], e)), p.esito, (v) => aggiorna({ esito: v as Partita["esito"] }));
    campi.append(
      esito,
      tappa,
      voto,
      note,
    );

    // Il file del salvataggio: se ne leggono medaglie e tempo, e non esce dal dispositivo.
    const letto = crea("p", "", "letto");
    letto.setAttribute("role", "status");
    const mostraLetto = () => { if (p.salvataggio) letto.replaceChildren(crea("span", () => riempi(t().salvataggio.letto, { cosa: nomeSalvataggio(a.testi(), p.salvataggio!) }))); };
    mostraLetto();
    const salvataggio = sceltaFile(() => t().salvataggio.tasto, "", async (file) => {
      const byte = file.size > PESO_MASSIMO ? null : await leggiByte(file, 0, file.size).catch(() => null);
      const avanzamento = byte && leggiSalvataggio(byte);
      const novita = avanzamento && daSalvataggio(p, avanzamento);
      letto.classList.toggle("errore", !novita);
      if (novita) {
        aggiorna(novita);
        mostraLetto();
        return;
      }
      letto.replaceChildren(crea("span", () => (avanzamento
        ? riempi(t().salvataggio.altro, { suo: avanzamento.giochi.map((g) => a.testi()[versioneDi(g)![1]]).join(" / "), gioco: a.testi()[nome] })
        : file.size > PESO_MASSIMO ? t().salvataggio.grande : riempi(t().salvataggio.sconosciuto, { peso: file.size }))));
    });

    const sfide = crea("div", "", "sfide");
    const righe = crea("div", "", "righe");
    const aggiungi = crea("button", () => t().sfide.aggiungi) as HTMLButtonElement;
    aggiungi.type = "button";
    const cambiaSfide = (nuove: Sfida[]) => {
      aggiorna({ sfide: nuove });
      aggiungi.hidden = nuove.length >= SFIDE_MASSIME;
    };
    const disegnaSfide = () => righe.replaceChildren(...p.sfide.map((sfida, i) => {
      const riga = crea("div", "", "sfida");
      const nome = document.createElement("input");
      nome.type = "text";
      nome.maxLength = LUNGHEZZA_NOME;
      nome.value = sfida.amico;
      nome.setAttribute("list", nomi.id);
      nome.autocomplete = "off";
      nome.addEventListener("input", () => cambiaSfide(p.sfide.map((s, k) => (k === i ? { ...s, amico: nome.value } : s))));
      const chi = crea("label", "");
      chi.append(crea("span", () => t().sfide.contro), nome);
      const scelta = document.createElement("select");
      scelta.append(...RISULTATI.map((r) => opzione(() => t().sfide.risultati[r], r)));
      scelta.value = sfida.risultato;
      scelta.addEventListener("change", () => cambiaSfide(p.sfide.map((s, k) => (k === i ? { ...s, risultato: scelta.value as Sfida["risultato"] } : s))));
      const come = crea("label", "");
      come.append(crea("span", () => t().sfide.finita), scelta);
      const via = crea("button", () => t().sfide.togli) as HTMLButtonElement;
      via.type = "button";
      via.addEventListener("click", () => {
        cambiaSfide(p.sfide.filter((_, k) => k !== i));
        disegnaSfide();
        aggiungi.focus();
      });
      riga.append(chi, come, via);
      return riga;
    }));
    aggiungi.addEventListener("click", () => {
      cambiaSfide([...p.sfide, { amico: "", risultato: "aperta" }]);
      disegnaSfide();
      righe.querySelector<HTMLInputElement>(".sfida:last-child input")!.focus();
    });
    disegnaSfide();
    sfide.append(crea("strong", () => t().sfide.titolo), righe, aggiungi, crea("small", () => t().sfide.aiuto));

    const storia = crea("pre", () => racconto(p, a.testi()), "storia");
    const manda = crea("a", () => t().manda) as HTMLAnchorElement;
    manda.target = "_blank";
    manda.rel = "noopener";
    // La lingua può essere cambiata dopo aver aperto la scheda.
    manda.addEventListener("click", () => { manda.href = linkRacconto(a.progetto, p, a.testi()); });
    const codice = crea("code", p.codice);
    const via = crea("button", () => t().togli, "togli") as HTMLButtonElement;
    via.type = "button";
    via.addEventListener("click", () => {
      if (!confirm(t().togliSicuro)) return;
      const partite = leggi().filter((altra) => chiaveDi(altra) !== chiave);
      scrivi(partite);
      disegnaConti(partite);
      riquadro.remove();
    });
    const invio = crea("div", "", "codice");
    invio.append(manda, a.tastoCopia(() => t().copiaRacconto, () => racconto(p, a.testi()), storia));
    const rifai = crea("button", () => t().rifai) as HTMLButtonElement;
    rifai.type = "button";
    rifai.addEventListener("click", () => a.rifai(p.gioco, p.codice));
    const altro = crea("div", "", "codice");
    altro.append(rifai, a.tastoCopia(() => a.testi().condividi.copia, () => a.link(p.gioco, p.codice), codice), via);
    const parte = (titolo: () => string, ...contenuto: HTMLElement[]) => {
      const el = crea("div", "", "parte");
      el.append(crea("strong", titolo), ...contenuto);
      return el;
    };
    const racconta = parte(() => t().raccontalo, crea("p", () => t().mandaAiuto), storia, invio);
    // Con un generatore più recente lo stesso codice può dare un'altra ROM: quella vecchia va tenuta.
    const attuale = motoreDi(p.codice) === MOTORE;
    const dentro = crea("div", "", "dentro");
    dentro.append(
      parte(() => t().salvataggio.titolo, crea("p", () => t().salvataggio.aiuto), salvataggio, letto),
      campi, sfide, racconta,
      parte(() => t().spazio, crea("p", () => (attuale ? t().spazioAiuto : t().spazioVecchia)), codice, altro),
    );
    riquadro.append(testa, dentro);
    mostraStato();
    return riquadro;
  }

  /** Un tasto per scegliere un file. Con `tipi` vuoto si vedono tutti: i telefoni spengono quelli che non conoscono. */
  function sceltaFile(titolo: () => string, tipi: string, scelto: (file: File) => void): HTMLElement {
    const el = crea("label", "", "ricarica");
    const campoFile = document.createElement("input");
    campoFile.type = "file";
    campoFile.accept = tipi;
    campoFile.addEventListener("change", () => {
      const file = campoFile.files?.[0];
      // Il file si legge prima di svuotare il campo, altrimenti alcuni browser lo perdono.
      if (file) scelto(file);
      campoFile.value = "";
    });
    el.append(crea("span", titolo), campoFile);
    return el;
  }

  /** Il browser può cancellare tutto: una copia si salva e si ricarica, anche su un altro dispositivo. */
  function copie(): HTMLElement {
    const riga = crea("div", "", "codice copie");
    const salva = crea("button", () => t().salvaCopia) as HTMLButtonElement;
    salva.type = "button";
    salva.addEventListener("click", () => {
      const indirizzo = URL.createObjectURL(new Blob([scriviDiario(leggi())], { type: "application/json" }));
      const file = document.createElement("a");
      file.href = indirizzo;
      file.download = "poke-forge-diario.json";
      file.click();
      setTimeout(() => URL.revokeObjectURL(indirizzo), 10_000);
    });
    const carica = sceltaFile(() => t().caricaCopia, ".json,application/json", async (file) => {
      // Un diario pesa poche centinaia di byte a partita: un file enorme è quello sbagliato, magari la ROM.
      const altre = file.size > 5_000_000 ? null : leggiDiario(await file.text().catch(() => ""));
      if (altre) {
        scrivi(unisci(leggi(), altre));
        disegna();
      }
      risposta.className = altre ? "" : "errore";
      risposta.replaceChildren(crea("span", () => (altre ? riempi(t().copiaCaricata, { quante: altre.length }) : t().copiaSbagliata)));
    });
    riga.append(salva, carica, crea("small", () => t().copieAiuto));
    return riga;
  }

  function disegna() {
    const partite = leggi();
    avviso.hidden = siRicorda;
    disegnaConti(partite);
    elenco.replaceChildren(...partite.map(scheda));
  }
  disegna();
  // Un'altra scheda ha cambiato il diario.
  addEventListener("storage", (evento) => { if (evento.key === MEMORIA || evento.key === null) disegna(); });

  return {
    segna(gioco, codice, sfida = false) {
      const partite = leggi();
      const chiave = chiaveDi({ gioco, codice });
      // Rifare la stessa partita non la conta due volte.
      const p = partite.find((x) => chiaveDi(x) === chiave) ?? nuovaPartita(gioco, codice, Date.now());
      const sfide: Sfida[] = sfida && !p.sfide.length ? [{ amico: "", risultato: "aperta" }] : p.sfide;
      scrivi(unisci(partite.filter((x) => x !== p), [{ ...p, sfide }]));
      disegna();
    },
  };
}
