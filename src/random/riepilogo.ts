import { comeSiUsa, nomeSfida, nomeTappa, riempi, TESTI, type Lingua, type Testi } from "../i18n/lingua.ts";
import type { Riepilogo } from "./genera.ts";
import { numeroDiMt } from "../dati/merce.ts";
import { MT, MT_QUARTA } from "../dati/mosse.ts";
import { PREZZO_EVOLUZIONI } from "../dati/negozi.ts";
import { strumentiPerEvolvere } from "./evoluzioni.ts";
import { INIZIO, RITARDO } from "./mosse-utili.ts";
import { COMODITA, difficoltaDi, type Extra } from "./opzioni.ts";
import { regoleDi, sfidaDelCodice } from "./sfide.ts";
import type { ZonaCambiata } from "./percorsi.ts";

/** Novità scelte che in quella ROM non è stato possibile mettere. */
export const mancate = ({ comodita, altri }: Pick<Riepilogo, "comodita" | "altri">): Extra[] => [
  ...comodita.mancate,
  ...(altri.scambi?.elenco.length === 0 ? ["scambi"] as const : []), ...(altri.oggetti?.quanti === 0 ? ["oggetti"] as const : []),
];

/**
 * File di testo per chi gioca. Prima le evoluzioni, che servono di più;
 * le squadre degli allenatori, l'elenco più lungo, per ultime.
 * I nomi di Pokémon, luoghi e allenatori restano nella lingua della ROM.
 */
