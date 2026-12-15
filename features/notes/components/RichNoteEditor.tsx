"use client";

import React, { useRef, useEffect, useCallback, useState } from "react";
import {
  CheckSquare,
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Heading,
  Quote,
  Minus,
  Image as ImageIcon,
  Palette,
  Highlighter,
  Undo2,
  Redo2,
  Code2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface RichNoteEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

const ALLOWED_EDITOR_TAGS = new Set([
  "a", "b", "blockquote", "br", "code", "del", "div", "em", "h1", "h2",
  "h3", "h4", "h5", "h6", "hr", "i", "img", "input", "li", "ol", "p",
  "pre", "s", "span", "strike", "strong", "u", "ul",
]);

function isSafeWebUrl(value: string): boolean {
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const BLOCK_CONTAINER_TAGS = new Set([
  "blockquote",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "li",
  "ol",
  "p",
  "pre",
  "ul",
]);

function isBlockElement(node: Node): node is HTMLElement {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as HTMLElement;
  return BLOCK_CONTAINER_TAGS.has(el.tagName.toLowerCase()) || el.classList.contains("note-check-item");
}

function hasVisibleNodeContent(el: Element): boolean {
  return Boolean(el.textContent?.replace(/\u00a0/g, " ").trim() || el.querySelector("img, hr"));
}

function createEditorParagraph(innerHtml?: string): HTMLParagraphElement {
  const p = document.createElement("p");
  if (innerHtml && innerHtml !== "<br>") {
    p.className = "my-0.5 leading-relaxed";
    p.innerHTML = innerHtml;
  } else {
    p.className = "my-0.5";
    p.innerHTML = "<br>";
  }
  return p;
}

function sanitizeEditorHtml(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;

  const cleanNode = (node: Node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) {
        if (child.nodeType !== Node.TEXT_NODE) child.remove();
        return;
      }

      const element = child as HTMLElement;
      const tag = element.tagName.toLowerCase();

      // Convert CSS white-space: pre* line breaks into <br> before styles are stripped
      if (tag !== "pre") {
        const whiteSpace = element.style?.whiteSpace?.toLowerCase() || "";
        if (whiteSpace === "pre" || whiteSpace === "pre-wrap" || whiteSpace === "pre-line") {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          const textNodes: Text[] = [];
          let current = walker.nextNode();
          while (current) {
            textNodes.push(current as Text);
            current = walker.nextNode();
          }
          textNodes.forEach((textNode) => {
            const raw = textNode.textContent || "";
            if (!/\r?\n/.test(raw)) return;
            const frag = document.createDocumentFragment();
            const parts = raw.split(/\r?\n/);
            parts.forEach((part, idx) => {
              if (part) frag.appendChild(document.createTextNode(part));
              if (idx < parts.length - 1) frag.appendChild(document.createElement("br"));
            });
            textNode.replaceWith(frag);
          });
        }
      }

      if (!ALLOWED_EDITOR_TAGS.has(tag)) {
        if (["script", "style", "iframe", "object", "embed", "svg", "math"].includes(tag)) {
          element.remove();
        } else if (tag === "tr") {
          cleanNode(element);
          const rowDiv = document.createElement("div");
          rowDiv.replaceChildren(...Array.from(element.childNodes));
          element.replaceWith(rowDiv);
        } else if (tag === "td" || tag === "th") {
          cleanNode(element);
          const hasNextCell = Boolean(element.nextElementSibling);
          const cellChildren = Array.from(element.childNodes);
          if (hasNextCell) cellChildren.push(document.createTextNode(" "));
          element.replaceWith(...cellChildren);
        } else if (["section", "article", "aside", "header", "footer", "main", "dt", "dd", "figcaption"].includes(tag)) {
          cleanNode(element);
          const wrapperDiv = document.createElement("div");
          wrapperDiv.replaceChildren(...Array.from(element.childNodes));
          element.replaceWith(wrapperDiv);
        } else {
          cleanNode(element);
          element.replaceWith(...Array.from(element.childNodes));
        }
        return;
      }

      cleanNode(element);
      Array.from(element.attributes).forEach((attribute) => {
        const name = attribute.name.toLowerCase();
        const value = attribute.value;
        const safeStyle = name === "style" && Array.from(element.style).every((property) => {
          const propertyValue = element.style.getPropertyValue(property).trim();
          return (
            ["font-size", "color", "background-color"].includes(property) &&
            !/url\s*\(|expression\s*\(|[<>]/i.test(propertyValue)
          );
        });
        const allowed =
          (name === "class" && /^(note-|text-|list-|border-|bg-|my-|pl-|rounded|flex|items-|gap-|leading-|overflow-|max-|object-|inline|w-|h-|mt-|accent-|cursor-|shrink-|opacity-|line-through|font-|p-)/.test(value)) ||
          (name === "style" && safeStyle) ||
          (name === "data-checked" && tag === "div" && /^(true|false)$/.test(value)) ||
          (name === "data-language" && tag === "pre" && /^[\w+-]{0,32}$/.test(value)) ||
          (name === "type" && tag === "input" && value === "checkbox") ||
          (name === "checked" && tag === "input") ||
          (name === "alt" && tag === "img") ||
          ((name === "src" && tag === "img") || (name === "href" && tag === "a")) && isSafeWebUrl(value);
        if (!allowed) element.removeAttribute(attribute.name);
      });

      if (tag === "input" && element.getAttribute("type") !== "checkbox") element.remove();
      if (tag === "img" && !element.hasAttribute("src")) element.remove();
    });
  };

  cleanNode(template.content);
  return template.innerHTML;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Converts Markdown string to HTML for the contenteditable area
 */
function markdownToHtml(md: string, allowRawHtml: boolean = true): string {
  if (!md) return "";

  const normalized = md.replace(/\r\n?/g, "\n");
  const sanitized = (allowRawHtml ? normalized.replace(/<span[^>]*>\s*<\/span>/gi, "") : normalized).trim();
  if (!sanitized) return "";

  if (allowRawHtml && /<(?:blockquote|div|h[1-6]|hr|li|ol|p|pre|ul)\b/i.test(sanitized)) {
    return sanitizeEditorHtml(sanitized);
  }

  // Convert fenced code blocks before normal Markdown line parsing.
  if (/```/.test(sanitized)) {
    const parts: string[] = [];
    const lines = sanitized.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const fenceMatch = lines[i].match(/^```([^\s`]*)\s*$/);
      if (fenceMatch) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        const language = fenceMatch[1] || "";
        parts.push(
          `<pre class="note-code-block" data-language="${escapeHtml(language)}"><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
        );
        continue;
      }
      const line = lines[i];
      const checkMatch = line.match(/^(\s*(?:[-*]\s*)?\[)([ xX])\]\s*(.*)$/);
      if (checkMatch) {
        const isChecked = checkMatch[2].toLowerCase() === "x";
        const text = parseInlineMdToHtml(checkMatch[3]);
        parts.push(`<div class="note-check-item flex items-start gap-2 my-1" data-checked="${isChecked}"><input type="checkbox" ${isChecked ? "checked" : ""} class="note-checkbox mt-1 w-4 h-4 rounded accent-primary cursor-pointer shrink-0" /><span class="note-check-text flex-1 leading-relaxed ${isChecked ? "line-through opacity-70" : ""}">${text || "<br>"}</span></div>`);
      } else if (/^###\s+/.test(line)) {
        parts.push(`<h3 class="text-base font-bold my-1 text-foreground">${parseInlineMdToHtml(line.slice(4)) || "<br>"}</h3>`);
      } else if (/^#{4,6}\s+/.test(line)) {
        const match = line.match(/^(#{4,6})\s+(.*)$/);
        const level = match?.[1].length || 4;
        parts.push(`<h${level} class="text-base font-bold my-1 text-foreground">${parseInlineMdToHtml(match?.[2] || "") || "<br>"}</h${level}>`);
      } else if (/^##\s+/.test(line)) {
        parts.push(`<h2 class="text-lg font-bold my-1 text-foreground">${parseInlineMdToHtml(line.slice(3)) || "<br>"}</h2>`);
      } else if (/^#\s+/.test(line)) {
        parts.push(`<h1 class="text-xl font-bold my-1 text-foreground">${parseInlineMdToHtml(line.slice(2)) || "<br>"}</h1>`);
      } else if (/^>\s*/.test(line)) {
        parts.push(`<blockquote class="border-l-4 border-primary/60 bg-muted/30 pl-3 py-1 my-1.5 rounded-r text-muted-foreground italic">${parseInlineMdToHtml(line.replace(/^>\s*/, "")) || "<br>"}</blockquote>`);
      } else if (/^(\s*[-*_]\s*){3,}$/.test(line)) {
        parts.push(`<hr class="border-t border-border/70 my-2" />`);
      } else if (/^([ \t]*)(?:[-*•]\s+|\d+[.)]\s+)/.test(line)) {
        const list = parseListAt(lines, i);
        parts.push(list.html);
        i = list.nextIndex - 1;
      } else if (line.trim()) {
        parts.push(`<p class="my-0.5 leading-relaxed">${parseInlineMdToHtml(line)}</p>`);
      } else {
        parts.push(`<p class="my-0.5"><br></p>`);
      }
    }

    return parts.join("");
  }

  const lines = sanitized.split("\n");
  const htmlParts: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Checklist item: - [ ] text or - [x] text
    const checkMatch = line.match(/^(\s*(?:[-*]\s*)?\[)([ xX])\]\s*(.*)$/);
    if (checkMatch) {
      const isChecked = checkMatch[2].toLowerCase() === "x";
      const text = parseInlineMdToHtml(checkMatch[3]);
      htmlParts.push(
        `<div class="note-check-item flex items-start gap-2 my-1" data-checked="${isChecked}">` +
          `<input type="checkbox" ${isChecked ? "checked" : ""} class="note-checkbox mt-1 w-4 h-4 rounded accent-primary cursor-pointer shrink-0" />` +
          `<span class="note-check-text flex-1 leading-relaxed ${isChecked ? "line-through opacity-70" : ""}">${text || "<br>"}</span>` +
        `</div>`,
      );
      continue;
    }

    // Heading: ###, ##, #
    const h3Match = line.match(/^###\s+(.*)$/);
    if (h3Match) {
      htmlParts.push(
        `<h3 class="text-base font-bold my-1 text-foreground">${parseInlineMdToHtml(h3Match[1]) || "<br>"}</h3>`,
      );
      continue;
    }
    const h4to6Match = line.match(/^(#{4,6})\s+(.*)$/);
    if (h4to6Match) {
      const level = h4to6Match[1].length;
      htmlParts.push(`<h${level} class="text-base font-bold my-1 text-foreground">${parseInlineMdToHtml(h4to6Match[2]) || "<br>"}</h${level}>`);
      continue;
    }
    const h2Match = line.match(/^##\s+(.*)$/);
    if (h2Match) {
      htmlParts.push(
        `<h2 class="text-lg font-bold my-1 text-foreground">${parseInlineMdToHtml(h2Match[1]) || "<br>"}</h2>`,
      );
      continue;
    }
    const h1Match = line.match(/^#\s+(.*)$/);
    if (h1Match) {
      htmlParts.push(
        `<h1 class="text-xl font-bold my-1 text-foreground">${parseInlineMdToHtml(h1Match[1]) || "<br>"}</h1>`,
      );
      continue;
    }

    // Blockquote: > text
    const quoteMatch = line.match(/^>\s*(.*)$/);
    if (quoteMatch) {
      htmlParts.push(
        `<blockquote class="border-l-4 border-primary/60 bg-muted/30 pl-3 py-1 my-1.5 rounded-r text-muted-foreground italic">${parseInlineMdToHtml(quoteMatch[1]) || "<br>"}</blockquote>`,
      );
      continue;
    }

    // Divider: --- or *** or ___
    if (/^(\s*[-*_]\s*){3,}$/.test(line)) {
      htmlParts.push(`<hr class="border-t border-border/70 my-2" />`);
      continue;
    }

    if (/^([ \t]*)(?:[-*•]\s+|\d+[.)]\s+)/.test(line)) {
      const list = parseListAt(lines, i);
      htmlParts.push(list.html);
      i = list.nextIndex - 1;
      continue;
    }

    // Empty line or line containing only empty HTML tags
    const lineVisibleText = line.replace(/<[^>]+>/g, "").trim();
    if (!lineVisibleText && !/<img\b/i.test(line)) {
      htmlParts.push(`<p class="my-0.5"><br></p>`);
      continue;
    }

    // Regular paragraph
    htmlParts.push(`<p class="my-0.5 leading-relaxed">${parseInlineMdToHtml(line)}</p>`);
  }

  return htmlParts.join("");
}

function parseInlineMdToHtml(text: string): string {
  if (!text) return "";
  const inlineHtml: string[] = [];
  const inlineTokenized = text.replace(
    /<(span|strong|b|em|i|del|s|strike|code|a)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (fragment) => {
      const token = `NOTEHTML${inlineHtml.length}TOKEN`;
      inlineHtml.push(sanitizeEditorHtml(fragment));
      return token;
    },
  );
  const imageTokens: string[] = [];
  const linkTokens: string[] = [];
  const codeTokens: string[] = [];
  let out = escapeHtml(inlineTokenized).replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_match, alt: string, url: string) => {
    const safeUrl = url.replace(/&amp;/g, "&");
    if (!isSafeWebUrl(safeUrl)) return escapeHtml(_match);
    const token = `NOTEIMAGE${imageTokens.length}TOKEN`;
    imageTokens.push(
      `<img src="${escapeHtml(safeUrl)}" alt="${alt}" class="rounded max-h-56 object-contain border border-border/50 my-1 inline-block" />`,
    );
    return token;
  });
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label: string, escapedUrl: string) => {
    const url = escapedUrl.replace(/&amp;/g, "&");
    if (!isSafeWebUrl(url)) return match;
    const token = `NOTELINK${linkTokens.length}TOKEN`;
    linkTokens.push(`<a href="${escapeHtml(url)}">${label}</a>`);
    return token;
  });
  out = out.replace(/`([^`]+)`/g, (_match, code: string) => {
    const token = `NOTECODE${codeTokens.length}TOKEN`;
    codeTokens.push(`<code>${code}</code>`);
    return token;
  });
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/__(.+?)__/g, "<strong>$1</strong>");
  out = out.replace(/~~(.+?)~~/g, "<del>$1</del>");
  out = out.replace(/\*([^*]+?)\*/g, "<em>$1</em>");
  imageTokens.forEach((image, index) => {
    out = out.replace(`NOTEIMAGE${index}TOKEN`, image);
  });
  linkTokens.forEach((link, index) => {
    out = out.replace(`NOTELINK${index}TOKEN`, link);
  });
  codeTokens.forEach((code, index) => {
    out = out.replace(`NOTECODE${index}TOKEN`, code);
  });
  inlineHtml.forEach((fragment, index) => {
    out = out.replace(`NOTEHTML${index}TOKEN`, fragment);
  });
  return out;
}

function parseListAt(lines: string[], start: number): { html: string; nextIndex: number } {
  const first = lines[start].match(/^([ \t]*)(?:[-*•]\s+|(\d+)[.)]\s+)(.*)$/);
  if (!first) return { html: "", nextIndex: start };

  const indentation = (first[1] || "").replace(/\t/g, "  ").length;
  const ordered = Boolean(first[2]);
  const tag = ordered ? "ol" : "ul";
  const className = ordered ? "list-decimal pl-5 my-0.5" : "list-disc pl-5 my-0.5";
  const parsedStart = Number(first[2]);
  const startNumber = Number.isSafeInteger(parsedStart) && parsedStart > 0 ? parsedStart : 1;
  const startAttribute = ordered && startNumber > 1 ? ` start="${startNumber}"` : "";
  const items: string[] = [];
  let index = start;

  while (index < lines.length) {
    const match = lines[index].match(/^([ \t]*)(?:[-*•]\s+|(\d+)[.)]\s+)(.*)$/);
    if (!match) break;
    const currentIndent = (match[1] || "").replace(/\t/g, "  ").length;
    if (currentIndent < indentation || (currentIndent === indentation && Boolean(match[2]) !== ordered)) break;
    if (currentIndent > indentation) {
      if (!items.length) break;
      const nested = parseListAt(lines, index);
      if (nested.nextIndex === index) break;
      items[items.length - 1] = items[items.length - 1].replace(/<\/li>$/, `${nested.html}</li>`);
      index = nested.nextIndex;
      continue;
    }

    items.push(`<li>${parseInlineMdToHtml(match[3]) || "<br>"}</li>`);
    index++;
    while (index < lines.length) {
      const next = lines[index].match(/^([ \t]*)(?:[-*•]\s+|(\d+)[.)]\s+)(.*)$/);
      if (!next || (next[1] || "").replace(/\t/g, "  ").length <= indentation) break;
      const nested = parseListAt(lines, index);
      if (nested.nextIndex === index) break;
      items[items.length - 1] = items[items.length - 1].replace(/<\/li>$/, `${nested.html}</li>`);
      index = nested.nextIndex;
    }
  }

  return {
    html: `<${tag} class="${className}"${startAttribute}>${items.join("")}</${tag}>`,
    nextIndex: index,
  };
}

/**
 * Converts editor HTML back to standardized Markdown string
 */
function htmlToMarkdown(html: string): string {
  if (!html) return "";
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = html;

  // Pre-clean: strip empty spans or spans with only whitespace/breaks before processing
  const emptySpans = tempDiv.querySelectorAll("span");
  emptySpans.forEach((s) => {
    if (!s.textContent?.trim() && !s.querySelector("img")) {
      s.remove();
    }
  });

  const lines: string[] = [];

  function processNode(node: Node): string | undefined {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent || "";
      if (/^[\r\n\t ]*$/.test(raw)) return undefined;
      return raw.replace(/\r?\n+/g, " ").trim();
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const el = node as HTMLElement;
    const tagName = el.tagName.toLowerCase();

    // Checklist item
    if (el.classList.contains("note-check-item") || el.getAttribute("data-checked") !== null) {
      const checkbox = el.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
      const dataChecked = el.getAttribute("data-checked");
      const isChecked = dataChecked !== null ? dataChecked === "true" : (checkbox ? (checkbox.checked || checkbox.hasAttribute("checked")) : false);
      const textSpan = el.querySelector(".note-check-text") || el;
      const text = processInline(textSpan);
      return `${isChecked ? "- [x]" : "- [ ]"} ${text.trim()}`;
    }

    // Headings
    if (tagName === "h1") return `# ${processInline(el).trim()}`;
    if (tagName === "h2") return `## ${processInline(el).trim()}`;
    if (tagName === "h3") return `### ${processInline(el).trim()}`;
    if (tagName === "h4") return `#### ${processInline(el).trim()}`;
    if (tagName === "h5") return `##### ${processInline(el).trim()}`;
    if (tagName === "h6") return `###### ${processInline(el).trim()}`;

    // Blockquote
    if (tagName === "blockquote") {
      return `> ${processInline(el).trim()}`;
    }

    // Fenced code block
    if (tagName === "pre") {
      const code = el.querySelector("code") || el;
      const text = code.textContent || "";
      const language = (el.getAttribute("data-language") || "").replace(/[^\w+-]/g, "");
      return `\`\`\`${language}\n${text.replace(/\n$/, "")}\n\`\`\``;
    }

    // Divider
    if (tagName === "hr") {
      return "---";
    }

    // Numbered Lists
    if (tagName === "ol") {
      processList(el as HTMLOListElement, 0);
      return undefined;
    }

    // Bullet Lists
    if (tagName === "ul") {
      processList(el as HTMLUListElement, 0);
      return undefined;
    }
    if (tagName === "li") {
      return `• ${processInline(el).trim()}`;
    }

    // Paragraph or generic block — recurse if it wraps nested block elements
    if (tagName === "p" || tagName === "div") {
      if (Array.from(el.children).some((child) => isBlockElement(child))) {
        collectBlockLines(el);
        return undefined;
      }
      return processInline(el).trim();
    }

    return processInline(el);
  }

  function collectBlockLines(container: Node) {
    let inlineBuffer = "";
    const flushInline = () => {
      const trimmed = inlineBuffer.trim();
      if (trimmed) lines.push(trimmed);
      inlineBuffer = "";
    };

    container.childNodes.forEach((child) => {
      if (isBlockElement(child)) {
        flushInline();
        const line = processNode(child);
        if (line !== undefined) lines.push(line);
      } else if (child.nodeType === Node.TEXT_NODE) {
        inlineBuffer += (child.textContent || "").replace(/\r?\n+/g, " ");
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const childEl = child as HTMLElement;
        if (childEl.tagName.toLowerCase() === "br") {
          inlineBuffer += "\n";
        } else {
          inlineBuffer += processInline(childEl);
        }
      }
    });
    flushInline();
  }

  function processList(list: HTMLOListElement | HTMLUListElement, depth: number) {
    const parsedStart = Number(list.getAttribute("start"));
    let number = Number.isSafeInteger(parsedStart) && parsedStart > 0 ? parsedStart : 1;
    Array.from(list.children).forEach((item) => {
      if (item.tagName.toLowerCase() !== "li") return;
      const li = item as HTMLLIElement;
      const ownNumber = Number(li.getAttribute("value"));
      if (list.tagName.toLowerCase() === "ol" && Number.isSafeInteger(ownNumber) && ownNumber > 0) number = ownNumber;
      const marker = list.tagName.toLowerCase() === "ol" ? `${number++}.` : "•";
      lines.push(`${"  ".repeat(depth)}${marker} ${processInline(li).trim()}`);

      Array.from(li.querySelectorAll("ul, ol"))
        .filter((nested) => nested.closest("li") === li)
        .forEach((nested) => processList(nested as HTMLOListElement | HTMLUListElement, depth + 1));
    });
  }

  function processInline(el: Element): string {
    let result = "";
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        result += (child.textContent || "").replace(/\r?\n+/g, " ");
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const childEl = child as HTMLElement;
        const tag = childEl.tagName.toLowerCase();

        // Skip input checkbox from inline text
        if (tag === "input" && (childEl as HTMLInputElement).type === "checkbox") {
          return;
        }

        // Image tag -> markdown ![alt](src)
        if (tag === "img") {
          const img = childEl as HTMLImageElement;
          const src = img.getAttribute("src") || "";
          const alt = img.getAttribute("alt") || "";
          if (src && isSafeWebUrl(src)) {
            result += `![${alt}](${src})`;
          }
          return;
        }

        if (tag === "ul" || tag === "ol") return;

        if (tag === "a") {
          const href = childEl.getAttribute("href") || "";
          const inner = processInline(childEl);
          result += isSafeWebUrl(href) && inner.trim() ? `[${inner}](${href})` : inner;
          return;
        }

        // Span with styles: font-size, color, background-color
        if (tag === "span" && childEl.style) {
          const styleRules: string[] = [];
          // Skip redundant font-size:16px (16px is default body size)
          if (childEl.style.fontSize && childEl.style.fontSize !== "16px") {
            styleRules.push(`font-size:${childEl.style.fontSize}`);
          }
          if (childEl.style.color) styleRules.push(`color:${childEl.style.color}`);
          if (childEl.style.backgroundColor) styleRules.push(`background-color:${childEl.style.backgroundColor}`);

          const inner = processInline(childEl);
          // Never output a span if inner content is empty or contains no visible text/image
          const hasVisibleContent = inner.replace(/<[^>]+>/g, "").trim().length > 0 || /<img\b/i.test(inner);
          if (styleRules.length > 0 && hasVisibleContent) {
            result += `<span style="${styleRules.join(";")}">${inner}</span>`;
            return;
          } else {
            result += inner;
            return;
          }
        }

        // Mark tag (highlight)
        if (tag === "mark") {
          const inner = processInline(childEl);
          if (inner && inner.trim()) {
            result += `<span style="background-color:#fef08a">${inner}</span>`;
          }
          return;
        }

        if (tag === "code") {
          const inner = processInline(childEl);
          result += inner ? `\`${inner}\`` : "";
        } else if (tag === "strong" || tag === "b") {
          const inner = processInline(childEl);
          result += inner && inner.trim() ? `**${inner}**` : inner;
        } else if (tag === "em" || tag === "i") {
          const inner = processInline(childEl);
          result += inner && inner.trim() ? `*${inner}*` : inner;
        } else if (tag === "del" || tag === "s" || tag === "strike") {
          const inner = processInline(childEl);
          result += inner && inner.trim() ? `~~${inner}~~` : inner;
        } else if (tag === "br") {
          result += "\n";
        } else {
          result += processInline(childEl);
        }
      }
    });
    return result;
  }

  collectBlockLines(tempDiv);

  let finalMd = lines.join("\n").trim();
  // Strip any empty spans that might remain
  finalMd = finalMd.replace(/<span[^>]*>\s*<\/span>/gi, "");
  // Collapse excessive empty newlines (max 2)
  finalMd = finalMd.replace(/\n{3,}/g, "\n\n");
  return finalMd;
}

