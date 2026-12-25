import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const OWNER = "TibeDev";
const API = "https://api.github.com";
const TOKEN = (process.env.RELEASES_TOKEN || "").trim();
const POSTS_DIR = path.resolve("posts");
const STATE_FILE = path.resolve(".github/release-state.json");
const HEADERS = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "tibedev-release-blog",
};
if (TOKEN) HEADERS.Authorization = `Bearer ${TOKEN}`;

async function getJson(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) {
    const error = new Error(`GitHub API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function getAll(pathname) {
  const base = `${API}${pathname}`;
  const separator = pathname.includes("?") ? "&" : "?";
  const results = [];
  for (let page = 1; page <= 20; page += 1) {
    const data = await getJson(`${base}${separator}per_page=100&page=${page}`);
    if (!Array.isArray(data)) throw new Error(`Unexpected response for ${pathname}`);
    results.push(...data);
    if (data.length < 100) break;
  }
  return results;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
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

function normalizedVersion(value) {
  return String(value || "")
    .trim()
    .replace(/^v(?=\d)/i, "")
    .toLowerCase();
}

function releaseTitle(repoName, releaseName, tag) {
  const name = String(releaseName || "").replace(/\s+/g, " ").trim();
  if (!name || normalizedVersion(name) === normalizedVersion(tag)) return `${repoName} ${tag}`.trim();
  return name;
}

function buildMarkdown(repo, release, date) {
  const tag = String(release.tag_name || "").trim();
  const title = releaseTitle(repo.name, release.name, tag);
  const url = String(release.html_url || `https://github.com/${OWNER}/${repo.name}/releases/tag/${encodeURIComponent(tag)}`);
  const notes = String(release.body || "").replace(/\r\n?/g, "\n").trim();
  const lines = ["---", `date: ${date}`, `title: ${JSON.stringify(title)}`, "release: true", "---", ""];
  if (notes) lines.push(notes, "");
  lines.push(`[View this release on GitHub →](${url})`, "");
  return lines.join("\n");
}

async function loadState() {
  try {
    const parsed = JSON.parse(await readFile(STATE_FILE, "utf8"));
    if (parsed && parsed.releases && typeof parsed.releases === "object" && !Array.isArray(parsed.releases)) {
      return { version: 1, releases: parsed.releases };
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw new Error(`Could not read .github/release-state.json: ${error.message}`);
  }
  return { version: 1, releases: {} };
}

async function saveState(state) {
  await mkdir(path.dirname(STATE_FILE), { recursive: true });
  const releases = Object.fromEntries(Object.entries(state.releases).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(STATE_FILE, `${JSON.stringify({ version: 1, releases }, null, 2)}\n`, "utf8");
}

async function main() {
  const state = await loadState();
  const repoPath = TOKEN ? "/user/repos?affiliation=owner&sort=full_name" : `/users/${OWNER}/repos?type=owner&sort=full_name`;
  let repos;
  try {
    repos = await getAll(repoPath);
  } catch (error) {
    throw new Error(`Could not list repositories: ${error.message}`);
  }

  const owned = repos.filter(
    (repo) => !repo.fork && repo.owner && String(repo.owner.login).toLowerCase() === OWNER.toLowerCase()
  );
  let created = 0;
  let stoppedAtLimit = false;

  for (const repo of owned) {
    let releases;
    try {
      releases = await getAll(`/repos/${OWNER}/${encodeURIComponent(repo.name)}/releases`);
    } catch (error) {
      if (error.status === 401) throw new Error("RELEASES_TOKEN is invalid or expired.");
      if (error.status === 403 || error.status === 429) {
        console.warn(`Stopped at ${repo.name}: GitHub API limit reached. Add RELEASES_TOKEN for reliable polling.`);
        stoppedAtLimit = true;
        break;
      }
      console.warn(`Skipping ${repo.name}: ${error.message}`);
      continue;
    }

    for (const release of releases) {
      if (!release || release.draft || release.prerelease || !release.tag_name || !release.published_at) continue;
      const key = `${repo.name}:${release.id}`;
      if (state.releases[key]) continue;
      const date = String(release.published_at).slice(0, 10);
      if (!validDate(date)) {
        console.warn(`Skipping ${repo.name} ${release.tag_name}: invalid publish date`);
        continue;
      }
      const tagSlug = slugify(release.tag_name);
      const folderName = `release-${slugify(repo.name)}-${tagSlug || slugify(String(release.id))}`
        .slice(0, 120)
        .replace(/-+$/g, "");
      const folder = path.join(POSTS_DIR, folderName);
      state.releases[key] = {
        repo: repo.name,
        tag: release.tag_name,
        published_at: release.published_at,
        post: `posts/${folderName}/index.md`,
      };
      if (existsSync(folder)) {
        console.log(`Already present: posts/${folderName}`);
        continue;
      }
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, "index.md"), buildMarkdown(repo, release, date), "utf8");
      created += 1;
      console.log(`Created posts/${folderName}/index.md`);
    }
  }

  await saveState(state);
  if (stoppedAtLimit) console.warn("Some repositories were skipped; the next run will retry them.");
  console.log(`Created ${created} release post(s).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
