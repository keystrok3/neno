# Neno — Bilingual Bible App

A desktop Bible app built with [Tauri 2](https://tauri.app/) + React + SQLite. Supports English (KJV) and Swahili (SUV) reading, full-text search, verse highlighting, and a fullscreen projector mode on Windows and Linux.

---

## Features

- **Bilingual reader** — switch between English (KJV) and Swahili (SUV) with a single toggle
- **Book / Chapter / Verse selector** — tabbed navigator that auto-advances as you select
- **Verse highlighting** — highlight verses in Red, Brown, or Dark Green; erase individually
- **Font size control** — scale verse text up or down in the reader
- **Chapter navigation** — prev/next buttons that cross book boundaries automatically
- **Full-text search** — FTS5-powered search across both translations with match highlighting
- **Projector mode** — launches a fullscreen black window showing a single verse; arrow keys or on-screen buttons cycle through verses in the chapter; ESC closes; font auto-sizes to fit any verse length
- **Offline** — the entire Bible database is bundled with the app, no internet required

---

## Requirements

- [Node.js](https://nodejs.org/) 18+
- [Rust](https://rustup.rs/) (stable, MSVC toolchain on Windows)
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with "Desktop development with C++" workload
- On Ubuntu: `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev librsvg2-dev`
- Python 3.12+ (for building the database only)

---

## Project Structure

```
neno/
├── src/                        # React frontend
│   ├── App.tsx                 # Main app component (all screens)
│   ├── App.css                 # All styles
│   ├── db.ts                   # SQLite query helpers
│   └── main.tsx                # React entry point
├── projector.html              # Standalone projector window
├── src-tauri/                  # Rust / Tauri backend
│   ├── src/
│   │   └── main.rs             # App entry point, DB copy on first run
│   ├── capabilities/
│   │   └── default.json        # Tauri permission grants
│   ├── resources/
│   │   └── bible.db            # Bundled SQLite database
│   ├── icons/                  # App icons (all sizes)
│   ├── Cargo.toml              # Rust dependencies
│   └── tauri.conf.json         # Tauri configuration
├── kjv.json                    # KJV source data
├── swahili-bible-edition.json  # SUV source data
├── database_manager.py         # Builds bible.db from JSON sources
└── package.json
```

---

## Setup

### Ubuntu Linux prerequisites

Install the Tauri system libraries before installing Rust dependencies:

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev librsvg2-dev
```

Install Node.js 18+ and the stable Rust toolchain, then follow the setup below. Use `python3 db/database_manager.py` to rebuild the database, and copy the generated `bible.db` to `src-tauri/resources/bible.db`.

The development database is copied into Tauri's app config directory at startup. Recent passages, reading translation, font size, and highlights are stored locally in the webview.

### 1. Clone the repo

```powershell
git clone https://github.com/keystrok3/bible_app.git
cd neno
```

### 2. Install Node dependencies

```powershell
npm install
```

### 3. Build the database

Run this once to generate `bible.db` from the JSON source files:

```powershell
python database_manager.py
```

Then copy it into the resources folder:

```powershell
Copy-Item bible.db src-tauri\resources\bible.db -Force
```

### 4. Run in development

```powershell
npm run tauri dev
```

The app window will open. On first launch it copies `bible.db` to your app data directory (`%APPDATA%\com.neno.app\`).

---

## Building a Windows Installer

```powershell
npm run tauri build
```

Output installers are placed in:

```
src-tauri\target\release\bundle\nsis\neno_0.1.0_x64-setup.exe
src-tauri\target\release\bundle\msi\neno_0.1.0_x64_en-US.msi
```

---

## Database Schema

The database is built from two JSON files by `database_manager.py`.

```sql
-- Translations (KJV = English, SUV = Swahili)
CREATE TABLE translations (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    name    TEXT NOT NULL,
    lang    TEXT NOT NULL
);

-- All verses for both translations
CREATE TABLE verses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    translation_id INTEGER NOT NULL,
    book_name      TEXT NOT NULL,
    chapter_num    INTEGER NOT NULL,
    verse_num      INTEGER NOT NULL,
    text           TEXT NOT NULL,
    FOREIGN KEY (translation_id) REFERENCES translations(id)
);

-- FTS5 full-text search index
CREATE VIRTUAL TABLE verses_fts USING fts5(
    book_name, chapter_num, verse_num, text,
    content='verses', content_rowid='id'
);
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI framework | React 18 + TypeScript |
| Desktop runtime | Tauri 2 |
| Database | SQLite via tauri-plugin-sql |
| Search | SQLite FTS5 |
| Styling | Plain CSS with CSS variables |
| Build tool | Vite |
| Backend language | Rust |

---

## Data Sources

- **English** — King James Version (KJV), public domain
- **Swahili** — Swahili Union Version (SUV)

---

## License

MIT
