// Due novità sull'esperienza in Nero, Bianco, Nero 2 e Bianco 2.
// "Condividi Esperienza" moderno: chi lotta la prende tutta, chi guarda ne prende metà. Si accende e si spegne dalle opzioni
// del gioco, al posto della voce sul salvataggio prima degli infrarossi. Esperienza anche dopo una cattura.
// La funzione che divide l'esperienza viene riscritta da zero, più corta: nello spazio che avanza stanno gli altri due pezzi.
// Si tocca il gioco solo se tutte le chiamate di quella funzione, nell'ordine, sono quelle attese.
// Che cosa fa ogni funzione e dove stanno i dati: pokebw2 (GPL-3.0) e aletheia (MIT), consultati; nessun codice copiato.
import { u16, type Byte } from "../core/binario.ts";
import { Montatore } from "../core/montatore.ts";
import { chiama, chiamateTra, modello, trovaTutti, type Chiamata } from "../core/thumb.ts";
import type { Ritocco } from "./comodita.ts";

/** Numeri dei due strumenti. */
export const CONDIVIDI_ESPERIENZA = 216;
const UOVO_FORTUNATO = 231;
const [CATTURA, LOTTA_CON_ALLENATORE, LIVELLO] = [6, 1, 15];

/** Dove stanno i dati della lotta. La differenza di livello esiste solo da Nero 2 in poi. */
const DATI = {
  partita: 4, pokemon: 8, esito: 0x14, catturato: 0x784,
  opzioni: { primi: 0x5c, seguiti: 0x74 }, differenza: 0x13c,
} as const;
/** Il bit delle opzioni che nel gioco vale "salva prima degli infrarossi": di suo è acceso. */
const BIT_OPZIONE = 9;

/**
 * Le chiamate della funzione che divide l'esperienza, una lettera per ogni funzione: la stessa lettera deve portare
 * sempre nello stesso posto. In Nero e Bianco manca la prima, che chiede i dati della lotta.
 */
const FIRMA = "SBNTDFMXHDMXHCIPXDMXGILMKVVZOJRAHAWQE";
const LETTERE_ARM = "DF";
type Nome = keyof typeof NOMI;
const NOMI = {
  base: "B", quanti: "N", tipoLotta: "T", dividi: "D", azzera: "F", membro: "M", esausto: "X", strumento: "H", affrontati: "C",
  affrontato: "I", conNumero: "P", numero: "G", giocatore: "L", scheda: "K", valore: "V", scala: "Z", suo: "O", dato: "J",
  lingua: "R", moltiplica: "A", poteri: "W", pokemon: "Q", punti: "E",
} as const;
type Funzioni = Record<Nome, Chiamata>;

export interface PuntiEsperienza {
  /** La funzione da riscrivere e lo spazio che occupa. */
  inizio: number; spazio: number; seguiti: boolean; funzioni: Funzioni;
  /** Dove si annuncia l'esperienza guadagnata, e la funzione che scrive il messaggio. */
  annuncio: number; messaggio: number;
  /** Dopo ogni mossa: la chiamata che controlla chi è andato KO, e la funzione chiamata. */
  controllo: number; controlla: number;
  /** "Qui si guadagna esperienza?", chi sta in un posto del campo, e l'esperienza per un avversario battuto. */
  permessa: number; inCampo: number; guadagna: number;
}

/** Dà un nome alle chiamate se seguono la firma, altrimenti null. */
function riconosci(chiamate: readonly Chiamata[], firma: string): Map<string, Chiamata> | null {
  if (chiamate.length < firma.length) return null;
  const note = new Map<string, Chiamata>();
  for (const [i, lettera] of [...firma].entries()) {
    const c = chiamate[i]!;
    const nota = note.get(lettera);
    if (lettera !== "." && (c.arm !== LETTERE_ARM.includes(lettera) || (nota && nota.arrivo !== c.arrivo))) return null;
    if (!nota) note.set(lettera, c);
  }
  return note;
}

