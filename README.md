# 🐹 Criceto virtuale

Un criceto animato in **pixel art** che appare su ogni pagina web e insegue il cursore del mouse.
Disponibile come **estensione per Chrome / Firefox**.

## Funzionalità

* Sempre visibile come overlay su qualsiasi pagina `http` / `https`
* Insegue il cursore in modo fluido: cammina da vicino, corre da lontano e si ferma quando il cursore sta fermo
* Animazioni pixel art: riposo (respira e sbatte le palpebre), camminata, corsa
* Dopo 10 secondi di quiete **si addormenta sul cursore**: si acciambella sul puntatore con le `Z`
* **Click** sul criceto: salta e fa uscire dei cuoricini (carezza)
* **Targhetta col nome**: passando il mouse sopra o cliccando compare una targhetta nera con il nome in bianco
* **Più criceti**: `Alt` + `Maiusc` + `N` ne fa comparire un altro (fino a `MAX_PETS`), ognuno prende il primo nome libero della lista `NAMES`
* Il muso si gira sempre verso il cursore, a destra e a sinistra (lo sprite viene specchiato)
* Quando il cursore è fermo si sposta di poco attorno al suo posto, senza allontanarsi (vagabondaggio)
* **Trascinalo**: tienilo premuto e portalo dove vuoi; se lo lasci mentre lo muovi vola con l'inerzia, rimbalza sui bordi della finestra e si ferma
* **Pallina**: dal menu *Lancia la palla* compare una pallina che cade e rimbalza; quando si ferma il criceto più vicino la rincorre, la calcia e si rallegra (dopo qualche calcio sparisce da sola). La pallina si può anche **prendere col mouse e rilanciare** dove vuoi
* **Ognuno decide se seguire il mouse**: dal menu *Smetti di seguire il mouse* quel criceto smette di inseguire il puntatore e gironzola sul posto (col menu *Segui il mouse* ricomincia). Gli altri continuano come prima
* **Tutti insieme**: `Alt` + `Maiusc` + `S` ferma di colpo l'inseguimento del mouse per **tutti** i criceti, senza aprire il menu di ognuno (dal menu *Tutti: smetti di seguire il mouse*, o *Tutti: segui il mouse* per farli ripartire)
* **Tasto destro** sul criceto: menu con *Accarezza*, *Dormi qui*, *Segui / Smetti di seguire il mouse*, *Tutti: smetti / segui il mouse*, *Rinomina…*, *Nuovo criceto*, *Lancia la palla*, *Colore*, *Nascondi tutti*
* **6 colorazioni** (dorato, bianco, nero, grigio, cannella, menta): **ogni criceto ha la sua**, i nuovi prendono la prima libera e si cambia dal menu del singolo criceto
* `Alt` + `Maiusc` + `H` per nasconderlo o mostrarlo, `Alt` + `Maiusc` + `S` per far smettere di seguire il mouse a tutti
* **Persistente**: nome, colore, posizione e scelta di seguire il mouse di ogni criceto sopravvivono al reload della pagina (e al riavvio del browser)
* Leggero: nessuna richiesta di rete, nessun dato raccolto, il canvas si ridisegna solo al cambio di frame

## Struttura

```
.
├── criceto-extension/
│   ├── manifest.json      # estensione (Manifest V3, Chrome e Firefox)
│   ├── sprites.js         # sprite generati: 14 frame per stato + 6 palette
│   └── hamster.js         # comportamento, rendering su canvas, menu
├── sprites/               # 6 progetti Pixel Studio (.pixproj), 14 frame ciascuno
├── tools/
│   └── build-sprites.mjs  # generatore degli sprite
├── img-example/
└── README.md
```

## Installazione

**Chrome / Edge**

1. Apri `chrome://extensions` e attiva la **Modalità sviluppatore**.
2. Clicca **Carica estensione non pacchettizzata** e scegli la cartella `criceto-extension`.

**Firefox**

1. Apri `about:debugging#/runtime/this-firefox`.
2. Clicca **Carica componente aggiuntivo temporaneo…** e scegli `criceto-extension/manifest.json`.
3. L'installazione temporanea sparisce al riavvio del browser. Per renderla permanente serve far firmare l'estensione su addons.mozilla.org oppure usare Firefox Developer Edition.

Dopo l'installazione ricarica le pagine già aperte.

## Configurazione

In cima a `hamster.js` ci sono le impostazioni:

