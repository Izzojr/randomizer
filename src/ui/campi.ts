// Pezzi della pagina usati da più parti.
export type Testo = string | (() => string);
export type Crea = (tag: string, testo: Testo, classe?: string) => HTMLElement;

/** Un tasto per scegliere un file. Con `tipi` vuoto si vedono tutti: i telefoni spengono quelli che non conoscono. */
export function sceltaFile(crea: Crea, titolo: Testo, tipi: string, scelto: (file: File) => void): HTMLElement {
  const el = crea("label", "", "ricarica");
  const campo = document.createElement("input");
  campo.type = "file";
  campo.accept = tipi;
  campo.addEventListener("change", () => {
    const file = campo.files?.[0];
    // Il file si legge prima di svuotare il campo, altrimenti alcuni browser lo perdono.
    if (file) scelto(file);
    campo.value = "";
  });
  el.append(crea("span", titolo), campo);
  return el;
}
/** Un paragrafo per ogni riga del testo: le due lingue hanno sempre lo stesso numero di righe. */
export const paragrafi = (crea: Crea, testo: () => string): HTMLElement[] =>
  testo().split("\n").map((_, i) => crea("p", () => testo().split("\n")[i] ?? ""));

export function bottone(crea: Crea, testo: Testo, fai: () => void, classe = ""): HTMLButtonElement {
  const el = crea("button", testo, classe) as HTMLButtonElement;
  el.type = "button";
  el.addEventListener("click", fai);
  return el;
}
