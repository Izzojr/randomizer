// Un codice della lotta inventato, con una funzione che decide i cambi scritta da noi: fa le stesse chiamate di quella del
// gioco, con gli stessi valori, ma registri, distanze e ordine dei conti si possono cambiare. Le funzioni chiamate sono vuote.
import { scriviU16, type Byte } from "../src/core/binario.ts";
import { Montatore } from "../src/core/montatore.ts";

export const DATI = { caso: 0xfc, squadra: 0x120, inCampo: 0x124, lotta: 0 };
const NOMI = ["colpisceForte", "statistica", "colpoPreso", "quanti", "stile", "inCampo", "prenotato", "compagno", "tipi", "efficacia", "altra"] as const;
export interface CambiFinti { codice: Byte; posti: Record<string, number>; conto: number; spazio: number }

/** `io`, `mio`: registri che tengono chi comanda e il suo Pokémon; `pilaSuo`: chi c'è davanti sta sulla pila e non in un registro. */
export function cambiFinti({ io = 5, mio = 4, pilaSuo = false, dati = DATI, statistiche = 7, potenziato = 4, lunga = 0x20c, distanzaCaso = 0 } = {}): CambiFinti {
  const codice = new Uint8Array(0x24000) as Byte;
  for (let i = 0, n = 777; i < codice.length; i += 2) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    scriviU16(codice, i, 0x1800 | n >>> 20 & 0x7ff);
  }
  const posti: Record<string, number> = { cambi: 0x4000 };
  NOMI.forEach((nome, i) => {
    posti[nome] = 0x200 + i * 16;
    scriviU16(codice, posti[nome], 0xb510);
    scriviU16(codice, posti[nome] + 2, 0xbd10);
  });
  const f = (nome: typeof NOMI[number]) => ({ arrivo: posti[nome]!, arm: false });
  const m = new Montatore(posti["cambi"]!);
  const [i, conta] = [6, 7];
  const PILA = { posto: 0, suo: 4, colpo: 8, quanti: 16, tipi: 20 };
  const dato = (r: number, n: number, byte = false) => {
    if (n <= (byte ? 31 : 124)) return m.parola((byte ? 0x7800 : 0x6800) | (byte ? n : n >> 2) << 6 | io << 3 | r);
    // Le distanze lunghe si costruiscono in due passi, come fa il compilatore, oppure si leggono da un numero in fondo.
    if (n % 16 === 0) m.metti(r, n >> 4).sinistra(r, r, 4); else m.numero(r, n);
    return m.parola((byte ? 0x5c00 : 0x5800) | r << 6 | io << 3 | r);
  };
  const suo = (r: number) => (pilaSuo ? m.dallaPila(r, PILA.suo) : m.parola(0x4640 | r | 8 << 3 & 0x78));
  const aCaso = (dado: number) => {
    m.numero(0, dati.caso).somma(0, io, 0);
    for (const k of [2, 3, 0, 1, 4, 5]) m.leggi(1, 0, k * 4 + distanzaCaso);
    m.leggi(0, 0, 4).metti(1, dado).chiama(f("altra"));
  };
  m.daParte([4, 5, 6, 7]).parola(0xb080 | 24 >> 2);
  // Prima si mettono al sicuro i valori ricevuti, in un ordine qualunque.
  m.sullaPila(3, PILA.posto);
  if (pilaSuo) m.sullaPila(2, PILA.suo); else m.parola(0x4680 | 2 << 3);
  if (io === 1) throw new Error("Registro occupato.");
  m.copia(mio, 1).copia(io, 0);
  m.copia(0, io).copia(1, mio);
  suo(2);
  m.metti(3, 4).chiama(f("colpisceForte")).confronta(0, 0).saltaSe("uguale", "avanti");
  aCaso(10);
  m.confronta(0, 0).saltaSe("uguale", "avanti").salta("no");
  m.qui("avanti").metti(i, 1).metti(conta, 0);
  m.qui("somma").copia(0, mio).copia(1, i);
  const conto = posti["cambi"]! + m.lunghezza;
  m.chiama(f("statistica")).somma(conta, conta, 0).aggiungi(i, 1).confronta(i, statistiche).saltaSe("nonOltre", "somma");
  m.confronta(conta, potenziato).saltaSe("senzaRiporto", "colpito").salta("no");
  m.qui("colpito").copia(0, mio).metti(1, 1).metti(2, 0).parola(0xa800 | 3 << 8 | PILA.colpo >> 2).chiama(f("colpoPreso")).confronta(0, 0).saltaSe("diverso", "squadra").salta("no");
  m.qui("squadra");
  dato(0, dati.squadra);
  m.chiama(f("quanti")).sullaPila(0, PILA.quanti);
  dato(0, dati.lotta);
  m.chiama(f("stile"));
  dato(1, dati.inCampo, true);
  m.chiama(f("inCampo")).copia(i, 0);
  m.qui("giro").dallaPila(0, PILA.quanti).confrontaCon(i, 0).saltaSe("senzaRiporto", "ancora").salta("no");
  m.qui("ancora").copia(0, io).sinistra(1, i, 24).destra(1, 1, 24).chiama(f("prenotato")).confronta(0, 0).saltaSe("diverso", "prossimo");
  dato(0, dati.squadra);
  m.sinistra(1, i, 24).destra(1, 1, 24).chiama(f("compagno")).copia(conta, 0);
  m.copia(0, io).copia(1, conta);
  suo(2);
  m.metti(3, 4).chiama(f("colpisceForte")).confronta(0, 0).saltaSe("uguale", "prossimo");
  m.copia(0, conta).chiama(f("tipi")).copia(1, 0).parola(0xa800 | PILA.colpo >> 2).parola(0x7800 | 4 << 6).chiama(f("efficacia"));
  m.confronta(0, 3).saltaSe("maggioreUguale", "prossimo");
  aCaso(3);
  m.confronta(0, 0).saltaSe("diverso", "prossimo");
  m.dallaPila(0, PILA.posto).parola(0x7000 | i).metti(0, 1).salta("fine");
  m.qui("prossimo").aggiungi(i, 1).salta("giro");
  m.qui("no").metti(0, 0);
  m.qui("fine").parola(0xb000 | 24 >> 2).riprendi([4, 5, 6, 7]);
  const scritta = m.finisci();
  if (scritta.length > lunga) throw new Error(`La funzione finta è di ${scritta.length} byte.`);
  codice.fill(0, posti["cambi"], posti["cambi"]! + lunga);
  codice.set(scritta, posti["cambi"]);
  // La funzione che viene dopo, e chi le chiama tutte e due.
  const dopo = posti["cambi"]! + lunga;
  scriviU16(codice, dopo, 0xb510);
  scriviU16(codice, dopo + 2, 0xbd10);
  const chi = new Montatore(0x5000).daParte([4]).chiama({ arrivo: posti["cambi"]!, arm: false }).chiama({ arrivo: dopo, arm: false }).riprendi([4]).finisci();
  codice.set(chi, 0x5000);
  return { codice, posti, conto, spazio: lunga };
}

