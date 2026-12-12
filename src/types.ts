export type Ecosystem = 'npm' | 'pypi' | 'crates';

export type Severity = 'none' | 'low' | 'medium' | 'high';

export type DriftStatus = 'safe' | 'drifted' | 'unknown';

/**
 * Why a dependency drifted:
 * - new-package: the whole package was first published after the cutoff
 * - new-major:   the major line you use (e.g. 5.x, or 0.7.x) started after the cutoff
 * - new-minor:   the minor line you use (e.g. 5.3.x) started after the cutoff
 */
export type DriftReason = 'new-package' | 'new-major' | 'new-minor';

export type OutputFormat = 'terminal' | 'json' | 'markdown' | 'context';

export interface Dependency {
  name: string;
  /** Exact version when it is known (lockfile, node_modules, == pin), else null. */
  version: string | null;
  /** What the manifest asked for, e.g. "^18.2.0", ">=2.0", "latest". */
  spec: string;
  ecosystem: Ecosystem;
  sourceFile: string;
}

/** Every release of a package with its publish date, as the registry reports it. */
export interface Timeline {
  versions: Map<string, Date>;
  latest: string | null;
}

export interface DepInfo {
  dependency: Dependency;
  /** The version that was checked (exact, or resolved from the spec). */
  resolvedVersion: string | null;
  /** true when the version was estimated from a range rather than read from a lockfile. */
  estimated: boolean;
  publishDate: Date | null;
  packageCreated: Date | null;
  majorLineStart: Date | null;
  minorLineStart: Date | null;
}

export interface DriftResult {
  dependency: Dependency;
  resolvedVersion: string | null;
  estimated: boolean;
  publishDate: Date | null;
  status: DriftStatus;
  reason: DriftReason | null;
  /** When the drifted package / major line / minor line first shipped. */
  since: Date | null;
  /** Days between the cutoff and `since`. */
  driftDays: number | null;
  severity: Severity;
}

export interface DriftReport {
  model: string;
  cutoffDate: Date;
  results: DriftResult[];
  summary: DriftSummary;
  scannedAt: Date;
}

export interface DriftSummary {
  total: number;
  safe: number;
  drifted: number;
  unknown: number;
  highSeverity: number;
  mediumSeverity: number;
  lowSeverity: number;
}

export interface ModelInfo {
  name: string;
  provider: string;
  cutoff: string; // ISO date string
  source: string;
  aliases?: string[];
}

export interface Config {
  model: string;
  cutoff: string | null;
  format: OutputFormat;
  dir: string;
  ecosystem: Ecosystem | 'all';
  noCache: boolean;
  verbose: boolean;
  failOn: Severity | null;
  write: string | null;
}