/** Tutti i punti che servono; `perche` riceve il nome del primo che manca, per il rapporto di controllo. */
export function puntiEsperienza(codice: Uint8Array, perche: (motivo: string) => void = () => {}): PuntiEsperienza | null {
  const manca = (motivo: string) => { perche(motivo); return null; };
  const chieste = trovaTutti(codice, modello(`BL ${CONDIVIDI_ESPERIENZA.toString(16)} 28`));
  if (chieste.length !== 2 || chieste[1]! - chieste[0]! > 0x100) return manca(`strumento (${chieste.length})`);
  const tutte = chiamateTra(codice, 0, codice.length);
  const arrivi = new Set(tutte.filter((c) => !c.arm).map((c) => c.arrivo));
  const eFunzione = (pos: number) => arrivi.has(pos) && codice[pos + 1] === 0xb5;
  /** L'inizio della funzione che contiene quel punto, e quello della successiva. */
  const inizioDi = (pos: number) => { for (let p = pos; p >= 0 && p > pos - 0x400; p -= 2) if (eFunzione(p)) return p; return -1; };
  const chiChiama = (arrivo: number) => tutte.filter((c) => c.arrivo === arrivo && !c.arm);
  const dentro = (da: number, a: number) => chiamateTra(codice, da, a);

  const inizio = inizioDi(chieste[0]!);
  if (inizio < 0 || inizio % 4 !== 0) return manca("inizio");
  const chiamate = dentro(inizio, inizio + 0x400);
  const [conDati, senzaDati] = [riconosci(chiamate, FIRMA), riconosci(chiamate, FIRMA.slice(1))];
  const note = conDati ?? senzaDati;
  if (!note) return manca("chiamate");
  // Subito dopo c'è la funzione che adatta l'esperienza al livello: fin lì lo spazio è tutto nostro.
  const spazio = note.get("Z")!.arrivo - inizio;
  if (spazio < note.get("E")!.pos + 4 - inizio || spazio > 0x340) return manca("spazio");
  const funzioni = Object.fromEntries(Object.entries(NOMI).map(([nome, l]) => [nome, note.get(l)!])) as Funzioni;

  const [chiama1, altra] = chiChiama(inizio);
  if (!chiama1 || altra) return manca("chi divide");
  const guadagna = inizioDi(chiama1.pos);
  // La funzione che la consegna viene subito dopo: è l'ultima chiamata di quella che la calcola.
  const consegna = dentro(chiama1.pos + 4, chiama1.pos + 0x80).find((c) => !c.arm && c.arrivo > c.pos && c.arrivo - c.pos < 0x20);
  if (guadagna < 0 || !consegna) return manca("chi consegna");
  const annunci = dentro(consegna.arrivo, consegna.arrivo + 0x100);
  const [pokemon, valore, numero, messaggio, ordine, , ordine2] = annunci;
  if (!ordine2 || pokemon!.arrivo !== funzioni.pokemon.arrivo || valore!.arrivo !== funzioni.valore.arrivo
    || numero!.arrivo !== funzioni.numero.arrivo || ordine!.arrivo !== ordine2.arrivo || messaggio!.arrivo === ordine!.arrivo) return manca("annuncio");

  const chiGuadagna = chiChiama(guadagna);
  if (chiGuadagna.length !== 1) return manca("chi guadagna");
  const controlla = inizioDi(chiGuadagna[0]!.pos);
  const permessa = dentro(controlla, chiGuadagna[0]!.pos).find((c) => u16(codice, c.pos + 4) === 0x2800 && codice[c.pos + 7]! >> 1 === 0xd0 >> 1);
  if (controlla < 0 || !permessa) return manca("permesso");
  // Tra chi fa quel controllo, il giro delle mosse è l'unico che subito dopo guarda se c'è stata una cattura.
  const guardaCattura = (pos: number) => {
    for (let p = pos + 4; p < pos + 0x60; p += 2) {
      const [leggi, confronta] = [u16(codice, p), u16(codice, p + 2)];
      if (leggi >> 6 === (0x6800 | DATI.esito << 4) >> 6 && confronta === (0x2800 | (leggi & 7) << 8 | CATTURA)) return true;
    }
    return false;
  };
  const controlli = chiChiama(controlla).filter((c) => guardaCattura(c.pos));
  if (controlli.length !== 1) return manca(`giro delle mosse (${controlli.length})`);

  // Il lancio della Ball segna la cattura; prima ha cercato chi sta in campo.
  const lanci = new Set<number>();
  for (let p = 0; p + 2 <= codice.length; p += 2) {
    const scrivi = u16(codice, p);
    if (scrivi >> 6 !== (0x6000 | DATI.esito << 4) >> 6) continue;
    if (![2, 4, 6].some((d) => p >= d && u16(codice, p - d) === (0x2000 | (scrivi & 7) << 8 | CATTURA))) continue;
    const lancio = inizioDi(p);
    if (lancio < 0) continue;
    const [chi, , , campo, vivo, tipo] = dentro(lancio, p);
    if (tipo && chi!.arrivo === funzioni.numero.arrivo && vivo!.arrivo === funzioni.esausto.arrivo && tipo.arrivo === funzioni.tipoLotta.arrivo) lanci.add(campo!.arrivo);
  }
  if (lanci.size !== 1) return manca(`lancio (${lanci.size})`);
  return {
    inizio, spazio, seguiti: conDati !== null, funzioni, annuncio: messaggio!.pos, messaggio: messaggio!.arrivo,
    controllo: controlli[0]!.pos, controlla, permessa: permessa.arrivo, inCampo: [...lanci][0]!, guadagna,
  };
}