| Costante | Significato | Default |
| --- | --- | --- |
| `SIZE` | Dimensione del criceto in px | `64` |
| `STOP_DISTANCE` | Distanza a cui si ferma dal cursore | `70` |
| `MAX_SPEED` | Velocità massima (px al secondo) | `340` |
| `RUN_SPEED` | Oltre questa velocità corre invece di camminare | `200` |
| `SLEEP_SPEED` | Velocità con cui raggiunge il cursore per dormirci | `90` |
| `SLEEP_AFTER` | Millisecondi di quiete prima di addormentarsi | `10000` |
| `NAMES` | Nomi dei nuovi criceti, in ordine | `Luna, Siria, Andrea, Coto, Luffy, Pixy` |
| `MAX_PETS` | Numero massimo di criceti sulla pagina | `8` |
| `SPACING` | Distanza in px tra i criceti quando si avvicinano al cursore | `64` |
| `TAG_MS` | Per quanto resta visibile la targhetta dopo un click | `2500` |
| `WANDER_RADIUS` | Di quanto si allontana vagabondando col cursore fermo (px) | `26` |
| `WANDER_SPEED` | Velocità del vagabondaggio (px al secondo) | `52` |
| `FLING_GRAVITY` | Gravità che tira giù il criceto lanciato (px/s²) | `2200` |
| `FLING_FRICTION` | Attrito orizzontale del volo (frazione al secondo) | `0.55` |
| `BALL_RADIUS` | Raggio della pallina (px) | `7` |
| `BALL_GRAVITY` | Gravità della pallina (px/s²) | `1500` |
| `BALL_LIFE` | Per quanti ms la pallina resta in giro | `30000` |

## Come sono nati gli sprite

Gli sprite non sono disegnati a mano nel codice: sono stati creati con
**<ins>Pixel Studio</ins>**, il generatore pixel-art / tileset multi-frame con server MCP
integrato di **Lexy0825**.

* Software: **<ins>Pixel Studio</ins>** → [github.com/Lexy0825/Pixealrt-Sprite-generator-xAgent](https://github.com/Lexy0825/Pixealrt-Sprite-generator-xAgent)
* Guida online: [lexy0825.github.io/Pixealrt-Sprite-generator-xAgent](https://lexy0825.github.io/Pixealrt-Sprite-generator-xAgent/)

Il flusso con cui sono nati:

1. `tools/build-sprites.mjs` disegna i 14 frame (32×32) di ogni stato — riposo, camminata,
   corsa, sonno, felice — come griglie di indici di palette.
2. Li salva come progetti `.pixproj`, cioè il **formato JSON v1 di Pixel Studio**
   (`version`, `project`, `frames[].grid.pixels`), in `sprites/`, uno per colorazione e con i
   colori già “cotti”.
3. Gli stessi frame diventano `criceto-extension/sprites.js`, che l'estensione colora a
   runtime con la palette scelta.
4. I `.pixproj` sono stati verificati caricandoli con `pixel-mcp` (export PNG del frame 0) e
   si aprono in `pixel-ui`: da lì puoi ritoccarli a mano oppure farli guidare dall'agente AI
   collegato via MCP.

## Sprite

I frame sono griglie **32×32** in pixel art, disegnate rivolte a **destra**: quando il
cursore è a sinistra il canvas viene specchiato, così il muso guarda sempre il puntatore.
Ogni frame salva degli *indici di palette*
(`.` = trasparente, `1` pelo, `2` pelo scuro, `3` pelo chiaro, `4` rosa, `5` occhio,
`6` riflesso, `7` contorno, `8` guance), quindi **una sola animazione vale per tutte le
colorazioni**: `hamster.js` colora i pixel a runtime con la palette scelta.

```bash
node tools/build-sprites.mjs
```

Lo script rigenera:

* `sprites/criceto-<colore>.pixproj` — un progetto per colorazione, apribile in
  [Pixel Studio](https://github.com/Lexy0825/Pixealrt-Sprite-generator-xAgent)
  (`pixel-ui`) o pilotabile dal server MCP `pixel-mcp`, con i 14 frame già colorati
* `criceto-extension/sprites.js` — i dati usati dall'estensione
* `img-example/criceto-sprites.png` — foglio di contatto con tutte le colorazioni

Per **aggiungere una colorazione** basta aggiungere una voce a `PALETTES` in
`tools/build-sprites.mjs` e rilanciare lo script: i `.pixproj` e `sprites.js` si aggiornano
da soli, mentre `hamster.js` prende la nuova palette senza modifiche.

Ritocchi fatti a mano dentro un `.pixproj` restano in quel file: lo script è il punto di
partenza, non rilegge i progetti già salvati.

## Limiti

* Non funziona su pagine interne del browser (`chrome://`, `about:`, Chrome Web Store, visualizzatore PDF).
* Funziona solo dentro il browser, non sul desktop.
* Lo stato salvato è uno solo per tutto il browser: con più tab aperte ogni tab salva i suoi criceti, quindi vince l'ultima che scrive.

## Contribuire

1. Fai un fork del repository e clonalo.
2. Crea un branch per la modifica: `git checkout -b feat/nome-modifica`.
3. Committa e apri una Pull Request verso `main`, descrivendo cosa cambia e come provarla
   (basta caricare l'estensione non pacchettizzata e fare un giro su una pagina).

## Privacy

Il codice non effettua richieste di rete e non legge né salva dati: vive in uno Shadow DOM e
reagisce solo ai movimenti del mouse e al click sul criceto. L'unica cosa salvata è la lista dei
criceti (nome, colore, posizione, se segue il mouse) in `chrome.storage.local`, su questo dispositivo.
