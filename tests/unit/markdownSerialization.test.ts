import { describe, expect, it } from "vitest";
import {
  htmlToMarkdownStrict,
  UnsupportedMarkdownNodeError,
} from "@/services/markdownSerialization";

describe("strict Markdown serializer (not yet enabled in editing)", () => {
  it("serializes headings and emphasis without HTML tags", () => {
    const input = "<h1>Title</h1><p>Hello <strong>world</strong> and <em>friends</em>.</p>";
    expect(htmlToMarkdownStrict(input)).toBe("# Title\n\nHello **world** and *friends*.\n");
  });

  it("serializes links and images with relative locations", () => {
    expect(htmlToMarkdownStrict('<p><a href="notes.md">Read</a> <img src="assets/photo.png" alt="Photo"></p>'))
      .toBe("[Read](notes.md) ![Photo](assets/photo.png)\n");
  });

  it("serializes nested lists with consistent indentation", () => {
    const input = "<ul><li><p>Parent</p><ul><li><p>Child</p></li></ul></li><li><p>Next</p></li></ul>";
    expect(htmlToMarkdownStrict(input)).toBe("- Parent\n  - Child\n- Next\n");
  });

  it("serializes checked and unchecked TipTap task items", () => {
    const input = '<ul data-type="taskList">' +
      '<li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>Done</p></div></li>' +
      '<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Next</p></div></li>' +
      '</ul>';
    expect(htmlToMarkdownStrict(input)).toBe("- [x] Done\n- [ ] Next\n");
  });

  it("rejects malformed or contradictory task items", () => {
    expect(() => htmlToMarkdownStrict('<ul data-type="taskList"><li data-type="taskItem"><p>Missing state</p></li></ul>'))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict('<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox" checked><span></span></label><div><p>Conflict</p></div></li></ul>'))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict('<ul data-type="taskList"><li><p>Not a task</p></li></ul>'))
      .toThrow(UnsupportedMarkdownNodeError);
  });

  it("serializes ordered lists respecting start", () => {
    expect(htmlToMarkdownStrict('<ol start="4"><li><p>Four</p></li><li><p>Five</p></li></ol>'))
      .toBe("4. Four\n5. Five\n");
  });

  it("serializes a GitHub-flavored Markdown table", () => {
    const html = "<table><thead><tr><th>Name</th><th>Age</th></tr></thead>" +
      "<tbody><tr><td>Ada</td><td>32</td></tr></tbody></table>";
    expect(htmlToMarkdownStrict(html)).toBe("| Name | Age |\n| --- | --- |\n| Ada | 32 |\n");
  });

  it("retains fenced code and language", () => {
    const ticks = String.fromCharCode(96).repeat(3);
    const input = '<pre><code class="language-ts">const n = 1;\n</code></pre>';
    expect(htmlToMarkdownStrict(input)).toBe(ticks + "ts\nconst n = 1;\n" + ticks + "\n");
  });

  it("preserves blockquotes and strikethrough", () => {
    expect(htmlToMarkdownStrict("<blockquote><p><s>Old</s> text</p></blockquote>"))
      .toBe("> ~~Old~~ text\n");
  });

  it("rejects unknown semantic nodes instead of silently deleting them", () => {
    expect(() => htmlToMarkdownStrict("<p>Before</p><video src='clip.mp4'></video>"))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict("<math><mi>x</mi></math>"))
      .toThrow(UnsupportedMarkdownNodeError);
  });

  it("rejects JavaScript, data URLs and styled spans", () => {
    expect(() => htmlToMarkdownStrict('<p><a href="javascript:alert(1)">bad</a></p>'))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict('<p><img src="data:image/png;base64,aa"></p>'))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict('<p><span style="color:red">red</span></p>'))
      .toThrow(UnsupportedMarkdownNodeError);
  });

  it("rejects merged table cells and tables without headers", () => {
    expect(() => htmlToMarkdownStrict("<table><tr><th colspan='2'>Merged</th></tr></table>"))
      .toThrow(UnsupportedMarkdownNodeError);
    expect(() => htmlToMarkdownStrict("<table><tr><td>Cell</td></tr></table>"))
      .toThrow(UnsupportedMarkdownNodeError);
  });

  it("does not mutate or write filesystem data", () => {
    const input = "<p>A simple document.</p>";
    expect(htmlToMarkdownStrict(input)).toBe("A simple document.\n");
    expect(input).toBe("<p>A simple document.</p>");
  });
});
