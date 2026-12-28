import { codiceErrore } from "../core/errori.ts";
import { ispeziona } from "../core/ispezione.ts";
import { comeSiUsa, LINGUE, nomeSfida, riempi, testoVariante, TESTI, type Lingua, type Testi } from "../i18n/lingua.ts";
import { livelloAllenatore } from "../random/livelli.ts";
import {
  AGGIUNTE_SCELTE, CAOS, COMODITA, DIFFICOLTA, ESPERIENZA_SCELTE, LEGGENDARI_SCELTE, LIVELLI, LIVELLI_LOTTE, NOMI_EXTRA,
  MOTORE, PREDEFINITE, PREMI_SCELTE, QUANTI_TIPI, RINFORZI, STARTER_SCELTE, VARIAZIONI_LIVELLI, codiceAttuale, codiceDa, difficoltaDi, ferme, giaCosi, motoreDi, negoziDa, negoziRiforniti,
  nuovoSeme, opzioniDa, pulisci, type Difficolta, type Extra, type Ferma, type Livello, type LivelloLotte, type Opzioni,
} from "../random/opzioni.ts";
import { apriNarc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { nomiDa } from "../dati/nomi.ts";
import { generazioneDi } from "../giochi/generazioni.ts";
import { TUTTI_I_PROFILI, type Profilo } from "../giochi/profili.ts";
// Dentro la pagina, non in un file a parte: così funziona anche aprendo la versione in un file solo.
import Generatore from "../random/worker.ts?worker&inline";
import { disegna, figurina, mascotte, PS, type NomeCreatura } from "./creature.ts";
import { preparaApp } from "./app.ts";
import { bottone } from "./campi.ts";
import { preparaDiario } from "./diario.ts";
import { gruppoDi, preparaDifferenze, versioneDi } from "./differenze.ts";
import { preparaGuida, type Guida, type Passo } from "./guida.ts";
import { preparaManuale, type GruppoGuida } from "./manuale.ts";
import { invitoDa, linkPartita, linkSfida, SITO, type Invito } from "../random/invito.ts";
import { conComodita, senzaComodita, sfidaDelCodice, type Sfida } from "../random/sfide.ts";
import { nomeTraguardo, preparaSfide } from "./sfide.ts";
import scena from "./scena.svg?raw";
import type { Icone } from "../dati/icone.ts";
import type { Atlante } from "../random/atlante.ts";
import type { Richiesta, Risposta } from "../random/worker.ts";
import { categoriaDi, nomeCategoria, nomeDifficolta, type Partita } from "./partite.ts";

const trova = <T extends HTMLElement>(selettore: string) => document.querySelector<T>(selettore)!;

const MEMORIA_LINGUA = "lingua";
let lingua = linguaIniziale();
let testi: Testi = TESTI[lingua];
/** Ogni elemento con un testo sa come riscriverlo quando si cambia lingua. */
const scritte = new Map<HTMLElement, () => string>();
type Scritta = string | (() => string);

function scrivi(el: HTMLElement, testo: Scritta) {
  el.textContent = typeof testo === "string" ? testo : testo();
  if (typeof testo === "string") scritte.delete(el);
  else scritte.set(el, testo);
}

/** L'ultima scelta fatta, altrimenti quella del browser. */
function linguaIniziale(): Lingua {
  let salvata: string | null = null;
  try {
    salvata = localStorage.getItem(MEMORIA_LINGUA);
  } catch { /* Memoria del browser disattivata: si riparte ogni volta dalla sua lingua. */ }
  return LINGUE.find((l) => l === salvata) ?? (/^it\b/i.test(navigator.language) ? "it" : "en");
}

for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-pagina]")) {
  link.href = `${__PROGETTO__}/${link.dataset.pagina}`;
}
for (const el of document.querySelectorAll<HTMLElement>("[data-testo]")) {
  // Un punto separa i gruppi: "guida.avanti".
  scrivi(el, () => el.dataset.testo!.split(".").reduce<unknown>((t, chiave) => (t as Record<string, unknown>)[chiave], testi) as string);
}

trova("#scena").innerHTML = scena;
document.querySelectorAll<SVGGElement>("[data-creatura]").forEach((g) => { g.innerHTML = disegna(g.dataset.creatura as NomeCreatura); });

const ingresso = trova<HTMLInputElement>("#rom");
const esito = trova("#esito");
const risultato = trova("#risultato");
const zona = trova("#zona");
const nomeRom = trova("#rom-nome");
const aiutoRom = trova("#rom-aiuto");
const riepilogo = trova("#riepilogo");
const modulo = trova<HTMLFormElement>("#scelte");
const pulsante = trova<HTMLButtonElement>("#crea");
const evoluzioni = trova<HTMLInputElement>("#evoluzioni");
const regali = trova<HTMLInputElement>("#regali");
const aggiunte = trova<HTMLSelectElement>("#aggiunte");
const starter = trova<HTMLSelectElement>("#starter");
const scelti = trova("#starter-scelti");
const negozi = trova<HTMLInputElement>("#negozi");
const leggendari = trova<HTMLSelectElement>("#leggendari");
const livelli = trova<HTMLSelectElement>("#livelli");
const aiutoLivelli = trova("#livelli-aiuto");
const esperienza = trova<HTMLSelectElement>("#esperienza");
const premi = trova<HTMLSelectElement>("#premi");
const codice = trova<HTMLInputElement>("#codice");
const tema = trova<HTMLSelectElement>("#tema");
/** Le novità: un interruttore ciascuna, con la spiegazione che dipende dal gioco. */
const novita = Object.fromEntries(NOMI_EXTRA.map((nome) => {
  const interruttore = document.createElement("input");
  interruttore.type = "checkbox";
  interruttore.setAttribute("role", "switch");
  interruttore.id = `novita-${nome}`;
  const scheda = crea("label", "", "campo interruttore");
  const aiuto = crea("small", () => testi.novita.voci[nome].testo);
  const contenuto = crea("span", "");
  contenuto.append(crea("strong", () => testi.novita.voci[nome].nome), aiuto);
  scheda.append(interruttore, contenuto);
  if ((RINFORZI as readonly Extra[]).includes(nome)) trova("#regali").closest("label")!.after(scheda);
  else if ((COMODITA as readonly Extra[]).includes(nome)) trova("#comodita").append(scheda);
  else trova("#sorprese").insertBefore(scheda, trova("#sorprese").lastElementChild);
  return [nome, { interruttore, aiuto }];
})) as Record<Extra, { interruttore: HTMLInputElement; aiuto: HTMLElement }>;

