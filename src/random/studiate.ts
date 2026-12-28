// Squadre di Difficile e Hardcore: ruoli, mosse, strumenti, abilità e nature scelti insieme.
// I boss si provano contro i Pokémon che si possono avere in quel momento, finché la lotta è
// difficile al punto giusto: né una passeggiata né un muro.
import { scriviU16, u16, type Byte } from "../core/binario.ts";
import { CON_MOSSE, CON_STRUMENTO, passo, postiSquadra } from "../dati/allenatori.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import type { Specie } from "../dati/specie.ts";
import type { Generazione } from "../giochi/generazioni.ts";
import type { LimitiSquadre, Tappa } from "../giochi/profili.ts";
import { evolvi, tettoForza, type Famiglie } from "./famiglie.ts";
import type { Sfidanti } from "./giocatore.ts";
import { scala } from "./livelli.ts";
import { byteMigliore } from "./natura.ts";
import type { Opzioni } from "./opzioni.ts";
import { casuale, type Casuale } from "./rng.ts";
import { combattente, LIBERO, STRUMENTI, type Campo, type Combattente, type Membro } from "./stima.ts";
import {
  abilitaMigliore, curaDaBoss, grandezza, possibiliIn, LEGGENDARI_MAGGIORI, LEGGENDARI_MINORI, mosseHardcore, scegliHardcore,
  strumentoComune, strumentoHardcore, usaMt, type Finezze, type Grado, type Regole,
} from "./strategia.ts";
import {
  comeApre, postoDiGuida, quantiSfruttano, scegliStile, scegliStruttura, sfrutta, type NomeStruttura, type Struttura,
} from "./strutture.ts";

/** Bit di intelligenza: evita mosse inutili, cerca il danno migliore, usa bene le mosse di supporto. */
export const INTELLIGENZA_PIENA = 7;
/** Bit 9: al primo turno prepara il campo o si potenzia (vedi `src/dati/intelligenza.ts`). Sta nel secondo byte. */
export const INTELLIGENZA_APERTURE = 2;
/** Quarta generazione, bit 3: al primo turno preferisce le mosse che potenziano. C'è già nel gioco, lo usa Luciano. */
const SUBITO_POTENZIAMENTI = 8;
/** Bit delle lotte in coppia: va conservato. */
export const IN_COPPIA = 0x80;
/** Scarto accettato fra il risultato stimato e quello voluto. */
const TOLLERANZA = 0.35;
const PROVE = 10;
const SCAMBI = 48;

/** Dove e quando si incontra un boss. */
export interface Appuntamento { tappa: number; finale?: Tappa["finale"]; lega?: boolean; culmine?: boolean; comeTappa?: number }
export interface Mondo {
  o: Opzioni;
  regole: Regole;
  specie: readonly Specie[];
  pool: readonly Specie[];
  leggendari: readonly Specie[];
  famiglie: Famiglie;
  mosse: DatiMosse;
  limiti: LimitiSquadre;
  sfidanti: Sfidanti | null;
  appuntamenti: ReadonlyMap<number, Appuntamento>;
  /** Strategie già uscite in questa partita. */
  usate: Map<NomeStruttura, number>;
  /** Vero se gli avversari sanno preparare il campo con una mossa. */
  aperture: boolean;
  generazione: Generazione;
}
export interface MemoriaRivale {
  caso: Casuale;
  /** Famiglia del Pokémon originale (o -1, -2… per quelli in più) -> specie che ne ha preso il posto. */
  scelte: Map<number, number>;
}
interface Posto { livello: number; originale: number; aggiunta: number }
type Schierato = Membro & { byte: number; posto: number };

export interface Studiata {
  scheda: Byte;
  squadra: Byte;
  aggiunti: number;
  livelliCambiati: number;
  /** Risultato previsto (vedi `esitoLotta`), solo per i boss. */
  stima?: number;
  strategia?: NomeStruttura;
}

