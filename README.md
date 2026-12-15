# OTG Author App

**OTG Author App** is a 100% client-side, offline-first novel writing studio built for the web browser. Designed for long-form fiction writers who want to write *on the go* without accounts, cloud lock-in, or an internet connection, it stores every manuscript, revision snapshot, Story Bible entry, and character portrait locally in IndexedDB and works offline as an installable Progressive Web App (PWA).

---

## Key Features

### Offline-First Architecture & Data Safety
- **100% Client-Side IndexedDB Storage**: Powered by **Dexie.js** for high-capacity local storage of projects, acts, chapters, scenes, snapshots, research notes, writing stats, and compressed character portraits.
- **PWA Offline Support**: Pre-caches the entire application shell, styles, icons, and locally bundled `@fontsource` fonts (`Inter`, `Lora`, `JetBrains Mono`) via `vite-plugin-pwa`—no external CDNs required.
- **Persistent Storage Protection**: Requests `navigator.storage.persist()` so the browser prioritizes keeping manuscript data intact under disk pressure.
- **Local Backups & Portability**:
  - Export complete `.zip` project archives (JSON database + Markdown manuscript + portrait assets) or `.json` backups.
  - Direct computer folder saving on Chromium browsers via the **File System Access API** (`showSaveFilePicker`), with automatic standard download fallback.
  - Built-in backup reminder status tracking when projects haven't been backed up recently.

### Manuscript Organization & 3-Panel Workspace
- **Welcome Dashboard**: Create new novel projects (title, author, genre, book & daily word targets), load a built-in sample manuscript, or import `.zip`/`.json` backups.
- **Collapsible 3-Panel Layout**:
  - **Left Binder**: Flexible *Act (Part) -> Chapter -> Scene* hierarchy with `@dnd-kit` drag-and-drop reordering and cross-chapter scene movement, plus **Research Folder** and soft-delete **Trash** with restore & permanent empty controls.
  - **Center Canvas**: Switch seamlessly between **Manuscript Editor**, **Corkboard**, **Outliner**, and **Story Bible**.
  - **Right Inspector**: Scene synopsis, progress status (*Idea, First Draft, Revision, Final*), color labels, Point of View (POV), author notes, scene metrics, and version **Snapshots**.

### Distraction-Free Rich Text Editor
- **TipTap Editor**: Smooth formatting for bold, italic, underline, headings (`H1`–`H3`), blockquotes, text alignment, scene break (`* * *`) insertion, undo/redo, and debounced auto-save.
- **Writing Modes**:
  - **Focus Mode** (`Ctrl+Shift+F` / `Cmd+Shift+F`): Hides sidebars and top chrome for distraction-free drafting.
  - **Typewriter Scrolling**: Keeps the active cursor line centered vertically in the viewport.
  - **Paragraph Focus**: Softly dims surrounding blocks while highlighting the paragraph currently being edited.
- **Live Typography Controls**: Customize font family (*Serif / Lora*, *Sans-Serif / Inter*, *Monospace / JetBrains Mono*), font size, line height, and column width (`ch`), persisted across sessions.
- **Versioning & Search**:
  - Take manual snapshots (`Ctrl+S` / `Cmd+S`) and inspect **side-by-side or inline word-level diffs** before restoring (with an automatic safety backup before restore).
  - **Find & Replace** scoped to the current scene or across the entire manuscript, with case-sensitivity and whole-word matching.

### Planning, World-Building & Productivity
- **Corkboard**: Drag-and-drop index cards with inline title, synopsis, status, and color label editing plus chapter/status/label filters.
- **Outliner**: Tabular overview of every scene with inline editing for titles, synopses, statuses, POV characters, color labels, and word counts.
- **Story Bible & Quick Reference Drawer**:
  - Manage **Characters** (with client-side compressed portrait uploads), **Locations**, **Timeline Events** (linkable to scenes), and **Lore & World Rules**.
  - Open the **Quick Reference Drawer** directly beside your draft without leaving the editor.
- **Writing Goals, Streaks & Pomodoro**: Track daily word targets, 7-day activity history, consecutive writing streaks, and built-in 25/5/15-minute Pomodoro writing sessions with a soft completion chime.

### Client-Side Manuscript Compilation
Compile selected chapters entirely inside your browser into:
- **`.docx`** (Publisher-standard Word document via `docx`)
- **`.epub`** (Valid EPUB e-book container with table of contents & XHTML chapters)
- **`.pdf`** (Print-ready A5 novel trim or A4 manuscript layout via `jspdf`)
- **`.md`** (Structured Markdown)
- **`.txt`** (Universal Plain Text)

