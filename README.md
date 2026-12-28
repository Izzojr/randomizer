# Poké-Forge

Il randomizer per i giochi Pokémon: una pagina web in italiano e inglese che rimescola Pokémon Diamante, Perla, Platino, HeartGold, SoulSilver, Nero, Bianco, Nero 2 e Bianco 2 direttamente nel browser. Non si installa niente e la ROM non lascia mai il tuo dispositivo.

*A web randomizer for Pokémon Diamond, Pearl, Platinum, HeartGold, SoulSilver, Black, White, Black 2 and White 2, in Italian and English. Nothing to install, and your ROM never leaves your device.*

**[Apri il randomizer / Open the randomizer](https://izzojr.github.io/randomizer/)**

> **Versione di prova.** In gioco è stata provata solo Nero 2 italiana, fino alla prima palestra. Gli altri giochi e lingue e le funzioni più recenti sono controllati solo con test automatici. Conserva sempre la ROM originale.

## Cosa fa
- **Pagina guidata**, un passo alla volta: si va avanti solo quando c'è tutto quello che serve.
- **Quattro difficoltà pronte**, da Facile a Hardcore Nuzlocke, tutte modificabili.
- **Pokémon selvatici** distribuiti con criterio: poche ripetizioni, niente di troppo forte all'inizio.
- **Squadre avversarie** casuali oppure studiate, ogni tanto con una strategia come pioggia o Distortozona.
- **Negozi riforniti** che crescono con il viaggio, con un negozio di sole MT a metà strada; se vuoi, più soldi dalle lotte.
- **Evoluzioni senza scambi**; starter nuovi, anche scelti da te; un Pokémon in regalo ogni due palestre.
- **Comodità**, spente in partenza: MN dimenticabili, MT infinite, corsa dall'inizio, testi istantanei, barre dei PS veloci, uova rapide e Box sempre con te.
- **Più sorprese**: scambi con i personaggi, oggetti a terra, abilità e tipi casuali, sfida con un solo tipo.
- **Le mie partite**, una pagina per ogni ROM creata: chi si trova in ogni percorso, livello massimo prima del prossimo boss, dove cercare un Pokémon e come evolve. Con le regole **Nuzlocke**, se vuoi: catture, cimitero, tentativi.
- **Lettura del salvataggio**: medaglie, tempo, squadra e Box si segnano da soli. Partite, sfide con gli amici e catture restano solo sul tuo dispositivo.
- **Sfide**: ogni lunedì una partita nuova, uguale per chi ha lo stesso gioco, e un tasto per crearne altre quando si vuole. Hanno regole diverse, un traguardo che dipende dalla difficoltà e possono essere su un solo tipo. Ogni tanto ne arriva una "Impossibile".
- **Si installa come un'app** e si apre anche senza internet.
- **File delle istruzioni** con tutto ciò che è cambiato e un **codice** per rifare la stessa partita.

Serve una copia della **tua** cartuccia. Qui non ci sono ROM: non chiederle e non allegarle.

## Segnalare un problema
Apri una segnalazione dalla scheda **Issues** con il codice della partita, dove eri e cosa è successo. Mai ROM o salvataggi.

Per dire se la difficoltà era quella promessa, apri la tua partita e dalla scheda Diario premi **Manda su GitHub**: il modulo si riempie da solo. La pagina non raccoglie e non invia niente per conto suo.

## Per chi sviluppa
Serve Node 22.18 o successivo.

```bash
npm install
npm run dev        # apre la pagina in locale
npm test           # test su ROM sintetiche
npm run build      # sito pronto in dist/
npm run unico      # tutta la pagina in un file solo, dist-unico/index.html
```

Con una ROM propria, che viene solo letta:

```bash
npm run test:rom -- "percorso/gioco.nds"                 # controlla che i dati siano dove previsto
npm run crea -- "percorso/gioco.nds" cartella [codice]   # crea una ROM da terminale
```

Ogni modifica al ramo `main` esegue i test e, se passano, aggiorna il sito.
Per aggiungere un gioco o una lingua si parte dalle tabelle in `src/giochi/profili.ts` e, per la quarta generazione, in `src/giochi/quarta.ts` (Sinnoh) e `src/giochi/johto.ts` (Johto). Lo stato diventa `supportato` solo dopo una prova completa in emulatore.

## Crediti e licenza
- Codici dei giochi, percorsi dei file, numeri dei testi, tabella dei caratteri, posizioni nel codice, scambi, oggetti a terra, allievi di ogni palestra e punti da cambiare per quasi tutte le comodità: [Universal Pokémon Randomizer FVX](https://github.com/upr-fvx/universal-pokemon-randomizer-fvx) (GPL-3.0).
- Posizioni, controlli e forma dei Pokémon nei salvataggi: [PKHeX](https://github.com/kwsch/PKHeX) (GPL-3.0).
- Comandi degli script, scelta delle mosse avversarie, regali, esperienza e colori delle iconcine: decompilazione [pokebw2](https://github.com/fuddlesworth/pokebw2) (GPL-3.0). Per Nero e Bianco comandi ed esperienza sono confrontati con [aletheia](https://github.com/Project-Holon/aletheia) (MIT).
- Funzionamento di script, starter, palestre, esperienza e scelte degli avversari nella quarta generazione: consultate le decompilazioni [pokediamond](https://github.com/pret/pokediamond), [pokeplatinum](https://github.com/pret/pokeplatinum) e [pokeheartgold](https://github.com/pret/pokeheartgold), senza copiarne il codice. Da pokeplatinum vengono anche i premi in denaro delle prime trenta classi di allenatori, usati per riconoscere quella tabella nel gioco.
- Illustrazione e disegni della pagina sono originali. Le iconcine dei Pokémon non sono qui: la pagina le legge dalla ROM di chi gioca e non le manda da nessuna parte. Caratteri: [Gabarito](https://github.com/naipefoundry/gabarito) e [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), licenza SIL OFL 1.1 (`public/licenze-caratteri.txt`).

Software libero con licenza [GPL-3.0 o successiva](LICENSE). Progetto amatoriale non ufficiale, non affiliato a Nintendo, Game Freak o The Pokémon Company.