export function testoRiepilogo(r: Riepilogo, lingua: Lingua = "it", link = ""): string {
  const testi = TESTI[lingua];
  const t = testi.riepilogo;
  const tappa = (x: string) => nomeTappa(testi, x);
  const o = r.opzioni;
  const nome = (id: number) => r.nomi?.[id] || riempi(t.pokemonNumero, { id });
  const strumento = (id: number) => r.strumenti?.[id] || riempi(t.numero, { id });
  const percorsi = testi.livelliPercorsi[`${o.percorsi}`];
  const lotte = testi.livelliLotte[`${o.lotte}`];
  const sfida = sfidaDelCodice(r.codice);
  const difficolta = sfida && sfida.tipo !== "impossibile" ? sfida.tipo : difficoltaDi(o);

  const righe = [
    t.titolo,
    riempi(testi.tuoCodice, { codice: r.codice }),
    ...(link ? [riempi(testi.tuoLink, { link })] : []),
    "",
    // Le regole della sfida non sono nella ROM: chi gioca deve ritrovarle qui.
    ...(sfida ? [
      nomeSfida(testi, sfida), sfida.settimana ? riempi(testi.sfide.settimana.finale, { numero: sfida.settimana }) : testi.sfide.alVolo.finale,
      ...(sfida.traguardo ? [`${riempi(testi.sfide.traguardo, { cosa: testi.sfide.traguardi[sfida.traguardo] })}.`] : []),
      ...regoleDi(r.codice).map((regola) => {
        const { nome: titolo, testo } = testi.sfide.varianti[regola];
        return `${riempi(testi.sfide.regola, { nome: titolo })}. ${testo}`;
      }), ""] : []),
    t.impostazioni,
    riempi(t.difficolta, { nome: sfida?.tipo === "impossibile" ? testi.sfide.impossibile.nome : difficolta ? testi.difficolta[difficolta].nome : testi.personalizzata }),
    riempi(t.percorsi, { nome: percorsi.nome, testo: percorsi.testo }),
    riempi(t.lotte, { nome: lotte.nome, testo: lotte.testo }),
    riempi(t.aggiunte, { valore: testi.aggiunteScelte[o.lotte === 0 ? "nessuno" : o.aggiunte] }),
    riempi(t.leggendari, { valore: testi.leggendariScelte[o.leggendari] }),
    riempi(t.livelli, {
      valore: [o.lotte === 4 ? "Hardcore" : "", o.livelli === 0 ? "" : `${o.livelli > 0 ? "+" : ""}${o.livelli}%`]
        .filter(Boolean).join(" ") || testi.originali,
    }),
    riempi(t.negozi, { valore: r.negozi.length > 0 ? testi.negoziScelte.riforniti : testi.negoziScelte.originali }),
    riempi(t.esperienza, { valore: testi.esperienzaScelte[o.esperienza] }),
    riempi(t.premi, { valore: testi.premiScelte[r.premi === false ? "normali" : o.premi] }),
    "",
  ];

  righe.push(...novita(r, testi, nome));
  if (r.starter) {
    righe.push(riempi(t.starter, { elenco: r.starter.map(nome).join(", ") }), ...(r.nomiVecchi ? [t.nomiVecchi] : []), "");
  } else if (r.starterAssenti) {
    righe.push(t.starterAssenti, "");
  }

  if (r.limiti.length > 0) {
    righe.push(t.limiti, ...r.limiti.map((l) => riempi(t.limite, { ...l, nome: tappa(l.nome) })), "");
  }
  if (r.attaccoMigliore) righe.push(r.ragiona ? t.ragiona : t.attaccoMigliore, "");
  if (r.palestre.length > 0) {
    righe.push(t.palestre, ...r.palestre.map((p) => riempi(t.palestra, {
      capo: r.allenatori.get(p.capo) ?? `${t.allenatore} ${p.capo}`, da: testi.tipi[p.da]!, a: testi.tipi[p.a]!,
    })), "");
  }
  if (r.cambi !== null) righe.push(r.cambi === "ragionati" ? t.cambiRagionati : r.cambi ? t.cambi : t.cambiAssenti, "");
  if (r.allenati !== null) righe.push(r.allenati ? t.allenati : t.allenatiAssenti, "");
  if (r.lotte.squadre.some((s) => s.strategia)) righe.push(r.aperture ? t.strategie : t.strategieSemplici, "");
  if (r.regali.length > 0) {
    righe.push(riempi(!r.regaliConMt ? t.regalo : r.regaliConBox ? t.regaloConBox : t.regaloConMt, { elenco: r.regali.map((x) => tappa(x.tappa)).join(", ") }), "");
  } else if (o.regali) {
    righe.push(t.regaliAssenti, "");
  }
  if (r.premi === false) righe.push(t.premiAssenti, "");
  if (r.negozi.length > 0) {
    const luoghi: Record<string, string> = t.luoghi;
    righe.push(t.merce);
    if (!r.negozi.some((n) => /^(nero|sinnoh|johto)/.test(n.negozio))) righe.push(t.meandri);
    // Di una MT serve sapere la mossa; il resto si legge meglio raccolto per prezzo.
    const conMossa = (id: number) => {
      const mossa = numeroDiMt(id) > 0 ? r.mosse?.[(r.regione ? MT_QUARTA : MT)[numeroDiMt(id) - 1]!] : undefined;
      return mossa ? `${strumento(id)} ${mossa}` : strumento(id);
    };
    const vende = ({ negozio, oggetti }: Riepilogo["negozi"][number]) => {
      const prezzi = [...new Set(oggetti.map((x) => x.prezzo))].sort((a, b) => a - b);
      const nome = luoghi[negozio] ?? negozio;
      righe.push(oggetti.every((x) => numeroDiMt(x.id) > 0) ? riempi(t.merceMt, { luogo: nome }) : nome,
        ...prezzi.map((p) => `  ${p}₽: ${oggetti.filter((x) => x.prezzo === p).map((x) => conMossa(x.id)).join(", ")}`));
    };
    const [base, altri] = [true, false].map((si) => r.negozi.filter((n) => n.negozio.startsWith("base") === si));
    if (base!.length > 0) righe.push("", t.merceBase);
    // Ogni gradino tiene la merce di quello prima: basta dire che cosa si aggiunge.
    base!.forEach((n, i) => {
      const prima = new Set(base!.slice(0, i).flatMap((b) => b.oggetti.map((x) => x.id)));
      const oggetti = n.oggetti.filter((x) => !prima.has(x.id));
      if (oggetti.length > 0) vende({ ...n, oggetti });
    });
    righe.push("");
    altri!.forEach(vende);
    righe.push("");
  } else if (r.negoziAssenti) {
    righe.push(t.negoziAssenti, "");
  }

  if (r.evoluzioni.length === 0) {
    righe.push(t.nessunaEvoluzione);
  } else {
    righe.push(t.evoluzioni);
    for (const e of r.evoluzioni) {
      const valore = e.come === "compagno" ? nome(e.valore)
        : e.come === "livello" ? e.valore
        : strumento(e.valore);
      righe.push(riempi(t[e.come], { da: nome(e.da), a: nome(e.a), valore }));
    }
    const luoghi: Record<string, string> = t.luoghi;
    const inVendita = new Set(r.venditaEvoluzioni.flatMap((v) => v.oggetti.map((x) => x.id)));
    const daTrovare = strumentiPerEvolvere(r.evoluzioni).filter((id) => !inVendita.has(id));
    if (r.venditaEvoluzioni.length > 0) {
      righe.push("", riempi(t.doveStrumenti, { prezzo: PREZZO_EVOLUZIONI }));
      for (const v of r.venditaEvoluzioni) righe.push(`${luoghi[v.negozio]}: ${v.oggetti.map((x) => strumento(x.id)).join(", ")}.`);
    }
    if (daTrovare.length > 0) righe.push(riempi(t.strumentiDaTrovare, { elenco: daTrovare.map(strumento).join(", ") }));
  }

  const zone = new Map(r.zone.filter((z) => z.cambi.length > 0).map((z) => [z.zona, z]));
  righe.push("", zone.size > 0 ? t.selvatici : t.selvaticiInvariati);
  if (zone.size > 0) {
    const speciali: Record<string, string> = t.speciali;
    const johto = r.regione === "johto";
    const nomeSpeciale = (z: number) => {
      const s = r.speciali.get(z);
      return s && (s.luogo ? riempi(speciali[s.nome]!, { luogo: s.luogo }) : speciali[s.nome]!.replace(" ({luogo})", ""));
    };
    const nomeZona = (z: number) => nomeSpeciale(z) ?? r.luoghi.get(z) ?? `${t.zona} ${z + 1}`;
    const inViaggio = r.viaggio.map((v) => ({ titolo: riempi(t.prima, { tappa: tappa(v.tappa).toUpperCase() }), zone: v.zone }));
    const viste = new Set([...inViaggio.flatMap((v) => v.zone), ...r.speciali.keys()]);
    const altre = [...zone.keys()].filter((z) => !viste.has(z));
    // I luoghi speciali dicono già da soli se si pesca.
    const nomiSpeciali = new Set(Object.values(speciali));
    for (const { titolo, zone: qui } of [
      ...inViaggio, { titolo: t.altriLuoghi, zone: altre }, { titolo: johto ? t.titoloSpecialiJohto : t.titoloSpeciali, zone: [...r.speciali.keys()] },
    ]) {
      const luoghi = raccogli(qui.flatMap((z) => zone.get(z) ?? []), nomeZona);
      if (luoghi.size === 0) continue;
      righe.push("", titolo);
      for (const [luogo, cambi] of luoghi) {
        const elenco = (acqua: boolean) => [...cambi.values()].filter((c) => c.acqua === acqua)
          .map((c) => `${nome(c.da)} -> ${nome(c.a)}`).join(", ");
        const parti = [elenco(false), elenco(true) && (nomiSpeciali.has(luogo) ? elenco(true) : `${t.inAcqua} ${elenco(true)}`)].filter(Boolean);
        righe.push(`${luogo}: ${parti.join(". ")}`);
      }
    }
    if (r.specialiOriginali) righe.push("", johto ? t.specialiOriginaliJohto : t.specialiOriginali);
    righe.push("");
  }
  righe.push(riempi(t.mn, r.mn), "");

  const { squadre, allenatori, livelliCambiati, sostituiti, aggiunti } = r.lotte;
  if (squadre.length === 0) {
    righe.push(t.allenatoriInvariati);
  } else {
    righe.push(t.allenatori, riempi(t.conteggi, { allenatori, livelli: livelliCambiati, sostituiti, aggiunti }));
    const nascosti = new Set(r.boss.map((b) => b.allenatore));
    if (nascosti.size > 0) righe.push(t.bossNascosti);
    // Dal livello più basso, cioè più o meno nell'ordine in cui si incontrano.
    const livello = (s: (typeof squadre)[number]) => Math.max(...s.pokemon.map((p) => p.livello));
    for (const s of squadre.filter((x) => !nascosti.has(x.allenatore)).sort((x, y) => livello(x) - livello(y))) {
      const pokemon = s.pokemon
        .map((p) => riempi(t.pokemon, { nome: nome(p.specie), livello: p.livello }))
        .join(", ");
      righe.push(`${r.allenatori.get(s.allenatore) ?? `${t.allenatore} ${s.allenatore}`}: ${pokemon}`);
    }
  }
  righe.push(...identita(r, testi, nome), ...apprese(r, testi, nome));
  return righe.join("\n") + "\n";
}