/** Disegni delle carte: chi compare ("-" davanti se resta quello originale) e quanto è grande. */
const IN_VOLO = new Set(["aquilone", "sonnivolo", "ombrellino", "falena"]);
const DISEGNI: Record<"giorno" | "notte" | "lotte", Record<number, string>> = {
  giorno: {
    1: "-vasolino5 -stivalo5 -farolo5 -fucinello5 -volpesole5 -vasolino5",
    2: "-vasolino5 -stivalo5 -farolo5 -volpesole5 -vasolino5 fucinello7",
    3: "vasolino5 stivalo6 vasolino6 volpesole7 stivalo5 vasolino7",
    4: "fucinello6 farolo6 vasolino5 aquilone5 stivalo5 volpesole6",
    5: "vasolino4 isolona9 aquilone5 fornacione8 stivalo4 volpesole7",
    6: "volpesole6 fucinello6 stivalo6 farolo6 vasolino6 aquilone6",
  },
  // Di notte escono altre creature: spettri, falene e lanterne.
  notte: {
    1: "-lucciolo5 -ombrellino5 -sonnivolo5 -volpeluna5 -falena5 -lucciolo5",
    2: "-lucciolo5 -ombrellino5 -sonnivolo5 -volpeluna5 -falena5 muschione7",
    3: "lucciolo5 sonnivolo6 ombrellino6 volpeluna7 falena5 sonnivolo7",
    4: "volpeluna6 ombrellino5 lucciolo5 farolo6 sonnivolo5 muschione6",
    5: "lucciolo4 isolona9 falena5 fornacione8 ombrellino4 muschione8",
    6: "volpeluna6 sonnivolo6 falena6 lucciolo6 ombrellino6 muschione6",
  },
  lotte: {
    0: "-farolo6 -fucinello6 -stivalo6", 1: "vasolino6 stivalo6 lucciolo6", 2: "farolo7 fucinello7 volpesole7",
    3: "volpesole8 volpeluna8 farolo8 muschione8", 4: "volpeluna8 muschione9 falena8 isolona9 fucinello8 fornacione9",
  },
};

scala("percorsi", (l) => testi.livelliPercorsi[`${l as Livello}`], LIVELLI, PREDEFINITE.percorsi);
scala("lotte", (l) => testi.livelliLotte[`${l as LivelloLotte}`], LIVELLI_LOTTE, PREDEFINITE.lotte);
for (const v of AGGIUNTE_SCELTE) aggiunte.add(opzione(() => testi.aggiunteScelte[v], v));
for (const v of STARTER_SCELTE) starter.add(opzione(() => testi.starterScelte[v], v));
for (const v of LEGGENDARI_SCELTE) leggendari.add(opzione(() => testi.leggendariScelte[v], v));
tema.add(opzione(() => testi.novita.tema.nessuno, ""));
for (let tipo = 0; tipo < QUANTI_TIPI; tipo++) tema.add(opzione(() => testi.tipi[tipo]!, String(tipo)));
for (const v of VARIAZIONI_LIVELLI) {
  livelli.add(opzione(() => nomeLivelli(v, 0), String(v), v === 0));
}
for (const v of PREMI_SCELTE) premi.add(opzione(() => testi.premiScelte[v], v));
for (const v of ESPERIENZA_SCELTE) esperienza.add(opzione(() => testi.esperienzaScelte[v], v));

function opzione(testo: () => string, valore: string, scelta = false): HTMLOptionElement {
  const voce = new Option("", valore, scelta, scelta);
  scrivi(voce, testo);
  return voce;
}

scrivi(trova("#t-differenze"), () => testi.differenze.titolo);
scrivi(trova("#t-differenze + p"), () => testi.differenze.aiuto);
const mostraDifferenze = preparaDifferenze(trova("#differenze"), () => testi, crea);
const manuale = preparaManuale(trova("#manuale"), { testi: () => testi, crea, porta: portaA });
for (const tasto of document.querySelectorAll<HTMLButtonElement>("[data-guida]")) {
  tasto.addEventListener("click", () => {
    manuale.mostra(tasto.dataset.guida as GruppoGuida);
    guida.vai("manuale");
  });
}
/** Dalla Guida a una scelta. Se manca ancora la ROM ci si ferma al primo passo, che lo dice. */
function portaA(passo: Passo, campo?: string) {
  guida.vai("crea", passo);
  const el = campo ? document.getElementById(campo) : null;
  if (!el || document.body.dataset.qui !== passo) return;
  el.closest("details")?.setAttribute("open", "");
  el.focus({ preventScroll: true });
  (el.closest(".campo") ?? el).scrollIntoView({ block: "center", behavior: "instant" });
}
const diario = preparaDiario(trova("#diario"), {
  testi: () => testi, lingua: () => lingua, progetto: __PROGETTO__, crea, tastoCopia, link: (g, c) => linkPartita(pagina(), g, c), rifai, rileggi,
  vai: (chiave) => guida.vai("diario", undefined, chiave ?? ""), sfide: () => guida.vai("sfide"),
});
const disegnaSfide = preparaSfide(trova("#sfide"), {
  testi: () => testi, lingua: () => lingua, crea, partite: diario.partite, scheda: diario.scheda, accetta: accettaSfida, manda: mandaSfida,
  apri: (chiave) => guida.vai("diario", undefined, chiave),
});

type Descrizione = { nome: string; testo: string; punti: string[] };

/** Le cose da sapere in due parole, una per etichetta. */
function punti(descrizione: () => Descrizione): HTMLElement {
  const el = crea("span", "", "punti");
  el.append(...descrizione().punti.map((_, i) => crea("span", () => descrizione().punti[i]!)));
  return el;
}

function disegno(nome: "percorsi" | "lotte", livello: Livello | LivelloLotte): HTMLElement {
  const el = crea("span", "", "disegno");
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = (nome === "lotte" ? ["lotte"] as const : ["giorno", "notte"] as const).map((quando) =>
    `<span class="${quando}">${DISEGNI[quando][livello]!.split(" ").map((voce) => {
      const [, grigio, chi, misura] = /^(-?)(\D+)(\d)$/.exec(voce)!;
      return figurina(chi as NomeCreatura, grigio ? "grigio" : IN_VOLO.has(chi!) ? "alto" : "").replace("<svg", `<svg style="--misura:${misura}"`);
    }).join("")}</span>`).join("");
  return el;
}