/** L'Evolcondensa esiste solo dalla quinta generazione. */
const conEvolcondensa = (m: Mondo) => m.generazione.ultimoStrumento >= STRUMENTI.evolcondensa;

export function squadraStudiata(
  m: Mondo, id: number, scheda: Byte, squadra: Byte, tipo: number | null, memoria: MemoriaRivale | undefined,
  quantiInPiu: number | null,
): Studiata {
  const { o, regole, limiti } = m;
  const caso = memoria?.caso ?? casuale(o.seme, `lotte/${id}`);
  const posizioni = postiSquadra(scheda, squadra);
  const livelli = posizioni.map((pos) => squadra[pos + 2]!);
  const alto = Math.max(...livelli);
  const boss = limiti.boss.includes(id);
  const grado: Grado = boss ? "boss" : memoria ? "rivale"
    // Nel primissimo percorso chi gioca ha uno o due Pokémon: nessun allenatore scelto.
    : alto > 5 && casuale(o.seme, `grado/${id}`).numero() < regole.scelti ? "scelto" : "normale";

  const quanti = quantiInPiu ??
    Math.max(0, Math.min(limiti.insieme.includes(id) ? 3 : 6, grandezza(regole, grado, alto)) - posizioni.length);
  const posti: Posto[] = posizioni.map((pos, i) => ({ livello: livelli[i]!, originale: u16(squadra, pos + 4), aggiunta: 0 }));
  // I Pokémon in più entrano prima dell'ultimo, che di solito è il più forte.
  const [basso, tetto] = [Math.min(alto - 1, ...livelli), Math.max(1, alto - 1)];
  // Dalla versione 6 i compagni del rivale, all'inizio, hanno livelli a scalare: tre Pokémon alla pari sarebbero troppi.
  const aScalare = o.versione >= 6 && grado === "rivale" && alto < LIVELLO_RIVALE_PIENO;
  posti.splice(-1, 0, ...Array.from({ length: quanti }, (_, k) => ({
    livello: aScalare ? Math.max(1, alto - quanti - 1 + k)
      : Math.max(1, basso) + Math.floor(caso.numero() * (tetto - Math.max(1, basso) + 1)),
    originale: caso.scegli(posizioni.map((pos) => u16(squadra, pos + 4))), aggiunta: k + 1,
  })));
  const finali = posti.map((p) => regole.curva(scala(boss && regole.compagniVicini ? Math.max(p.livello, alto - 2) : p.livello, o.livelli)));

  // Nelle lotte con più allenatori ognuno usa pochi Pokémon: niente strategie di squadra.
  const estrazione = casuale(o.seme, `strategia/${id}`);
  const strategia = (esclusa: Struttura | null) => (limiti.insieme.includes(id) ? null : scegliStruttura(
    { grado, livello: Math.max(...finali), tipo, quanti: posti.length, esclusa, evolcondensa: conEvolcondensa(m) }, m.pool, m.famiglie, m.mosse, estrazione, m.usate, m.aperture,
  ));
  const dove = m.appuntamenti.get(id);
  const cureIniziali = grado !== "boss" ? 0 : dove?.culmine && dove.lega ? regole.cureCampione : dove?.lega ? regole.cureLega : regole.cure;
  const stile = scegliStile(estrazione);
  const prepara = (struttura: Struttura | null): Preparata & { struttura: Struttura | null } => {
    const ruoli = struttura?.ruolo ?? stile;
    const schiera = (qualita: number) => arma(
      m, id, scheda[1]!, scegliSquadra(m, id, posti, finali, grado, tipo, memoria, caso, qualita, struttura), finali, grado, struttura, ruoli,
    );
    if (!boss || !m.sfidanti) return { struttura, scelta: schiera(1), cure: cureIniziali, scarto: 0 };
    return { struttura, ...regola(m, id, scheda[1]!, posti, finali, tipo, caso, cureIniziali, schiera, struttura, ruoli) };
  };
  let pronta = prepara(strategia(null));
  if (pronta.struttura && pronta.scarto > TROPPO_LONTANA) {
    // Con questi Pokémon la strategia non rende: se ne prova un'altra.
    const altra = strategia(pronta.struttura);
    const seconda = altra && prepara(altra);
    if (seconda && seconda.scarto < pronta.scarto) pronta = seconda;
  }
  const { struttura, scelta, stima, cure } = pronta;
  if (struttura && boss) m.usate.set(struttura.nome, (m.usate.get(struttura.nome) ?? 0) + 1);

  const lungo = passo(CON_STRUMENTO | CON_MOSSE);
  const nuova = new Uint8Array(lungo * scelta.length);
  scelta.forEach((x, i) => {
    const inizio = i * lungo;
    nuova[inizio] = x.byte;
    nuova[inizio + 1] = x.posto << 4; // il sesso richiesto valeva per la specie di prima
    nuova[inizio + 2] = x.livello;
    scriviU16(nuova, inizio + 4, x.specie);
    scriviU16(nuova, inizio + 8, x.strumento);
    x.mosse.forEach((mossa, k) => scriviU16(nuova, inizio + 10 + k * 2, mossa));
  });
  const nuovaScheda = scheda.slice();
  nuovaScheda[0] = scheda[0]! | CON_MOSSE | CON_STRUMENTO;
  nuovaScheda[3] = scelta.length;
  nuovaScheda[12] = (scheda[12]! & IN_COPPIA) | INTELLIGENZA_PIENA;
  if (struttura && m.aperture) nuovaScheda[13] = scheda[13]! | INTELLIGENZA_APERTURE;
  // Se lo script delle aperture non si può correggere, resta quello del gioco: vale solo per il primo Pokémon.
  if (m.generazione.numero === 4 && !m.aperture && struttura?.nome === "potenziamento") nuovaScheda[12]! |= SUBITO_POTENZIAMENTI;
  if (m.generazione.premioInScheda) nuovaScheda[17] = Math.min(255, Math.round(scheda[17]! * regole.premio));
  if (boss) for (let k = 0; k < 4; k++) scriviU16(nuovaScheda, 4 + k * 2, k < cure ? curaDaBoss(Math.max(...finali)) : 0);
  return {
    scheda: nuovaScheda, squadra: nuova, aggiunti: quanti,
    livelliCambiati: posti.filter((p, i) => p.livello !== finali[i]).length, ...(stima === undefined ? {} : { stima }),
    ...(struttura ? { strategia: struttura.nome } : {}),
  };
}

