import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { USER_AGENT } from '../version.js';
import { compareVersions } from '../semver.js';
import { parseChangelog, parseItems, versionIn, type Section } from './parse.js';
import type { ChangeNotes, DriftResult, RepoRef } from '../types.js';

export interface Found {
  source: ChangeNotes['source'];
  url: string | null;
  sections: Section[];
}

const CHANGELOG_FILE = /^(changelog|changes|history|news|releases?)(\.(md|markdown|rst|txt))?$/i;
const TIMEOUT_MS = 10_000;

/** Set when a request failed for a reason other than "not there", so the result is not cached. */
export class NetworkTrouble {
  failed = false;
}

// GitHub allows 60 API requests an hour without a token. Once that runs out, stop asking.
let githubLimited = false;
export function githubRateLimited(): boolean {
  return githubLimited;
}

async function get(url: string, trouble: NetworkTrouble, headers: Record<string, string> = {}): Promise<Response | null> {
  const isApi = url.startsWith('https://api.github.com/');
  if (isApi && githubLimited) {
    trouble.failed = true;
    return null;
  }
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return res;
    if (isApi && (res.status === 403 || res.status === 429)) githubLimited = true;
    if (res.status !== 404) trouble.failed = true;
    return null;
  } catch {
    trouble.failed = true;
    return null;
  }
}

function pickChangelog(files: string[]): string | null {
  const hits = files.filter((f) => CHANGELOG_FILE.test(f));
  // Prefer Markdown, then anything else.
  return hits.find((f) => /\.(md|markdown)$/i.test(f)) ?? hits[0] ?? null;
}

/** npm: the package as installed, looking up through parent folders like Node does. */
export function fromNodeModules(r: DriftResult, dir: string): Found | null {
  let d = path.resolve(dir);
  for (;;) {
    const pkgDir = path.join(d, 'node_modules', r.dependency.name);
    if (existsSync(pkgDir)) {
      try {
        const file = pickChangelog(readdirSync(pkgDir));
        if (file && statSync(path.join(pkgDir, file)).isFile()) {
          const sections = parseChangelog(readFileSync(path.join(pkgDir, file), 'utf-8'));
          const v = r.resolvedVersion;
          return { source: 'node_modules', url: v ? `https://cdn.jsdelivr.net/npm/${r.dependency.name}@${v}/${file}` : null, sections };
        }
      } catch {
        // unreadable: fall through to the network
      }
      return null;
    }
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

/** npm: the published tarball's files, through jsDelivr's file listing. */
export async function fromJsdelivr(r: DriftResult, trouble: NetworkTrouble): Promise<Found | null> {
  const spec = `${r.dependency.name}@${r.resolvedVersion}`;
  const list = await get(`https://data.jsdelivr.com/v1/packages/npm/${spec}?structure=flat`, trouble);
  if (!list) return null;
  const data = (await list.json()) as { files?: Array<{ name: string }> };
  const top = (data.files ?? []).map((f) => f.name.replace(/^\//, '')).filter((f) => !f.includes('/'));
  const file = pickChangelog(top);
  if (!file) return null;
  const url = `https://cdn.jsdelivr.net/npm/${spec}/${file}`;
  const res = await get(url, trouble);
  return res ? { source: 'jsdelivr', url, sections: parseChangelog(await res.text()) } : null;
}

/** crates: the source Cargo already downloaded into ~/.cargo/registry/src. */
export function fromCargo(r: DriftResult): Found | null {
  const root = path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'registry', 'src');
  if (!existsSync(root) || !r.resolvedVersion) return null;
  try {
    for (const index of readdirSync(root)) {
      const crateDir = path.join(root, index, `${r.dependency.name}-${r.resolvedVersion}`);
      if (!existsSync(crateDir)) continue;
      const file = pickChangelog(readdirSync(crateDir));
      if (!file) return null;
      return {
        source: 'cargo',
        url: `https://docs.rs/crate/${r.dependency.name}/${r.resolvedVersion}/source/${file}`,
        sections: parseChangelog(readFileSync(path.join(crateDir, file), 'utf-8')),
      };
    }
  } catch {
    // fall through
  }
  return null;
}

const GITHUB_FILES = ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md', 'CHANGES.rst', 'CHANGELOG.rst', 'docs/changelog.md'];

/** Any ecosystem: a changelog file on the repo's default branch. */
export async function fromGithubFile(repo: RepoRef, trouble: NetworkTrouble, wanted: (s: Section[]) => boolean): Promise<Found | null> {
  const folders = repo.directory ? [`${repo.directory}/`, ''] : [''];
  for (const folder of folders) {
    for (const file of GITHUB_FILES) {
      const p = `${folder}${file}`;
      const res = await get(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/HEAD/${p}`, trouble);
      if (!res) continue;
      const sections = parseChangelog(await res.text());
      if (wanted(sections)) {
        return { source: 'github-changelog', url: `https://github.com/${repo.owner}/${repo.name}/blob/HEAD/${p}`, sections };
      }
    }
  }
  return null;
}

/** Any ecosystem: GitHub release notes. Uses GITHUB_TOKEN when set (60 requests an hour without it). */
export async function fromGithubReleases(r: DriftResult, repo: RepoRef, trouble: NetworkTrouble): Promise<Found | null> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const sections: Section[] = [];
  for (let page = 1; page <= 3; page++) {
    const res = await get(`https://api.github.com/repos/${repo.owner}/${repo.name}/releases?per_page=100&page=${page}`, trouble, headers);
    if (!res) break;
    const releases = (await res.json()) as Array<{ tag_name?: string; name?: string; body?: string | null; draft?: boolean }>;
    for (const rel of releases) {
      if (rel.draft) continue;
      const v = tagVersion(rel.tag_name ?? '', r.dependency.name);
      if (v) sections.push({ version: v, items: parseItems(rel.body ?? '') });
    }
    // Stop once we have gone back past the version the model knows.
    const oldest = sections.map((s) => s.version).sort(compareVersions)[0];
    if (releases.length < 100 || (r.knownVersion && oldest && compareVersions(oldest, r.knownVersion) <= 0)) break;
  }
  return sections.length ? { source: 'github-releases', url: `https://github.com/${repo.owner}/${repo.name}/releases`, sections } : null;
}

/**
 * The version a release tag is for, if it belongs to this package.
 * "v7.0.0" and "7.0.0" always match; in monorepos "ai@7.0.0" or "pkg-v1.2.0" only match their own package.
 */
export function tagVersion(tag: string, pkg: string): string | null {
  const at = tag.lastIndexOf('@');
  if (at > 0) return tag.slice(0, at) === pkg ? versionIn(tag.slice(at + 1)) : null;
  const m = tag.match(/^(.*?)[-_/]?v?(\d+\.\d+.*)$/);
  if (!m) return null;
  const prefix = m[1].toLowerCase().replace(/[-_]/g, '');
  const short = pkg.toLowerCase().replace(/^@[^/]+\//, '').replace(/[-_]/g, '');
  if (prefix && prefix !== short && prefix !== 'v' && prefix !== 'release') return null;
  return versionIn(m[2]);
}