function scala(
  nome: "percorsi" | "lotte",
  descrizione: (livello: Livello | LivelloLotte) => Descrizione,
  tutti: readonly (Livello | LivelloLotte)[],
  predefinito: Livello | LivelloLotte,
) {
  const gruppo = trova(`#${nome} .scala`);
  gruppo.classList.add(nome);
  for (const livello of tutti) {
    const scelta = crea("label", "", "scelta");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = nome;
    radio.value = String(livello);
    radio.defaultChecked = livello === predefinito;
    const contenuto = document.createElement("span");
    if (livello === predefinito) contenuto.append(crea("em", () => testi.consigliato));
    contenuto.append(crea("strong", () => descrizione(livello).nome), crea("span", () => descrizione(livello).testo), punti(() => descrizione(livello)));
    scelta.append(radio, disegno(nome, livello), contenuto);
    gruppo.append(scelta);
  }
}

/** I nomi arrivano dalla ROM, quindi sono nella lingua del gioco. */
async function preparaStarter(rom: Rom, profilo: Profilo) {
  starter.value = PREDEFINITE.starter;
  scelti.hidden = true;
  const generazione = generazioneDi(profilo);
  const nomi = nomiDa(apriNarc(await leggiFile(rom, idDi(rom, profilo.archivi.testi))), profilo, "specie");
  starter.disabled = false;
  starter.querySelector<HTMLOptionElement>('[value="scelti"]')!.disabled = !nomi;
  scrivi(trova("#starter-aiuto"), () => testi.starterAiuto);
  for (const nome of NOMI_EXTRA) {
    const { interruttore, aiuto } = novita[nome];
    const gia = giaCosi(nome, profilo.generazione);
    interruttore.disabled = gia;
    if (gia) interruttore.checked = true;
    scrivi(aiuto, () => (gia ? testi.novita.giaCosi : comeSiUsa(testi, nome, profilo.generazione === 4 ? profilo.regione : null)));
  }
  scrivi(trova("#regali-aiuto"), () => (profilo.generazione === 4 ? testi.regaliAiutoQuarta : testi.regaliAiuto));
  const elenco = (nomi ?? []).slice(0, generazione.ultimaSpecie + 1).map((nome, id) => ({ nome, id })).slice(1)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  scelti.replaceChildren(...generazione.starter.map((originale, i) => {
    const campo = crea("label", "", "campo");
    const menu = document.createElement("select");
    for (const { nome, id } of elenco) menu.add(new Option(nome, String(id), id === originale, id === originale));
    campo.append(crea("span", () => riempi(testi.starterNumero, { numero: i + 1 })), menu);
    return campo;
  }));
  // Le scelte arrivate con un codice, che prima della ROM non si potevano impostare.
  const attese = opzioniDa(codice.value) ?? inAttesa;
  inAttesa = undefined;
  if (attese) impostaSullaRom(attese);
}

/** Chi gioca ha acceso o spento i negozi da sé. */
let negoziScelti = false;
/** Scelte di un invito che dipendono dalla ROM: aspettano che venga scelta. */
let inAttesa: Pick<Opzioni, "starter" | "starterScelti"> | undefined;

function impostaSullaRom(o: Pick<Opzioni, "starter" | "starterScelti">) {
  const menu = [...scelti.querySelectorAll("select")];
  const esistono = o.starterScelti.every((id, i) => [...menu[i]?.options ?? []].some((v) => v.value === String(id)));
  if (o.starter === "scelti" && !esistono) return;
  starter.value = o.starter;
  o.starterScelti.forEach((id, i) => { menu[i]!.value = String(id); });
}

/** Porta nella pagina le scelte di un codice, così si vede com'è fatta quella partita. */
function imposta(o: Opzioni) {
  for (const nome of ["percorsi", "lotte"] as const) segna(nome, o[nome]);
  livelli.value = String(o.livelli);
  aggiunte.value = o.aggiunte;
  leggendari.value = o.leggendari;
  esperienza.value = o.esperienza;
  premi.value = o.premi;
  evoluzioni.checked = o.evoluzioniSenzaScambi;
  regali.checked = o.regali;
  negozi.checked = negoziRiforniti(o);
  negoziScelti = o.negozi !== "auto";
  for (const nome of NOMI_EXTRA) if (!novita[nome].interruttore.disabled) novita[nome].interruttore.checked = o.extra.includes(nome);
  tema.value = o.tema === null ? "" : String(o.tema);
  if (starter.disabled) inAttesa = o;
  else impostaSullaRom(o);
}
const segna = (nome: "percorsi" | "lotte", livello: number) => {
  modulo.querySelector<HTMLInputElement>(`input[name="${nome}"][value="${livello}"]`)!.checked = true;
};

let file: File | undefined;
/** Le prime tre lettere del codice della ROM scelta. */
let giocoScelto = "";
let gruppoScelto: ReturnType<typeof gruppoDi> = "unima";
/** `mia`: una partita del diario da rifare. `sfida`: accettata per qualsiasi gioco. `amico`: arriva da un link. */
type InvitoAperto = Invito & { mia?: string; sfida?: Sfida; amico?: boolean };
let invito: InvitoAperto | null = null;
/** Com'era la pagina prima della sfida, per chi ci ripensa. */
let primaDellaSfida: { invito: InvitoAperto | null; codice: string; opzioni: Opzioni } | null = null;
/** Codice prodotto completo della ROM scelta, "" se non c'è o non si riconosce. */
let romScelta = "";

/** Mette in risalto in alto il gioco riconosciuto; con "" tornano tutti uguali. */
function accendi(gioco: string) {
  romScelta = gioco;
  giocoScelto = gioco.slice(0, 3);
  const classe = gioco && versioneDi(gioco)?.[0];
  trova(".giochi").classList.toggle("scelto", Boolean(classe));
  for (const voce of document.querySelectorAll(".giochi li")) {
    if (classe && voce.classList.contains(classe)) voce.setAttribute("aria-current", "true");
    else voce.removeAttribute("aria-current");
  }
}
let richiesta = 0;
let indirizzi: string[] = [];
let lavoro: Worker | undefined;
/** Ridisegna la ROM appena creata, con le istruzioni nella lingua scelta. */
let disegnaPronta: (() => void) | undefined;
let partitaPronta = "";
/** La partita che si sta guardando, da ridisegnare se cambia la lingua. */
let partitaAperta = "";

