/** Prototype only: not wired to Save until full fixture qualification. */
export class UnsupportedMarkdownNodeError extends Error {
  constructor(node: string) {
    super("Cannot safely represent " + node + " as Markdown");
    this.name = "UnsupportedMarkdownNodeError";
  }
}
const tick = String.fromCharCode(96);
const escapeText = (text: string): string => text.replace(/([\\*_[\]<>])/g, "\\$1")
  .replaceAll(tick, "\\" + tick);
function safeUrl(value: string | null): string {
  if (!value || /[\u0000-\u001f]/.test(value) || /^(javascript|vbscript|data):/i.test(value.trim())) {
    throw new UnsupportedMarkdownNodeError("unsafe URL");
  }
  return value.trim().replace(/([\\()])/g, "\\$1");
}
const children = (node: Node, fn: (n: Node) => string): string =>
  Array.from(node.childNodes).map(fn).join("");
const fenceLength = (text: string): number =>
  Math.max(0, ...Array.from(text.matchAll(/\u0060+/g), m => m[0].length));
function inline(node: Node): string {
  if (node.nodeType === 3) return escapeText(node.textContent ?? "");
  if (node.nodeType !== 1) throw new UnsupportedMarkdownNodeError(node.nodeName);
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const content = () => children(el, inline);
  if (tag === "b" || tag === "strong") return "**" + content() + "**";
  if (tag === "i" || tag === "em") return "*" + content() + "*";
  if (tag === "s" || tag === "del" || tag === "strike") return "~~" + content() + "~~";
  if (tag === "br") return "  \n";
  if (tag === "code") {
    const raw = el.textContent ?? "";
    const marker = tick.repeat(fenceLength(raw) + 1);
    const space = raw.includes(tick) ? " " : "";
    return marker + space + raw + space + marker;
  }
  if (tag === "a") return "[" + content() + "](" + safeUrl(el.getAttribute("href")) + ")";
  if (tag === "img") return "![" + escapeText(el.getAttribute("alt") ?? "") + "](" + safeUrl(el.getAttribute("src")) + ")";
  if (tag === "span" && !el.hasAttribute("style")) return content();
  throw new UnsupportedMarkdownNodeError(tag);
}
function list(el: Element, depth = 0): string {
  const ordered = el.tagName.toLowerCase() === "ol";
  const start = Number(el.getAttribute("start") ?? 1);
  if (!Number.isInteger(start) || start < 0) throw new UnsupportedMarkdownNodeError("invalid list start");
  return Array.from(el.children).map((child, index) => {
    if (child.tagName.toLowerCase() !== "li") throw new UnsupportedMarkdownNodeError("list child");
    const nested: Element[] = [];
    let body = "";
    for (const part of Array.from(child.childNodes)) {
      if (part.nodeType === 1 && ["ul", "ol"].includes((part as Element).tagName.toLowerCase())) nested.push(part as Element);
      else if (part.nodeType === 1 && (part as Element).tagName.toLowerCase() === "p") body += children(part, inline);
      else body += inline(part);
    }
    const prefix = "  ".repeat(depth) + (ordered ? String(start + index) + ". " : "- ");
    if (!body.trim() && nested.length === 0) throw new UnsupportedMarkdownNodeError("empty list item");
    return prefix + body.trim() + (nested.length ? "\n" + nested.map(item => list(item, depth + 1)).join("\n") : "");
  }).join("\n");
}
function table(el: Element): string {
  const rows = Array.from(el.querySelectorAll("tr"));
  if (!rows.length) throw new UnsupportedMarkdownNodeError("empty table");
  const matrix = rows.map(row => Array.from(row.children).map(cell => {
    if (!["td", "th"].includes(cell.tagName.toLowerCase()) ||
        cell.hasAttribute("rowspan") || cell.hasAttribute("colspan")) throw new UnsupportedMarkdownNodeError("complex table");
    const content = Array.from(cell.childNodes).map(node =>
      node.nodeType === 1 && (node as Element).tagName.toLowerCase() === "p" ? children(node, inline) : inline(node)
    ).join("");
    if (content.includes("\n")) throw new UnsupportedMarkdownNodeError("multiline cell");
    return content.replace(/\|/g, "\\|");
  }));
  const width = matrix[0].length;
  if (!width || matrix.some(row => row.length !== width) ||
      !Array.from(rows[0].children).every(cell => cell.tagName.toLowerCase() === "th"))
    throw new UnsupportedMarkdownNodeError("table without header");
  const format = (cells: string[]) => "| " + cells.join(" | ") + " |";
  return [format(matrix[0]), format(Array(width).fill("---")), ...matrix.slice(1).map(format)].join("\n");
}
function block(node: Node): string {
  if (node.nodeType === 3 && !(node.textContent ?? "").trim()) return "";
  if (node.nodeType !== 1) throw new UnsupportedMarkdownNodeError(node.nodeName);
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return "#".repeat(Number(tag[1])) + " " + children(el, inline);
  if (tag === "p") return children(el, inline);
  if (tag === "ul" || tag === "ol") return list(el);
  if (tag === "hr") return "---";
  if (tag === "img") return inline(el);
  if (tag === "table") return table(el);
  if (tag === "blockquote") return Array.from(el.childNodes).map(block)
    .filter(Boolean).join("\n\n").split("\n").map(line => "> " + line).join("\n");
  if (tag === "pre") {
    if (el.children.length !== 1 || el.children[0].tagName.toLowerCase() !== "code")
      throw new UnsupportedMarkdownNodeError("pre without code");
    const code = el.children[0].textContent ?? "";
    const language = (el.children[0].getAttribute("class") ?? "").match(/language-([a-z0-9_+-]+)/i)?.[1] ?? "";
    const marker = tick.repeat(Math.max(3, fenceLength(code) + 1));
    return marker + language + "\n" + code.replace(/\n$/, "") + "\n" + marker;
  }
  throw new UnsupportedMarkdownNodeError(tag);
}
/**
 * Strict subset serializer; unsupported nodes throw instead of disappearing.
 * Not used by the app's save path until comprehensive integration tests pass.
 */
export function htmlToMarkdownStrict(html: string): string {
  if (typeof DOMParser === "undefined") throw new Error("DOMParser unavailable");
  const doc = new DOMParser().parseFromString(html, "text/html");
  const output = Array.from(doc.body.childNodes).map(block).filter(Boolean).join("\n\n");
  return output ? output + "\n" : "";
}