/** Comodità, scambi e oggetti a terra: ognuno col suo paragrafo, seguito da una riga vuota. */
function novita(r: Riepilogo, testi: Testi, nome: (id: number) => string): string[] {
  const { voci, mancate: nonMesse, tema } = testi.novita;
  const t = testi.riepilogo.novita;
  const elenco = (quali: readonly Extra[]) => quali.map((e) => voci[e].nome).join(", ");
  const righe: string[] = [];
  const { fatte } = r.comodita;
  if (r.opzioni.tema !== null) {
    const tipo = { tipo: testi.tipi[r.opzioni.tema]! };
    righe.push(`${riempi(tema.regola, tipo)}. ${riempi(tema.testo, tipo)}`, "");
  }
  if (fatte.length > 0) {
    righe.push(t.comodita, ...COMODITA.filter((e) => fatte.includes(e))
      .map((e) => riempi(t.comoda, { nome: voci[e].nome, testo: comeSiUsa(testi, e, r.regione) })), "");
  }
  if (r.mosseUtili) righe.push(riempi(t.mosseIntro, { inizio: INIZIO, forti: RITARDO.forti, altre: RITARDO.altre, ultima: r.mosseUtili.ultima }), "");
  const no = mancate(r);
  if (no.length > 0) righe.push(riempi(nonMesse, { elenco: elenco(no) }), "");
  const { scambi, oggetti } = r.altri;
  if (scambi && scambi.elenco.length > 0) {
    righe.push(t.scambi, ...scambi.elenco.map(({ prima, dopo, qualsiasi }) => riempi(qualsiasi ? t.scambioQualsiasi : prima.chiesto === dopo.chiesto ? t.scambio : t.scambioNuovo, {
      chiesto: nome(dopo.chiesto), dato: nome(dopo.dato), prima: nome(prima.dato), chiestoPrima: nome(prima.chiesto),
    })), ...(scambi.nomiVecchi ? [t.scambiNomi] : []), "");
  }
  if (oggetti && oggetti.quanti > 0) {
    righe.push(riempi(t.oggetti, { quanti: oggetti.quanti }));
    const sigla = (n: number) => `${t.sigla}${String(n + 1).padStart(2, "0")}`;
    if (oggetti.mt.length > 0) {
      righe.push(t.mt, ...[...oggetti.mt].sort((a, b) => a.da - b.da)
        .map((x) => `${sigla(x.da)} -> ${sigla(x.a)}${r.mosse?.[x.mossa] ? ` (${r.mosse[x.mossa]})` : ""}`));
    }
    righe.push("");
  }
  return righe;
}

