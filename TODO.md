# LiquidNotes — TODO & Design

Documento di design per le prossime feature e bugfix. Ogni voce ha: contesto,
comportamento atteso, approccio tecnico e file coinvolti. È un design doc, non
codice — serve a decidere *come* implementare prima di scrivere.

Stack di riferimento: Tauri 2 + React 19 + Zustand + TipTap/CodeMirror + shadcn.

---

## 1. Drag & drop di file generici (non solo `.md`)

**Stato:** idea · **Priorità:** media · **Area:** editor / vault

### Contesto
Oggi il drop accetta (o assume) solo Markdown. L'utente vuole poter trascinare
qualsiasi file dentro l'app; il rendering viene delegato al componente adatto al
tipo (es. PDF → viewer/browser, immagini → `<img>`, csv → tabella, testo →
editor). Il file NON deve essere scartato solo perché non è `.md`.

### Comportamento atteso
- Drop di un file qualsiasi sull'area editor/note.
- L'app copia il file nel vault (cartella `assets/` accanto alla nota) e inserisce
  nel Markdown un riferimento appropriato:
  - immagini → `![nome](assets/nome.png)`
  - PDF/altro → link `[nome.pdf](assets/nome.pdf)` che apre il viewer dedicato.
- Nessun limite di estensione lato UI; il gate è solo sulla dimensione (warn > N MB).

### Approccio tecnico
- **Dispatch per tipo**: creare `src/lib/file-kind.ts` che mappa estensione/mime →
  `"image" | "pdf" | "csv" | "text" | "binary"`. Un unico punto di verità usato da
  editor, viewer e futura anteprima.
- **Copia nel vault**: nuovo comando Rust in `src-tauri` (`import_asset(path, dest)`)
  che copia il file dentro il vault e ritorna il path relativo. Evita di tenere blob
  in memoria e mantiene il vault autoconsistente/portabile.
- **Editor**: gestire `onDrop` in [editor-pane.tsx](src/components/editor-pane.tsx)
  leggendo `e.dataTransfer.files`; su Tauri i drop nativi arrivano anche via
  `getCurrentWebview().onDragDropEvent` — usare quello per avere il path reale su FS
  invece del solo `File` del browser.
- **Rendering**:
  - PDF → aprire nel browser embedded / nuovo pannello viewer.
  - immagini → già gestibili da [markdown.tsx](src/components/markdown.tsx).
  - csv → v. sezione 6 (tabelle/grafici).

### File coinvolti
- `src/components/editor-pane.tsx` (drop handler)
- `src/lib/file-kind.ts` (nuovo)
- `src-tauri/src/lib.rs` (comando `import_asset`)
- `src/lib/api.ts` (binding del comando)

### Aperti / decisioni
- [ ] I file vanno copiati nel vault o referenziati come path assoluti? (proposta: copiati)
- [ ] Cap dimensione file e comportamento oltre soglia.

---

## 2. Bug — drag di una task in Boards trascina l'intera board

**Stato:** 🔧 fix v2 (da verificare in app) · **Priorità:** alta · **Area:** boards

