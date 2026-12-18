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
function taskItemContent(node: Node): string {
  if (node.nodeType === 3 && !(node.textContent ?? "").trim()) return "";
  if (node.nodeType !== 1) throw new UnsupportedMarkdownNodeError("task item child");
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (tag === "p") return children(el, inline);
  // TipTap task items wrap content in a div. Preserve every child or reject.
  if (tag === "div") return Array.from(el.childNodes).map(taskItemContent).join("");
  if (tag === "label") {
    const childrenList = Array.from(el.children);
    if (childrenList.length === 0 || !childrenList.every(child =>
      child.tagName.toLowerCase() === "input" || child.tagName.toLowerCase() === "span"))
      throw new UnsupportedMarkdownNodeError("task label");
    const inputs = childrenList.filter(child => child.tagName.toLowerCase() === "input");
    if (inputs.length !== 1 || (inputs[0] as HTMLInputElement).type !== "checkbox" ||
        childrenList.some(child => child.tagName.toLowerCase() === "span" && (child.textContent ?? "").trim()))
      throw new UnsupportedMarkdownNodeError("task label content");
    return "";
  }
  throw new UnsupportedMarkdownNodeError("task item " + tag);
}

function list(el: Element, depth = 0): string {
  const ordered = el.tagName.toLowerCase() === "ol";
  const isTaskList = el.getAttribute("data-type") === "taskList";
  if (isTaskList && ordered) throw new UnsupportedMarkdownNodeError("ordered task list");
  const start = Number(el.getAttribute("start") ?? 1);
  if (!Number.isInteger(start) || start < 0) throw new UnsupportedMarkdownNodeError("invalid list start");
  return Array.from(el.children).map((child, index) => {
    if (child.tagName.toLowerCase() !== "li") throw new UnsupportedMarkdownNodeError("list child");
    const isTask = isTaskList && child.getAttribute("data-type") === "taskItem";
    if (isTaskList && !isTask) throw new UnsupportedMarkdownNodeError("task list child");
    if (!isTaskList && child.hasAttribute("data-checked")) throw new UnsupportedMarkdownNodeError("checkbox outside task list");
    const checked = child.getAttribute("data-checked");
    if (isTask && checked !== "true" && checked !== "false") throw new UnsupportedMarkdownNodeError("task checked state");
    if (isTask) {
      const inputs = Array.from(child.querySelectorAll("input"));
      if (inputs.some(input => input.type !== "checkbox") || inputs.length > 1 ||
          (inputs.length === 1 && inputs[0].checked !== (checked === "true")))
        throw new UnsupportedMarkdownNodeError("conflicting task checkbox state");
    }
    const nested: Element[] = [];
    let body = "";
    for (const part of Array.from(child.childNodes)) {
      if (part.nodeType === 1 && ["ul", "ol"].includes((part as Element).tagName.toLowerCase())) nested.push(part as Element);
      else if (isTask) body += taskItemContent(part);
      else if (part.nodeType === 1 && (part as Element).tagName.toLowerCase() === "p") body += children(part, inline);
      else body += inline(part);
    }
    const prefix = "  ".repeat(depth) + (ordered ? String(start + index) + ". " : "- ");
    if (!body.trim() && nested.length === 0) throw new UnsupportedMarkdownNodeError("empty list item");
    return prefix + (isTask ? (checked === "true" ? "[x] " : "[ ] ") : "") + body.trim() +
      (nested.length ? "\n" + nested.map(item => list(item, depth + 1)).join("\n") : "");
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