/** L'elenco più lungo di tutti, quindi in fondo: tipi e abilità di ogni specie, nell'ordine del Pokédex. */
function identita(r: Riepilogo, testi: Testi, nome: (id: number) => string): string[] {
  const [conTipi, conAbilita] = [r.opzioni.extra.includes("tipi"), r.opzioni.extra.includes("abilita")];
  if (r.identita.length === 0) return [];
  const t = testi.riepilogo.novita;
  const abilita = (id: number) => r.abilita?.[id] || riempi(t.numeroAbilita, { id });
  return ["", conTipi && conAbilita ? t.identita : conTipi ? t.soloTipi : t.soloAbilita, ...r.identita.map((s) => {
    const parti = [
      ...(conTipi ? [[...new Set(s.tipi)].map((x) => testi.tipi[x]).join("/")] : []),
      ...(conAbilita ? [[...new Set(s.abilita.filter((a) => a > 0))].map(abilita).join(", ")] : []),
    ];
    return `${nome(s.specie)}: ${parti.join("; ")}`;
  })];
}

/** Che cosa impara ogni specie, con un asterisco sulle mosse che prima non aveva. */
function apprese(r: Riepilogo, testi: Testi, nome: (id: number) => string): string[] {
  if (!r.mosseUtili) return [];
  const t = testi.riepilogo.novita;
  const mossa = (id: number) => r.mosse?.[id] || riempi(testi.riepilogo.numero, { id });
  return ["", t.mosse, ...r.mosseUtili.elenchi.map((e) => `${nome(e.specie)}: ${e.voci
    .map(([m, livello]) => riempi(t.mosseRiga, { livello, mossa: mossa(m) }) + (e.nuove.includes(m) ? "*" : "")).join(", ")}`)];
}