> **Causa reale**: la card è dentro il Viewport scrollabile del `ScrollArea`
> (overflow). In WKWebView `setDragImage` su un nodo clippato da un antenato con
> overflow renderizza l'intero contesto → sembra muoversi tutta la colonna/board.
> Per questo il primo tentativo (drag image sul nodo live) non bastava.
>
> **Fix v2** ([board-view.tsx](src/components/board-view.tsx)): `setCardDragImage()`
> clona la card in `document.body` (fuori dall'overflow), la usa come drag image e
> la rimuove in `onDragEnd`. Il clone sta a `position:fixed; 0,0; z-index:-1` così
> è renderizzato (snapshot valido in WebKit) ma invisibile all'utente.
>
> ⚠️ Non riproducibile nel browser dev (bug WKWebView-only) → **testare nell'app
> Tauri**. Se ancora presente, prossima ipotesi: WKWebView ignora il clone off-DOM
> → provare a montarlo dentro un portale visibile o usare un drag layer custom.

### Sintomo
Trascinando una task **non checkata**, il "ghost" del drag mostra graficamente
l'intera colonna/board invece della sola card.

### Causa probabile
In [board-view.tsx](src/components/board-view.tsx) `onDragStart` non imposta un drag
image esplicito, quindi il browser (WKWebView) fa lo snapshot dell'elemento
draggable. Se l'handle di drag risale a un contenitore troppo grande — o se il
`setData` custom MIME viene rifiutato dal webview e il fallback cattura il wrapper —
il ghost diventa l'intera colonna. Nota già presente nel codice: *"WKWebView drops
custom dataTransfer types"* (board-view.tsx:27).

### Fix proposto
- In `onDragStart` chiamare `e.dataTransfer.setDragImage(cardEl, offsetX, offsetY)`
  passando il nodo della **card** (via `ref` nel `TaskCard`), così il ghost è sempre
  la singola card.
- Verificare che `draggable` sia solo sulla card
  ([task-card.tsx](src/components/task-card.tsx)) e non erediti su contenitori padre;
  assicurarsi che il wrapper `<div key={task.id}>` non sia a sua volta draggable.
- Aggiungere `e.stopPropagation()` (già presente) + verificare che il drop-target
  wrapper non intercetti lo start.

### File coinvolti
- `src/components/board-view.tsx` (onDragStart, setDragImage)
- `src/components/task-card.tsx` (esporre `ref` della card)

### Verifica
- Drag di task checkata e non checkata → ghost = singola card in entrambi i casi.
- Testare specificamente su build Tauri (WKWebView), non solo browser dev.

---

## 3. Command Palette (Cmd+K / Ctrl+P) — azioni complete da tastiera

**Stato:** ✅ v1 FATTO · **Priorità:** alta · **Area:** globale

> Implementato:
> - Registry comandi in [commands.ts](src/lib/commands.ts) (`getCommands()` +
>   `matchesCommand()`), bindato agli store via `getState()`.
> - Palette riscritta ([command-palette.tsx](src/components/command-palette.tsx)):
>   ricerca note + comandi raggruppati (Go to / Create / Pomodoro / View).
>   Prefisso `>` → modalità solo-comandi.
> - `Ctrl/Cmd+P` ora apre la palette (oltre a `Cmd+K`) in [App.tsx](src/App.tsx).
> - `gitOpen` spostato nella ui store così "Show/Hide source control" è un comando.
>
> Comandi attuali: naviga Notes/Boards/Calendar/Pomodoro, crea nota/board,
> Pomodoro start-pause/reset/skip, toggle git, settings, tema light/dark/system,
> rebuild index. **Non ancora fatto:** comandi git operativi (commit/pull/push)
> e "nuova task" (serve board/colonna target) — v2.

### Design originale (riferimento)

### Contesto
Esiste già [command-palette.tsx](src/components/command-palette.tsx) ma fa solo
ricerca note + "new note". Va estesa a **command center**: l'utente deve poter fare
tutto senza mouse (cerca nota, crea task, avvia Pomodoro, commit git, cambia tema…).

### Design
- **Registry di comandi**: `src/lib/commands.ts` che esporta una lista tipizzata
  `{ id, label, group, icon, keywords, run() }`. La palette itera il registry invece
  di avere azioni hardcoded → estendibile e testabile.
- **Gruppi**: `Note`, `Task/Board`, `Pomodoro`, `Git`, `Vista/Tema`, `Ricerca`.
- **Modalità mista**: sopra i risultati di ricerca note (async, già presente) mostra i
  comandi statici filtrati dalla query. `cmdk` supporta più `CommandGroup` nativamente.
- **Prefissi opzionali** (potente per power user):
  - `>` → solo comandi
  - `#` → salta a board/task
  - default → ricerca note
- **Scorciatoie dirette**: ogni comando può dichiarare una hotkey globale registrata
  in un unico `useHotkeys` in [App.tsx](src/App.tsx) (Cmd+K apre palette, Cmd+P idem,
  ecc.). Evitare listener sparsi.

### Comandi iniziali
| Gruppo | Comando |
|---|---|
| Note | Nuova nota, Apri nota (search), Rinomina, Elimina |
| Task | Nuova task, Vai a board |
| Pomodoro | Avvia/Pausa/Stop (via `store/pomodoro`) |
| Git | Commit rapido, Pull, Push, Apri pannello git |
| Vista | Toggle tema, Toggle sidebar |

### File coinvolti
- `src/components/command-palette.tsx` (render dal registry)
- `src/lib/commands.ts` (nuovo, registry)
- `src/store/*` (le azioni esistono già: `boards`, `pomodoro`, `vault`, `ui`)
- `src/App.tsx` (hotkeys globali)

### Aperti
- [ ] Libreria hotkey (custom vs. dipendenza) — proposta: piccolo hook custom.
- [ ] I comandi git nella palette devono chiedere conferma per push? (sì per push)

---

## 4. Slash Commands & Markdown puro nell'editor

**Stato:** idea · **Priorità:** media · **Area:** editor

### Contesto
Affiancare la toolbar con comandi slash a comparsa (`/h1`, `/todo`, `/code`, …) +
supporto a scorciatoie Markdown avanzate durante la digitazione.

### Design
- **TipTap Suggestion**: usare l'utility `@tiptap/suggestion` (stesso meccanismo delle
  mention già presenti in [mention-textarea.tsx](src/components/mention-textarea.tsx))
  con trigger `/`. Al trigger appare un menu flottante filtrabile.
- **Menu**: componente `slash-menu.tsx` che riusa lo stile di `ui/command` per
  coerenza visiva con la palette.
