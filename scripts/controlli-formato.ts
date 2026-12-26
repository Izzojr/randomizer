// Confronta con la ROM reale le ipotesi sui formati usate dai generatori.
import { u16, u32 } from "../src/core/binario.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { idDi, leggiFile, type Rom } from "../src/core/nds.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { postiSquadra } from "../src/dati/allenatori.ts";
import { posti } from "../src/dati/incontri.ts";
import { impara, leggiSpecie } from "../src/dati/specie.ts";
import { luoghiDelleZone } from "../src/dati/luoghi.ts";
import { luoghiQuarta } from "../src/dati/luoghi-quarta.ts";
import { rifornisciQuarta } from "../src/dati/negozi-quarta.ts";
import { correggiIntelligenza } from "../src/dati/intelligenza.ts";
import { correggiIntelligenzaQuarta } from "../src/dati/intelligenza-quarta.ts";
import { apriSpeciali } from "../src/dati/incontri-speciali.ts";
import { rigaDelRegalo, scriptMedaglia } from "../src/dati/regali.ts";
import { cambiaPunti, STARTER_ORIGINALI, trovaTipi } from "../src/dati/starter.ts";
import { leggiTesto } from "../src/dati/testo.ts";
import { QUARTA, QUINTA } from "../src/giochi/generazioni.ts";
import type { Profilo, ProfiloQuarta, ProfiloQuinta } from "../src/giochi/profili.ts";
import { vendiEvoluzioni } from "../src/dati/negozi.ts";
import { senzaScambi, strumentiPerEvolvere } from "../src/random/evoluzioni.ts";
import { nomiDa } from "../src/dati/nomi.ts";
import { negoziNelCodice } from "../src/random/genera.ts";
import { apriStoria, cambiaStarterQuarta, mettiRegaliQuarta } from "../src/random/storia-quarta.ts";

type Verifica = (nome: string, ok: boolean, dettaglio?: string, facoltativa?: boolean) => void;

export async function controllaFormati(rom: Rom, profilo: Profilo, verifica: Verifica) {
  // In Diamante, Perla e Platino i dati arrivano già tradotti nella forma della quinta generazione.
  const archivi = await apriArchivi(rom, profilo);
  const { statistiche, evoluzioni, testi, record, squadre } = archivi;
  const specie = leggiSpecie(statistiche, evoluzioni);
  const quarta = profilo.generazione === 4;
  const { mn, ultimaSpecie } = quarta ? QUARTA : QUINTA;

  const bulbasaur = [...statistiche.file[1]!.subarray(0, 8)];
  verifica("Statistiche e tipi di Bulbasaur",
    bulbasaur.join() === "45,49,49,45,65,65,11,3", bulbasaur.join());

  const evo = (id: number) =>
    specie[id]!.evoluzioni.map((e) => `${e.metodo}:${e.parametro}>${e.specie}`).join(" ");
  const attese: [number, RegExp][] = [
    [1, /^4:16>2$/], [64, /^5:0>65$/], [95, /^6:\d+>208$/], ...(quarta ? [] : [[588, /^7:0>589$/] as [number, RegExp]]),
    [79, /4:37>80.*6:\d+>199|6:\d+>199.*4:37>80/], [133, /8:84>134/],
  ];
  for (const [id, forma] of attese) verifica(`Evoluzione della specie ${id}`, forma.test(evo(id)), evo(id));
  console.log("       Scambi trovati:");
  for (const s of specie) {
    const scambi = s.evoluzioni.filter((e) => e.metodo >= 5 && e.metodo <= 7);
    if (scambi.length) console.log(`         ${s.id}: ${evo(s.id)}`);
  }

  verifica("MN: Squirtle impara Surf, Charmander no",
    impara(specie[7]!, mn.surf) && !impara(specie[4]!, mn.surf));
  verifica("MN: Charmander impara Taglio, Machop Forza",
    impara(specie[4]!, mn.taglio) && impara(specie[66]!, mn.forza));

  let posizioni = 0;
  const strani: string[] = [];
  archivi.incontri.file.forEach((zona, z) => {
    for (const p of posti(zona)) {
      const id = u16(zona, p.pos) & 0x7ff;
      if (!id) continue;
      posizioni++;
      const [min, max] = [zona[p.pos + 2]!, zona[p.pos + 3]!];
      if (id > ultimaSpecie || min < 1 || max > 100 || min > max) strani.push(`zona ${z}`);
    }
  });
  verifica(`Incontri selvatici (${posizioni} posti)`, strani.length === 0, strani.slice(0, 3).join());

  let mostri = 0, errati = 0;
  for (let i = 1; i < record.file.length; i++) {
    const squadra = squadre.file[i]!;
    for (const pos of postiSquadra(record.file[i]!, squadra)) {
      mostri++;
      const id = u16(squadra, pos + 4);
      if (id < 1 || id > ultimaSpecie || squadra[pos + 2]! < 1 || squadra[pos + 2]! > 100) errati++;
    }
  }
  verifica(`Squadre (${mostri} Pokémon)`, errati === 0, `${errati} voci strane`);
  // La prima lotta contro il rivale: devono comparire gli starter (495, 498, 501).
  const rivali = profilo.limiti.primeLotte.map((i) => (squadre.file[i] ? u16(squadre.file[i], 4) : "?"));
  console.log(`       Allenatori ${profilo.limiti.primeLotte.join(", ")} (rivale all'inizio?): specie ${rivali.join(", ")}`);

  const curve = archivi.esperienza.file;
  verifica("Curve esperienza", curve.length === 8 && curve.every((c) => c.length === 404),
    `livello 100: ${curve.map((c) => (c.length === 404 ? u32(c, 400) : "?")).join(", ")}`);

  const nomi = nomiDa(testi, profilo, "specie");
  verifica("Nomi dei Pokémon", nomi !== null && nomi[1] !== "",
    nomi ? [1, 94, quarta ? 387 : 495].map((i) => nomi[i]).join(", ") : "");
  // Lo strumento 84 è la Pietraidrica (in inglese Water Stone).
  const strumenti = nomiDa(testi, profilo, "strumenti");
  verifica("Nomi degli strumenti", strumenti !== null &&
    (profilo.lingua !== "italiano" || strumenti[84] === "Pietraidrica"), strumenti?.[84] ?? "");

  const italiano = profilo.lingua === "italiano";
  const mosse = nomiDa(testi, profilo, "mosse");
  verifica("Nomi delle mosse", mosse !== null && (!italiano || mosse[33] === "Azione"), mosse?.[33] ?? "");
  const allenatori = nomiDa(testi, profilo, "allenatori");
  const classi = nomiDa(testi, profilo, "classi");
  const primo = profilo.tappe[0]!.boss[0]![0]!;
  const suo = allenatori?.[primo] ?? "";
  verifica("Nomi degli allenatori", suo !== "" && (!italiano || profilo.tappe[0]!.nome.startsWith(suo)),
    `${classi?.[record.file[primo]![1]!] ?? "classe?"} ${suo}`);
  const luoghi = nomiDa(testi, profilo, "luoghi");
  const perEvolvere = strumentiPerEvolvere(senzaScambi({ ...evoluzioni, file: [...evoluzioni.file] }));
  if (profilo.generazione === 4) return controllaQuarta(rom, profilo, verifica, { testi, incontri: archivi.incontri, zoneNote: archivi.zoneNote, luoghi, perEvolvere });
  await controllaQuinta(rom, profilo, verifica, { testi, luoghi, perEvolvere });
}