// Prima della ROM non si sa quali starter ci sono.
starter.disabled = true;
scrivi(trova("#starter-aiuto"), () => testi.primaRom);

// Senza questo, scegliere di nuovo lo stesso file non farebbe nulla.
ingresso.addEventListener("click", () => { ingresso.value = ""; });
ingresso.addEventListener("change", async () => {
  const scelto = ingresso.files?.[0];
  if (!scelto) return;
  // Se nel frattempo viene scelto un altro file, il risultato vecchio si ignora.
  const mia = ++richiesta;
  file = undefined;
  accendi("");
  annulla();
  scrivi(nomeRom, scelto.name);
  scrivi(aiutoRom, () => testi.cambiaRom);
  esito.replaceChildren(crea("p", () => testi.attesa));
  let contenuto: HTMLElement[];
  let valida = false;
  try {
    const { rom, profilo, originale } = await ispeziona(scelto);
    if (mia !== richiesta) return;
    await preparaStarter(rom, profilo);
    accendi(profilo.codice);
    valida = true;
    contenuto = [crea("h2", () => riempi(testi.riconosciuta, {
      nome: testi.versioni[profilo.codice.slice(0, 3) as "IRE"], lingua: testi.lingue[profilo.lingua as "italiano"],
    }))];
    if (profilo.stato === "sperimentale") contenuto.push(crea("p", () => testi.sperimentale));
    if (!originale) contenuto.push(crea("p", () => testi.giaModificata));
    gruppoScelto = gruppoDi(profilo);
    mostraDifferenze(gruppoScelto);
    const vai = crea("button", () => testi.differenze.vai, "collegamento") as HTMLButtonElement;
    vai.type = "button";
    vai.addEventListener("click", () => guida.vai("differenze"));
    contenuto.push(vai);
  } catch (errore) {
    console.error(errore);
    contenuto = [messaggio(codiceErrore(errore))];
  }
  if (mia !== richiesta) return;
  if (valida) file = scelto;
  esito.replaceChildren(...contenuto);
  aggiorna();
  // Il nome del gioco e l'eventuale avviso devono restare sopra la barra.
  zona.scrollIntoView({ block: "nearest" });
});

// Un file lasciato fuori dal riquadro non deve far uscire dalla pagina.
addEventListener("dragover", (evento) => {
  evento.preventDefault();
  zona.classList.toggle("sopra", zona.contains(evento.target as Node));
});
addEventListener("dragleave", () => zona.classList.remove("sopra"));
addEventListener("drop", (evento) => {
  evento.preventDefault();
  zona.classList.remove("sopra");
  if (!zona.contains(evento.target as Node) || !evento.dataTransfer?.files.length) return;
  ingresso.files = evento.dataTransfer.files;
  ingresso.dispatchEvent(new Event("change"));
});

// Ogni difficoltà imposta le scelte sotto, che restano modificabili una per una.
const tasti = (Object.keys(DIFFICOLTA) as Difficolta[]).map((nome) => {
  const tasto = crea("button", "") as HTMLButtonElement;
  tasto.type = "button";
  tasto.id = nome;
  const figura = crea("span", "", "figura");
  figura.innerHTML = mascotte(nome);
  const ps = crea("span", "", "ps");
  ps.setAttribute("aria-hidden", "true");
  const barra = crea("i", "");
  barra.style.setProperty("--ps", `${PS[nome]}%`);
  ps.append(crea("b", () => testi.ps), barra);
  const scheda = crea("span", "", "scheda");
  scheda.append(crea("strong", () => testi.difficolta[nome].nome), ps, crea("span", () => testi.difficolta[nome].testo), punti(() => testi.difficolta[nome]));
  if (difficoltaDi(PREDEFINITE) === nome) scheda.prepend(crea("em", () => testi.consigliato));
  tasto.append(figura, scheda);
  trova(".partenze").append(tasto);
  return [tasto, nome] as const;
});
for (const [tasto, nomeDifficolta] of tasti) {
  const base = DIFFICOLTA[nomeDifficolta];
  tasto.addEventListener("click", () => {
    for (const nome of ["percorsi", "lotte"] as const) segna(nome, base[nome]);
    livelli.value = String(base.livelli);
    aggiunte.value = base.aggiunte;
    esperienza.value = base.esperienza;
    negozi.checked = negoziRiforniti({ negozi: "auto", lotte: base.lotte });
    negoziScelti = false;
    modulo.dispatchEvent(new Event("input"));
  });
}

/** Allinea menu, punti di partenza e riassunto alle scelte attuali. */
function aggiorna() {
  const attuali = scelte();
  scelti.hidden = attuali.starter !== "scelti";
  blocca(attuali);
  aiutoLivelli.textContent = aiutoSuiLivelli(attuali);
  trova("#negozi-aiuto").textContent = aiutoSuiNegozi();
  const accese = (quali: readonly Extra[], altre = 0) => {
    const quante = attuali.extra.filter((e) => quali.includes(e)).length + altre;
    return quante > 0 ? riempi(testi.novita.accese, { quante }) : "";
  };
  trova("#comodita-quante").textContent = accese(COMODITA);
  trova("#sorprese-quante").textContent = accese(CAOS, attuali.tema === null ? 0 : 1);
  const attuale = difficoltaDi(attuali);
  for (const [tasto, nome] of tasti) tasto.setAttribute("aria-pressed", String(nome === attuale));
  mostraRiepilogo(attuali);
  mostraInvito();
  guida.aggiorna();
}

/** Spegne le scelte che con le altre non cambierebbero niente, e accanto dice perché e dove si sbloccano. */
function blocca(o: Opzioni) {
  const bloccate = ferme(o);
  const voci = {
    aggiunte: [aggiunte, testi.aggiunteAiuto, "lotte"],
    leggendari: [leggendari, testi.leggendariAiuto, "percorsi"],
    tema: [tema, o.tema !== null && o.extra.includes("tipi") ? `${testi.novita.tema.aiuto} ${testi.novita.tema.conTipi}` : testi.novita.tema.aiuto, "percorsi"],
  } as const satisfies Record<Ferma, readonly [HTMLSelectElement, string, Passo]>;
  for (const [nome, [menu, aiuto, passo]] of Object.entries(voci) as [Ferma, (typeof voci)[Ferma]][]) {
    const ferma = bloccate.includes(nome);
    menu.disabled = ferma;
    const dove = trova(`#${nome}-aiuto`);
    dove.textContent = ferma ? testi.bloccate[nome] : aiuto;
    // Il tasto sta fuori dall'etichetta: dentro, un tocco finirebbe sul menu.
    const campo = menu.closest(".campo")!;
    campo.querySelector(".sblocca")?.remove();
    if (ferma) campo.append(bottone(crea, testi.bloccate[passo === "lotte" ? "vaiLotte" : "vaiPercorsi"], () => guida.vai("crea", passo), "collegamento sblocca"));
  }
}

