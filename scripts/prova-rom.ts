// Prova il motore su una ROM reale, senza mai modificarla.
//   npm run test:rom -- "../Originale/nome.nds" [cartella-uscita]
// Con la cartella di uscita salva anche una ROM di prova per l'emulatore e per ndspy.
import { existsSync, openAsBlob, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { uguali, type Byte } from "../src/core/binario.ts";
import { ispeziona } from "../src/core/ispezione.ts";
import { apriNarc, salvaNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile, type Rom } from "../src/core/nds.ts";
import { costruisciRom, inizioAreaDsi } from "../src/core/patch.ts";
import { controllaFormati } from "../src/controllo/formati.ts";
import { salva, sha256 } from "./file.ts";

const [percorsoRom, uscita] = process.argv.slice(2);
if (!percorsoRom) {
  console.error('Uso: npm run test:rom -- "percorso della ROM" [cartella-uscita]');
  process.exit(2);
}

let falliti = 0;
/** `facoltativa`: se manca, il gioco si può creare lo stesso senza quella funzione. */
function verifica(nome: string, ok: boolean, dettaglio = "", facoltativa = false) {
  if (!ok && !facoltativa) falliti++;
  console.log(`${ok ? "OK    " : facoltativa ? "AVVISO" : "ERRORE"} ${nome}${dettaglio ? ` (${dettaglio})` : ""}`);
}

const { rom, profilo, archivi } = await ispeziona(await openAsBlob(percorsoRom));
console.log(`${profilo.nome} [${rom.codice}], ${rom.fat.length} file, ${rom.blob.size} byte\n`);
verifica("CRC dell'intestazione", rom.crcValido);
for (const a of archivi) console.log(`       ${a.percorso}  ${a.nome}: ${a.numeroFile} elementi`);

confrontaCatalogo(rom);

console.log("\nFormati dei dati di gioco:");
try {
  await controllaFormati(rom, profilo, verifica);
} catch (e) {
  verifica("Lettura dei dati di gioco", false, (e as Error).message);
}
console.log("\nScrittura:");

let narcLetti = 0;
const narcDiversi: string[] = [];
for (const [percorso, id] of rom.percorsi) {
  const dati = await leggiFile(rom, id);
  if (String.fromCharCode(...dati.subarray(0, 4)) !== "NARC") continue;
  narcLetti++;
  try {
    if (!uguali(salvaNarc(apriNarc(dati)), dati)) narcDiversi.push(percorso);
  } catch (e) {
    narcDiversi.push(`${percorso}: ${(e as Error).message}`);
  }
}
verifica(`Riscrittura identica di ${narcLetti} NARC`, narcDiversi.length === 0, narcDiversi.join("; "));

const shaOriginale = await sha256(rom.blob);
verifica("ROM senza modifiche identica",
  (await sha256(await costruisciRom(rom, new Map()))) === shaOriginale, shaOriginale);

// Fa crescere l'archivio delle squadre senza cambiarne il contenuto: la ROM deve restare giocabile.
const idSquadre = idDi(rom, profilo.archivi.squadre);
const cresciuto = await allunga(rom, idSquadre);
const nuova = await costruisciRom(rom, new Map([[idSquadre, cresciuto]]));
const riletta = await apriRom(nuova);
verifica("File spostato e riletto", uguali(await leggiFile(riletta, idSquadre), cresciuto));
const areaDsi = inizioAreaDsi(riletta) ?? Infinity;
verifica("File spostato davvero", riletta.fat[idSquadre]!.inizio !== rom.fat[idSquadre]!.inizio);
verifica("Tutti i file leggibili in modalità DS", riletta.fat.every((f) => f.fine <= areaDsi));
let intatti = true;
for (let id = 0; id < rom.fat.length; id++) {
  if (id !== idSquadre && !uguali(await leggiFile(rom, id), await leggiFile(riletta, id))) intatti = false;
}
verifica("Tutti gli altri file intatti", intatti);

if (uscita) {
  const destinazione = join(resolve(uscita), "prova-spostamento.nds");
  await salva(nuova, destinazione);
  console.log(`\nROM di prova: ${destinazione}`);
}
console.log(falliti ? `\n${falliti} controlli falliti.` : "\nTutti i controlli superati.");
process.exitCode = falliti ? 1 : 0;

async function allunga(rom: Rom, id: number): Promise<Byte> {
  const narc = apriNarc(await leggiFile(rom, id));
  const ultimo = narc.file.at(-1)!;
  const piuLungo = new Uint8Array(ultimo.length + 4096);
  piuLungo.set(ultimo);
  narc.file[narc.file.length - 1] = piuLungo;
  return salvaNarc(narc);
}

function confrontaCatalogo(rom: Rom) {
  const csv = new URL("../../Documentazione/catalogo_rom.csv", import.meta.url);
  // Il catalogo nel repository riguarda solo Nero 2 italiana.
  if (rom.codice !== "IREI" || !existsSync(csv)) return;
  const righe = readFileSync(csv, "utf8").trim().split(/\r?\n/).slice(1);
  const diverse = righe.filter((riga) => {
    const [id, percorso, inizio, fine] = riga.split(",");
    const f = rom.fat[Number(id)];
    return rom.percorsi.get(percorso!) !== Number(id) ||
      f?.inizio !== Number(inizio) || f.fine !== Number(fine);
  });
  verifica(`Catalogo di ${righe.length} file`,
    diverse.length === 0 && righe.length === rom.percorsi.size, diverse.slice(0, 3).join("; "));
}
