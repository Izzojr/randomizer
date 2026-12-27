// Come scelgono le mosse gli avversari di Nero 2 e Bianco 2. Comandi dalla decompilazione
// pokebw2 (GPL-3.0): https://github.com/fuddlesworth/pokebw2
// Ogni mossa parte da 100 punti e vince la più alta. Il gioco toglie un punto agli attacchi più deboli, ma a parità
// di punti l'attacco migliore e una mossa di supporto escono a caso: per questo gli avversari sprecano turni.
import type { Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { devia, Script } from "./script.ts";

const C = {
  seCaso: 0, punti: 4, sePsSotto: 5, turno: 31, seUguale: 21, seDiverso: 22, danno: 34, seEfficacia: 44, clima: 47, seEffetto: 48,
  appenaEntrato: 67, salta: 76, fine: 77, seCompagno: 81,
} as const;
/** Script che valuta i danni, dentro l'archivio dell'intelligenza artificiale. */
export const VALUTA_ATTACCHI = 1;
export const DANNO_MAGGIORE = 2;
const DOPPIA = 4;
const QUADRUPLA = 5;
export const PREMIO = 2;
/** Su 256: ogni tanto l'avversario sceglie altro, come nel gioco originale, così non è prevedibile. */
export const SENZA_PREMIO = 51;

/** In origine il premio c'è solo contro una debolezza quadrupla (e il 31% delle volte manca). */
const ORIGINALE = [C.seEfficacia, 0, QUADRUPLA, 0, 0, 0, 2, 0, 0, 0, C.fine, 0];

/** L'attacco più forte contro una debolezza guadagna punti e batte le mosse di supporto; null se lo script è diverso. */
export function preferisciAttaccoMigliore(script: Byte): Byte | null {
  const pos = script.findIndex((_, i) => i % 2 === 0 && ORIGINALE.every((b, k) => script[i + k] === b));
  if (pos < 0) return null;
  const b = new Script(script.length);
  const seNumero = (comando: number, valore: number) => {
    b.comando(comando);
    b.numero(valore);
    return b.salto();
  };
  b.comando(C.danno);
  b.numero(0);
  const nonMigliore = seNumero(C.seDiverso, DANNO_MAGGIORE);
  const quadrupla = seNumero(C.seEfficacia, QUADRUPLA);
  const doppia = seNumero(C.seEfficacia, DOPPIA);
  b.comando(C.fine);
  quadrupla(b.qui);
  doppia(b.qui);
  const sorpresa = seNumero(C.seCaso, SENZA_PREMIO);
  b.comando(C.punti);
  b.numero(PREMIO);
  nonMigliore(b.qui);
  sorpresa(b.qui);
  b.comando(C.fine);
  return devia(script, pos, C.salta, b);
}

/** Script delle aperture: lo usa chi ha il bit 9 (vedi `INTELLIGENZA_APERTURE`). */
export const APERTURE = 9;
export const CHI_ATTACCA = 1;
/** Effetti delle mosse che cambiano il clima, con il numero del clima. */
export const EFFETTI_CLIMA = [[137, 1], [136, 2], [164, 3], [115, 4]] as const;
export const DISTORTOZONA = 259;
/** Riflesso, Schermoluce, Punte, Fielepunte e Levitoroccia. */
export const EFFETTI_CAMPO = [65, 35, 112, 249, 266];
/** Danzaspada, Agilità, Congiura, Granfisico, Calmamente, Dragodanza, Eledanza, Gettaguscio, Codadiluce. */
export const EFFETTI_POTENZIANTI = [50, 52, 53, 208, 211, 212, 290, 308, 321];
/** Un attacco che manda KO vale 4 punti in più: il clima viene prima, schermi e trappole dopo. */
export const PUNTI = { clima: 5, campo: 3, potenzia: 2 } as const;
/** Su 256: chi si potenzia sempre appena entra sarebbe prevedibile. */
export const NON_SI_POTENZIA = 90;
/** Con pochi PS non conviene preparare niente. */
const PS_MINIMI = 40;

/** Vero se è lo script originale, che dà punti al clima solo nel primissimo turno della lotta. */
function apertureOriginali(script: Byte): boolean {
  const v = new DataView(script.buffer, script.byteOffset, script.byteLength);
  return script.length >= 40 && v.getUint16(0, true) === C.seCompagno && v.getUint16(6, true) === C.turno &&
    EFFETTI_CLIMA.every(([effetto], i) => {
      const pos = 18 + [0, 1, 3, 2][i]! * 10;
      return pos + 6 <= script.length && v.getUint16(pos, true) === C.seEffetto && v.getUint32(pos + 2, true) === effetto;
    });
}

/**
 * Nuovo script delle aperture. Nel gioco originale vale solo per il primo Pokémon della squadra e, per una svista,
 * dà gli stessi punti a tutte le mosse. Qui vale per chiunque sia appena entrato in campo: prima il clima e la
 * Distortozona, poi schermi e trappole, poi le mosse che potenziano. Se il campo è già pronto decide lo script di base.
 */
function scriviAperture(): Byte {
  const b = new Script(0);
  const fine: ((arrivo: number) => void)[] = [];
  const se = (comando: number, ...valori: number[]) => {
    b.comando(comando);
    valori.forEach((n) => b.numero(n));
    return b.salto();
  };
  fine.push(se(C.seCompagno));
  b.comando(C.appenaEntrato);
  b.numero(CHI_ATTACCA);
  fine.push(se(C.seUguale, 0), se(C.sePsSotto, CHI_ATTACCA, PS_MINIMI));
  const climi = EFFETTI_CLIMA.map(([effetto, clima]) => ({ clima, vai: se(C.seEffetto, effetto) }));
  const forte = [se(C.seEffetto, DISTORTOZONA)];
  const campo = EFFETTI_CAMPO.map((effetto) => se(C.seEffetto, effetto));
  const potenzia = EFFETTI_POTENZIANTI.map((effetto) => se(C.seEffetto, effetto));
  b.comando(C.fine);
  for (const { clima, vai } of climi) {
    vai(b.qui);
    b.comando(C.clima);
    fine.push(se(C.seUguale, clima));
    forte.push(se(C.salta));
  }
  const premia = (arrivi: ((arrivo: number) => void)[], punti: number) => {
    arrivi.forEach((x) => x(b.qui));
    if (punti === PUNTI.potenzia) fine.push(se(C.seCaso, NON_SI_POTENZIA));
    b.comando(C.punti);
    b.numero(punti);
    b.comando(C.fine);
  };
  premia(forte, PUNTI.clima);
  premia(campo, PUNTI.campo);
  premia(potenzia, PUNTI.potenzia);
  fine.forEach((x) => x(b.qui));
  b.comando(C.fine);
  while (b.byte.length % 4 !== 0) b.ottetto(0);
  return Uint8Array.from(b.byte);
}

/** Lo script delle aperture corretto; null se quello del gioco è diverso dal previsto. */
export const miglioraAperture = (script: Byte): Byte | null => (apertureOriginali(script) ? scriviAperture() : null);

export interface EsitoIntelligenza { attaccoMigliore: boolean; aperture: boolean; ragiona: boolean }
/**
 * Corregge gli script nell'archivio e dice che cosa è riuscito a cambiare. `ragionamento`: script intero da mettere al
 * posto di quello che valuta i danni, se quello del gioco è l'originale.
 */
export function correggiIntelligenza(scelte: Narc, ragionamento: Byte | null = null): EsitoIntelligenza {
  const cambia = (quale: number, correggi: (script: Byte) => Byte | null) => {
    const nuovo = scelte.file[quale] && correggi(scelte.file[quale]);
    if (nuovo) scelte.file[quale] = nuovo;
    return Boolean(nuovo);
  };
  const attaccoMigliore = cambia(VALUTA_ATTACCHI, (script) => {
    const corretto = preferisciAttaccoMigliore(script);
    return corretto && (ragionamento ?? corretto);
  });
  return { attaccoMigliore, aperture: cambia(APERTURE, miglioraAperture), ragiona: attaccoMigliore && ragionamento !== null };
}