/** Quanti Pokémon coprono le debolezze degli altri, nelle squadre a tema. */
const coperture = (quanti: number, superquattro: boolean) => (quanti >= 6 ? (superquattro ? 3 : 2) : quanti >= 4 ? 1 : 0);

function scegliUno(
  m: Mondo, id: number, i: number, quanti: number, livello: number, grado: Grado, tipo: number | null,
  usati: ReadonlySet<number>, tipiUsati: ReadonlySet<number>, caso: Casuale, qualita: number, tra: readonly Specie[],
  struttura: Struttura | null,
): number {
  // Se chi guida la squadra è di un altro tipo, c'è un posto in meno per chi copre le debolezze.
  const fuori = struttura && tipo !== null && i > 0 && [...usati].some((s) => comeApre(struttura, m.specie[s]!, livello, m.mosse) !== null &&
    !m.specie[s]!.tipi.includes(tipo)) ? 1 : 0;
  const dove = m.appuntamenti.get(id);
  const finale = grado === "boss" && m.regole.leggendariNelFinale ? dove?.finale : undefined;
  const ricerca = {
    grado, livello, tipo, usati, tipiUsati, qualita, campo: struttura?.campo ?? LIBERO,
    evolcondensa: conEvolcondensa(m),
    copre: grado === "boss" && tipo !== null && i >= 1 && i <= coperture(quanti, finale === "compagno") - fuori,
  };
  // Nel finale un solo leggendario: l'ultimo Pokémon di Ghecis e del Campione, uno dei compagni per gli altri.
  if (finale && m.o.leggendari !== "no" &&
    i === (finale === "asso" ? quanti - 1 : quanti - 2)) {
    const leggendario = finale === "asso" ? LEGGENDARI_MAGGIORI : LEGGENDARI_MINORI;
    const adatti = m.leggendari.filter((s) => s.forza <= leggendario && (tipo === null || s.tipi.includes(tipo)));
    if (adatti.length > 0) return scegliHardcore({ ...ricerca, leggendario }, adatti, m.famiglie, caso, m.mosse, m.regole);
  }
  if (struttura && postoDiGuida(struttura, i)) {
    const guide = possibiliIn(ricerca, tra, m.famiglie).filter((s) => !usati.has(s.id));
    const conAbilita = guide.filter((s) => comeApre(struttura, s, livello, m.mosse) === "abilita");
    const conMossa = m.aperture ? guide.filter((s) => comeApre(struttura, s, livello, m.mosse) === "mossa") : [];
    // Con l'abilità il clima non finisce mai: si preferisce, ma non sempre.
    const scelte = conAbilita.length > 0 && (conMossa.length === 0 || caso.numero() < CLIMA_PERMANENTE) ? conAbilita : conMossa;
    const delTipo = scelte.filter((s) => tipo === null || s.tipi.includes(tipo));
    const daUsare = delTipo.length > 0 ? delTipo : quanti >= 5 ? scelte : [];
    if (daUsare.length > 0) return scegliHardcore({ ...ricerca, tipo: delTipo.length > 0 ? tipo : null, copre: false }, daUsare, m.famiglie, caso, m.mosse, m.regole);
  } else if (struttura && i >= quanti - quantiSfruttano(quanti)) {
    const adatti = tra.filter((s) => (tipo === null || s.tipi.includes(tipo)) && sfrutta(struttura, s, livello, m.mosse));
    if (possibiliIn(ricerca, adatti, m.famiglie).some((s) => !usati.has(s.id))) return scegliHardcore(ricerca, adatti, m.famiglie, caso, m.mosse, m.regole);
  }
  return scegliHardcore(ricerca, tra, m.famiglie, caso, m.mosse, m.regole);
}
/** Quante volte chi porta il clima con l'abilità passa davanti a chi usa una mossa. */
const CLIMA_PERMANENTE = 0.6;

