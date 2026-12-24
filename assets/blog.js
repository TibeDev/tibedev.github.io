(() => {
  const copyTimers = new WeakMap();
  let statusTimer;

  function announceCopy(button) {
    const status = document.getElementById("copy-status");
    if (status) {
      status.textContent = "Link copied";
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => {
        status.textContent = "";
      }, 2000);
    }
    if (button) {
      button.classList.add("is-copied");
      button.textContent = "copied";
      clearTimeout(copyTimers.get(button));
      copyTimers.set(
        button,
        setTimeout(() => {
          button.classList.remove("is-copied");
          button.textContent = "copy link";
        }, 2000)
      );
    }
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
      }
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.className = "copy-fallback";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    textarea.remove();
    if (!copied) {
      window.prompt("Copy this link:", text);
    }
    return true;
  }

  document.addEventListener("click", async (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-copy-url]") : null;
    if (!target) {
      return;
    }
    const url = target.dataset.copyUrl;
    if (!url) {
      return;
    }
    await copyText(url);
    announceCopy(target);
  });

  function initTagFilter() {
    const feed = document.querySelector("[data-post-feed]");
    if (!feed) {
      return;
    }
    const items = Array.from(feed.querySelectorAll("[data-post-item]"));
    const buttons = Array.from(document.querySelectorAll("[data-tag-filter]"));
    const countEl = document.querySelector("[data-filter-count]");
    if (!items.length || !buttons.length) {
      return;
    }
    const tags = new Set(
      buttons.map((button) => button.dataset.tagFilter || "").filter(Boolean)
    );

    function applyTag(rawTag, syncUrl) {
      const tag = rawTag && tags.has(rawTag) ? rawTag : "";
      let visible = 0;
      for (const item of items) {
        let itemTags = [];
        try {
          itemTags = JSON.parse(item.dataset.tags || "[]");
        } catch {
          itemTags = [];
        }
        const match = !tag || (Array.isArray(itemTags) && itemTags.includes(tag));
        item.hidden = !match;
        if (match) {
          visible += 1;
        }
      }
      for (const button of buttons) {
        button.setAttribute(
          "aria-pressed",
          (button.dataset.tagFilter || "") === tag ? "true" : "false"
        );
      }
      if (countEl) {
        const noun = items.length === 1 ? "post" : "posts";
        countEl.textContent = `showing ${visible} of ${items.length} ${noun}`;
      }
      if (syncUrl) {
        const url = new URL(window.location.href);
        if (tag) {
          url.searchParams.set("tag", tag);
        } else {
          url.searchParams.delete("tag");
        }
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    }

    for (const button of buttons) {
      button.addEventListener("click", () => applyTag(button.dataset.tagFilter || "", true));
    }

    const initial = new URLSearchParams(window.location.search).get("tag") || "";
    if (initial && tags.has(initial)) {
      applyTag(initial, false);
    } else if (initial) {
      applyTag("", true);
    } else {
      applyTag("", false);
    }
  }

  function initActivity() {
    const root = document.querySelector("[data-github-activity]");
    if (!root) {
      return;
    }
    const host = root.querySelector("[data-activity-list]");
    if (!host) {
      return;
    }

    const GITHUB_USER = "TibeDev";
    const EVENTS_URL = `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=30`;
    const CACHE_KEY = "tibedev:github-activity:v1";
    const CACHE_TTL = 10 * 60 * 1000;
    const MAX_ITEMS = 6;
    const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

    function readCache() {
      try {
        const raw = window.localStorage.getItem(CACHE_KEY);
        if (!raw) {
          return null;
        }
        const parsed = JSON.parse(raw);
        if (
          !parsed ||
          typeof parsed !== "object" ||
          typeof parsed.fetchedAt !== "number" ||
          !Array.isArray(parsed.items)
        ) {
          return null;
        }
        return parsed;
      } catch {
        return null;
      }
    }

    function writeCache(items) {
      try {
        window.localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ fetchedAt: Date.now(), items })
        );
      } catch {
      }
    }

    function safeRepo(name) {
      if (typeof name !== "string") {
        return null;
      }
      const match = name.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
      if (!match || match[1].toLowerCase() !== GITHUB_USER.toLowerCase()) {
        return null;
      }
      return { full: `${match[1]}/${match[2]}`, name: match[2] };
    }

    function safeGithubUrl(value) {
      if (typeof value !== "string") {
        return null;
      }
      try {
        const url = new URL(value);
        const owner = url.pathname.split("/")[1] || "";
        if (
          url.origin !== "https://github.com" ||
          owner.toLowerCase() !== GITHUB_USER.toLowerCase()
        ) {
          return null;
        }
        return url.href;
      } catch {
        return null;
      }
    }

    function mapEvent(event, repo) {
      const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
      if (event.type === "PushEvent") {
        const commits = Array.isArray(payload.commits) ? payload.commits : [];
        const commit = commits[commits.length - 1] || {};
        const shaSource =
          typeof commit.sha === "string" && /^[0-9a-f]{7,40}$/i.test(commit.sha)
            ? commit.sha
            : typeof payload.head === "string" && /^[0-9a-f]{7,40}$/i.test(payload.head)
              ? payload.head
              : "";
        if (!shaSource) {
          return null;
        }
        const message =
          typeof commit.message === "string" ? commit.message.split("\n")[0].trim() : "";
        const shortSha = shaSource.slice(0, 7);
        return {
          action: message ? `pushed ${shortSha}: ${message}` : `pushed ${shortSha}`,
          url: `https://github.com/${repo.full}/commit/${shaSource}`,
        };
      }
      if (event.type === "CreateEvent") {
        const ref = typeof payload.ref === "string" ? payload.ref.trim() : "";
        if (!ref) {
          return null;
        }
        const encoded = ref.split("/").map(encodeURIComponent).join("/");
        if (payload.ref_type === "branch") {
          return {
            action: `created branch ${ref}`,
            url: `https://github.com/${repo.full}/tree/${encoded}`,
          };
        }
        if (payload.ref_type === "tag") {
          return {
            action: `created tag ${ref}`,
            url: `https://github.com/${repo.full}/releases/tag/${encoded}`,
          };
        }
        return null;
      }
      if (event.type === "PullRequestEvent") {
        const pr = payload.pull_request && typeof payload.pull_request === "object" ? payload.pull_request : {};
        const number = Number.isInteger(payload.number)
          ? payload.number
          : Number.isInteger(pr.number)
            ? pr.number
            : null;
        if (!number || number < 1) {
          return null;
        }
        let verb;
        if (payload.action === "opened") {
          verb = "opened";
        } else if (payload.action === "reopened") {
          verb = "reopened";
        } else if (payload.action === "closed") {
          verb = pr.merged ? "merged" : "closed";
        } else {
          return null;
        }
        const title = typeof pr.title === "string" ? pr.title.trim() : "";
        return {
          action: title
            ? `${verb} pull request #${number}: ${title}`
            : `${verb} pull request #${number}`,
          url: `https://github.com/${repo.full}/pull/${number}`,
        };
      }
      if (event.type === "ReleaseEvent") {
        if (payload.action !== "published") {
          return null;
        }
        const release = payload.release && typeof payload.release === "object" ? payload.release : {};
        const tag = typeof release.tag_name === "string" ? release.tag_name.trim() : "";
        if (!tag) {
          return null;
        }
        const name =
          typeof release.name === "string" && release.name.trim() ? release.name.trim() : tag;
        const encoded = tag.split("/").map(encodeURIComponent).join("/");
        return {
          action: `published release ${name}`,
          url: `https://github.com/${repo.full}/releases/tag/${encoded}`,
        };
      }
      return null;
    }

    function mapEvents(events) {
      const items = [];
      for (const event of events) {
        if (!event || typeof event !== "object") {
          continue;
        }
        const repo = safeRepo(event.repo && event.repo.name);
        if (!repo) {
          continue;
        }
        const createdAt = new Date(event.created_at);
        if (Number.isNaN(createdAt.getTime())) {
          continue;
        }
        const mapped = mapEvent(event, repo);
        if (!mapped) {
          continue;
        }
        const url = safeGithubUrl(mapped.url);
        if (!url) {
          continue;
        }
        items.push({
          repo: repo.full,
          action: mapped.action,
          url,
          createdAt: createdAt.toISOString(),
        });
        if (items.length >= MAX_ITEMS) {
          break;
        }
      }
      return items;
    }

    function relativeTime(date) {
      const diff = date.getTime() - Date.now();
      const abs = Math.abs(diff);
      const units = [
        ["year", 31536000000],
        ["month", 2592000000],
        ["week", 604800000],
        ["day", 86400000],
        ["hour", 3600000],
        ["minute", 60000],
      ];
      for (const [unit, ms] of units) {
        if (abs >= ms) {
          return rtf.format(Math.round(diff / ms), unit);
        }
      }
      return rtf.format(Math.round(diff / 1000), "second");
    }

    function setHostBusy(busy) {
      host.setAttribute("aria-busy", busy ? "true" : "false");
    }

    function renderFallback() {
      setHostBusy(false);
      host.replaceChildren();
      const message = document.createElement("p");
      message.className = "activity-status mono";
      message.append("Couldn't load recent GitHub activity right now. ");
      const link = document.createElement("a");
      link.href = `https://github.com/${GITHUB_USER}`;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "View on GitHub ↗";
      message.append(link);
      host.append(message);
    }

    function renderItems(items) {
      setHostBusy(false);
      host.replaceChildren();
      const valid = items.slice(0, MAX_ITEMS);
      if (!valid.length) {
        const message = document.createElement("p");
        message.className = "activity-status mono";
        message.append("No recent public activity. ");
        const link = document.createElement("a");
        link.href = `https://github.com/${GITHUB_USER}`;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "Visit GitHub ↗";
        message.append(link);
        host.append(message);
        return;
      }
      const list = document.createElement("ul");
      list.className = "activity-list";
      for (const item of valid) {
        const created = new Date(item.createdAt);
        if (Number.isNaN(created.getTime())) {
          continue;
        }
        const repoUrl = safeGithubUrl(`https://github.com/${item.repo}`);
        const actionUrl = safeGithubUrl(item.url);
        if (!repoUrl) {
          continue;
        }
        const listItem = document.createElement("li");
        listItem.className = "activity-item";

        const top = document.createElement("div");
        top.className = "activity-top";
        const repoLink = document.createElement("a");
        repoLink.className = "activity-repo";
        repoLink.href = repoUrl;
        repoLink.target = "_blank";
        repoLink.rel = "noopener";
        repoLink.textContent = String(item.repo);
        const time = document.createElement("time");
        time.className = "activity-time";
        time.dateTime = created.toISOString();
        time.textContent = relativeTime(created);
        top.append(repoLink, time);

        const action = document.createElement(actionUrl ? "a" : "span");
        action.className = "activity-action";
        if (actionUrl) {
          action.href = actionUrl;
          action.target = "_blank";
          action.rel = "noopener";
        }
        action.textContent = String(item.action);

        listItem.append(top, action);
        list.append(listItem);
      }
      if (!list.children.length) {
        renderFallback();
        return;
      }
      host.append(list);
    }

    async function load() {
      const cached = readCache();
      const now = Date.now();
      if (cached && now - cached.fetchedAt < CACHE_TTL && now >= cached.fetchedAt) {
        renderItems(cached.items);
        return;
      }
      if (typeof window.fetch !== "function") {
        if (cached) {
          renderItems(cached.items);
        } else {
          renderFallback();
        }
        return;
      }
      try {
        // shortcut: unauthenticated GitHub events API is limited to 60 requests/hour per IP; the 10-minute cache keeps normal visits well below it, add a token-backed proxy if traffic grows.
        const response = await window.fetch(EVENTS_URL, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) {
          throw new Error(`GitHub API responded ${response.status}`);
        }
        const events = await response.json();
        if (!Array.isArray(events)) {
          throw new Error("Unexpected GitHub response");
        }
        const items = mapEvents(events);
        writeCache(items);
        renderItems(items);
      } catch {
        if (cached) {
          renderItems(cached.items);
        } else {
          renderFallback();
        }
      }
    }

    load();
  }

  initTagFilter();
  initActivity();
})();
