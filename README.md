# Whisper Page

> **Write at the speed of thought** — A blazingly fast, beautiful local markdown editor built with Tauri + React.

[![CI](https://github.com/Martin-Aziz/Whisper-Page/actions/workflows/ci.yml/badge.svg)](https://github.com/Martin-Aziz/Whisper-Page/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

---

## The Idea

Whisper Page is a **local-first desktop markdown editor** that combines the editing experience of Typora with the performance of a native application. Your files are plain `.md` files on your filesystem — no proprietary database, no cloud lock-in, no subscription.

Built on [Tauri 2](https://tauri.app) (Rust backend) instead of Electron. Startup time, memory usage, and release bundle sizes require repeatable benchmarks on each supported platform; no performance figures are guaranteed.

---

## Features

| Feature | Status |
|---------|--------|
| Rich-text editing (TipTap/ProseMirror) | ⏸️ Disabled until Markdown round-trip is safe |
| Source mode with syntax highlighting (CodeMirror 6) | ✅ MVP |\n| Rendered reading mode | ✅ MVP |
| Split-pane live preview | ✅ MVP |
| PDF export (requires installed Chrome/Chromium) | ✅ MVP |
| GitHub-flavored markdown (tables, task lists, code blocks) | ✅ MVP |
| Table insert wizard | ✅ MVP |
| Dark / light / system theme | ✅ MVP |
| Focus mode (typewriter mode) | ✅ MVP |
| Recent files sidebar | ✅ MVP |
| Keyboard-first workflow | ✅ MVP |
| KaTeX math expressions | ✅ MVP |
| Auto-save with atomic writes | ✅ MVP |
| Cross-platform (macOS, Windows, Linux) | ✅ MVP |
| Auto-updates | ✅ Bonus |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  WebView — React 19 + TypeScript                        │
│  TipTap (WYSIWYG) │ CodeMirror 6 (source)               │
│  Zustand stores   │ Tailwind CSS                        │
└────────────────────────┬────────────────────────────────┘
                         │ Tauri IPC (invoke)
┌────────────────────────▼────────────────────────────────┐
│  Rust Core — Tauri 2.x + Tokio                          │
│  File I/O (atomic)  │ PDF export (headless Chrome)       │
│  Window management  │ Native dialogs                    │
└─────────────────────────────────────────────────────────┘
```

**Bounded Contexts:**
- **Editor** — content state, modes (WYSIWYG/source/focus)
- **File System** — open/save/recent, dirty tracking, atomic writes
- **Export** — PDF generation, HTML rendering pipeline
- **Theme** — dark/light/system with CSS custom properties

---

## Quick Start

### Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 20 LTS+ |
| Rust | 1.77+ |
| System WebKit | macOS: built-in / Linux: `libwebkit2gtk-4.1-dev` |

```bash
# 1. Clone the repository
git clone https://github.com/Martin-Aziz/Whisper-Page.git
cd Whisper-Page

# 2. Install frontend dependencies
npm install

# 3. Run in development mode (hot reload)
npm run tauri:dev

# 4. Build production binary
npm run tauri:build
```

The built binary will be in `src-tauri/target/release/` and installers in `src-tauri/target/release/bundle/`.

---

## Development

### Running Tests

```bash
# All tests with coverage report (threshold: ≥90%)
npm test

# Fast unit tests only
npm run test:unit

# Integration tests
npm run test:integration

# E2E smoke tests (requires dev server: npm run dev)
npm run test:e2e

# Interactive test UI
npm run test:ui

# Type check only
npm run typecheck

# Lint
npm run lint
```

### Project Structure

```
Whisper-Page/
├── src/                    # React frontend (TypeScript)
│   ├── components/
│   │   ├── Editor/         # WysiwygEditor, SourceEditor, EditorContainer
│   │   ├── Toolbar/        # Formatting toolbar
│   │   ├── Sidebar/        # Recent files sidebar
│   │   ├── StatusBar/      # Word count, cursor position
│   │   ├── Modal/          # TableInsertModal, ExportModal
│   │   └── common/         # Button, Tooltip
│   ├── hooks/              # useFileOperations, useKeyboardShortcuts, useTheme
│   ├── services/           # tauriService (IPC), markdownService
│   ├── store/              # Zustand stores (editor, file, theme)
│   └── utils/              # cn() class utility
├── src-tauri/              # Rust Tauri backend
│   └── src/
│       └── commands/       # file_commands, pdf_commands, window_commands
├── tests/
│   ├── unit/               # Store + service logic tests
│   ├── integration/        # Cross-layer interaction tests
│   └── e2e/                # Playwright smoke tests
├── docs/adr/               # Architecture Decision Records
├── .github/workflows/      # CI/CD pipelines
└── DECISIONS.md            # Implementation assumptions & choices
```

---

## Keyboard Shortcuts

| Action | macOS | Windows/Linux |
|--------|-------|---------------|
| New file | `⌘N` | `Ctrl+N` |
| Open file | `⌘O` | `Ctrl+O` |
| Save | `⌘S` | `Ctrl+S` |
| Save As | `⌘⇧S` | `Ctrl+Shift+S` |
| Export PDF | `⌘P` | `Ctrl+P` |
| Toggle sidebar | `⌘\` | `Ctrl+\` |
| Toggle focus mode | `⌘⇧F` | `Ctrl+Shift+F` |
| Toggle editor mode | `⌘E` | `Ctrl+E` |
| Bold | `⌘B` | `Ctrl+B` |
| Italic | `⌘I` | `Ctrl+I` |

---

## Performance measurement

The project has not published reproducible application startup, idle RAM, or package-size benchmarks. Do not treat earlier estimates as verified comparisons against other applications.

## Architecture Decisions

See [`DECISIONS.md`](DECISIONS.md) for assumptions and [`docs/adr/`](docs/adr/) for full ADRs.

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Desktop runtime | Tauri 2 (Rust) | 10x smaller bundle, 5x less RAM vs Electron |
| WYSIWYG engine | TipTap (ProseMirror) | Extensible, collaborative-ready, GFM support |
| Source editor | CodeMirror 6 | Virtual scrolling, handles 100k+ lines |
| State management | Zustand | <1KB, minimal boilerplate |
| PDF export | Headless Chrome | Pixel-perfect CSS rendering |

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/my-feature`)
3. Run tests before committing (`npm test && cargo test`)
4. Submit a pull request

All PRs require CI to pass (types + lint + tests ≥90% coverage).

---

## License

Apache-2.0 — see [LICENSE](LICENSE).

## Current limitations

- Opening/reading existing PDF or EPUB books is not yet implemented; PDF **export** is not PDF **import**.
- Rich-text editing is temporarily disabled because the old TipTap v2 integration serialized changes as HTML. Markdown now opens in rendered Read mode, and Source mode provides direct, lossless editing of the original file. This is a containment measure, not a finished bidirectional serializer.
- HTML preview is intentionally sandboxed without script execution. Interactive HTML apps are not a supported preview format.
- The advertised update feature and platform-specific packaging require release qualification before public distribution.

## Data integrity during the editor migration

Until Markdown/TipTap round-trip conversion passes comprehensive tests, all Markdown files open in reading mode and are edited through CodeMirror's source mode. The former Rich Text button and shortcut have been replaced by Read/Source navigation, with a fallback for older persisted WYSIWYG preferences. Do not re-enable the rich editor without import/edit/save/reopen fixtures for headings, nested lists, GFM tables, fenced code, links, images, and math.