function scegliSquadra(
  m: Mondo, id: number, posti: readonly Posto[], livelli: readonly number[], grado: Grado, tipo: number | null,
  memoria: MemoriaRivale | undefined, caso: Casuale, qualita: number, struttura: Struttura | null,
): number[] {
  const { famiglie, specie } = m;
  const quanti = posti.filter((p) => p.aggiunta > 0).length;
  // Se qui non c'è posto per un Pokémon in più del rivale, sostituisce il primo compagno nuovo.
  const inAttesa = memoria ? [...memoria.scelte.keys()].filter((chiave) => chiave < 0 && -chiave > quanti) : [];
  const usati = new Set<number>();
  const tipiUsati = new Set<number>();
  return posti.map((p, i) => {
    const livello = livelli[i]!;
    const trova = (tra = m.pool) => scegliUno(m, id, i, posti.length, livello, grado, tipo, usati, tipiUsati, caso, qualita, tra, struttura);
    let scelta: number;
    if (memoria) {
      const chiave = p.aggiunta ? -p.aggiunta : famiglie.famiglia[p.originale]!;
      if (!memoria.scelte.has(chiave) && inAttesa.length > 0) {
        const vecchia = inAttesa.shift()!;
        memoria.scelte.set(chiave, memoria.scelte.get(vecchia)!);
        memoria.scelte.delete(vecchia);
      }
      const tenuto = memoria.scelte.get(chiave);
      if (tenuto !== undefined) scelta = evolvi(tenuto, livello, specie, caso);
      else {
        // Resterà con lui fino alla fine: deve poter diventare forte almeno quanto l'originale.
        const prese = new Set([...memoria.scelte.values()].map((s) => famiglie.famiglia[s]));
        const libere = m.pool.filter((s) => !prese.has(famiglie.famiglia[s.id]));
        const voluta = famiglie.forzaFinale[p.originale]!;
        const durature = libere.filter((s) => famiglie.forzaFinale[s.id]! >= voluta * 0.95 &&
          famiglie.livelloMinimo[s.id]! <= livello && s.forza <= tettoForza(livello));
        scelta = trova(durature.length > 0 ? durature : libere);
      }
      memoria.scelte.set(chiave, scelta);
    } else scelta = trova();
    usati.add(scelta);
    for (const t of specie[scelta]!.tipi) tipiUsati.add(t);
    return scelta;
  });
}

