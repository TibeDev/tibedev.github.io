import markdownIt from "markdown-it";
import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import rssPlugin from "@11ty/eleventy-plugin-rss";

import {
  formatPostDate,
  isPostFile,
  isoDate,
  normalizeTags,
  parsePostDate,
  postFolderName,
  postSlug,
  postTitle,
  resolveRelativeUrls,
  stripHtml,
} from "./lib/blog.js";

export default function (eleventyConfig) {
  eleventyConfig.setLibrary(
    "md",
    markdownIt({
      html: false,
      linkify: true,
      typographer: true,
    })
  );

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
    normalizeTags(data.tags, folder);
  });

  eleventyConfig.addCollection("posts", (collectionApi) => {
    const posts = collectionApi
      .getFilteredByGlob("posts/**/index.md")
      .filter((item) => item.data.draft !== true);

    for (const item of posts) {
      const folder = postFolderName(item.inputPath);
      parsePostDate(item.data.date, folder);
      normalizeTags(item.data.tags, folder);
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
  eleventyConfig.addFilter("postTags", (value) => normalizeTags(value));
  eleventyConfig.addFilter("tagCounts", (posts) => {
    const counts = new Map();
    for (const post of posts || []) {
      for (const tag of normalizeTags(post.data.tags)) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  });
  eleventyConfig.addFilter("postDate", formatPostDate);
  eleventyConfig.addFilter("isoDate", isoDate);
  eleventyConfig.addFilter("excerpt", (html, length = 180) => stripHtml(html, length));
  eleventyConfig.addFilter("json", (value) => JSON.stringify(value));
  eleventyConfig.addFilter("resolvePostUrls", resolveRelativeUrls);

  eleventyConfig.addPassthroughCopy("assets");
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
