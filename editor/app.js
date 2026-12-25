const OWNER = "TibeDev";
const REPO = "tibedev.github.io";
const BRANCH = "master";
const TOKEN_KEY = "tibedev:editor-token";
const SITE_URL = "https://tibedev.github.io";

const $ = (id) => document.getElementById(id);
const titleInput = $("title");
const draftInput = $("draft");
const editor = $("editor");
const toolbar = $("toolbar");
const dropLine = $("drop-line");
const shell = editor.closest(".editor-shell");
const result = $("result");
const uploadBtn = $("upload-btn");
const imageInput = $("image-input");
const fileInput = $("file-input");
const connectBtn = $("connect-btn");
const lockMessage = $("lock-message");
const lockError = $("lock-error");
const lockConnectBtn = $("lock-connect-btn");
const oauthMeta = document.querySelector('meta[name="editor-oauth-worker"]');
const linkDialog = $("link-dialog");
const linkForm = $("link-form");
const linkUrlInput = $("link-url");
const linkError = $("link-error");

const BLOCKED_EXTENSIONS = new Set([".html", ".htm", ".js", ".mjs", ".cjs", ".exe", ".sh", ".bat", ".cmd"]);
const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;
const MIME_EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
};
const BLOCK_TAGS = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "UL", "OL", "TABLE", "HR", "FIGURE"]);

const ICON = {
  grip: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  resize: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v6h-6M15 21l6-6M3 9V3h6M9 3 3 9"/></svg>',
  file: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
};

const attachments = new Map();
const objectUrls = [];
let savedRange = null;
let selectedFigure = null;
let draggingFigure = null;
let dropTarget = null;
let dropAfter = false;
let resizeState = null;
let linkRange = null;
let publishBusy = false;
let memoryToken = "";
let loginPopup = null;
let loginPoll = null;
let pendingOAuth = null;
const OAUTH_TYPE = "tibedev-editor-oauth";
const DRAFT_KEY = "tibedev:editor-draft";
const history = { stack: [], index: -1, limit: 250, timer: null };
let restoringHistory = false;
let draftSaveTimer = null;
let draftSerial = 0;
let draftRestored = false;
let suppressDraftSave = false;
try {
  localStorage.removeItem(TOKEN_KEY);
} catch {}
try {
  memoryToken = sessionStorage.getItem(TOKEN_KEY) || "";
} catch {}

function setResult(message, type = "") {
  result.textContent = message || "";
  result.classList.toggle("is-error", type === "error");
  result.classList.toggle("is-success", type === "success");
}

function setFieldError(element, message) {
  element.textContent = message || "";
  element.hidden = !message;
}

function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function getToken() {
  return memoryToken;
}

function storeToken(token) {
  memoryToken = token;
  updateAuthUI();
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {}
}

function updateAuthUI() {
  const connected = Boolean(getToken());
  connectBtn.classList.toggle("is-connected", connected);
  connectBtn.textContent = connected ? "log out" : "login with GitHub";
}

function setAuthStatus(status, message = "", error = "", buttonLabel = "login with GitHub") {
  document.body.dataset.auth = status;
  lockMessage.textContent = message;
  lockMessage.hidden = !message;
  setFieldError(lockError, error);
  lockConnectBtn.textContent = buttonLabel;
  lockConnectBtn.disabled = status === "loading";
  lockConnectBtn.hidden = status === "loading";
}

function lockEditor(message = "", error = "") {
  setAuthStatus("locked", message, error);
  updateAuthUI();
}

function unlockEditor() {
  document.body.dataset.auth = "unlocked";
  setFieldError(lockError, "");
  updateAuthUI();
  if (!draftRestored) restoreSavedDraft();
  syncEmpty();
  updateToolbar();
}

