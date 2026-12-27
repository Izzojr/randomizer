// Un solo comando per preparare le prove: controlla la ROM e crea le versioni da giocare.
//   npm run serata
// Cerca la ROM in ../Originale e scrive in ../Lavoro. L'originale viene solo letta.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openAsBlob, readdirSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { scriviU16, u16, type Byte } from "../src/core/binario.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { apriNarc, salvaNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { costruisciRom, inizioAreaDsi } from "../src/core/patch.ts";
import { CON_MOSSE, CON_STRUMENTO, passo, postiSquadra } from "../src/dati/allenatori.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { correggiIntelligenza } from "../src/dati/intelligenza.ts";
import { correggiIntelligenzaQuarta } from "../src/dati/intelligenza-quarta.ts";
import { aggiungiRegalo, scriptMedaglia } from "../src/dati/regali.ts";
import { generazioneDi } from "../src/giochi/generazioni.ts";
import { riconosci } from "../src/giochi/profili.ts";
import { generaRom } from "../src/random/genera.ts";
import { apriStoria, codiceEMappe, mettiRegaliQuarta, salvaStoria } from "../src/random/storia-quarta.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { INTELLIGENZA_APERTURE, INTELLIGENZA_PIENA } from "../src/random/studiate.ts";
import { salva } from "./file.ts";

const [cartellaOrigine = "../Originale", cartellaUscita = "../Lavoro"] = process.argv.slice(2);

/** Le ROM da provare. "veloce": avversari al livello 3; alla prima palestra una strategia e un regalo. */
const PROVE = [
  // Nella quarta generazione anche gli starter sono nuovi, perché lì sono da provare.
  { nome: "PROVA-VELOCE2", codice: "P3.L2.E1.G0.W0.X0.A1.N2.R0.S0.VELOCE2", quarta: "P3.L2.E1.G0.W0.X0.A1.N2.R0.S1.VELOCE2", veloce: true },
  { nome: "HARDCORE9", codice: "P6.L4.E1.G0.W10.X1.A0.N0.R1.S0.HARDCORE9", quarta: "P6.L4.E1.G0.W10.X1.A0.N0.R1.S0.HARDCORE9", veloce: false },
];
const LIVELLO_VELOCE = 3;
/** Kadabra al livello 36: sale di un livello e deve diventare Alakazam, senza scambio. */
const REGALO_VELOCE = { specie: 64, livello: 36 };
const MEDAGLIE_VELOCI = [0, 1];
/**
 * La prima palestra mostra subito le strategie: Politoed prepara la pioggia con Pioggiadanza e Bronzor la Distortozona.
 * Il Focalnastro li fa resistere al primo colpo, altrimenti non farebbero in tempo.
 */
const FOCALNASTRO = 275;
const PALESTRA_VELOCE = [
  { specie: 186, mosse: [240, 145] },
  { specie: 436, mosse: [433, 93] },
];

function esci(messaggio: string): never {
  console.error(`\nERRORE: ${messaggio}`);
  process.exit(1);
}

if (!existsSync(cartellaOrigine)) esci(`Non trovo la cartella ${resolve(cartellaOrigine)}.`);
mkdirSync(cartellaUscita, { recursive: true });
const trovate = readdirSync(cartellaOrigine).filter((f) => f.toLowerCase().endsWith(".nds"));
const riconosciute: { file: string; blob: Blob; nome: string; quarta: boolean }[] = [];
for (const file of trovate) {
  const percorso = join(cartellaOrigine, file);
  try {
    const blob = await openAsBlob(percorso);
    const { nome, generazione } = riconosci(await apriRom(blob));
    riconosciute.push({ file: percorso, blob, nome, quarta: generazione === 4 });
  } catch (e) {
    console.log(`Salto ${file}: ${(e as Error).message}`);
  }
}
if (riconosciute.length === 0) esci(`Nessuna ROM riconosciuta in ${resolve(cartellaOrigine)}.`);

