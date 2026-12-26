// Crea una ROM modificata da terminale. L'originale viene solo letta.
//   npm run crea -- "../Originale/nome.nds" ../Lavoro [codice]
// Senza codice usa le impostazioni consigliate con un seme nuovo.
import { openAsBlob } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { generaRom } from "../src/random/genera.ts";
import { nuovoSeme, opzioniDa, PREDEFINITE } from "../src/random/opzioni.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { salva, sha256 } from "./file.ts";

const [origine, cartella, codice] = process.argv.slice(2);
const opzioni = codice ? opzioniDa(codice) : { ...PREDEFINITE, seme: nuovoSeme() };
if (!origine || !cartella || !opzioni) {
  console.error('Uso: npm run crea -- "percorso della ROM" cartella-uscita [codice]');
  process.exit(2);
}

const originale = await openAsBlob(origine);
console.log(`SHA-256 della ROM di partenza: ${await sha256(originale)}`);

const { rom, riepilogo } = await generaRom(originale, opzioni);
const base = join(resolve(cartella), `randomizer-${opzioni.seme}`);
await salva(rom, `${base}.nds`);
await writeFile(`${base}.txt`, testoRiepilogo(riepilogo), { flag: "wx" });
const boss = testoBoss(riepilogo);
if (boss) await writeFile(`${base}-boss.txt`, boss, { flag: "wx" });
console.log(`Codice: ${riepilogo.codice}\nROM: ${base}.nds\nRiepilogo: ${base}.txt`);