/** Mosse, strumenti, abilità, valori e natura per tutta la squadra. */
function arma(
  m: Mondo, id: number, classe: number, scelti: readonly number[], livelli: readonly number[], grado: Grado, struttura: Struttura | null,
  ruoli: Struttura["ruolo"],
): Schierato[] {
  const strumenti = new Set<number>();
  const ultimo = scelti.length - 1;
  const [inizio, normali, forti] = m.regole.valori;
  const valoriBoss = m.appuntamenti.get(id)?.culmine ? null : m.regole.valoriBoss;
  const mosseDi = new Map<number, readonly number[]>();
  return scelti.map((numero, i) => {
    const s = m.specie[numero]!;
    const livello = livelli[i]!;
    const campo = struttura?.campo ?? LIBERO;
    const { posto, numero: abilita } = abilitaMigliore(s, campo.clima);
    let voluto = ruoli(i, ultimo);
    // Chi porta il clima solo entrando in lotta non spreca un turno.
    if (voluto === "apertura" && struttura!.abilita === abilita) voluto = "disturbo";
    const { mosse, ruolo } = mosseHardcore(s, livello, m.mosse, voluto, usaMt(livello), {
      campo, apre: struttura?.apre ?? [], finezze: finezzeDi(m, id, i, ultimo, livello), gemello: mosseDi.get(numero) ?? [],
    });
    mosseDi.set(numero, mosse);
    const prima = m.mosse.mossa(mosse[0] ?? 0);
    const strumento = grado === "normale"
      ? strumentoComune(s, livello, prima, i === ultimo, strumenti, casuale(m.o.seme, `strumento/${id}/${i}`))
      : strumentoHardcore(
        s, livello, ruolo, i === ultimo ? "ultimo" : i === 0 ? "primo" : "mezzo", prima.tipo, strumenti, struttura?.strumento,
        m.generazione.ultimoStrumento,
      );
    let byte = grado === "boss" ? valoriBoss ?? 255 : grado === "normale" ? (livello < 13 ? inizio : normali) : forti;
    let natura: number[] | undefined;
    if (grado === "boss" && valoriBoss === null) ({ byte, natura } = byteMigliore(pesiNatura(m.mosse, mosse, campo.distorta), livello, numero, id, classe, m.generazione.natura));
    return {
      specie: numero, livello, mosse, strumento, abilita, posto, byte,
      valori: Math.floor(byte * 31 / 255), allenamento: 0, ...(natura ? { natura } : {}),
    };
  });
}

