import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFileOperations } from "@/hooks/useFileOperations";
import { useEditorStore } from "@/store/editorStore";
import { useFileStore } from "@/store/fileStore";
import { tauriService } from "@/services/tauriService";

vi.mock("@/services/tauriService", () => ({
    tauriService: {
        openFilePicker: vi.fn(),
        openFolderPicker: vi.fn(),
        readDirectory: vi.fn(),
        readFile: vi.fn(),
        writeFile: vi.fn(),
        saveFilePicker: vi.fn(),
    },
}));

describe("useFileOperations", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useEditorStore.setState({ markdownContent: "", mode: "wysiwyg" });
        useFileStore.setState({ currentFile: null, folderFiles: [], recentFiles: [], isDirty: false });
    });

    describe("openFile", () => {
        it("sets mode to source when opening an .html file", async () => {
            vi.mocked(tauriService.openFilePicker).mockResolvedValue("/path/to/notes.html");
            vi.mocked(tauriService.readFile).mockResolvedValue("<h1>Hello</h1>");

            const { result } = renderHook(() => useFileOperations());

            await act(async () => {
                await result.current.openFile();
            });

            expect(useEditorStore.getState().mode).toBe("source");
            expect(useEditorStore.getState().markdownContent).toBe("<h1>Hello</h1>");
        });

        it("opens .md documents in safe reading mode", async () => {
            vi.mocked(tauriService.openFilePicker).mockResolvedValue("/path/to/notes.md");
            vi.mocked(tauriService.readFile).mockResolvedValue("# Hello");

            const { result } = renderHook(() => useFileOperations());

            await act(async () => {
                await result.current.openFile();
            });

            expect(useEditorStore.getState().mode).toBe("read-only");
            expect(useEditorStore.getState().markdownContent).toBe("# Hello");
        });
    });

    describe("saveFileAs", () => {
        it("uses .html extension if current file is an HTML file", async () => {
            useFileStore.setState({ currentFile: "/docs/page.html" });
            useEditorStore.setState({ markdownContent: "<h1>Title</h1>" });
            vi.mocked(tauriService.saveFilePicker).mockResolvedValue("/new/path.html");

            const { result } = renderHook(() => useFileOperations());

            await act(async () => {
                await result.current.saveFileAs();
            });

            expect(tauriService.saveFilePicker).toHaveBeenCalledWith("_h1_Title__h1_.html");
        });

        it("uses .md extension if current file is a MD file", async () => {
            useFileStore.setState({ currentFile: "/docs/page.md" });
            useEditorStore.setState({ markdownContent: "# Title" });
            vi.mocked(tauriService.saveFilePicker).mockResolvedValue("/new/path.md");

            const { result } = renderHook(() => useFileOperations());

            await act(async () => {
                await result.current.saveFileAs();
            });

            expect(tauriService.saveFilePicker).toHaveBeenCalledWith("Title.md");
        });
    });

    describe("Markdown fidelity at the file boundary", () => {
        it("writes the exact original Markdown text without HTML conversion", async () => {
            const original = [
                "# Lecture Notes",
                "",
                "| Topic | Value |",
                "| --- | --- |",
                "| Data | 42 |",
                "",
                "~~~ts",
                "const answer = 42;",
                "~~~",
                "",
                "- Parent",
                "  - Child",
                "",
                "Inline **bold**, a [link](https://example.com), and $x^2$.",
                "",
            ].join("\n");
            useFileStore.setState({ currentFile: "/docs/notes.md", isDirty: true });
            useEditorStore.getState().setMarkdownContent(original);
            vi.mocked(tauriService.writeFile).mockResolvedValue(undefined);

            const { result } = renderHook(() => useFileOperations());
            let saved = false;
            await act(async () => {
                saved = await result.current.saveFile();
            });

            expect(saved).toBe(true);
            expect(tauriService.writeFile).toHaveBeenCalledTimes(1);
            expect(tauriService.writeFile).toHaveBeenCalledWith("/docs/notes.md", original);
            expect(useEditorStore.getState().markdownContent).toBe(original);
            expect(useFileStore.getState().isDirty).toBe(false);
        });
    });


    describe("document operation safety", () => {
        function dirtyDocument() {
            useFileStore.setState({ currentFile: "/docs/current.md", isDirty: true });
            useEditorStore.getState().setMarkdownContent("# Unsaved");
        }

        function deferred<T>() {
            let resolve!: (value: T) => void;
            const promise = new Promise<T>((done) => { resolve = done; });
            return { promise, resolve };
        }

        it.each(["picker", "direct"] as const)("protects dirty same-path reopen (%s)", async (route) => {
            dirtyDocument();
            vi.mocked(tauriService.openFilePicker).mockResolvedValue("/docs/current.md");
            const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
            try {
                const { result } = renderHook(() => useFileOperations());
                await act(async () => {
                    expect(await (route === "picker"
                        ? result.current.openFile()
                        : result.current.openFilePath("/docs/current.md"))).toBe(false);
                });
                expect(confirm).toHaveBeenCalledTimes(2);
                expect(tauriService.readFile).not.toHaveBeenCalled();
                expect(useEditorStore.getState().markdownContent).toBe("# Unsaved");
                expect(useFileStore.getState().isDirty).toBe(true);
            } finally {
                confirm.mockRestore();
            }
        });

        it("preserves edits made during an in-flight save and rejects competing operations", async () => {
            dirtyDocument();
            const write = deferred<void>();
            vi.mocked(tauriService.writeFile).mockReturnValueOnce(write.promise);
            const first = renderHook(() => useFileOperations());
            const second = renderHook(() => useFileOperations());

            await act(async () => {
                const saving = first.result.current.saveFile();
                useEditorStore.getState().setMarkdownContent("# Newer edit");
                expect(await second.result.current.newFile()).toBe(false);
                expect(await second.result.current.saveFile()).toBe(false);
                write.resolve(undefined);
                expect(await saving).toBe(true);
            });

            expect(tauriService.writeFile).toHaveBeenCalledTimes(1);
            expect(tauriService.writeFile).toHaveBeenCalledWith("/docs/current.md", "# Unsaved");
            expect(useEditorStore.getState().markdownContent).toBe("# Newer edit");
            expect(useFileStore.getState().isDirty).toBe(true);
            vi.mocked(tauriService.writeFile).mockResolvedValueOnce(undefined);
            await act(async () => {
                expect(await second.result.current.saveFile()).toBe(true);
            });
            expect(tauriService.writeFile).toHaveBeenLastCalledWith("/docs/current.md", "# Newer edit");
            expect(useFileStore.getState().isDirty).toBe(false);
        });

        it("keeps newer edits dirty and assigns the chosen path after Save As", async () => {
            dirtyDocument();
            const write = deferred<void>();
            const started = deferred<void>();
            vi.mocked(tauriService.saveFilePicker).mockResolvedValue("/docs/copy.md");
            vi.mocked(tauriService.writeFile).mockImplementationOnce(() => {
                started.resolve(undefined);
                return write.promise;
            });
            const { result } = renderHook(() => useFileOperations());
            await act(async () => {
                const saving = result.current.saveFileAs();
                await started.promise;
                useEditorStore.getState().setMarkdownContent("# Newer edit");
                write.resolve(undefined);
                expect(await saving).toBe(true);
            });
            expect(tauriService.writeFile).toHaveBeenCalledWith("/docs/copy.md", "# Unsaved");
            expect(useFileStore.getState().currentFile).toBe("/docs/copy.md");
            expect(useFileStore.getState().isDirty).toBe(true);
        });

        it("reopens the exact document text after explicit discard", async () => {
            dirtyDocument();
            const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
            const original = "## Title\r\n\r\n- [x] Unicode: café\n";
            vi.mocked(tauriService.readFile).mockResolvedValueOnce(original);
            try {
                const { result } = renderHook(() => useFileOperations());
                await act(async () => {
                    expect(await result.current.openFilePath("/docs/current.md")).toBe(true);
                });
                expect(useEditorStore.getState().markdownContent).toBe(original);
                expect(useFileStore.getState().isDirty).toBe(false);
                expect(useEditorStore.getState().mode).toBe("read-only");
            } finally {
                confirm.mockRestore();
            }
        });

        it("does not replace text edited while another file is being read", async () => {
            useFileStore.setState({ currentFile: "/docs/current.md", isDirty: false });
            const read = deferred<string>();
            const started = deferred<void>();
            vi.mocked(tauriService.readFile).mockImplementationOnce(() => {
                started.resolve(undefined);
                return read.promise;
            });
            const { result } = renderHook(() => useFileOperations());
            await act(async () => {
                const opening = result.current.openFilePath("/docs/other.md");
                await started.promise;
                useEditorStore.getState().setMarkdownContent("# Newer edit");
                useFileStore.getState().setDirty(true);
                read.resolve("# Other");
                expect(await opening).toBe(false);
            });
            expect(useEditorStore.getState().markdownContent).toBe("# Newer edit");
            expect(useFileStore.getState().currentFile).toBe("/docs/current.md");
            expect(useFileStore.getState().isDirty).toBe(true);
        });

        it("does not continue a save-before-open transition if newer edits remain", async () => {
            dirtyDocument();
            const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
            const write = deferred<void>();
            vi.mocked(tauriService.writeFile).mockReturnValueOnce(write.promise);
            try {
                const { result } = renderHook(() => useFileOperations());
                await act(async () => {
                    const opening = result.current.openFilePath("/docs/other.md");
                    useEditorStore.getState().setMarkdownContent("# Newer edit");
                    write.resolve(undefined);
                    expect(await opening).toBe(false);
                });
                expect(tauriService.readFile).not.toHaveBeenCalled();
                expect(useFileStore.getState().isDirty).toBe(true);
            } finally {
                confirm.mockRestore();
            }
        });

        it("releases the operation guard on a rejected write without marking the file clean", async () => {
            dirtyDocument();
            vi.mocked(tauriService.writeFile).mockRejectedValueOnce(new Error("Disk full"));
            vi.mocked(tauriService.writeFile).mockResolvedValueOnce(undefined);
            const { result } = renderHook(() => useFileOperations());
            await act(async () => {
                expect(await result.current.saveFile()).toBe(false);
                expect(useFileStore.getState().isDirty).toBe(true);
                expect(await result.current.saveFile()).toBe(true);
            });
            expect(useFileStore.getState().isDirty).toBe(false);
        });

        it("opens a folder without discarding the active document", async () => {
            dirtyDocument();
            vi.mocked(tauriService.openFolderPicker).mockResolvedValue("/docs");
            vi.mocked(tauriService.readDirectory).mockResolvedValue([]);
            const { result } = renderHook(() => useFileOperations());
            await act(async () => {
                expect(await result.current.openFolder()).toBe(true);
            });
            expect(useEditorStore.getState().markdownContent).toBe("# Unsaved");
            expect(useFileStore.getState().isDirty).toBe(true);
        });
    });

    describe("openFolder", () => {
        it("filters and processes .html and .md files correctly from the directory", async () => {
            vi.mocked(tauriService.openFolderPicker).mockResolvedValue("/project/");
            vi.mocked(tauriService.readDirectory).mockResolvedValue([
                { name: "test.md", isDirectory: false, isSymlink: false, isFile: true },
                { name: "test.html", isDirectory: false, isSymlink: false, isFile: true },
                { name: "ignore.png", isDirectory: false, isSymlink: false, isFile: true },
            ]);

            const { result } = renderHook(() => useFileOperations());

            await act(async () => {
                await result.current.openFolder();
            });

            const folderFiles = useFileStore.getState().folderFiles;
            expect(folderFiles).toHaveLength(2);
            expect((folderFiles[0] || {}).name).toBe("test.html"); // Sorted alphabetically
            expect((folderFiles[1] || {}).name).toBe("test.md");
        });
    });
});
