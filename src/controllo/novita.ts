// Prova tutte le novità insieme su una ROM vera e dice quali entrano. Per quelle che mancano aggiunge il minimo che serve a
// capire perché: quante volte compare ogni forma attesa e poche decine di byte attorno al punto previsto.
import { leggiCodice } from "../core/codice.ts";
import { u16, u32 } from "../core/binario.ts";
import { ispeziona } from "../core/ispezione.ts";
import { apriNarc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { apriOverlay } from "../core/overlay.ts";
import { arrivoDi, chiamateTra, modello, trovaTutti } from "../core/thumb.ts";
import { apertureDelBox, CI_SONO, numeriDelFile, puntiBox, SCRIPT_NON_ORA, scriptDelPc, type CodiceCaricato } from "../dati/box-quinta.ts";
import { puntiAllenamento, ritocchiAllenamento } from "../dati/allenamento.ts";
import { cambiRagionatiQuarta, cambiRagionatiQuinta, contiDelleStatistiche, correggiCambiQuinta, overlayDellaLotta } from "../dati/cambi.ts";
import { CONDIVIDI_ESPERIENZA, puntiEsperienza } from "../dati/esperienza.ts";
import { puntiEsperienzaQuarta } from "../dati/esperienza-quarta.ts";
import { correggiIntelligenzaQuarta } from "../dati/intelligenza-quarta.ts";
import { scriviRagionamento } from "../dati/ragionamento.ts";
import { eventi, passeggiata, puntiQuarta } from "../giochi/comodita.ts";
import type { Profilo, ProfiloQuinta } from "../giochi/profili.ts";
import { fileDelleOpzioni, schermataOpzioniQuarta } from "../random/condivisione.ts";
import { generaRom } from "../random/genera.ts";
import { DIFFICOLTA, giaCosi, NOMI_EXTRA, PREDEFINITE, type Opzioni } from "../random/opzioni.ts";
import { mancate } from "../random/riepilogo.ts";
import { TESTI } from "../i18n/lingua.ts";
import type { Verifica } from "./formati.ts";

/** Byte da mostrare prima e dopo un punto. */
const [PRIMA, DOPO] = [16, 32];
/** Pezzi brevi di istruzioni: se compaiono quasi sempre zero o più volte, la forma cercata è diversa in quella versione. */
const FORME: Record<4 | 5, Record<string, string>> = {
  4: {
    "scarpe (Sinnoh)": "28 1C 0C 24", "scarpe (Johto)": "30 1C 0C 24",
    "velocità del testo": "08 B5 BL 00 28 01 D1 08 20 08 BD", "disegno del testo": "BL 02 28 F9 D0 10 BD",
  },
  5: { "controllo delle MN": "01 D1 01 20 70 47 59 1C 09 06", "attese del testo": "03 01 FE FC" },
};

export async function controllaNovita(
  file: Blob, verifica: Verifica, nota: (testo: string) => void, starter: Opzioni["starter"] = "equilibrati",
): Promise<void> {
  const { rom, profilo } = await ispeziona(file);
  const voci = TESTI.it.novita.voci;
  const accese = NOMI_EXTRA.filter((e) => !giaCosi(e, profilo.generazione));
  const opzioni: Opzioni = { ...PREDEFINITE, ...DIFFICOLTA.normale, extra: accese, starter, regali: true, premi: "doppi", seme: "0000C0DE" };
  const { rom: nuova, riepilogo: r } = await generaRom(file, opzioni);
  verifica("Creata e riletta con tutte le novità", (await ispeziona(nuova)).profilo.codice === profilo.codice, `${nuova.size} byte`);

  const cambi = await cambiEntrano(rom, profilo.generazione);
  verifica("Cambi di Pokémon degli avversari", cambi !== null, cambi?.ragionati ? "decisione nuova" : "solo i ritocchi semplici", true);
  if (!cambi?.ragionati) await studiaCambi(rom, profilo.generazione, nota);
  const principale = (await leggiCodice(rom)).dati;
  let perche = "";
  const punti = puntiAllenamento(principale, profilo.generazione, (motivo) => { perche = motivo; });
  const allenati = punti !== null && ritocchiAllenamento(punti) !== null;
  verifica("Avversari allenati", allenati, allenati ? `${punti.spazio[1] - punti.spazio[0]} byte liberi` : perche || "il codice nuovo non entra", true);
  if (!allenati) nota(`       Avversari allenati: ${chiamateTipiche(principale)}`);
  verifica("Soldi dalle lotte", r.premi === true, r.premi ? "" : "tabella dei premi non trovata", true);
  const no = mancate(r);
  const dettagli: Partial<Record<(typeof accese)[number], string>> = {
    scambi: `${r.altri.scambi?.elenco.length ?? 0} scambi${r.altri.scambi?.nomiVecchi ? ", qualche dialogo resta com'era" : ""}`,
    oggetti: `${r.altri.oggetti?.quanti ?? 0} oggetti, ${r.altri.oggetti?.mt.length ?? 0} MT`,
    mosse: `ultima al livello ${r.mosseUtili?.ultima ?? "?"}, ${r.mosseUtili?.elenchi.reduce((n, e) => n + e.nuove.length, 0) ?? 0} mosse nuove`,
    abilita: r.abilita ? [65, 66, 67].map((n) => r.abilita![n]).join(", ") : "nomi non trovati",
  };
  for (const e of accese) verifica(voci[e].nome, !no.includes(e), dettagli[e] ?? "", true);
  if (no.length === 0) return;
  if (profilo.generazione === 5 && no.includes("box")) await studiaTastoY(rom, profilo, nota);
  if (no.includes("condividi") || no.includes("cattura")) await (profilo.generazione === 5 ? studiaEsperienza : studiaEsperienzaQuarta)(rom, profilo, nota);

  const dati = principale;
  nota(`       Codice principale: ${dati.length} byte, caricato a ${u32(rom.intestazione, 0x28).toString(16)}`);
  for (const [nome, forma] of Object.entries(FORME[profilo.generazione])) {
    const trovati = trovaTutti(dati, modello(forma));
    nota(`       Forma "${nome}": ${trovati.length} (${trovati.slice(0, 6).map((p) => p.toString(16)).join(" ")})`);
  }
  if (profilo.generazione === 4) {
    const { mt, mn } = puntiQuarta(profilo.codice);
    const punti = [...(no.includes("mt") && mt !== null ? [mt] : []), ...(no.includes("mn") ? mn : [])];
    for (const p of punti) nota(`       ${p.toString(16)}: ${esadecimale(dati.subarray(Math.max(0, p - PRIMA), p + DOPO))}`);
  }
}
/**
 * Le chiamate attorno al pezzo che prepara le squadre, se non è come previsto: si cerca il punto in cui la stessa funzione
 * viene chiamata con più regolarità quattro volte di fila. Solo distanze e indirizzi, nessuna istruzione del gioco.
 */
function chiamateTipiche(codice: Uint8Array): string {
  const chiamate = chiamateTra(codice, 0, codice.length);
  const viste = new Map<number, number[]>();
  chiamate.forEach(({ arrivo }, i) => { const x = viste.get(arrivo); if (x) x.push(i); else viste.set(arrivo, [i]); });
  const punti = [...viste.values()].flatMap((dove) => dove.flatMap((i, k) => {
    const quarto = dove[k + 3];
    // Quattro giri con almeno due chiamate in comune alla stessa distanza dopo quella ripetuta.
    if (quarto === undefined || quarto - i < 12 || quarto - i > 70 || dove[k + 4] === quarto + 1) return [];
    const comuni = [1, 2, 3].filter((d) => new Set([0, 1, 2, 3].map((q) => chiamate[dove[k + q]! - d]?.arrivo)).size === 1).length;
    return comuni === 3 ? [{ da: i - 3, a: quarto + 12 }] : [];
  }));
  return punti.slice(0, 4).map(({ da, a }) => {
    const pezzo = chiamate.slice(Math.max(0, da), a);
    return `${pezzo[0]!.pos.toString(16)}: ${pezzo.map((c) => `${(c.pos - pezzo[0]!.pos).toString(16)}>${c.arrivo.toString(16)}`).join(" ")}`;
  }).join(" | ") || "nessun punto simile";
}
async function cambiEntrano(rom: Rom, generazione: 4 | 5): Promise<{ ragionati: boolean } | null> {
  if (generazione === 5) return await correggiCambiQuinta(rom, { modifiche: new Map(), altri: [] }, true);
  const fatta = await correggiIntelligenzaQuarta(rom, scriviRagionamento(4, []), true);
  return fatta?.cambi ? { ragionati: fatta.cambiRagionati } : null;
}

/** Quale pezzo della decisione è diverso dal previsto; per la quinta generazione anche le istruzioni attorno al conto delle statistiche. */
async function studiaCambi(rom: Rom, generazione: 4 | 5, nota: (testo: string) => void): Promise<void> {
  for (const numero of await overlayDellaLotta(rom)) {
    const { dati, base } = await apriOverlay(rom, numero);
    (generazione === 5 ? cambiRagionatiQuinta : cambiRagionatiQuarta)(dati, (motivo) => nota(`       Cambi: overlay ${numero}, base ${base.toString(16)}, manca: ${motivo}`));
    if (generazione === 4) continue;
    const punti = contiDelleStatistiche(dati);
    nota(`       Cambi: overlay ${numero}, ${dati.length} byte, base ${base.toString(16)}, punti ${punti.length}`);
    for (const p of punti.slice(0, 3)) nota(`       ${p.toString(16)}: ${esadecimale(dati.subarray(Math.max(0, p - 24), p + 48))}`);
  }
}
/** Quinta generazione: quale pezzo dell'esperienza è diverso dal previsto, e le chiamate che ci sono in quel punto. */
async function studiaEsperienza(rom: Rom, profilo: Profilo, nota: (testo: string) => void): Promise<void> {
  const testi = apriNarc(await leggiFile(rom, idDi(rom, profilo.archivi.testi)));
  nota(`       Esperienza: testi delle opzioni nel file ${fileDelleOpzioni(testi) ?? "non trovato"}`);
  for (const numero of await overlayDellaLotta(rom)) {
    const { dati, base } = await apriOverlay(rom, numero);
    const punti = puntiEsperienza(dati, (motivo) => nota(`       Esperienza: overlay ${numero}, base ${base.toString(16)}, manca: ${motivo}`));
    if (punti) {
      nota(`       Esperienza: overlay ${numero}, tutto riconosciuto (${punti.spazio} byte), ma il codice nuovo non entra al suo posto`);
      continue;
    }
    const [primo] = trovaTutti(dati, modello(`BL ${CONDIVIDI_ESPERIENZA.toString(16)} 28`));
    if (primo === undefined) continue;
    const da = Math.max(0, primo - 0xa0);
    nota(`       chiamate da ${da.toString(16)}: ${chiamateTra(dati, da, da + 0x340).map((c) => `${(c.pos - da).toString(16)}>${c.arrivo.toString(16)}${c.arm ? "a" : ""}`).join(" ")}`);
  }
}
/** Lo stesso per la quarta generazione. */
async function studiaEsperienzaQuarta(rom: Rom, profilo: Profilo, nota: (testo: string) => void): Promise<void> {
  const testi = apriNarc(await leggiFile(rom, idDi(rom, profilo.archivi.testi)));
  nota(`       Esperienza: testi delle opzioni nel file ${schermataOpzioniQuarta(testi)?.numero ?? "non trovato"}`);
  for (const numero of await overlayDellaLotta(rom)) {
    const { dati, base } = await apriOverlay(rom, numero);
    const punti = puntiEsperienzaQuarta(dati, base, (motivo) => nota(`       Esperienza: overlay ${numero}, base ${base.toString(16)}, manca: ${motivo}`));
    if (punti) nota(`       Esperienza: overlay ${numero}, tutto riconosciuto (${punti.divide.spazio} e ${punti.punti.spazio} byte), ma il codice nuovo non entra al suo posto`);
  }
}
/** Quinta generazione: come risponde il gioco al tasto Y. Dice quali pezzi si riconoscono e mostra l'inizio di quelli diversi. */
async function studiaTastoY(rom: Rom, profilo: ProfiloQuinta, nota: (testo: string) => void): Promise<void> {
  const [a, b] = [await apriOverlay(rom, eventi(profilo.codice)), await apriOverlay(rom, passeggiata(profilo.codice))];
  const domande = trovaTutti(a.dati, CI_SONO);
  const script = apriNarc(await leggiFile(rom, idDi(rom, profilo.archivi.script)));
  const pc = scriptDelPc(script, a);
  nota(`       Tasto Y: punti ${puntiBox(a, b) ? "trovati" : "diversi"}; domanda in ${domande.map((p) => p.toString(16)).join(" ") || "nessun posto"}; ` +
    `basi ${a.base.toString(16)} e ${b.base.toString(16)}; script del PC ${pc?.file ?? -1}; numeri ${JSON.stringify(pc && numeriDelFile(a, pc.file))}`);
  const mostra = (nome: string, { dati }: CodiceCaricato, pos: number, quanti: number) => (
    nota(`       ${nome} ${pos.toString(16)}: ${esadecimale(dati.subarray(Math.max(0, pos), pos + quanti))}`));
  for (const p of domande.slice(0, 2)) {
    mostra("domanda", a, p, 96);
    const arrivo = a.base + p - b.base;
    for (const q of trovaTutti(b.dati, modello("BL")).filter((x) => arrivoDi(b.dati, x) === arrivo).slice(0, 3)) mostra("chi chiede", b, q - 8, 40);
  }
  let avvisi = 0;
  for (let pos = 0; pos + 4 <= a.dati.length && avvisi < 2; pos += 4) {
    if (u32(a.dati, pos) !== SCRIPT_NON_ORA) continue;
    avvisi++;
    mostra("avviso", a, pos - 56, 60);
  }
  // I file che aprono il Box: con quali voci, che numeri hanno e che cosa c'è appena prima e appena dopo.
  for (const [i, f] of [...script.file.entries()].filter(([, f]) => apertureDelBox(f).length > 0).slice(0, 4)) {
    const aperture = apertureDelBox(f);
    const [prima, ultima] = [aperture[0]!.pos, aperture.at(-1)!.pos + 6];
    nota(`       File ${i}: ${f.length} byte, ${contaScript(f)} script, voci ${aperture.map((x) => x.voce).join(" ")}, ` +
      `numeri ${JSON.stringify(numeriDelFile(a, i))}, righe ${righeSimili(a.dati, i).join(" ") || "nessuna"}`);
    nota(`       prima ${esadecimale(f.subarray(Math.max(0, prima - 40), prima))} dopo ${esadecimale(f.subarray(ultima, ultima + 40))}`);
  }
}
/** Quante voci ha l'elenco in cima al file. */
function contaScript(f: Uint8Array): number {
  let n = 0;
  while (n * 4 + 2 <= f.length && u16(f, n * 4) !== 0xfd13) n++;
  return n;
}
/** Righe che potrebbero dare i numeri di quel file, anche se quelle vicine non tornano. */
function righeSimili(dati: Uint8Array, file: number): string[] {
  const trovate: string[] = [];
  for (let pos = 0; pos + 10 <= dati.length && trovate.length < 4; pos += 2) {
    const [primo, ultimo] = [u16(dati, pos), u16(dati, pos + 2)];
    if (u16(dati, pos + 4) === file && primo >= 2000 && ultimo >= primo && ultimo < 0x4000) trovate.push(`${primo}-${ultimo}`);
  }
  return trovate;
}
const esadecimale = (d: Uint8Array) => Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