/** Da questo livello gli avversari hanno abbastanza compagni e mosse per giocare d'astuzia. */
const LIVELLO_FINEZZE = 16;
/** Ogni tanto, non sempre: chi ha un perno lo usa con i compagni, l'ultimo invece chiude la lotta. */
function finezzeDi(m: Mondo, id: number, i: number, ultimo: number, livello: number): Finezze {
  if (m.o.versione < 3 || livello < LIVELLO_FINEZZE) return "";
  const x = casuale(m.o.seme, `finezze/${id}/${i}`).numero();
  return i < ultimo && x < CON_PERNO ? "perno" : x < CON_PERNO + CON_ANTICIPO ? "anticipo" : "";
}
const CON_PERNO = 0.45;
const CON_ANTICIPO = 0.4;

/** Quanto conta ogni statistica: prima il danno che fa, poi la velocità, poi la resistenza. */
function pesiNatura(dati: DatiMosse, mosse: readonly number[], lenta = false): number[] {
  const attacchi = mosse.map((x) => dati.mossa(x)).filter((x) => x.categoria > 0 && x.potenza > 0);
  const fisici = attacchi.length === 0 ? 0 : attacchi.filter((x) => x.categoria === 1).length / attacchi.length;
  return [fisici * 2, 0.5, lenta ? -1.2 : 1.2, (1 - fisici) * 2, 0.5];
}

/** Che cosa trova sul campo chi gioca, contro ognuno dei Pokémon della squadra. */
function campiDi(struttura: Struttura | null, squadra: readonly Schierato[]): Campo[] {
  if (!struttura || struttura.apre.length === 0) return squadra.map(() => struttura?.campo ?? LIBERO);
  let resta = 0;
  return squadra.map((x) => {
    if (struttura.abilita === x.abilita) resta = Infinity;
    else if (struttura.apre.some((mossa) => x.mosse.includes(mossa))) resta = Math.max(resta, struttura.dura);
    return resta-- > 0 ? struttura.campo : LIBERO;
  });
}

interface Preparata {
  scelta: Schierato[];
  cure: number;
  stima?: number;
  /** Quanto la difficoltà è lontana da quella voluta. */
  scarto: number;
}
/** Da questo livello originale i compagni del rivale sono alla pari con gli altri. */
const LIVELLO_RIVALE_PIENO = 12;
/** Quante coppie di Pokémon uguali può avere un boss, se del suo tipo ce ne sono pochi. */
const COPPIE_UGUALI = 2;
/** Oltre questo scarto vale la pena di provare un'altra strategia. */
const TROPPO_LONTANA = 0.6;

