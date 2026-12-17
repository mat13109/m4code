import { toHtml } from "hast-util-to-html";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

const markdown = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, {
    handlers: { html: (_, node) => ({ type: "text", value: node.value }) },
  })
  .use(rehypeSanitize);

export function toPlaneHtml(body: string) {
  return toHtml(markdown.runSync(markdown.parse(body))) || "<p></p>";
}

/** Plane stores editor HTML. Keep unsupported rich content readable, but don't overwrite it on edit. */
export function fromPlaneHtml(html: string | null | undefined) {
  let editable = true;
  function render(node: DefaultTreeAdapterMap["childNode"], depth: number): string {
    if ("value" in node) {
      // The HTML serializer inserts whitespace between blocks and list items.
      if (
        !node.value.trim() &&
        node.value.includes("\n") &&
        (!node.parentNode ||
          !("tagName" in node.parentNode) ||
          ["ol", "ul", "blockquote"].includes(node.parentNode.tagName))
      )
        return "";
      return node.value;
    }
    if (!("tagName" in node)) return "";
    if (depth > 64) {
      editable = false;
      return "";
    }
    const tag = node.tagName;
    const attr = (name: string) => node.attrs.find((field) => field.name === name)?.value;
    if (attr("data-type") || attr("style")) editable = false;
    if (tag === "ul" || tag === "ol") {
      const start = Number(attr("start") ?? 1);
      return (
        node.childNodes
          .filter((child) => "tagName" in child && child.tagName === "li")
          .map((child, index) => {
            const marker = tag === "ol" ? `${start + index}. ` : "- ";
            return (
              marker +
              render(child, depth + 1)
                .trim()
                .replaceAll("\n", "\n" + " ".repeat(marker.length))
            );
          })
          .join("\n") + "\n\n"
      );
    }
    const text = node.childNodes.map((child) => render(child, depth + 1)).join("");
    switch (tag) {
      case "p":
      case "div":
        return text + "\n\n";
      case "br":
        return "  \n";
      case "strong":
      case "b":
        return `**${text}**`;
      case "i":
      case "em":
        return `*${text}*`;
      case "s":
      case "del":
        return `~~${text}~~`;
      case "a": {
        const href = attr("href");
        return href ? `[${text}](${href})` : text;
      }
      case "code":
        return node.parentNode && "tagName" in node.parentNode && node.parentNode.tagName === "pre"
          ? text
          : "`" + text + "`";
      case "pre":
        return "```\n" + text.trimEnd() + "\n```\n\n";
      case "li":
        return text;
      case "blockquote":
        return text.trim().replace(/^/gm, "> ") + "\n\n";
      case "hr":
        return "---\n\n";
      case "script":
      case "style":
        editable = false;
        return "";
      default:
        if (/^h[1-6]$/.test(tag)) return `${"#".repeat(Number(tag[1]))} ${text}\n\n`;
        editable = false;
        return tag === "img" ? attr("alt") || "[image]" : text;
    }
  }
  const body = parseFragment(html ?? "")
    .childNodes.map((node) => render(node, 0))
    .join("")
    .trim();
  return { body, editable };
}
