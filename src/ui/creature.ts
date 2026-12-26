// La mascotte, disegnata per questo progetto: si evolve quando la difficoltà sale.
import type { Difficolta } from "../random/opzioni.ts";

const OCCHI = (x1: number, x2: number, y: number, r: number, iride = "#fff") =>
  `<g class="occhi"><g fill="${iride}"><ellipse cx="${x1}" cy="${y}" rx="${r}" ry="${r * 1.3}"/><ellipse cx="${x2}" cy="${y}" rx="${r}" ry="${r * 1.3}"/></g>` +
  `<g fill="#10261d"><circle cx="${x1 + 1}" cy="${y + 1}" r="${r * 0.5}"/><circle cx="${x2 - 1}" cy="${y + 1}" r="${r * 0.5}"/></g></g>`;

const CORPI: Record<Difficolta, string> = {
  // Un cucciolo con un germoglio in testa.
  facile: `<path fill="#a5d65f" stroke="#14593c" stroke-width="2" stroke-linejoin="round" d="M60 49Q61 40 60 32Q46 34 40 20Q58 18 61 30Q66 14 84 17Q80 32 62 33Q63 41 62 49Z"/>
    <path fill="#7a55b0" d="M38 88Q34 48 60 47Q86 48 82 88Z"/><path fill="#9a78cc" d="M44 62Q48 51 60 51Q52 55 50 66Z"/>
    ${OCCHI(52, 68, 66, 5)}<path d="M56 76Q60 80 64 76" fill="none" stroke="#10261d" stroke-width="2.5" stroke-linecap="round"/>`,
  // La creatura della copertina.
  normale: `<path fill="#7a55b0" d="M34 44L30 18Q46 22 52 36ZM68 36Q74 22 90 18L86 44Z"/>
    <path fill="#4a2f73" d="M26 90Q22 32 60 32Q98 32 94 90Z"/><path fill="#6a48a0" d="M33 58Q38 38 56 37Q42 44 40 64Z"/>
    ${OCCHI(48, 72, 57, 7)}<path d="M53 72Q60 77 67 72" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`,
  // Corna, ciuffo e poca pazienza.
  difficile: `<path fill="#ffc62e" d="M32 34Q14 26 16 6Q30 10 44 27ZM88 34Q106 26 104 6Q90 10 76 27Z"/>
    <path fill="#4a2f73" d="M16 92Q14 24 48 24L53 12L60 22L67 12L72 24Q106 24 104 92Z"/><path fill="#6a48a0" d="M24 56Q28 32 46 29Q34 38 32 62Z"/>
    ${OCCHI(44, 76, 54, 8)}<path fill="#4a2f73" d="M32 38L56 50L54 40ZM88 38L64 50L66 40Z"/>
    <path fill="#fff" d="M46 71H74L70 79L66 72H54L50 79Z"/>`,
  // Lo stadio finale: spine, zanne e occhi accesi.
  hardcore: `<path fill="#e8482f" d="M20 40L2 26L18 22L10 4L34 18L40 0L52 16L60 -2L68 16L80 0L86 18L110 4L102 22L118 26L100 40Z"/>
    <path fill="#2b1b48" d="M6 94Q4 16 60 14Q116 16 114 94Z"/><path fill="#4a2f73" d="M15 54Q22 26 46 21Q28 34 25 60Z"/>
    <path fill="#ffe27a" d="M28 40L54 52Q46 62 34 56ZM92 40L66 52Q74 62 86 56Z"/><g fill="#e8482f"><circle cx="43" cy="51" r="3.4"/><circle cx="77" cy="51" r="3.4"/></g>
    <path fill="#e8482f" d="M32 68H88Q82 90 60 90Q38 90 32 68Z"/><path fill="#fff" d="M35 68H47L42 79ZM52 68H60L56 75ZM60 68H68L64 75ZM73 68H85L78 79Z"/>`,
};

const ERBA = `<path fill="#2c8446" d="M0 90V80L7 66L11 80L20 70L23 82L33 74L36 84L48 77L52 86L62 78L67 86L78 75L82 84L92 71L96 82L106 66L110 80L120 72V90Z"/>`;

/** Solo decorativa: chi usa un lettore di schermo ha già nome e descrizione. */
export const mascotte = (stadio: Difficolta) =>
  `<svg viewBox="0 -4 120 94" aria-hidden="true">${CORPI[stadio]}${ERBA}</svg>`;

/** Quanti PS ti resteranno, più o meno: riempimento della barra in percentuale. */
export const PS: Record<Difficolta, number> = { facile: 100, normale: 68, difficile: 36, hardcore: 9 };
