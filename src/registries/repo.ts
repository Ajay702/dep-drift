import type { RepoRef } from '../types.js';

/**
 * Turn whatever a registry says about the source repo into a GitHub owner/name.
 * Handles "git+https://github.com/a/b.git", "git@github.com:a/b.git", "github:a/b",
 * plain "a/b" (npm shorthand) and links into a tree, e.g. ".../tree/main/packages/x".
 */
export function parseGithubRepo(raw: unknown, directory?: unknown, allowShorthand = false): RepoRef | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const s = raw.trim();

  let m = s.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/[^/]+\/(.+?))?\/?(?:[#?].*)?$/i);
  if (!m && /^github:/i.test(s)) m = s.match(/^github:([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:#.*)?$()/i);
  if (!m && allowShorthand) m = s.match(/^([\w.-]+)\/([\w.-]+?)(?:#.*)?$()/);
  if (!m) return null;

  const dir = typeof directory === 'string' && directory.trim() ? directory.trim() : m[3] || null;
  return { owner: m[1], name: m[2], directory: dir ? dir.replace(/^\.?\/+|\/+$/g, '') : null };
}
