# Technical Debt

Tracked items with priority, impact, and resolution plan.
Items are ordered by business impact × effort ratio.

---

## P1 — Markdown Round-Trip in WYSIWYG Mode

**Type**: Architecture
**Impact**: High — files edited in WYSIWYG mode lose clean markdown formatting
**Effort**: 2–3 days
**Owner**: Core team

**Interim containment (December 2026)**: The application now routes Markdown documents to rendered Read mode and requires CodeMirror Source mode for edits. The unsafe TipTap editing surface is disabled pending a validated bidirectional serializer. This blocks the known HTML-write failure but does not complete the underlying conversion work.

**Research and prototype (December 2026)**: The official `@tiptap/markdown` extension was introduced in TipTap 3.7, while this repository still uses TipTap 2. A dependency migration is not assumed to be safe. Added `src/services/markdownSerialization.ts` as a strict experimental HTML-to-Markdown serializer with unit fixtures. Unknown nodes reject instead of silently disappearing; this prototype is **not wired to Save or rich-text editing**. Markdown source editing remains the production-safe path. The prototype now supports common TipTap task-list markup and rejects conflicting checkbox state, but still does not support full math, complex tables, pasted base64 images, nested task-list layouts in all TipTap variants, or full round-trip fidelity. Task-list support is not enabled in the editing workflow until desktop integration tests pass.

**Qualification gates before re-enabling rich text**:
- Import representative Markdown fixtures through the real TipTap editor, edit, serialize, save, reopen, and compare semantic structures as well as preserved original content.
- Test heading, GFM tables, nested lists, task lists, image references, math, code languages, HTML blocks, Unicode and line endings.
- Reject unsupported nodes without modifying the original file, and expose an actionable error.
- Run Vitest and Playwright in an installed desktop build and verify undo/redo, cursor position, and dirty state.
- Keep source text byte-identical whenever the document is unchanged; do not silently normalize an untouched file.

**Problem**: TipTap's internal state uses ProseMirror JSON/HTML natively. Storing HTML
in the Zustand store means round-tripping through the source editor produces HTML-enriched
markdown rather than clean GFM markdown.

**Solution**: Integrate `@tiptap/extension-markdown` to enable markdown-native serialisation.
This requires schema mapping for all TipTap nodes to markdown equivalents.

**Acceptance Criteria**:
- File saved after WYSIWYG edit opens cleanly in VS Code / GitHub without HTML tags.
- All GFM elements (tables, task lists, code blocks) round-trip correctly.

---

## P1 — Document Lifecycle Safety

**December 2026 stabilization**: File operation handlers now share one in-flight guard across UI entry points. Reopening the active file triggers the unsaved-changes confirmation too. Saving acknowledges the text actually written; edits made during a write remain dirty, and edits during a pending read prevent replacement. Folder navigation no longer prompts to discard because it does not replace the active document.

**Remaining qualification**: Run the unit and desktop integration suites with real Tauri IPC. Add external-modification conflict detection, close/quit protection and recovery of unsaved drafts after crashes. Concurrent commands currently return false instead of queuing; user-facing busy/error feedback is still needed. Markdown rich-text round-trip remains disabled.

---

## P2 — PDF Export Without Chrome Dependency

**Type**: Infrastructure
**Impact**: Medium — ~15% of users don't have Chrome installed
**Effort**: 1 day
**Owner**: Platform team

**Problem**: Current PDF export invokes headless Chrome CLI. Users without Chrome
receive a fallback HTML file with instructions to print manually.

**Solutions (in preference order)**:
1. Ship `@puppeteer/browsers` to download a pinned Chromium binary on first use.
2. Integrate `wkhtmltopdf` binary (MIT-licensed, pre-built).
3. Use `printpdf` Rust crate for pure-Rust PDF (limited CSS support).

---

## P3 — Image Asset Management

**Type**: Feature gap
**Impact**: Medium — base64 images inflate file size significantly
**Effort**: 1 day
**Owner**: Core team

**Problem**: Pasted/dropped images are stored as base64 data URIs inline in the markdown.
A single screenshot can add 500KB+ to the file.

**Solution**: On image insert, copy to `<filename>-assets/` folder and use relative path reference.
Watch the assets folder for deletions and prompt when a referenced image is missing.

---

## P4 — Mermaid Diagram Rendering

**Type**: Feature gap
**Impact**: Low — affects ~10% of developers who use diagrams
**Effort**: 0.5 days
**Owner**: Core team

**Problem**: Mermaid fenced code blocks (`\`\`\`mermaid`) render as raw code in preview.

**Solution**: Add `mermaid` npm package and custom CodeMirror decoration / TipTap node
extension that renders diagrams inline.

---

## P5 — Font Offline Availability

**Type**: UX
**Impact**: Low — affects offline-first users
**Effort**: 0.5 days
**Owner**: Frontend team

**Problem**: Fonts are loaded from Google Fonts CDN. Without internet, fallback system
fonts are used (acceptable but not polished).

**Solution**: Replace `@import url(google fonts)` with `@fontsource/inter`,
`@fontsource/merriweather`, `@fontsource/jetbrains-mono`. Adds ~2MB to bundle.

---

## P6 — Multi-Document Tabs

**Type**: Feature request
**Impact**: Medium-high — power users want tabs
**Effort**: 3–4 days
**Owner**: Core team

**Problem**: MVP is single-document interface. Users must open multiple windows manually.

**Solution**: Implement tab bar using Tauri's multi-window API or virtual tabs in the
single WebView. Each tab maintains independent editor + file state.

---

## Resolved Debt

| Item | Resolved | Version |
|------|----------|---------|
| Atomic file writes (temp+rename) | ✅ | MVP |
| XSS sanitisation (DOMPurify) | ✅ | MVP |
| Theme FOUC prevention | ✅ | MVP |
| Word count strips markdown syntax | ✅ | MVP |