export const DATI_QUARTA = { colpo: 0x3064, daChi: 0x306c, potenza: 0x3e1, scelto: 0x219c, prossimo: 0x21a4 };
const NOMI_QUARTA = ["stile", "compagno", "quanti", "pokemon", "tipoMossa", "abilita", "strumento", "efficacia", "tipoVariabile", "effetto", "datoInCampo", "caso", "forte", "potenziato"] as const;
/** Lo stesso per la quarta generazione: la funzione viene chiamata due volte, con 8 e poi con 4, da quella che decide i cambi. */
export function cambiFintiQuarta({ dati = DATI_QUARTA, tipoInCampo = 27, uovoStrano = false, corta = false } = {}): CambiFinti {
  const codice = new Uint8Array(0x8000) as Byte;
  const posti: Record<string, number> = { forte: 0x3000, cambi: 0x4000, decide: 0x4800, valore: 0x7000 };
  const vuota = (nome: string, pos: number) => {
    posti[nome] = pos;
    scriviU16(codice, pos, 0xb510);
    scriviU16(codice, pos + 2, 0xbd10);
  };
  NOMI_QUARTA.forEach((nome, i) => { if (nome !== "forte") vuota(nome, 0x200 + i * 16); });
  vuota("valore", 0x7000);
  vuota("dopo", 0x4000 + (corta ? 0x200 : 0x260));
  const f = (nome: string) => ({ arrivo: posti[nome]!, arm: false });

  // Chi può già colpire forte: due volte la stessa domanda, con un dado da dieci.
  const forte = new Montatore(posti["forte"]!).daParte([4]);
  for (let k = 0; k < 2; k++) forte.chiama(f("caso")).metti(1, 10).chiama(f("effetto"));
  codice.set(forte.riprendi([4]).finisci(), posti["forte"]);

  const m = new Montatore(posti["cambi"]!);
  const [mon, i, chi] = [4, 5, 6];
  const PILA = { lotta: 20, dati: 24, quale: 28, eff: 32, strumento: 36, tutto: 44 };
  const lista = (r: number, distanza: number) => { m.sinistra(r, chi, 1).dallaPila(2, PILA.dati).somma(2, 2, r).numero(1, distanza).parola(0x5a00 | 1 << 6 | 2 << 3 | r); };
  const valore = (quale: number) => m.copia(0, mon).metti(1, quale).metti(2, 0).chiama(f("valore"));
  m.daParte([4, 5, 6, 7]).parola(0xb080 | PILA.tutto >> 2).sullaPila(0, PILA.lotta).sullaPila(1, PILA.dati).copia(chi, 2).sullaPila(3, PILA.quale);
  lista(0, dati.colpo);
  m.confronta(0, 0).saltaSe("diverso", "avanti").metti(0, 0).parola(0xb000 | PILA.tutto >> 2).riprendi([4, 5, 6, 7]);
  m.qui("avanti");
  lista(0, dati.daChi);
  m.confronta(0, 255).saltaSe("uguale", "no");
  lista(0, dati.colpo);
  m.sinistra(0, 0, 4).dallaPila(1, PILA.dati).somma(0, 1, 0).numero(1, dati.potenza).parola(0x5c00 | 1 << 6).confronta(0, 0).saltaSe("diverso", "colpito");
  m.qui("no").metti(0, 0).parola(0xb000 | PILA.tutto >> 2).riprendi([4, 5, 6, 7]);
  m.qui("colpito").dallaPila(0, PILA.lotta).chiama(f("stile")).dallaPila(0, PILA.lotta).chiama(f("stile"));
  m.dallaPila(0, PILA.lotta).copia(1, chi).chiama(f("compagno")).copia(7, 0);
  m.dallaPila(0, PILA.lotta).copia(1, chi).chiama(f("quanti")).metti(i, 0);
  m.qui("giro").dallaPila(0, PILA.lotta).copia(1, chi).copia(2, i).chiama(f("pokemon")).copia(mon, 0);
  valore(162);
  valore(173);
  valore(uovoStrano ? 172 : 173);
  for (const distanza of [dati.scelto, dati.prossimo]) for (const quale of [chi, 7]) m.dallaPila(0, PILA.dati).numero(1, distanza).somma(0, 0, quale).parola(0x5c00 | 1 << 6);
  lista(3, dati.colpo);
  lista(7, dati.daChi);
  m.copia(2, 7).dallaPila(0, PILA.lotta).dallaPila(1, PILA.dati).chiama(f("tipoMossa")).sullaPila(0, 0);
  m.dallaPila(0, PILA.dati).copia(1, 7).chiama(f("abilita")).sullaPila(0, 4);
  valore(10).sullaPila(0, 8);
  valore(6).copia(1, 0).dallaPila(0, PILA.dati).metti(2, 1).chiama(f("strumento")).sullaPila(0, PILA.strumento);
  valore(176).sullaPila(0, 12);
  valore(177).sullaPila(0, 16);
  lista(7, dati.colpo);
  m.dallaPila(0, PILA.dati).copia(1, 7).dallaPila(2, 0).dallaPila(3, 4).chiama(f("efficacia"));
  valore(54).copia(7, 0);
  m.copia(3, 7).dallaPila(0, PILA.lotta).dallaPila(1, PILA.dati).copia(2, mon).chiama(f("tipoVariabile"));
  valore(10);
  lista(7, dati.daChi);
  m.dallaPila(0, PILA.dati).copia(1, 7).chiama(f("abilita")).dallaPila(0, PILA.dati).copia(1, 7).chiama(f("effetto"));
  for (const k of [0, 1]) m.dallaPila(0, PILA.dati).copia(1, 7).metti(2, tipoInCampo + k).metti(3, 0).chiama(f("datoInCampo"));
  m.dallaPila(0, PILA.dati).chiama(f("efficacia")).dallaPila(0, PILA.lotta).chiama(f("caso"));
  m.metti(0, 0).parola(0xb000 | PILA.tutto >> 2).riprendi([4, 5, 6, 7]);
  const scritta = m.finisci();
  const spazio = posti["dopo"]! - posti["cambi"]!;
  if (scritta.length > spazio) throw new Error(`La funzione finta è di ${scritta.length} byte.`);
  codice.set(scritta, posti["cambi"]);

  const d = new Montatore(posti["decide"]!).daParte([3, 4, 5, 6, 7]).chiama(f("forte")).chiama(f("potenziato")).chiama(f("dopo"));
  const conto = posti["decide"]! + d.lunghezza;
  for (const [dado, efficacia] of [[2, 8], [3, 4]] as const) {
    d.metti(0, dado).sullaPila(0, 0).dallaPila(0, 4).dallaPila(1, 8).copia(2, 6).metti(3, efficacia).chiama(f("cambi")).confronta(0, 0).saltaSe("uguale", `no ${dado}`).metti(0, 1).qui(`no ${dado}`);
  }
  codice.set(d.riprendi([3, 4, 5, 6, 7]).finisci(), posti["decide"]);
  return { codice, posti, conto, spazio };
}
