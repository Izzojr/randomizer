// Negozi della quarta generazione. Gli elenchi stanno nel codice principale e non possono allungarsi:
// la merce nuova prende il posto di messaggi e Ball speciali nelle città, e di messaggi e strumenti X al
// Centro Commerciale. Se qualcosa non è come previsto non si tocca niente.
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { BASE } from "../core/codice.ts";
import type { Narc } from "../core/narc.ts";
import type { Pezzo } from "../core/patch.ts";
import type { ProfiloQuarta, Regione } from "../giochi/profili.ts";
import { merceDi, prezzoPieno, riempiSpazi, ripianoDi, unisci, type BancoNelCodice } from "./merce.ts";
import { BANCHI_A_TAPPE, merceATappe, PREZZI_BASE, prezzoATappe } from "./negozi-a-tappe.ts";
import { PREZZI, PREZZO_EVOLUZIONI, type MerceVoluta, type NegozioNuovo } from "./negozi.ts";

const FINE = 0xffff;
const ULTIMO_STRUMENTO = 467;
const MASSIMO = 40;
/** Il gioco ne reggerebbe di più: oltre diventa scomodo cercare. */
const MASSIMO_PIENI = 48;
const messaggio = (id: number) => id >= 137 && id <= 148;
const ball = (id: number) => id >= 1 && id <= 16;
const strumentoX = (id: number) => id >= 55 && id <= 62;

interface Assortimento {
  /** Quanti elenchi ha il gioco. */
  quanti: number;
  /** Banchi secondari delle città, nell'ordine del gioco: numero dell'elenco e strumenti, dal più utile. */
  citta: readonly (readonly [number, readonly number[]])[];
  /** Dove si vendono gli strumenti per evolvere, e quale merce lascia loro il posto. */
  perEvolvere: readonly { banco: number; cede: (id: number) => boolean }[];
  /** Dalla versione 4: i banchi da riempire e quello con tutti gli strumenti per evolvere. */
  pieni: { banchi: readonly BancoNelCodice[]; perEvolvere: number };
}
const banchiDi = (ripiano: BancoNelCodice["ripiano"], ...quali: readonly (readonly [number, number])[]): BancoNelCodice[] => (
  quali.map(([negozio, tappa]) => ({ negozio, ripiano, tappa })));
const messaggioOX = (id: number) => messaggio(id) || strumentoX(id);
const SINNOH: Assortimento = { quanti: 19, citta: [
  [0, [155, 50]], [1, [155, 50, 149]], [2, [155, 50, 251]], [3, [158, 50, 249, 243]], [5, [158, 50, 275, 241]],
  [6, [158, 50, 275, 242]], [7, [158, 50, 157, 238]], [14, [158, 50, 157, 268]], [16, [158, 50, 234, 270]],
  [15, [158, 50, 234, 270]], [17, [50, 158]], [18, [158, 157, 50, 234, 270, 275, 220, 297]],
],
  // Centro Commerciale di Rupepoli: banco del primo piano (messaggi) e del secondo (strumenti X).
  perEvolvere: [{ banco: 9, cede: messaggioOX }, { banco: 10, cede: messaggioOX }],
  pieni: { perEvolvere: 10, banchi: [
    // Giubilopoli, Mineropoli, Giardinfiorito, Cuoripoli, Flemminia, Pratopoli, Memoride, Canalipoli, Nevepoli, Lega.
    ...banchiDi("citta", [0, 0], [1, 0], [2, 1], [5, 2], [6, 3], [7, 4], [14, 5], [16, 6], [15, 6], [18, 7]),
    // MT: Evopoli, i due banchi del terzo piano di Rupepoli, Arenipoli.
    ...banchiDi("mt", [3, 0], [13, 1], [12, 2], [17, 4]),
    ...banchiDi("erbe", [4, 2]), ...banchiDi("medicine", [8, 3]), ...banchiDi("ball", [9, 3]), ...banchiDi("lotta", [10, 3]),
    ...banchiDi("vitamine", [11, 3]), ...banchiDi("bacche", [19, 3]),
  ] },
};
const JOHTO: Assortimento = { quanti: 30, citta: [
  // Fiorpescopoli, Violapoli, Azalina, Amarantopoli, Olivinopoli, Ebanopoli, Zona Safari.
  [0, [155, 50]], [1, [155, 50, 149]], [2, [155, 50, 251]], [9, [158, 50, 275]], [10, [158, 50, 241]], [12, [158, 50, 157]],
  [14, [158, 50, 275, 268]],
  // Kanto: Zafferanopoli, Lavandonia, Celestopoli, Fucsiapoli, Plumbeopoli, Smeraldopoli.
  [15, [158, 50, 234]], [16, [158, 50, 275]], [17, [50, 158]], [24, [158, 50, 270]], [25, [158, 50, 220]], [26, [158, 50, 297]],
],
  // Centro Commerciale di Fiordoropoli: secondo piano (messaggi) e terzo (strumenti X). Le pietre che restano fuori
  // vanno ad Amarantopoli, che a quel punto non ha altra merce nuova.
  perEvolvere: [{ banco: 4, cede: messaggioOX }, { banco: 5, cede: messaggioOX }, { banco: 9, cede: () => true }],
  pieni: { perEvolvere: 5, banchi: [
    // Fiorpescopoli, Violapoli, Amarantopoli, Olivinopoli, Zona Safari; poi Zafferanopoli, Lavandonia, Celestopoli,
    // Fucsiapoli, Plumbeopoli e Smeraldopoli.
    ...banchiDi("citta", [0, 0], [1, 0], [9, 3], [10, 4], [14, 5], [15, 7], [16, 7], [17, 7], [24, 7], [25, 7], [26, 7], [21, 7]),
    // MT: Azalina, Fiordoropoli, Ebanopoli, Azzurropoli.
    ...banchiDi("mt", [2, 0], [7, 1], [12, 3], [20, 4]),
    ...banchiDi("medicine", [3, 2], [11, 4], [18, 7]), ...banchiDi("ball", [4, 2], [19, 7]), ...banchiDi("lotta", [5, 2], [22, 7]),
    ...banchiDi("vitamine", [6, 2], [23, 7]), ...banchiDi("erbe", [8, 2]),
    // Merce di sempre: un banco che nessuno usa, Monte Luna e Mogania prima e dopo il Team Rocket.
    ...banchiDi("altro", [13, 7], [27, 7], [28, 5], [29, 5]),
  ] },
};
const ASSORTIMENTI: Record<Regione, Assortimento> = { sinnoh: SINNOH, johto: JOHTO };

