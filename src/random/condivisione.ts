// Mette nella ROM le novità sull'esperienza: il codice sta nell'overlay della lotta, la voce per spegnere la condivisione
// nella schermata Opzioni del gioco. Nella quarta generazione quella voce è "Audio", che continua anche a cambiare il suono.
import { u16 } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import { salvaNarc, type Narc } from "../core/narc.ts";
import { apriOverlay, cambiaOverlay, segnaOverlay } from "../core/overlay.ts";
import { puoCrescere, type Pezzo } from "../core/patch.ts";
import { overlayDellaLotta } from "../dati/cambi.ts";
import { applica } from "../dati/comodita.ts";
import { CONDIVIDI_ESPERIENZA, puntiEsperienza, ritocchiEsperienza, type VolutaEsperienza } from "../dati/esperienza.ts";
import { puntiEsperienzaQuarta, ritocchiEsperienzaQuarta } from "../dati/esperienza-quarta.ts";
import { leggiTesto, scriviRighe } from "../dati/testo.ts";
import { codificaQuarta, componiQuarta, leggiTestoQuarta, righeQuarta, semeQuarta, senzaFine, spazioDi } from "../dati/testo-quarta.ts";
import { apriAdesso, type Banco } from "./altri-cambi.ts";
import type { Extra } from "./opzioni.ts";

/** Le righe della schermata Opzioni: la voce sugli infrarossi, le sue due scelte e la sua spiegazione; poi "sì" e "no". */
const RIGHE = { quante: 37, voce: 7, scelte: [23, 24], spiega: 31, avviso: 32, siNo: [34, 35] } as const;
const A_CAPO = "\ufffe";
export const SPIEGAZIONI: Record<string, readonly [string, string]> = {
  italiano: ["Anche chi non lotta riceve metà", "dell'esperienza di chi lotta."],
  inglese: ["Pokémon that don't battle also get", "half of the Exp. Points."],
  francese: ["Les Pokémon qui ne combattent pas", "gagnent aussi la moitié de l'exp."],
  tedesco: ["Auch Pokémon, die nicht kämpfen,", "erhalten die Hälfte der Erfahrung."],
  spagnolo: ["Los Pokémon que no luchan también", "reciben la mitad de la experiencia."],
  giapponese: ["たたかわなかった　ポケモンも", "けいけんちを　はんぶん　もらえる"],
  coreano: ["싸우지 않은 포켓몬도", "경험치를 절반 받는다."],
};
const piena = (riga: string | undefined) => riga !== undefined && /[\p{L}\p{N}]/u.test(riga);

/** Il file con i testi della schermata Opzioni: si riconosce da quante righe ha e da come sono fatte. */
export function fileDelleOpzioni(testi: Narc): number | null {
  const trovati = [...testi.file.entries()].slice(20, 45).filter(([, dati]) => {
    const righe = leggiTesto(dati);
    return righe.length === RIGHE.quante && [RIGHE.voce, ...RIGHE.scelte].every((i) => piena(righe[i]) && !righe[i]!.includes(A_CAPO))
      && [RIGHE.spiega, RIGHE.avviso].every((i) => righe[i]!.includes(A_CAPO)) && RIGHE.siNo.every((i) => piena(righe[i]) && righe[i]!.length <= 6);
  });
  return trovati.length === 1 ? trovati[0]![0] : null;
}

/** La voce prende il nome dello strumento nella lingua del gioco, le scelte diventano "sì" e "no". Falso se non è come previsto. */
export function voceNelleOpzioni(testi: Narc, fileStrumenti: number, lingua: string): boolean {
  const numero = fileDelleOpzioni(testi);
  const nome = testi.file[fileStrumenti] && leggiTesto(testi.file[fileStrumenti]!)[CONDIVIDI_ESPERIENZA];
  const spiegazione = SPIEGAZIONI[lingua];
  if (numero === null || !piena(nome) || !spiegazione) return false;
  const righe = leggiTesto(testi.file[numero]!);
  testi.file[numero] = scriviRighe(testi.file[numero]!, new Map([
    [RIGHE.voce, nome!], [RIGHE.spiega, spiegazione.join(A_CAPO)], ...RIGHE.scelte.map((r, i) => [r, righe[RIGHE.siNo[i]!]!] as const),
  ]));
  return true;
}

/**
 * La schermata Opzioni della quarta generazione: quante righe ha, la voce "Audio", le sue due scelte e, da copiare al loro posto,
 * "sì" e "no" delle scene di lotta. Solo Platino spiega ogni voce. In ordine: Diamante e Perla, Platino, HeartGold e SoulSilver.
 */
const SCHERMATE = [
  { quante: 42, voce: 6, scelte: [17, 18], siNo: [13, 14], spiega: null },
  { quante: 53, voce: 6, scelte: [17, 18], siNo: [13, 14], spiega: 46 },
  { quante: 60, voce: 4, scelte: [16, 17], siNo: [12, 13], spiega: null },
] as const;
/** "Stereo" e "Mono" si scrivono quasi uguali in tutte le lingue: è così che si riconosce la schermata. */
const [STEREO, MONO] = [/^(E?STEREO|ステレオ|스테레오)$/, /^(MONO|モノラル|모노|모노럴)$/];
const [A_CAPO_QUARTA, FINE_QUARTA] = [0xe000, 0xffff];
const semplice = (riga: string | undefined) => (riga ?? "").normalize("NFKD").replace(/\p{M}/gu, "").normalize("NFKC").trim().toUpperCase();