/** Posti sulla pila. */
const P = {
  lotta: 0, squadra: 4, moderna: 8, differenza: 12, quanti: 16, conStrumento: 20, inPiedi: 24, affrontati: 28, quota: 32,
  membro: 36, numero: 40, appoggio: 44, zitti: 48,
} as const;
const PILA = 52;
const [DOPPIO_E_MEZZO, STRANIERO] = [0x1800, 0x1b33];
const ESPERIENZA_MASSIMA = 100_000;
/** Ogni Pokémon della squadra ha una scheda di dodici byte: esperienza, se è aumentata da qualcosa, punti base. */
const [SCHEDA, SQUADRA] = [12, 6];
/** Due dati di un Pokémon: la lingua da cui viene, e se è un Uovo. */
const [LINGUA_D_ORIGINE, UOVO] = [12, 0x4c];

export interface VolutaEsperienza { condividi: boolean; cattura: boolean }

/** Le modifiche all'overlay della lotta, caricato a `base`. Null se il codice nuovo non ci sta. */
export function ritocchiEsperienza(p: PuntiEsperienza, base: number, { condividi, cattura }: VolutaEsperienza): Ritocco[] | null {
  const f = p.funzioni;
  const m = new Montatore(p.inizio);
  const thumb = (arrivo: number) => ({ arrivo, arm: false });
  // r4: esperienza per chi lotta; r5: scheda da riempire; r6: posto in squadra; r7: avversario battuto.
  m.daParte([4, 5, 6, 7]).parola(0xb080 | PILA >> 2);
  m.sullaPila(0, P.lotta).sullaPila(1, P.squadra).copia(7, 2).copia(5, 3).leggi(6, 0, DATI.partita);
  m.metti(0, 0).sullaPila(0, P.zitti).sullaPila(0, P.conStrumento).sullaPila(0, P.inPiedi).sullaPila(0, P.quota).sullaPila(0, P.moderna);
  if (condividi) {
    m.leggi(0, 6).leggi(0, 0, p.seguiti ? DATI.opzioni.seguiti : DATI.opzioni.primi).leggi(0, 0);
    m.sinistra(0, 0, 31 - BIT_OPZIONE).destra(0, 0, 31).sullaPila(0, P.moderna);
  }
  if (p.seguiti) m.leggi(0, 6).numero(1, DATI.differenza).parola(0x5600 | 1 << 6 | 0 << 3 | 1).sullaPila(1, P.differenza);
  m.copia(0, 7).chiama(f.base).copia(4, 0);
  // Contro un allenatore vale una volta e mezza.
  m.copia(0, 6).chiama(f.tipoLotta).confronta(0, LOTTA_CON_ALLENATORE).saltaSe("diverso", "azzera");
  m.sinistra(0, 4, 1).somma(4, 4, 0).destra(4, 4, 1);
  m.qui("azzera").copia(0, 5).metti(1, 0).metti(2, SCHEDA * SQUADRA).chiama(f.azzera);
  m.dallaPila(0, P.squadra).chiama(f.quanti).sullaPila(0, P.quanti);

  // Quanti in squadra hanno lo strumento Condividi Esperienza.
  m.metti(6, 0);
  m.qui("strumenti").dallaPila(0, P.quanti).confrontaCon(6, 0).saltaSe("maggioreUguale", "avversari");
  m.chiamaQui("prendi").confronta(0, 0).saltaSe("uguale", "senza").chiama(f.strumento).confronta(0, CONDIVIDI_ESPERIENZA).saltaSe("diverso", "senza");
  m.dallaPila(0, P.conStrumento).aggiungi(0, 1).sullaPila(0, P.conStrumento);
  m.qui("senza").aggiungi(6, 1).salta("strumenti");

  // Quanti di quelli che hanno lottato sono ancora in piedi.
  m.qui("avversari").copia(0, 7).chiama(f.affrontati).sullaPila(0, P.affrontati).metti(6, 0);
  m.qui("conta").dallaPila(0, P.affrontati).confrontaCon(6, 0).saltaSe("maggioreUguale", "parti");
  m.copia(0, 7).copia(1, 6).chiama(f.affrontato).copia(1, 0).dallaPila(0, P.lotta).leggi(0, 0, DATI.pokemon).chiama(f.conNumero);
  m.chiama(f.esausto).confronta(0, 0).saltaSe("diverso", "caduto").dallaPila(0, P.inPiedi).aggiungi(0, 1).sullaPila(0, P.inPiedi);
  m.qui("caduto").aggiungi(6, 1).salta("conta");

  // Metà a parte: con la condivisione moderna va a tutti e non si divide, altrimenti si divide tra chi ha lo strumento.
  m.qui("parti").dallaPila(2, P.moderna).dallaPila(0, P.conStrumento).parola(0x4310).confronta(0, 0).saltaSe("uguale", "resto");
  m.destra(0, 4, 1).sottrai(4, 4, 0).confronta(2, 0).saltaSe("diverso", "intera").dallaPila(1, P.conStrumento).chiama(f.dividi);
  m.qui("intera").confronta(0, 0).saltaSe("diverso", "quota").metti(0, 1);
  m.qui("quota").sullaPila(0, P.quota);
  m.qui("resto").dallaPila(0, P.moderna).confronta(0, 0).saltaSe("diverso", "piena").copia(0, 4).dallaPila(1, P.inPiedi).chiama(f.dividi).copia(4, 0);
  m.qui("piena").confronta(4, 0).saltaSe("diverso", "squadra").metti(4, 1);

  m.qui("squadra").metti(6, 0);
  m.qui("giro").dallaPila(0, P.quanti).confrontaCon(6, 0).saltaSe("minore", "membro").salta("fine");
  m.qui("membro").chiamaQui("prendi").confronta(0, 0).saltaSe("diverso", "vivo").salta("prossimo");
  m.qui("vivo").sullaPila(0, P.membro).dallaPila(1, P.moderna).confronta(1, 0).saltaSe("diverso", "metà");
  m.chiama(f.strumento).confronta(0, CONDIVIDI_ESPERIENZA).saltaSe("diverso", "chi");
  m.qui("metà").dallaPila(0, P.quota).scrivi(0, 5);
  m.qui("chi").dallaPila(0, P.membro).chiama(f.numero).sullaPila(0, P.numero).dallaPila(1, P.affrontati);
  m.qui("lottava").togli(1, 1).saltaSe("negativo", "guardava").sullaPila(1, P.appoggio).copia(0, 7).chiama(f.affrontato);
  m.dallaPila(1, P.numero).confrontaCon(0, 1).saltaSe("diverso", "altro").leggi(0, 5).somma(0, 0, 4).scrivi(0, 5);
  m.qui("altro").dallaPila(1, P.appoggio).salta("lottava");
  m.qui("guardava").leggi(0, 5).confronta(0, 0).saltaSe("diverso", "guadagna").salta("prossimo");
  m.qui("guadagna");
  if (condividi) {
    // Chi ha solo la sua metà cresce in silenzio, altrimenti dopo ogni lotta ci sarebbero cinque messaggi in più.
    m.dallaPila(1, P.moderna).confronta(1, 0).saltaSe("uguale", "livelli").dallaPila(1, P.quota).confrontaCon(0, 1).saltaSe("diverso", "livelli");
    m.metti(0, 1).dallaPila(1, P.numero).parola(0x4088).dallaPila(1, P.zitti).parola(0x4308).sullaPila(0, P.zitti);
  }
  m.qui("livelli").dallaPila(0, P.membro).metti(1, LIVELLO).chiama(f.valore).sullaPila(0, P.appoggio);
  m.copia(0, 7).metti(1, LIVELLO).chiama(f.valore).copia(3, 0);
  if (p.seguiti) m.dallaPila(0, P.differenza).confronta(0, 0).saltaSe("maggioreUguale", "adatta").sottrai(3, 3, 0);
  m.qui("adatta").dallaPila(0, P.membro).leggi(1, 5).dallaPila(2, P.appoggio).chiama(f.scala).scrivi(0, 5);
  // Chi viene da uno scambio cresce più in fretta, ancora di più se parla un'altra lingua.
  m.dallaPila(0, P.membro).chiama(f.scheda).sullaPila(0, P.appoggio);
  m.dallaPila(0, P.lotta).leggi(0, 0, DATI.partita).chiama(f.giocatore).sullaPila(0, P.numero).copia(1, 0);
  m.dallaPila(0, P.appoggio).chiama(f.suo).confronta(0, 0).saltaSe("diverso", "uovo");
  m.dallaPila(0, P.appoggio).metti(1, LINGUA_D_ORIGINE).metti(2, 0).chiama(f.dato).sullaPila(0, P.appoggio);
  m.dallaPila(0, P.numero).chiama(f.lingua).dallaPila(2, P.appoggio).numero(1, DOPPIO_E_MEZZO).confrontaCon(0, 2).saltaSe("uguale", "aumenta");
  m.numero(1, STRANIERO).qui("aumenta").chiamaQui("aumento");
  m.qui("uovo").dallaPila(0, P.membro).chiama(f.strumento).confronta(0, UOVO_FORTUNATO).saltaSe("diverso", "poteri").numero(1, DOPPIO_E_MEZZO).chiamaQui("aumento");
  m.qui("poteri").leggi(0, 5).chiama(f.poteri).numero(1, ESPERIENZA_MASSIMA).confrontaCon(0, 1).saltaSe("nonOltre", "scritta").copia(0, 1);
  m.qui("scritta").scrivi(0, 5).dallaPila(0, P.squadra).copia(1, 6).chiama(f.pokemon).copia(1, 7).copia(2, 5).chiama(f.punti);
  m.qui("prossimo").aggiungi(5, SCHEDA).aggiungi(6, 1).salta("giro");
  m.qui("fine");
  if (condividi) m.dallaPila(0, P.zitti).indirizzo(1, "zitti").scrivi(0, 1);
  m.parola(0xb000 | PILA >> 2).riprendi([4, 5, 6, 7]);

  // r0 = il Pokémon al posto r6 della squadra, oppure zero se è esausto. La pila è più avanti di otto byte.
  // Anche un Uovo ha i PS, ma non lotta: senza quel controllo salirebbe di livello prima di schiudersi.
  m.qui("prendi").daParte([4]).dallaPila(0, P.squadra + 8).copia(1, 6).chiama(f.membro).copia(4, 0).chiama(f.esausto).confronta(0, 0).saltaSe("diverso", "fuori");
  m.copia(0, 4).chiama(f.scheda).metti(1, UOVO).metti(2, 0).chiama(f.dato).confronta(0, 0).saltaSe("uguale", "bene");
  m.qui("fuori").metti(4, 0).qui("bene").copia(0, 4).riprendi([4]);
  // Moltiplica l'esperienza della scheda per r1 e segna che è aumentata.
  m.qui("aumento").daParte([4]).leggi(0, 5).chiama(f.moltiplica).scrivi(0, 5).metti(0, 1).parola(0x7000 | 4 << 6 | 5 << 3 | 0).riprendi([4]);

  if (condividi) {
    // Al posto della chiamata che scrive "ha guadagnato N punti": per chi guardava non si scrive niente.
    m.qui("annuncio").daParte([0, 4], false).numero(4, (base + p.messaggio | 1) >>> 0).parola(0x46a4);
    m.leggiQui(0, "zitti").parola(0x40d8).destra(0, 0, 1).riprendi([0, 4], false).saltaSe("riporto", "zitto").parola(0x4760);
    m.qui("zitto").parola(0x4770);
  }
  if (cattura) {
    // Al posto del controllo dopo ogni mossa: prima quello, poi l'esperienza per chi è stato catturato.
    m.qui("cattura").daParte([3, 4, 5]).copia(4, 0).chiama(thumb(p.controlla)).copia(5, 0);
    m.leggi(0, 4, DATI.esito).confronta(0, CATTURA).saltaSe("diverso", "niente").leggi(0, 4, DATI.partita).chiama(thumb(p.permessa)).confronta(0, 0).saltaSe("uguale", "niente");
    m.numero(1, DATI.catturato).parola(0x5c00 | 1 << 6 | 4 << 3 | 1).leggi(0, 4, DATI.pokemon).chiama(thumb(p.inCampo)).copia(1, 0).copia(0, 4).chiama(thumb(p.guadagna));
    m.qui("niente").copia(0, 5).riprendi([3, 4, 5]);
  }
  if (condividi) m.spazio("zitti");
  const nuovo = m.finisci();
  if (nuovo.length > p.spazio) return null;
  const intero = new Uint8Array(p.spazio) as Byte;
  intero.set(nuovo);
  return [
    [p.inizio, intero],
    ...(condividi ? [[p.annuncio, chiama(p.annuncio, p.inizio + m.posto("annuncio"))] as const] : []),
    ...(cattura ? [[p.controllo, chiama(p.controllo, p.inizio + m.posto("cattura"))] as const] : []),
  ];
}