const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32];

function placeCaretAtEnd(el: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  if (!el.textContent || el.textContent.trim().length === 0) {
    range.collapse(true);
  } else {
    range.collapse(false);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

function placeCaretAtStart(el: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function splitEditableContent(container: HTMLElement, range: Range): DocumentFragment | null {
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null;

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(container);
  beforeRange.setEnd(range.startContainer, range.startOffset);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(container);
  afterRange.setStart(range.endContainer, range.endOffset);

  const before = beforeRange.cloneContents();
  const after = afterRange.cloneContents();
  container.replaceChildren(...Array.from(before.childNodes));
  if (!container.hasChildNodes()) container.appendChild(document.createElement("br"));
  if (!after.hasChildNodes()) after.appendChild(document.createElement("br"));
  return after;
}

function createChecklistItem(contentHtml: string, isChecked: boolean = false): HTMLElement {
  const checkItem = document.createElement("div");
  checkItem.className = "note-check-item flex items-start gap-2 my-1";
  checkItem.setAttribute("data-checked", isChecked ? "true" : "false");

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = isChecked;
  if (isChecked) {
    checkbox.setAttribute("checked", "checked");
  } else {
    checkbox.removeAttribute("checked");
  }
  checkbox.className = "note-checkbox mt-1 w-4 h-4 rounded accent-primary cursor-pointer shrink-0";

  const textSpan = document.createElement("span");
  textSpan.className = `note-check-text flex-1 leading-relaxed ${isChecked ? "line-through opacity-70" : ""}`;
  textSpan.innerHTML = contentHtml.replace(/<input[^>]*>/gi, "").trim() || "<br>";

  checkItem.appendChild(checkbox);
  checkItem.appendChild(textSpan);
  return checkItem;
}

export default function RichNoteEditor({
  value,
  onChange,
  disabled = false,
  className,
  placeholder = "เขียนบันทึกของคุณที่นี่...",
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastMarkdownRef = useRef<string>(value);
  const [fontSize, setFontSize] = useState<number>(16);

  // Undo / Redo history state
  const historyRef = useRef<string[]>([value || ""]);
  const historyIndexRef = useRef<number>(0);
  const isUndoRedoActionRef = useRef<boolean>(false);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  // Custom Color inputs state
  const [textColorInput, setTextColorInput] = useState<string>("#ef4444");
  const [bgColorInput, setBgColorInput] = useState<string>("#fef08a");

  // Color picker modal state
  const [openPicker, setOpenPicker] = useState<"text" | "bg" | null>(null);

  // Close picker when clicking outside
  useEffect(() => {
    if (!openPicker) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      const modal = document.getElementById("color-picker-modal");
      if (modal && !modal.contains(target)) {
        setOpenPicker(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openPicker]);

  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    strikethrough: false,
    heading: false,
    list: false,
    orderedList: false,
    checklist: false,
    quote: false,
  });

  const updateUndoRedoAvailability = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  // Sync external value changes into editor without resetting caret while typing
  useEffect(() => {
    if (!editorRef.current) return;
    const currentMd = htmlToMarkdown(editorRef.current.innerHTML);
    if (value !== currentMd && value !== lastMarkdownRef.current) {
      editorRef.current.innerHTML = markdownToHtml(value);
      lastMarkdownRef.current = value;
      if (!isUndoRedoActionRef.current) {
        historyRef.current = [value];
        historyIndexRef.current = 0;
        updateUndoRedoAvailability();
      }
    }
  }, [value, updateUndoRedoAvailability]);

  // Initial load
  useEffect(() => {
    if (editorRef.current && !editorRef.current.innerHTML) {
      editorRef.current.innerHTML = markdownToHtml(value);
      lastMarkdownRef.current = value;
      historyRef.current = [value || ""];
      historyIndexRef.current = 0;
      updateUndoRedoAvailability();
    }
  }, [value, updateUndoRedoAvailability]);

  const triggerChange = useCallback((skipHistory = false) => {
    if (!editorRef.current) return;
    const md = htmlToMarkdown(editorRef.current.innerHTML);
    lastMarkdownRef.current = md;

    if (!skipHistory && !isUndoRedoActionRef.current) {
      const currentHist = historyRef.current.slice(0, historyIndexRef.current + 1);
      if (currentHist[currentHist.length - 1] !== md) {
        currentHist.push(md);
        // limit history to 50 steps
        if (currentHist.length > 50) currentHist.shift();
        historyRef.current = currentHist;
        historyIndexRef.current = currentHist.length - 1;
        updateUndoRedoAvailability();
      }
    }

    onChange(md);
  }, [onChange, updateUndoRedoAvailability]);

  // Undo implementation
  const handleUndo = useCallback(() => {
    if (disabled || historyIndexRef.current <= 0) return;
    isUndoRedoActionRef.current = true;
    historyIndexRef.current -= 1;
    const prevMd = historyRef.current[historyIndexRef.current] || "";
    if (editorRef.current) {
      editorRef.current.innerHTML = markdownToHtml(prevMd);
      lastMarkdownRef.current = prevMd;
      onChange(prevMd);
    }
    updateUndoRedoAvailability();
    setTimeout(() => {
      isUndoRedoActionRef.current = false;
      if (editorRef.current) {
        editorRef.current.focus();
        placeCaretAtEnd(editorRef.current);
      }
    }, 0);
  }, [disabled, onChange, updateUndoRedoAvailability]);

  // Redo implementation
  const handleRedo = useCallback(() => {
    if (disabled || historyIndexRef.current >= historyRef.current.length - 1) return;
    isUndoRedoActionRef.current = true;
    historyIndexRef.current += 1;
    const nextMd = historyRef.current[historyIndexRef.current] || "";
    if (editorRef.current) {
      editorRef.current.innerHTML = markdownToHtml(nextMd);
      lastMarkdownRef.current = nextMd;
      onChange(nextMd);
    }
    updateUndoRedoAvailability();
    setTimeout(() => {
      isUndoRedoActionRef.current = false;
      if (editorRef.current) {
        editorRef.current.focus();
        placeCaretAtEnd(editorRef.current);
      }
    }, 0);
  }, [disabled, onChange, updateUndoRedoAvailability]);

  // Update active formats & font size from selection
  const updateActiveFormats = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    let node: Node | null = selection.getRangeAt(0).commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!node || !editor.contains(node)) return;

    const el = node as HTMLElement;
    const isBold =
      typeof document !== "undefined" && document.queryCommandState
        ? document.queryCommandState("bold")
        : false;
    const isItalic =
      typeof document !== "undefined" && document.queryCommandState
        ? document.queryCommandState("italic")
        : false;
    const isStrike =
      typeof document !== "undefined" && document.queryCommandState
        ? document.queryCommandState("strikeThrough")
        : false;
    const isHeading = Boolean(el.closest("h1, h2, h3, h4, h5, h6"));
    const isUl = Boolean(el.closest("ul"));
    const isOl = Boolean(el.closest("ol"));
    const isChecklist = Boolean(el.closest(".note-check-item"));
    const isQuote = Boolean(el.closest("blockquote"));

    setActiveFormats({
      bold: isBold,
      italic: isItalic,
      strikethrough: isStrike,
      heading: isHeading,
      list: isUl && !isChecklist,
      orderedList: isOl,
      checklist: isChecklist,
      quote: isQuote,
    });

    const parentSpan = el.closest("span[style*='font-size']");
    if (parentSpan && parentSpan instanceof HTMLElement) {
      const parsed = parseInt(parentSpan.style.fontSize, 10);
      if (parsed && !isNaN(parsed)) {
        setFontSize(parsed);
      }
    } else {
      const computed = window.getComputedStyle(el).fontSize;
      const parsed = parseInt(computed, 10);
      if (parsed && !isNaN(parsed)) {
        setFontSize(parsed);
      }
    }
  }, []);

  useEffect(() => {
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      let node: Node | null = selection.getRangeAt(0).commonAncestorContainer;
      if (node && editorRef.current?.contains(node)) {
        updateActiveFormats();
      }
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [updateActiveFormats]);

  const applyInlineStyle = (styleKey: "color" | "backgroundColor" | "fontSize", styleValue: string) => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    // Helper to unwrap span if it has no styles left
    const cleanupSpan = (s: HTMLElement) => {
      if (!s.getAttribute("style") || !s.style.cssText.trim()) {
        s.replaceWith(...Array.from(s.childNodes));
      }
    };

    // 1. Collapsed selection (Caret only, no text highlighted)
    if (range.collapsed) {
      let node: Node | null = range.commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
      const existingSpan = (node as HTMLElement)?.closest("span[style]");

      if (existingSpan && existingSpan instanceof HTMLElement && editor.contains(existingSpan)) {
        if (styleKey === "fontSize" && styleValue === "16px") {
          existingSpan.style.removeProperty("font-size");
          cleanupSpan(existingSpan);
        } else {
          (existingSpan.style as any)[styleKey] = styleValue;
        }
        triggerChange();
        return;
      }

      // If caret is inside a block with text, style the current block so user doesn't have to manually highlight
      const currentBlock = (node as HTMLElement)?.closest("p, h1, h2, h3, h4, h5, h6, blockquote, li, .note-check-text");
      if (currentBlock && editor.contains(currentBlock) && currentBlock.textContent?.trim()) {
        if (currentBlock.children.length === 1 && currentBlock.firstElementChild?.tagName === "SPAN") {
          const s = currentBlock.firstElementChild as HTMLElement;
          if (styleKey === "fontSize" && styleValue === "16px") {
            s.style.removeProperty("font-size");
            cleanupSpan(s);
          } else {
            (s.style as any)[styleKey] = styleValue;
          }
        } else {
          const cssProp = styleKey === "fontSize" ? "font-size" : styleKey === "backgroundColor" ? "background-color" : "color";
          const innerSpans = currentBlock.querySelectorAll(`span[style*='${cssProp}']`);
          innerSpans.forEach((s) => {
            (s as HTMLElement).style.removeProperty(cssProp);
            cleanupSpan(s as HTMLElement);
          });

          if (!(styleKey === "fontSize" && styleValue === "16px")) {
            const span = document.createElement("span");
            (span.style as any)[styleKey] = styleValue;
            while (currentBlock.firstChild) {
              span.appendChild(currentBlock.firstChild);
            }
            currentBlock.appendChild(span);
          }
        }
        triggerChange();
        return;
      }

      // Empty block: don't insert empty spans
      return;
    }

    // 2. Active selection (!range.collapsed)
    const cloned = range.cloneContents();
    const containsBlocks = cloned.querySelector("p, div, h1, h2, h3, h4, h5, h6, li, blockquote") !== null;

    if (containsBlocks) {
      // MULTI-BLOCK SELECTION ("คลุมทั้งหมด" / Select All)
      const allBlocks = Array.from(
        editor.querySelectorAll("p, h1, h2, h3, h4, h5, h6, blockquote, li, .note-check-text")
      );
      const selectedBlocks = allBlocks.filter((b) => selection.containsNode(b, true));

      const cssProp = styleKey === "fontSize" ? "font-size" : styleKey === "backgroundColor" ? "background-color" : "color";

      selectedBlocks.forEach((block) => {
        // If block is empty, strip any ghost spans inside it
        if (!block.textContent?.trim() && !block.querySelector("img")) {
          const emptySpans = block.querySelectorAll("span");
          emptySpans.forEach((s) => s.remove());
          if (!block.innerHTML.trim()) block.innerHTML = "<br>";
          return;
        }

        // Reverting to default 16px font-size
        if (styleKey === "fontSize" && styleValue === "16px") {
          const innerSpans = block.querySelectorAll("span[style*='font-size']");
          innerSpans.forEach((s) => {
            (s as HTMLElement).style.removeProperty("font-size");
            cleanupSpan(s as HTMLElement);
          });
          if (block.children.length === 1 && block.firstElementChild?.tagName === "SPAN") {
            const s = block.firstElementChild as HTMLElement;
            s.style.removeProperty("font-size");
            cleanupSpan(s);
          }
          return;
        }

        // Block already has a single top-level span wrapper
        if (block.children.length === 1 && block.firstElementChild?.tagName === "SPAN") {
          const s = block.firstElementChild as HTMLElement;
          (s.style as any)[styleKey] = styleValue;
        } else {
          // Remove existing nested conflicting styles
          const innerSpans = block.querySelectorAll(`span[style*='${cssProp}']`);
          innerSpans.forEach((s) => {
            (s as HTMLElement).style.removeProperty(cssProp);
            cleanupSpan(s as HTMLElement);
          });

          const span = document.createElement("span");
          (span.style as any)[styleKey] = styleValue;
          while (block.firstChild) {
            span.appendChild(block.firstChild);
          }
          block.appendChild(span);
        }
      });

      // Keep selection across blocks
      if (selectedBlocks.length > 0) {
        try {
          const newRange = document.createRange();
          newRange.setStartBefore(selectedBlocks[0]);
          newRange.setEndAfter(selectedBlocks[selectedBlocks.length - 1]);
          selection.removeAllRanges();
          selection.addRange(newRange);
        } catch {
          // ignore selection errors
        }
      }
    } else {
      // SINGLE-BLOCK INLINE SELECTION
      let commonParent: Node | null = range.commonAncestorContainer;
      if (commonParent.nodeType === Node.TEXT_NODE) commonParent = commonParent.parentNode;
      const parentSpan = (commonParent as HTMLElement)?.closest("span[style]");

      if (
        parentSpan &&
        parentSpan instanceof HTMLElement &&
        editor.contains(parentSpan) &&
        parentSpan.textContent?.trim() === range.toString().trim()
      ) {
        if (styleKey === "fontSize" && styleValue === "16px") {
          parentSpan.style.removeProperty("font-size");
          cleanupSpan(parentSpan);
        } else {
          (parentSpan.style as any)[styleKey] = styleValue;
        }
      } else {
        if (styleKey === "fontSize" && styleValue === "16px") {
          if (parentSpan && parentSpan instanceof HTMLElement && editor.contains(parentSpan)) {
            parentSpan.style.removeProperty("font-size");
            cleanupSpan(parentSpan);
          }
        } else {
          const span = document.createElement("span");
          (span.style as any)[styleKey] = styleValue;
          try {
            const contents = range.extractContents();
            span.appendChild(contents);
            range.insertNode(span);

            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.removeAllRanges();
            selection.addRange(newRange);
          } catch (err) {
            console.error("Apply inline style failed:", err);
          }
        }
      }
    }

    triggerChange();
  };

  const applyFontSize = (sizePx: number) => {
    applyInlineStyle("fontSize", `${sizePx}px`);
  };

  const handleDecreaseFontSize = () => {
    if (disabled) return;
    const currentIndex = FONT_SIZES.findIndex((s) => s >= fontSize);
    const newIndex = Math.max(0, (currentIndex === -1 ? 2 : currentIndex) - 1);
    const newSize = FONT_SIZES[newIndex];
    setFontSize(newSize);
    applyFontSize(newSize);
  };

  const handleIncreaseFontSize = () => {
    if (disabled) return;
    const currentIndex = FONT_SIZES.findIndex((s) => s >= fontSize);
    const newIndex = Math.min(
      FONT_SIZES.length - 1,
      (currentIndex === -1 ? 2 : currentIndex) + 1,
    );
    const newSize = FONT_SIZES[newIndex];
    setFontSize(newSize);
    applyFontSize(newSize);
  };

  // Toggle Bold
  const handleToggleBold = () => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand("bold", false);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Italic
  const handleToggleItalic = () => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand("italic", false);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Strikethrough
  const handleToggleStrikethrough = () => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand("strikeThrough", false);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Ordered List (1. 2. 3.)
  const handleToggleOrderedList = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!editor.contains(node)) return;

    // Convert an existing bullet list instead of accidentally toggling its item out.
    const activeLi = (node as HTMLElement)?.closest("li") as HTMLElement | null;
    const activeList = activeLi?.parentElement;
    if (activeLi && editor.contains(activeLi) && activeList?.tagName.toLowerCase() === "ul") {
      const orderedList = document.createElement("ol");
      orderedList.className = "list-decimal pl-5 my-0.5";
      while (activeList.firstChild) orderedList.appendChild(activeList.firstChild);
      activeList.replaceWith(orderedList);
      placeCaretAtEnd(activeLi);
      updateActiveFormats();
      triggerChange();
      return;
    }

    // Check if inside ol > li
    const olLi = (node as HTMLElement)?.closest("ol > li") as HTMLElement | null;
    if (olLi && editor.contains(olLi)) {
      // Toggle OFF: convert back to paragraph
      const p = document.createElement("p");
      p.className = "my-0.5 leading-relaxed";
      p.innerHTML = olLi.innerHTML || "<br>";

      const parentList = olLi.parentElement;
      if (parentList) {
        const lis = Array.from(parentList.children);
        const liIndex = lis.indexOf(olLi);
        const afterLis = lis.slice(liIndex + 1);

        olLi.remove();

        if (afterLis.length > 0) {
          const newOl = document.createElement("ol");
          newOl.className = parentList.className;
          afterLis.forEach((item) => newOl.appendChild(item));
          parentList.after(newOl);
          parentList.after(p);
        } else {
          parentList.after(p);
        }

        if (parentList.children.length === 0) {
          parentList.remove();
        }
      } else {
        olLi.replaceWith(p);
      }

      placeCaretAtEnd(p);
      updateActiveFormats();
      triggerChange();
      return;
    }

    // Toggle ON: convert current block into <ol><li>...</li></ol>
    let block: HTMLElement | null = node as HTMLElement;
    const checkItem = block.closest(".note-check-item") as HTMLElement | null;
    const heading = block.closest("h1, h2, h3, h4, h5, h6") as HTMLElement | null;
    const ulLi = block.closest("ul > li") as HTMLElement | null;

    const newLi = document.createElement("li");

    if (ulLi && editor.contains(ulLi)) {
      newLi.innerHTML = ulLi.innerHTML || "<br>";
      const parentUl = ulLi.parentElement;
      const ol = document.createElement("ol");
      ol.className = "list-decimal pl-5 my-0.5";
      ol.appendChild(newLi);
      if (parentUl && parentUl.children.length === 1) {
        parentUl.replaceWith(ol);
      } else if (parentUl) {
        ulLi.remove();
        parentUl.after(ol);
      }
    } else if (checkItem && editor.contains(checkItem)) {
      const textSpan = checkItem.querySelector(".note-check-text") || checkItem;
      newLi.innerHTML = textSpan.innerHTML.replace(/<input[^>]*>/gi, "").trim() || "<br>";
      const ol = document.createElement("ol");
      ol.className = "list-decimal pl-5 my-0.5";
      ol.appendChild(newLi);
      checkItem.replaceWith(ol);
    } else if (heading && editor.contains(heading)) {
      newLi.innerHTML = heading.innerHTML || "<br>";
      const ol = document.createElement("ol");
      ol.className = "list-decimal pl-5 my-0.5";
      ol.appendChild(newLi);
      heading.replaceWith(ol);
    } else {
      while (block && block.parentElement && block.parentElement !== editor) {
        block = block.parentElement;
      }
      if (block && editor.contains(block)) {
        newLi.innerHTML = block.innerHTML || "<br>";
        const ol = document.createElement("ol");
        ol.className = "list-decimal pl-5 my-0.5";
        ol.appendChild(newLi);
        block.replaceWith(ol);
      } else {
        newLi.innerHTML = "<br>";
        const ol = document.createElement("ol");
        ol.className = "list-decimal pl-5 my-0.5";
        ol.appendChild(newLi);
        editor.appendChild(ol);
      }
    }

    placeCaretAtEnd(newLi);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Blockquote
  const handleToggleQuote = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!editor.contains(node)) return;

    const quote = (node as HTMLElement)?.closest("blockquote") as HTMLElement | null;
    if (quote && editor.contains(quote)) {
      // Toggle OFF: convert back to paragraph
      const p = document.createElement("p");
      p.className = "my-0.5 leading-relaxed";
      p.innerHTML = quote.innerHTML || "<br>";
      quote.replaceWith(p);
      placeCaretAtEnd(p);
      updateActiveFormats();
      triggerChange();
      return;
    }

    // Toggle ON: convert block to blockquote
    let block: HTMLElement | null = node as HTMLElement;
    while (block && block.parentElement && block.parentElement !== editor) {
      block = block.parentElement;
    }

    const bq = document.createElement("blockquote");
    bq.className = "border-l-4 border-primary/60 bg-muted/30 pl-3 py-1 my-1.5 rounded-r text-muted-foreground italic";

    if (block && editor.contains(block)) {
      bq.innerHTML = block.innerHTML || "<br>";
      block.replaceWith(bq);
    } else {
      bq.innerHTML = "<br>";
      editor.appendChild(bq);
    }

    placeCaretAtEnd(bq);
    updateActiveFormats();
    triggerChange();
  };

  // Insert Horizontal Rule / Divider
  const handleInsertDivider = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const hr = document.createElement("hr");
    hr.className = "border-t border-border/70 my-2";
    const p = document.createElement("p");
    p.className = "my-0.5 leading-relaxed";
    p.innerHTML = "<br>";

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;

    let block: HTMLElement | null = node as HTMLElement;
    while (block && block.parentElement && block.parentElement !== editor) {
      block = block.parentElement;
    }

    if (block && editor.contains(block)) {
      block.after(p);
      block.after(hr);
    } else {
      editor.appendChild(hr);
      editor.appendChild(p);
    }

    placeCaretAtEnd(p);
    updateActiveFormats();
    triggerChange();
  };

  // Insert a fenced code block in the rich editor.
  const handleInsertCodeBlock = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const pre = document.createElement("pre");
    pre.className =
      "note-code-block my-3 overflow-x-auto rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-sm leading-relaxed text-slate-100";
    pre.setAttribute("data-language", "");

    const code = document.createElement("code");
    code.textContent = "// วางโค้ดที่นี่";
    pre.appendChild(code);

    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(pre);
      } else {
        editor.appendChild(pre);
      }
    } else {
      editor.appendChild(pre);
    }

    const textRange = document.createRange();
    textRange.selectNodeContents(code);
    selection?.removeAllRanges();
    selection?.addRange(textRange);
    triggerChange();
  };

  // Insert Inline Image via URL prompt
  const handleInsertImage = () => {
    if (disabled) return;
    const url = window.prompt("กรุณาวาง URL ของรูปภาพ (เช่น https://example.com/image.png):");
    if (!url || !url.trim()) return;
    if (!isSafeWebUrl(url.trim())) {
      window.alert("กรุณาใช้ URL รูปภาพที่ขึ้นต้นด้วย http:// หรือ https://");
      return;
    }

    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const img = document.createElement("img");
    img.src = url.trim();
    img.alt = "รูปภาพประกอบ";
    img.className = "rounded max-h-56 object-contain border border-border/50 my-1 inline-block";

    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(img);

        const p = document.createElement("p");
        p.className = "my-0.5 leading-relaxed";
        p.innerHTML = "<br>";
        img.after(p);
        placeCaretAtEnd(p);
      } else {
        editor.appendChild(img);
      }
    } else {
      editor.appendChild(img);
    }

    updateActiveFormats();
    triggerChange();
  };

  // Toggle Bullet List
  const handleToggleList = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!editor.contains(node)) return;

    // Check if currently inside a list item
    const li = (node as HTMLElement)?.closest("li") as HTMLElement | null;
    if (li && editor.contains(li)) {
      const parentList = li.parentElement;
      if (parentList?.tagName.toLowerCase() === "ol") {
        const bulletList = document.createElement("ul");
        bulletList.className = "list-disc pl-5 my-0.5";
        while (parentList.firstChild) bulletList.appendChild(parentList.firstChild);
        parentList.replaceWith(bulletList);
        placeCaretAtEnd(li);
        updateActiveFormats();
        triggerChange();
        return;
      }

      // Toggle OFF: convert list item back to normal paragraph
      const p = document.createElement("p");
      p.className = "my-0.5 leading-relaxed";
      p.innerHTML = li.innerHTML || "<br>";

      if (parentList) {
        const lis = Array.from(parentList.children);
        const liIndex = lis.indexOf(li);
        const afterLis = lis.slice(liIndex + 1);

        li.remove();

        if (afterLis.length > 0) {
          const newUl = document.createElement(parentList.tagName.toLowerCase());
          newUl.className = parentList.className;
          afterLis.forEach((item) => newUl.appendChild(item));
          parentList.after(newUl);
          parentList.after(p);
        } else {
          parentList.after(p);
        }

        if (parentList.children.length === 0) {
          parentList.remove();
        }
      } else {
        li.replaceWith(p);
      }

      placeCaretAtEnd(p);
      updateActiveFormats();
      triggerChange();
      return;
    }

    // Toggle ON: convert current block into <ul><li>...</li></ul>
    let block: HTMLElement | null = node as HTMLElement;
    const checkItem = block.closest(".note-check-item") as HTMLElement | null;
    const heading = block.closest("h1, h2, h3, h4, h5, h6") as HTMLElement | null;

    const newLi = document.createElement("li");

    if (checkItem && editor.contains(checkItem)) {
      const textSpan = checkItem.querySelector(".note-check-text") || checkItem;
      newLi.innerHTML = textSpan.innerHTML.replace(/<input[^>]*>/gi, "").trim() || "<br>";
      const ul = document.createElement("ul");
      ul.className = "list-disc pl-5 my-0.5";
      ul.appendChild(newLi);
      checkItem.replaceWith(ul);
    } else if (heading && editor.contains(heading)) {
      newLi.innerHTML = heading.innerHTML || "<br>";
      const ul = document.createElement("ul");
      ul.className = "list-disc pl-5 my-0.5";
      ul.appendChild(newLi);
      heading.replaceWith(ul);
    } else {
      while (block && block.parentElement && block.parentElement !== editor) {
        block = block.parentElement;
      }

      if (block && editor.contains(block)) {
        newLi.innerHTML = block.innerHTML || "<br>";

        // Try merging with adjacent ul
        const prevSibling = block.previousElementSibling;
        const nextSibling = block.nextElementSibling;
        const isPrevUl = prevSibling && prevSibling.tagName.toLowerCase() === "ul";
        const isNextUl = nextSibling && nextSibling.tagName.toLowerCase() === "ul";

        if (isPrevUl) {
          prevSibling.appendChild(newLi);
          block.remove();
          if (isNextUl) {
            Array.from(nextSibling.children).forEach((child) => prevSibling.appendChild(child));
            nextSibling.remove();
          }
        } else if (isNextUl) {
          nextSibling.prepend(newLi);
          block.remove();
        } else {
          const ul = document.createElement("ul");
          ul.className = "list-disc pl-5 my-0.5";
          ul.appendChild(newLi);
          block.replaceWith(ul);
        }
      } else {
        newLi.innerHTML = "<br>";
        const ul = document.createElement("ul");
        ul.className = "list-disc pl-5 my-0.5";
        ul.appendChild(newLi);
        editor.appendChild(ul);
      }
    }

    placeCaretAtEnd(newLi);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Heading (H3 <-> Paragraph)
  const handleToggleHeading = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!editor.contains(node)) return;

    // Check if inside any heading
    const heading = (node as HTMLElement)?.closest("h1, h2, h3, h4, h5, h6") as HTMLElement | null;
    if (heading && editor.contains(heading)) {
      // Toggle OFF: convert heading back to normal paragraph
      const p = document.createElement("p");
      p.className = "my-0.5 leading-relaxed";
      p.innerHTML = heading.innerHTML || "<br>";
      heading.replaceWith(p);
      placeCaretAtEnd(p);
      updateActiveFormats();
      triggerChange();
      return;
    }

    // Toggle ON: convert current block into H3
    let block: HTMLElement | null = node as HTMLElement;
    const li = block.closest("li");
    const checkItem = block.closest(".note-check-item") as HTMLElement | null;

    const h3 = document.createElement("h3");
    h3.className = "text-base font-bold my-1 text-foreground";

    if (li && editor.contains(li)) {
      h3.innerHTML = li.innerHTML || "<br>";
      const parentList = li.parentElement;
      if (parentList) {
        const lis = Array.from(parentList.children);
        const liIndex = lis.indexOf(li);
        const afterLis = lis.slice(liIndex + 1);
        li.remove();
        if (afterLis.length > 0) {
          const newUl = document.createElement(parentList.tagName.toLowerCase());
          newUl.className = parentList.className;
          afterLis.forEach((item) => newUl.appendChild(item));
          parentList.after(newUl);
          parentList.after(h3);
        } else {
          parentList.after(h3);
        }
        if (parentList.children.length === 0) {
          parentList.remove();
        }
      } else {
        li.replaceWith(h3);
      }
    } else if (checkItem && editor.contains(checkItem)) {
      const textSpan = checkItem.querySelector(".note-check-text") || checkItem;
      h3.innerHTML = textSpan.innerHTML.replace(/<input[^>]*>/gi, "").trim() || "<br>";
      checkItem.replaceWith(h3);
    } else {
      while (block && block.parentElement && block.parentElement !== editor) {
        block = block.parentElement;
      }
      if (block && editor.contains(block)) {
        h3.innerHTML = block.innerHTML || "<br>";
        block.replaceWith(h3);
      } else {
        h3.innerHTML = "<br>";
        editor.appendChild(h3);
      }
    }

    placeCaretAtEnd(h3);
    updateActiveFormats();
    triggerChange();
  };

  // Toggle Checklist
  const handleToggleChecklist = () => {
    if (disabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    if (!editor.contains(node)) return;

    const checkItem = (node as HTMLElement)?.closest(".note-check-item") as HTMLElement | null;

    if (checkItem && editor.contains(checkItem)) {
      // Toggle OFF: convert checklist item back to normal paragraph
      const textSpan = checkItem.querySelector(".note-check-text") || checkItem;
      const textHtml = textSpan.innerHTML.replace(/<input[^>]*>/gi, "").trim() || "<br>";
      const p = document.createElement("p");
      p.className = "my-0.5 leading-relaxed";
      p.innerHTML = textHtml;
      checkItem.replaceWith(p);
      placeCaretAtEnd(p);
    } else {
      // Toggle ON: convert current block (or li, or heading, or p) to checklist item
      let block: HTMLElement | null = node as HTMLElement;
      const li = block.closest("li");
      const heading = block.closest("h1, h2, h3, h4, h5, h6");

      let contentHtml = "<br>";

      if (li && editor.contains(li)) {
        contentHtml = li.innerHTML || "<br>";
        const parentList = li.parentElement;
        const checkEl = createChecklistItem(contentHtml);

        if (parentList) {
          const lis = Array.from(parentList.children);
          const liIndex = lis.indexOf(li);
          const afterLis = lis.slice(liIndex + 1);
          li.remove();

          if (afterLis.length > 0) {
            const newUl = document.createElement(parentList.tagName.toLowerCase());
            newUl.className = parentList.className;
            afterLis.forEach((item) => newUl.appendChild(item));
            parentList.after(newUl);
            parentList.after(checkEl);
          } else {
            parentList.after(checkEl);
          }
          if (parentList.children.length === 0) {
            parentList.remove();
          }
        } else {
          li.replaceWith(checkEl);
        }

        const textSpan = checkEl.querySelector(".note-check-text") as HTMLElement | null;
        placeCaretAtEnd(textSpan || checkEl);
      } else if (heading && editor.contains(heading)) {
        contentHtml = heading.innerHTML || "<br>";
        const checkEl = createChecklistItem(contentHtml);
        heading.replaceWith(checkEl);
        const textSpan = checkEl.querySelector(".note-check-text") as HTMLElement | null;
        placeCaretAtEnd(textSpan || checkEl);
      } else {
        while (block && block.parentElement && block.parentElement !== editor) {
          block = block.parentElement;
        }
        const targetBlock = block && editor.contains(block) ? block : null;
        contentHtml = targetBlock ? targetBlock.innerHTML || "<br>" : "<br>";
        const checkEl = createChecklistItem(contentHtml);
        if (targetBlock) {
          targetBlock.replaceWith(checkEl);
        } else {
          editor.appendChild(checkEl);
        }
        const textSpan = checkEl.querySelector(".note-check-text") as HTMLElement | null;
        placeCaretAtEnd(textSpan || checkEl);
      }
    }

    updateActiveFormats();
    triggerChange();
  };

  // Handle clicking checkbox directly inside the editor
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("a")) {
      e.preventDefault();
      return;
    }
    if (target && target.tagName === "INPUT" && (target as HTMLInputElement).type === "checkbox") {
      const input = target as HTMLInputElement;
      const checkItem = input.closest(".note-check-item") as HTMLElement | null;
      if (checkItem) {
        checkItem.setAttribute("data-checked", input.checked ? "true" : "false");
        if (input.checked) {
          input.setAttribute("checked", "checked");
        } else {
          input.removeAttribute("checked");
        }
        const textSpan = checkItem.querySelector(".note-check-text") as HTMLElement | null;
        if (textSpan) {
          if (input.checked) {
            textSpan.classList.add("line-through", "opacity-70");
          } else {
            textSpan.classList.remove("line-through", "opacity-70");
          }
        }
        updateActiveFormats();
        triggerChange();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;

    e.preventDefault();
    const clipboard = e.clipboardData;
    const clipboardHtml = clipboard.getData("text/html");
    const plainText = clipboard.getData("text/plain");
    const normalizedPlain = plainText.replace(/\r\n?/g, "\n");

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    // Inside a code block (<pre>), paste plain text verbatim with line breaks
    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as HTMLElement)
        : range.startContainer.parentElement;
    const preEl = startEl?.closest("pre");
    if (preEl && editor.contains(preEl)) {
      range.deleteContents();
      const textNode = document.createTextNode(normalizedPlain);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      updateActiveFormats();
      triggerChange();
      return;
    }

    const buildNormalizedPasteBlocks = (): HTMLElement[] => {
      const sourceTemplate = document.createElement("template");
      const isFromOwnNoteUi =
        Boolean(clipboardHtml) &&
        /class="[^"]*(?:note-check-item|note-code-block|note-content|my-0\.5 leading-relaxed)[^"]*"/i.test(
          clipboardHtml,
        );
      const hasParagraphGapInPlain = /\r?\n\s*\r?\n/.test(plainText);

      if (clipboardHtml) {
        sourceTemplate.innerHTML = sanitizeEditorHtml(clipboardHtml);
      } else {
        sourceTemplate.innerHTML = sanitizeEditorHtml(markdownToHtml(normalizedPlain, false));
      }

      type PasteBlockEntry = {
        node: HTMLElement;
        paragraphGroupId: number | null;
      };
      const entries: PasteBlockEntry[] = [];
      let nextParagraphGroupId = 1;

      const splitInlineByBr = (inlineNodes: Node[], paragraphGroupId: number | null) => {
        const segments: Node[][] = [[]];
        inlineNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName.toLowerCase() === "br") {
            segments.push([]);
          } else {
            if (node.nodeType === Node.TEXT_NODE) {
              const cleaned = (node.textContent || "").replace(/\r?\n+/g, " ");
              if (!cleaned) return;
              segments[segments.length - 1].push(document.createTextNode(cleaned));
            } else {
              segments[segments.length - 1].push(node.cloneNode(true));
            }
          }
        });

        // Strip trailing empty segment created by a placeholder <br> at the end of a <p>/<div>
        if (segments.length > 1) {
          const lastSeg = segments[segments.length - 1];
          const lastHasContent = lastSeg.some((n) =>
            n.nodeType === Node.TEXT_NODE
              ? Boolean(n.textContent?.replace(/\u00a0/g, " ").trim())
              : hasVisibleNodeContent(n as Element),
          );
          if (!lastHasContent) {
            segments.pop();
          }
        }

        segments.forEach((seg) => {
          const p = document.createElement("p");
          seg.forEach((n) => p.appendChild(n));
          if (hasVisibleNodeContent(p)) {
            p.className = "my-0.5 leading-relaxed";
          } else {
            p.className = "my-0.5";
            p.innerHTML = "<br>";
          }
          entries.push({ node: p, paragraphGroupId });
        });
      };

      const hasNestedBlock = (node: Node): boolean => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;
        const el = node as HTMLElement;
        return Array.from(el.children).some(
          (child) => isBlockElement(child) || hasNestedBlock(child),
        );
      };

      const flattenContainer = (container: Node) => {
        let inlineBuf: Node[] = [];
        const flushInline = () => {
          if (inlineBuf.length === 0) return;
          const hasNonWhitespace = inlineBuf.some((n) =>
            n.nodeType === Node.TEXT_NODE
              ? Boolean(n.textContent?.replace(/[\r\n\t ]+/g, ""))
              : true,
          );
          if (hasNonWhitespace) {
            splitInlineByBr(inlineBuf, null);
          }
          inlineBuf = [];
        };

        Array.from(container.childNodes).forEach((child) => {
          if (isBlockElement(child)) {
            flushInline();
            const tag = child.tagName.toLowerCase();
            if ((tag === "p" || tag === "div") && !child.classList.contains("note-check-item")) {
              if (Array.from(child.children).some((c) => isBlockElement(c) || hasNestedBlock(c))) {
                flattenContainer(child);
              } else if (!hasVisibleNodeContent(child)) {
                entries.push({ node: createEditorParagraph(), paragraphGroupId: null });
              } else {
                const groupId = tag === "p" ? nextParagraphGroupId++ : null;
                splitInlineByBr(Array.from(child.childNodes), groupId);
              }
            } else {
              entries.push({ node: child.cloneNode(true) as HTMLElement, paragraphGroupId: null });
            }
          } else if (child.nodeType === Node.ELEMENT_NODE && hasNestedBlock(child)) {
            flushInline();
            flattenContainer(child);
          } else {
            inlineBuf.push(child);
          }
        });
        flushInline();
      };

      flattenContainer(sourceTemplate.content);

      // Preserve paragraph spacing when external HTML separates paragraphs via <p> margins instead of <p><br></p>
      const result: HTMLElement[] = [];
      for (let i = 0; i < entries.length; i++) {
        const curr = entries[i];
        result.push(curr.node);
        const next = entries[i + 1];
        if (
          next &&
          clipboardHtml &&
          !isFromOwnNoteUi &&
          hasParagraphGapInPlain &&
          curr.paragraphGroupId !== null &&
          next.paragraphGroupId !== null &&
          curr.paragraphGroupId !== next.paragraphGroupId &&
          hasVisibleNodeContent(curr.node) &&
          hasVisibleNodeContent(next.node)
        ) {
          result.push(createEditorParagraph());
        }
      }
      return result;
    };

    let pastedNodes = buildNormalizedPasteBlocks();
    if (pastedNodes.length === 0 && normalizedPlain) {
      const fallbackTemplate = document.createElement("template");
      fallbackTemplate.innerHTML = sanitizeEditorHtml(markdownToHtml(normalizedPlain, false));
      pastedNodes = Array.from(fallbackTemplate.content.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement,
      );
    }

    if (pastedNodes.length === 0) {
      if (!plainText) return;
      range.deleteContents();
      const textNode = document.createTextNode(plainText);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      updateActiveFormats();
      triggerChange();
      return;
    }

    const isSingleInline =
      pastedNodes.length === 1 &&
      pastedNodes[0].tagName.toLowerCase() === "p" &&
      !/\n/.test(normalizedPlain.trim()) &&
      !/^(?:#{1,6}\s|>|\s*[-*•]\s|\s*\d+[.)]\s|```|---)/.test(normalizedPlain.trim()) &&
      !/<(?:h[1-6]|ul|ol|blockquote|pre|hr|br)\b/i.test(clipboardHtml || "");

    const currentBlock = startEl?.closest(
      "p, div:not(.rich-note-editor), h1, h2, h3, h4, h5, h6, blockquote, li",
    ) as HTMLElement | null;
    const validBlock = currentBlock && editor.contains(currentBlock) ? currentBlock : null;

    range.deleteContents();

    if (isSingleInline && validBlock) {
      const inlineFrag = document.createDocumentFragment();
      Array.from(pastedNodes[0].childNodes).forEach((n) => inlineFrag.appendChild(n));
      const lastInline = inlineFrag.lastChild;
      if (lastInline) {
        range.insertNode(inlineFrag);
        range.setStartAfter(lastInline);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      updateActiveFormats();
      triggerChange();
      return;
    }

    const fragmentHasVisible = (frag: DocumentFragment): boolean =>
      Array.from(frag.childNodes).some((n) =>
        n.nodeType === Node.TEXT_NODE
          ? Boolean(n.textContent?.replace(/\u00a0/g, " ").trim())
          : hasVisibleNodeContent(n as Element),
      );

    const placeCaretAfterNode = (target: Node) => {
      const caretRange = document.createRange();
      caretRange.setStartAfter(target);
      caretRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(caretRange);
    };

    const appendTrailingAndPlaceCaret = (
      lastBlock: HTMLElement,
      rightContent: DocumentFragment | null,
      fallbackInlineTarget: Node | null = null,
    ) => {
      if (rightContent && fragmentHasVisible(rightContent)) {
        if (lastBlock.tagName.toLowerCase() === "p") {
          const marker = document.createTextNode("");
          if (!hasVisibleNodeContent(lastBlock)) lastBlock.innerHTML = "";
          lastBlock.className = "my-0.5 leading-relaxed";
          lastBlock.appendChild(marker);
          Array.from(rightContent.childNodes).forEach((n) => lastBlock.appendChild(n));
          placeCaretAfterNode(marker);
        } else {
          const trailingP = createEditorParagraph();
          trailingP.className = "my-0.5 leading-relaxed";
          trailingP.replaceChildren(...Array.from(rightContent.childNodes));
          lastBlock.after(trailingP);
          placeCaretAtStart(trailingP);
        }
      } else if (fallbackInlineTarget) {
        placeCaretAfterNode(fallbackInlineTarget);
      } else {
        placeCaretAtEnd(lastBlock);
      }
    };

    const insertNodesAfterAnchor = (anchorRef: HTMLElement | null, nodes: HTMLElement[]) => {
      if (nodes.length === 0) return;
      if (anchorRef) {
        let cursor: HTMLElement = anchorRef;
        nodes.forEach((n) => {
          cursor.after(n);
          cursor = n;
        });
      } else {
        const frag = document.createDocumentFragment();
        nodes.forEach((n) => frag.appendChild(n));
        range.insertNode(frag);
      }
    };

    if (!validBlock) {
      insertNodesAfterAnchor(null, pastedNodes);
      placeCaretAtEnd(pastedNodes[pastedNodes.length - 1]);
    } else if (validBlock.classList.contains("note-check-item") || validBlock.tagName.toLowerCase() === "li") {
      const isChecklist = validBlock.classList.contains("note-check-item");
      const editContainer = isChecklist
        ? (validBlock.querySelector(".note-check-text") as HTMLElement | null)
        : validBlock;
      const rightContent =
        editContainer && editContainer.contains(range.startContainer) && editContainer.contains(range.endContainer)
          ? splitEditableContent(editContainer, range)
          : null;
      const beforeEmpty = !editContainer || !hasVisibleNodeContent(editContainer);
      const afterHasContent = Boolean(rightContent && fragmentHasVisible(rightContent));

      const listOrItemAnchor = isChecklist
        ? validBlock
        : (validBlock.parentElement?.tagName.toLowerCase() === "ul" ||
          validBlock.parentElement?.tagName.toLowerCase() === "ol"
            ? validBlock.parentElement
            : validBlock);

      if (beforeEmpty && !afterHasContent) {
        if (isChecklist || listOrItemAnchor === validBlock) {
          pastedNodes.forEach((n) => validBlock.before(n));
          validBlock.remove();
        } else if (listOrItemAnchor.children.length <= 1) {
          pastedNodes.forEach((n) => listOrItemAnchor.before(n));
          listOrItemAnchor.remove();
        } else {
          validBlock.remove();
          insertNodesAfterAnchor(listOrItemAnchor, pastedNodes);
        }
        placeCaretAtEnd(pastedNodes[pastedNodes.length - 1]);
      } else {
        insertNodesAfterAnchor(listOrItemAnchor, pastedNodes);
        appendTrailingAndPlaceCaret(pastedNodes[pastedNodes.length - 1], rightContent);
      }
    } else if (!hasVisibleNodeContent(validBlock)) {
      pastedNodes.forEach((n) => validBlock.before(n));
      validBlock.remove();
      placeCaretAtEnd(pastedNodes[pastedNodes.length - 1]);
    } else {
      const rightContent =
        validBlock.contains(range.startContainer) && validBlock.contains(range.endContainer)
          ? splitEditableContent(validBlock, range)
          : null;
      const beforeEmpty = !hasVisibleNodeContent(validBlock);

      if (beforeEmpty) {
        pastedNodes.forEach((n) => validBlock.before(n));
        validBlock.remove();
        appendTrailingAndPlaceCaret(pastedNodes[pastedNodes.length - 1], rightContent);
      } else {
        const firstIsP =
          pastedNodes[0].tagName.toLowerCase() === "p" &&
          validBlock.tagName.toLowerCase() === "p";
        let anchorBlock: HTMLElement = validBlock;
        let remainingNodes = pastedNodes;
        let caretTargetNode: Node | null = null;

        if (firstIsP) {
          if (
            validBlock.lastChild &&
            validBlock.lastChild.nodeType === Node.ELEMENT_NODE &&
            (validBlock.lastChild as HTMLElement).tagName.toLowerCase() === "br"
          ) {
            validBlock.lastChild.remove();
          }
          Array.from(pastedNodes[0].childNodes).forEach((n) => {
            validBlock.appendChild(n);
            caretTargetNode = n;
          });
          remainingNodes = pastedNodes.slice(1);
        }

        if (remainingNodes.length > 0) {
          insertNodesAfterAnchor(anchorBlock, remainingNodes);
          anchorBlock = remainingNodes[remainingNodes.length - 1];
          caretTargetNode = null;
        }

        appendTrailingAndPlaceCaret(anchorBlock, rightContent, caretTargetNode);
      }
    }

    updateActiveFormats();
    triggerChange();
  };

  // Keyboard navigation & Enter key handling
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Ctrl+Z for Undo / Ctrl+Shift+Z (or Ctrl+Y) for Redo
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) {
        handleRedo();
      } else {
        handleUndo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      handleRedo();
      return;
    }

    // Ctrl+B for bold
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      handleToggleBold();
      return;
    }

    // Enter key
    if (e.key === "Enter" && !e.shiftKey) {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return;

      const range = selection.getRangeAt(0);
      let node: Node | null = range.commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
      if (!editorRef.current?.contains(node)) return;

      // 1. Enter in Checklist item
      const checkItem = (node as HTMLElement)?.closest(".note-check-item") as HTMLElement | null;
      if (checkItem && editorRef.current.contains(checkItem)) {
        const textSpan = checkItem.querySelector(".note-check-text") as HTMLElement | null;
        if (!textSpan || !textSpan.contains(range.startContainer) || !textSpan.contains(range.endContainer)) return;
        const hasContent = Boolean(textSpan.textContent?.trim() || textSpan.querySelector("img"));

        // If checklist item is empty, pressing Enter turns it into a normal paragraph
        if (!hasContent) {
          e.preventDefault();
          const p = document.createElement("p");
          p.className = "my-0.5 leading-relaxed";
          p.innerHTML = "<br>";
          checkItem.replaceWith(p);
          placeCaretAtEnd(p);
          updateActiveFormats();
          triggerChange();
          return;
        }

        e.preventDefault();
        const rightContent = splitEditableContent(textSpan, range);
        if (!rightContent) return;
        const newItem = createChecklistItem("<br>", false);
        checkItem.after(newItem);
        const newText = newItem.querySelector(".note-check-text") as HTMLElement | null;
        newText?.replaceChildren(...Array.from(rightContent.childNodes));
        placeCaretAtStart(newText || newItem);
        updateActiveFormats();
        triggerChange();
        return;
      }

      // 2. Enter in List item (li)
      const li = (node as HTMLElement)?.closest("li") as HTMLElement | null;
      if (li && editorRef.current.contains(li)) {
        if (!li.contains(range.startContainer) || !li.contains(range.endContainer)) return;
        const hasContent = Boolean(li.textContent?.trim() || li.querySelector("img"));

        // If list item is empty, pressing Enter exits the list into a normal paragraph
        if (!hasContent) {
          e.preventDefault();
          const parentList = li.parentElement;
          const p = document.createElement("p");
          p.className = "my-0.5 leading-relaxed";
          p.innerHTML = "<br>";

          if (parentList) {
            parentList.after(p);
            li.remove();
            if (parentList.children.length === 0) {
              parentList.remove();
            }
          } else {
            li.replaceWith(p);
          }

          placeCaretAtEnd(p);
          updateActiveFormats();
          triggerChange();
          return;
        }

        e.preventDefault();
        const rightContent = splitEditableContent(li, range);
        if (!rightContent) return;
        const newLi = document.createElement("li");
        newLi.replaceChildren(...Array.from(rightContent.childNodes));
        li.after(newLi);
        placeCaretAtStart(newLi);
        updateActiveFormats();
        triggerChange();
        return;
      }

      // 3. Enter in Heading
      const heading = (node as HTMLElement)?.closest("h1, h2, h3, h4, h5, h6") as HTMLElement | null;
      if (heading && editorRef.current.contains(heading)) {
        if (!heading.textContent?.trim()) {
          // Empty heading turns into paragraph
          e.preventDefault();
          const p = document.createElement("p");
          p.className = "my-0.5 leading-relaxed";
          p.innerHTML = "<br>";
          heading.replaceWith(p);
          placeCaretAtEnd(p);
          updateActiveFormats();
          triggerChange();
          return;
        } else if (range.collapsed) {
          // If caret is at the end of heading, insert paragraph below
          const testRange = range.cloneRange();
          testRange.selectNodeContents(heading);
          testRange.setStart(range.endContainer, range.endOffset);
          if (testRange.toString().length === 0) {
            e.preventDefault();
            const p = document.createElement("p");
            p.className = "my-0.5 leading-relaxed";
            p.innerHTML = "<br>";
            heading.after(p);
            placeCaretAtEnd(p);
            updateActiveFormats();
            triggerChange();
            return;
          }
        }
      }
    }
  };

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-medium text-foreground">รายละเอียด (Content)</label>
        <div
          className="flex flex-wrap items-center gap-1 bg-muted/60 p-1 rounded-lg border text-xs"
          onMouseDown={(e) => {
            if (e.target instanceof Element && e.target.closest("button")) e.preventDefault();
          }}
        >
          {/* Font Size Controls: A- [16px] A+ */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-border/60">
            <button
              type="button"
              onClick={handleDecreaseFontSize}
              disabled={disabled}
              className="px-1.5 py-0.5 rounded-md hover:bg-background text-foreground font-semibold flex items-center justify-center h-7 min-w-[28px]"
              title="ลดขนาดตัวอักษร (A-)"
            >
              A-
            </button>

            <select
              value={fontSize}
              onChange={(e) => {
                const s = Number(e.target.value);
                if (s) {
                  setFontSize(s);
                  applyFontSize(s);
                }
              }}
              disabled={disabled}
              className="h-7 px-1.5 rounded bg-background border border-input text-foreground text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-ring"
              title="เลือกขนาดตัวอักษร"
            >
              {!FONT_SIZES.includes(fontSize) && (
                <option value={fontSize}>{fontSize}px</option>
              )}
              {FONT_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleIncreaseFontSize}
              disabled={disabled}
              className="px-1.5 py-0.5 rounded-md hover:bg-background text-foreground font-semibold flex items-center justify-center h-7 min-w-[28px]"
              title="เพิ่มขนาดตัวอักษร (A+)"
            >
              A+
            </button>
          </div>

          {/* Undo / Redo Controls */}
          <div className="flex items-center gap-0.5 pr-1 border-r border-border/60">
            <button
              type="button"
              onClick={handleUndo}
              disabled={disabled || !canUndo}
              className={cn(
                "p-1 rounded-md flex items-center justify-center h-7 w-7",
                canUndo && !disabled
                  ? "hover:bg-background text-foreground"
                  : "text-muted-foreground/40 cursor-not-allowed",
              )}
              title="ย้อนกลับ (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={disabled || !canRedo}
              className={cn(
                "p-1 rounded-md flex items-center justify-center h-7 w-7",
                canRedo && !disabled
                  ? "hover:bg-background text-foreground"
                  : "text-muted-foreground/40 cursor-not-allowed",
              )}
              title="ยกเลิกการย้อนกลับ (Ctrl+Shift+Z หรือ Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Color & Highlight Pickers */}
          <div className="flex items-center gap-1 px-1 border-r border-border/60">
            {/* Text Color Button */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => setOpenPicker(openPicker === "text" ? null : "text")}
              className={cn(
                "px-1.5 py-1 rounded-md flex items-center gap-0.5 text-foreground h-7",
                openPicker === "text" ? "bg-background border border-border/80 shadow-xs" : "hover:bg-background"
              )}
              title="เปลี่ยนสีข้อความ"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="text-[10px] opacity-70">▼</span>
            </button>

            {/* Highlight Background Color Button */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => setOpenPicker(openPicker === "bg" ? null : "bg")}
              className={cn(
                "px-1.5 py-1 rounded-md flex items-center gap-0.5 text-foreground h-7",
                openPicker === "bg" ? "bg-background border border-border/80 shadow-xs" : "hover:bg-background"
              )}
              title="ไฮไลท์สีพื้นหลัง"
            >
              <Highlighter className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[10px] opacity-70">▼</span>
            </button>
          </div>

          {/* Color Picker Modal (fixed center) */}
          {openPicker && (
            <div
              id="color-picker-modal"
              className="fixed inset-0 z-[999] flex items-center justify-center pointer-events-none"
            >
              <div
                className="pointer-events-auto bg-popover border border-border rounded-2xl shadow-2xl p-4 w-[min(92vw,280px)] flex flex-col gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    {openPicker === "text" ? "🎨 สีตัวอักษร" : "🖌️ สีไฮไลท์พื้นหลัง"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenPicker(null)}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-muted text-muted-foreground text-xs"
                  >
                    ✕
                  </button>
                </div>

                {/* Circle Color Wheel — 12 preset dots arranged like a clock */}
                {(() => {
                  const textColors = [
                    { label: "แดง", color: "#ef4444" },
                    { label: "ส้มแดง", color: "#f97316" },
                    { label: "ส้ม", color: "#fb923c" },
                    { label: "เหลือง", color: "#eab308" },
                    { label: "เขียวอ่อน", color: "#84cc16" },
                    { label: "เขียว", color: "#10b981" },
                    { label: "ฟ้าอ่อน", color: "#06b6d4" },
                    { label: "น้ำเงิน", color: "#3b82f6" },
                    { label: "น้ำเงินเข้ม", color: "#6366f1" },
                    { label: "ม่วง", color: "#8b5cf6" },
                    { label: "ชมพู", color: "#ec4899" },
                    { label: "ชมพูเข้ม", color: "#db2777" },
                  ];
                  const bgColors = [
                    { label: "เหลืองอ่อน", color: "#fef08a" },
                    { label: "แดงอ่อน", color: "#fecaca" },
                    { label: "ส้มอ่อน", color: "#fed7aa" },
                    { label: "เหลืองทอง", color: "#fde68a" },
                    { label: "เขียวมิ้นต์", color: "#d1fae5" },
                    { label: "เขียวอ่อน", color: "#bbf7d0" },
                    { label: "ฟ้าอ่อน", color: "#bae6fd" },
                    { label: "น้ำเงินอ่อน", color: "#bfdbfe" },
                    { label: "คราม", color: "#c7d2fe" },
                    { label: "ม่วงอ่อน", color: "#e9d5ff" },
                    { label: "ชมพูอ่อน", color: "#fbcfe8" },
                    { label: "เทาอ่อน", color: "#e2e8f0" },
                  ];
                  const colors = openPicker === "text" ? textColors : bgColors;
                  const R = 80; // radius of circle in px
                  const DOT = 24; // dot size in px
                  const size = R * 2 + DOT + 8;
                  const cx = size / 2;
                  const cy = size / 2;
                  return (
                    <div className="flex flex-col items-center gap-2">
                      {/* Circular arrangement */}
                      <div className="relative" style={{ width: size, height: size }}>
                        {/* Center: reset button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (openPicker === "text") {
                              applyInlineStyle("color", "");
                            } else {
                              applyInlineStyle("backgroundColor", "");
                            }
                            setOpenPicker(null);
                          }}
                          className="absolute rounded-full border-2 border-dashed border-border/70 flex items-center justify-center text-muted-foreground hover:bg-muted text-xs font-bold transition-[transform,background-color] hover:scale-110"
                          style={{
                            width: DOT + 8,
                            height: DOT + 8,
                            left: cx - (DOT + 8) / 2,
                            top: cy - (DOT + 8) / 2,
                          }}
                          title="ลบสี / คืนค่าเดิม"
                        >
                          ×
                        </button>
                        {/* 12 color dots around the circle */}
                        {colors.map((item, i) => {
                          const angle = (i * 360) / colors.length - 90; // start from top (12 o'clock)
                          const rad = (angle * Math.PI) / 180;
                          const x = cx + R * Math.cos(rad) - DOT / 2;
                          const y = cy + R * Math.sin(rad) - DOT / 2;
                          return (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => {
                                if (openPicker === "text") {
                                  applyInlineStyle("color", item.color);
                                } else {
                                  applyInlineStyle("backgroundColor", item.color);
                                }
                                if (openPicker === "text") setTextColorInput(item.color);
                                else setBgColorInput(item.color);
                                setOpenPicker(null);
                              }}
                              className="absolute rounded-full border-2 border-white/80 shadow-md hover:scale-125 active:scale-95 transition-transform"
                              style={{
                                width: DOT,
                                height: DOT,
                                left: x,
                                top: y,
                                backgroundColor: item.color,
                              }}
                              title={item.label}
                            />
                          );
                        })}
                      </div>

                      {/* Custom hex input + color swatch */}
                      <div className="flex items-center gap-1.5 w-full pt-1 border-t border-border/60">
                        <input
                          type="color"
                          value={openPicker === "text" ? textColorInput : bgColorInput}
                          onChange={(e) => {
                            if (openPicker === "text") {
                              setTextColorInput(e.target.value);
                              applyInlineStyle("color", e.target.value);
                            } else {
                              setBgColorInput(e.target.value);
                              applyInlineStyle("backgroundColor", e.target.value);
                            }
                          }}
                          className="w-8 h-8 p-0.5 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                          title="เลือกสีแบบ picker"
                        />
                        <input
                          type="text"
                          value={openPicker === "text" ? textColorInput : bgColorInput}
                          placeholder="#000000"
                          onChange={(e) => {
                            if (openPicker === "text") setTextColorInput(e.target.value);
                            else setBgColorInput(e.target.value);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const val = openPicker === "text" ? textColorInput : bgColorInput;
                              if (openPicker === "text") {
                                applyInlineStyle("color", val);
                              } else {
                                applyInlineStyle("backgroundColor", val);
                              }
                              setOpenPicker(null);
                            }
                          }}
                          className="h-8 px-2 flex-1 rounded-lg bg-background border border-input text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring min-w-0"
                          title="ใส่รหัสสี เช่น #ef4444"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = openPicker === "text" ? textColorInput : bgColorInput;
                            if (openPicker === "text") {
                              applyInlineStyle("color", val);
                            } else {
                              applyInlineStyle("backgroundColor", val);
                            }
                            setOpenPicker(null);
                          }}
                          className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 shrink-0"
                        >
                          ใช้
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleChecklist}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 h-7",
              activeFormats.checklist
                ? "bg-background text-primary shadow-xs border border-border/80 font-medium"
                : "hover:bg-background text-foreground",
            )}
            title="สลับ Checklist"
          >
            <CheckSquare className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Checklist</span>
          </button>
          <button
            type="button"
            onClick={handleToggleBold}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 font-bold h-7",
              activeFormats.bold
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "hover:bg-background text-foreground",
            )}
            title="สลับตัวหนา (Ctrl+B)"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleItalic}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 italic h-7",
              activeFormats.italic
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "hover:bg-background text-foreground",
            )}
            title="สลับตัวเอียง (Italic)"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleStrikethrough}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 line-through h-7",
              activeFormats.strikethrough
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "hover:bg-background text-foreground",
            )}
            title="สลับขีดทับ (Strikethrough)"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleList}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 h-7",
              activeFormats.list
                ? "bg-background text-primary shadow-xs border border-border/80 font-medium"
                : "hover:bg-background text-foreground",
            )}
            title="สลับรายการข้อย่อย (Bullet)"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleOrderedList}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 h-7",
              activeFormats.orderedList
                ? "bg-background text-primary shadow-xs border border-border/80 font-medium"
                : "hover:bg-background text-foreground",
            )}
            title="สลับรายการตัวเลข (Numbered List)"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleHeading}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 h-7",
              activeFormats.heading
                ? "bg-background text-primary shadow-xs border border-border/80 font-medium"
                : "hover:bg-background text-foreground",
            )}
            title="สลับหัวข้อ (Heading)"
          >
            <Heading className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleQuote}
            disabled={disabled}
            className={cn(
              "px-2 py-1 rounded-md flex items-center gap-1 h-7",
              activeFormats.quote
                ? "bg-background text-primary shadow-xs border border-border/80 font-medium"
                : "hover:bg-background text-foreground",
            )}
            title="สลับข้อความอ้างอิง (Blockquote)"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleInsertDivider}
            disabled={disabled}
            className="px-2 py-1 rounded-md hover:bg-background flex items-center gap-1 text-foreground h-7"
            title="แทรกเส้นคั่น (Divider)"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleInsertCodeBlock}
            disabled={disabled}
            className="px-2 py-1 rounded-md hover:bg-background flex items-center gap-1 text-foreground h-7"
            title="แทรกโค้ด (Code Block)"
          >
            <Code2 className="w-3.5 h-3.5 text-emerald-500" />
          </button>
          <button
            type="button"
            onClick={handleInsertImage}
            disabled={disabled}
            className="px-2 py-1 rounded-md hover:bg-background flex items-center gap-1 text-foreground h-7"
            title="แทรกรูปภาพจาก URL (Image)"
          >
            <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
          </button>
        </div>
      </div>

      <div
        ref={editorRef}
        contentEditable={!disabled}
        onInput={() => {
          updateActiveFormats();
          triggerChange();
        }}
        onClick={handleEditorClick}
        onPaste={handlePaste}
        onKeyUp={updateActiveFormats}
        onMouseUp={updateActiveFormats}
        onKeyDown={handleKeyDown}
        data-placeholder={placeholder}
        className={cn(
          "rich-note-editor min-h-[160px] max-h-[360px] overflow-y-auto w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground empty:before:pointer-events-none",
        )}
      />
    </div>
  );
}