type Cambio = ZonaCambiata["cambi"][number];
/** Le zone dello stesso luogo diventano una riga sola, senza cambi ripetuti. */
function raccogli(zone: readonly ZonaCambiata[], luogo: (zona: number) => string): Map<string, Map<string, Cambio>> {
  const luoghi = new Map<string, Map<string, Cambio>>();
  for (const { zona, cambi } of zone) {
    const qui = luoghi.get(luogo(zona)) ?? new Map<string, Cambio>();
    luoghi.set(luogo(zona), qui);
    for (const c of cambi) qui.set(`${c.da}/${c.a}/${c.acqua}`, c);
  }
  return luoghi;
}

/** File a parte con squadre dei boss e regali: chi vuole la sorpresa non lo apre. Vuoto se non c'è niente da svelare. */
export function testoBoss(r: Riepilogo, lingua: Lingua = "it"): string {
  if (r.boss.length === 0 && r.regali.length === 0) return "";
  const testi = TESTI[lingua];
  const strategie = new Map(r.lotte.squadre.map((s) => [s.allenatore, s.strategia]));
  const t = testi.riepilogo;
  const righe = [t.boss, t.bossAvviso, riempi(testi.tuoCodice, { codice: r.codice })];
  for (const b of r.boss) {
    righe.push("", r.allenatori.get(b.allenatore) ?? nomeTappa(testi, b.tappa));
    const strategia = strategie.get(b.allenatore);
    if (strategia) righe.push(riempi(t.strategia, { nome: t.nomiStrategie[strategia] }));
    for (const p of b.pokemon) {
      const con = p.strumento ? riempi(t.con, { strumento: r.strumenti?.[p.strumento] || riempi(t.numero, { id: p.strumento }) }) : "";
      const mosse = p.mosse.map((m) => r.mosse?.[m] || riempi(t.numero, { id: m })).join(", ");
      righe.push(`- ${riempi(t.pokemon, { nome: r.nomi?.[p.specie] || riempi(t.pokemonNumero, { id: p.specie }), livello: p.livello })}${con}` +
        (mosse ? `: ${mosse}` : ""));
    }
  }
  if (r.regali.length > 0) righe.push("", t.regaliSegreti);
  for (const { tappa, specie, livello } of r.regali) {
    const pokemon = riempi(t.pokemon, { nome: r.nomi?.[specie] || riempi(t.pokemonNumero, { id: specie }), livello });
    righe.push(riempi(t.daChi, { tappa: nomeTappa(testi, tappa), pokemon }));
  }
  return righe.join("\n") + "\n";
}