function oauthWorker() {
  const raw = (oauthMeta?.content || "").trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function randomState() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function finishOAuth(data) {
  const token = typeof data?.token === "string" ? data.token.trim() : "";
  if (!token) {
    lockEditor("", "GitHub did not return a login token. Try again.");
    return;
  }
  setAuthStatus("loading", "Checking GitHub login…");
  try {
    await verifyToken(token);
    storeToken(token);
    unlockEditor();
    setResult("");
  } catch (error) {
    storeToken("");
    setAuthStatus("locked", "", error.message || "Could not verify this GitHub login.");
  }
}

function startLogin() {
  if (loginPopup && !loginPopup.closed) {
    loginPopup.focus();
    return;
  }
  const worker = oauthWorker();
  if (!worker) {
    lockEditor("", "GitHub login is not configured yet. Set editor-oauth-worker to the Worker URL.");
    return;
  }
  if (!window.crypto?.getRandomValues) {
    lockEditor("", "This browser cannot start a secure GitHub login.");
    return;
  }
  const state = randomState();
  const request = { state, workerOrigin: worker.origin };
  pendingOAuth = request;
  const url = new URL("/login", worker);
  url.searchParams.set("origin", location.origin);
  url.searchParams.set("state", state);
  const width = 520;
  const height = 720;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  try {
    loginPopup = window.open(url.toString(), "tibedev-github-login", `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  } catch {
    loginPopup = null;
  }
  if (!loginPopup) {
    pendingOAuth = null;
    lockEditor("", "GitHub login popup was blocked. Allow popups for this page and try again.");
    return;
  }
  setAuthStatus("loading", "Waiting for GitHub…");
  if (loginPoll) clearInterval(loginPoll);
  loginPoll = window.setInterval(() => {
    if (loginPopup && !loginPopup.closed) return;
    clearInterval(loginPoll);
    loginPoll = null;
    if (pendingOAuth === request) {
      pendingOAuth = null;
      loginPopup = null;
      lockEditor("", "");
    }
  }, 600);
}

window.addEventListener("message", (event) => {
  if (!pendingOAuth || event.origin !== pendingOAuth.workerOrigin) return;
  if (loginPopup && event.source !== loginPopup) return;
  const data = event.data;
  if (!data || data.type !== OAUTH_TYPE || data.state !== pendingOAuth.state) return;
  pendingOAuth = null;
  if (loginPoll) clearInterval(loginPoll);
  loginPoll = null;
  try {
    loginPopup?.close();
  } catch {}
  loginPopup = null;
  if (data.error) {
    lockEditor("", String(data.error).slice(0, 240) || "GitHub login failed.");
    return;
  }
  finishOAuth(data);
});

function authHeaders(token, extra = {}) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    ...extra,
  };
}

async function githubFetch(url, token) {
  try {
    return await fetch(url, { headers: authHeaders(token) });
  } catch {
    const error = new Error("Could not reach GitHub. Check your connection and try again.");
    error.status = 0;
    throw error;
  }
}

async function verifyToken(token) {
  const userResponse = await githubFetch("https://api.github.com/user", token);
  if (userResponse.status === 401) {
    const error = new Error("GitHub rejected this login. Log in again.");
    error.status = 401;
    throw error;
  }
  if (!userResponse.ok) {
    const error = new Error(`GitHub returned ${userResponse.status} while checking the account.`);
    error.status = userResponse.status;
    throw error;
  }
  const user = await userResponse.json().catch(() => null);
  const login = String(user?.login || "");
  if (login.toLowerCase() !== OWNER.toLowerCase()) {
    const error = new Error(`You logged in as ${login || "another GitHub account"}, not TibeDev. Only TibeDev can open this editor.`);
    error.code = "WRONG_USER";
    throw error;
  }
  const repoResponse = await githubFetch(`https://api.github.com/repos/${OWNER}/${REPO}`, token);
  if (repoResponse.status === 401) {
    const error = new Error("GitHub rejected this login. Log in again.");
    error.status = 401;
    throw error;
  }
  if (repoResponse.status === 403 || repoResponse.status === 404) {
    const error = new Error("This GitHub login cannot access TibeDev/tibedev.github.io. Log in with an account that has write access.");
    error.status = repoResponse.status;
    throw error;
  }
  if (!repoResponse.ok) {
    const error = new Error(`GitHub returned ${repoResponse.status} while checking the repository.`);
    error.status = repoResponse.status;
    throw error;
  }
  return login;
}

async function initAuth() {
  setFieldError(lockError, "");
  const token = getToken();
  if (!token) {
    setAuthStatus("locked");
    return;
  }
  setAuthStatus("loading", "Checking GitHub login…");
  try {
    await verifyToken(token);
    unlockEditor();
  } catch (error) {
    if (error.status === 401 || error.status === 403 || error.status === 404 || error.code === "WRONG_USER") {
      storeToken("");
      setAuthStatus("locked", "", error.message);
    } else {
      setAuthStatus("locked", "", error.message, "retry");
    }
  }
}
async function githubRequest(path, { method = "GET", token = getToken(), body, allow404 = false } = {}) {
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}${path}`, {
      method,
      headers: authHeaders(token, body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const error = new Error("Network error reaching GitHub. Check your connection and try again.");
    error.status = 0;
    throw error;
  }
  if (allow404 && response.status === 404) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    let message = data?.message || `GitHub request failed (${response.status}).`;
    if (response.status === 401) message = "GitHub rejected this login. Log in again.";
    else if (response.status === 403 && /rate limit/i.test(message)) message = "GitHub rate limit reached. Wait a minute and try again.";
    else if (response.status === 403) message = "GitHub refused the request. Log in with an account that can write to this repository.";
    else if (response.status === 409) message = "That post already exists on GitHub.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

function encodePath(path) {
  return String(path).split("/").map(encodeURIComponent).join("/");
}

function makeParagraph() {
  const paragraph = document.createElement("p");
  paragraph.appendChild(document.createElement("br"));
  return paragraph;
}

function isEmptyParagraph(node) {
  return Boolean(
    node &&
      node.nodeType === 1 &&
      node.tagName === "P" &&
      !node.textContent.trim() &&
      !node.querySelector("img,figure,table,pre,hr,ul,ol,blockquote,.editor-file")
  );
}

function selectionInsideEditor() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return false;
  return editor.contains(selection.getRangeAt(0).commonAncestorContainer);
}

function currentRange() {
  const selection = window.getSelection();
  if (selection && selection.rangeCount) {
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) return range;
  }
  if (savedRange && editor.contains(savedRange.commonAncestorContainer)) return savedRange.cloneRange();
  return null;
}

function restoreRange(range) {
  editor.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
}

function placeCaretAtEnd(element) {
  editor.focus({ preventScroll: true });
  const range = document.createRange();
  const onlyBreak = !element.textContent && element.children.length === 1 && element.firstElementChild.tagName === "BR";
  if (onlyBreak) range.setStart(element, 0);
  else {
    range.selectNodeContents(element);
    range.collapse(false);
  }
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
}

function ensureEditorCaret() {
  if (selectionInsideEditor()) {
    editor.focus({ preventScroll: true });
    return;
  }
  if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
    restoreRange(savedRange.cloneRange());
    return;
  }
  editor.focus({ preventScroll: true });
  let last = editor.lastElementChild;
  if (!last || !["P", "DIV", "H1", "H2", "H3", "H4", "BLOCKQUOTE"].includes(last.tagName)) {
    last = makeParagraph();
    editor.append(last);
  }
  placeCaretAtEnd(last);
}

function getCaretBlock() {
  const range = currentRange();
  if (!range) return null;
  const container = range.startContainer;
  if (container === editor) {
    return editor.childNodes[range.startOffset] || editor.lastChild || null;
  }
  let node = container.nodeType === 1 ? container : container.parentElement;
  while (node && node !== editor) {
    if (node.parentElement === editor) return node;
    node = node.parentElement;
  }
  return editor.lastElementChild || null;
}

function insertBlocks(nodes) {
  if (!nodes.length) return null;
  const block = getCaretBlock();
  if (!block) {
    editor.append(...nodes);
    const paragraph = makeParagraph();
    nodes[nodes.length - 1].after(paragraph);
    placeCaretAtEnd(paragraph);
    syncEmpty();
    return paragraph;
  }
  let paragraph = null;
  if (isEmptyParagraph(block)) {
    block.before(...nodes);
    block.remove();
    paragraph = makeParagraph();
    nodes[nodes.length - 1].after(paragraph);
  } else {
    block.after(...nodes);
    paragraph = makeParagraph();
    nodes[nodes.length - 1].after(paragraph);
  }
  placeCaretAtEnd(paragraph);
  syncEmpty();
  return paragraph;
}

function insertInlineNodeAtCaret(node, addSpace = false) {
  const active = currentRange();
  let range;
  if (active && editor.contains(active.commonAncestorContainer)) {
    range = active;
  } else {
    let last = editor.lastElementChild;
    if (!last || !["P", "DIV", "H1", "H2", "H3", "H4", "BLOCKQUOTE"].includes(last.tagName)) {
      last = makeParagraph();
      editor.append(last);
    }
    range = document.createRange();
    range.selectNodeContents(last);
    range.collapse(false);
  }
  range.deleteContents();
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  if (addSpace) {
    const space = document.createTextNode(" ");
    range.insertNode(space);
    range.setStartAfter(space);
  }
  editor.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
  syncEmpty();
}

function syncEmpty() {
  const hasContent =
    Boolean(editor.textContent.trim()) ||
    Boolean(editor.querySelector("figure, img, table, pre, hr, ul, ol, .editor-file"));
  editor.classList.toggle("is-empty", !hasContent);
}

function captureContentSelection() {
  const range = currentRange();
  if (!range) return null;
  try {
    const start = document.createRange();
    start.selectNodeContents(editor);
    start.setEnd(range.startContainer, range.startOffset);
    const startOffset = start.toString().length;
    if (range.collapsed) return { start: startOffset, end: startOffset };
    const end = document.createRange();
    end.selectNodeContents(editor);
    end.setEnd(range.endContainer, range.endOffset);
    return { start: startOffset, end: end.toString().length };
  } catch {
    return null;
  }
}

function restoreContentSelection(offsets) {
  if (!offsets) return;
  const targetStart = Math.max(0, Number(offsets.start) || 0);
  const targetEnd = Math.max(targetStart, Number(offsets.end) || targetStart);
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let position = 0;
  let startNode = null;
  let endNode = null;
  let startOffset = 0;
  let endOffset = 0;
  let node;
  while ((node = walker.nextNode())) {
    const length = node.nodeValue.length;
    if (!startNode && targetStart <= position + length) {
      startNode = node;
      startOffset = targetStart - position;
    }
    if (startNode && !endNode && targetEnd <= position + length) {
      endNode = node;
      endOffset = targetEnd - position;
      break;
    }
    position += length;
  }
  const range = document.createRange();
  if (!startNode) {
    range.selectNodeContents(editor);
    range.collapse(false);
  } else {
    range.setStart(startNode, Math.min(startOffset, startNode.nodeValue.length));
    if (endNode) range.setEnd(endNode, Math.min(endOffset, endNode.nodeValue.length));
    else range.collapse(false);
  }
  editor.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
}

function snapshotState() {
  return { html: editor.innerHTML, selection: captureContentSelection() };
}

function commitHistoryNow() {
  if (restoringHistory) return;
  if (history.timer) {
    clearTimeout(history.timer);
    history.timer = null;
  }
  const html = editor.innerHTML;
  const current = history.stack[history.index];
  if (current && current.html === html) {
    current.selection = captureContentSelection();
    return;
  }
  history.stack = history.stack.slice(0, history.index + 1);
  history.stack.push({ html, selection: captureContentSelection() });
  if (history.stack.length > history.limit) history.stack.shift();
  history.index = history.stack.length - 1;
}

function resetHistory() {
  if (history.timer) {
    clearTimeout(history.timer);
    history.timer = null;
  }
  history.stack = [snapshotState()];
  history.index = 0;
  updateToolbar();
}

function scheduleHistoryCommit() {
  if (restoringHistory) return;
  if (history.timer) clearTimeout(history.timer);
  history.timer = setTimeout(() => {
    history.timer = null;
    commitHistoryNow();
    updateToolbar();
  }, 450);
}

function applySnapshot(snapshot) {
  restoringHistory = true;
  editor.innerHTML = snapshot.html;
  editor.querySelectorAll(".is-selected, .is-dragging").forEach((element) => {
    element.classList.remove("is-selected", "is-dragging");
  });
  deselectFigure();
  savedRange = null;
  syncEmpty();
  restoreContentSelection(snapshot.selection);
  restoringHistory = false;
  updateToolbar();
}

function undoEditor() {
  commitHistoryNow();
  if (history.index <= 0) {
    updateToolbar();
    return;
  }
  history.index -= 1;
  applySnapshot(history.stack[history.index]);
  scheduleDraftSave();
}

function redoEditor() {
  commitHistoryNow();
  if (history.index >= history.stack.length - 1) {
    updateToolbar();
    return;
  }
  history.index += 1;
  applySnapshot(history.stack[history.index]);
  scheduleDraftSave();
}

function historyFlags() {
  const current = history.stack[history.index];
  const changed = Boolean(current && current.html !== editor.innerHTML);
  return {
    canUndo: changed || history.index > 0,
    canRedo: !changed && history.index < history.stack.length - 1,
  };
}

function scheduleDraftSave() {
  if (suppressDraftSave || document.body.dataset.auth !== "unlocked") return;
  draftSerial += 1;
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => {
    draftSaveTimer = null;
    void saveDraft();
  }, 400);
}

function collectDraftAttachmentNames() {
  const names = new Set();
  editor.querySelectorAll(".editor-figure").forEach((figure) => {
    if (figure.dataset.filename) names.add(figure.dataset.filename);
  });
  editor.querySelectorAll(".editor-file").forEach((chip) => {
    if (chip.dataset.file) names.add(chip.dataset.file);
  });
  return names;
}

async function saveDraft() {
  if (suppressDraftSave || document.body.dataset.auth !== "unlocked") return;
  const serial = ++draftSerial;
  const clone = editor.cloneNode(true);
  clone.querySelectorAll(".is-selected, .is-dragging").forEach((element) => {
    element.classList.remove("is-selected", "is-dragging");
  });
  clone.querySelectorAll(".editor-figure img").forEach((image) => image.removeAttribute("src"));
  const payload = {
    version: 1,
    title: titleInput.value,
    draft: draftInput.checked,
    html: clone.innerHTML,
    attachments: [],
  };
  for (const name of collectDraftAttachmentNames()) {
    const file = attachments.get(name);
    if (!file) continue;
    try {
      payload.attachments.push({ name, type: file.type || "", data: await fileToBase64(file) });
    } catch {}
  }
  if (serial !== draftSerial || suppressDraftSave || document.body.dataset.auth !== "unlocked") return;
  const empty =
    !payload.title.trim() &&
    !editor.textContent.trim() &&
    !editor.querySelector("figure, img, table, pre, hr, ul, ol, .editor-file") &&
    !payload.attachments.length;
  try {
    if (empty) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    setResult("Draft is too large to save in this browser. Keep this tab open or use smaller files.", "error");
  }
}

function readSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft || draft.version !== 1 || typeof draft.html !== "string") return null;
    return draft;
  } catch {
    return null;
  }
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function restoreSavedDraft() {
  if (draftRestored || document.body.dataset.auth !== "unlocked") return;
  draftRestored = true;
  const draft = readSavedDraft();
  if (!draft) {
    resetHistory();
    return;
  }
  suppressDraftSave = true;
  try {
    titleInput.value = typeof draft.title === "string" ? draft.title : "";
    draftInput.checked = Boolean(draft.draft);
    editor.innerHTML = draft.html;
    editor.querySelectorAll(".is-selected, .is-dragging").forEach((element) => {
      element.classList.remove("is-selected", "is-dragging");
    });
    deselectFigure();
    savedRange = null;
    attachments.clear();
    while (objectUrls.length) URL.revokeObjectURL(objectUrls.pop());
    for (const entry of Array.isArray(draft.attachments) ? draft.attachments : []) {
      if (!entry || typeof entry.name !== "string" || typeof entry.data !== "string") continue;
      try {
        const bytes = base64ToBytes(entry.data);
        const file = new File([bytes], entry.name, { type: typeof entry.type === "string" ? entry.type : "" });
        attachments.set(entry.name, file);
      } catch {}
    }
    editor.querySelectorAll(".editor-figure").forEach((figure) => {
      const image = figure.querySelector("img");
      const file = attachments.get(figure.dataset.filename);
      if (image && file) {
        const url = URL.createObjectURL(file);
        objectUrls.push(url);
        image.src = url;
      }
    });
  } finally {
    suppressDraftSave = false;
  }
  resetHistory();
  syncEmpty();
  updateToolbar();
}

function deselectFigure() {
  if (selectedFigure) selectedFigure.classList.remove("is-selected");
  selectedFigure = null;
}

function selectFigure(figure, focus = true) {
  if (!figure) return;
  if (selectedFigure && selectedFigure !== figure) selectedFigure.classList.remove("is-selected");
  selectedFigure = figure;
  figure.classList.add("is-selected");
  if (focus) figure.focus({ preventScroll: true });
}

function createFigure(name, url, alt) {
  const figure = document.createElement("figure");
  figure.className = "editor-figure";
  figure.contentEditable = "false";
  figure.tabIndex = -1;
  figure.dataset.filename = name;
  figure.dataset.width = "100";
  figure.dataset.align = "center";
  figure.dataset.alt = alt;
  figure.style.width = "100%";

  const image = document.createElement("img");
  image.src = url;
  image.alt = alt;
  image.draggable = false;

  const drag = document.createElement("button");
  drag.type = "button";
  drag.className = "figure-control figure-drag";
  drag.draggable = true;
  drag.title = "Drag to move image";
  drag.setAttribute("aria-label", "Drag to move image");
  drag.innerHTML = ICON.grip;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "figure-control figure-remove";
  remove.title = "Remove image";
  remove.setAttribute("aria-label", "Remove image");
  remove.innerHTML = ICON.close;

  const resize = document.createElement("button");
  resize.type = "button";
  resize.className = "figure-control figure-resize";
  resize.title = "Drag to resize image";
  resize.setAttribute("aria-label", "Drag to resize image");
  resize.innerHTML = ICON.resize;

  const size = document.createElement("span");
  size.className = "figure-size";
  size.textContent = "100%";
  size.setAttribute("aria-hidden", "true");

  figure.append(image, drag, remove, resize, size);
  return figure;
}

function createFileChip(name) {
  const chip = document.createElement("span");
  chip.className = "editor-file";
  chip.contentEditable = "false";
  chip.dataset.file = name;
  chip.title = name;

  const icon = document.createElement("span");
  icon.className = "file-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = ICON.file;

  const label = document.createElement("span");
  label.className = "file-name";
  label.textContent = name;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "file-remove";
  remove.title = "Remove file";
  remove.setAttribute("aria-label", `Remove ${name}`);
  remove.innerHTML = ICON.close;

  chip.append(icon, label, remove);
  return chip;
}

function extname(name) {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(index) : "";
}

function cleanFilename(name) {
  const raw = String(name || "file").replace(/\\/g, "/").split("/").pop();
  let base = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^\.+/, "")
    .replace(/-+/g, "-");
  if (base.length > 100) {
    const ext = extname(base);
    base = base.slice(0, 100 - ext.length) + ext;
  }
  if (!base || base.toLowerCase() === "index.md") {
    throw new Error("That filename is not allowed.");
  }
  const ext = extname(base).toLowerCase();
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    throw new Error(`Files like "${base}" are not allowed.`);
  }
  return base;
}

function uploadFilename(file) {
  let name = file.name || "";
  if (!extname(name)) {
    const ext = MIME_EXTENSIONS[(file.type || "").toLowerCase()];
    if (ext) name = `${name || "image"}.${ext}`;
  }
  return name || "file";
}

function uniqueAttachmentName(name) {
  const ext = extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  let candidate = name;
  let count = 2;
  while (attachments.has(candidate)) candidate = `${stem}-${count++}${ext}`;
  return candidate;
}

function isImageFile(file, name) {
  return IMAGE_EXTENSIONS.test(name) || (file.type || "").toLowerCase().startsWith("image/");
}

function insertFigure(figure) {
  const range = currentRange();
  const cell = range?.startContainer instanceof Element
    ? range.startContainer.closest("td,th")
    : range?.startContainer?.parentElement?.closest?.("td,th");
  if (!range || !cell || !editor.contains(cell)) {
    insertBlocks([figure]);
    return;
  }
  range.deleteContents();
  range.insertNode(figure);
  if (!figure.nextSibling) figure.after(document.createElement("br"));
  const caret = document.createRange();
  if (figure.nextSibling && figure.nextSibling.nodeName === "BR") caret.setStartBefore(figure.nextSibling);
  else caret.setStartAfter(figure);
  caret.collapse(true);
  editor.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  savedRange = caret.cloneRange();
  syncEmpty();
}

function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  commitHistoryNow();
  const errors = [];
  let lastFigure = null;
  let lastWasFigure = false;

  for (const file of files) {
    try {
      const cleaned = cleanFilename(uploadFilename(file));
      const name = uniqueAttachmentName(cleaned);
      attachments.set(name, file);
      if (isImageFile(file, name)) {
        const url = URL.createObjectURL(file);
        objectUrls.push(url);
        const alt = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || name;
        const figure = createFigure(name, url, alt);
        insertFigure(figure);
        lastFigure = figure;
        lastWasFigure = true;
      } else {
        insertInlineNodeAtCaret(createFileChip(name), true);
        lastWasFigure = false;
      }
    } catch (error) {
      errors.push(error.message || "Could not add file.");
    }
  }

  if (errors.length) setResult(errors.join(" "), "error");
  if (lastWasFigure && lastFigure) selectFigure(lastFigure, false);
  syncEmpty();
  scheduleHistoryCommit();
  scheduleDraftSave();
  updateToolbar();
}

function removeFigure(figure) {
  if (!figure) return;
  commitHistoryNow();
  const cell = figure.parentElement?.closest("td,th") || null;
  const next = figure.nextElementSibling;
  const previous = figure.previousElementSibling;
  if (selectedFigure === figure) {
    figure.classList.remove("is-selected");
    selectedFigure = null;
  }
  figure.remove();
  if (cell && editor.contains(cell)) {
    if (!cell.textContent.trim() && !cell.querySelector("figure,img,table,pre,ul,ol,br,.editor-file")) {
      cell.appendChild(document.createElement("br"));
    }
    focusCell(cell);
    syncEmpty();
    scheduleHistoryCommit();
    scheduleDraftSave();
    updateToolbar();
    return;
  }
  let target = null;
  if (next && next.tagName === "P") target = next;
  else if (previous && previous.tagName === "P") target = previous;
  if (!target) {
    target = makeParagraph();
    if (next) next.before(target);
    else editor.append(target);
  }
  placeCaretAtEnd(target);
  syncEmpty();
  scheduleHistoryCommit();
  scheduleDraftSave();
  updateToolbar();
}

function removeFileChip(chip) {
  if (!chip) return;
  commitHistoryNow();
  const parent = chip.parentElement;
  const next = chip.nextSibling;
  chip.remove();
  if (parent && parent !== editor && editor.contains(parent)) {
    editor.focus({ preventScroll: true });
    const range = document.createRange();
    if (next && parent.contains(next)) range.setStartBefore(next);
    else {
      range.selectNodeContents(parent);
      range.collapse(false);
    }
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
  }
  syncEmpty();
  scheduleHistoryCommit();
  scheduleDraftSave();
  updateToolbar();
}

function figureContainerWidth(figure) {
  const cell = figure.closest("td, th");
  if (cell && editor.contains(cell)) {
    const style = getComputedStyle(cell);
    return Math.max(1, cell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
  }
  return editorContentWidth();
}

function setFigureWidth(figure, percent) {
  const width = Math.min(100, Math.max(15, Math.round(percent)));
  figure.style.width = `${width}%`;
  figure.dataset.width = String(width);
  const badge = figure.querySelector(".figure-size");
  if (badge) badge.textContent = `${width}%`;
}

function editorContentWidth() {
  const style = getComputedStyle(editor);
  return Math.max(1, editor.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
}

function currentElement() {
  const range = currentRange();
  if (!range) return null;
  return range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
}

function queryCommandState(command) {
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
}

function activeFigure() {
  if (selectedFigure && editor.contains(selectedFigure)) return selectedFigure;
  const range = currentRange();
  if (!range) return null;
  let node = range.startContainer;
  if (node.nodeType !== 1) node = node.parentElement;
  if (!node || !editor.contains(node)) return null;
  return node.closest(".editor-figure");
}

function setFigureAlign(figure, align) {
  const next = ["left", "center", "right"].includes(align) ? align : "center";
  figure.dataset.align = next;
  updateToolbar();
  scheduleDraftSave();
}

function getDeletableBlock() {
  const figure = activeFigure();
  if (figure) return figure;
  const range = currentRange();
  if (!range) return null;
  let node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  if (!node || !editor.contains(node)) return null;
  if (node === editor) {
    const child = editor.childNodes[range.startOffset] || editor.childNodes[range.startOffset - 1];
    if (child && child.nodeType === 1 && (child.matches("table, pre, .editor-figure"))) return child;
    return null;
  }
  const block = node.closest("table, pre");
  return block && editor.contains(block) ? block : null;
}

function deleteBlock(block) {
  if (!block) return;
  if (block.classList.contains("editor-figure")) {
    removeFigure(block);
    scheduleHistoryCommit();
    return;
  }
  commitHistoryNow();
  const next = block.nextElementSibling;
  const previous = block.previousElementSibling;
  block.remove();
  let target = null;
  if (next && next.tagName === "P") target = next;
  else if (previous && previous.tagName === "P") target = previous;
  if (!target) {
    target = makeParagraph();
    if (next) next.before(target);
    else editor.append(target);
  }
  placeCaretAtEnd(target);
  syncEmpty();
  updateToolbar();
  scheduleHistoryCommit();
  scheduleDraftSave();
}

function updateToolbar() {
  const selection = window.getSelection();
  const inside = selectionInsideEditor();
  let node = null;
  if (inside) {
    const range = selection.getRangeAt(0);
    node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  }
  const figure = activeFigure();
  const align = figure?.dataset.align || "center";
  const block = getDeletableBlock();
  const states = {
    bold: inside && queryCommandState("bold"),
    italic: inside && queryCommandState("italic"),
    heading: Boolean(inside && node?.closest("h1,h2,h3,h4")),
    quote: Boolean(inside && node?.closest("blockquote")),
    list: Boolean(inside && node?.closest("ul")),
    numbered: Boolean(inside && node?.closest("ol")),
    "align-left": Boolean(figure) && align === "left",
    "align-center": Boolean(figure) && align === "center",
    "align-right": Boolean(figure) && align === "right",
  };
  toolbar.querySelectorAll("[data-action][aria-pressed]").forEach((button) => {
    button.setAttribute("aria-pressed", states[button.dataset.action] ? "true" : "false");
  });
  toolbar.querySelectorAll('[data-action^="align-"]').forEach((button) => {
    button.disabled = !figure;
  });
  const deleteButton = toolbar.querySelector('[data-action="delete-block"]');
  if (deleteButton) {
    deleteButton.disabled = !block;
    let label = "Delete table or code block";
    if (block?.classList.contains("editor-figure")) label = "Delete image";
    else if (block?.tagName === "TABLE") label = "Delete table";
    else if (block?.tagName === "PRE") label = "Delete code block";
    deleteButton.title = label;
    deleteButton.setAttribute("aria-label", label);
  }
  const historyState = historyFlags();
  for (const [action, disabled] of [["undo", !historyState.canUndo], ["redo", !historyState.canRedo]]) {
    const button = toolbar.querySelector(`[data-action="${action}"]`);
    if (button) button.disabled = disabled;
  }
}

function focusCell(cell) {
  editor.focus({ preventScroll: true });
  const range = document.createRange();
  const onlyBreak = !cell.textContent && cell.children.length === 1 && cell.firstElementChild.tagName === "BR";
  if (onlyBreak) range.setStart(cell, 0);
  else {
    range.selectNodeContents(cell);
    range.collapse(false);
  }
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
}

function insertCodeBlock() {
  const range = currentRange();
  const selected = range && !range.collapsed ? range.toString() : "";
  if (range && !range.collapsed) range.deleteContents();
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = selected || "code";
  pre.append(code);
  insertBlocks([pre]);
  editor.focus({ preventScroll: true });
  const selectionRange = document.createRange();
  selectionRange.selectNodeContents(code);
  selectionRange.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(selectionRange);
  savedRange = selectionRange.cloneRange();
  syncEmpty();
}

function insertTable() {
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (let column = 0; column < 2; column += 1) {
    const cell = document.createElement("th");
    cell.appendChild(document.createElement("br"));
    headRow.append(cell);
  }
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  for (let row = 0; row < 2; row += 1) {
    const tr = document.createElement("tr");
    for (let column = 0; column < 2; column += 1) {
      const cell = document.createElement("td");
      cell.appendChild(document.createElement("br"));
      tr.append(cell);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  insertBlocks([table]);
  focusCell(headRow.cells[0]);
}

function handleTableTab(event) {
  const cell = event.target instanceof Element ? event.target.closest("td,th") : null;
  if (!cell || !editor.contains(cell)) return false;
  event.preventDefault();
  const table = cell.closest("table");
  const cells = Array.from(table.querySelectorAll("th,td"));
  const index = cells.indexOf(cell);
  if (event.shiftKey) {
    if (index > 0) focusCell(cells[index - 1]);
    return true;
  }
  if (index < cells.length - 1) {
    focusCell(cells[index + 1]);
    return true;
  }
  const body = table.tBodies[0] || table;
  const columns = table.rows[0]?.cells.length || 1;
  const row = document.createElement("tr");
  for (let column = 0; column < columns; column += 1) {
    const td = document.createElement("td");
    td.appendChild(document.createElement("br"));
    row.append(td);
  }
  commitHistoryNow();
  body.append(row);
  focusCell(row.cells[0]);
  scheduleHistoryCommit();
  scheduleDraftSave();
  return true;
}

function runAction(action) {
  if (action === "image") {
    imageInput.click();
    return;
  }
  if (action === "file") {
    fileInput.click();
    return;
  }
  if (action === "link") {
    openLinkDialog();
    return;
  }
  if (action === "undo") {
    undoEditor();
    return;
  }
  if (action === "redo") {
    redoEditor();
    return;
  }
  if (action === "delete-block") {
    const block = getDeletableBlock();
    if (block) deleteBlock(block);
    return;
  }
  if (action === "align-left" || action === "align-center" || action === "align-right") {
    const figure = activeFigure();
    if (!figure) return;
    const align = action.slice("align-".length);
    if ((figure.dataset.align || "center") === align) return;
    commitHistoryNow();
    setFigureAlign(figure, align);
    scheduleHistoryCommit();
    return;
  }
  ensureEditorCaret();
  commitHistoryNow();
  switch (action) {
    case "bold":
      document.execCommand("bold");
      break;
    case "italic":
      document.execCommand("italic");
      break;
    case "heading": {
      const heading = currentElement()?.closest("h1,h2,h3,h4");
      document.execCommand("formatBlock", false, heading ? "<p>" : "<h2>");
      break;
    }
    case "quote": {
      const quote = currentElement()?.closest("blockquote");
      document.execCommand("formatBlock", false, quote ? "<p>" : "<blockquote>");
      break;
    }
    case "list":
      document.execCommand("insertUnorderedList");
      break;
    case "numbered":
      document.execCommand("insertOrderedList");
      break;
    case "code":
      insertCodeBlock();
      break;
    case "table":
      insertTable();
      break;
  }
  syncEmpty();
  updateToolbar();
  scheduleHistoryCommit();
  scheduleDraftSave();
}

function normalizeUrl(raw) {
  const value = String(raw || "").trim();
  if (/^(javascript|data|vbscript):/i.test(value)) throw new Error("That link type is not allowed.");
  if (/^(https?:|mailto:|tel:|\/|\.{1,2}\/|#)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  return `https://${value}`;
}

function openLinkDialog() {
  const range = currentRange();
  linkRange = range ? range.cloneRange() : null;
  linkUrlInput.value = "";
  setFieldError(linkError, "");
  linkDialog.showModal();
  linkUrlInput.focus();
}

function submitLink(event) {
  event.preventDefault();
  let url;
  const raw = linkUrlInput.value.trim();
  try {
    if (!raw) throw new Error("Enter a URL first.");
    url = normalizeUrl(raw);
  } catch (error) {
    setFieldError(linkError, error.message);
    linkUrlInput.focus();
    return;
  }
  setFieldError(linkError, "");
  linkDialog.close();
  if (linkRange && editor.contains(linkRange.commonAncestorContainer)) restoreRange(linkRange.cloneRange());
  else ensureEditorCaret();
  const selection = window.getSelection();
  const collapsed = !selectionInsideEditor() || !selection.rangeCount || selection.getRangeAt(0).collapsed;
  commitHistoryNow();
  if (!collapsed) {
    document.execCommand("createLink", false, url);
  } else {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.textContent = raw.replace(/^https?:\/\//i, "").replace(/\/$/, "") || url;
    insertInlineNodeAtCaret(anchor, true);
  }
  syncEmpty();
  updateToolbar();
  scheduleHistoryCommit();
  scheduleDraftSave();
}

function endFigureDrag() {
  if (draggingFigure) draggingFigure.classList.remove("is-dragging");
  draggingFigure = null;
  dropTarget = null;
  dropAfter = false;
  dropLine.hidden = true;
}

function hasFiles(dataTransfer) {
  if (!dataTransfer) return false;
  if (dataTransfer.files && dataTransfer.files.length) return true;
  return Array.from(dataTransfer.types || []).includes("Files");
}

function updateDropIndicator(event) {
  const candidates = Array.from(editor.children).filter((child) => child !== draggingFigure);
  if (!candidates.length) {
    dropTarget = null;
    dropLine.hidden = true;
    return;
  }
  let target = null;
  let after = false;
  for (const child of candidates) {
    const rect = child.getBoundingClientRect();
    if (event.clientY < rect.top + rect.height / 2) {
      target = child;
      after = false;
      break;
    }
  }
  if (!target) {
    target = candidates[candidates.length - 1];
    after = true;
  }
  if (after && target.tagName === "P" && isEmptyParagraph(target)) after = false;
  dropTarget = target;
  dropAfter = after;

  const shellRect = shell.getBoundingClientRect();
  const editorRect = editor.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const style = getComputedStyle(editor);
  dropLine.hidden = false;
  dropLine.style.top = `${Math.round((after ? targetRect.bottom : targetRect.top) - shellRect.top)}px`;
  dropLine.style.left = `${Math.round(editorRect.left - shellRect.left + parseFloat(style.paddingLeft))}px`;
  dropLine.style.right = `${Math.round(shellRect.right - editorRect.right + parseFloat(style.paddingRight))}px`;
}

function ensureTrailingParagraph() {
  const last = editor.lastElementChild;
  if (!last) {
    editor.append(makeParagraph());
    return;
  }
  if (last.classList.contains("editor-figure") || ["TABLE", "PRE", "UL", "OL", "BLOCKQUOTE", "HR"].includes(last.tagName)) {
    editor.append(makeParagraph());
  }
}

function finishFigureDrop(event) {
  event.preventDefault();
  const figure = draggingFigure;
  const target = dropTarget;
  const after = dropAfter;
  endFigureDrag();
  if (!figure) return;
  if (target && target !== figure && editor.contains(target)) {
    if (after) target.after(figure);
    else target.before(figure);
  }
  ensureTrailingParagraph();
  selectFigure(figure);
  syncEmpty();
  updateToolbar();
  scheduleHistoryCommit();
  scheduleDraftSave();
}

function escapeMarkdownText(value) {
  return String(value).replace(/([\\`*_~[\]])/g, "\\$1");
}

function escapeBlockStarts(value) {
  return value
    .replace(/^([ \t]*)([#>+-])(?=\s)/gm, "$1\\$2")
    .replace(/^([ \t]*)(\d+)([.)])(?=\s)/gm, "$1$2\\$3");
}

function escapeLabel(value) {
  return String(value).replace(/([\\[\]])/g, "\\$1");
}

function markdownDestination(value) {
  return String(value)
    .replace(/\\/g, "%5C")
    .replace(/\s/g, "%20")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/"/g, "%22")
    .replace(/</g, "%3C")
    .replace(/>/g, "%3E");
}

function wrapEmphasis(content, marker) {
  const match = content.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match[2]) return content;
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`;
}

function inlineCode(value) {
  const text = String(value).replace(/\u00a0/g, " ");
  if (!text) return "";
  const runs = text.match(/`+/g) || [];
  const fence = "`".repeat(Math.max(1, ...runs.map((run) => run.length + 1)));
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

function serializeInlineChildren(node, refs) {
  let output = "";
  for (const child of node.childNodes) output += serializeInline(child, refs);
  return output;
}

function serializeInline(node, refs) {
  if (node.nodeType === 3) return escapeMarkdownText(node.nodeValue.replace(/\u00a0/g, " "));
  if (node.nodeType !== 1) return "";
  if (node.classList.contains("editor-file")) {
    const name = node.dataset.file || "";
    if (!name) return "";
    refs.add(name);
    return `[${escapeLabel(name)}](${markdownDestination(name)})`;
  }
  if (node.classList.contains("editor-figure")) return serializeFigure(node, refs);
  const tag = node.tagName;
  switch (tag) {
    case "BR":
      return "  \n";
    case "STRONG":
    case "B":
      return wrapEmphasis(serializeInlineChildren(node, refs), "**");
    case "EM":
    case "I":
      return wrapEmphasis(serializeInlineChildren(node, refs), "*");
    case "DEL":
    case "S":
      return wrapEmphasis(serializeInlineChildren(node, refs), "~~");
    case "CODE":
      return inlineCode(node.textContent || "");
    case "A": {
      const file = node.dataset.file;
      const href = file || node.getAttribute("href") || "";
      if (!href) return serializeInlineChildren(node, refs);
      if (file) refs.add(file);
      const label = serializeInlineChildren(node, refs).trim() || escapeMarkdownText(href);
      return `[${label}](${markdownDestination(href)})`;
    }
    default:
      return serializeInlineChildren(node, refs);
  }
}

function serializeInlineNodes(nodes, refs) {
  let output = "";
  for (const node of nodes) output += serializeInline(node, refs);
  return output;
}

function serializePreText(node) {
  let output = "";
  for (const child of node.childNodes) {
    if (child.nodeType === 3) output += child.nodeValue.replace(/\u00a0/g, " ");
    else if (child.nodeType === 1) {
      if (child.tagName === "BR") output += "\n";
      else {
        if ((child.tagName === "DIV" || child.tagName === "P") && output && !output.endsWith("\n")) output += "\n";
        output += serializePreText(child);
      }
    }
  }
  return output;
}

function serializeList(list, refs, depth, ordered) {
  const lines = [];
  let index = 1;
  for (const child of list.children) {
    if (child.tagName !== "LI") continue;
    const inlineNodes = [];
    const nestedLists = [];
    for (const node of child.childNodes) {
      if (node.nodeType === 1 && (node.tagName === "UL" || node.tagName === "OL")) nestedLists.push(node);
      else if (node.nodeType === 1 && (node.tagName === "P" || node.tagName === "DIV")) {
        for (const sub of node.childNodes) {
          if (sub.nodeType === 1 && (sub.tagName === "UL" || sub.tagName === "OL")) nestedLists.push(sub);
          else inlineNodes.push(sub);
        }
      } else inlineNodes.push(node);
    }
    const text = serializeInlineNodes(inlineNodes, refs).replace(/\u00a0/g, " ").replace(/\s*\n\s*/g, " ").trim();
    const prefix = ordered ? `${index++}. ` : "- ";
    lines.push(`${"    ".repeat(depth)}${prefix}${text}`);
    for (const nested of nestedLists) lines.push(serializeList(nested, refs, depth + 1, nested.tagName === "OL"));
  }
  return lines.join("\n");
}

function serializeTable(table, refs) {
  const rows = Array.from(table.rows);
  if (!rows.length) return "";
  const matrix = rows.map((row) =>
    Array.from(row.cells).map((cell) =>
      serializeInlineChildren(cell, refs).replace(/\u00a0/g, " ").replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|").trim()
    )
  );
  const columns = Math.max(...matrix.map((row) => row.length));
  if (!columns) return "";
  const normalize = (row) => {
    const copy = row.slice();
    while (copy.length < columns) copy.push("");
    return copy;
  };
  const lines = [
    `| ${normalize(matrix[0]).join(" | ")} |`,
    `| ${Array(columns).fill("---").join(" | ")} |`,
    ...matrix.slice(1).map((row) => `| ${normalize(row).join(" | ")} |`),
  ];
  return lines.join("\n");
}

function serializeFigure(figure, refs) {
  const name = figure.dataset.filename || "";
  if (!name) return "";
  refs.add(name);
  const alt = escapeLabel(figure.dataset.alt || "");
  const width = Math.min(100, Math.max(15, Number(figure.dataset.width) || 100));
  const align = figure.dataset.align || "center";
  const tokens = [];
  if (width < 100) tokens.push(`width=${width}%`);
  if (align === "left" || align === "right") tokens.push(`align=${align}`);
  const title = tokens.length ? ` "${tokens.join(" ")}"` : "";
  return `![${alt}](${markdownDestination(name)}${title})`;
}

function serializeContainer(container, refs) {
  const blocks = [];
  let inlineNodes = [];
  const flush = () => {
    if (!inlineNodes.length) return;
    const text = serializeInlineNodes(inlineNodes, refs).replace(/\u00a0/g, " ").trim();
    if (text) blocks.push(escapeBlockStarts(text));
    inlineNodes = [];
  };
  for (const child of container.childNodes) {
    if (child.nodeType === 1 && BLOCK_TAGS.has(child.tagName)) {
      flush();
      const block = serializeTopNode(child, refs);
      if (block) blocks.push(block);
    } else {
      inlineNodes.push(child);
    }
  }
  flush();
  return blocks.join("\n\n");
}

function serializeTopNode(node, refs) {
  if (node.nodeType === 3) {
    const text = escapeBlockStarts(escapeMarkdownText(node.nodeValue.replace(/\u00a0/g, " "))).trim();
    return text;
  }
  if (node.nodeType !== 1) return "";
  const tag = node.tagName;
  if (tag === "FIGURE" && node.classList.contains("editor-figure")) return serializeFigure(node, refs);
  if (/^H[1-6]$/.test(tag)) {
    const inner = serializeInlineChildren(node, refs).replace(/\u00a0/g, " ").trim();
    return inner ? `${"#".repeat(Number(tag[1]))} ${inner}` : "";
  }
  switch (tag) {
    case "P":
    case "DIV": {
      const hasBlocks = Array.from(node.children).some((child) => BLOCK_TAGS.has(child.tagName));
      if (hasBlocks) return serializeContainer(node, refs);
      const raw = serializeInlineChildren(node, refs).replace(/\u00a0/g, " ").trim();
      return raw ? escapeBlockStarts(raw) : "";
    }
    case "BLOCKQUOTE": {
      const inner = serializeContainer(node, refs);
      if (!inner.trim()) return "";
      return inner
        .split("\n")
        .map((line) => (line.trim() === "" ? ">" : `> ${line}`))
        .join("\n");
    }
    case "PRE": {
      const text = serializePreText(node).replace(/\n$/, "");
      const language = (node.querySelector("code")?.className || "").match(/language-([a-z0-9-]+)/i)?.[1] || "";
      const runs = text.match(/`{3,}/g) || [];
      const fence = "`".repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
      return `${fence}${language}\n${text}\n${fence}`;
    }
    case "UL":
      return serializeList(node, refs, 0, false);
    case "OL":
      return serializeList(node, refs, 0, true);
    case "TABLE":
      return serializeTable(node, refs);
    case "HR":
      return "---";
    default: {
      const hasBlocks = Array.from(node.children).some((child) => BLOCK_TAGS.has(child.tagName));
      if (hasBlocks) return serializeContainer(node, refs);
      const raw = serializeInlineChildren(node, refs).replace(/\u00a0/g, " ").trim();
      return raw ? escapeBlockStarts(raw) : "";
    }
  }
}

function serializeEditor() {
  const refs = new Set();
  const blocks = [];
  for (const child of editor.childNodes) {
    const block = serializeTopNode(child, refs);
    if (block && block.trim()) blocks.push(block);
  }
  return { markdown: blocks.join("\n\n").trim(), refs };
}

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function buildMarkdown({ date, title, draft, body }) {
  const lines = ["---", `date: ${date}`];
  if (title) lines.push(`title: ${JSON.stringify(title)}`);
  if (draft) lines.push("draft: true");
  lines.push("---", "", body.replace(/\s+$/, ""), "");
  return lines.join("\n");
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function textToBase64(text) {
  return bytesToBase64(new TextEncoder().encode(text));
}

async function fileToBase64(file) {
  return bytesToBase64(new Uint8Array(await file.arrayBuffer()));
}

async function folderExists(slug, token) {
  const data = await githubRequest(`/contents/${encodePath(`posts/${slug}`)}?ref=${encodeURIComponent(BRANCH)}`, {
    token,
    allow404: true,
  });
  return Boolean(data);
}

async function resolveSlug(title, date, token) {
  const base = slugify(title) || `note-${date}`;
  let candidate = base;
  let count = 2;
  while (await folderExists(candidate, token)) {
    candidate = `${base}-${count++}`;
  }
  return candidate;
}

async function commitFiles(slug, files, token) {
  const ref = await githubRequest(`/git/ref/heads/${encodeURIComponent(BRANCH)}`, { token });
  const headSha = ref.object.sha;
  const headCommit = await githubRequest(`/git/commits/${headSha}`, { token });
  const treeItems = [];
  for (const file of files) {
    const blob = await githubRequest("/git/blobs", {
      method: "POST",
      token,
      body: { content: file.base64, encoding: "base64" },
    });
    treeItems.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const tree = await githubRequest("/git/trees", {
    method: "POST",
    token,
    body: { base_tree: headCommit.tree.sha, tree: treeItems },
  });
  const commit = await githubRequest("/git/commits", {
    method: "POST",
    token,
    body: { message: `post: add ${slug}`, tree: tree.sha, parents: [headSha] },
  });
  try {
    await githubRequest(`/git/refs/heads/${encodeURIComponent(BRANCH)}`, {
      method: "PATCH",
      token,
      body: { sha: commit.sha, force: false },
    });
  } catch (error) {
    if (error.status === 422) throw new Error("master changed while uploading. Press upload post again.");
    throw error;
  }
  return commit;
}

function setUploadBusy(busy, label) {
  uploadBtn.disabled = busy;
  uploadBtn.querySelector("span").textContent = label;
}

function resetEditor() {
  if (draftSaveTimer) {
    clearTimeout(draftSaveTimer);
    draftSaveTimer = null;
  }
  if (history.timer) {
    clearTimeout(history.timer);
    history.timer = null;
  }
  draftSerial += 1;
  draftRestored = true;
  suppressDraftSave = true;
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
  titleInput.value = "";
  draftInput.checked = false;
  editor.replaceChildren();
  deselectFigure();
  savedRange = null;
  attachments.clear();
  while (objectUrls.length) URL.revokeObjectURL(objectUrls.pop());
  suppressDraftSave = false;
  syncEmpty();
  resetHistory();
}

async function publishPost() {
  if (publishBusy) return;
  const token = getToken();
  if (!token) {
    lockEditor("", "Log in with TibeDev to publish.");
    return;
  }
  const { markdown, refs } = serializeEditor();
  if (!markdown.trim()) {
    setResult("Write something first.", "error");
    ensureEditorCaret();
    return;
  }
  const date = todayISO();
  const title = titleInput.value.replace(/\s+/g, " ").trim();
  const draft = draftInput.checked;

  publishBusy = true;
  setUploadBusy(true, "uploading…");
  setResult("Uploading post to GitHub…");
  try {
    const slug = await resolveSlug(title, date, token);
    const full = buildMarkdown({ date, title, draft, body: markdown });
    const files = [{ path: `posts/${slug}/index.md`, base64: textToBase64(full) }];
    for (const name of refs) {
      const file = attachments.get(name);
      if (!file) throw new Error(`Missing uploaded file "${name}". Remove that item and add it again.`);
      files.push({ path: `posts/${slug}/${name}`, base64: await fileToBase64(file) });
    }
    await commitFiles(slug, files, token);
    resetEditor();
    setResult(`Published posts/${slug}/index.md to ${BRANCH}. Live at ${SITE_URL}/blog/${slug}/ after GitHub Pages rebuilds (about a minute).`, "success");
  } catch (error) {
    const message = error.message || "Could not publish post.";
    setResult(message, "error");
    if (error.status === 401) {
      storeToken("");
      lockEditor("", message);
    }
  } finally {
    publishBusy = false;
    setUploadBusy(false, "upload post");
  }
}

connectBtn.addEventListener("click", () => {
  if (!getToken()) {
    startLogin();
    return;
  }
  if (!window.confirm("Log out and clear this draft from the editor?")) return;
  storeToken("");
  resetEditor();
  setResult("");
  lockEditor();
});
lockConnectBtn.addEventListener("click", () => {
  if (getToken()) initAuth();
  else startLogin();
});
document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog")?.close());
});
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});

titleInput.addEventListener("input", () => {
  scheduleDraftSave();
});
draftInput.addEventListener("change", () => {
  scheduleDraftSave();
});
titleInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    ensureEditorCaret();
  }
});

toolbar.addEventListener("mousedown", (event) => {
  if (event.target.closest("button")) event.preventDefault();
});
toolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) runAction(button.dataset.action);
});

imageInput.addEventListener("change", () => {
  if (imageInput.files?.length) addFiles(imageInput.files);
  imageInput.value = "";
});
fileInput.addEventListener("change", () => {
  if (fileInput.files?.length) addFiles(fileInput.files);
  fileInput.value = "";
});

linkForm.addEventListener("submit", submitLink);

editor.addEventListener("input", () => {
  syncEmpty();
  updateToolbar();
  scheduleHistoryCommit();
  scheduleDraftSave();
});
editor.addEventListener("mousedown", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest(".editor-figure")) deselectFigure();
});
editor.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const removeImage = event.target.closest(".figure-remove");
  if (removeImage) {
    event.preventDefault();
    removeFigure(removeImage.closest(".editor-figure"));
    return;
  }
  const removeFile = event.target.closest(".file-remove");
  if (removeFile) {
    event.preventDefault();
    removeFileChip(removeFile.closest(".editor-file"));
    return;
  }
  const figure = event.target.closest(".editor-figure");
  if (figure) {
    selectFigure(figure);
    updateToolbar();
  }
});
editor.addEventListener("pointerdown", (event) => {
  if (!(event.target instanceof Element)) return;
  const handle = event.target.closest(".figure-resize");
  if (!handle) return;
  const figure = handle.closest(".editor-figure");
  if (!figure) return;
  event.preventDefault();
  event.stopPropagation();
  commitHistoryNow();
  selectFigure(figure);
  resizeState = {
    figure,
    handle,
    pointerId: event.pointerId,
    startX: event.clientX,
    startPercent: Number(figure.dataset.width) || 100,
    contentWidth: figureContainerWidth(figure),
    moved: false,
  };
  editor.classList.add("is-resizing");
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {}
});
document.addEventListener("pointermove", (event) => {
  if (!resizeState || event.pointerId !== resizeState.pointerId) return;
  const delta = event.clientX - resizeState.startX;
  if (!delta) return;
  const percent = resizeState.startPercent + (delta / resizeState.contentWidth) * 100;
  setFigureWidth(resizeState.figure, percent);
  resizeState.moved = true;
});
function endResize(event) {
  if (!resizeState) return;
  if (event && event.pointerId !== resizeState.pointerId) return;
  try {
    resizeState.handle.releasePointerCapture(resizeState.pointerId);
  } catch {}
  editor.classList.remove("is-resizing");
  const changed = resizeState.moved;
  resizeState = null;
  if (changed) {
    commitHistoryNow();
    scheduleHistoryCommit();
    scheduleDraftSave();
  }
  updateToolbar();
}
document.addEventListener("pointerup", endResize);
document.addEventListener("pointercancel", endResize);

