// La stanza della sfida della settimana: quella di adesso, le tue, le prossime e come funziona, ognuna nel suo riquadro.
import { riempi, type Lingua, type Testi } from "../i18n/lingua.ts";
import { primoGiorno, settimanaDelCodice, settimanaDi, sfidaDi, ultimoGiorno } from "../random/settimana.ts";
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
  accetta: (numero: number) => void;
  apri: (chiave: string) => void;
}
/** Quante sfide future si annunciano: con quella di adesso fanno un giro intero. */
const PROSSIME = 3;

/** Va richiamata quando cambiano lingua o partite, e quando si torna sulla pagina: può essere arrivato lunedì. */
export function preparaSettimana(dove: HTMLElement, a: Attrezzi): () => void {
  const { crea } = a;
  const titolo = crea("h2", "");
  titolo.id = "t-settimana";
  const intro = crea("p", "");
  const blocchi = crea("div", "", "blocchi");
  dove.append(titolo, intro, blocchi);
  const blocco = (classe: string, ...contenuto: HTMLElement[]) => {
    const el = crea("section", "", `blocco ${classe}`.trim());
    el.append(...contenuto);
    return el;
  };

  return () => {
    const testi = a.testi();
    const t = testi.settimana;
    const numero = settimanaDi(new Date());
    const chiE = (n: number) => { const s = sfidaDi(n); return s.impossibile ? t.impossibile : testi.difficolta[s.difficolta]; };
    const giorno = (data: Date, altro: Intl.DateTimeFormatOptions = {}) => (
      new Intl.DateTimeFormat(a.lingua(), { day: "numeric", month: "long", timeZone: "UTC", ...altro }).format(data));
    const sfide = a.partite().filter((p) => settimanaDelCodice(p.codice) !== null).sort((x, y) => y.cambiata - x.cambiata);
    const mie = sfide.filter((p) => settimanaDelCodice(p.codice) === numero);
    titolo.textContent = t.titolo;
    intro.textContent = t.intro;

    const { difficolta, varianti } = sfidaDi(numero);
    const figura = crea("span", "", "ritratto");
    figura.setAttribute("aria-hidden", "true");
    figura.innerHTML = mascotte(difficolta);
    const tasti = crea("div", "", "codice");
    if (mie[0]) tasti.append(bottone(crea, t.apri, () => a.apri(chiaveDi(mie[0]!)), "forte"));
    tasti.append(bottone(crea, mie[0] ? t.altroGioco : t.accetto, () => a.accetta(numero), mie[0] ? "" : "forte"));
    const giochi = [...new Set(mie.map((p) => testi[versioneDi(p.gioco)![1]]))].join(", ");
    const novita = crea("ul", "", "varianti");
    novita.append(...varianti.map((v) => {
      const voce = crea("li", "");
      voce.append(crea("strong", t.varianti[v].nome), crea("span", t.varianti[v].testo));
      return voce;
    }));
    const attuale = blocco(
      "attuale", figura, crea("h3", riempi(t.attuale, { numero, difficolta: chiE(numero).nome })), crea("p", riempi(t.fino, { giorno: giorno(ultimoGiorno(numero), { weekday: "long" }) }), "data"),
      crea("p", mie[0] ? riempi(t.gia, { giochi }) : chiE(numero).testo), novita, tasti,
    );

    const { create, finite, perse } = riassumi(sfide).totale;
    const tue = blocco("", crea("h3", t.tue), ...(create
      ? [crea("p", riempi(t.conti, { create, finite, perse }), "data"), ...sfide.map(a.scheda)] : [crea("p", t.tueVuote)]));

    const calendario = crea("dl", "", "calendario");
    for (let n = numero + 1; n <= numero + PROSSIME; n++) {
      const cosa = crea("dd", chiE(n).nome);
      cosa.append(...sfidaDi(n).varianti.map((v) => crea("small", t.varianti[v].nome)));
      calendario.append(crea("dt", giorno(primoGiorno(n))), cosa);
    }
    const regole = crea("ul", "");
    regole.append(...t.regole.map((regola) => crea("li", regola)));
    blocchi.replaceChildren(attuale, tue, blocco("", crea("h3", t.prossime), calendario), blocco("", crea("h3", t.come), regole));
  };
}
