# Add a personal blog to tibedev.github.io

## Goal

Add a free, low-friction blog at `/blog/` for random notes and longer articles, without changing the existing homepage beyond a navigation link. Every post has a stable shareable URL, and a sidebar card shows recent public GitHub activity.

## Confirmed requirements

- Separate `/blog/` page in the existing paper, ink and orange visual language.
- Newest-first feed with tag filter chips. Long posts have titles; quick notes may omit the title and show date plus body.
- Every article and quick note has its own stable page at `/blog/<slug>/`.
- Each feed item includes a copy-link control that copies that post's canonical URL and confirms the copy. The post page also offers the same control.
- Markdown supports headings, lists, links, images, download links for local files, quotes, tables and syntax-highlighted fenced code blocks.
- Each post is a folder with its Markdown file and any images or files beside it. Relative links such as `![screenshot](screenshot.webp)` and `[slides](slides.pdf)` work from both github.com and a local editor.
- Front matter: required `date`; optional `title`, `tags` array, `draft: true`.
- Drafts are excluded from pages, feed, tag filters and copied attachments.
- RSS feed at `/blog/feed.xml`.
- GitHub activity card appears only on the blog page: sidebar on desktop, stacked near the feed on mobile. It shows recent public commits, branches, pull requests and releases across `TibeDev` repos. No access token; graceful failure state.
- No comments, reactions, accounts, search, dark mode, raw HTML embeds, analytics or admin panel.
- Free hosting on GitHub Pages. Publishing is committing to `master`.

## Repository findings

- Current site is a single 855-line hand-written `index.html` with inline CSS and JavaScript, plus `assets/`. No build system, `package.json` or `.github/workflows`.
- `origin` is `https://github.com/TibeDev/tibedev.github.io.git`; current branch is `master`.
- GitHub Pages is configured with `build_type: legacy`, deploying `master` at `/`. Adding a build output requires switching Pages to GitHub Actions deployment.
- Design tokens live in `index.html`: paper `#f5f3ee`, ink `#141310`, grey `#6f6e66`, line `#ddd9cd`, accent `#ff4d00`, cream `#fffdf7`, code background `#171912`.
- `DESIGN.md` names Space Grotesk, but the actual site loads and uses Plus Jakarta Sans plus JetBrains Mono. Follow the running site's fonts so the blog matches, and do not restyle the homepage.
- Existing navigation is a sticky pill with `work`, `about`, `contact`; adding `blog` makes four items. Mobile spacing must be checked at 360px and below.

## Architecture

Use Eleventy 3.2.0 as a build-time static site generator, Markdown rendered to HTML at build time, no client-side Markdown library and no backend. Pin dependencies in `package.json` with a lockfile.

Why this over alternatives:

- Client-side Markdown fetching would need a post manifest, expose raw Markdown, weaken SEO and sharing previews, and make drafts harder to keep private.
- A hosted CMS adds third-party login/setup and cost for no needed feature.
- Eleventy keeps output as plain static HTML/CSS/JS on GitHub Pages and handles Markdown, layouts, collections, RSS and syntax highlighting with little custom code.

Dependencies:

- `@11ty/eleventy@3.2.0`
- `markdown-it@15.2.1` (configured through Eleventy)
- `@11ty/eleventy-plugin-syntaxhighlight@5.0.2`
- `@11ty/eleventy-plugin-rss@4.0.1`
- `gray-matter` only if needed for a build helper; prefer Eleventy's own data cascade.

Scripts: `npm run build` produces `_site/`; `npm run dev` runs Eleventy's dev server. Commit `package-lock.json`, ignore `node_modules/` and `_site/`.

## Content model and URLs

Post layout:

```text
posts/
  hello-blog/
    index.md
    screenshot.webp
    slides.pdf
```

Example front matter:

```yaml
---
date: 2026-12-25
title: Optional long-post title
tags: [dev, notes]
draft: false
---
```

- Folder name is the slug. `/blog/<slug>/` is permanent and independent of title, date or tags.
- `date` drives ordering and display; parse and format in UTC to avoid off-by-one dates. Same-date posts sort by slug for deterministic output.
- Untitled posts render the date as the visible header and full body in the feed. Titled posts render title, excerpt and a read link.
- Tags normalize to trimmed lowercase strings; the blog collects unique tags and counts for filter chips. Filtering is client-side over rendered posts with buttons (`aria-pressed`, live count). Filters preserve all posts without JavaScript. Store the active tag in `?tag=<tag>` with `history.replaceState` so filtered views reload and share correctly; copy-link still copies the post's canonical URL without the query.
- Ignore empty/duplicate tags and reject posts with missing or invalid dates during build with a clear error naming the post folder.

Eleventy structure:

