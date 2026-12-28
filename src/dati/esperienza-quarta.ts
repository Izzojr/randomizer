// Le due novità sull'esperienza in Diamante, Perla, Platino, HeartGold e SoulSilver.
// Condividi Esperienza moderno: chi lotta la prende tutta, gli altri in piedi ne prendono metà. Si spegne dalle opzioni del
// gioco, dalla voce sul suono. Esperienza anche dopo una cattura, appena la Ball si è chiusa.
// Due funzioni vengono riscritte da zero, più corte: quella che divide l'esperienza e quella che assegna i punti base. Nello
// spazio che avanza stanno gli altri pezzi. Si tocca il gioco solo se tutte le chiamate, nell'ordine, sono quelle attese.
// Che cosa fa ogni funzione e dove stanno i dati: progetti pret/pokediamond, pret/pokeplatinum e pret/pokeheartgold,
// consultati; nessun codice copiato.
import { scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { Montatore } from "../core/montatore.ts";
import { chiama, chiamateTra, type Chiamata } from "../core/thumb.ts";
import type { Ritocco } from "./comodita.ts";
import type { VolutaEsperienza } from "./esperienza.ts";

/** Il contesto della lotta: a quale distanza sta ogni cosa. */
const CONTESTO = {
  battuto: 0x74, guadagnata: 0x9c, condivisa: 0xa0, affrontati: 0xa4, compito: 0x178, inCampo: 0x2d40, livello: 0x2d74, scambi: 0x3108,
} as const;
const SCHEDA_IN_CAMPO = 0xc0;
/** I dati di un compito che va avanti un po' a ogni fotogramma. */
const COMPITO = { lotta: 0, contesto: 4, stato: 0x28, messaggio: 0x30, attesa: 0x34 } as const;
/** Chi gioca contro qualcun altro, nella Zona Safari, al Parco Lotta o al Parco Amici non guadagna esperienza. */
const [SENZA_ESPERIENZA, DIMOSTRAZIONE] = [0x2a4, 0x400];
const CHI_E = 0x195;
/** Dati di un Pokémon: strumento, Uovo, primo dei sei punti base; e, per la specie, il primo dei sei punti che regala. */
const [STRUMENTO, UOVO, PUNTI_BASE, PUNTI_REGALATI, ESPERIENZA_DATA] = [6, 0x4c, 13, 10, 9];
const MEMORIA_LOTTA = 5;
const [MASSIMO_PUNTI, MASSIMO_PER_STATISTICA] = [510, 255];
/** Gli strumenti che danno più punti base, nell'ordine delle statistiche: una cifra per ognuna, dalla più bassa. */
const ORDINE_STRUMENTI = 0x324105;
/** Il compito della cattura: la Ball si è chiusa, il messaggio è finito, e questa è l'attesa prima di andare avanti. */
const BALL_CHIUSA = 10;
/** Il compito dell'esperienza: dopo il messaggio e la sua attesa si passa a riempire la barra. */
const DOPO_ATTESA = 2;
/** La voce sul suono, nelle opzioni: due bit, zero se è la prima scelta. */
const VOCE_SUONO = { bit: 4, quanti: 2 } as const;

// Le chiamate di ogni funzione, una lettera per ognuna; il punto è un salto lungo dentro la stessa funzione.
const FIRME = {
  divide: "TDIRPCMGGFGSPCBVVVVI", avvia: "IAK", consegna: "LTNMGXFNN.GXGmcGGFUUsGUUGlSPEvp", punti: "aqGXXGbbbbbbFkSf", cattura: "LoeF",
} as const;
const LETTERE_ARM = "VU";

export interface PuntiEsperienzaQuarta {
  /** Le due funzioni da riscrivere e lo spazio che occupano. */
  divide: { inizio: number; spazio: number }; punti: { inizio: number; spazio: number };
  /** L'inizio di quella che avvia il compito dell'esperienza. */
  avvia: number;
  /** Nel compito dell'esperienza: "ha lottato?", il messaggio e la chiusura. */
  haLottato: number; annuncio: number; chiusura: number;
  /** Il compito della cattura, e la parola che dice al gioco dove si trova. */
  cattura: number; indirizzoCattura: number;
  funzioni: ReadonlyMap<string, Chiamata>;
  /** Numeri che cambiano da un gioco all'altro. */
  ps: number; condividi: number; primoPotenza: number; conForma: boolean; opzioni: number;
}

/** Un numero caricato in un registro qualsiasi, o confrontato con lui: conta solo il numero. */
const mette = (parola: number, n: number) => (parola & 0xf8ff) === (0x2000 | n);
const confronta = (parola: number, n: number) => (parola & 0xf8ff) === (0x2800 | n);
const aggiunge = (parola: number, n: number) => (parola & 0xf8ff) === (0x3000 | n);
const legge = (parola: number, distanza: number) => (parola & 0xffc0) === (0x6800 | distanza << 4);
const scrive = (parola: number, distanza: number) => (parola & 0xffc0) === (0x6000 | distanza << 4);

export function puntiEsperienzaQuarta(codice: Uint8Array, base: number, perche: (motivo: string) => void = () => {}): PuntiEsperienzaQuarta | null {
  const manca = (motivo: string) => { perche(motivo); return null; };
  const tutte = chiamateTra(codice, 0, codice.length);
  const note = new Map<string, Chiamata>();
  /** Le chiamate seguono la firma? Ogni lettera porta sempre nello stesso posto, anche da una funzione all'altra. */
  const segue = (chiamate: readonly Chiamata[], firma: string, da = 0): boolean => {
    const nuove = new Map(note);
    for (let i = 0; i < firma.length; i++) {
      const [c, l] = [chiamate[da + i], firma[i]!];
      if (l === "." && c && !c.arm) continue;
      if (!c || c.arm !== LETTERE_ARM.includes(l)) return false;
      const nota = nuove.get(l);
      if (nota && nota.arrivo !== c.arrivo) return false;
      if (!nota) nuove.set(l, c);
    }
    for (const [l, c] of nuove) note.set(l, c);
    return true;
  };
  const parole = (da: number, a: number) => Array.from({ length: Math.max(0, (Math.min(a, codice.length) - da) >> 1) }, (_, i) => u16(codice, da + i * 2));
  /** La funzione comincia mettendo da parte dei registri, poco prima della sua prima chiamata. */
  const inizioDi = (pos: number) => { for (let p = pos; p >= Math.max(0, pos - 0x20); p -= 2) if (codice[p + 1] === 0xb5) return p; return -1; };
  const funzione = (pos: number) => pos >= 0 && pos + 2 <= codice.length && codice[pos + 1] === 0xb5;

  // Chi divide l'esperienza.
  const trovate: number[] = [];
  for (let i = 0; i + FIRME.divide.length <= tutte.length; i++) {
    note.clear();
    if (segue(tutte, FIRME.divide, i)) trovate.push(i);
  }
  if (trovate.length !== 1) return manca(`divisione (${trovate.length})`);
  note.clear();
  const primo = trovate[0]!;
  segue(tutte, FIRME.divide, primo);
  const dopo = primo + FIRME.divide.length;
  const inizio = inizioDi(tutte[primo]!.pos);
  if (inizio < 0 || inizio % 4 !== 0 || !segue(tutte, FIRME.avvia, dopo)) return manca("chi avvia");
  const avvia = inizioDi(tutte[dopo]!.pos);
  const spazio = avvia - inizio;
  if (avvia < 0 || avvia % 4 !== 0 || spazio < 0x100 || spazio > 0x200) return manca("spazio");
  const numeri = (da: number, a: number) => Array.from({ length: (a - da) >> 2 }, (_, i) => u32(codice, da + i * 4));
  if (![CHI_E, CONTESTO.livello].every((n) => numeri(inizio, avvia).includes(n))) return manca("numeri della divisione");
  if (!parole(inizio, avvia).some((p, i, a) => mette(p, SENZA_ESPERIENZA >> 2) && a[i + 1]! >> 6 === 2)) return manca("lotte escluse");
  const terzo = tutte[primo + FIRME.divide.indexOf("G") + 1]!;
  const ps = [2, 4, 6].map((d) => u16(codice, terzo.pos - d)).find((p) => p >> 8 === 0x21);
  const conStrumento = u16(codice, note.get("S")!.pos + 4);
  if (!ps || conStrumento >> 8 !== 0x28) return manca("numeri di PS e strumento");
  note.set("O", note.get("S")!);
  note.delete("S");

  /** Una parola del codice che contiene l'indirizzo di una funzione di questo overlay; -1 se non lo è. */
  const porta = (pos: number) => { const n = u32(codice, pos) - base; return n % 2 === 1 && n > 0 && funzione(n - 1) ? n - 1 : -1; };
  const chiudeAvvio = tutte[dopo + 2]!.pos + 4;
  const consegna = [0, 4, 8, 12, 16].map((d) => porta((chiudeAvvio + 3 & ~3) + d)).find((p) => p >= 0) ?? -1;
  if (consegna < 0) return manca("compito dell'esperienza");
  const dentro = tutte.filter((c) => c.pos >= consegna && c.pos < consegna + 0x1000);
  if (!segue(dentro, FIRME.consegna)) return manca("chiamate dell'esperienza");
  const [haLottato, annuncio] = [dentro[FIRME.consegna.lastIndexOf("F")]!.pos, dentro[FIRME.consegna.length - 1]!.pos];
  const somma = parole(haLottato, haLottato + 0x40);
  if (!somma.some((p) => aggiunge(p, CONTESTO.guadagnata)) || !somma.some((p) => aggiunge(p, CONTESTO.condivisa))) return manca("somma");
  const seguito = parole(annuncio + 4, annuncio + 0x20);
  if (![COMPITO.messaggio, COMPITO.attesa].every((d) => seguito.some((p) => scrive(p, d))) || !seguito.some((p) => legge(p, COMPITO.stato))) return manca("dopo il messaggio");

  // Chi assegna i punti base sta subito dopo quel compito.
  const punti = note.get("E")!.arrivo;
  const chiuse = dentro.filter((c) => c.pos < punti);
  const [libera, chiusura] = chiuse.slice(-2);
  if (!funzione(punti) || punti % 4 !== 0 || !chiusura || !parole(libera!.pos - 16, libera!.pos).some((p) => mette(p, CONTESTO.compito >> 2))) return manca("chiusura");
  note.set("K2", chiusura);
  const suoi = tutte.filter((c) => c.pos >= punti && c.pos < punti + 0x200);
  if (!segue(suoi, FIRME.punti)) return manca("punti base");
  const ultimo = suoi[FIRME.punti.length - 1]!.pos;
  const limite = [4, 6, 8, 10, 12, 14].map((d) => ultimo + d).find((p) => p % 4 === 0 && u32(codice, p) === MASSIMO_PUNTI);
  if (limite === undefined) return manca("massimo dei punti");
  const spazioPunti = limite + 4 - punti;
  const regali = suoi.filter((c) => c.arrivo === note.get("b")!.arrivo);
  const strumenti = regali.map((c) => parole(c.pos + 4, c.pos + 12).find((p) => p >> 11 === 5)! & 0xff);
  const primoPotenza = strumenti[1]!;
  const vicini = (i: number) => primoPotenza + (ORDINE_STRUMENTI >> i * 4 & 15);
  if (!strumenti.every((n, i) => n === vicini(i))) return manca("strumenti dei punti");
  if (!parole(note.get("k")!.pos, note.get("k")!.pos + 0x20).some((p) => confronta(p, (conStrumento & 0xff) - 1))) return manca("Crescicappa");
  const memoria = parole(suoi[0]!.pos - 8, suoi[0]!.pos).find((p) => p === (0x2100 | MEMORIA_LOTTA) || p === (0x2200 | MEMORIA_LOTTA));
  if (!memoria) return manca("dati della specie");

  // Le opzioni: le legge la funzione che dà la velocità del testo.
  const opzioni = opzioniDella(parole(note.get("v")!.arrivo, note.get("v")!.arrivo + 0x40));
  if (opzioni === null) return manca("opzioni");

  // La cattura: un altro compito, riconosciuto da come comincia e dai suoi stati 9 e 10.
  const catture: { pos: number; dove: number }[] = [];
  for (let pos = 0; pos + 4 <= codice.length; pos += 4) {
    const dove = porta(pos);
    if (dove < 0 || dove === consegna) continue;
    const chiamate = tutte.filter((c) => c.pos >= dove && c.pos < dove + 0x40);
    const [a, b, c, d] = chiamate;
    if (!d || a!.arrivo !== note.get("L")!.arrivo || d.arrivo !== note.get("F")!.arrivo || b!.arm || c!.arm) continue;
    if (statiDellaCattura(codice, dove, tutte, dentro[FIRME.consegna.length]!.arrivo)) catture.push({ pos, dove });
  }
  if (catture.length !== 1) return manca(`cattura (${catture.length})`);
  return {
    divide: { inizio, spazio }, punti: { inizio: punti, spazio: spazioPunti }, avvia, haLottato, annuncio, chiusura: chiusura.pos,
    cattura: catture[0]!.dove, indirizzoCattura: catture[0]!.pos, funzioni: note,
    ps: ps & 0xff, condividi: conStrumento & 0xff, primoPotenza, conForma: memoria >> 8 === 0x22, opzioni,
  };
}

/** Dove sta il puntatore alle opzioni nei dati della lotta: l'ultima cosa letta prima di chiedere la velocità. */
function opzioniDella(parole: readonly number[]): number | null {
  const chiama = parole.findIndex((p, i) => p >> 11 === 0x1e && parole[i + 1]! >> 11 === 0x1f);
  if (chiama < 1) return null;
  const legge = parole[chiama - 1]!;
  // Vicino: una sola istruzione. Lontano: numero, spostamento e lettura.
  if (legge >> 11 === 0xd && (legge & 0x3f) === 0) return (legge >> 6 & 31) * 4;
  const r = legge >> 6 & 7;
  if (legge >> 9 !== 0x2c || (legge & 0x3f) !== 0 || chiama < 3) return null;
  const [numero, sposta] = [parole[chiama - 3]!, parole[chiama - 2]!];
  if (numero >> 8 !== (0x20 | r) || sposta >> 11 !== 0 || (sposta & 0x3f) !== (r << 3 | r)) return null;
  const dove = (numero & 0xff) << (sposta >> 6 & 31);
  return dove % 4 === 0 && dove <= 0x3fc ? dove : null;
}

/** Lo stato 9 aspetta la fine del messaggio e passa al 10, che aspetta la Ball e poi conta i fotogrammi. */
function statiDellaCattura(codice: Uint8Array, dove: number, tutte: readonly Chiamata[], finitoDiScrivere: number): boolean {
  let tabella = -1;
  for (let p = dove; p < dove + 0x70; p += 2) if (u16(codice, p) === 0x4487) { tabella = p + 2; break; }
  if (tabella < 0) return false;
  const scambi = Array.from({ length: 0x28 }, (_, i) => dove + i * 2).some((p) => {
    const parola = u16(codice, p);
    const n = (p + 4 & ~3) + (parola & 0xff) * 4;
    return parola >> 11 === 9 && n + 4 <= codice.length && u32(codice, n) === CONTESTO.scambi;
  });
  const stato = (n: number) => tabella + 2 + (u16(codice, tabella + n * 2) << 16 >> 16);
  const pezzo = (da: number) => Array.from({ length: 16 }, (_, i) => (da + i * 2 + 2 <= codice.length ? u16(codice, da + i * 2) : 0));
  const [messaggio, ball] = [pezzo(stato(BALL_CHIUSA - 1)), pezzo(stato(BALL_CHIUSA))];
  const prima = tutte.find((c) => c.pos >= stato(BALL_CHIUSA - 1));
  return scambi && prima?.arrivo === finitoDiScrivere && messaggio.some((p, i) => mette(p, BALL_CHIUSA) && scrive(messaggio[i + 1] ?? 0, COMPITO.stato))
    && ball.some((p, i) => legge(p, COMPITO.attesa) && ball[i + 1]! >> 6 === 0x79 && scrive(ball[i + 2] ?? 0, COMPITO.attesa));
}

// Istruzioni che servono solo qui: la lettera finale dei nomi dice che la distanza sta in un registro.
const [E, SINISTRA, DESTRA, CON_RIPORTO, O, PER] = [0x4000, 0x4080, 0x40c0, 0x4140, 0x4300, 0x4340];
const tra = (tipo: number, a: number, b: number) => tipo | b << 3 | a;
const conDistanza = (tipo: number, r: number, base: number, distanza: number) => tipo | distanza << 6 | base << 3 | r;
const [SCRIVI, LEGGI, LEGGI_OTTETTO] = [0x5000, 0x5800, 0x5c00];
const leggiMezza = (r: number, base: number) => 0x8800 | base << 3 | r;

/** Quattro parole che ricordano come va la spartizione; a ogni lotta il gioco ricarica il codice e tornano a zero. */
const RICORDO = { lottano: 0, piena: 4, contesto: 8, presa: 12 } as const;

/**
 * La funzione che divide l'esperienza. `lottano` dice chi prende quella piena: con la condivisione moderna solo chi ha
 * lottato, altrimenti tutti, perché ci pensa già il gioco a dare a ognuno la sua parte.
 */
function spartizione(p: PuntiEsperienzaQuarta, condividi: boolean): Montatore {
  const f = (lettera: string) => p.funzioni.get(lettera)!;
  const C = CONTESTO;
  const m = new Montatore(p.divide.inizio);
  // Il comando dello script: r7 = lotta, r5 = contesto. Se qui non si guadagna niente, lo script salta più avanti.
  m.daParte([3, 4, 5, 6, 7]).copia(7, 0).copia(5, 1).copia(0, 1).metti(1, 1).chiama(f("I")).copia(0, 5).chiama(f("R")).copia(6, 0);
  m.copia(0, 7).chiama(f("T")).copia(4, 0).copia(0, 7).leggi(1, 5, C.battuto).chiama(f("D"));
  m.numero(1, CHI_E).parola(conDistanza(LEGGI_OTTETTO, 0, 0, 1)).destra(0, 0, 1).saltaSe("senzaRiporto", "salta");
  m.numero(0, SENZA_ESPERIENZA).parola(tra(E, 4, 0)).saltaSe("diverso", "salta").chiamaQui("dividi").salta("fatto");
  m.qui("salta").copia(0, 5).copia(1, 6).chiama(f("I"));
  m.qui("fatto").metti(0, 0).riprendi([3, 4, 5, 6, 7]);

  // Sulla pila: chi è in piedi, un bit per posto in squadra, e quanti tengono Condividi Esperienza.
  m.qui("dividi").metti(2, 0).metti(3, 0).daParte([2, 3, 4, 5, 6]).metti(4, 0);
  m.qui("giro").copia(0, 7).metti(1, 0).chiama(f("P")).chiama(f("C")).confrontaCon(4, 0).saltaSe("maggioreUguale", "totale");
  m.copia(0, 7).metti(1, 0).copia(2, 4).chiama(f("M")).copia(6, 0).metti(1, p.ps).metti(2, 0).chiama(f("G")).confronta(0, 0).saltaSe("uguale", "prossimo");
  m.copia(0, 6).metti(1, UOVO).metti(2, 0).chiama(f("G")).confronta(0, 0).saltaSe("diverso", "prossimo");
  m.metti(0, 1).parola(tra(SINISTRA, 0, 4)).dallaPila(1, 0).parola(tra(O, 0, 1)).sullaPila(0, 0);
  m.copia(0, 6).metti(1, STRUMENTO).metti(2, 0).chiama(f("G")).copia(1, 0).copia(0, 5).metti(2, 1).chiama(f("O"));
  m.confronta(0, p.condividi).saltaSe("diverso", "prossimo").dallaPila(0, 4).aggiungi(0, 1).sullaPila(0, 4);
  m.qui("prossimo").aggiungi(4, 1).salta("giro");

  // Esperienza della specie per il livello, divisa per sette.
  m.qui("totale").leggi(0, 5, C.battuto).destra(4, 0, 1).sinistra(4, 4, 2).somma(4, 4, 5).aggiungi(4, C.affrontati);
  m.metti(1, SCHEDA_IN_CAMPO).parola(tra(PER, 0, 1)).numero(1, C.inCampo).somma(6, 0, 1).somma(6, 6, 5);
  m.parola(leggiMezza(0, 6)).metti(1, ESPERIENZA_DATA).chiama(f("B")).metti(1, C.livello - C.inCampo).parola(conDistanza(LEGGI_OTTETTO, 1, 6, 1));
  m.parola(tra(PER, 0, 1)).metti(1, 7).chiama(f("V")).copia(6, 0);
  m.leggi(2, 4).dallaPila(0, 0).parola(tra(E, 2, 0));
  if (condividi) {
    // La voce delle opzioni è sulla prima scelta: chi ha lottato si ricorda a parte, e poi tocca a tutti quelli in piedi.
    m.numero(1, p.opzioni).parola(conDistanza(LEGGI, 1, 7, 1), leggiMezza(1, 1)).sinistra(1, 1, 32 - VOCE_SUONO.bit - VOCE_SUONO.quanti).destra(1, 1, 32 - VOCE_SUONO.quanti);
    m.saltaSe("diverso", "classica").scrivi(0, 4).copia(4, 2).metti(3, 0).salta("condivisa").qui("classica");
  }
  // Quanti hanno lottato: almeno uno, per non dividere per zero.
  m.metti(3, 0).metti(4, 0).qui("conta").destra(2, 2, 1).parola(tra(CON_RIPORTO, 4, 3)).confronta(2, 0).saltaSe("diverso", "conta");
  m.dallaPila(1, 4).confronta(1, 0).saltaSe("uguale", "ognuno").destra(6, 6, 1).copia(0, 6).chiama(f("V")).copia(3, 0).saltaSe("diverso", "ognuno").metti(3, 1);
  m.qui("ognuno").sullaPila(3, 4).copia(0, 6).copia(1, 4).saltaSe("diverso", "parte").metti(1, 1).qui("parte").chiama(f("V")).copia(6, 0);
  m.metti(4, 0).togli(4, 1).dallaPila(3, 4);
  m.qui("condivisa").confronta(6, 0).saltaSe("diverso", "segna").metti(6, 1);
  m.qui("segna").copia(0, 5).aggiungi(0, C.guadagnata).scrivi(6, 0).scrivi(3, 0, C.condivisa - C.guadagnata);
  m.indirizzo(0, "ricordo").scrivi(4, 0, RICORDO.lottano).scrivi(6, 0, RICORDO.piena).scrivi(5, 0, RICORDO.contesto);
  m.riprendi([2, 3, 4, 5, 6]);
  return m.spazio("ricordo").parola(0, 0, 0, 0, 0, 0);
}

/** Il resto, al posto della funzione che assegna i punti base: lei, riscritta più corta, e i pezzi che si agganciano al gioco. */
function aggiunte(p: PuntiEsperienzaQuarta, base: number, dividi: number, ricordo: number, { condividi, cattura }: VolutaEsperienza): Montatore {
  const f = (lettera: string) => p.funzioni.get(lettera)!;
  const thumb = (arrivo: number) => ({ arrivo, arm: false });
  const C = CONTESTO;
  const dove = (base + ricordo) >>> 0;
  const m = new Montatore(p.punti.inizio);
  // r4: dati della specie battuta; r5: chi li riceve; r6: statistica; r7: totale. Pila: squadra, posto, effetto, forza, valore.
  m.daParte([4, 5, 6, 7]).parola(0xb080 | 5).sullaPila(0, 0).sullaPila(1, 4).copia(0, 2);
  if (p.conForma) m.copia(1, 3).metti(2, MEMORIA_LOTTA);
  else m.metti(1, MEMORIA_LOTTA);
  m.chiama(f("a")).copia(4, 0).dallaPila(0, 0).dallaPila(1, 4).chiama(f("q")).copia(5, 0);
  m.metti(1, STRUMENTO).metti(2, 0).chiama(f("G")).copia(6, 0).metti(1, 1).metti(2, MEMORIA_LOTTA).chiama(f("X")).sullaPila(0, 8);
  m.copia(0, 6).metti(1, 2).metti(2, MEMORIA_LOTTA).chiama(f("X")).sullaPila(0, 12);
  m.metti(7, 0).metti(6, 5).qui("somma").chiamaQui("valore").somma(7, 7, 0).togli(6, 1).saltaSe("positivo", "somma").metti(6, 0);
  m.qui("giro").numero(1, MASSIMO_PUNTI).confrontaCon(7, 1).saltaSe("maggioreUguale", "fine");
  m.copia(0, 4).copia(1, 6).aggiungi(1, PUNTI_REGALATI).chiama(f("b")).sullaPila(0, 16);
  // Lo strumento che spinge proprio questa statistica.
  m.numero(2, ORDINE_STRUMENTI).sinistra(3, 6, 2).parola(tra(DESTRA, 2, 3)).sinistra(2, 2, 28).destra(2, 2, 28).aggiungi(2, p.primoPotenza);
  m.dallaPila(1, 8).confrontaCon(1, 2).saltaSe("diverso", "pokerus").dallaPila(1, 12).somma(0, 0, 1).sullaPila(0, 16);
  m.qui("pokerus").dallaPila(0, 4).chiama(f("F")).copia(1, 0).dallaPila(0, 0).chiama(f("k")).dallaPila(1, 16).confronta(0, 0).saltaSe("uguale", "crescicappa").sinistra(1, 1, 1);
  m.qui("crescicappa").dallaPila(0, 8).confronta(0, p.condividi - 1).saltaSe("diverso", "massimo").sinistra(1, 1, 1);
  m.qui("massimo").numero(0, MASSIMO_PUNTI).sottrai(0, 0, 7).confrontaCon(1, 0).saltaSe("minoreUguale", "suo").copia(1, 0);
  m.qui("suo").sullaPila(1, 16).chiamaQui("valore").dallaPila(1, 16).metti(2, MASSIMO_PER_STATISTICA).sottrai(2, 2, 0).confrontaCon(1, 2).saltaSe("minoreUguale", "scrivi").copia(1, 2);
  m.qui("scrivi").somma(7, 7, 1).somma(0, 0, 1).sullaPila(0, 16).copia(0, 5).copia(1, 6).aggiungi(1, PUNTI_BASE).parola(0xaa00 | 16 >> 2).chiama(f("S"));
  m.aggiungi(6, 1).confronta(6, 6).saltaSe("minore", "giro");
  m.qui("fine").copia(0, 4).chiama(f("f")).parola(0xb000 | 5).riprendi([4, 5, 6, 7]);
  // r0 = i punti base che ha già nella statistica r6.
  m.qui("valore").daParte([3]).copia(0, 5).copia(1, 6).aggiungi(1, PUNTI_BASE).metti(2, 0).chiama(f("G")).riprendi([3]);

  if (condividi) {
    // Al posto di "il bit del posto r0": intanto prepara quanto spetta a chi sta lì.
    m.qui("quanta").metti(1, 1).parola(tra(SINISTRA, 1, 0)).numero(3, dove).leggi(2, 3, RICORDO.piena).leggi(0, 3, RICORDO.lottano).parola(tra(E, 0, 1)).saltaSe("diverso", "tutta");
    m.destra(2, 2, 1).saltaSe("diverso", "tutta").metti(2, 1);
    m.qui("tutta").leggi(3, 3, RICORDO.contesto).aggiungi(3, C.guadagnata).scrivi(2, 3).copia(0, 1).parola(0x4770);
    // Al posto del messaggio: chi guardava cresce in silenzio, e il compito passa subito alla barra.
    m.qui("annuncio").daParte([3, 4, 5]).numero(4, dove).leggi(5, 4, RICORDO.lottano).leggi(4, 2, 4).destra(4, 4, 8).aggiungi(4, 1).parola(tra(DESTRA, 5, 4)).saltaSe("senzaRiporto", "zitto");
    m.chiama(f("p")).riprendi([3, 4, 5]);
    m.qui("zitto").numero(4, dove).leggi(0, 4, RICORDO.contesto).metti(1, C.compito >> 2).sinistra(1, 1, 2).parola(conDistanza(LEGGI, 0, 0, 1)).metti(1, DOPO_ATTESA).scrivi(1, 0, COMPITO.stato).riprendi([3, 4, 5]);
  }
  if (cattura) {
    // Al posto del compito della cattura: quando sta per andare avanti fa partire quello dell'esperienza, e lo aspetta.
    m.qui("cattura").daParte([3, 4, 5, 6, 7]).copia(6, 0).copia(4, 1).numero(3, dove).leggi(0, 3, RICORDO.presa).confronta(0, 1).saltaSe("oltre", "aspetta").saltaSe("uguale", "avanti");
    m.leggi(0, 4, COMPITO.stato).confronta(0, BALL_CHIUSA).saltaSe("diverso", "avanti").leggi(0, 4, COMPITO.attesa).confronta(0, 1).saltaSe("diverso", "avanti").scrivi(0, 3, RICORDO.presa);
    m.leggi(7, 4, COMPITO.lotta).leggi(5, 4, COMPITO.contesto).copia(0, 7).chiama(f("T")).numero(1, SENZA_ESPERIENZA | DIMOSTRAZIONE).parola(tra(E, 0, 1)).saltaSe("diverso", "avanti");
    // Chi è stato preso: il secondo avversario se il primo è fuori gioco.
    m.numero(1, C.scambi).parola(conDistanza(LEGGI_OTTETTO, 1, 5, 1)).metti(0, 1).sinistra(1, 1, 30).saltaSe("positivo", "preso").metti(0, 3);
    m.qui("preso").scrivi(0, 5, C.battuto).chiama(thumb(dividi)).copia(0, 5).metti(1, 0).togli(1, 1).chiama(f("I")).copia(0, 7).copia(1, 5).chiama(thumb(p.avvia));
    m.numero(3, dove).scrivi(4, 3, RICORDO.presa).qui("aspetta").riprendi([3, 4, 5, 6, 7]);
    m.qui("avanti").copia(0, 6).copia(1, 4).chiama(thumb(p.cattura)).riprendi([3, 4, 5, 6, 7]);
    // Al posto della chiusura del compito dell'esperienza: se veniva da una cattura, le ridà il suo posto.
    m.qui("chiusura").daParte([4]).chiama(f("K2")).numero(3, dove).leggi(0, 3, RICORDO.presa).confronta(0, 1).saltaSe("nonOltre", "finito");
    m.leggi(2, 3, RICORDO.contesto).metti(1, C.compito >> 2).sinistra(1, 1, 2).parola(conDistanza(SCRIVI, 0, 2, 1)).metti(0, 1).scrivi(0, 3, RICORDO.presa).qui("finito").riprendi([4]);
  }
  return m;
}

/** Le modifiche all'overlay della lotta, caricato a `base`. Null se il codice nuovo non ci sta. */
export function ritocchiEsperienzaQuarta(p: PuntiEsperienzaQuarta, base: number, voluta: VolutaEsperienza): Ritocco[] | null {
  const primo = spartizione(p, voluta.condividi);
  const uno = primo.finisci();
  const secondo = aggiunte(p, base, p.divide.inizio + primo.posto("dividi"), p.divide.inizio + primo.posto("ricordo"), voluta);
  const due = secondo.finisci();
  if (uno.length > p.divide.spazio || due.length > p.punti.spazio) return null;
  const intero = (dati: Uint8Array, spazio: number) => { const b = new Uint8Array(spazio) as Byte; b.set(dati); return b; };
  const aggancia = (pos: number, nome: string): Ritocco => [pos, chiama(pos, p.punti.inizio + secondo.posto(nome))];
  const ritocchi: Ritocco[] = [[p.divide.inizio, intero(uno, p.divide.spazio)], [p.punti.inizio, intero(due, p.punti.spazio)]];
  if (voluta.condividi) ritocchi.push(aggancia(p.haLottato, "quanta"), aggancia(p.annuncio, "annuncio"));
  if (voluta.cattura) {
    const indirizzo = new Uint8Array(4) as Byte;
    scriviU32(indirizzo, 0, (base + p.punti.inizio + secondo.posto("cattura") | 1) >>> 0);
    ritocchi.push([p.indirizzoCattura, indirizzo], aggancia(p.chiusura, "chiusura"));
  }
  return ritocchi;
}
