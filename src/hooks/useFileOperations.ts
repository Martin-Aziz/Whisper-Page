import { useEditorStore } from "@/store/editorStore";
import { useFileStore } from "@/store/fileStore";
import { tauriService } from "@/services/tauriService";
import { extractDocumentTitle } from "@/services/markdownService";

// The toolbar, sidebar and keyboard shortcuts each use this API. One shared
// guard prevents concurrent operations from replacing a document or racing
// writes, including while a native dialog is open.
let operationPending = false;

async function exclusive(operation: () => Promise<boolean>): Promise<boolean> {
  if (operationPending) return false;
  operationPending = true;
  try {
    return await operation();
  } catch (err) {
    console.error("File operation failed:", err);
    return false;
  } finally {
    operationPending = false;
  }
}

function snapshot() {
  const { currentFile, isDirty } = useFileStore.getState();
  return { currentFile, isDirty, content: useEditorStore.getState().markdownContent };
}

function unchangedSince(before: ReturnType<typeof snapshot>): boolean {
  const current = snapshot();
  return current.currentFile === before.currentFile &&
    current.content === before.content && current.isDirty === before.isDirty;
}

async function writeSnapshot(path: string, content: string, saveAs: boolean): Promise<boolean> {
  await tauriService.writeFile(path, content);
  // A successful write acknowledges only the exact text sent to disk, not
  // newer keystrokes that arrived while the IPC request was pending.
  useFileStore.setState({
    currentFile: path,
    lastSavedAt: Date.now(),
    isDirty: useEditorStore.getState().markdownContent !== content,
  });
  if (saveAs) {
    const name = path.split(/[/\\]/).pop() ?? "Untitled.md";
    useFileStore.getState().addRecentFile({ path, name, lastOpened: Math.floor(Date.now() / 1000) });
  }
  return true;
}

async function saveAs(): Promise<boolean> {
  const { currentFile, content } = snapshot();
  const isHtml = currentFile?.toLowerCase().endsWith(".html") || currentFile?.toLowerCase().endsWith(".htm");
  const extension = isHtml ? ".html" : ".md";
  const suggestedName = extractDocumentTitle(content).replace(/[/\\:*?"<>|]/g, "_") + extension;
  const path = await tauriService.saveFilePicker(suggestedName);
  if (!path) return false;
  // Capture the current text after the picker, immediately before writing.
  return writeSnapshot(path, snapshot().content, true);
}

async function save(): Promise<boolean> {
  const { currentFile, content } = snapshot();
  return currentFile ? writeSnapshot(currentFile, content, false) : saveAs();
}

async function confirmLossyTransition(): Promise<boolean> {
  if (!useFileStore.getState().isDirty) return true;
  if (typeof window === "undefined" || typeof window.confirm !== "function") return false;

  const shouldSaveFirst = window.confirm(
    "You have unsaved changes.\n\nPress OK to save before continuing, or Cancel to choose discard/cancel."
  );
  if (shouldSaveFirst) {
    const didSave = await save();
    return didSave && !useFileStore.getState().isDirty;
  }

  return window.confirm(
    "Discard unsaved changes and continue?\n\nPress OK to discard, or Cancel to stay on the current document."
  );
}

async function loadDocument(path: string): Promise<boolean> {
  // Reopening the same path also replaces the in-memory document.
  if (!(await confirmLossyTransition())) return false;
  const before = snapshot();
  const content = await tauriService.readFile(path);
  // Reading is asynchronous: do not overwrite edits made after confirmation.
  if (!unchangedSince(before)) return false;

  const name = path.split(/[/\\]/).pop() ?? "Untitled";
  const isHtml = name.toLowerCase().endsWith(".html") || name.toLowerCase().endsWith(".htm");
  const editor = useEditorStore.getState();
  const files = useFileStore.getState();
  editor.setMarkdownContent(content);
  files.setCurrentFile(path);
  editor.setMode(isHtml ? "source" : "read-only");
  files.addRecentFile({ path, name, lastOpened: Math.floor(Date.now() / 1000) });
  return true;
}

const operations = {
  openFile: () => exclusive(async () => {
    const path = await tauriService.openFilePicker();
    return path ? loadDocument(path) : false;
  }),
  openFilePath: (path: string) => exclusive(() => loadDocument(path)),
  saveFile: () => exclusive(save),
  saveFileAs: () => exclusive(saveAs),
  openFolder: () => exclusive(async () => {
    const folderPath = await tauriService.openFolderPicker();
    if (!folderPath) return false;
    // Loading the sidebar does not replace the current document.
    const entries = await tauriService.readDirectory(folderPath);
    const mdFiles = entries
      .filter((entry) =>
        !entry.isDirectory &&
        entry.name &&
        (entry.name.toLowerCase().endsWith(".md") ||
          entry.name.toLowerCase().endsWith(".markdown") ||
          entry.name.toLowerCase().endsWith(".txt") ||
          entry.name.toLowerCase().endsWith(".html") ||
          entry.name.toLowerCase().endsWith(".htm"))
      )
      .map((entry) => ({
        name: entry.name,
        // Handle both posix and windows paths loosely
        path: folderPath.endsWith("/") || folderPath.endsWith("\\")
          ? `${folderPath}${entry.name}`
          : `${folderPath}/${entry.name}`
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    useFileStore.getState().setFolder(folderPath, mdFiles);
    return true;
  }),
  newFile: () => exclusive(async () => {
    if (!(await confirmLossyTransition())) return false;
    const editor = useEditorStore.getState();
    editor.setMarkdownContent("");
    useFileStore.getState().setCurrentFile(null);
    editor.setMode("source");
    return true;
  }),
};

/** Provides stable file operation handlers shared by all UI entry points. */
export function useFileOperations() {
  return operations;
}