export function schermataOpzioniQuarta(testi: Narc): { numero: number; forma: (typeof SCHERMATE)[number] } | null {
  const trovate = [...testi.file.entries()].flatMap(([numero, dati]) => {
    // Il numero di righe sta in testa al file: quasi tutti si scartano senza leggerli.
    const forma = SCHERMATE.find((s) => s.quante === (dati.length < 4 ? 0 : u16(dati, 0)));
    const righe = forma && leggiTestoQuarta(dati);
    const [stereo, mono] = forma ? forma.scelte.map((i) => semplice(righe![i])) : [];
    return forma && STEREO.test(stereo!) && MONO.test(mono!) && [forma.voce, ...forma.siNo].every((i) => piena(righe![i])) ? [{ numero, forma }] : [];
  });
  return trovate.length === 1 ? trovate[0]! : null;
}

/** Come `voceNelleOpzioni`, per la quarta generazione. */
export function voceNelleOpzioniQuarta(testi: Narc, fileStrumenti: number, lingua: string): boolean {
  const trovata = schermataOpzioniQuarta(testi);
  const nome = testi.file[fileStrumenti] && righeQuarta(testi.file[fileStrumenti]!)?.[CONDIVIDI_ESPERIENZA];
  const spiegazione = SPIEGAZIONI[lingua];
  if (!trovata || !nome || !spiegazione) return false;
  const { numero, forma } = trovata;
  const vecchio = testi.file[numero]!;
  const righe = righeQuarta(vecchio)!;
  const nuove = righe.map((r) => [...r]);
  nuove[forma.voce] = [...senzaFine(nome), FINE_QUARTA];
  forma.scelte.forEach((r, i) => { nuove[r] = [...righe[forma.siNo[i]!]!]; });
  if (forma.spiega !== null) {
    if (!righe[forma.spiega]!.includes(A_CAPO_QUARTA)) return false;
    nuove[forma.spiega] = codificaQuarta(spiegazione.join("\n"), [], spazioDi(righe));
  }
  testi.file[numero] = componiQuarta(nuove, semeQuarta(vecchio));
  return true;
}

const ritocchiQuinta = (codice: Uint8Array, base: number, voluta: VolutaEsperienza) => {
  const punti = puntiEsperienza(codice);
  return punti && ritocchiEsperienza(punti, base, voluta);
};
const ritocchiQuarta = (codice: Uint8Array, base: number, voluta: VolutaEsperienza) => {
  const punti = puntiEsperienzaQuarta(codice, base);
  return punti && ritocchiEsperienzaQuarta(punti, base, voluta);
};
/** Restituisce le novità entrate davvero; le altre, in questa ROM, non si possono mettere. */
export async function mettiEsperienza(banco: Banco, lingua: string, altri: Pezzo[]): Promise<Extra[]> {
  const { rom, profilo, o, modifiche } = banco;
  const quinta = profilo.generazione === 5;
  const mettiVoce = quinta ? voceNelleOpzioni : voceNelleOpzioniQuarta;
  const voluta: VolutaEsperienza = { condividi: o.extra.includes("condividi"), cattura: o.extra.includes("cattura") };
  let testi: [number, ReturnType<typeof salvaNarc>] | null = null;
  if (voluta.condividi) {
    // Senza la voce nelle opzioni non ci sarebbe modo di spegnerla: in quel caso non si mette.
    const aperti = await apriAdesso(banco, profilo.archivi.testi);
    if (aperti && mettiVoce(aperti[1], profilo.testi.strumenti, lingua)) {
      const pronti = salvaNarc(aperti[1]);
      if (await puoCrescere(rom, aperti[0], pronti.length)) testi = [aperti[0], pronti];
    }
    voluta.condividi = testi !== null;
  }
  if (!voluta.condividi && !voluta.cattura) return [];
  const fatte = { modifiche, altri };
  const trovati: NonNullable<Awaited<ReturnType<typeof cambiaOverlay>>>[] = [];
  for (const numero of await overlayDellaLotta(rom)) {
    try {
      const { base } = await apriOverlay(rom, numero, fatte);
      const fatto = await cambiaOverlay(rom, numero, (codice) => {
        const ritocchi = quinta ? ritocchiQuinta(codice, base, voluta) : ritocchiQuarta(codice, base, voluta);
        return ritocchi && applica(codice, ritocchi);
      }, fatte);
      if (fatto) trovati.push(fatto);
    } catch (e) {
      if (!(e instanceof ErroreRom)) throw e;
    }
  }
  if (trovati.length !== 1) return [];
  segnaOverlay(trovati[0]!, modifiche, altri);
  if (testi) modifiche.set(...testi);
  return (["condividi", "cattura"] as const).filter((e) => voluta[e]);
}
