export type Ecosystem = 'npm' | 'pypi' | 'crates';

export type Severity = 'none' | 'low' | 'medium' | 'high';

export type DriftStatus = 'safe' | 'drifted' | 'unknown';

export type OutputFormat = 'terminal' | 'json' | 'markdown';

export interface Dependency {
  name: string;
  version: string;
  ecosystem: Ecosystem;
  sourceFile: string;
}

export interface DriftResult {
  dependency: Dependency;
  publishDate: Date | null;
  status: DriftStatus;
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
}

export interface Config {
  model: string;
  format: OutputFormat;
  dir: string;
  ecosystem: Ecosystem | 'all';
  noCache: boolean;
  verbose: boolean;
  failOn: Severity | null;
}
