import { majorLine, minorLine } from '../semver.js';
import type { DriftResult } from '../types.js';

export const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '?');

/** Plain-English reason, e.g. "v5 line first released 2025-03-04". */
export function describe(r: DriftResult): string {
  const v = r.resolvedVersion ?? '';
  switch (r.reason) {
    case 'new-package':
      return `whole package first published ${day(r.since)}`;
    case 'new-major': {
      const line = majorLine(v);
      return `${line?.startsWith('0.') ? line + '.x' : 'v' + line} line first released ${day(r.since)}`;
    }
    case 'new-minor':
      return `${minorLine(v)}${v.startsWith('0.') ? '' : '.x'} first released ${day(r.since)}`;
    default:
      return '';
  }
}

/** "5.0.10" or "nothing" (new package) or "?" (no release before the cutoff we could find). */
export function knownLabel(r: DriftResult): string {
  if (r.reason === 'new-package') return 'nothing';
  return r.knownVersion ?? '?';
}

export function versionLabel(r: DriftResult): string {
  const v = r.resolvedVersion ?? r.dependency.spec;
  return r.estimated ? `${v} (from ${r.dependency.spec || 'any'})` : v;
}

export function docsUrl(r: DriftResult): string {
  const { name, ecosystem } = r.dependency;
  const v = r.resolvedVersion;
  if (ecosystem === 'npm') return `https://www.npmjs.com/package/${name}${v ? `/v/${v}` : ''}`;
  if (ecosystem === 'pypi') return `https://pypi.org/project/${name}/${v ? `${v}/` : ''}`;
  if (ecosystem === 'go') return `https://pkg.go.dev/${name}${v ? `@${v}` : ''}`;
  return `https://crates.io/crates/${name}${v ? `/${v}` : ''}`;
}
