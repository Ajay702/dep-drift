// Small, dependency-free version helpers. They cover npm semver, PEP 440 and
// Cargo versions well enough to answer one question: which release line
// (major, or minor for 0.x) does a version belong to, and is it a prerelease?

export interface ParsedVersion {
  parts: number[];
  prerelease: boolean;
}

export function parseVersion(v: string): ParsedVersion | null {
  const cleaned = v.trim().replace(/^v/, '').split('+')[0];
  const m = cleaned.match(/^(\d+(?:\.\d+)*)(.*)$/);
  if (!m) return null;
  const parts = m[1].split('.').map(Number);
  while (parts.length < 3) parts.push(0);
  const rest = m[2];
  // npm: "-beta.1"; PEP 440: "a1", "b2", "rc1", ".dev3". ".post1" is a stable release.
  const prerelease = rest !== '' && !/^\.?post\d*$/i.test(rest);
  return { parts, prerelease };
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  const len = Math.max(pa.parts.length, pb.parts.length);
  for (let i = 0; i < len; i++) {
    const d = (pa.parts[i] ?? 0) - (pb.parts[i] ?? 0);
    if (d !== 0) return d;
  }
  if (pa.prerelease !== pb.prerelease) return pa.prerelease ? -1 : 1;
  return 0;
}

/** The "API line" a version belongs to: "3" for 3.4.1, "0.7" for 0.7.1 (0.x minors break APIs). */
export function majorLine(v: string): string | null {
  const p = parseVersion(v);
  if (!p) return null;
  return p.parts[0] === 0 ? `0.${p.parts[1]}` : `${p.parts[0]}`;
}

/** The minor line: "3.4" for 3.4.1, "0.7.1" for 0.7.1. */
export function minorLine(v: string): string | null {
  const p = parseVersion(v);
  if (!p) return null;
  return p.parts[0] === 0 ? `0.${p.parts[1]}.${p.parts[2]}` : `${p.parts[0]}.${p.parts[1]}`;
}

export function isStable(v: string): boolean {
  const p = parseVersion(v);
  return !!p && !p.prerelease;
}