interface Letti { luoghi: string[] | null; perEvolvere: number[] }

async function controllaQuarta(
  rom: Rom, profilo: ProfiloQuarta, verifica: Verifica, { testi, incontri, zoneNote, luoghi, perEvolvere }: Letti & { testi: Narc; incontri: Narc; zoneNote: boolean },
) {
  verifica("Ordine delle zone", zoneNote, zoneNote ? "" : "il viaggio si ricava dai livelli", true);
  const speciali = zoneNote ? await apriSpeciali(rom, profilo, incontri) : null;
  verifica("Alberi di miele, giardino, palude e Feebas", speciali !== null, speciali ? "" : "restano quelli originali", true);
  verifica("Script degli avversari", await correggiIntelligenzaQuarta(rom) !== null, "", true);
  const codice = await leggiCodice(rom);
  const mappe = luoghiQuarta(codice.dati, await leggiFile(rom, idDi(rom, profilo.mappe.elenco)), profilo);
  const dove = (zona: number) => (mappe.get(zona) ?? []).map((n) => luoghi?.[n]).join(" / ");
  verifica("Luoghi delle zone 140 e 141", dove(140) !== "" && (profilo.lingua !== "italiano" || dove(140) === "Percorso 201"),
    `${dove(140)}, ${dove(141)}`, true);
  const negozi = rifornisciQuarta(codice, apriNarc(await leggiFile(rom, idDi(rom, profilo.negozi.strumenti))), profilo.negozi,
    { riforniti: true, evoluzioni: perEvolvere });
  verifica("Negozi", negozi !== null, negozi ? `${negozi.elenco.length} si possono rifornire` : "restano quelli originali", true);
  const venduti = negozi?.evoluzioni.flatMap((v) => v.oggetti).length ?? 0;
  verifica("Strumenti per evolvere", venduti === perEvolvere.length, `${venduti} su ${perEvolvere.length} in vendita`, true);
  const storia = await apriStoria(rom, profilo, testi);
  const starter = storia && await cambiaStarterQuarta(rom, profilo, storia, [1, 252, 493]);
  verifica("Starter: schermata della scelta e script", !!starter, starter ? "" : "restano i tre originali", true);
  if (starter) verifica("Starter: nomi nei dialoghi", !starter.nomiVecchi, starter.nomiVecchi ? "qualcuno resta quello originale" : "", true);
  const palestre = profilo.tappe.flatMap((t, medaglia) => (t.lega || t.finale ? [] : [{ medaglia, specie: 64, livello: 30 }]));
  const regali = storia ? await mettiRegaliQuarta(rom, profilo, storia, palestre) : [];
  verifica("Regali dei capipalestra", regali.length === palestre.length, `${regali.length} palestre su ${palestre.length}`, true);
}