/** Cambia la squadra del boss finché la lotta è difficile quanto voluto. */
function regola(
  m: Mondo, id: number, classe: number, posti: readonly Posto[], livelli: readonly number[], tipo: number | null,
  caso: Casuale, cure: number, schiera: (qualita: number) => Schierato[], struttura: Struttura | null,
  ruoli: Struttura["ruolo"],
): Preparata {
  const { regole } = m;
  const dove = m.appuntamenti.get(id);
  const tappa = dove?.tappa ?? regole.obiettivi.length - 1;
  const voluto = dove?.lega && dove.finale ? regole.obiettiviLega[dove.finale]
    : regole.obiettivi[Math.min(dove?.comeTappa ?? tappa, regole.obiettivi.length - 1)]!;
  const valuta = m.sfidanti!(tappa, Math.max(...livelli) - (regole.stile === "comune" ? 1 : 0), regole.stile);
  // Lo stesso Pokémon con lo stesso corredo torna in molte prove: si prepara una volta sola.
  const pronti = new Map<string, Combattente>();
  const pronto = (x: Schierato, campo: Campo) => {
    const chiave = [x.specie, x.livello, x.strumento, x.abilita, x.byte, campo === LIBERO, x.natura, x.mosse].join("/");
    let c = pronti.get(chiave);
    if (!c) pronti.set(chiave, c = combattente(x, m.specie, m.mosse, campo));
    return c;
  };
  const stimaDi = (squadra: readonly Schierato[], c = cure) => {
    const campi = campiDi(struttura, squadra);
    return valuta(squadra.map((x, i) => pronto(x, campi[i]!)), c, campi) + (struttura?.correzione ?? 0);
  };
  const scarto = (x: number) => Math.abs(x - voluto);

  // Prima si cerca la qualità giusta, avvicinandosi un po' alla volta.
  let qualita = 0.4 + caso.numero() * 0.4;
  let scelta = schiera(qualita);
  let stima = stimaDi(scelta);
  for (let n = 1; n < PROVE && scarto(stima) > TOLLERANZA; n++) {
    qualita = Math.min(1, Math.max(0, qualita + (stima > voluto ? 0.25 : -0.25) / (1 + n / 4)));
    const altra = schiera(qualita);
    const x = stimaDi(altra);
    if (scarto(x) < scarto(stima)) [scelta, stima] = [altra, x];
  }
  // Poi si cambia un Pokémon per volta, tenendo solo i cambi che avvicinano al risultato voluto.
  for (let n = 0; n < SCAMBI && scarto(stima) > TOLLERANZA; n++) {
    const i = Math.floor(caso.numero() * scelta.length);
    const altri = scelta.filter((_, k) => k !== i);
    const usati = new Set([...altri.map((x) => x.specie), scelta[i]!.specie]);
    const tipiUsati = new Set(altri.flatMap((x) => m.specie[x.specie]!.tipi));
    const nuovo = scegliUno(m, id, i, posti.length, livelli[i]!, "boss", tipo, usati, tipiUsati, caso,
      stima > voluto ? 0.3 + caso.numero() * 0.7 : 0, m.pool, struttura);
    const altra = arma(m, id, classe, scelta.map((x, k) => (k === i ? nuovo : x.specie)), livelli, "boss", struttura, ruoli);
    const x = stimaDi(altra);
    if (scarto(x) < scarto(stima)) [scelta, stima] = [altra, x];
  }
  // Se è ancora troppo dura, il boss rinuncia alle cure.
  while (cure > 0 && stima < voluto - TOLLERANZA) {
    cure--;
    stima = stimaDi(scelta, cure);
  }
  // Di alcuni tipi i Pokémon forti sono pochi: dalla versione 6, se non bastano, chi ha un tema può averne due uguali con
  // mosse e strumenti diversi. Così la palestra tiene il suo tipo e la forza voluta.
  if (m.o.versione >= 6 && tipo !== null) {
    for (let n = 0; n < SCAMBI && stima > voluto + TOLLERANZA; n++) {
      const i = Math.floor(caso.numero() * scelta.length);
      const altri = scelta.filter((_, k) => k !== i).map((x) => x.specie);
      const ripetuti = altri.filter((s, k) => altri.indexOf(s) !== k);
      const unici = ripetuti.length < COPPIE_UGUALI
        ? altri.filter((s) => ripetuti.includes(s) || !m.specie[s]!.tipi.includes(tipo)) : altri;
      const usati = new Set([...unici, scelta[i]!.specie]);
      const nuovo = scegliUno(m, id, i, posti.length, livelli[i]!, "boss", tipo, usati, new Set(), caso, 1, m.pool, struttura);
      const altra = arma(m, id, classe, scelta.map((x, k) => (k === i ? nuovo : x.specie)), livelli, "boss", struttura, ruoli);
      if (altra.some((x) => x.mosse.length < Math.min(4, scelta[i]!.mosse.length))) continue;
      const x = stimaDi(altra);
      if (scarto(x) < scarto(stima)) [scelta, stima] = [altra, x];
    }
  }
  // Se è ancora troppo facile, dalla versione 6 la Hardcore gli dà una cura in più.
  if (m.o.versione >= 6 && m.o.lotte === 4 && !dove?.lega && cure === regole.cure && stima > voluto + TOLLERANZA) {
    const conUna = stimaDi(scelta, cure + 1);
    if (scarto(conUna) < scarto(stima)) [cure, stima] = [cure + 1, conUna];
  }
  return { scelta, stima, cure, scarto: scarto(stima) };
}
