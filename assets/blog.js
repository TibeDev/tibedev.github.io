(() => {
  const copyTimers = new WeakMap();
  const GRID_TWO_COLS = [[8,4],[4,8],[7,5],[5,7],[9,3],[3,9],[6,6]];
  const GRID_THREE_COLS = [[4,4,4]];
  const CARD_TONES = ["yellow","sky","mint","peach","amber","coral","beige"];
  let statusTimer;

  function hashString(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function layoutGrid(items) {
    if (!items.length) {
      return;
    }
    let index = 0;
    while (index < items.length) {
      const remaining = items.length - index;
      const seed = hashString(items[index].dataset.layoutKey || String(index));
      let count;
      if (remaining <= 3) {
        count = remaining;
      } else if (remaining === 4 || remaining === 6) {
        count = 2;
      } else {
        count = seed % 4 === 0 ? 3 : 2;
      }
      let spans;
      if (count === 1) {
        spans = [12];
      } else if (count === 3) {
        spans = GRID_THREE_COLS[(seed >>> 3) % GRID_THREE_COLS.length];
      } else {
        spans = GRID_TWO_COLS[(seed >>> 3) % GRID_TWO_COLS.length];
      }
      spans.forEach((span, offset) => {
        items[index + offset].dataset.gridSpan = String(span);
      });
      index += spans.length;
    }
    const toneStart = hashString(items[0].dataset.layoutKey || "blog") % CARD_TONES.length;
    items.forEach((item, index) => {
      item.dataset.tone = CARD_TONES[(toneStart + index) % CARD_TONES.length];
      item.dataset.tabletSpan =
        index === items.length - 1 && items.length % 2 === 1 ? "12" : "";
    });
  }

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

  function initCursor() {
    const root = document.documentElement;
    if (
      !matchMedia("(pointer:fine)").matches ||
      matchMedia("(prefers-reduced-motion:reduce)").matches
    ) {
      return;
    }
    const elements = Array.from(document.querySelectorAll(".cursor"));
    if (!elements.length) {
      return;
    }
    root.classList.add("has-cursor");
    let xPos = 0;
    let yPos = 0;
    let started = false;
    let raf = 0;
    let lastTime = 0;
    const cursors = elements.map((cursor) => {
      const duration = parseInt(cursor.dataset.duration, 10) || 0;
      cursor.style.transform = "translate(-50%, -50%)";
      cursor.style.position = "fixed";
      cursor.style.pointerEvents = "none";
      return { obj: cursor, duration, x: 0, y: 0 };
    });

    function tick(now) {
      const dt = Math.max(0, Math.min(now - lastTime, 64));
      lastTime = now;
      let moving = false;
      for (const cursor of cursors) {
        if (cursor.duration === 0) {
          cursor.x = xPos;
          cursor.y = yPos;
        } else {
          const k = 1 - Math.exp(-dt / (cursor.duration * 0.35));
          cursor.x += (xPos - cursor.x) * k;
          cursor.y += (yPos - cursor.y) * k;
          if (Math.abs(xPos - cursor.x) > 0.05 || Math.abs(yPos - cursor.y) > 0.05) {
            moving = true;
          } else {
            cursor.x = xPos;
            cursor.y = yPos;
          }
        }
        cursor.obj.style.left = `${cursor.x}px`;
        cursor.obj.style.top = `${cursor.y}px`;
      }
      raf = moving ? requestAnimationFrame(tick) : 0;
    }

    document.body.addEventListener("pointermove", (event) => {
      xPos = event.clientX;
      yPos = event.clientY;
      const target = event.target instanceof Element ? event.target : null;
      root.classList.toggle("cursor-cell", !!target?.closest("[data-post-item]"));
      root.classList.toggle("cursor-link", !!target?.closest("a,button"));
      if (!started) {
        started = true;
        for (const cursor of cursors) {
          cursor.x = xPos;
          cursor.y = yPos;
          cursor.obj.style.left = `${xPos}px`;
          cursor.obj.style.top = `${yPos}px`;
        }
        root.classList.add("cursor-visible");
      }
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    });
    root.addEventListener("mouseleave", () => root.classList.remove("cursor-visible"));
    root.addEventListener("mouseenter", () => {
      if (started) {
        root.classList.add("cursor-visible");
      }
    });
  }

  function initSearch() {
    const feed = document.querySelector("[data-post-feed]");
    const input = document.querySelector("[data-post-search]");
    const empty = document.querySelector("[data-search-empty]");
    if (!feed || !input) {
      return;
    }
    const items = Array.from(feed.querySelectorAll("[data-post-item]"));
    if (!items.length) {
      return;
    }
    const entries = items.map((item) => ({
      item,
      text: (item.dataset.search || "").toLowerCase(),
      kind: item.dataset.postKind || "blog",
    }));
    const filterButtons = Array.from(document.querySelectorAll("[data-kind-filter]"));
    let activeKind = "";

    function applySearch(query) {
      const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const visibleItems = [];
      for (const entry of entries) {
        const match =
          (!activeKind || entry.kind === activeKind) &&
          terms.every((term) => entry.text.includes(term));
        entry.item.hidden = !match;
        if (match) visibleItems.push(entry.item);
      }
      layoutGrid(visibleItems);
      if (empty) empty.hidden = visibleItems.length > 0;
    }

    for (const button of filterButtons) {
      button.addEventListener("click", () => {
        const kind = button.dataset.kindFilter || "";
        activeKind = activeKind === kind ? "" : kind;
        for (const item of filterButtons) {
          item.setAttribute("aria-pressed", String(item.dataset.kindFilter === activeKind));
        }
        applySearch(input.value);
      });
    }

    input.addEventListener("input", () => applySearch(input.value));
    applySearch(input.value);
  }

  function initViewToggle() {
    const page = document.querySelector("[data-blog-page]");
    const buttons = Array.from(document.querySelectorAll("[data-view-set]"));
    if (!page || !buttons.length) {
      return;
    }
    const allowed = new Set(["grid", "list"]);
    const storageKey = "tibedev:blog-view";
    const narrow = matchMedia("(max-width: 600px)");

    function readStored() {
      try {
        return localStorage.getItem(storageKey) || "";
      } catch {
        return "";
      }
    }

    function applyView(rawView, persist) {
      const view = narrow.matches ? "list" : allowed.has(rawView) ? rawView : "grid";
      page.dataset.view = view;
      for (const button of buttons) {
        button.setAttribute(
          "aria-pressed",
          button.dataset.viewSet === view ? "true" : "false"
        );
      }
      if (persist && !narrow.matches) {
        try {
          localStorage.setItem(storageKey, view);
        } catch {
        }
      }
    }

    for (const button of buttons) {
      button.addEventListener("click", () => applyView(button.dataset.viewSet || "", true));
    }

    narrow.addEventListener("change", () => applyView(readStored(), false));
    applyView(readStored(), false);
  }

  function initNav() {
    const toggle = document.querySelector(".nav-toggle");
    const header = toggle ? toggle.closest("header.nav") : null;
    if (!toggle || !header) {
      return;
    }
    function setOpen(open) {
      header.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "close" : "menu";
    }
    toggle.addEventListener("click", () => {
      setOpen(!header.classList.contains("nav-open"));
    });
    header.querySelectorAll("nav.main a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    });
    document.addEventListener("click", (event) => {
      if (!header.contains(event.target)) {
        setOpen(false);
      }
    });
  }

  initNav();
  initCursor();
  initSearch();
  initViewToggle();
})();