async function controllaQuinta(
  rom: Rom, profilo: ProfiloQuinta, verifica: Verifica, { testi, luoghi, perEvolvere }: Letti & { testi: Narc },
) {
  const italiano = profilo.lingua === "italiano";
  const apri = async (n: keyof ProfiloQuinta["archivi"]) => apriNarc(await leggiFile(rom, idDi(rom, profilo.archivi[n])));
  const mappe = apriNarc(await leggiFile(rom, idDi(rom, profilo.mappe.percorso))).file[0]!;
  const zona = profilo.tappe[0]!.luoghi[0]?.[0] ?? 0;
  const dove = (luoghiDelleZone(mappe, profilo.mappe.bit).get(zona) ?? []).map((n) => luoghi?.[n]).join(" / ");
  verifica(`Luogo della zona ${zona}`, dove !== "" && (!italiano || zona !== 128 || dove === "Percorso 19"), dove);
  const scriptIn = async (percorso: string) => {
    try {
      return correggiIntelligenza(apriNarc(await leggiFile(rom, idDi(rom, percorso))));
    } catch {
      return { attaccoMigliore: false, aperture: false };
    }
  };
  const { attaccoMigliore, aperture } = await scriptIn(profilo.intelligenza);
  // Nei seguiti sono script già visti e provati; in Nero e Bianco, se sono diversi, si gioca senza.
  const nuovo = profilo.starter.punti !== undefined;
  verifica("Script che valuta gli attacchi", attaccoMigliore, "", nuovo);
  verifica("Script che prepara il campo", aperture, "", nuovo);
  if (!attaccoMigliore) {
    for (const percorso of rom.percorsi.keys()) {
      if ((await scriptIn(percorso)).attaccoMigliore) console.log(`       Quegli script si trovano in ${percorso}`);
    }
  }
  if (profilo.starter.punti) {
    let motivo = "";
    try {
      cambiaPunti(await apri("script"), profilo.starter.punti, STARTER_ORIGINALI);
    } catch (e) {
      motivo = String(e);
    }
    verifica("Punti in cui si ricevono gli starter", motivo === "", motivo, true);
    const storia = apriNarc(await leggiFile(rom, idDi(rom, profilo.starter.storia))).file[profilo.starter.testo];
    const tipi = storia ? trovaTipi(testi, storia, profilo.starter.riga) : null;
    verifica("Testi sui tipi degli starter", tipi !== null, tipi ? [11, 9, 10].map((t) => tipi[t]).join(", ") : "", true);
  }
  if ("overlay" in profilo.negozi) {
    const negozi = await negoziNelCodice(rom, profilo.negozi, { riforniti: true, evoluzioni: perEvolvere });
    verifica("Negozi", negozi !== null, negozi ? `${negozi.elenco.length} si possono rifornire` : "restano quelli originali", true);
    const venduti = negozi?.evoluzioni.flatMap((v) => v.oggetti).length ?? 0;
    verifica("Strumenti per evolvere", venduti === perEvolvere.length, `${venduti} su ${perEvolvere.length} in vendita`, true);
  } else {
    const { merce, dimensioni, strumenti } = profilo.negozi;
    const file = async (percorso: string) => leggiFile(rom, idDi(rom, percorso));
    const vendita = vendiEvoluzioni(
      apriNarc(await file(merce)), await file(dimensioni), apriNarc(await file(strumenti)), profilo.negozi, perEvolvere);
    verifica("Strumenti per evolvere", vendita !== null, vendita ? "in vendita a Libecciopoli" : "il venditore di aromi non è quello previsto", true);
  }
  if (profilo.regali) {
    const storia = apriNarc(await leggiFile(rom, idDi(rom, profilo.regali.storia))).file[profilo.regali.file];
    verifica("Messaggio dei regali", storia !== undefined && rigaDelRegalo(leggiTesto(storia)[profilo.regali.riga]));
    const script = await apri("script");
    const mancanti = [0, 1, 2, 3, 4, 5, 6, 7].filter((m) => scriptMedaglia(script, m) < 0);
    verifica("Script delle otto medaglie", mancanti.length === 0, mancanti.map((m) => `manca la ${m + 1}`).join());
  }
}
