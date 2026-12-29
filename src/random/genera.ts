import { u16, u32, type Byte } from "../core/binario.ts";
import { apriBlz, chiudiBlz } from "../core/compressione.ts";
import { chiudiCodice, leggiCodice, type Codice } from "../core/codice.ts";
import { ErroreRom } from "../core/errori.ts";
import { ispeziona } from "../core/ispezione.ts";
import { apriNarc, salvaNarc, type Narc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { idFile, overlayCompresso, segnaOverlay, voceCompressa, voceNonCompressa, voceOverlay } from "../core/overlay.ts";
import { costruisciRom, margine, puoCrescere, type Pezzo } from "../core/patch.ts";
import { FORMATO_LIBERO, puntiAllenamento, ritocchiAllenamento } from "../dati/allenamento.ts";
import { alzaPremiQuarta, alzaPremiQuinta } from "../dati/premi.ts";
import { CON_MOSSE, CON_STRUMENTO, postiSquadra } from "../dati/allenatori.ts";
import { apriArchivi, apriArchivio, narcOppureNiente } from "../dati/archivi.ts";
import { posti } from "../dati/incontri.ts";
import { apriSpeciali, type NomeSpeciale } from "../dati/incontri-speciali.ts";
import { luoghiDelleZone } from "../dati/luoghi.ts";
import { luoghiQuarta, type Mappa } from "../dati/luoghi-quarta.ts";
import {
  arricchisciMeandri, riempiTutto, rifornisci, rifornisciPrimi, vendiEvoluzioni, type MerceVoluta, type NegozioNuovo, type Pieni,
} from "../dati/negozi.ts";
import { rifornisciQuarta } from "../dati/negozi-quarta.ts";
import { leggiMosse } from "../dati/mosse.ts";
import { correggiIntelligenza } from "../dati/intelligenza.ts";
import { correggiIntelligenzaQuarta } from "../dati/intelligenza-quarta.ts";
import { correggiCambiQuinta } from "../dati/cambi.ts";
import { mosseImprecise, scriviRagionamento } from "../dati/ragionamento.ts";
import { assemblaByte } from "../dati/script.ts";
import { aggiungiRegalo, rigaDelRegalo, scriptMedaglia, type Regalo } from "../dati/regali.ts";
import { impara, leggiSpecie, type Specie } from "../dati/specie.ts";
import {
  cambiaConsegna, cambiaNomeRivale, cambiaPunti, cambiaTipi, cambiaValigetta, cambiaVersi, patratVisto, trovaTipi, type Terna,
} from "../dati/starter.ts";
import { linguaDeiTesti, nomiDa } from "../dati/nomi.ts";
import { leggiTesto } from "../dati/testo.ts";
import { generazioneDi, type Generazione } from "../giochi/generazioni.ts";
import { mettiComodita, type EsitoComodita } from "./comodita.ts";
import { mescolaIdentita, STATISTICHE_QUARTA, STATISTICHE_QUINTA, uovaRapide } from "./identita.ts";
import { cambiaATerra, cambiaScambi, mettiBox, type AltriCambi } from "./altri-cambi.ts";
import type { DatiStarter, NegoziNelCodice, Profilo, ProfiloQuarta, ProfiloQuinta, Regione } from "../giochi/profili.ts";
import { mettiEsperienza } from "./condivisione.ts";
import { componiAtlante, type Atlante } from "./atlante.ts";
import { velocizzaEsperienza } from "./esperienza.ts";
import { senzaScambi, strumentiPerEvolvere, type EvoluzioneCambiata } from "./evoluzioni.ts";
import { analizzaFamiglie } from "./famiglie.ts";
import { luoghiPerTappa, preparaSfidanti } from "./giocatore.ts";
import { livelloAllenatore } from "./livelli.ts";
import { generaLotte, tipoDiSquadra, type RiepilogoLotte } from "./lotte.ts";
import { fermaAvversari, fileDellaForma, mossePiuUtili, type MosseDiSpecie } from "./mosse-utili.ts";
import { codiceDa, negoziRiforniti, NOMI_EXTRA, VOLTE_PREMI, type Extra, type Opzioni } from "./opzioni.ts";
import { cambiaPalestre, type PalestraCambiata } from "./palestre.ts";
import { scegliRegali } from "./regali.ts";
import { scegliStarter } from "./starter.ts";
import { grandezza, regolePer } from "./strategia.ts";
import { apriStoria, cambiaStarterQuarta, codiceEMappe, mettiRegaliQuarta, salvaStoria } from "./storia-quarta.ts";
import { generaPercorsi, poolSpecie, type ZonaCambiata } from "./percorsi.ts";
import type { Appuntamento } from "./studiate.ts";

export interface Riepilogo {
  codice: string;
  opzioni: Opzioni;
  zone: ZonaCambiata[];
  lotte: RiepilogoLotte;
  evoluzioni: EvoluzioneCambiata[];
  /** I tre starter nuovi; null se sono quelli del gioco. */
  starter: Terna | null;
  /** Vero se si volevano starter nuovi ma in questa ROM non è stato possibile. */
  starterAssenti: boolean;
  /** Vero se gli starter sono nuovi ma qualche dialogo può ancora nominare quelli originali. */
  nomiVecchi: boolean;
  /** Zone in più per alberi di miele e simili: numero della zona, nome e, se si sa, luogo. */
  speciali: Map<number, { nome: NomeSpeciale; luogo: string }>;
  /** Vero se in questa ROM quegli incontri dovevano cambiare ma non è stato possibile. */
  specialiOriginali: boolean;
  regione: Regione | null;
  /** Negozi con merce nuova; vuoto se sono quelli originali. */
  negozi: NegozioNuovo[];
  /** Vero se i negozi andavano riforniti ma in questa ROM non è stato possibile. */
  negoziAssenti: boolean;
  /** Vero se gli allenatori pagano di più; null se non era previsto. */
  premi: boolean | null;
  /** Dove si comprano gli strumenti per le evoluzioni senza scambi. */
  venditaEvoluzioni: NegozioNuovo[];
  /** Gli avversari in vantaggio preferiscono l'attacco più forte. */
  attaccoMigliore: boolean;
  /** Vero se in questa ROM gli avversari ragionano sulla situazione, non solo sul danno. */
  ragiona: boolean;
  /** Vero se sanno anche ritirare un Pokémon per mandare il compagno giusto; null se non era previsto. */
  cambi: boolean | "ragionati" | null;
  /** Vero se anche i Pokémon degli avversari hanno punti allenamento; null se non era previsto. */
  allenati: boolean | null;
  /** Vero se gli avversari sanno anche preparare il campo con le mosse, non solo con le abilità. */
  aperture: boolean;
  /** Pokémon in regalo e dopo quale boss arrivano. */
  regali: (Regalo & { tappa: string })[];
  /** Vero se il regalo arriva con la MT e, con la squadra piena, bisogna fare posto e tornare. */
  regaliConMt: boolean;
  /** Vero se con la squadra piena è il capopalestra ad aprire il Box. */
  regaliConBox: boolean;
  /** Che cosa impara ogni specie e il livello dell'ultima mossa; null se è tutto come nel gioco originale. */
  mosseUtili: { ultima: number; elenchi: MosseDiSpecie[] } | null;
  /** Livello del Pokémon più forte di ogni capopalestra; vuoto se le lotte sono originali. */
  limiti: { nome: string; livello: number }[];
  /** Palestre che hanno cambiato tipo: numero del capopalestra, tipo di prima e di adesso. */
  palestre: PalestraCambiata[];
  /** Specie selvatiche che possono imparare le mosse per avanzare. */
  mn: { taglio: number; surf: number; forza: number };
  /** Squadre complete dei boss della storia, per il file con le anticipazioni; vuoto se sono originali. */
  boss: { tappa: string; allenatore: number; pokemon: Schierato[] }[];
  /** Zone degli incontri aperte prima di ogni boss, in ordine di viaggio. */
  viaggio: { tappa: string; zone: number[] }[];
  /** Nomi presi dalla ROM, nella lingua del gioco; null se non trovati. */
  nomi: string[] | null;
  strumenti: string[] | null;
  mosse: string[] | null;
  abilita: string[] | null;
  /** Nome del luogo di ogni zona di incontri. */
  luoghi: Map<number, string>;
  /** Classe e nome di ogni allenatore, per esempio "Capopalestra Komor". */
  allenatori: Map<number, string>;
  /** Comodità messe nella ROM e quelle che non è stato possibile mettere. */
  comodita: EsitoComodita;
  /** Scambi con i personaggi e oggetti a terra. */
  altri: AltriCambi;
  /** Tipi e abilità nuovi di ogni specie; vuoto se sono quelli del gioco. */
  identita: { specie: number; tipi: number[]; abilita: number[] }[];
}
/** Le squadre degli allenatori prendono quasi tutto il tempo. */
const [PRIMA_DELLE_LOTTE, DOPO_LE_LOTTE] = [0.1, 0.95];

export interface Schierato { specie: number; livello: number; strumento: number; mosse: number[] }

/**
 * `prova`: 0 di solito. Sale quando il codice principale, compresso in HeartGold e SoulSilver, non torna alla lunghezza
 * di prima: con 1 i negozi si riforniscono in modo più semplice, con 2 starter e negozi restano quelli originali.
 */
export async function generaRom(
  blob: Blob, o: Opzioni,
  /** Riceve a che punto è la creazione, da 0 a 1. */
  avanza: (parte: number) => void = () => {}, prova: 0 | 1 | 2 = 0,
): Promise<{ rom: Blob; profilo: Profilo; riepilogo: Riepilogo; atlante: Atlante }> {
  const toccaCodice = prova < 2;
  const { rom, profilo } = await ispeziona(blob);
  // I Meandri Nascosti esistono solo nella quinta generazione.
  const quinta = profilo.generazione === 5 ? profilo : null;
  const generazione = generazioneDi(profilo);
  const quarta = profilo.generazione === 4 ? { profilo, ...await codiceEMappe(rom, profilo) } : null;
  const forma = quinta ? STATISTICHE_QUINTA : STATISTICHE_QUARTA;
  const nuoveIdentita = o.extra.includes("tipi") || o.extra.includes("abilita");
  const archivi = await apriArchivi(rom, profilo, (statistiche, evoluzioni) => {
    if (nuoveIdentita) mescolaIdentita(statistiche, evoluzioni, o, forma);
    if (o.extra.includes("uova")) uovaRapide(statistiche, forma);
    return nuoveIdentita || o.extra.includes("uova");
  });
  const { statistiche, evoluzioni, incontri, record, squadre, esperienza, testi, mosseApprese, mosse } = archivi;

  // Le specie si leggono prima di toccare le evoluzioni: le scelte partono dai dati originali.
  const specie = leggiSpecie(statistiche, evoluzioni);
  const vere = nuoveIdentita && archivi.statisticheVere ? leggiSpecie(archivi.statisticheVere, evoluzioni) : null;
  if (vere && o.extra.includes("tipi")) specie.forEach((s, id) => { s.tipiOriginali = vere[id]!.tipi; });
  const famiglie = analizzaFamiglie(specie);
  const livelloDi = (id: number) => {
    const [scheda, squadra] = [record.file[id], squadre.file[id]];
    return scheda && squadra ? Math.max(0, ...postiSquadra(scheda, squadra).map((p) => squadra[p + 2]!)) : 0;
  };
  const tappe = archivi.zoneNote ? profilo.tappe : profilo.tappe.map((t) => ({ ...t, luoghi: [] }));
  const luoghi = luoghiPerTappa(tappe, incontri, (t) => Math.max(...t.boss.map(([id]) => livelloDi(id!))));
  const tipoDi = (id: number) => profilo.limiti.temi?.[id]
    ?? tipoDiSquadra(schierati(record.file[id], squadre.file[id]).flatMap((p) => specie[p.specie] ?? []));
  const regole = regolePer(o);
  const palestre = regole?.cambiaPalestre && profilo.limiti.palestre ? cambiaPalestre(profilo.limiti.palestre, {
    tipoDi, livelloDi: (id) => livelloAllenatore(livelloDi(id), o.lotte, o.livelli), quantiDi: (id) => grandezza(regole, "boss", livelloDi(id)),
    pool: poolSpecie(specie, false), famiglie, seme: o.seme,
  }) : null;
  const limitiLotte = palestre ? { ...profilo.limiti, temi: { ...profilo.limiti.temi, ...palestre.temi } } : profilo.limiti;
  /** Tipo usato da ogni boss: serve solo se la tappa ne ha uno. */
  const tipi = profilo.tappe.map(({ boss }) => (boss.length === 1 ? palestre?.temi[boss[0]![0]!] ?? tipoDi(boss[0]![0]!) : null));
  const speciali = quarta && archivi.zoneNote ? await apriSpeciali(rom, quarta.profilo, incontri, quarta.mappe) : null;
  const quanteZone = incontri.file.length;
  const zoneSpeciali = new Map(speciali?.zone.map((z, i) => [quanteZone + i, z]));
  incontri.file.push(...[...zoneSpeciali.values()].map((z) => z.dati));
  const datiMosse = leggiMosse(mosseApprese, mosse, generazione);
  const zone = generaPercorsi(
    incontri, specie, o, luoghi.map((tratto, i) => ({ zone: tratto.flat(), luoghi: tratto, tipo: tipi[i]! })),
    new Set([...zoneSpeciali].flatMap(([zona, { premio }]) => (premio ? [zona] : []))), datiMosse,
  );
  avanza(PRIMA_DELLE_LOTTE);
  const scelti = scegliStarter(specie, o, datiMosse.potenza, generazione.ultimaSpecie);
  // Nella quarta generazione gli starter si possono cambiare solo se il codice è quello previsto: va saputo subito.
  const storia = quarta && (scelti || o.regali) ? await apriStoria(rom, quarta.profilo, testi) : null;
  const sceltaQuarta = quarta && storia && scelti && toccaCodice
    ? await cambiaStarterQuarta(rom, quarta.profilo, quarta.codice, storia, scelti) : null;
  const starter = quinta || sceltaQuarta ? scelti : null;
  const primi = () => profilo.limiti.primeLotte.map((id) => squadre.file[id] ? u16(squadre.file[id], 4) : 0);
  const rivalePrima = primi();
  const terna = starter ?? generazione.starter;
  const idIntelligenza = quinta && o.lotte >= 3 ? rom.percorsi.get(quinta.intelligenza) : undefined;
  const scelte = idIntelligenza === undefined ? null : await narcOppureNiente(rom, idIntelligenza);
  // Prima della versione 3 gli avversari cercavano solo il danno più alto: i codici già condivisi restano così.
  const ragionamento = o.lotte >= 3 && o.versione >= 3
    ? scriviRagionamento(profilo.generazione, mosseImprecise(datiMosse, mosse.file.length)) : null;
  const nelCodice = !quinta && o.lotte >= 3 ? await correggiIntelligenzaQuarta(rom, ragionamento, o.versione >= 7) : null;
  const intelligenza = scelte ? correggiIntelligenza(scelte, ragionamento && assemblaByte(ragionamento))
    : { attaccoMigliore: nelCodice !== null, aperture: nelCodice !== null, ragiona: nelCodice?.ragiona ?? false };
  // Con "Mosse più utili" chi gioca colpisce meglio: i boss di Difficile e Hardcore scelgono la squadra sapendolo, altrimenti
  // sarebbe la difficoltà a scendere. Le loro mosse restano quelle di sempre.
  const utiliPer = (lega: number) => mossePiuUtili(mosseApprese, specie, famiglie, datiMosse, generazione.ultimaSpecie, o.seme, lega);
  const mosseDiChiGioca = o.extra.includes("mosse") && o.lotte >= 3
    ? leggiMosse(utiliPer(ultimaPrimaDellaLega(profilo.tappe, (id) => livelloAllenatore(livelloDi(id), o.lotte, o.livelli))).mosseApprese, mosse, generazione)
    : datiMosse;
  // Se gli avversari avranno punti allenamento si decide prima: chi prepara le squadre deve saperlo.
  const codicePerSquadre = regole?.allenati && toccaCodice ? quarta?.codice ?? await leggiCodice(rom) : null;
  const puntiNelCodice = codicePerSquadre && puntiAllenamento(codicePerSquadre.dati, profilo.generazione, { versione: o.versione });
  const ritocchiSquadre = puntiNelCodice && ritocchiAllenamento(puntiNelCodice, o.versione);
  const lotte = generaLotte(record, squadre, specie, o, {
    mosse: datiMosse, limiti: limitiLotte, starter: terna,
    sfidanti: luoghi.length === 0 ? null
      : preparaSfidanti(incontri, luoghi, specie, famiglie, mosseDiChiGioca, terna, o.seme),
    appuntamenti: appuntamentiDi(profilo), aperture: intelligenza.aperture, allenati: ritocchiSquadre !== null, generazione,
    avanza: (parte) => avanza(PRIMA_DELLE_LOTTE + parte * (DOPO_LE_LOTTE - PRIMA_DELLE_LOTTE)),
  });
  const rivaleDopo = primi();
  const fileDi = (id: number, forma: number) => fileDellaForma(id, forma, archivi.statistiche, profilo.generazione);
  // Chi è rimasto com'era e usa il formato che serve libero: gli si scrivono le mosse che avrebbe usato comunque.
  if (ritocchiSquadre) fermaAvversari(record, squadre, mosseApprese, fileDi, FORMATO_LIBERO);
  velocizzaEsperienza(esperienza, o.esperienza);
  // Le mosse che si imparano cambiano solo adesso: tutte le scelte, dai selvatici agli avversari, sono già fatte su quelle originali.
  const ultima = ultimaPrimaDellaLega(profilo.tappe, livelloDi);
  const mosseUtili = o.extra.includes("mosse") ? utiliPer(ultima) : null;
  if (mosseUtili) {
    fermaAvversari(record, squadre, mosseApprese, fileDi);
  }
  if (generazione.premioInScheda && o.premi !== "normali") alzaPremiQuinta(record, VOLTE_PREMI[o.premi]);
  const cambiate = o.evoluzioniSenzaScambi ? senzaScambi(evoluzioni, generazione.senzaLuoghi) : [];

  const modifiche = archivi.salva();
  if (mosseUtili) modifiche.set(...archivi.salvaMosseApprese(mosseUtili.mosseApprese));
  if (speciali && o.percorsi > 1) {
    for (const [id, dati] of speciali.salva(incontri.file.slice(quanteZone))) modifiche.set(id, dati);
  }
  const altri: Pezzo[] = [];
  /** Modifiche al codice principale. */
  const nelCodicePrincipale: Pezzo[] = [];
  // Il posto della funzione nuova è libero solo se nessuna squadra usa quel formato.
  const allenati = ritocchiSquadre !== null && !record.file.some((f) => f[3]! > 0 && f[0] === FORMATO_LIBERO);
  if (allenati) nelCodicePrincipale.push(...ritocchiSquadre.map(([pos, dati]) => ({ inizio: codicePerSquadre!.inizio + pos, dati: dati as Byte })));
  const regali: (Regalo & { medaglia: number })[] = [];
  let regaliConBox = false;
  const voluti = !o.regali ? [] : scegliRegali(
    generazione.tappeConRegalo.map((medaglia) => ({
      medaglia, livello: Math.max(1, livelloDi(profilo.tappe[medaglia]!.boss[0]![0]!) - 2),
      prossimoTipo: tipi[medaglia + 1] ?? null,
    })), specie, famiglie, o, { starter: terna, selvatici: selvaticiIn(incontri) },
  );
  if (quarta && storia) {
    if (sceltaQuarta) {
      modifiche.set(...sceltaQuarta.overlay);
      altri.push(sceltaQuarta.voce);
      nelCodicePrincipale.push(...sceltaQuarta.nelCodice);
    }
    const { messi, conBox } = await mettiRegaliQuarta(rom, quarta.profilo, quarta.mappe, storia, voluti);
    regali.push(...messi);
    regaliConBox = conBox;
    for (const [id, dati] of salvaStoria(storia)) modifiche.set(id, dati);
  }
  if (quinta) {
    const { pezzi, ricevuti } = await cambiaScript(rom, quinta, testi, specie, starter, modifiche, {
      rivale: new Map(rivalePrima.map((s, i) => [s, rivaleDopo[i]!])),
      regali: voluti,
    });
    altri.push(...pezzi);
    regali.push(...ricevuti);
  }
  if (scelte && (intelligenza.attaccoMigliore || intelligenza.aperture)) modifiche.set(idIntelligenza!, salvaNarc(scelte));
  if (nelCodice) {
    modifiche.set(nelCodice.id, nelCodice.dati);
    altri.push(nelCodice.voce);
  }
  const ritirate = quinta && ragionamento ? await correggiCambiQuinta(rom, { modifiche, altri }, o.versione >= 7) : null;
  if (ritirate) segnaOverlay(ritirate, modifiche, altri);
  const cambiRagionati = ritirate?.ragionati ?? nelCodice?.cambiRagionati ?? false;

  let negozi: NegozioNuovo[] = [];
  let venditaEvoluzioni: NegozioNuovo[] = [];
  const riforniti = negoziRiforniti(o);
  const perEvolvere = strumentiPerEvolvere(cambiate);
  // Fino alla versione 3 si riempivano solo i banchi secondari delle città: i codici già condivisi restano così.
  const pieni: Pieni | undefined = riforniti && o.versione >= 4 && prova === 0 ? {
    seme: o.seme, mosse: generazione.mt, uso: quinta ? "sempre" : o.extra.includes("mt") ? "infinite" : "una volta",
    ...(o.versione >= 7 ? { aTappe: true } : {}),
  } : undefined;
  const voluta: MerceVoluta = { riforniti, evoluzioni: perEvolvere, ...(pieni ? { pieni } : {}) };
  if (quarta) {
    const fatto = toccaCodice && (riforniti || perEvolvere.length > 0)
      ? await negoziQuarta(rom, quarta.profilo, quarta.codice, voluta) : null;
    if (fatto) {
      negozi = fatto.elenco;
      venditaEvoluzioni = fatto.evoluzioni;
      modifiche.set(...fatto.strumenti);
      nelCodicePrincipale.push(...fatto.pezzi);
    }
  } else if (quinta && "overlay" in quinta.negozi) {
    const fatto = riforniti || perEvolvere.length > 0
      ? await negoziNelCodice(rom, quinta.negozi, voluta) : null;
    if (fatto) {
      negozi = fatto.elenco;
      venditaEvoluzioni = fatto.evoluzioni;
      fatto.file.forEach((dati, id) => modifiche.set(id, dati));
      altri.push(fatto.voce);
    }
  } else if (quinta && !("overlay" in quinta.negozi)) {
    const { merce, dimensioni, strumenti } = quinta.negozi;
    const [idMerce, idDimensioni, idStrumenti] = [merce, dimensioni, strumenti].map((p) => (
      riforniti ? idDi(rom, p) : rom.percorsi.get(p)));
    if (idMerce !== undefined && idDimensioni !== undefined && idStrumenti !== undefined && (riforniti || perEvolvere.length > 0)) {
      const narcMerce = apriNarc(await leggiFile(rom, idMerce));
      const narcStrumenti = apriNarc(await leggiFile(rom, idStrumenti));
      let quantita = await leggiFile(rom, idDimensioni);
      if (riforniti) {
        ({ dimensioni: quantita, elenco: negozi } = pieni ? riempiTutto(narcMerce, quantita, narcStrumenti, quinta.negozi, pieni)
          : rifornisci(narcMerce, quantita, narcStrumenti, quinta.negozi));
      }
      const vendita = perEvolvere.length > 0 ? vendiEvoluzioni(narcMerce, quantita, narcStrumenti, quinta.negozi, perEvolvere) : null;
      if (vendita) ({ dimensioni: quantita, elenco: venditaEvoluzioni } = vendita);
      if (riforniti || vendita) {
        modifiche.set(idMerce, salvaNarc(narcMerce));
        modifiche.set(idDimensioni, quantita);
        modifiche.set(idStrumenti, salvaNarc(narcStrumenti));
      }
    }
  }
  if (riforniti && quinta && !("overlay" in quinta.negozi)) {
    const idMeandri = idDi(rom, quinta.negozi.meandri);
    const meandri = apriNarc(await leggiFile(rom, idMeandri));
    arricchisciMeandri(meandri);
    modifiche.set(idMeandri, salvaNarc(meandri));
  }
  // Scambi, oggetti a terra e comodità partono da ciò che è già pronto: dividono con il resto script, testi e codice.
  const contesto = { rom, profilo, o, specie, famiglie, testi, modifiche, codice: toccaCodice ? quarta?.codice ?? null : null };
  const viaggioIntero = luoghi.flat(2);
  const scambi = o.extra.includes("scambi")
    ? await cambiaScambi(contesto, { selvatici: selvaticiIn(incontri), zone, viaggio: viaggioIntero, evitati: terna }) : null;
  const aTerra = o.extra.includes("oggetti") ? await cambiaATerra(contesto, datiMosse) : null;
  if (aTerra) nelCodicePrincipale.push(...aTerra.nelCodice);
  // Il codice principale si apre solo se serve: è grande.
  const codice = quarta?.codice ?? codicePerSquadre ?? (o.extra.some((e) => e === "mn" || e === "testi" || e === "corsa") ? await leggiCodice(rom) : null);
  const comodita = codice ? await mettiComodita(rom, profilo, codice, o.extra, modifiche, altri, toccaCodice)
    : { fatte: [], mancate: [], nelCodice: [] };
  if (o.extra.includes("uova")) comodita.fatte.push("uova");
  if (o.extra.includes("box")) {
    const box = await mettiBox(contesto, linguaDeiTesti(testi, profilo), altri);
    (box ? comodita.fatte : comodita.mancate).push("box");
    comodita.nelCodice.push(...box ?? []);
  }
  const voluteEsperienza = o.extra.filter((e) => e === "condividi" || e === "cattura");
  if (voluteEsperienza.length > 0) {
    const messe = await mettiEsperienza(contesto, linguaDeiTesti(testi, profilo), altri);
    comodita.fatte.push(...messe);
    comodita.mancate.push(...voluteEsperienza.filter((e) => !messe.includes(e)));
  }
  // Prima di Nero i premi stanno nel codice della lotta: si cambiano per ultimi, sopra alle altre modifiche.
  const premi = o.premi === "normali" ? null : quinta ? true : await alzaPremiQuarta(rom, VOLTE_PREMI[o.premi], modifiche, altri);
  if (codice) {
    const chiusi = chiudiCodice(codice, [...nelCodicePrincipale, ...comodita.nelCodice]);
    if (!chiusi) return generaRom(blob, o, avanza, pieni ? 1 : 2);
    altri.push(...chiusi);
  }
  const limiti = o.lotte === 0 && o.livelli === 0 ? [] : profilo.tappe.flatMap((t) => {
    const livello = Math.max(...t.boss.map(([id]) => livelloDi(id!)));
    return livello > 0 ? [{ nome: t.nome, livello }] : [];
  });

  const nomiDeiLuoghi = nomiDa(testi, profilo, "luoghi");
  const numeriDeiLuoghi = nomiDeiLuoghi ? await numeriLuoghi(rom, profilo, quarta?.mappe ?? []) : new Map<number, number[]>();
  const [nomi, strumenti, nomiMosse] = [nomiDa(testi, profilo, "specie"), nomiDa(testi, profilo, "strumenti"), nomiDa(testi, profilo, "mosse")];
  const allenatori = nomiAllenatori(record, profilo, testi);
  const viaggio = profilo.tappe.map((_, i) => (luoghi[i] ?? []).flat());
  const ricevuti = regali.map(({ medaglia, specie: s, livello }) => ({ tappa: profilo.tappe[medaglia]!.nome, specie: s, livello }));
  return {
    atlante: componiAtlante({
      profilo, specie: specie.slice(0, generazione.ultimaSpecie + 1), famiglia: famiglie.famiglia, incontri, evoluzioni, livelloDi,
      squadraDi: (id) => schierati(record.file[id], squadre.file[id]), viaggio, numeri: numeriDeiLuoghi, nomiLuoghi: nomiDeiLuoghi,
      speciali: zoneSpeciali, nomi, nomiStrumenti: strumenti, nomiMosse, allenatori, vendita: venditaEvoluzioni, starter: terna, regali: ricevuti,
      palestre: palestre?.cambiate ?? [],
      ...(mosseUtili ? { apprese: mosseUtili.elenchi } : {}),
    }),
    rom: await costruisciRom(rom, modifiche, altri),
    profilo,
    riepilogo: {
      codice: codiceDa(o),
      opzioni: o,
      zone,
      lotte,
      mosseUtili: mosseUtili && { ultima, elenchi: mosseUtili.elenchi },
      evoluzioni: cambiate,
      starter,
      starterAssenti: scelti !== null && starter === null,
      nomiVecchi: sceltaQuarta?.nomiVecchi ?? false,
      speciali: new Map([...zoneSpeciali].map(([zona, { nome, luoghi: dove = [] }]) => (
        [zona, { nome, luogo: dove.map((n) => nomiDeiLuoghi?.[n]).filter(Boolean).join(" / ") }]))),
      specialiOriginali: !quinta && !speciali,
      regione: quarta?.profilo.regione ?? null,
      negozi,
      negoziAssenti: riforniti && negozi.length === 0,
      premi,
      venditaEvoluzioni,
      attaccoMigliore: intelligenza.attaccoMigliore,
      ragiona: intelligenza.ragiona,
      cambi: ragionamento ? cambiRagionati ? "ragionati" : ritirate !== null || (nelCodice?.cambi ?? false) : null,
      allenati: regole?.allenati ? allenati : null,
      aperture: intelligenza.aperture,
      regali: ricevuti,
      regaliConMt: !quinta,
      regaliConBox,
      limiti,
      palestre: palestre?.cambiate ?? [],
      mn: contaMn(incontri, specie, generazione.mn),
      boss: o.lotte === 0 ? [] : profilo.tappe.flatMap((t) => t.boss.flatMap(([id]) => {
        const pokemon = schierati(record.file[id!], squadre.file[id!]);
        return pokemon.length > 0 ? [{ tappa: t.nome, allenatore: id!, pokemon }] : [];
      })),
      viaggio: profilo.tappe.map((t, i) => ({ tappa: t.nome, zone: viaggio[i]! })),
      nomi,
      strumenti,
      mosse: nomiMosse,
      abilita: vere ? nomiDa(testi, profilo, "abilita") : null,
      luoghi: new Map([...numeriDeiLuoghi].flatMap(([zona, numeri]) => {
        const nome = numeri.map((n) => nomiDeiLuoghi?.[n]).filter(Boolean).join(" / ");
        return nome ? [[zona, nome]] : [];
      })),
      allenatori,
      comodita: { fatte: inOrdine(comodita.fatte), mancate: inOrdine(comodita.mancate) },
      altri: { scambi: scambi && { elenco: scambi.elenco, nomiVecchi: scambi.nomiVecchi }, oggetti: aTerra && { quanti: aTerra.quanti, mt: aTerra.mt } },
      identita: vere ? specie.slice(1, generazione.ultimaSpecie + 1).filter((s) => s.forza > 0)
        .map((s) => ({ specie: s.id, tipi: s.tipi, abilita: s.abilita })) : [],
    },
  };
}

/** Un livello prima del limite dei Superquattro: in una Nuzlocke chi lo rispetta fa in tempo a imparare tutto. */
const ultimaPrimaDellaLega = (tappe: Profilo["tappe"], livelloDi: (id: number) => number) => (
  Math.max(20, Math.min(100, ...tappe.filter((t) => t.lega).map((t) => Math.max(...t.boss.map(([id]) => livelloDi(id!)))).filter((l) => l > 0)) - 1));

const inOrdine = (extra: readonly Extra[]) => NOMI_EXTRA.filter((e) => extra.includes(e));

function schierati(scheda: Byte | undefined, squadra: Byte | undefined): Schierato[] {
  if (!scheda || !squadra) return [];
  const conStrumento = (scheda[0]! & CON_STRUMENTO) !== 0;
  return postiSquadra(scheda, squadra).map((pos) => ({
    specie: u16(squadra, pos + 4), livello: squadra[pos + 2]!,
    strumento: conStrumento ? u16(squadra, pos + 8) : 0,
    mosse: scheda[0]! & CON_MOSSE
      ? [0, 2, 4, 6].map((k) => u16(squadra, pos + (conStrumento ? 10 : 8) + k)).filter(Boolean) : [],
  }));
}

/** I luoghi di ogni file degli incontri. Servono a chi gioca, non alla ROM: se qualcosa non torna si resta senza. */
async function numeriLuoghi(rom: Rom, profilo: Profilo, mappe: readonly Mappa[]): Promise<Map<number, number[]>> {
  if (profilo.generazione === 4) return luoghiQuarta(mappe);
  const id = rom.percorsi.get(profilo.mappe.percorso);
  return id === undefined ? new Map() : luoghiDelleZone(apriNarc(await leggiFile(rom, id)).file[0] ?? new Uint8Array(), profilo.mappe.bit);
}

function nomiAllenatori(record: Narc, profilo: Profilo, testi: Narc): Map<number, string> {
  const nomi = nomiDa(testi, profilo, "allenatori");
  const classi = nomiDa(testi, profilo, "classi");
  return new Map(record.file.flatMap((scheda, id) => {
    const nome = nomi?.[id]?.trim();
    return id > 0 && nome ? [[id, [classi?.[scheda[1]!]?.trim(), nome].filter(Boolean).join(" ")]] : [];
  }));
}

/** Tappa di ogni boss. Quelli che non sono nella storia (rivincite) si incontrano a gioco finito. */
export function appuntamentiDi(profilo: Pick<Profilo, "tappe" | "limiti">): Map<number, Appuntamento> {
  const ultima = profilo.tappe.length - 1;
  const mappa = new Map<number, Appuntamento>(profilo.limiti.boss.map((id) => [id, { tappa: ultima, finale: "compagno" }]));
  profilo.tappe.forEach((t, tappa) => {
    for (const id of t.altri ?? []) mappa.set(id, { tappa, altro: true, ...(t.hardcore !== undefined ? { hardcore: t.hardcore } : {}) });
    for (const id of t.boss.flat()) mappa.set(id, {
      tappa, ...(t.finale ? { finale: t.finale } : {}), ...(t.lega ? { lega: true } : {}), ...(t.culmine ? { culmine: true } : {}),
      ...(t.comeTappa !== undefined ? { comeTappa: t.comeTappa } : {}), ...(t.hardcore !== undefined ? { hardcore: t.hardcore } : {}),
    });
  });
  return mappa;
}

/** Negozi della quarta generazione; null se non sono dove dovrebbero. */
async function negoziQuarta(rom: Rom, { negozi, regione }: ProfiloQuarta, codice: Codice, voluta: MerceVoluta) {
  const id = rom.percorsi.get(negozi.strumenti);
  const strumenti = id === undefined ? null : await narcOppureNiente(rom, id);
  const fatto = strumenti && rifornisciQuarta(codice, strumenti, negozi, voluta, regione);
  return fatto ? { ...fatto, strumenti: [id!, salvaNarc(strumenti)] as const } : null;
}

/** Script del gioco: starter nuovi, nome del Pokémon del rivale e regali dei capipalestra. Aggiunge i file a `modifiche`. */
async function cambiaScript(
  rom: Rom, profilo: ProfiloQuinta, testi: Narc, specie: readonly Specie[], starter: Terna | null, modifiche: Map<number, Byte>,
  { rivale, regali }: { rivale: ReadonlyMap<number, number>; regali: readonly (Regalo & { medaglia: number })[] },
): Promise<{ pezzi: Pezzo[]; ricevuti: (Regalo & { medaglia: number })[] }> {
  const [idScript, script] = await apriArchivio(rom, profilo.archivi.script);
  const consegna = script.file[profilo.starter.script];
  const giapponese = profilo.codice.endsWith("J");
  if (starter && !consegna) throw new ErroreRom("formato_inatteso", "Script degli starter assente.");
  if (!profilo.starter.punti && consegna) {
    const nuova = cambiaNomeRivale(consegna, rivale);
    script.file[profilo.starter.script] = starter ? cambiaConsegna(nuova, starter, giapponese) : nuova;
  } else if (profilo.starter.punti && starter) {
    cambiaPunti(script, profilo.starter.punti, starter);
    // Serve solo al Pokédex: se l'archivio non entra più al suo posto, si lascia com'era.
    const { inizio, fine } = rom.fat[idScript]!;
    script.file[profilo.starter.script] = patratVisto(consegna!, giapponese);
    if (salvaNarc(script).length > fine - inizio + await margine(rom, fine)) script.file[profilo.starter.script] = consegna!;
  }
  const pezzi = starter ? await vestiStarter(rom, profilo.starter, testi, starter, specie, modifiche) : [];
  const ricevuti = regali.length > 0 ? await mettiRegali(rom, idScript, script, profilo.regali, regali) : [];
  modifiche.set(idScript, salvaNarc(script));
  return { pezzi, ricevuti };
}

/** Disegni, versi e testi della scelta iniziale. Aggiunge i file a `modifiche`. */
async function vestiStarter(
  rom: Rom, dove: DatiStarter, testi: Narc, starter: Terna, specie: readonly Specie[],
  modifiche: Map<number, Byte>,
): Promise<Pezzo[]> {
  const apri = async (percorso: string): Promise<[number, Narc]> => {
    const id = idDi(rom, percorso);
    return [id, apriNarc(await leggiFile(rom, id))];
  };
  const [idValigetta, valigetta] = await apri(dove.valigetta);
  cambiaValigetta(valigetta, (await apri(dove.sprite))[1], starter);
  modifiche.set(idValigetta, salvaNarc(valigetta));

  const [idStoria, storia] = await apri(dove.storia);
  const testo = storia.file[dove.testo];
  const tipi = dove.tipi === null ? testo && trovaTipi(testi, testo, dove.riga) : testi.file[dove.tipi] && leggiTesto(testi.file[dove.tipi]!);
  if (testo && tipi) {
    storia.file[dove.testo] = cambiaTipi(
      testo, dove.riga, tipi, starter.map((id) => specie[id]!.tipi),
      await margine(rom, rom.fat[idStoria]!.fine),
    );
    modifiche.set(idStoria, salvaNarc(storia));
  }

  const { inizio, voce } = await voceOverlay(rom, dove.overlay);
  const id = idFile(voce);
  const versi = cambiaVersi(await leggiFile(rom, id), overlayCompresso(voce), starter);
  // Nei seguiti il codice decompresso è già stato provato in gioco; in Nero e Bianco si ricomprime per restare al suo posto.
  const chiuso = dove.punti && overlayCompresso(voce) ? chiudiBlz(versi) : null;
  modifiche.set(id, chiuso ?? versi);
  return [{ inizio, dati: chiuso ? voceCompressa(voce, chiuso.length) : voceNonCompressa(voce) }];
}

/**
 * Negozi di Nero e Bianco. Se qualcosa non è come previsto, o se il codice cambiato non entra al suo posto, i
 * negozi restano quelli originali e le istruzioni lo dicono: il resto della ROM si crea lo stesso.
 */
export async function negoziNelCodice(
  rom: Rom, dove: NegoziNelCodice, voluta: MerceVoluta,
): Promise<{ elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[]; file: Map<number, Byte>; voce: Pezzo } | null> {
  try {
    const { inizio, voce } = await voceOverlay(rom, dove.overlay);
    const id = idFile(voce);
    const vecchio = await leggiFile(rom, id);
    const compresso = overlayCompresso(voce);
    const idStrumenti = idDi(rom, dove.strumenti);
    const strumenti = apriNarc(await leggiFile(rom, idStrumenti));
    const { codice, elenco, evoluzioni } = rifornisciPrimi(
      compresso ? apriBlz(vecchio) : vecchio, u32(voce, 4), strumenti, dove, voluta);
    const nuovo = compresso ? chiudiBlz(codice) : codice;
    if (nuovo.length > vecchio.length + await margine(rom, rom.fat[id]!.fine)) {
      // Con tutti i negozi pieni il codice può crescere troppo: si riprova riempiendone di meno.
      const { pieni, ...semplice } = voluta;
      return pieni ? negoziNelCodice(rom, dove, semplice) : null;
    }
    return {
      elenco, evoluzioni, file: new Map([[id, nuovo], [idStrumenti, salvaNarc(strumenti)]]),
      voce: { inizio, dati: compresso ? voceCompressa(voce, nuovo.length) : voce },
    };
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}

/** Tutte le specie che si incontrano nell'erba, nelle grotte o in acqua. */
function selvaticiIn(incontri: Narc): Set<number> {
  const presenti = new Set<number>();
  for (const zona of incontri.file) {
    for (const p of posti(zona)) {
      const id = u16(zona, p.pos) & 0x7ff;
      if (id) presenti.add(id);
    }
  }
  return presenti;
}

/**
 * Aggiunge i regali agli script delle palestre, a partire dai primi e finché c'è posto.
 */
async function mettiRegali<R extends Regalo & { medaglia: number }>(
  rom: Rom, idScript: number, script: Narc, { storia, ...testo }: ProfiloQuinta["regali"], voluti: readonly R[],
): Promise<R[]> {
  const idStoria = rom.percorsi.get(storia);
  const testi = idStoria === undefined ? undefined : apriNarc(await leggiFile(rom, idStoria)).file[testo.file];
  if (!testi || !rigaDelRegalo(leggiTesto(testi)[testo.riga])) return [];
  const messi: R[] = [];
  for (const regalo of voluti) {
    const numero = scriptMedaglia(script, regalo.medaglia);
    const originale = script.file[numero];
    const nuovo = originale && aggiungiRegalo(originale, regalo.medaglia, regalo, testo);
    if (!nuovo) continue;
    script.file[numero] = nuovo;
    if (!await puoCrescere(rom, idScript, salvaNarc(script).length)) {
      script.file[numero] = originale;
      break;
    }
    messi.push(regalo);
  }
  return messi;
}

function contaMn(incontri: Narc, specie: readonly Specie[], mn: Generazione["mn"]): Riepilogo["mn"] {
  const presenti = selvaticiIn(incontri);
  const conta = (bit: number) =>
    [...presenti].filter((id) => specie[id] && impara(specie[id], bit)).length;
  return { taglio: conta(mn.taglio), surf: conta(mn.surf), forza: conta(mn.forza) };
}