- `eleventy.config.js`: input root `.`, output `_site`, only process `njk` and `md`; ignore `plans`, `README`, `DESIGN.md`, tests and dependency files.
- Disable template evaluation inside Markdown content so code/braces are never interpreted as Nunjucks. Enable `markdown-it` with `html: false` (no raw HTML/script injection), linkify and typographer, plus the syntax-highlight plugin. Style code using existing dark `#171912` mock-window language instead of shipping a generic light theme.
- `_data/site.json`: site URL `https://tibedev.github.io`, title, description, GitHub username `TibeDev`.
- `_includes/layout.njk` (shared head/nav/footer), `_includes/post-card.njk` or equivalent macro.
- `blog.njk` with permalink `/blog/index.html` lists published posts; directory data for posts sets `layout` and permalink `/blog/{{ page.fileSlug }}/index.html`.
- `feed.njk` with permalink `/blog/feed.xml`.
- A custom `posts` collection filters `draft !== true` and sorts newest first. Drafts also get `permalink: false` and `eleventyExcludeFromCollections: true` in computed data so no page or tag collection leaks them.
- Static files: passthrough copy `assets/`, `index.html`, `assets/blog.css`, and attachment files referenced by rendered posts. Use Eleventy 3.2's `mode: "html-relative"` passthrough copy for `posts/**/*` so only attachments referenced in published HTML land beside `/blog/<slug>/index.html`; this naturally excludes unreferenced and draft attachments. Verify during implementation that local dev and production builds copy relative images and file links; if the HTML-relative mode does not cover a required reference (for example links only inside RSS), add an explicit build helper that copies published post attachments and skips draft folders.
- Add `.nojekyll` to `_site` in build output if needed.

## Blog UI and behavior

### Blog index `/blog/`

- Reuse the sticky pill nav pattern: logo links to `/`, main links point to `/#work`, `/#about`, `/blog/` (active), `/#contact`. Adjust mobile nav padding/letter spacing so four links fit narrow screens.
- Editorial header and post list on warm paper, using accent sparingly. Feed rows use dividers, mono dates/tags and large titles, not identical boxed cards.
- Titled article item: date, title, tags, excerpt, "read post", copy-link button, link to full post.
- Untitled note item: date, tags, full rendered body, direct permalink on date, copy-link button.
- Copy-link button: copies absolute canonical URL from the post link (`/blog/<slug>/`), not `location.href`; handles Clipboard API failure with a fallback selection/prompt; announces "Link copied" in an `aria-live="polite"` region and resets after about 2 seconds. No toast library.
- Empty state when there are no published posts: quiet paper message and link to add a post; no fake filler text in production.
- Images in posts are responsive, preserve aspect ratio, have alt text from Markdown, and never overflow. Attach-file links remain recognizable links. Tables and code blocks scroll horizontally on mobile instead of widening the page.
- Reduced-motion users get no reveal animation; focus styles use the existing orange outline.

### Post page `/blog/<slug>/`

- Full post with back link to `/blog/`, date, optional title, tags and copy-link button.
- Reading width around `68ch`; prose typography consistent with the site. Code blocks use JetBrains Mono on dark field; inline code on warm tint.
- Canonical link, descriptive `<title>`, meta description and Open Graph title/description/type/URL for link previews. No dynamic OG image service.
- Draft URL returns the normal GitHub Pages 404.

### GitHub activity card

- Blog-only `<aside>`; CSS grid puts it in a ~300px right column on desktop (`>= 960px`) and stacks it below the post list (or immediately after the blog intro without pushing posts far down) on mobile. No card on homepage.
- Client script fetches `GET https://api.github.com/users/TibeDev/events/public?per_page=30` with `Accept: application/vnd.github+json`; no token, no third-party library.
- Map only relevant event types:
  - `PushEvent`: pushed to repo, commit message and short SHA, link to commit.
  - `CreateEvent`: created branch/tag, link to repo/tree or tag.
  - `PullRequestEvent`: opened/closed/merged pull request, link to PR.
  - `ReleaseEvent`: published release, link to release.
- Show up to 6 newest items with repo name, short action line and relative time using `<time datetime>` and `Intl.RelativeTimeFormat`. Build DOM with `textContent` and validated `https://github.com/...` URLs; never inject API strings through `innerHTML`.
- Cache the mapped result in `localStorage` for 10 minutes; on API/rate-limit/network failure show stale cached data if available, otherwise a short message and link to `https://github.com/TibeDev`. `<noscript>` also points to the GitHub profile.
- Unauthenticated GitHub API limit is 60 requests/hour per IP; caching keeps normal visits well below it. Document this known limit near the fetch code using a `shortcut:` comment.

## RSS and sharing

- `/blog/feed.xml` is valid RSS 2.0: channel title, site link, description; newest-first published items only; absolute post URLs as GUID/permalink; post title or `Note — <date>` for untitled posts; RFC 822 dates; absolute URLs inside item content. Use the Eleventy RSS plugin filters to absolutize relative links/images.
- Add RSS autodiscovery `<link rel="alternate" type="application/rss+xml" ...>` to blog and post pages.
- Blog index and post pages set canonical URLs with trailing slash.

## Publishing workflow and docs