/** Ultima occhiata prima di creare: ogni voce riporta al passo in cui si cambia. */
function mostraRiepilogo(attuali: Opzioni) {
  const testo = codice.value.trim();
  const o = testo ? opzioniDa(testo) : attuali;
  const g = testi.guida;
  if (!o) {
    riepilogo.replaceChildren();
    return;
  }
  const profilo = TUTTI_I_PROFILI.find((p) => p.codice === romScelta);
  const categoria = testo ? categoriaDi(testo) : difficoltaDi(o);
  const sfida = testo ? sfidaDelCodice(testo) : null;
  const voce = (passo: Passo, titolo: string, ...righe: string[]) => {
    const tasto = crea("button", "", "voce-scelta") as HTMLButtonElement;
    tasto.type = "button";
    tasto.append(crea("small", titolo), ...righe.map((riga) => crea("span", riga)));
    tasto.addEventListener("click", () => guida.vai("crea", passo));
    return tasto;
  };
  const voci = crea("div", "", "voci-scelte");
  voci.append(
    voce("gioco", g.passi.gioco, profilo ? riempi(testi.diario.giocoInLingua, {
      gioco: testi[versioneDi(profilo.codice)![1]], lingua: testi.lingue[profilo.lingua as "italiano"] }) : ""),
    voce("difficolta", g.passi.difficolta, testo ? nomeDifficolta(testi, testo) : nomeCategoria(testi, categoria ?? "personalizzata"),
      ...(sfida ? [nomeSfida(testi, sfida), ...nomeTraguardo(testi, sfida)] : [])),
    voce("percorsi", testi.percorsi, testi.livelliPercorsi[o.percorsi].nome),
    voce("lotte", testi.lotte, testi.livelliLotte[o.lotte].nome),
    voce(
      "ritocchi", testi.altreScelte,
      `${testi.livelli}: ${nomeLivelli(o.livelli, o.lotte)}`, `${testi.starter}: ${testi.starterScelte[o.starter]}`,
      `${testi.negozi}: ${negoziRiforniti(o) ? g.si : g.no}`, `${testi.premi}: ${testi.premiScelte[o.premi]}`, `${testi.evoluzioni}: ${o.evoluzioniSenzaScambi ? g.si : g.no}`,
      `${testi.regali}: ${o.regali ? g.si : g.no}`, ...RINFORZI.map((e) => `${testi.novita.voci[e].nome}: ${o.extra.includes(e) ? g.si : g.no}`),
      ...([[testi.novita.comodita.titolo, COMODITA, []], [testi.novita.sorprese.titolo, CAOS, o.tema === null ? [] : [tipoSolo(o.tema)]]] as const)
        .map(([titolo, quali, altre]) => {
          const accese = [...o.extra.filter((e) => (quali as readonly Extra[]).includes(e)).map((e) => testi.novita.voci[e].nome), ...altre];
          return `${titolo}: ${accese.join(", ") || testi.novita.nessuna}`;
        }),
    ),
  );
  const figura = crea("div", "", "figura");
  figura.setAttribute("aria-hidden", "true");
  const chi = sfida ? (sfida.tipo === "impossibile" ? "hardcore" : sfida.tipo) : categoria;
  figura.innerHTML = chi && chi !== "personalizzata" ? mascotte(chi) : figurina("stivalo");
  riepilogo.replaceChildren(
    crea("p", g.finaleAiuto), ...(cambiata() ? [notaCambiata()]
      : testo ? [crea("p", daDove(testo), "nota")] : []), figura, voci,
  );
}

const tipoSolo = (tipo: number) => riempi(testi.novita.tema.regola, { tipo: testi.tipi[tipo]! });

function daDove(testo: string): string {
  const sfida = sfidaDelCodice(testo);
  if (!codiceAttuale(testo)) return testi.daCodiceVecchio;
  if (!sfida) return testi.daCodice;
  return sfida.settimana ? riempi(testi.sfide.settimana.finale, { numero: sfida.settimana }) : testi.sfide.alVolo.finale;
}
/** Vero se chi ha accettato una sfida ha poi toccato una scelta: non è più la partita di tutti. Le Comodità non contano. */
const cambiata = () => Boolean(invito?.sfida && senzaComodita(codice.value) !== senzaComodita(invito.codice));
function notaCambiata(): HTMLElement {
  const nota = crea("div", "", "nota codice");
  nota.append(crea("span", testi.sfide.cambiata), bottone(crea, testi.sfide.rimetti, () => accogli(invito!)));
  return nota;
}

/** Che cosa manca per andare avanti. */
function manca(passo: Passo): string | null {
  if (passo === "gioco") return file ? null : testi.guida.serveRom;
  if (passo !== "ritocchi") return null;
  const testo = codice.value.trim();
  if (testo) return opzioniDa(testo) ? null : testi.codiceErrato;
  const { starterScelti } = scelte();
  return new Set(starterScelti).size === starterScelti.length ? null : testi.starterUguali;
}

