# Blog guide

Posts live in `posts/` and publish at `/blog/<slug>/`. Each post is a folder whose name is its permanent slug:

```text
posts/
  hello-blog/
    index.md
    screenshot.webp
    slides.pdf
```

The starter post in `posts/hello-blog/` can be edited or deleted.

## New post

Copy this template into `posts/<slug>/index.md`:

```markdown
---
date: 2026-12-25
title: Optional long-post title
tags: [dev, notes]
draft: false
---

Write the post here.
```

For a quick note, omit `title` and the feed shows the date plus the full body. `date` is required. Use `YYYY-MM-DD` format; dates are ordered and displayed in UTC. `tags` is optional. Tags are trimmed, lowercased and deduplicated. Set `draft: true` to keep a post out of pages, the feed, filter chips and copied attachments.

## Images and files

Put images and downloads in the same folder as `index.md`. Use ordinary relative links and they work on GitHub, in a local editor and on the blog:

```markdown
![Screenshot of the app](screenshot.webp)

[Download the slides](slides.pdf)
```

Markdown supports headings, lists, links, images, file links, blockquotes, tables and fenced code blocks. Raw HTML is disabled. Add a language after the fence for syntax highlighting:

````markdown
```js
console.log("hello");
```
````

## Commands

```sh
npm install
npm run dev
npm run build
```

`npm run dev` starts Eleventy's local server. `npm run build` writes the static site to `_site/`.

## Publishing

Push to `master` to run `.github/workflows/pages.yml`, which builds the site and deploys `_site/` with GitHub Actions. The repository must use GitHub Actions as its Pages source. If it still uses the legacy branch source, switch it once in GitHub under **Settings → Pages → Build and deployment → Source: GitHub Actions**, or run:

```sh
gh api -X PUT repos/TibeDev/tibedev.github.io/pages -f build_type=workflow
```

The RSS feed is at `/blog/feed.xml`.