Includes options for title pages, chapter headings, auto-numbered chapters (`Chapter 1`, `Chapter 2`...), and custom scene break separators.

### Dual Themes & Keyboard Shortcuts
- **Low-Glare Dark Theme** (default) for extended low-eye-strain sessions and **Warm Paper Light Theme** (`#FAF8F5`) with instant switching.
- **Browser-Safe Shortcuts**:
  - `Ctrl+K` / `Cmd+K` — Open Command Palette
  - `Ctrl+F` / `Cmd+F` — Find & Replace
  - `Ctrl+S` / `Cmd+S` — Save Snapshot of active scene
  - `Ctrl+Shift+F` / `Cmd+Shift+F` — Toggle Distraction-Free Focus Mode

---

## Tech Stack

- **Framework**: React 19, TypeScript, Vite 8
- **Styling & Icons**: Tailwind CSS v4, Lucide React
- **Editor**: TipTap v3 (`@tiptap/react`, `@tiptap/starter-kit`, underline, text-align, placeholder, character-count)
- **Drag & Drop**: `@dnd-kit/core`, `@dnd-kit/sortable`
- **State & Storage**: Zustand, Dexie.js (IndexedDB), `dexie-react-hooks`
- **Client-Side Export & Archives**: `docx`, `jspdf`, `jszip`, `file-saver`
- **Offline PWA & Local Fonts**: `vite-plugin-pwa`, `@fontsource/inter`, `@fontsource/lora`, `@fontsource/jetbrains-mono`

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm

### Installation & Development

```bash
# Install dependencies
npm install

# Start local development server on http://localhost:3000
npm run dev
```

### Build, Type-Check & Tests

```bash
# Type-check with TypeScript
npm run lint

# Build production bundle (includes Service Worker & PWA assets in dist/)
npm run build

# Preview production build locally
npm run preview

# Run unit tests
npx tsx --test \
  src/utils/textStats.test.ts \
  src/db/storage.test.ts \
  src/utils/binderTree.test.ts \
  src/utils/findReplace.test.ts \
  src/utils/textDiff.test.ts \
  src/utils/writingStats.test.ts \
  src/utils/exportManuscript.test.ts
```

---

## Project Structure

```text
├── index.html                  # App entry HTML + initial theme hydration
├── vite.config.ts              # Vite + Tailwind + PWA Service Worker config
├── public/                     # App icons (SVG / PWA assets)
└── src/
    ├── db/
    │   ├── schema.ts           # Dexie IndexedDB schema & sample project seeder
    │   ├── storage.ts          # Persistent storage, File System Access API & backup envelopes
    │   ├── binderOperations.ts # CRUD & DnD ordering for acts, chapters, scenes, research, trash
    │   ├── snapshotOperations.ts # Scene snapshot creation & safe restore
    │   ├── storyBibleOperations.ts # Characters, locations, timeline & lore CRUD
    │   ├── statsOperations.ts  # Daily word count & Pomodoro session tracking
    │   └── backupOperations.ts # ZIP & JSON project export/import
    ├── store/
    │   ├── useThemeStore.ts    # Theme & editor typography preferences
    │   └── useWorkspaceStore.ts# Active project/scene, panel visibility & writing modes
    ├── utils/
    │   ├── binderTree.ts       # Manuscript hierarchy & trash counting helpers
    │   ├── exportManuscript.ts # Client-side DOCX, EPUB, PDF, MD, TXT compilers
    │   ├── findReplace.ts      # Scene & book-wide find/replace engine
    │   ├── imageCompression.ts # Client-side portrait resizing & compression
    │   ├── textDiff.ts         # Word-level snapshot diff computation
    │   ├── textStats.ts        # HTML stripping, word counting & reading time estimates
    │   └── writingStats.ts     # Streak, daily goal & Corkboard/Outliner filtering helpers
    └── components/
        ├── dashboard/          # WelcomeDashboard
        ├── editor/             # NovelTipTapEditor, FindReplaceModal, SnapshotPreviewModal
        ├── pwa/                # OfflineIndicator, PWAInstallButton
        └── workspace/          # WorkspaceShell, BinderSidebar, InspectorSidebar, CorkboardView,
                                # OutlinerView, StoryBibleView, QuickReferenceDrawer,
                                # CommandPalette, PomodoroWidget, WritingStatsModal, ExportModal
```

---

## License

Licensed under the [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) License.