/** Il riquadro per chi arriva da un link: dice che partita è e lascia scegliere se rifarla uguale. */
function mostraInvito() {
  const riquadro = trova("#invito");
  riquadro.hidden = !invito;
  if (!invito) return;
  const { gioco, codice: suo, opzioni, mia, amico } = invito;
  const sfida = sfidaDelCodice(suo);
  const versione = versioneDi(gioco);
  const titolo = crea("h2", mia ? testi.diario.rifaiTitolo : invito.sfida && !amico ? nomeSfida(testi, sfida!) : testi.invito.titolo);
  titolo.id = "t-invito";
  const etichette = crea("p", "", "punti");
  if (versione) etichette.append(crea("b", testi[versione[1]], `gioco ${versione[0]}`));
  etichette.append(...[
    nomeDifficolta(testi, suo),
    ...(sfida ? [...sfida.varianti.map((v) => testoVariante(testi, v, opzioni.tema).nome), ...nomeTraguardo(testi, sfida)] : [
      `${testi.percorsi}: ${testi.livelliPercorsi[opzioni.percorsi].nome}`,
      `${testi.lotte}: ${testi.livelliLotte[opzioni.lotte].nome}`,
    ]),
  ].map((t) => crea("span", t)));
  const uguale = senzaComodita(codice.value) === senzaComodita(suo);
  const modi = crea("div", "", "modi");
  modi.append(...([["stessa", suo], ["diversa", ""]] as const).map(([modo, valore]) => {
    const tasto = crea("button", "") as HTMLButtonElement;
    tasto.type = "button";
    tasto.id = `invito-${modo}`;
    tasto.setAttribute("aria-pressed", String(uguale === (modo === "stessa")));
    tasto.append(crea("strong", testi.invito[modo]), crea("span", testi.invito[`${modo}Aiuto`]));
    tasto.addEventListener("click", () => {
      annulla();
      codice.value = valore;
      imposta(opzioni);
      aggiorna();
      trova(`#invito-${modo}`).focus({ preventScroll: true });
    });
    return tasto;
  }));
  const nomeCompleto = versione ? riempi(testi.diario.giocoInLingua, {
    gioco: testi[versione[1]], lingua: (testi.lingue as Record<string, string>)[TUTTI_I_PROFILI.find((p) => p.codice === mia)?.lingua ?? ""] ?? "",
  }) : "";
  const avvisi = !uguale ? []
    : mia && romScelta && romScelta !== mia ? [riempi(testi.diario.rifaiAltra, { gioco: nomeCompleto })]
    : giocoScelto && versione && giocoScelto !== gioco ? [riempi(testi.invito.altroGioco, { gioco: testi[versione[1]] })]
    : !codiceAttuale(suo) ? [mia ? testi.diario.spazioVecchia : testi.invito.altraVersione] : [];
  if (invito.sfida) {
    const tasti = crea("div", "", "codice");
    tasti.append(bottone(crea, testi.sfide.ripenso, ripensaci));
    riquadro.replaceChildren(titolo, etichette, crea("p", testi.sfide.cosaFare), ...(cambiata() ? [notaCambiata()] : []), tasti);
    return;
  }
  riquadro.replaceChildren(
    titolo, etichette, ...(mia ? [] : [modi]), ...avvisi.map((t) => crea("p", t, "nota")),
    crea("p", mia ? riempi(testi.diario.rifaiAiuto, { gioco: nomeCompleto }) : testi.invito.cosaFare),
  );
}

/** Vero se la pagina è stata solo ricaricata: il telefono lo fa da sé quando la si riapre dopo un po'. */
const ricaricata = history.state !== null;
/** Se l'indirizzo contiene una partita, la prepara. Chi stava guardando le sue partite resta lì. */
function leggiInvito(arriva?: Event) {
  const arrivato = invitoDa(location.hash);
  if (!arrivato) return;
  const sfida = arrivato.gioco ? null : sfidaDelCodice(arrivato.codice);
  if (sfida) ricordaPrima();
  accogli({ ...arrivato, amico: true, ...(sfida ? { sfida } : {}) });
  if (arriva || !ricaricata) guida.vai("crea", "gioco");
}

/** Dal diario: la stessa ROM di prima, senza averla dovuta conservare. */
function rifai(gioco: string, suo: string) {
  accogli({ gioco: gioco.slice(0, 3), codice: suo, opzioni: opzioniDa(suo)!, mia: gioco });
  const pronta = romScelta === gioco && codiceAttuale(suo);
  guida.vai("crea", pronta ? "finale" : "gioco");
  if (pronta) modulo.requestSubmit();
}

/** Rifà i conti di una partita vecchia, per riempire i suoi percorsi: la ROM che ne esce si butta. */
async function rileggi(rom: File, p: Pick<Partita, "gioco" | "codice">, avanza: (percento: number) => void) {
  const t = testi;
  const errore = (codice: string) => (t.errori as Record<string, string>)[codice] ?? t.errori.sconosciuto;
  try {
    avanza(0);
    const { profilo, originale } = await ispeziona(rom);
    if (profilo.codice !== p.gioco) return riempi(t.partita.manca.altra, { gioco: t[versioneDi(p.gioco)![1]] });
    if (!originale) return t.partita.manca.modificata;
  } catch (motivo) {
    return errore(codiceErrore(motivo));
  }
  return new Promise<{ atlante: Atlante; icone: Icone | null } | string>((fatto) => {
    const conti = new Generatore();
    const finito = (esito: { atlante: Atlante; icone: Icone | null } | string) => { conti.terminate(); fatto(esito); };
    conti.onmessage = ({ data }: MessageEvent<Risposta>) => {
      if ("percento" in data) avanza(data.percento);
      else finito(data.ok ? { atlante: data.atlante, icone: data.icone } : errore(data.errore));
    };
    conti.onerror = () => finito(t.errori.sconosciuto);
    conti.postMessage({ file: rom, opzioni: opzioniDa(p.codice)! } satisfies Richiesta);
  });
}

function ricordaPrima() {
  if (!invito?.sfida) primaDellaSfida = { invito, codice: codice.value, opzioni: scelte() };
}
/** Una sfida della settimana o al volo: qualunque gioco si abbia, il codice è lo stesso per tutti. */
function accettaSfida(sfida: Sfida) {
  ricordaPrima();
  accogli({ gioco: "", codice: sfida.codice, opzioni: sfida.opzioni, sfida });
  guida.vai("crea", "gioco");
}
/** I tasti per mandarla a un amico prima ancora di crearla. */
function mandaSfida(sfida: Sfida): HTMLElement[] {
  const link = linkSfida(pagina(), sfida.codice);
  const scritto = crea("code", link);
  const tasti = [tastoCopia(() => testi.condividi.copia, () => link, scritto)];
  if ("share" in navigator) {
    tasti.unshift(bottone(crea, testi.condividi.manda, () => { navigator.share({ text: testi.condividi.messaggio, url: link }).catch(() => {}); }));
  }
  return [...tasti, scritto];
}
function ripensaci() {
  if (!primaDellaSfida) return;
  annulla();
  invito = primaDellaSfida.invito;
  codice.value = primaDellaSfida.codice;
  imposta(primaDellaSfida.opzioni);
  aggiorna();
}