/** Prezzi originali di quattro strumenti lontani tra loro: se tornano, i numeri dei file sono quelli giusti. */
const PREZZI_NOTI = [[57, 500], [84, 2100], [235, 2100], [252, 2100]] as const;
/** Gli strumenti da `primoVuoto` al 134 non hanno dati, quindi i file dei successivi sono più indietro. */
const DOPO_IL_VUOTO = 135;
const fileDi = (id: number, primoVuoto: number) => (id < primoVuoto ? id : id - DOPO_IL_VUOTO + primoVuoto);

/** Prezzi scritti per intero, non divisi per dieci come nella quinta generazione. */
export function rifornisciQuarta(
  codice: { inizio: number; dati: Byte }, oggetti: Narc, { puntatore, primoVuoto }: Omit<ProfiloQuarta["negozi"], "strumenti">,
  { riforniti, evoluzioni, pieni }: MerceVoluta, regione: Regione = "sinnoh",
): { pezzi: Pezzo[]; elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[] } | null {
  const { inizio, dati } = codice;
  const { quanti, citta, perEvolvere, pieni: { banchi: daRiempire, perEvolvere: conEvoluzioni } } = ASSORTIMENTI[regione];
  const indirizzo = (pos: number) => (pos >= 0 && pos + 4 <= dati.length ? u32(dati, pos) - BASE : -1);
  const tabella = indirizzo(puntatore);
  const banco = (n: number): { pos: number; merce: number[] } | null => {
    const pos = tabella < 0 ? -1 : indirizzo(tabella + n * 4);
    if (pos < 0 || pos % 2 !== 0) return null;
    const merce: number[] = [];
    for (let p = pos; ; p += 2) {
      if (p + 2 > dati.length || merce.length > MASSIMO) return null;
      const id = u16(dati, p);
      if (id === FINE) return merce.length > 0 ? { pos, merce } : null;
      if (id < 1 || id > ULTIMO_STRUMENTO) return null;
      merce.push(id);
    }
  };
  const banchi = Array.from({ length: quanti }, (_, n) => banco(n));
  const prezzoDi = (id: number) => oggetti.file[fileDi(id, primoVuoto)];
  if (banchi.some((b) => !b) || PREZZI_NOTI.some(([id, prezzo]) => !prezzoDi(id) || u16(prezzoDi(id)!, 0) !== prezzo)) return null;
  // Nelle città il banco secondario vende solo messaggi e Ball speciali.
  if (citta.some(([n]) => banchi[n]!.merce.some((id) => !messaggio(id) && !ball(id)))) return null;

  const pezzi: Pezzo[] = [];
  const esponi = (n: number, merce: readonly number[]) => {
    const nuova = new Uint8Array(merce.length * 2);
    merce.forEach((id, i) => scriviU16(nuova, i * 2, id));
    pezzi.push({ inizio: inizio + banchi[n]!.pos, dati: nuova });
  };
  const conPrezzo = (id: number, prezzo: number) => {
    const voce = prezzoDi(id)!.slice();
    scriviU16(voce, 0, prezzo);
    oggetti.file[fileDi(id, primoVuoto)] = voce;
    return { id, prezzo };
  };

  if (riforniti && pieni) {
    // Platino ha un banco in più degli altri. Uno diverso dal previsto tiene la sua merce: al massimo cambia posto.
    const noti = (pieni.aTappe ? BANCHI_A_TAPPE[regione] : daRiempire).flatMap((b) => {
      const vecchio = banchi[b.negozio] ?? (b.negozio >= quanti ? banco(b.negozio) : null);
      return vecchio ? [{ ...b, ...vecchio, ripiano: ripianoDi(b, vecchio.merce) }] : [];
    });
    const spazi = unisci(noti.map(({ pos, merce }) => ({ inizio: pos, fine: pos + merce.length * 2 + 2 })), (p) => u16(dati, p) === 0);
    const fatto = noti.some((b) => b.negozio === conEvoluzioni && b.ripiano !== "altro") ? riempiSpazi({
      banchi: noti, evoluzioni: { negozio: conEvoluzioni, strumenti: evoluzioni }, seme: pieni.seme, mosse: pieni.mosse, mondo: regione,
    }, spazi, [FINE], pieni.aTappe ? merceATappe : merceDi) : null;
    if (fatto && [...fatto.merce.values()].every((m) => m.length <= MASSIMO_PIENI)) {
      const nuovi = spazi.map((s) => ({ ...s, dati: new Uint8Array(s.fine - s.inizio).fill(0xff) }));
      const elenchi: NegozioNuovo[] = [];
      const come = { ...pieni, giaVendute: new Set(noti.flatMap((b) => b.merce)) };
      const nuovo = pieni.aTappe ? prezzoATappe : prezzoPieno;
      const prezzi = new Map([...new Set([...fatto.merce.values()].flat())].map((id) => (
        [id, evoluzioni.includes(id) ? PREZZO_EVOLUZIONI : nuovo(id, u16(prezzoDi(id)!, 0), come)])));
      // Il banco principale non si tocca, ma quello che vende costa il giusto.
      if (pieni.aTappe) elenchi.push({ negozio: "base", oggetti: Object.entries(PREZZI_BASE).filter(([id]) => prezzoDi(Number(id))).map(([id, prezzo]) => conPrezzo(Number(id), prezzo)) });
      for (const [n, merce] of fatto.merce) {
        const pos = fatto.posizioni.get(n)!;
        const spazio = nuovi.find((s) => pos >= s.inizio && pos < s.fine)!;
        merce.forEach((id, i) => scriviU16(spazio.dati, pos - spazio.inizio + i * 2, id));
        const indice = new Uint8Array(4);
        scriviU32(indice, 0, BASE + pos);
        pezzi.push({ inizio: inizio + tabella + n * 4, dati: indice });
        elenchi.push({ negozio: regione + n, oggetti: merce.map((id) => conPrezzo(id, prezzi.get(id)!)) });
      }
      pezzi.push(...nuovi.map((s) => ({ inizio: inizio + s.inizio, dati: s.dati })));
      return {
        pezzi, elenco: elenchi,
        evoluzioni: evoluzioni.length > 0 ? [{ negozio: regione + conEvoluzioni, oggetti: evoluzioni.map((id) => ({ id, prezzo: PREZZO_EVOLUZIONI })) }] : [],
      };
    }
  }

  const daVendere = [...evoluzioni];
  const vendite: NegozioNuovo[] = [];
  for (const { banco: n, cede } of perEvolvere) {
    const messi: number[] = [];
    const merce = banchi[n]!.merce.map((id) => {
      const nuovo = cede(id) ? daVendere.shift() : undefined;
      if (nuovo !== undefined) messi.push(nuovo);
      return nuovo ?? id;
    });
    if (messi.length === 0) continue;
    esponi(n, merce);
    vendite.push({ negozio: regione + n, oggetti: messi.map((id) => conPrezzo(id, PREZZO_EVOLUZIONI)) });
  }
  const occupati = new Set(vendite.map((v) => v.negozio));
  const elenco = !riforniti ? [] : citta.filter(([n]) => !occupati.has(regione + n)).map(([n, voluta]) => {
    // Se c'è più posto del previsto, in fondo resta la merce di prima.
    const merce = [...new Set([...voluta, ...banchi[n]!.merce])].slice(0, banchi[n]!.merce.length);
    esponi(n, merce);
    return { negozio: regione + n, oggetti: merce.filter((id) => voluta.includes(id)).map((id) => conPrezzo(id, PREZZI[id]!)) };
  });
  return { pezzi, elenco, evoluzioni: vendite };
}
