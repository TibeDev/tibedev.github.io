import {
  formatPostDate,
  plainTextFromMarkdown,
  postSlug,
  postTitle,
} from "../lib/blog.js";

export default {
  layout: "post.njk",
  activePage: "blog",
  bodyClass: "blog-post",
  ogType: "article",
  showRss: true,
  eleventyComputed: {
    permalink(data) {
      if (data.draft === true) {
        return false;
      }
      return `/blog/${postSlug(data.page.inputPath)}/index.html`;
    },
    eleventyExcludeFromCollections(data) {
      return data.draft === true;
    },
    documentTitle(data) {
      const title = postTitle(data.title);
      if (title) {
        return `${title} — Tibe Van den Brande`;
      }
      return `Note — ${formatPostDate(data.page.date)} — Tibe Van den Brande`;
    },
    metaDescription(data) {
      const text = plainTextFromMarkdown(data.page.rawInput || "", 160);
      if (text) {
        return text;
      }
      const title = postTitle(data.title);
      if (title) {
        return `${title} — a post on Tibe Van den Brande's blog.`;
      }
      return `A note from ${formatPostDate(data.page.date)} on Tibe Van den Brande's blog.`;
    },
  },
};
