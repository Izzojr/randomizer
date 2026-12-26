// Lettura e scrittura di ROM grandi senza caricarle in memoria.
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";

export const flusso = (b: Blob) => Readable.fromWeb(b.stream() as ReadableStream);

export async function sha256(b: Blob) {
  const impronta = createHash("sha256");
  for await (const pezzo of flusso(b)) impronta.update(pezzo);
  return impronta.digest("hex");
}

/** "wx": non sovrascrive mai un file esistente. */
export const salva = (b: Blob, percorso: string) => pipeline(flusso(b), createWriteStream(percorso, { flags: "wx" }));
