import { BookOpen, Monitor, Split, Focus, Download } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import Tooltip from "@/components/common/Tooltip";
import Button from "@/components/common/Button";
import { Separator } from "./Separator";

export function ModeToggles() {
    const { mode, setMode, splitMode, setSplitMode, isFocusMode, setFocusMode, openExportModal } = useEditorStore();

    return (
        <>
            <Tooltip content="Read document" shortcut="⌘E">
                <Button
                    className="cute-bounce"
                    variant="ghost"
                    size="sm"
                    isActive={mode === "read-only"}
                    onClick={() => { setMode("read-only"); }}
                    aria-label="Read mode"
                    aria-pressed={mode === "read-only"}
                >
                    <BookOpen size={15} />
                </Button>
            </Tooltip>

            <Tooltip content="Source mode" shortcut="⌘E">
                <Button
                    className="cute-bounce"
                    variant="ghost"
                    size="sm"
                    isActive={mode === "source" && splitMode === "off"}
                    onClick={() => { setMode("source"); setSplitMode("off"); }}
                    aria-label="Source mode"
                    aria-pressed={mode === "source" && splitMode === "off"}
                >
                    <Monitor size={15} />
                </Button>
            </Tooltip>

            <Tooltip content="Split preview">
                <Button
                    className="cute-bounce"
                    variant="ghost"
                    size="sm"
                    isActive={mode === "source" && splitMode === "preview-right"}
                    onClick={() => { setMode("source"); setSplitMode("preview-right"); }}
                    aria-label="Split preview"
                    aria-pressed={mode === "source" && splitMode === "preview-right"}
                >
                    <Split size={15} />
                </Button>
            </Tooltip>

            <Tooltip content="Focus mode" shortcut="⌘⇧F">
                <Button
                    className="cute-bounce"
                    variant="ghost"
                    size="sm"
                    isActive={isFocusMode}
                    onClick={() => { setFocusMode(!isFocusMode); }}
                    aria-label="Focus mode"
                    aria-pressed={isFocusMode}
                >
                    <Focus size={15} />
                </Button>
            </Tooltip>

            <Separator />

            <Tooltip content="Export PDF" shortcut="⌘P">
                <Button
                    className="cute-bounce"
                    variant="ghost"
                    size="sm"
                    onClick={openExportModal}
                    aria-label="Export to PDF"
                >
                    <Download size={15} />
                </Button>
            </Tooltip>
        </>
    );
}
