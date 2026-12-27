// Pokémon in regalo dai capipalestra della quarta generazione. Arriva insieme alla MT: la sequenza di comandi
// è quella con cui il gioco regala Eevee, i messaggi sono scritti qui e si aggiungono ai testi della palestra.
import { u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { Regione } from "../giochi/profili.ts";
import { testoDelloScript, type Mappa } from "./luoghi-quarta.ts";
import type { Regalo } from "./regali.ts";
import { Script } from "./script.ts";
import { codificaQuarta, componiQuarta, righeQuarta, semeQuarta, spazioDi } from "./testo-quarta.ts";

/** Comandi con lo stesso numero in tutti e cinque i giochi. */
const COMUNI = { confronta: 0x11, chiama: 0x14, salta: 0x16, saltaSe: 0x1c, musichetta: 0x4e, attendiMusichetta: 0x4f } as const;
const COMANDI = {
  sinnoh: {
    ...COMUNI, metti: 0x28, messaggio: 0x2c, attendiTasto: 0x31, chiudiMessaggio: 0x34, ciSta: 0x7d, inSquadra: 0x96,
    nomeGiocatore: 0xcd, nomeSpecie: 0xda, lotta: 0xe5, contaSquadra: 0x177, musichettaPokemon: 0x486,
    apriBox: 0xab, tornaInGioco: 0xa1, dissolvi: 0xbc, attendiDissolvenza: 0xbd,
  },
  johto: {
    ...COMUNI, metti: 0x29, messaggio: 0x2d, attendiTasto: 0x32, chiudiMessaggio: 0x35, ciSta: 0x7f, inSquadra: 0x89,
    nomeGiocatore: 0xbe, nomeSpecie: 0xca, lotta: 0xd5, contaSquadra: 0x14c, musichettaPokemon: 0x4a3,
    apriBox: 0x9e, tornaInGioco: 0x96, dissolvi: 0xae, attendiDissolvenza: 0xaf,
  },
} as const satisfies Record<Regione, Record<string, number>>;
const [MEDAGLIA, MUSICHETTA_MEDAGLIA] = [0x15c, 0x489];
const [STRUMENTO, QUANTITA] = [0x8004, 0x8005];
const SQUADRA_PIENA = 6;
/** Il Box in cui si deposita, come dal PC del Centro Pokémon. */
const DEPOSITA = 0;
/** Schermo che si scurisce o si schiarisce: modo, velocità, verso (0 al nero), colore. */
const [AL_NERO, DAL_NERO] = [[6, 1, 0, 0], [6, 1, 1, 0]];
const [UGUALE, FALSO] = [1, 0];
/** Dalla lotta vinta alla consegna della medaglia ci sono poche decine di byte. */
const DISTANZA_MASSIMA = 80;

/** Un punto in cui il capopalestra consegna la MT: subito dopo la medaglia, o più tardi se la borsa era piena. */
interface Consegna { pos: number; mt: number; esito: number; chiusura: number }
export interface Palestra {
  consegne: Consegna[];
  /** Riga del testo che nomina chi gioca, se si sa già qual è. */
  rigaMedaglia: number | null;
}

const seguono = (d: Uint8Array, pos: number, parole: readonly number[]) => (
  pos >= 0 && pos + parole.length * 2 <= d.length && parole.every((p, i) => u16(d, pos + i * 2) === p));

/**
 * Vero se fra gli script del gioco c'è il PC del Centro Pokémon con i comandi previsti: schermo al nero, Box, ritorno.
 * Solo allora anche il capopalestra può aprire il Box.
 */
export function siApreIlBox(script: readonly Uint8Array[], regione: Regione): boolean {
  const C = COMANDI[regione];
  const nelFile = (d: Uint8Array, prova: (pos: number) => boolean) => {
    for (let pos = d.indexOf(C.apriBox & 0xff); pos >= 0; pos = d.indexOf(C.apriBox & 0xff, pos + 1)) if (prova(pos)) return true;
    return false;
  };
  return script.some((d) => (
    nelFile(d, (pos) => u16(d, pos) === C.apriBox && d[pos + 2] === DEPOSITA && seguono(d, pos + 3, [C.tornaInGioco, C.salta]))
    && [AL_NERO, DAL_NERO].every((come) => contiene(d, [C.dissolvi, ...come]))));
}
const contiene = (d: Uint8Array, parole: readonly number[]) => {
  for (let pos = d.indexOf(parole[0]!); pos >= 0; pos = d.indexOf(parole[0]!, pos + 1)) if (seguono(d, pos, parole)) return true;
  return false;
};

/** Byte del comando con cui il gioco dice che la borsa è piena. */
const AVVISO = { chiama: 4, messaggio: 3 };
/** Tutte le consegne di MT di uno script; null se una non è come previsto. */
function leggiConsegne(script: Uint8Array, regione: Regione): Consegna[] | null {
  const C = COMANDI[regione];
  const consegne: Consegna[] = [];
  for (let pos = 0; pos + 37 <= script.length; pos++) {
    if (!seguono(script, pos, [C.metti, STRUMENTO]) || !seguono(script, pos + 6, [C.metti, QUANTITA, 1, C.ciSta, STRUMENTO, QUANTITA])) continue;
    const esito = u16(script, pos + 18);
    if (!seguono(script, pos + 20, [C.confronta, esito, FALSO, C.saltaSe]) || script[pos + 28] !== UGUALE) return null;
    // Con la borsa piena il gioco lo dice, chiude il messaggio e lascia andare chi gioca.
    const piena = pos + 33 + (u32(script, pos + 29) | 0);
    let chiusura = piena + (seguono(script, piena, [C.chiama]) ? AVVISO.chiama : seguono(script, piena, [C.messaggio]) ? AVVISO.messaggio : NaN);
    if (seguono(script, chiusura, [C.attendiTasto])) chiusura += 2;
    if (!seguono(script, chiusura, [C.chiudiMessaggio])) return null;
    consegne.push({ pos, mt: u16(script, pos + 4), esito, chiusura });
  }
  return consegne;
}

/** Punti da cambiare nello script della palestra di quell'allenatore; null se lo script è di altri o diverso dal previsto. */
export function leggiPalestra(script: Uint8Array, capo: number, regione: Regione = "sinnoh"): Palestra | null {
  const C = COMANDI[regione];
  if (regione === "johto") {
    // Qui la medaglia arriva a volte prima del messaggio, a volte dopo: bastano la lotta e la MT.
    if (!Array.from(script, (_, pos) => pos).some((pos) => seguono(script, pos, [C.lotta, capo, 0]))) return null;
    const consegne = leggiConsegne(script, regione);
    return consegne && consegne.length > 0 ? { consegne, rigaMedaglia: null } : null;
  }
  let rigaMedaglia = -1;
  for (let pos = 0; pos + 6 <= script.length && rigaMedaglia < 0; pos++) {
    if (!seguono(script, pos, [C.lotta, capo, 0])) continue;
    for (let q = pos + 6; q < pos + DISTANZA_MASSIMA && q + 9 <= script.length; q++) {
      if (u16(script, q) !== C.messaggio || !seguono(script, q + 3, [C.musichetta, MUSICHETTA_MEDAGLIA, C.attendiMusichetta])) continue;
      if (Array.from({ length: 13 }, (_, k) => q + 9 + k).some((k) => seguono(script, k, [MEDAGLIA]))) rigaMedaglia = script[q + 2]!;
    }
  }
  if (rigaMedaglia < 0) return null;
  const consegne = leggiConsegne(script, regione);
  return consegne && consegne.length > 0 ? { consegne, rigaMedaglia } : null;
}

/** Numeri delle righe aggiunte. `nelBox`: solo se il capopalestra può aprire il Box; `pieno`: se non c'è comunque posto. */
export interface Righe { ricevuto: number; nelBox: number | null; pieno: number }

/**
 * Ogni consegna della MT passa prima da un blocco in fondo al file. Con la squadra piena il capopalestra apre il Box per
 * fare posto; se non si può, o se chi gioca non deposita nessuno, non consegna niente e chiede di tornare. Con la borsa
 * piena ci pensa il gioco. In entrambi i casi, parlandogli di nuovo si riprova.
 */
export function regalaConMt(
  script: Byte, { consegne }: Pick<Palestra, "consegne">, { specie, livello }: Regalo, righe: Righe,
  regione: Regione = "sinnoh",
): Byte {
  const C = COMANDI[regione];
  const fine = script.length;
  const b = new Script(fine);
  const arrivi = consegne.map(({ pos, mt, esito, chiusura }) => {
    const qui = b.qui;
    const seSquadraPiena = () => {
      b.comando(C.contaSquadra, esito, C.confronta, esito, SQUADRA_PIENA, C.saltaSe);
      b.ottetto(UGUALE);
      return b.salto();
    };
    const pieno = seSquadraPiena();
    const consegna = b.qui;
    b.comando(C.metti, STRUMENTO, mt, C.metti, QUANTITA, 1, C.ciSta, STRUMENTO, QUANTITA, esito, C.confronta, esito, FALSO, C.saltaSe);
    b.ottetto(UGUALE);
    const borsaPiena = b.salto();
    b.comando(C.musichetta, C.musichettaPokemon, C.nomeGiocatore);
    b.ottetto(0);
    b.comando(C.nomeSpecie);
    b.ottetto(1);
    b.comando(specie, 0);
    b.ottetto(0);
    b.comando(C.messaggio);
    b.ottetto(righe.ricevuto);
    b.comando(C.attendiMusichetta, C.inSquadra, specie, livello, 0, ...(regione === "johto" ? [0, 0] : []), esito); // a Johto anche forma e abilità
    borsaPiena(b.qui);
    b.comando(C.metti, STRUMENTO, mt, C.salta);
    b.salto()(pos + 6);
    pieno(b.qui);
    if (righe.nelBox !== null) {
      b.comando(C.messaggio);
      b.ottetto(righe.nelBox);
      b.comando(C.attendiTasto, C.chiudiMessaggio, C.dissolvi, ...AL_NERO, C.attendiDissolvenza, C.apriBox);
      b.ottetto(DEPOSITA);
      b.comando(C.tornaInGioco, C.dissolvi, ...DAL_NERO, C.attendiDissolvenza);
      const ancoraPieno = seSquadraPiena();
      b.comando(C.salta);
      b.salto()(consegna);
      ancoraPieno(b.qui);
    }
    b.comando(C.messaggio);
    b.ottetto(righe.pieno);
    b.comando(C.attendiTasto, C.salta);
    b.salto()(chiusura);
    return qui;
  });
  const nuovo = new Uint8Array(fine + b.byte.length);
  nuovo.set(script);
  nuovo.set(b.byte, fine);
  consegne.forEach(({ pos }, i) => {
    const salto = new Script(pos);
    salto.comando(C.salta);
    salto.salto()(arrivi[i]!);
    nuovo.set(salto.byte, pos);
  });
  return nuovo;
}

/**
 * {0}: chi gioca. {1}: il Pokémon. Righe corte, perché nel riquadro ci stanno circa 36 lettere. In coreano si evitano
 * le sillabe da 가 a 갗: le tabelle dei caratteri conosciute non sono d'accordo sul loro numero.
 */
const MESSAGGI: Record<string, { ricevuto: string; pieno: string; nelBox: string; ancoraPieno: string }> = {
  italiano: {
    ricevuto: "{0} riceve in regalo\n{1}!",
    pieno: "Vorrei regalarti un Pokémon,\nma la tua squadra è al completo!\fFai posto e torna a parlarmi.",
    nelBox: "Vorrei regalarti un Pokémon,\nma la tua squadra è al completo!\fScegli chi mandare nel Box.",
    ancoraPieno: "Allora fai posto in squadra\ne torna a parlarmi.",
  },
  inglese: {
    ricevuto: "{0} received\n{1} as a gift!",
    pieno: "I'd like to give you a Pokémon,\nbut your party is full!\fMake room and talk to me again.",
    nelBox: "I'd like to give you a Pokémon,\nbut your party is full!\fChoose one to send to a Box.",
    ancoraPieno: "Then make room in your party\nand talk to me again.",
  },
  francese: {
    ricevuto: "{0} reçoit\n{1} en cadeau!",
    pieno: "Je voudrais t'offrir un Pokémon,\nmais ton équipe est au complet!\fFais de la place et reviens me voir.",
    nelBox: "Je voudrais t'offrir un Pokémon,\nmais ton équipe est au complet!\fChoisis qui envoyer dans une Boîte.",
    ancoraPieno: "Fais de la place dans ton équipe\net reviens me voir.",
  },
  tedesco: {
    ricevuto: "{0} erhält\n{1} als Geschenk!",
    pieno: "Ich möchte dir ein Pokémon geben,\naber dein Team ist voll!\fSchaff Platz und komm dann wieder!",
    nelBox: "Ich möchte dir ein Pokémon geben,\naber dein Team ist voll!\fWen möchtest du in eine Box legen?",
    ancoraPieno: "Dann schaff Platz im Team\nund komm wieder!",
  },
  spagnolo: {
    ricevuto: "¡{0} recibe\n{1} como regalo!",
    pieno: "Quiero regalarte un Pokémon,\n¡pero tu equipo está completo!\fHaz sitio y vuelve a hablarme.",
    nelBox: "Quiero regalarte un Pokémon,\n¡pero tu equipo está completo!\fElige a quién dejar en una Caja.",
    ancoraPieno: "Haz sitio en tu equipo\ny vuelve a hablarme.",
  },
  giapponese: {
    ricevuto: "{0}は プレゼントに\n{1}を もらった！",
    pieno: "ポケモンを プレゼントしたいけど\nてもちが いっぱいだね！\fてもちを あけて また きてね！",
    nelBox: "ポケモンを プレゼントしたいけど\nてもちが いっぱいだね！\fボックスに あずける ポケモンを\nえらんでね！",
    ancoraPieno: "てもちを あけて\nまた きてね！",
  },
  coreano: {
    ricevuto: "{0}은(는) 선물로\n{1}을(를) 받았다!",
    pieno: "포켓몬을 선물하고 싶은데\n지닌 포켓몬이 꽉 찼구나!\f자리를 비우고 다시 와 줘!",
    nelBox: "포켓몬을 선물하고 싶은데\n지닌 포켓몬이 꽉 찼구나!\f박스에 맡길 포켓몬을 골라 줘!",
    ancoraPieno: "자리를 비우고 다시 와 줘!",
  },
};

/** Una variabile nel testo: segno, tipo, quanti argomenti, posto da cui prendere il nome. */
const [VARIABILE, NOME_GIOCATORE, NOME_SPECIE] = [0xfffe, 0x103, 0x100];
const RIGHE_MASSIME = 253;

/** La variabile con il nome di chi gioca, copiata da una riga del gioco: tra le versioni cambia il numero di argomenti. */
function nomeGiocatoreIn(riga: readonly number[]): number[] | null {
  const inizio = riga.findIndex((c, i) => c === VARIABILE && riga[i + 1] === NOME_GIOCATORE);
  const variabile = inizio < 0 ? [] : riga.slice(inizio, inizio + 3 + riga[inizio + 2]!);
  return variabile[3] === 0 ? variabile : null;
}
/** La stessa cosa, in un file di testo intero. */
function nomeGiocatoreNelFile(testo: Uint8Array | undefined): number[] | null {
  for (const riga of (testo && righeQuarta(testo)) ?? []) {
    const trovato = nomeGiocatoreIn(riga);
    if (trovato) return trovato;
  }
  return null;
}

/** Aggiunge in fondo i messaggi, che cambiano se il capopalestra può aprire il Box; null se non si sa come scrivere il nome di chi gioca, o se non c'è posto. */
export function aggiungiMessaggi(
  testo: Uint8Array, nome: number | readonly number[], lingua: string, conBox: boolean,
): { testo: Byte; righe: Righe } | null {
  const righe = righeQuarta(testo);
  const messaggi = MESSAGGI[lingua];
  const giocatore = typeof nome === "number" ? nomeGiocatoreIn(righe?.[nome] ?? []) : nome;
  if (!righe || !giocatore || !messaggi || righe.length >= RIGHE_MASSIME) return null;
  const specie = giocatore.map((c, i) => (i === 1 ? NOME_SPECIE : i === 3 ? 1 : c));
  const daAggiungere = conBox ? [messaggi.ricevuto, messaggi.nelBox, messaggi.ancoraPieno] : [messaggi.ricevuto, messaggi.pieno];
  const nuove = daAggiungere.map((m) => codificaQuarta(m, [giocatore, specie], spazioDi(righe)));
  const ricevuto = righe.length;
  return {
    testo: componiQuarta([...righe, ...nuove], semeQuarta(testo)),
    righe: { ricevuto, nelBox: conBox ? ricevuto + 1 : null, pieno: ricevuto + nuove.length - 1 },
  };
}

/** Mette il regalo nella palestra di `capo`; falso, senza toccare niente, se qualcosa non è come previsto. */
export function mettiRegalo(
  script: Narc, testi: Narc, capo: number, regalo: Regalo,
  { mappe, regione, lingua, conBox }: { mappe: readonly Mappa[]; regione: Regione; lingua: string; conBox: boolean },
): boolean {
  const nuovi: { numero: number; script: Byte; quale: number; testo: Byte }[] = [];
  for (const { numero, palestra } of consegneDi(script, capo, regione)) {
    const quale = testoDelloScript(mappe, numero);
    const testo = quale === null ? undefined : testi.file[quale];
    // Sandra nel suo testo non nomina mai chi gioca: in quel caso la variabile si prende da un altro file.
    const nome = palestra.rigaMedaglia ?? nomeGiocatoreNelFile(testo) ?? cerca(testi.file, nomeGiocatoreNelFile);
    const messaggi = testo && nome !== null && aggiungiMessaggi(testo, nome, lingua, conBox);
    if (!messaggi) return false;
    nuovi.push({ numero, script: regalaConMt(script.file[numero]!, palestra, regalo, messaggi.righe, regione), quale: quale!, testo: messaggi.testo });
  }
  for (const n of nuovi) [script.file[n.numero], testi.file[n.quale]] = [n.script, n.testo];
  return nuovi.length > 0;
}

function cerca<T, R>(elenco: readonly T[], prova: (x: T) => R | null): R | null {
  for (const x of elenco) {
    const trovato = prova(x);
    if (trovato !== null) return trovato;
  }
  return null;
}

/**
 * Gli script in cui quel capopalestra consegna la sua MT. Quasi sempre è uno solo; Sandra invece la dà nella Tana del
 * Drago, e in palestra soltanto a chi aveva la borsa piena: il regalo deve seguire la MT in tutti e due i posti.
 */
function consegneDi(script: Narc, capo: number, regione: Regione): { numero: number; palestra: Palestra }[] {
  const numero = script.file.findIndex((file) => leggiPalestra(file, capo, regione));
  if (numero < 0) return [];
  const palestra = leggiPalestra(script.file[numero]!, capo, regione)!;
  if (regione === "sinnoh") return [{ numero, palestra }];
  const mt = new Set(palestra.consegne.map((c) => c.mt));
  if (mt.size !== 1) return [];
  const altrove = script.file.flatMap((file, altro) => {
    const consegne = altro === numero ? null : leggiConsegne(file, regione);
    const sue = consegne?.filter((c) => mt.has(c.mt)) ?? [];
    return sue.length > 0 ? [{ numero: altro, palestra: { consegne: sue, rigaMedaglia: null } }] : [];
  });
  return [{ numero, palestra }, ...altrove];
}
