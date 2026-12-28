// Mette nella ROM le novità sull'esperienza: il codice sta nell'overlay della lotta, la voce per spegnere la condivisione
// nella schermata Opzioni del gioco. Dalla quinta generazione in poi.
import { ErroreRom } from "../core/errori.ts";
import { salvaNarc, type Narc } from "../core/narc.ts";
import { apriOverlay, cambiaOverlay, segnaOverlay } from "../core/overlay.ts";
import { puoCrescere, type Pezzo } from "../core/patch.ts";
import { overlayDellaLotta } from "../dati/cambi.ts";
import { applica } from "../dati/comodita.ts";
import { CONDIVIDI_ESPERIENZA, puntiEsperienza, ritocchiEsperienza, type VolutaEsperienza } from "../dati/esperienza.ts";
import { leggiTesto, scriviRighe } from "../dati/testo.ts";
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

/** Restituisce le novità entrate davvero; le altre, in questa ROM, non si possono mettere. */
export async function mettiEsperienza(banco: Banco, lingua: string, altri: Pezzo[]): Promise<Extra[]> {
  const { rom, profilo, o, modifiche } = banco;
  if (profilo.generazione !== 5) return [];
  const voluta: VolutaEsperienza = { condividi: o.extra.includes("condividi"), cattura: o.extra.includes("cattura") };
  let testi: [number, ReturnType<typeof salvaNarc>] | null = null;
  if (voluta.condividi) {
    // Senza la voce nelle opzioni non ci sarebbe modo di spegnerla: in quel caso non si mette.
    const aperti = await apriAdesso(banco, profilo.archivi.testi);
    if (aperti && voceNelleOpzioni(aperti[1], profilo.testi.strumenti, lingua)) {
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
        const punti = puntiEsperienza(codice);
        const ritocchi = punti && ritocchiEsperienza(punti, base, voluta);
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
