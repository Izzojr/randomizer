// Sfida "un solo tipo": in ogni luogo più Pokémon possibile di quel tipo, con tre regole per tenere viva la partita.
// 1. Le famiglie arrivano un po' alla volta: c'è qualcosa di nuovo da catturare fino alla fine del viaggio.
// 2. Quanti per luogo dipende da quante famiglie sono già arrivate: così luoghi vicini non sono tutti uguali.
// 3. Ogni tanto un luogo resta vuoto: nessun Pokémon di quel tipo. Mai prima della prima palestra, mai due di fila.
import type { Specie } from "../dati/specie.ts";
import { tettoForza, type Famiglie } from "./famiglie.ts";
import type { TrattoDiViaggio } from "./percorsi.ts";
import type { Casuale } from "./rng.ts";

/** Quanti incontri di ogni luogo, al massimo, sono del tipo scelto: gli altri servono a chi deve usare mosse di altri tipi. */
const PARTE = 0.65;
/** Al massimo una famiglia su due tra quelle arrivate finisce nello stesso luogo. */
const FAMIGLIE_PER_POSTO = 2;
/** Famiglie che si trovano subito, e parte di tutte quelle che esistono. */
const [PRIME_FAMIGLIE, SUBITO] = [4, 0.3];
/** Sotto questo numero di famiglie il tipo è raro (Drago, Spettro…): valgono anche quelle difficili da catturare. */
const TIPO_RARO = 12;
/** Quelle difficili da catturare aspettano: prima di questo livello arrivano solo se delle altre ce ne sono meno di così. */
const [LIVELLO_DIFFICILI, POCHE] = [20, 3];
/** Dopo un luogo vuoto ne passano almeno due con qualcosa; poi ogni luogo ha questa probabilità di essere vuoto. */
const [PAUSA, PROBABILITA_VUOTO] = [2, 0.35];
/** Al massimo un luogo vuoto ogni quattro, in ogni tratto del viaggio. */
const VUOTI_OGNI = 4;
const ACQUA = 10;

export interface Ritmo {
  tipo: number;
  /** Zone dove il tipo scelto non deve comparire. */
  vuote: ReadonlySet<number>;
  /** Vero se le famiglie difficili da catturare possono essere incontri comuni. */
  raro: boolean;
  /** Vero se quella specie è di una famiglia già arrivata a questo punto del viaggio. */
  arrivata(s: Specie): boolean;
  /** Da chiamare entrando in una zona: fa arrivare le famiglie nuove che ci possono vivere a quel livello. */
  entra(zona: number, livello: number): void;
}

/** `conAcqua`: zone in cui si nuota o si pesca. Con il tipo Acqua non possono restare vuote. `conCura`: dalla versione 7, starter e simili dopo gli altri. */
export function preparaRitmo(
  tipo: number, viaggio: readonly TrattoDiViaggio[], pool: readonly Specie[], famiglie: Famiglie, conAcqua: (zona: number) => boolean, caso: Casuale,
  conCura = false,
): Ritmo {
  const luoghi = viaggio.flatMap((t, tratto) => (t.luoghi ?? t.zone.map((z) => [z])).map((zone) => ({ zone, tratto })));
  const vuote = new Set<number>();
  let passati = 0;
  for (const [tratto, { luoghi: suoi, zone }] of viaggio.entries()) {
    let ancora = tratto === 0 ? 0 : Math.floor((suoi ?? zone).length / VUOTI_OGNI);
    for (const luogo of luoghi.filter((l) => l.tratto === tratto)) {
      const vuoto = ancora > 0 && passati >= PAUSA && caso.numero() < PROBABILITA_VUOTO && !(tipo === ACQUA && luogo.zone.some(conAcqua));
      passati = vuoto ? 0 : passati + 1;
      if (!vuoto) continue;
      ancora--;
      luogo.zone.forEach((z) => vuote.add(z));
    }
  }

  const contaFamiglie = (elenco: readonly Specie[]) => new Set(elenco.map((s) => famiglie.famiglia[s.id]!)).size;
  const suoi = pool.filter((s) => s.tipi.includes(tipo));
  const comuni = suoi.filter((s) => !famiglie.speciali.has(s.id));
  const raro = contaFamiglie(comuni) < TIPO_RARO;
  const ammessi = raro ? suoi : comuni;
  const tutte = contaFamiglie(ammessi);
  // A che punto del viaggio si trova ogni zona, da 0 a 1. Quelle fuori dal viaggio si visitano a gioco finito.
  const punto = new Map(luoghi.flatMap(({ zone }, i) => zone.map((z) => [z, i / Math.max(1, luoghi.length - 1)] as const)));
  const arrivate = new Set<number>();
  return {
    tipo, vuote, raro,
    arrivata: (s) => arrivate.has(famiglie.famiglia[s.id]!),
    entra(zona, livello) {
      const voluta = Math.max(PRIME_FAMIGLIE, Math.ceil(tutte * (SUBITO + (1 - SUBITO) * (punto.get(zona) ?? 1))));
      while (arrivate.size < voluta) {
        const pronte = (elenco: readonly Specie[]) => [...new Set(elenco.filter((s) => famiglie.livelloMinimo[s.id]! <= livello && s.forza <= tettoForza(livello))
          .map((s) => famiglie.famiglia[s.id]!))].filter((f) => !arrivate.has(f));
        let attese = conCura ? pronte(comuni) : pronte(ammessi);
        if (conCura && attese.length === 0 && (livello >= LIVELLO_DIFFICILI || arrivate.size < POCHE)) attese = pronte(ammessi);
        if (attese.length === 0) return;
        arrivate.add(caso.scegli(attese));
      }
    },
  };
}

/** Quanti incontri, su `posti`, prendono il tipo scelto quando le famiglie adatte sono `disponibili`. */
export const quantiDelTipo = (posti: number, disponibili: number) => (
  disponibili === 0 ? 0 : Math.min(Math.ceil(posti * PARTE), Math.ceil(disponibili / FAMIGLIE_PER_POSTO)));
