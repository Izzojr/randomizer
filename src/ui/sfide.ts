// La stanza delle sfide: quella della settimana, quelle al volo, le tue, le prossime e come funziona, ognuna nel suo riquadro.
import { nomeSfida, riempi, testoVariante, type Lingua, type Testi } from "../i18n/lingua.ts";
import { QUANTI_TIPI } from "../random/opzioni.ts";
import {
  conUnTipo, nuovaSfida, primoGiorno, settimanaDi, sfidaDelCodice, sfidaDi, TIPI_SFIDA, TRAGUARDI, ultimoGiorno,
  type Ricetta, type Sfida, type TipoSfida, type Voglia,
} from "../random/sfide.ts";
import { bottone, type Crea } from "./campi.ts";
import { mascotte } from "./creature.ts";
import { versioneDi } from "./differenze.ts";
import { chiaveDi, riassumi, type Partita } from "./partite.ts";

interface Attrezzi {
  testi: () => Testi;
  lingua: () => Lingua;
  crea: Crea;
  partite: () => Partita[];
  scheda: (p: Partita) => HTMLElement;
  accetta: (sfida: Sfida) => void;
  apri: (chiave: string) => void;
  /** I tasti per mandare a un amico una sfida non ancora creata. */
  manda: (sfida: Sfida) => HTMLElement[];
}
/** Quante sfide future si annunciano: con quella di adesso fanno un giro di difficoltà. */
const PROSSIME = 3;
/** Ricette recenti da non riproporre subito in una sfida al volo. */
const RICORDATE = 5;

export const nomeTipo = (testi: Testi, tipo: TipoSfida) => (tipo === "impossibile" ? testi.sfide.impossibile : testi.difficolta[tipo]).nome;
export const nomeTraguardo = (testi: Testi, s: Sfida) => (
  s.traguardo ? [riempi(testi.sfide.traguardo, { cosa: testi.sfide.traguardi[s.traguardo] })] : []);

/** Cosa c'è di diverso in una sfida, con la spiegazione di ogni voce. */
export function elencoVarianti(crea: Crea, testi: Testi, s: Sfida): HTMLElement {
  const elenco = crea("ul", "", "varianti");
  elenco.append(...s.varianti.map((v) => {
    const { nome, testo } = testoVariante(testi, v, s.opzioni.tema);
    const voce = crea("li", "");
    voce.append(crea("strong", nome), crea("span", testo));
    return voce;
  }));
  return elenco;
}

