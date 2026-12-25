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
draft: false
---

Write the post here.
```

For a quick note, omit `title` and the feed shows the date plus the full body. `date` is required for hand-written posts; the web editor stamps today's date when you press **upload post**. Use `YYYY-MM-DD` format; dates are ordered and displayed in UTC. Set `draft: true` to keep a post out of pages, the feed, search and copied attachments.

## Rich editor

Open `/editor/` on the site (or `http://localhost:8080/editor/` while `npm run dev` runs) for a WYSIWYG editor. It writes the same Markdown posts in this repository.

1. Open `/editor/` and choose **login with GitHub**. Only the **TibeDev** GitHub account unlocks it.
2. Write a post with the icon toolbar. Click the image or file icon, paste, or drag files in. Drag an image by its grip to move it between blocks. Drag its orange corner handle to resize it.
3. Press **upload post**. This commits a new `posts/<slug>/index.md` folder and its images and files to `master` with the GitHub API. GitHub Pages rebuilds the site automatically.

The login token stays only in browser session storage for the editor tab and is sent only to `api.github.com`. **log out** clears the token and draft. The static `/editor/` files are still public on GitHub Pages; no token or secret is stored in them.

### GitHub login setup (one time)

GitHub Pages cannot exchange a GitHub OAuth code by itself, so two small Vercel serverless functions hold the OAuth client secret. GitHub login is disabled until the service URL is set in the `editor-oauth-worker` meta tag in `editor/index.html` and the environment variables exist.

1. Create a GitHub OAuth App while signed in as **TibeDev**: open <https://github.com/settings/applications/new> and set:
   - **Application name**: `TibeDev blog editor`
   - **Homepage URL**: `https://tibedev.github.io/editor/`
   - **Authorization callback URL** (Redirect URI): `https://tibedev-editor-oauth.vercel.app/callback`

   Register the app, copy its **Client ID**, and generate a **Client Secret**.

2. Add both values as Production environment variables for the Vercel project `tibedev-editor-oauth`, either in Vercel Project Settings → Environment Variables or with the CLI (paste when prompted; never commit them):

   ```sh
   cd vercel
   npx vercel env add GITHUB_CLIENT_ID production
   npx vercel env add GITHUB_CLIENT_SECRET production
   ```

3. Deploy the functions in `vercel/` (a redeploy is also required after changing environment variables):

   ```sh
   npx vercel deploy --prod
   ```

4. Confirm `editor/index.html` points at the deployed origin:

   ```html
   <meta name="editor-oauth-worker" content="https://tibedev-editor-oauth.vercel.app">
   ```

   Commit and push to `master` so GitHub Pages publishes the page.

The login service only accepts origins `https://tibedev.github.io`, `http://localhost:8080`, and `http://127.0.0.1:8080`. It verifies the signed login state, exchanges the GitHub code for a token, checks that the token belongs to `TibeDev`, and sends the token to the editor window only after that check. The OAuth grant requests `read:user` and `public_repo` scopes. To revoke it later, use GitHub **Settings → Applications → Authorized OAuth Apps**.

Leave the title empty for a quick note. The date and URL id are generated automatically: the title becomes the blog address (`posts/my-post/index.md` → `/blog/my-post/`), untitled notes become `note-YYYY-MM-DD`, and repeated names get `-2`, `-3`, and so on. Draft posts stay out of the built site until `draft` is removed.

Images keep their width and alignment in ordinary Markdown using optional percentage and alignment titles:

```markdown
![Screenshot of the app](screenshot.webp "width=60% align=left")
```

Supported title values are `width=15%` through `width=100%` and `align=left`, `align=center`, or `align=right`. Center is the default. Images can also sit inside table cells.

The editor saves an unfinished draft in this browser's local storage shortly after each change, so refreshing the page restores the title, body, draft state, and attached images or files. The draft is removed after a successful upload or **log out**; it stays on this device only, never on GitHub. Very large images or files can exceed the browser storage limit, so keep the tab open until you publish if the editor reports a storage error.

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
npm run releases
```

`npm run dev` starts Eleventy's local server at `http://localhost:8080`; open `/blog/` or `/editor/`. The editor's **upload post** action always commits to `master` through GitHub, even when opened locally, so use `git pull` afterwards. `npm run build` writes the static site to `_site/`.

## Publishing

Push to `master` to run `.github/workflows/pages.yml`, which builds the site and deploys `_site/` with GitHub Actions. The repository must use GitHub Actions as its Pages source. If it still uses the legacy branch source, switch it once in GitHub under **Settings → Pages → Build and deployment → Source: GitHub Actions**, or run:

```sh
gh api -X PUT repos/TibeDev/tibedev.github.io/pages -f build_type=workflow
```

The RSS feed is at `/blog/feed.xml`.

## Release posts

New GitHub Releases from TibeDev repositories become blog posts automatically. Drafts and prereleases are ignored. The hourly workflow `.github/workflows/releases.yml` checks for new releases; start it manually from **Actions → Publish release blog posts** or with:

```sh
gh workflow run releases.yml --ref master
```

Each published release creates `posts/release-<repo>-<tag>/index.md` with `release: true`, the release notes as its body, and a link to the GitHub release. `.github/release-state.json` records processed releases so each release publishes once. Existing releases are already marked as processed in this file, so only releases published after setup become posts. Keep the state file. Run the same sync locally with `npm run releases`.

The blog filters `blogs` and `releases` combine with search. `release: true` is hidden metadata only; release cards get no visible tag or badge.

To include private repositories and avoid public API rate limits, create a fine-grained read-only token with access to your repositories (Contents: Read and Metadata: Read) and save it as the repository secret `RELEASES_TOKEN`:

```sh
gh secret set RELEASES_TOKEN --repo TibeDev/tibedev.github.io
```

Without the secret, the workflow checks public repositories only.