for (const { file, blob, nome, quarta } of riconosciute) {
  console.log(`\n=== ${nome} ===`);
  const controllo = spawnSync(process.execPath, [new URL("prova-rom.ts", import.meta.url).pathname, file], { encoding: "utf8" });
  const righe = controllo.stdout.split("\n");
  const problemi = righe.filter((r) => r.startsWith("ERRORE"));
  if (controllo.status !== 0) {
    esci(`La ROM non supera i controlli.\n${problemi.join("\n") || controllo.stderr}`);
  }
  const avvisi = righe.filter((r) => r.startsWith("AVVISO"));
  console.log(avvisi.length === 0 ? "Controlli sulla ROM originale: tutti superati."
    : `Controlli principali superati. Queste funzioni invece non ci saranno:\n${avvisi.join("\n")}`);

  for (const prova of PROVE) {
    // Con più giochi nella cartella, ogni gioco ha i suoi file.
    const base = join(cartellaUscita, riconosciute.length > 1 ? `${(await apriRom(blob)).codice}-${prova.nome}` : prova.nome);
    if (existsSync(`${base}.nds`)) {
      console.log(`${prova.nome}: esiste già, non la tocco.`);
      continue;
    }
    const { rom, riepilogo } = await generaRom(blob, opzioniDa(quarta ? prova.quarta : prova.codice)!);
    const finale = prova.veloce ? await accelera(rom) : rom;
    await salva(finale, `${base}.nds`);
    const errori = await controlla(await openAsBlob(`${base}.nds`));
    if (errori.length > 0) {
      await rm(`${base}.nds`); // appena creata da questo comando
      esci(`${prova.nome} non supera i controlli:\n- ${errori.join("\n- ")}`);
    }
    await writeFile(`${base}.txt`, testoRiepilogo(riepilogo));
    const segreti = testoBoss(riepilogo);
    if (segreti && !prova.veloce) await writeFile(`${base}-boss.txt`, segreti);
    const regali = prova.veloce ? "" : `, regali: ${riepilogo.regali.length} su 4`;
    console.log(`${prova.nome}: creata e riletta senza errori${regali}.`);
  }
}
console.log(`\nLe ROM sono in ${resolve(cartellaUscita)}.`);

/** Per arrivare in fretta alla prima palestra e vedere subito regalo ed evoluzione. */
async function accelera(blob: Blob): Promise<Blob> {
  const rom = await apriRom(blob);
  const profilo = riconosci(rom);
  const apri = async (percorso: string): Promise<[number, Narc]> => {
    const id = idDi(rom, percorso);
    return [id, apriNarc(await leggiFile(rom, id))];
  };
  const archivi = await apriArchivi(rom, profilo);
  const { record, squadre } = archivi;
  squadre.file.forEach((squadra, i) => {
    const nuova = squadra.slice();
    for (const pos of postiSquadra(record.file[i]!, squadra)) nuova[pos + 2] = Math.min(squadra[pos + 2]!, LIVELLO_VELOCE);
    squadre.file[i] = nuova;
  });
  const sfida = () => profilo.tappe[0]!.boss.flat().filter((id) => record.file[id]).forEach((id) => {
    record.file[id] = conStrategia(record.file[id]!);
    squadre.file[id] = squadraVeloce();
  });
  if (profilo.generazione === 4) {
    const pensieri = await correggiIntelligenzaQuarta(rom);
    if (pensieri) sfida();
    else console.log("ATTENZIONE: in questo gioco gli avversari non useranno le strategie. Il resto si può provare.");
    const nuovi = archivi.salva();
    if (pensieri) nuovi.set(pensieri.id, pensieri.dati);
    const storia = await apriStoria(rom, profilo, archivi.testi);
    const { messi } = storia ? await mettiRegaliQuarta(rom, profilo, (await codiceEMappe(rom, profilo)).mappe, storia, MEDAGLIE_VELOCI.map((medaglia) => ({ medaglia, ...REGALO_VELOCE }))) : { messi: [] };
    if (storia && messi.length > 0) for (const [id, dati] of salvaStoria(storia)) nuovi.set(id, dati);
    if (messi.length < MEDAGLIE_VELOCI.length) console.log(`ATTENZIONE: regali nelle prime palestre: ${messi.length} su ${MEDAGLIE_VELOCI.length}.`);
    return costruisciRom(rom, nuovi, pensieri ? [pensieri.voce] : []);
  }
  const modifiche = new Map<number, Byte>();
  const [idRecord, idSquadre] = [idDi(rom, profilo.archivi.allenatori), idDi(rom, profilo.archivi.squadre)];
  const [idScelte, scelte] = await apri(profilo.intelligenza);
  if (!correggiIntelligenza(scelte).aperture) {
    if (!profilo.starter.punti) esci("Lo script delle strategie è diverso dal previsto.");
    console.log("ATTENZIONE: in questo gioco gli avversari non useranno le strategie. Il resto si può provare.");
  } else {
    modifiche.set(idScelte, salvaNarc(scelte));
    sfida();
    modifiche.set(idRecord, salvaNarc(record));
  }
  modifiche.set(idSquadre, salvaNarc(squadre));
  const [idScript, script] = await apri(profilo.archivi.script);
  // In Nero e Bianco la prima palestra ha tre capipalestra e una scena diversa: il regalo di prova arriva dalla seconda.
  for (const medaglia of profilo.starter.punti ? MEDAGLIE_VELOCI.slice(1) : MEDAGLIE_VELOCI) {
    const numero = scriptMedaglia(script, medaglia);
    const nuovo = numero < 0 ? null : aggiungiRegalo(script.file[numero]!, medaglia, REGALO_VELOCE, profilo.regali);
    if (!nuovo) esci(`Script della palestra ${medaglia + 1} diverso dal previsto: il regalo non si può aggiungere.`);
    script.file[numero] = nuovo;
  }
  modifiche.set(idScript, salvaNarc(script));
  return costruisciRom(rom, modifiche);
}

