import markdownIt from "markdown-it";
import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import rssPlugin from "@11ty/eleventy-plugin-rss";

import {
  formatPostDate,
  isPostFile,
  isoDate,
  isLongPost,
  parsePostDate,
  postFolderName,
  postSlug,
  postTitle,
  resolveRelativeUrls,
  stripHtml,
} from "./lib/blog.js";

const md = markdownIt({
  html: false,
  linkify: true,
  typographer: true,
});
const renderImage = md.renderer.rules.image;
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const title = token.attrGet("title");
  const parts = typeof title === "string" ? title.trim().split(/\s+/) : [];
  let width = null;
  let align = null;
  let valid = parts.length > 0;
  for (const part of parts) {
    const widthMatch = part.match(/^width=(\d{1,3})%$/);
    const alignMatch = part.match(/^align=(left|center|right)$/);
    if (widthMatch && width === null) {
      width = Math.min(100, Math.max(15, Number(widthMatch[1])));
    } else if (alignMatch && align === null) {
      align = alignMatch[1];
    } else {
      valid = false;
    }
  }
  if (valid) {
    const styles = [];
    if (width !== null) styles.push(`width:${width}%`);
    if (align === "left") styles.push("margin-left:0", "margin-right:auto");
    else if (align === "right") styles.push("margin-left:auto", "margin-right:0");
    else if (align === "center") styles.push("margin-left:auto", "margin-right:auto");
    if (styles.length) token.attrSet("style", styles.join(";"));
    token.attrs = (token.attrs || []).filter(([name]) => name !== "title");
  }
  return renderImage(tokens, idx, options, env, self);
};

export default function (eleventyConfig) {
  eleventyConfig.setLibrary("md", md);

  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addPlugin(rssPlugin, { timeZone: "UTC" });

  eleventyConfig.ignores.add("plans/**");
  eleventyConfig.ignores.add("BLOG.md");
  eleventyConfig.ignores.add("DESIGN.md");
  eleventyConfig.ignores.add("README*");
  eleventyConfig.ignores.add("tests/**");
  eleventyConfig.ignores.add("test/**");
  eleventyConfig.ignores.add("node_modules/**");
  eleventyConfig.ignores.add("_site/**");
  eleventyConfig.ignores.add(".github/**");

  eleventyConfig.addPreprocessor("validate-blog-post", "md", function (data) {
    if (!isPostFile(this.inputPath)) {
      return;
    }
    const folder = postFolderName(this.inputPath);
    parsePostDate(data.date, folder);
  });

  eleventyConfig.addCollection("posts", (collectionApi) => {
    const posts = collectionApi
      .getFilteredByGlob("posts/**/index.md")
      .filter((item) => item.data.draft !== true);

    for (const item of posts) {
      const folder = postFolderName(item.inputPath);
      parsePostDate(item.data.date, folder);
    }

    return posts.sort((a, b) => {
      const dateDiff = b.date - a.date;
      if (dateDiff !== 0) {
        return dateDiff;
      }
      return postSlug(a.inputPath).localeCompare(postSlug(b.inputPath));
    });
  });

  eleventyConfig.addFilter("postTitle", postTitle);
  eleventyConfig.addFilter("postDate", formatPostDate);
  eleventyConfig.addFilter("isoDate", isoDate);
  eleventyConfig.addFilter("excerpt", (html, length = 180) => stripHtml(html, length));
  eleventyConfig.addFilter("stripHtml", (html) => stripHtml(html));
  eleventyConfig.addFilter("isLongPost", isLongPost);
  eleventyConfig.addFilter("json", (value) => JSON.stringify(value));
  eleventyConfig.addFilter("resolvePostUrls", resolveRelativeUrls);

  eleventyConfig.addPassthroughCopy("assets");
  eleventyConfig.addPassthroughCopy("editor");
  eleventyConfig.addPassthroughCopy("index.html");
  eleventyConfig.addPassthroughCopy("posts/**/*", {
    mode: "html-relative",
    paths: ["posts"],
    failOnError: false,
  });

  return {
    dir: {
      input: ".",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    templateFormats: ["njk", "md"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: false,
  };
}