- Add root `BLOG.md` quick guide with copy-paste folder and front-matter template, relative image/file examples, available fields, draft behavior and `npm run dev`/`npm run build` commands.
- Include one short published starter post in `posts/hello-blog/` so the feed and UI have real content and build checks can assert against it. Keep it clearly deletable in `BLOG.md`; do not invent personal claims.
- Homepage `index.html`: only add `blog` to the main nav; leave existing markup, styles, scripts and project content intact. Footer may link to `/blog/` if it fits without layout changes.
- Add `.github/workflows/pages.yml`: trigger on push to `master` and `workflow_dispatch`; `contents: read`, `pages: write`, `id-token: write`; concurrency group `pages`; checkout, setup Node 22 with npm cache, `npm ci`, `npm run build`, configure Pages, upload `_site`, deploy. Use current major versions of official GitHub Pages actions.
- Switch repository Pages source from legacy branch to GitHub Actions (`gh api -X PUT repos/TibeDev/tibedev.github.io/pages -f build_type=workflow`) or give the exact repository settings step if credentials lack permission. Do not push during implementation unless the user asks; document the setting change needed before the first Actions deploy.

## Phases

1. **Scaffold build**: add `package.json`, lockfile, `.gitignore`, `eleventy.config.js`, site data, shared layout/partials, `assets/blog.css`, `assets/blog.js`. Confirm `npm run build` copies the existing homepage/assets unchanged.
2. **Post pipeline**: implement post collection, computed draft exclusion/sorting/tags, Markdown rendering/configuration, syntax highlighting, post permalinks, attachment passthrough, validation errors.
3. **Blog and post UI**: build `/blog/` feed, tag filter and query state, copy-link behavior, empty state, post page, responsive design and accessibility following `DESIGN.md`.
4. **Activity card**: implement fetch, event mapping, safe DOM rendering, cache/fallback/noscript and responsive placement.
5. **RSS and metadata**: generate `feed.xml`, absolute item links/content, autodiscovery, canonical/Open Graph tags.
6. **Integration**: add homepage nav link, starter post, `BLOG.md`, GitHub Actions workflow, Pages configuration notes.
7. **Verify**: build, inspect output, run accessibility/responsive UI check, test repository Pages deployment path.

## Verification and acceptance criteria

- `npm ci && npm run build` succeeds from a clean lockfile; required external network is only Google Fonts at runtime and GitHub API in browser.
- `_site/index.html` matches original site except the blog nav link; existing portfolio assets and interactive sections still work.
- `_site/blog/index.html` lists all and only published posts newest first; filter chips update visible posts, `aria-pressed`, and `?tag=`.
- A titled article, an untitled note, multiple tags, a draft post, a relative image and a downloadable attachment exercise every path. Assert:
  - titled and untitled post pages exist at `/blog/<slug>/` and include correct title/date/body;
  - draft page does not exist and draft title/body/tag/attachments do not appear anywhere in `_site`;
  - relative image and file links resolve from the post URL and files are copied;
  - code block contains highlighted markup, raw `<script>` in Markdown stays escaped/inert;
  - feed is well-formed XML, excludes drafts, uses absolute links, and feed readers can resolve images/links;
  - copy-link control copies exact canonical post URL from feed and post page and announces success;
  - activity card renders mapped items safely, caches, and shows fallback when request fails (test with mocked fetch/offline);
  - no console errors, no horizontal overflow at 360px, keyboard focus visible on all controls, reduced-motion disables animation.
- UI check in a headless browser: start dev server only after user confirmation, screenshot `/blog/`, an article, an untitled note, filtered view, post page, mobile layout and activity fallback; report console errors.
- Deployment check after user pushes: GitHub Actions build succeeds and Pages source is GitHub Actions; live `/blog/` and an RSS reader URL return 200. If Pages setting cannot be changed from this session, report exact remaining manual step.

## Risks and mitigations

- **Pages source still legacy**: build artifacts will not serve until repository Pages source is switched to GitHub Actions. Perform setting change explicitly and verify live deployment.
- **Draft leaks**: drafts could appear in collections or assets. Filter computed data and exclude draft attachments; test for absence across `_site`.
- **GitHub API rate limits/outage**: cache results and provide fallback; keep the rest of the blog independent of the card.
- **Markdown HTML injection**: disable raw HTML and do not evaluate template syntax inside Markdown.
- **Relative links in RSS**: feed readers need absolute URLs; use RSS plugin absolutization and verify.
- **Nav crowding on mobile**: four links at 360px need padding adjustments and visual check.
- **Design-doc font mismatch**: `DESIGN.md` says Space Grotesk while live CSS uses Plus Jakarta Sans. Keep live site typography for consistency; do not silently restyle homepage.

## Assumptions

- GitHub Pages repository setting can be updated to GitHub Actions; if not, the implementation reports the manual step instead of committing generated output.
- One short starter post is acceptable; user can delete or rewrite it.
- No pagination is needed initially; the feed renders all published posts. Add pagination only if post count makes the page unwieldy.
- Activity card displays public GitHub events only; private repo activity is intentionally absent.
