// Le creature della pagina: tutte inventate e disegnate per Poké-Forge, mai personaggi dei giochi.
// Ogni disegno sta in un quadrato 100x100 e poggia sul bordo in basso.
import type { Difficolta } from "../random/opzioni.ts";

const NERO = "#1c1a26";

/** Lo stesso pezzo a sinistra e, allo specchio, a destra. */
const coppia = (pezzo: string) => `${pezzo}<g transform="matrix(-1 0 0 1 100 0)">${pezzo}</g>`;
const p = (colore: string, d: string) => `<path fill="${colore}" d="${d}"/>`;
const c = (colore: string, x: number, y: number, r: number, ry = r) => `<ellipse fill="${colore}" cx="${x}" cy="${y}" rx="${r}" ry="${ry}"/>`;
const linea = (d: string, spessore = 2.2, colore = NERO) =>
  `<path d="${d}" fill="none" stroke="${colore}" stroke-width="${spessore}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Due occhi alla stessa altezza, che ogni tanto si chiudono. */
const occhi = (x1: number, x2: number, y: number, r: number, colore = NERO, luce = "#fff") =>
  `<g class="occhi">${[x1, x2].map((x) => c(colore, x, y, r, r * 1.2) + c(luce, x + r * 0.3, y - r * 0.4, r * 0.36)).join("")}</g>`;

/** La volpe del sentiero: di giorno ha un sole sulla coda, di notte una lanterna. */
const volpe = (pelo: string, chiaro: string, scuro: string, coda: string, occhio: string, segni: string) =>
  `${linea("M66 90Q94 92 88 58", 9, pelo)}${coda}${p(pelo, "M30 100Q26 74 42 64H60Q72 76 70 100Z")}${p(chiaro, "M40 100Q38 80 50 74Q61 80 60 100Z")}
    ${coppia(p(pelo, "M24 46L20 8L47 30Z") + p(scuro, "M27 36L25 18L39 30Z"))}${p(pelo, "M18 42Q30 24 50 24Q70 24 82 42Q74 62 50 76Q26 62 18 42Z")}
    ${p(chiaro, "M18 42Q34 44 44 58L50 76Q26 62 18 42ZM82 42Q66 44 56 58L50 76Q74 62 82 42Z")}${occhi(38, 62, 46, 4.2, occhio)}${c(NERO, 50, 71, 4, 3)}${segni}`;

const DISEGNI = {
  // Di giorno
  fucinello: `${linea("M70 92Q92 92 90 72", 7, "#51617d")}${p("#38445c", "M78 58H102V74H78Z")}${p("#51617d", "M24 100Q22 74 38 66H62Q78 74 76 100Z")}
    ${p("#ff9d2e", "M38 100Q36 80 50 78Q64 80 62 100Z")}${p("#ffd76a", "M44 100Q43 88 50 86Q57 88 56 100Z")}
    ${p("#6d80a1", "M4 26H78L96 20Q94 40 76 44V56Q74 74 50 74Q26 74 24 56V44Q8 42 4 26Z")}${p("#93a5c4", "M4 26H78L96 20L94 28L78 33H6Z")}
    ${occhi(39, 61, 49, 5)}${p("#ff9d2e", "M40 61Q50 66 60 61Q58 70 50 70Q42 70 40 61Z")}`,
  vasolino: `${p("#f0d9a8", "M4 100Q2 88 14 86Q16 60 24 52Q36 50 36 66Q36 84 48 88H92Q100 92 98 100Z")}${linea("M22 54L16 36M31 53L34 35", 3, "#f0d9a8")}${c("#f0d9a8", 16, 35, 4)}${c("#f0d9a8", 34, 34, 4)}
    ${p("#c9643f", "M38 52H92L84 94H46Z")}${p("#e07f55", "M34 42H96V56H34Z")}${linea("M65 42Q64 28 66 18", 3.5, "#3c8a4a")}${p("#58b35c", "M66 26Q46 26 42 8Q62 6 66 26ZM66 22Q82 20 88 4Q68 2 66 22Z")}
    ${linea("M52 74Q58 66 65 74T78 74", 3, "#f0d9a8")}${occhi(21, 31, 68, 2.8)}${linea("M21 77Q26 81 31 77", 1.8)}`,
  farolo: `${p("#fff", "M38 52L42 14H58L62 52Z")}${p("#d8483a", "M40.500 32L41.700 22H58.300L59.500 32ZM38.500 48L39.600 40H60.400L61.500 48Z")}${p("#2f4a6d", "M36 14H64V9H36Z")}${p("#ffd76a", "M42 9V1H58V9Z")}${p("#d8483a", "M39 1L50 -8L61 1Z")}
    ${coppia(linea("M26 78L10 62M24 86L6 88M28 92L14 99", 4.5, "#2c8c95") + p("#3cb0b8", "M14 66Q-6 62 0 42L10 52L14 40Q26 52 14 66Z"))}
    ${p("#3cb0b8", "M16 76Q16 52 50 50Q84 52 84 76Q78 98 50 98Q22 98 16 76Z")}${p("#d5f1ea", "M26 84Q50 96 74 84Q66 98 50 98Q34 98 26 84Z")}${occhi(38, 62, 70, 4.6)}${linea("M43 81Q50 86 57 81")}`,
  stivalo: `${coppia(p("#2f6fb0", "M20 100V80H40V92Q46 94 46 100Z") + p("#ffd23c", "M18 78H42V84H18Z"))}${p("#f0805a", "M14 78Q8 48 26 40Q50 30 74 40Q92 48 86 78Z")}${coppia(c("#f0805a", 30, 36, 13) + c("#fff", 30, 34, 9) + c("#7fb7e6", 22, 58, 4) + c("#7fb7e6", 30, 66, 2.6))}
    ${p("#ffe3c2", "M28 78Q30 62 50 62Q70 62 72 78Z")}${occhi(31, 69, 35, 4.4)}${linea("M24 52Q50 66 76 52", 2.6)}`,
  aquilone: `${linea("M50 78Q36 86 48 92T44 106", 2.4, "#7a4b2a")}${p("#4bbf8a", "M44 88L34 82V94ZM44 88L54 82V94Z")}${p("#ef5a6f", "M50 4L88 42L50 80Z")}${p("#ffc94d", "M50 4L12 42L50 80Z")}${p("#ffe08f", "M50 4L12 42H50Z")}${p("#d8455b", "M50 42H88L50 80Z")}
    ${occhi(39, 61, 40, 4.6)}${linea("M42 52Q50 59 58 52")}`,
  volpesole: volpe("#ef8a4c", "#fff1d8", "#8f3f26", `${c("#ffc83d", 88, 48, 12)}${linea("M88 28V32M106 48H102M100 35L98 38M76 35L78 38", 3, "#ffc83d")}${c("#ffe7a1", 88, 48, 6)}`, "#4b2517", ""),
  isolona: `${p("#d9b777", "M34 40Q50 20 78 40Z")}${linea("M58 34Q56 20 62 10", 4, "#8b5a34")}${p("#4aa956", "M62 12Q46 0 40 14Q52 10 62 12ZM62 12Q80 2 84 18Q72 10 62 12ZM62 12Q58 22 50 24Q52 14 62 12Z")}
    ${p("#3f6fb8", "M4 70Q6 40 44 38Q84 38 90 66Q96 60 94 48Q104 50 106 60Q104 80 84 90Q70 100 42 100Q6 98 4 70Z")}${p("#e4eefb", "M5 76Q30 90 72 95Q60 100 42 100Q8 98 5 76Z")}${linea("M16 86Q24 92 34 95M30 85Q42 92 54 95", 2, "#9db8dd")}
    <g class="occhi">${c(NERO, 26, 68, 4, 4.8)}${c("#fff", 27.4, 66, 1.5)}</g>${p("#315a9a", "M52 80Q62 76 72 82Q66 94 56 94Z")}`,
  fornacione: `${coppia(p("#3a3240", "M30 34Q-2 30 -4 -4Q14 14 40 14Z") + p("#ff7a2b", "M-4 -4Q4 6 13 10L8 18Q-2 10 -4 -4Z"))}${p("#4a4152", "M10 100Q4 66 26 54H74Q96 66 90 100Z")}${p("#5f5569", "M20 50Q16 14 50 10Q84 14 80 50Q82 74 50 78Q18 74 20 50Z")}
    ${p("#3a3240", "M36 12L50 -10L64 12L50 24Z")}${linea("M20 74L30 82L24 96M80 74L70 82L76 96M50 24V34M28 26L36 32M72 26L64 32", 3, "#ff7a2b")}
    <g class="occhi">${coppia(p("#ffd76a", "M26 38L45 47Q38 54 29 50Z") + c(NERO, 37, 47, 2.2))}</g>${p("#c23a1c", "M28 58Q50 52 72 58Q70 76 50 76Q30 76 28 58Z")}${p("#ffb03a", "M36 72Q42 60 46 68Q50 56 54 68Q58 60 64 72Q58 76 50 76Q42 76 36 72Z")}
    ${p("#efe6da", "M30 57L38 56L35 65ZM62 56L70 57L65 65Z")}${p("#ff9d2e", "M36 100Q38 86 50 86Q62 86 64 100Z")}`,
  // Di notte
  volpeluna: volpe("#2f4a80", "#c9dcf7", "#182747", `${linea("M88 30V38", 3, "#c9a45a")}${p("#c9a45a", "M78 38H98L95 43H81ZM80 62H96V67H80Z")}${p("#ffe27a", "M80 43H96V62H80Z")}${c("#fff7d0", 88, 53, 4, 6)}`, "#12203f",
    `<g fill="#ffe27a"><circle cx="50" cy="32" r="1.800"/><circle cx="42" cy="36" r="1.200"/><circle cx="58" cy="36" r="1.200"/><circle cx="34" cy="86" r="1.500"/><circle cx="66" cy="82" r="1.500"/></g>`),
  sonnivolo: `${p("#dfeaf3", "M14 94Q18 60 18 48Q20 20 50 20Q80 20 82 48Q82 60 86 94Q78 104 70 94Q62 86 56 96Q50 104 44 96Q36 86 30 96Q20 104 14 94Z")}${p("#b9cede", "M66 26Q82 34 82 48Q82 60 86 94Q78 104 70 94Q76 60 66 26Z")}
    ${p("#4c5fb5", "M20 34Q30 4 66 2Q92 4 94 30Q82 18 76 34Z")}${p("#7f92e0", "M16 32H80V40H16Z")}${p("#ffe27a", "M94 26L97 32L103 33L98.500 37L100 43L94 40L88 43L89.500 37L85 33L91 32Z")}${c("#ffe27a", 42, 22, 2.4)}${c("#ffe27a", 58, 13, 2)}${c("#ffe27a", 68, 24, 2.4)}${p("#7fb0a0", "M24 72H38V86H24Z")}${linea("M24 72H38V86H24Z", 1.5, "#4d7d6e")}
    <g class="occhi">${linea("M34 54Q39 59 44 54M56 54Q61 59 66 54", 3)}</g>${c(NERO, 50, 68, 4.5, 6)}`,
  ombrellino: `${linea("M50 62V94Q50 102 42 100", 3.5, "#c9a45a")}${p("#3f8f86", "M2 60Q4 18 50 12Q96 18 98 60Q88 50 78 60Q70 48 60 60Q50 50 40 60Q30 48 22 60Q12 50 2 60Z")}${p("#56b0a4", "M50 12Q32 26 40 60Q30 48 22 60Q20 26 50 12Z")}
    ${coppia(p("#2c6a63", "M34 20L26 2L46 14Z"))}${c("#24504b", 50, 60, 15, 17)}${occhi(44, 56, 57, 3.4, "#ffe27a", "#24504b")}${p("#fff", "M45 67H49L47 72ZM51 67H55L53 72Z")}`,
  falena: `${coppia(p("#8fb7c9", "M48 48Q30 6 0 14Q-6 44 20 58Q2 66 12 90Q36 94 48 64Z") + p("#5f8ba3", "M30 28Q12 24 10 38Q20 30 28 42Q34 36 30 28Z") + c("#f4e3a3", 24, 74, 6) + linea("M46 34Q42 20 32 18", 2.4, "#d9cdb6"))}
    ${p("#d9cdb6", "M50 32Q64 34 62 58Q60 82 50 92Q40 82 38 58Q36 34 50 32Z")}${linea("M41 66H59M42 75H58", 2.5, "#a89877")}${occhi(45, 55, 47, 3.4)}`,
  muschione: `${p("#1f4d4a", "M2 100Q-4 60 16 42Q10 24 22 20Q32 20 34 28Q50 20 66 28Q68 20 78 20Q90 24 84 42Q104 60 98 100Z")}${p("#2e6d5f", "M16 42Q24 30 34 28Q50 20 66 28Q76 30 84 42Q74 36 66 42Q58 34 50 42Q42 34 34 42Q26 36 16 42Z")}
    ${linea("M30 26V12M44 24V6M68 26V14", 4, "#e8e0c4")}${p("#7fe0c4", "M20 13Q22 2 30 2Q38 2 40 13ZM34 7Q36 -6 44 -6Q52 -6 54 7ZM60 15Q61 6 68 6Q75 6 76 15Z")}
    ${p("#87a893", "M30 68Q32 54 50 54Q68 54 70 68Q68 82 50 82Q32 82 30 68Z")}${occhi(33, 67, 52, 5.4, "#c9ff8a", "#1f4d4a")}${c(NERO, 50, 61, 6, 4)}${linea("M50 65V71M42 73Q50 78 58 73")}`,
  lucciolo: `${linea("M38 92V100M62 92V100", 5, "#7a5a3c")}<rect x="22" y="28" width="56" height="66" rx="14" fill="#a9d4dc" opacity=".55"/>${p("#b98a4e", "M28 14H72V30H28Z")}${linea("M28 22H72", 2, "#8b6335")}
    ${c("#fff3a8", 50, 66, 21)}${coppia(p("#e9f6f8", "M46 58Q30 44 30 58Q32 66 46 64Z"))}${c("#4a3a2c", 50, 58, 9)}${c("#ffd23c", 50, 74, 9, 11)}${occhi(46.5, 53.5, 57, 2.2, "#fff", "#1c1a26")}${linea("M28 42V60", 3, "#fff")}`,
} as const;
export type NomeCreatura = keyof typeof DISEGNI;
export const NOMI = Object.keys(DISEGNI) as NomeCreatura[];

/** Solo decorative: chi usa un lettore di schermo ha già nome e descrizione di ogni scelta. */
export const disegna = (nome: NomeCreatura) => DISEGNI[nome];
export const figurina = (nome: NomeCreatura, classe = "") =>
  `<svg class="${classe}" viewBox="0 0 100 100" aria-hidden="true">${DISEGNI[nome]}</svg>`;

/** Dalla lumaca nel vaso, che non fa paura a nessuno, al colosso della fucina. */
const DI_DIFFICOLTA: Record<Difficolta, NomeCreatura> = { facile: "vasolino", normale: "fucinello", difficile: "muschione", hardcore: "fornacione" };
const ERBA = `<path fill="var(--erba-media)" d="M0 90V80L7 66L11 80L20 70L23 82L33 74L36 84L48 77L52 86L62 78L67 86L78 75L82 84L92 71L96 82L106 66L110 80L120 72V90Z"/>`;
export const mascotte = (stadio: Difficolta) =>
  `<svg viewBox="0 -4 120 94" aria-hidden="true"><g transform="translate(18 8) scale(.84)">${DISEGNI[DI_DIFFICOLTA[stadio]]}</g>${ERBA}</svg>`;

/** Quanti PS ti resteranno, più o meno: riempimento della barra in percentuale. */
export const PS: Record<Difficolta, number> = { facile: 100, normale: 68, difficile: 36, hardcore: 9 };
