// Pokémon in regalo dai capipalestra di Diamante, Perla e Platino. Arriva insieme alla MT: la sequenza di comandi
// è quella con cui il gioco regala Eevee, i messaggi sono scritti qui e si aggiungono ai testi della palestra.
import { u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { ProfiloQuarta } from "../giochi/profili.ts";
import type { Regalo } from "./regali.ts";
import { Script } from "./script.ts";
import { codificaQuarta, componiQuarta, righeQuarta, semeQuarta, SPAZI } from "./testo-quarta.ts";

const C = {
  confronta: 0x11, chiama: 0x14, salta: 0x16, saltaSe: 0x1c, metti: 0x28, messaggio: 0x2c, attendiTasto: 0x31, chiudiMessaggio: 0x34,
  musichetta: 0x4e, attendiMusichetta: 0x4f, lascia: 0x61, ciSta: 0x7d, inSquadra: 0x96, nomeGiocatore: 0xcd, nomeSpecie: 0xda,
  lotta: 0xe5, medaglia: 0x15c, contaSquadra: 0x177,
} as const;
const [STRUMENTO, QUANTITA] = [0x8004, 0x8005];
const [MUSICHETTA_MEDAGLIA, MUSICHETTA_POKEMON] = [0x489, 0x486];
const SQUADRA_PIENA = 6;
const [UGUALE, FALSO] = [1, 0];
/** Dalla lotta vinta alla consegna della medaglia ci sono poche decine di byte. */
const DISTANZA_MASSIMA = 80;

/** Un punto in cui il capopalestra consegna la MT: subito dopo la medaglia, o più tardi se la borsa era piena. */
interface Consegna { pos: number; mt: number; esito: number; chiusura: number }
export interface Palestra { consegne: Consegna[]; rigaMedaglia: number }

const seguono = (d: Uint8Array, pos: number, parole: readonly number[]) => (
  pos >= 0 && pos + parole.length * 2 <= d.length && parole.every((p, i) => u16(d, pos + i * 2) === p));

/** Punti da cambiare nello script della palestra di quell'allenatore; null se lo script è di altri o diverso dal previsto. */
export function leggiPalestra(script: Uint8Array, capo: number): Palestra | null {
  let rigaMedaglia = -1;
  for (let pos = 0; pos + 6 <= script.length && rigaMedaglia < 0; pos++) {
    if (!seguono(script, pos, [C.lotta, capo, 0])) continue;
    for (let q = pos + 6; q < pos + DISTANZA_MASSIMA && q + 9 <= script.length; q++) {
      if (u16(script, q) !== C.messaggio || !seguono(script, q + 3, [C.musichetta, MUSICHETTA_MEDAGLIA, C.attendiMusichetta])) continue;
      if (Array.from({ length: 13 }, (_, k) => q + 9 + k).some((k) => seguono(script, k, [C.medaglia]))) rigaMedaglia = script[q + 2]!;
    }
  }
  if (rigaMedaglia < 0) return null;
  const consegne: Consegna[] = [];
  for (let pos = 0; pos + 37 <= script.length; pos++) {
    if (!seguono(script, pos, [C.metti, STRUMENTO]) || !seguono(script, pos + 6, [C.metti, QUANTITA, 1, C.ciSta, STRUMENTO, QUANTITA])) continue;
    const esito = u16(script, pos + 18);
    if (!seguono(script, pos + 20, [C.confronta, esito, FALSO, C.saltaSe]) || script[pos + 28] !== UGUALE) return null;
    // Con la borsa piena il gioco lo dice, chiude il messaggio e lascia andare chi gioca.
    const piena = pos + 33 + (u32(script, pos + 29) | 0);
    if (!seguono(script, piena, [C.chiama]) || !seguono(script, piena + 4, [C.chiudiMessaggio, C.lascia])) return null;
    consegne.push({ pos, mt: u16(script, pos + 4), esito, chiusura: piena + 4 });
  }
  return consegne.length > 0 ? { consegne, rigaMedaglia } : null;
}

/**
 * Ogni consegna della MT passa prima da un blocco in fondo al file. Con la squadra piena il capopalestra non consegna
 * niente e chiede di tornare; con la borsa piena ci pensa il gioco. In entrambi i casi, parlandogli di nuovo si riprova.
 */
export function regalaConMt(script: Byte, { consegne }: Palestra, { specie, livello }: Regalo, righe: { ricevuto: number; pieno: number }): Byte {
  const fine = script.length;
  const b = new Script(fine);
  const arrivi = consegne.map(({ pos, mt, esito, chiusura }) => {
    const qui = b.qui;
    b.comando(C.contaSquadra, esito, C.confronta, esito, SQUADRA_PIENA, C.saltaSe);
    b.ottetto(UGUALE);
    const pieno = b.salto();
    b.comando(C.metti, STRUMENTO, mt, C.metti, QUANTITA, 1, C.ciSta, STRUMENTO, QUANTITA, esito, C.confronta, esito, FALSO, C.saltaSe);
    b.ottetto(UGUALE);
    const borsaPiena = b.salto();
    b.comando(C.musichetta, MUSICHETTA_POKEMON, C.nomeGiocatore);
    b.ottetto(0);
    b.comando(C.nomeSpecie);
    b.ottetto(1);
    b.comando(specie, 0);
    b.ottetto(0);
    b.comando(C.messaggio);
    b.ottetto(righe.ricevuto);
    b.comando(C.attendiMusichetta, C.inSquadra, specie, livello, 0, esito);
    borsaPiena(b.qui);
    b.comando(C.metti, STRUMENTO, mt, C.salta);
    b.salto()(pos + 6);
    pieno(b.qui);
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

/** Tabella delle mappe: numero dello script e del file di testo, a questa distanza dall'inizio della voce. */
const [DIM_MAPPA, POS_SCRIPT, POS_TESTO, DIM_NOME] = [24, 4, 8, 16];
/** File di testo usato da uno script; null se la tabella non lo dice o dà più risposte. */
export function testoDelloScript(codice: Uint8Array, elenco: Uint8Array, tabella: number, script: number): number | null {
  const trovati = new Set<number>();
  for (let pos = tabella; pos < tabella + Math.floor(elenco.length / DIM_NOME) * DIM_MAPPA && pos + DIM_MAPPA <= codice.length; pos += DIM_MAPPA) {
    if (u16(codice, pos + POS_SCRIPT) === script) trovati.add(u16(codice, pos + POS_TESTO));
  }
  return trovati.size === 1 ? [...trovati][0]! : null;
}

/**
 * {0}: chi gioca. {1}: il Pokémon. Righe corte, perché nel riquadro ci stanno circa 36 lettere. In coreano si evitano
 * le sillabe da 가 a 갗: le tabelle dei caratteri conosciute non sono d'accordo sul loro numero.
 */
const MESSAGGI: Record<string, { ricevuto: string; pieno: string }> = {
  italiano: {
    ricevuto: "{0} riceve in regalo\n{1}!",
    pieno: "Vorrei regalarti un Pokémon,\nma la tua squadra è al completo!\fFai posto e torna a parlarmi.",
  },
  inglese: {
    ricevuto: "{0} received\n{1} as a gift!",
    pieno: "I'd like to give you a Pokémon,\nbut your party is full!\fMake room and talk to me again.",
  },
  francese: {
    ricevuto: "{0} reçoit\n{1} en cadeau!",
    pieno: "Je voudrais t'offrir un Pokémon,\nmais ton équipe est au complet!\fFais de la place et reviens me voir.",
  },
  tedesco: {
    ricevuto: "{0} erhält\n{1} als Geschenk!",
    pieno: "Ich möchte dir ein Pokémon geben,\naber dein Team ist voll!\fSchaff Platz und komm dann wieder!",
  },
  spagnolo: {
    ricevuto: "¡{0} recibe\n{1} como regalo!",
    pieno: "Quiero regalarte un Pokémon,\n¡pero tu equipo está completo!\fHaz sitio y vuelve a hablarme.",
  },
  giapponese: {
    ricevuto: "{0}は プレゼントに\n{1}を もらった！",
    pieno: "ポケモンを プレゼントしたいけど\nてもちが いっぱいだね！\fてもちを あけて また きてね！",
  },
  coreano: {
    ricevuto: "{0}은(는) 선물로\n{1}을(를) 받았다!",
    pieno: "포켓몬을 선물하고 싶은데\n지닌 포켓몬이 꽉 찼구나!\f자리를 비우고 다시 와 줘!",
  },
};

/** Una variabile nel testo: segno, tipo, quanti argomenti, posto da cui prendere il nome. */
const [VARIABILE, NOME_GIOCATORE, NOME_SPECIE] = [0xfffe, 0x103, 0x100];
const RIGHE_MASSIME = 254;

/** Aggiunge in fondo i due messaggi; null se nella riga della medaglia non c'è il nome di chi gioca, o se non c'è posto. */
export function aggiungiMessaggi(
  testo: Uint8Array, rigaMedaglia: number, lingua: string,
): { testo: Byte; righe: { ricevuto: number; pieno: number } } | null {
  const righe = righeQuarta(testo);
  const medaglia = righe?.[rigaMedaglia];
  const messaggi = MESSAGGI[lingua];
  if (!righe || !medaglia || !messaggi || righe.length >= RIGHE_MASSIME) return null;
  // Si copia la variabile del gioco: da una versione all'altra cambia il numero di argomenti.
  const inizio = medaglia.findIndex((c, i) => c === VARIABILE && medaglia[i + 1] === NOME_GIOCATORE);
  if (inizio < 0) return null;
  const giocatore = medaglia.slice(inizio, inizio + 3 + medaglia[inizio + 2]!);
  if (giocatore[3] !== 0) return null;
  const specie = giocatore.map((c, i) => (i === 1 ? NOME_SPECIE : i === 3 ? 1 : c));
  const quanti = SPAZI.map((s) => righe.reduce((t, r) => t + r.filter((c) => c === s).length, 0));
  const spazio = quanti[0]! > quanti[1]! ? SPAZI[0] : SPAZI[1];
  const nuove = [messaggi.ricevuto, messaggi.pieno].map((m) => codificaQuarta(m, [giocatore, specie], spazio));
  return { testo: componiQuarta([...righe, ...nuove], semeQuarta(testo)), righe: { ricevuto: righe.length, pieno: righe.length + 1 } };
}

/** Mette il regalo nella palestra di `capo`; falso, senza toccare niente, se qualcosa non è come previsto. */
export function mettiRegalo(
  script: Narc, testi: Narc, capo: number, regalo: Regalo,
  { codice, elenco, profilo }: { codice: Uint8Array; elenco: Uint8Array; profilo: Pick<ProfiloQuarta, "mappe" | "lingua"> },
): boolean {
  for (const [numero, file] of script.file.entries()) {
    const palestra = leggiPalestra(file, capo);
    if (!palestra) continue;
    const quale = testoDelloScript(codice, elenco, profilo.mappe.tabella, numero);
    const testo = quale === null ? undefined : testi.file[quale];
    const messaggi = testo && aggiungiMessaggi(testo, palestra.rigaMedaglia, profilo.lingua);
    if (!messaggi) return false;
    script.file[numero] = regalaConMt(file, palestra, regalo, messaggi.righe);
    testi.file[quale!] = messaggi.testo;
    return true;
  }
  return false;
}
