export type Ecosystem = 'npm' | 'pypi' | 'crates' | 'go';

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
  /** Source repository, when the registry lists one on GitHub. */
  repo?: RepoRef | null;
}

export interface RepoRef {
  owner: string;
  name: string;
  /** Sub-folder of a monorepo the package lives in, e.g. "packages/ai". */
  directory: string | null;
}

/** What changed between the version a model knows and the one installed. */
export interface ChangeNotes {
  /** Where the notes came from. */
  source: 'node_modules' | 'cargo' | 'jsdelivr' | 'github-changelog' | 'github-releases';
  /** A page a human can open to read the full changelog. */
  url: string | null;
  /** How many releases sit between the known version and the installed one. */
  releases: number;
  breaking: string[];
  features: string[];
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
  /** The full release timeline, used to work out what the model last saw. */
  timeline?: Timeline | null;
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
  /** Newest stable release out before the cutoff: the version the model most likely knows. */
  knownVersion: string | null;
  repo: RepoRef | null;
  /** Filled in by the changelog step for drifted packages; null when nothing was found. */
  changes?: ChangeNotes | null;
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
  /** Look up changelogs for drifted packages. */
  changes: boolean;
}