function accogli(arrivato: InvitoAperto) {
  invito = arrivato;
  annulla();
  codice.value = arrivato.codice;
  imposta(arrivato.opzioni);
  aggiorna();
}
addEventListener("hashchange", leggiInvito);

const tastiLingua = [...document.querySelectorAll<HTMLButtonElement>("[data-lingua]")];
/** Riscrive la pagina senza toccare la ROM e le scelte già fatte. */
function mostraLingua() {
  testi = TESTI[lingua];
  document.documentElement.lang = lingua;
  document.title = testi.titoloPagina;
  for (const tasto of tastiLingua) tasto.setAttribute("aria-pressed", String(tasto.dataset.lingua === lingua));
  for (const [el, testo] of scritte) {
    if (el.isConnected) el.textContent = testo();
    else scritte.delete(el);
  }
  disegnaPronta?.();
  if (partitaAperta) diario.mostra(partitaAperta);
  aggiorna();
  disegnaSfide();
}
for (const tasto of tastiLingua) {
  tasto.addEventListener("click", () => {
    lingua = tasto.dataset.lingua as Lingua;
    try {
      localStorage.setItem(MEMORIA_LINGUA, lingua);
    } catch { /* La scelta vale solo per questa visita. */ }
    mostraLingua();
  });
}
const guida: Guida = preparaGuida({
  testi: () => testi, crea, manca,
  dopo: (passo) => (passo === "gioco" && invito ? "finale" : ({
    gioco: "difficolta", difficolta: "percorsi", percorsi: "lotte", lotte: "ritocchi", ritocchi: "finale", finale: "finale" } as const)[passo]),
  pronta: () => (disegnaPronta ? partitaPronta : null),
  partita: (chiave) => { partitaAperta = chiave; diario.mostra(chiave); disegnaSfide(); },
});
// L'app installata resta aperta per giorni: quando ci si torna può essere arrivato lunedì.
document.addEventListener("visibilitychange", () => { if (!document.hidden) disegnaSfide(); });
trova("#scorciatoia").addEventListener("click", () => guida.vai("crea", "finale"));
preparaApp(() => testi, crea);
mostraLingua();
leggiInvito();

// Cambiando le scelte, il risultato di prima non vale più.
modulo.addEventListener("input", (evento) => {
  annulla();
  if (evento.target === negozi) negoziScelti = true;
  // Finché chi gioca non decide da sé, i negozi seguono gli allenatori: riforniti solo in Hardcore.
  if ((evento.target as HTMLInputElement).name === "lotte" && !negoziScelti) negozi.checked = negoziRiforniti({ negozi: "auto", lotte: scelte().lotte });
  if (evento.target !== codice) {
    // Le Comodità non cambiano i Pokémon: accenderle non fa uscire dalla sfida. Chi cambia altro vuole la sua partita.
    const sfida = COMODITA.some((nome) => novita[nome].interruttore === evento.target) ? sfidaDelCodice(codice.value) : null;
    codice.value = sfida ? codiceDa(conComodita(sfida.opzioni, scelte().extra)) : "";
  } else {
    const o = opzioniDa(codice.value);
    if (o) imposta(o);
  }
  aggiorna();
});

modulo.addEventListener("submit", (evento) => {
  evento.preventDefault();
  // Invio dentro un campo vale come "Avanti": la ROM si crea solo dall'ultimo passo.
  if (document.body.dataset.qui !== "finale") {
    trova("#avanti").click();
    return;
  }
  annulla();
  if (!file) return;
  const opzioni = codice.value.trim() ? opzioniDa(codice.value) : scelte();
  if (!opzioni) {
    mostra(crea("p", () => testi.codiceErrato, "errore"));
    return;
  }
  if (new Set(opzioni.starterScelti).size !== opzioni.starterScelti.length) {
    mostra(crea("p", () => testi.starterUguali, "errore"));
    return;
  }
  pulsante.disabled = true;
  scrivi(pulsante, () => riempi(testi.creazione, { percento: 0 }));

  lavoro = new Generatore();
  lavoro.onmessage = ({ data }: MessageEvent<Risposta>) => {
    if ("percento" in data) {
      scrivi(pulsante, () => riempi(testi.creazione, data));
      return;
    }
    fine();
    if (!data.ok) {
      mostra(messaggio(data.errore));
      return;
    }
    const nome = `${data.gioco}-randomizer-${opzioni.seme}`;
    const titolo = crea("h2", () => testi.pronta);
    titolo.tabIndex = -1;
    const azioni = crea("div", "", "azioni");
    const testo = (contenuto: string) => new Blob([contenuto], { type: "text/plain" });
    disegnaPronta = () => {
      liberaIndirizzi();
      const { riepilogo, boss } = data.istruzioni[lingua];
      azioni.replaceChildren(
        scaricamento(testi.scaricaRom, data.rom, `${nome}.nds`),
        scaricamento(testi.scaricaRiepilogo, testo(riepilogo), `${nome}.txt`, "secondaria"),
        ...(boss ? [scaricamento(testi.scaricaBoss, testo(boss), `${nome}-boss.txt`, "secondaria")] : []),
      );
    };
    disegnaPronta();
    const riga = crea("p", "", "codice");
    const codiceScritto = crea("code", data.codice);
    riga.append(crea("span", () => testi.codiceDaCondividere), codiceScritto, tastoCopia(() => testi.copia, () => data.codice, codiceScritto));
    // Chi arriva da un link e tiene la stessa partita ha accettato una sfida.
    const accettata = Boolean(invito?.amico && senzaComodita(invito.codice) === senzaComodita(data.codice) && data.gioco.startsWith(invito.gioco));
    partitaPronta = diario.segna(data.gioco, data.codice, accettata, data);
    disegnaSfide();
    const altra = crea("button", () => testi.guida.unAltra) as HTMLButtonElement;
    altra.type = "button";
    altra.addEventListener("click", () => {
      codice.value = "";
      aggiorna();
      modulo.requestSubmit();
    });
    const ancora = crea("p", "", "codice");
    ancora.append(altra, crea("span", () => testi.guida.unAltraAiuto));
    const senza = data.mancate.length === 0 ? [] : [crea("p", () => riempi(testi.novita.mancate, {
      elenco: data.mancate.map((e) => testi.novita.voci[e].nome).join(", ") }), "nota")];
    mostra(titolo, crea("p", () => testi.leggiIstruzioni), ...senza, azioni, crea("p", () => testi.provaPrima), condividi(data.gioco, data.codice), riga, ancora, crea("p", () => testi.diario.segnata));
    titolo.focus({ preventScroll: true });
  };
  lavoro.onerror = () => {
    fine();
    mostra(messaggio("sconosciuto"));
  };
  lavoro.postMessage({ file, opzioni } satisfies Richiesta);
});

