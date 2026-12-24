import path from "node:path";

export const POSTS_DIR = "posts";

export function isPostFile(inputPath) {
  const absolute = path.resolve(inputPath);
  const postsRoot = path.resolve(POSTS_DIR);
  return (
    absolute.startsWith(postsRoot + path.sep) &&
    path.basename(absolute) === "index.md"
  );
}

export function postFolderName(inputPath) {
  return path.relative(process.cwd(), path.dirname(path.resolve(inputPath))).split(path.sep).join("/");
}

export function postSlug(inputPath) {
  return path.basename(path.dirname(path.resolve(inputPath)));
}

export function normalizeTags(value, folder) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error(`Invalid tags in ${folder}: "tags" must be an array.`);
  }
  const seen = new Set();
  const tags = [];
  for (const entry of value) {
    const tag = String(entry).trim().toLowerCase();
    if (!tag || seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

export function parsePostDate(value, folder) {
  if (value === undefined || value === null || value === "") {
    throw new Error(
      `Missing date in ${folder}: add a "date: YYYY-MM-DD" field to its front matter.`
    );
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new Error(
        `Invalid date in ${folder}: "${value}" is not a valid calendar date.`
      );
    }
    return date;
  }
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(
      `Invalid date in ${folder}: expected a date like "date: YYYY-MM-DD".`
    );
  }
  return date;
}

export function postTitle(value) {
  return typeof value === "string" ? value.trim() : "";
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatPostDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return dateFormatter.format(date);
}

export function isoDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

function truncate(text, length) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!length || clean.length <= length) {
    return clean;
  }
  const slice = clean.slice(0, length);
  const lastSpace = slice.lastIndexOf(" ");
  const clipped = lastSpace > length * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${clipped.trim()}…`;
}

export function stripHtml(html, length = 0) {
  if (!html) {
    return "";
  }
  const withBreaks = String(html)
    .replace(/<\/(p|div|li|blockquote|h[1-6]|tr|pre)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ");
  return truncate(decodeEntities(withBreaks.replace(/<[^>]+>/g, " ")), length);
}

export function plainTextFromMarkdown(markdown, length = 160) {
  if (!markdown) {
    return "";
  }
  const text = String(markdown)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/<[^>]+>/g, " ");
  return truncate(text, length);
}

export function resolveRelativeUrls(html, postUrl) {
  if (!html) {
    return "";
  }
  const base = `https://tibedev.github.io${postUrl}`;
  return String(html).replace(/<[a-z][a-z0-9-]*\b[^>]*>/gi, (tag) =>
    tag.replace(/\b(href|src)=(["'])([^"']+)\2/gi, (match, attr, quote, ref) => {
      const value = decodeEntities(ref).trim();
      if (
        !value ||
        value.startsWith("/") ||
        value.startsWith("#") ||
        value.startsWith("//") ||
        /^[a-z][a-z0-9+.-]*:/i.test(value)
      ) {
        return match;
      }
      try {
        const resolved = new URL(value, base);
        if (resolved.origin !== "https://tibedev.github.io") {
          return match;
        }
        const next = `${resolved.pathname}${resolved.search}${resolved.hash}`;
        const escaped = next
          .replace(/&/g, "&amp;")
          .replace(quote === '"' ? /"/g : /'/g, quote === '"' ? "&quot;" : "&#39;");
        return `${attr}=${quote}${escaped}${quote}`;
      } catch {
        return match;
      }
    })
  );
}