/** Va richiamata quando cambiano lingua o partite, e quando si torna sulla pagina: può essere arrivato lunedì. */
export function preparaSfide(dove: HTMLElement, a: Attrezzi): () => void {
  const { crea } = a;
  const titolo = crea("h2", "");
  titolo.id = "t-sfide";
  const intro = crea("p", "");
  const blocchi = crea("div", "", "blocchi");
  dove.append(titolo, intro, blocchi);
  const blocco = (classe: string, ...contenuto: HTMLElement[]) => {
    const el = crea("section", "", `blocco ${classe}`.trim());
    el.append(...contenuto);
    return el;
  };
  const ritratto = (tipo: TipoSfida) => {
    const el = crea("span", "", "ritratto");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = mascotte(tipo === "impossibile" ? "hardcore" : tipo);
    return el;
  };

  // Quello che si è chiesto e ottenuto resta anche quando la stanza si ridisegna.
  const voglia: Voglia = { tipo: null, traguardo: null, tema: null };
  let fatta: Sfida | null = null;
  let viste: Ricetta[] = [];
  const temaFermo = () => voglia.tipo !== null && !conUnTipo(voglia.tipo);

  /** Il riquadro da cui si crea una sfida quando si vuole, senza aspettare lunedì. */
  function alVolo(): HTMLElement {
    const testi = a.testi();
    const t = testi.sfide.alVolo;
    const el = blocco("al-volo", crea("h3", t.titolo), crea("p", t.aiuto));

    const gruppo = crea("fieldset", "", "pillole");
    const aiuto = crea("small", "");
    const spiega = () => {
      aiuto.textContent = voglia.tipo === null ? t.sorpresaAiuto
        : voglia.tipo === "impossibile" ? testi.sfide.impossibile.alVolo : testi.difficolta[voglia.tipo].testo;
    };
    gruppo.append(crea("legend", t.difficolta), ...([null, ...TIPI_SFIDA] as const).map((tipo) => {
      const scelta = crea("label", "");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "tipo-sfida";
      radio.value = tipo ?? "";
      radio.checked = voglia.tipo === tipo;
      radio.addEventListener("change", () => {
        voglia.tipo = tipo;
        spiega();
        blocca();
      });
      scelta.append(radio, crea("span", tipo ? nomeTipo(testi, tipo) : t.sorpresa));
      return scelta;
    }), aiuto);

    const menu = (nome: string, id: string, voci: readonly (readonly [string, string])[], ora: string, scelto: (v: string) => void) => {
      const campo = crea("label", "", "campo");
      const tendina = document.createElement("select");
      tendina.id = id;
      for (const [valore, testo] of voci) tendina.add(new Option(testo, valore, false, valore === ora));
      tendina.addEventListener("change", () => scelto(tendina.value));
      campo.append(crea("strong", nome), tendina);
      return [campo, tendina] as const;
    };
    const [durata] = menu(t.durata, "durata-sfida", [["", t.durataAuto], ...TRAGUARDI.map((x) => [String(x), testi.sfide.durate[x]] as const)],
      String(voglia.traguardo ?? ""), (v) => { voglia.traguardo = TRAGUARDI.find((x) => String(x) === v) ?? null; });
    const [tema, tendinaTema] = menu(t.tema, "tema-sfida", [["", t.temaAuto], ...Array.from({ length: QUANTI_TIPI }, (_, i) => [String(i), testi.tipi[i]!] as const)],
      String(voglia.tema ?? ""), (v) => { voglia.tema = v === "" ? null : Number(v); });
    const aiutoTema = crea("small", "");
    tema.append(aiutoTema);
    const blocca = () => {
      tendinaTema.disabled = temaFermo();
      aiutoTema.textContent = temaFermo() ? t.temaFermo : t.temaAiuto;
    };
    const campi = crea("div", "", "campi");
    campi.append(durata, tema);
    spiega();
    blocca();

    const esito = crea("div", "", "esito-sfida");
    esito.setAttribute("aria-live", "polite");
    const tasto = bottone(crea, "", () => {
      const giocate = a.partite().flatMap((p) => sfidaDelCodice(p.codice)?.ricetta ?? []);
      fatta = nuovaSfida({ ...voglia, tema: temaFermo() ? null : voglia.tema }, [...new Set([...viste, ...giocate])].slice(0, RICORDATE));
      viste = [fatta.ricetta, ...viste.filter((r) => r !== fatta!.ricetta)];
      mostraFatta();
      esito.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }, "");
    const mostraFatta = () => {
      tasto.textContent = fatta ? t.altra : t.crea;
      tasto.className = fatta ? "" : "forte";
      if (!fatta) return;
      const sfida = fatta;
      const tasti = crea("div", "", "codice");
      tasti.append(bottone(crea, testi.sfide.accetto, () => a.accetta(sfida), "forte"), ...a.manda(sfida));
      const scheda = crea("div", "", "attuale");
      scheda.append(
        ritratto(sfida.tipo), crea("h4", nomeSfida(testi, sfida)),
        crea("p", [nomeTipo(testi, sfida.tipo), ...nomeTraguardo(testi, sfida)].join(" · "), "data"), elencoVarianti(crea, testi, sfida), tasti,
      );
      esito.replaceChildren(scheda);
    };
    mostraFatta();
    const azioni = crea("div", "", "codice");
    azioni.append(tasto);
    el.append(gruppo, campi, azioni, esito);
    return el;
  }

  return () => {
    const testi = a.testi();
    const t = testi.sfide;
    const numero = settimanaDi(new Date());
    const adesso = sfidaDi(numero);
    const giorno = (data: Date, altro: Intl.DateTimeFormatOptions = {}) => (
      new Intl.DateTimeFormat(a.lingua(), { day: "numeric", month: "long", timeZone: "UTC", ...altro }).format(data));
    const sfide = a.partite().flatMap((p) => {
      const sfida = sfidaDelCodice(p.codice);
      return sfida ? [{ p, sfida }] : [];
    }).sort((x, y) => y.p.cambiata - x.p.cambiata);
    const mie = sfide.filter(({ sfida }) => sfida.settimana === numero).map(({ p }) => p);
    titolo.textContent = t.titolo;
    intro.textContent = t.intro;

    const tasti = crea("div", "", "codice");
    if (mie[0]) tasti.append(bottone(crea, t.apri, () => a.apri(chiaveDi(mie[0]!)), "forte"));
    tasti.append(bottone(crea, mie[0] ? t.altroGioco : t.accetto, () => a.accetta(adesso), mie[0] ? "" : "forte"));
    const nomiGiochi = (quali: Partita[]) => [...new Set(quali.map((p) => testi[versioneDi(p.gioco)![1]]))].join(", ");
    const finite = mie.filter((p) => p.esito === "finita");
    const attuale = blocco(
      "attuale", ritratto(adesso.tipo), crea("h3", riempi(t.settimana.numero, { numero, nome: nomeSfida(testi, adesso) })),
      crea("p", [nomeTipo(testi, adesso.tipo), ...nomeTraguardo(testi, adesso), riempi(t.settimana.fino, { giorno: giorno(ultimoGiorno(numero), { weekday: "long" }) })].join(" · "), "data"),
      crea("p", finite.length > 0 ? riempi(t.settimana.finita, { giochi: nomiGiochi(finite) })
        : mie[0] ? riempi(t.settimana.gia, { giochi: nomiGiochi(mie) })
        : adesso.tipo === "impossibile" ? t.impossibile.testo : testi.difficolta[adesso.tipo].testo),
      elencoVarianti(crea, testi, adesso), tasti,
    );
    attuale.prepend(crea("p", t.settimana.titolo, "etichetta"));

    const { totale } = riassumi(sfide.map(({ p }) => p));
    const tue = blocco("", crea("h3", t.tue), ...(totale.create
      ? [crea("p", riempi(t.conti, { ...totale }), "data"), ...sfide.map(({ p }) => a.scheda(p))] : [crea("p", t.tueVuote)]));

    const calendario = crea("dl", "", "calendario");
    for (let n = numero + 1; n <= numero + PROSSIME; n++) {
      const s = sfidaDi(n);
      const cosa = crea("dd", nomeTipo(testi, s.tipo));
      cosa.append(crea("small", nomeSfida(testi, s)));
      calendario.append(crea("dt", giorno(primoGiorno(n))), cosa);
    }
    const regole = crea("ul", "");
    regole.append(...t.regole.map((regola) => crea("li", regola)));
    blocchi.replaceChildren(attuale, alVolo(), tue, blocco("", crea("h3", t.settimana.prossime), calendario), blocco("come", crea("h3", t.come), regole));
  };
}
