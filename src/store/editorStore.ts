import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Editor mode determines which editing engine is active. */
export type EditorMode = "wysiwyg" | "source" | "read-only";

/** Which panel is splitting the view in source mode. */
export type SplitMode = "off" | "preview-right";

/** Rich text formatting commands supported by the toolbar. */
export type FormatCommand =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "h1"
  | "h2"
  | "h3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote";

export interface EditorState {
  // ── Mode ────────────────────────────────────────────────────
  mode: EditorMode;
  splitMode: SplitMode;
  isFocusMode: boolean;

  // ── UI Layout ───────────────────────────────────────────────
  isSidebarOpen: boolean;
  isExportModalOpen: boolean;
  isTableModalOpen: boolean;
  isFullscreenHtml: boolean;
  canRunFormatCommand: boolean;

  // ── Content ─────────────────────────────────────────────────
  /** Raw markdown string (source of truth shared between modes) */
  markdownContent: string;
  /** Word and character counts updated after each edit */
  wordCount: number;
  characterCount: number;
  /** Cursor position in source mode */
  cursorLine: number;
  cursorColumn: number;

  // ── Actions ─────────────────────────────────────────────────
  setMode: (mode: EditorMode) => void;
  setSplitMode: (mode: SplitMode) => void;
  setFocusMode: (active: boolean) => void;
  toggleSidebar: () => void;
  openExportModal: () => void;
  closeExportModal: () => void;
  openTableModal: () => void;
  closeTableModal: () => void;
  setFullscreenHtml: (isFullscreen: boolean) => void;
  setMarkdownContent: (content: string) => void;
  setCursorPosition: (line: number, column: number) => void;
  registerFormatCommandHandler: (
    handler: ((command: FormatCommand) => boolean) | null
  ) => void;
  runFormatCommand: (command: FormatCommand) => boolean;

  // Internal command bridge backing field.
  _formatCommandHandler: ((command: FormatCommand) => boolean) | null;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Editor UI and content store.
 * Persists mode preferences across sessions.
 *
 * @example
 * const { mode, setMode } = useEditorStore();
 */
export const useEditorStore = create<EditorState>()(
  persist(
    (set, get) => ({
      mode: "read-only",
      splitMode: "off",
      isFocusMode: false,
      isSidebarOpen: false,
      isExportModalOpen: false,
      isTableModalOpen: false,
      isFullscreenHtml: false,
      canRunFormatCommand: false,
      markdownContent: "",
      wordCount: 0,
      characterCount: 0,
      cursorLine: 1,
      cursorColumn: 1,
      _formatCommandHandler: null,

      // TipTap v2 currently emits HTML for rich-text edits. Never enter
      // WYSIWYG until Markdown serialization has been validated.
      setMode: (mode) => set({ mode: mode === "wysiwyg" ? "source" : mode }),
      setSplitMode: (splitMode) => set({ splitMode }),
      setFocusMode: (isFocusMode) => set({ isFocusMode }),
      toggleSidebar: () =>
        set((s) => ({ isSidebarOpen: !s.isSidebarOpen })),
      openExportModal: () => set({ isExportModalOpen: true, isTableModalOpen: false }),
      closeExportModal: () => set({ isExportModalOpen: false }),
      openTableModal: () => set({ isTableModalOpen: true, isExportModalOpen: false }),
      closeTableModal: () => set({ isTableModalOpen: false }),
      setFullscreenHtml: (isFullscreenHtml) => {
        set({ isFullscreenHtml });
      },

      setMarkdownContent: (content) =>
        set({
          markdownContent: content,
          wordCount: countWords(content),
          characterCount: content.length,
        }),

      setCursorPosition: (cursorLine, cursorColumn) =>
        set({ cursorLine, cursorColumn }),

      registerFormatCommandHandler: (_formatCommandHandler) =>
        set({
          _formatCommandHandler,
          canRunFormatCommand: Boolean(_formatCommandHandler),
        }),

      runFormatCommand: (command) => {
        const handler = get()._formatCommandHandler;
        if (!handler) return false;
        return handler(command);
      },
    }),
    {
      name: "whisper-page-editor-prefs",
      partialize: (state) => ({
        mode: state.mode === "wysiwyg" ? "source" : state.mode,
        splitMode: state.splitMode,
        isSidebarOpen: state.isSidebarOpen,
      }),
    }
  )
);