function scelte(): Opzioni {
  const dati = new FormData(modulo);
  return pulisci({
    percorsi: Number(dati.get("percorsi")) as Livello,
    lotte: Number(dati.get("lotte")) as LivelloLotte,
    aggiunte: aggiunte.value as Opzioni["aggiunte"],
    evoluzioniSenzaScambi: evoluzioni.checked,
    leggendari: leggendari.value as Opzioni["leggendari"],
    livelli: Number(livelli.value) as Opzioni["livelli"],
    esperienza: esperienza.value as Opzioni["esperienza"],
    negozi: negoziDa(negozi.checked, Number(dati.get("lotte"))),
    premi: premi.value as Opzioni["premi"],
    regali: regali.checked,
    starter: starter.value as Opzioni["starter"],
    starterScelti: starter.value === "scelti"
      ? [...scelti.querySelectorAll("select")].map((s) => Number(s.value)) : [],
    extra: NOMI_EXTRA.filter((nome) => novita[nome].interruttore.checked && !novita[nome].interruttore.disabled),
    tema: tema.value === "" ? null : Number(tema.value),
    versione: MOTORE,
    seme: nuovoSeme(),
  });
}

/** I negozi che seguono il viaggio ci sono dalla versione 7: chi porta un codice di prima ha ancora i suoi. */
function aiutoSuiNegozi(): string {
  const testo = codice.value.trim();
  if (testo && motoreDi(testo) < 7) return testi.negoziAiuto.vecchi;
  return testi.negoziAiuto[gruppoScelto === "unima2" ? "unima" : gruppoScelto];
}

/** Due esempi concreti: un boss dell'inizio e uno della fine, ai livelli del gioco originale. */
const [BOSS_INIZIO, BOSS_FINE] = [13, 59];
function aiutoSuiLivelli({ lotte, livelli: percentuale }: Opzioni): string {
  if (lotte !== 4 && percentuale === 0) return testi.livelliUguali;
  const [inizio, fine] = [BOSS_INIZIO, BOSS_FINE].map((l) => livelloAllenatore(l, lotte, percentuale));
  const esempio = riempi(testi.livelliEsempio, { inizio: inizio!, fine: fine!, prima: BOSS_INIZIO, dopo: BOSS_FINE });
  return lotte === 4 ? `${testi.livelliHardcore} ${esempio}` : esempio;
}

/** La Hardcore ha livelli suoi, più alti: la percentuale si aggiunge a quelli. */
function nomeLivelli(v: number, lotte: number): string {
  const percentuale = v === 0 ? "" : `${v > 0 ? "+" : ""}${v}%`;
  return lotte === 4 ? `Hardcore ${percentuale}`.trim() : percentuale || testi.originali;
}

function fine() {
  lavoro?.terminate();
  lavoro = undefined;
  pulsante.disabled = false;
  scrivi(pulsante, () => testi.crea);
}

/** Copia un testo; se il browser non lo permette lo seleziona, così si copia a mano. */
function tastoCopia(nome: () => string, contenuto: () => string, scritto: HTMLElement): HTMLButtonElement {
  const tasto = crea("button", nome) as HTMLButtonElement;
  tasto.type = "button";
  const aMano = () => getSelection()?.selectAllChildren(scritto);
  tasto.addEventListener("click", () => {
    if (!navigator.clipboard) aMano();
    else navigator.clipboard.writeText(contenuto()).then(() => scrivi(tasto, () => testi.copiato), aMano);
  });
  return tasto;
}

/** Un file aperto dal disco non ha un indirizzo che gli altri possano aprire: vale quello del sito. */
function pagina(): string {
  return location.protocol === "https:" ? location.origin + location.pathname : SITO;
}

/** Il riquadro con il link della partita appena creata. */
function condividi(gioco: string, codicePartita: string): HTMLElement {
  const link = linkPartita(pagina(), gioco, codicePartita);
  const riquadro = crea("section", "", "condividi");
  const scritto = crea("code", link);
  const tasti = crea("div", "", "codice");
  tasti.append(tastoCopia(() => testi.condividi.copia, () => link, scritto));
  if ("share" in navigator) {
    const manda = crea("button", () => testi.condividi.manda) as HTMLButtonElement;
    manda.type = "button";
    // Chi chiude il menu senza scegliere niente non ha fatto un errore.
    manda.addEventListener("click", () => { navigator.share({ text: testi.condividi.messaggio, url: link }).then(() => diario.segna(gioco, codicePartita, true), () => {}); });
    tasti.prepend(manda);
  }
  const versione = versioneDi(gioco)!;
  riquadro.append(
    crea("h3", () => testi.condividi.titolo), crea("p", () => riempi(testi.condividi.testo, { gioco: testi[versione[1]] })), scritto, tasti,
  );
  return riquadro;
}

/** Mostra com'è andata la creazione; con la ROM pronta il riepilogo non serve più. */
function mostra(...contenuto: HTMLElement[]) {
  risultato.replaceChildren(...contenuto);
  riepilogo.hidden = trova("#t-finale").hidden = disegnaPronta !== undefined;
  guida.aggiorna();
  scrollTo({ top: 0 });
}

function annulla() {
  fine();
  liberaIndirizzi();
  disegnaPronta = undefined;
  risultato.replaceChildren();
  riepilogo.hidden = trova("#t-finale").hidden = false;
  guida.aggiorna();
}

function liberaIndirizzi() {
  indirizzi.forEach((u) => URL.revokeObjectURL(u));
  indirizzi = [];
}

function scaricamento(testo: string, contenuto: Blob, nome: string, classe = ""): HTMLAnchorElement {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(contenuto);
  indirizzi.push(a.href);
  a.download = nome;
  a.textContent = testo;
  a.className = `scarica ${classe}`.trim();
  return a;
}

function messaggio(errore: string): HTMLElement {
  return crea("p", () => (testi.errori as Record<string, string>)[errore] ?? testi.errori.sconosciuto, "errore");
}

function crea(tag: string, testo: Scritta, classe?: string): HTMLElement {
  const el = document.createElement(tag);
  scrivi(el, testo);
  if (classe) el.className = classe;
  return el;
}