editor.addEventListener("keydown", (event) => {
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && !event.altKey && !event.isComposing && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redoEditor();
    else undoEditor();
    return;
  }
  if (modifier && !event.altKey && !event.isComposing && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redoEditor();
    return;
  }
  if (event.key === "Tab" && !event.isComposing && handleTableTab(event)) return;
  const active = document.activeElement;
  if (!(active instanceof Element) || !active.classList.contains("editor-figure") || !editor.contains(active)) return;
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    removeFigure(active);
  } else if (event.key === "Enter" || event.key === "Escape") {
    event.preventDefault();
    commitHistoryNow();
    if (event.key === "Enter") {
      const paragraph = makeParagraph();
      active.after(paragraph);
      deselectFigure();
      placeCaretAtEnd(paragraph);
    } else {
      const next = active.nextElementSibling;
      const target = next && next.tagName === "P" ? next : null;
      deselectFigure();
      if (target) placeCaretAtEnd(target);
      else {
        const paragraph = makeParagraph();
        active.after(paragraph);
        placeCaretAtEnd(paragraph);
      }
    }
    syncEmpty();
    updateToolbar();
    scheduleHistoryCommit();
    scheduleDraftSave();
  }
});

editor.addEventListener("paste", (event) => {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const files = [];
  for (const item of clipboard.items || []) {
    if (item.kind === "file") {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (files.length) {
    event.preventDefault();
    addFiles(files);
    return;
  }
  event.preventDefault();
  const text = clipboard.getData("text/plain");
  if (text) {
    commitHistoryNow();
    document.execCommand("insertText", false, text.replace(/\r\n?/g, "\n"));
    syncEmpty();
    updateToolbar();
    scheduleHistoryCommit();
    scheduleDraftSave();
  }
});

editor.addEventListener("dragstart", (event) => {
  if (!(event.target instanceof Element)) return;
  const handle = event.target.closest(".figure-drag");
  const figure = handle?.closest(".editor-figure");
  if (!handle || !figure) return;
  commitHistoryNow();
  draggingFigure = figure;
  selectFigure(figure, false);
  figure.classList.add("is-dragging");
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    try {
      event.dataTransfer.setData("text/plain", figure.dataset.filename || "image");
      event.dataTransfer.setDragImage(figure, 24, 24);
    } catch {}
  }
});
editor.addEventListener("dragover", (event) => {
  if (draggingFigure) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    updateDropIndicator(event);
  } else if (hasFiles(event.dataTransfer)) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }
});
editor.addEventListener("drop", (event) => {
  if (draggingFigure) {
    finishFigureDrop(event);
    return;
  }
  const files = event.dataTransfer?.files;
  if (files && files.length) {
    event.preventDefault();
    addFiles(files);
  }
});
editor.addEventListener("dragend", endFigureDrag);

document.addEventListener("selectionchange", () => {
  if (selectionInsideEditor()) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) savedRange = selection.getRangeAt(0).cloneRange();
  }
  updateToolbar();
});

uploadBtn.addEventListener("click", publishPost);

try {
  document.execCommand("defaultParagraphSeparator", false, "p");
} catch {}
updateAuthUI();
syncEmpty();
resetHistory();
initAuth();