function conStrategia(scheda: Byte): Byte {
  const nuova = scheda.slice();
  nuova[0] = scheda[0]! | CON_MOSSE | CON_STRUMENTO;
  nuova[3] = PALESTRA_VELOCE.length;
  nuova[12] = scheda[12]! | INTELLIGENZA_PIENA;
  nuova[13] = scheda[13]! | INTELLIGENZA_APERTURE;
  return nuova;
}

function squadraVeloce(): Byte {
  const lungo = passo(CON_MOSSE | CON_STRUMENTO);
  const squadra = new Uint8Array(lungo * PALESTRA_VELOCE.length);
  PALESTRA_VELOCE.forEach(({ specie, mosse }, i) => {
    const pos = i * lungo;
    squadra[pos + 2] = LIVELLO_VELOCE;
    scriviU16(squadra, pos + 4, specie);
    scriviU16(squadra, pos + 8, FOCALNASTRO);
    mosse.forEach((mossa, k) => scriviU16(squadra, pos + 10 + k * 2, mossa));
  });
  return squadra;
}

/** Rilegge la ROM appena scritta come farebbe il gioco. */
async function controlla(blob: Blob): Promise<string[]> {
  const errori: string[] = [];
  const rom = await apriRom(blob);
  const profilo = riconosci(rom);
  if (!rom.crcValido) errori.push("intestazione con CRC sbagliato");
  const areaDsi = inizioAreaDsi(rom) ?? Infinity;
  if (rom.fat.some((f) => f.fine > areaDsi)) errori.push("un file finisce in una zona che il DS non legge");
  const ordinati = rom.fat.filter((f) => f.fine > f.inizio).sort((a, b) => a.inizio - b.inizio);
  if (ordinati.some((f, i) => i > 0 && f.inizio < ordinati[i - 1]!.fine)) errori.push("due file si sovrappongono");
  const { record, squadre } = await apriArchivi(rom, profilo);
  const { ultimaSpecie } = generazioneDi(profilo);
  const strani = squadre.file.flatMap((squadra, i) => postiSquadra(record.file[i]!, squadra).filter((pos) => {
    const [livello, specie] = [squadra[pos + 2]!, u16(squadra, pos + 4)];
    return livello < 1 || livello > 100 || specie > ultimaSpecie;
  }).map(() => i));
  if (strani.length > 0) errori.push(`squadre non valide: ${[...new Set(strani)].slice(0, 5).join(", ")}`);
  for (const percorso of Object.values(profilo.archivi)) apriNarc(await leggiFile(rom, idDi(rom, percorso)));
  await leggiCodice(rom); // se il codice compresso è rovinato, qui si ferma
  return errori;
}
