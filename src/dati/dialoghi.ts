// Cambia il nome di un Pokémon dentro le frasi del gioco. Le frasi sono elenchi di codici: lettere, a capo, cambi di
// finestra e variabili (il nome di chi gioca, per esempio). Se la riga diventa troppo lunga si va a capo di nuovo.

/** Codici speciali di una generazione. */
export interface Codici {
  aCapo: number;
  spazi: readonly number[];
  /** Le variabili cominciano con questo codice, poi comando, quanti numeri e i numeri. */
  variabile: number;
  /** Da qui in poi comincia una finestra nuova. */
  finestra: (blocco: readonly number[]) => boolean;
  /** Codici per "premi un tasto e continua nella finestra dopo". */
  continua: readonly number[];
}
export const CODICI_QUARTA: Codici = {
  aCapo: 0xe000, spazi: [1, 0x1de], variabile: 0xfffe, finestra: ([c]) => c === 0x25bc || c === 0x25bd, continua: [0x25bc],
};
export const CODICI_QUINTA: Codici = {
  aCapo: 0xfffe, spazi: [0x20, 0x3000], variabile: 0xf000,
  finestra: ([c, comando]) => c === 0xf000 && (comando === 0xbe00 || comando === 0xbe01), continua: [0xf000, 0xbe01, 0, 0xfffe],
};

/** Divide la frase in pezzi che non si possono spezzare: una lettera, oppure una variabile intera. */
function pezzi(frase: readonly number[], { variabile }: Codici): number[][] {
  const fatti: number[][] = [];
  for (let i = 0; i < frase.length;) {
    const lungo = frase[i] === variabile ? 3 + (frase[i + 2] ?? 0) : 1;
    fatti.push(frase.slice(i, i + lungo));
    i += lungo;
  }
  return fatti;
}

/** Una variabile occupa più o meno quanto un nome. */
const LARGO_VARIABILE = 8;
const RIGHE_PER_FINESTRA = 2;

/** `base`: la stessa lettera, maiuscola o minuscola, deve dare lo stesso valore. Null se la frase non contiene quei nomi. */
export function cambiaNomiNellaFrase(
  frase: readonly number[], nomi: readonly (readonly [da: readonly number[], a: readonly number[]])[], codici: Codici, base: (c: number) => unknown,
): number[] | null {
  const parti = pezzi(frase, codici);
  const larghezza = (riga: readonly number[][]) => riga.reduce((t, p) => t + (p.length === 1 ? 1 : LARGO_VARIABILE), 0);
  const righeDi = (elenco: readonly number[][]) => {
    const righe: number[][][] = [[]];
    for (const p of elenco) {
      if (codici.finestra(p) || p[0] === codici.aCapo) righe.push([]);
      else righe.at(-1)!.push(p);
    }
    return righe;
  };
  const massimo = Math.max(...righeDi(parti).map(larghezza));

  const nuove: number[][] = [];
  let trovati = 0;
  for (let i = 0; i < parti.length;) {
    const nome = nomi.find(([da]) => da.length > 0 && da.every((c, k) => parti[i + k]?.length === 1 && base(parti[i + k]![0]!) === base(c)));
    if (nome) {
      nuove.push(...nome[1].map((c) => [c]));
      i += nome[0].length;
      trovati++;
    } else nuove.push(parti[i++]!);
  }
  if (trovati === 0) return null;
  if (Math.max(...righeDi(nuove).map(larghezza)) <= massimo) return nuove.flat();

  // Una finestra alla volta: le parole si ridistribuiscono sulle righe, e quelle che non ci stanno passano alla finestra dopo.
  const uscita: number[] = [];
  let finestra: number[][] = [];
  const spazio = codici.spazi.find((s) => frase.includes(s)) ?? codici.spazi[0]!;
  const chiudi = () => {
    if (Math.max(0, ...righeDi(finestra).map(larghezza)) <= massimo) {
      uscita.push(...finestra.flat());
      finestra = [];
      return;
    }
    const parole: number[][][] = [[]];
    const inizio: number[][] = [];
    while (finestra[0] && finestra[0][0] === codici.aCapo) inizio.push(finestra.shift()!);
    const fine: number[][] = [];
    while (finestra.at(-1)?.[0] === codici.aCapo) fine.unshift(finestra.pop()!);
    for (const p of finestra) {
      if (p.length === 1 && (p[0] === codici.aCapo || codici.spazi.includes(p[0]!))) parole.push([]);
      else parole.at(-1)!.push(p);
    }
    const righe: number[][][] = [];
    for (const parola of parole.filter((x) => x.length > 0)) {
      const ultima = righe.at(-1);
      if (ultima && larghezza(ultima) + 1 + larghezza(parola) <= massimo) ultima.push([spazio], ...parola);
      else righe.push([...parola]);
    }
    uscita.push(...inizio.flat());
    righe.forEach((riga, i) => {
      if (i > 0) uscita.push(...(i % RIGHE_PER_FINESTRA === 0 ? codici.continua : [codici.aCapo]));
      uscita.push(...riga.flat());
    });
    uscita.push(...fine.flat());
    finestra = [];
  };
  for (const p of nuove) {
    if (!codici.finestra(p)) {
      finestra.push(p);
      continue;
    }
    chiudi();
    uscita.push(...p);
  }
  chiudi();
  return uscita;
}
