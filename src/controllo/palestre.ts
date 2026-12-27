// Se i regali non si possono aggiungere: come le palestre di quella ROM consegnano la medaglia.
// Dagli script si copiano solo poche centinaia di byte attorno a quel punto, mai file interi o testi.
import { u16 } from "../core/binario.ts";
import { apriNarc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { rigaDelRegalo } from "../dati/regali.ts";
import { leggiTesto } from "../dati/testo.ts";
import type { ProfiloQuinta } from "../giochi/profili.ts";

const LOTTA = 133, MEDAGLIA = 214, IN_SQUADRA = 268, NEL_BOX = 290;
const ULTIMA_SPECIE = 649;

const esadecimale = (dati: Uint8Array) => Array.from(dati, (b) => b.toString(16).padStart(2, "0")).join("");
/** Un tratto di script con la sua posizione, su righe corte. */
function tratto(script: Uint8Array, da: number, a: number): string[] {
  const righe: string[] = [];
  for (let pos = Math.max(0, da); pos < Math.min(a, script.length); pos += 32) {
    righe.push(`  ${pos.toString(16).padStart(4, "0")} ${esadecimale(script.subarray(pos, Math.min(pos + 32, a)))}`);
  }
  return righe;
}
/** Posizioni in cui compare un comando con argomenti accettabili. */
function cerca(script: Uint8Array, comando: number, accetta: (pos: number) => boolean): number[] {
  const trovate: number[] = [];
  for (let pos = 0; pos + 10 <= script.length; pos++) if (u16(script, pos) === comando && accetta(pos + 2)) trovate.push(pos);
  return trovate;
}

export async function studiaPalestre(rom: Rom, profilo: ProfiloQuinta): Promise<string[]> {
  const apri = async (percorso: string) => apriNarc(await leggiFile(rom, idDi(rom, percorso)));
  const script = (await apri(profilo.archivi.script)).file;
  const righe = [`Script: ${script.length} file`];

  const palestre = profilo.tappe.filter((t) => !t.finale && !t.lega);
  for (const { nome, boss } of palestre) {
    const capi = new Set(boss.flat());
    let trovato = false;
    script.forEach((s, file) => {
      const lotta = cerca(s, LOTTA, (p) => [0, 2, 4].some((k) => capi.has(u16(s, p + k))))[0];
      if (lotta === undefined) return;
      trovato = true;
      const medaglia = cerca(s, MEDAGLIA, (p) => u16(s, p) < 8).find((pos) => pos > lotta);
      righe.push(`${nome}: file ${file}, ${s.length} byte, lotta ${lotta.toString(16)}, medaglia ${medaglia?.toString(16) ?? "non trovata"}`);
      righe.push(...(medaglia === undefined ? tratto(s, lotta, lotta + 480) : tratto(s, medaglia - 64, medaglia + 384)));
    });
    if (!trovato) righe.push(`${nome}: lotta non trovata`);
  }

  // Seconda strada, se una palestra non si trova: tutti i punti che sembrano consegnare una medaglia.
  const medaglie = script.flatMap((s, file) => cerca(s, MEDAGLIA, (p) => u16(s, p) < 8).map((pos) => `${file}:${pos.toString(16)}:${u16(s, pos + 2)}`));
  righe.push(`Possibili medaglie: ${medaglie.length} (${medaglie.slice(0, 80).join(" ")})`);

  // Come il gioco consegna un Pokémon: serve almeno un esempio per ripetere la stessa sequenza.
  for (const [nome, comando] of [["in squadra", IN_SQUADRA], ["nel Box", NEL_BOX]] as const) {
    const esempi = script.flatMap((s, file) => cerca(s, comando, (p) =>
      u16(s, p) >= 0x8000 && u16(s, p + 2) >= 1 && u16(s, p + 2) <= ULTIMA_SPECIE && u16(s, p + 4) === 0 && u16(s, p + 6) >= 1 && u16(s, p + 6) <= 100)
      .map((pos) => ({ file, pos, s })));
    righe.push(`Consegna ${nome}: ${esempi.length} casi (${esempi.slice(0, 20).map((e) => `${e.file}:${e.pos.toString(16)}`).join(" ")})`);
    for (const { file, pos, s } of esempi.slice(0, 3)) righe.push(` file ${file}`, ...tratto(s, pos - 64, pos + 128));
  }

  // Righe di testo già presenti che dicono "ha ricevuto…!": si annota solo dove stanno.
  const testi = rom.percorsi.has("a/0/0/3") ? (await apri("a/0/0/3")).file : [];
  const adatte = testi.flatMap((testo, file) => {
    try {
      return leggiTesto(testo).flatMap((riga, n) => (rigaDelRegalo(riga) ? [`${file}:${n}(${riga.length})`] : []));
    } catch {
      return [];
    }
  });
  righe.push(`Messaggi con giocatore e Pokémon: ${adatte.length} (${adatte.slice(0, 60).join(" ")})`);
  return righe;
}