- **Comandi iniziali**: `/h1 /h2 /h3`, `/todo` (task list), `/code` (code block),
  `/quote`, `/divider`, `/table`, `/image`, `/link`. Ogni voce esegue un comando TipTap
  (`editor.chain().focus()...run()`).
- **Markdown puro**: `tiptap-markdown` è già in deps — verificare input rules per
  `# `, `- [ ] `, ``` ` ```, `> `, `---`. Se non abilitate, aggiungere le input rules
  dello StarterKit + estensioni Task.
- **Navigazione da tastiera**: ↑/↓ + Enter, Esc chiude, la query dopo `/` filtra.

### File coinvolti
- `src/components/editor-pane.tsx` (registrazione estensione Suggestion)
- `src/components/slash-menu.tsx` (nuovo)
- `src/lib/slash-commands.ts` (nuovo, lista comandi → chain TipTap)

### Aperti
- [ ] Condividere il registry con la Command Palette? (comandi editor sono contestuali,
      meglio lista separata ma stesso pattern.)

---

## 5. Tabelle da CSV + grafici (shadcn charts) — DA PROGETTARE BENE

**Stato:** idea grande · **Priorità:** media · **Area:** editor / data

> Questa è la feature più complessa: va decisa bene l'architettura dei dati prima di
> scrivere codice. Sotto una proposta, non definitiva.

### Obiettivo
1. Importare/gestire dati tabellari (CSV) dentro una nota.
2. Da quei dati generare grafici renderizzati con shadcn charts (Recharts).

### Nodo di design centrale: dove vivono i dati?
Tre opzioni, con trade-off:

| Opzione | Pro | Contro |
|---|---|---|
| **A. CSV come file nel vault**, la nota lo referenzia | dati grezzi portabili, editabili fuori | sync nota↔file, path relativi |
| **B. Blocco tabella inline nel Markdown** (GFM table) | tutto in un file, git-friendly diff | CSV grandi = markdown enorme, no tipi |
| **C. Fenced code block** ` ```chart ` con config JSON (fonte + tipo grafico) | separa *dati* da *presentazione*, dichiarativo | serve parser custom |

**Proposta:** **A + C combinati.**
- Il CSV vive come file nel vault (riusa `import_asset` della sezione 1).
- Nel Markdown un blocco dichiarativo descrive *come* visualizzare:

  ````
  ```chart
  source: assets/vendite.csv
  type: bar            # bar | line | area | pie
  x: mese
  y: [ricavi, costi]
  ```
  ````

- Un componente in [markdown.tsx](src/components/markdown.tsx) intercetta il code block
  `chart`, carica il CSV, e renderizza `ui/chart` (shadcn) con Recharts.

### Pipeline
1. **Parse CSV**: `src/lib/csv.ts` (parser leggero o `papaparse`). Inferenza tipo colonna
   (numero/data/stringa) per assi e formattazione.
2. **Vista tabella**: componente `data-table.tsx` (shadcn table) per anteprima/edit del
   CSV — ordinamento, edit cella → riscrive il file via comando Rust.
3. **Config grafico**: UI "chart builder" (dialog) che genera il blocco ```chart``` →
   l'utente sceglie tipo, colonne X/Y senza scrivere YAML a mano. Il blocco resta la
   fonte di verità (editabile a mano dai power user).
4. **Render**: `chart-block.tsx` legge config + CSV → `<ChartContainer>` shadcn.

### Componenti shadcn da aggiungere
- `chart` (Recharts wrapper), `table`. Aggiungere via CLI shadcn.

### File coinvolti (nuovi)
- `src/lib/csv.ts` — parse + type inference
- `src/components/data-table.tsx` — vista/edit tabella
- `src/components/chart-block.tsx` — render grafico da config
- `src/components/chart-builder.tsx` — dialog costruzione config
- `src/components/markdown.tsx` — hook per fenced block `chart`
- `src-tauri/src/lib.rs` — `read_csv` / `write_csv`

### Decisioni aperte (da chiudere PRIMA di implementare)
- [ ] Formato config: YAML dentro ```chart``` vs JSON. (proposta: YAML, leggibile)
- [ ] Editing CSV in-app o read-only con "apri esternamente"? (v1: read-only + chart)
- [ ] Aggregazioni (sum/avg/group by) in v1 o solo plot diretto? (v1: plot diretto)
- [ ] Dataset grande: paginare la tabella e campionare il grafico?

### Fasi consigliate
1. **v0**: parse CSV + vista tabella read-only.
2. **v1**: blocco ```chart``` manuale → render Recharts.
3. **v2**: chart builder UI (no YAML a mano).
4. **v3**: editing celle + aggregazioni.

---

## Priorità suggerita
1. ~~Bug drag board (#2)~~ ✅ fatto.
2. ~~Command Palette estesa (#3)~~ ✅ v1 fatto.
3. Slash commands (#4). ← prossimo
4. Drop file generici (#1).
5. CSV + grafici (#5) — richiede design approfondito, procedere a fasi.
