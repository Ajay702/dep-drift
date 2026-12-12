import { describe, it, expect } from 'vitest';
import { analyze, classify } from '../src/analyzer.js';
import type { DepInfo } from '../src/types.js';

const cutoff = new Date('2025-01-01T00:00:00Z');
const d = (s: string) => new Date(`${s}T00:00:00Z`);

function info(over: Partial<DepInfo>): DepInfo {
  return {
    dependency: { name: 'pkg', version: '1.0.0', spec: '^1.0.0', ecosystem: 'npm', sourceFile: 'package.json' },
    resolvedVersion: '1.0.0',
    estimated: false,
    publishDate: d('2020-01-01'),
    packageCreated: d('2020-01-01'),
    majorLineStart: d('2020-01-01'),
    minorLineStart: d('2020-01-01'),
    ...over,
  };
}

describe('classify', () => {
  it('a patch release after the cutoff is not drift', () => {
    const r = classify(info({ publishDate: d('2025-06-01') }), cutoff);
    expect(r.status).toBe('safe');
    expect(r.severity).toBe('none');
  });

  it('a package first published after the cutoff is high', () => {
    const r = classify(info({ packageCreated: d('2025-02-01'), majorLineStart: d('2025-02-01'), minorLineStart: d('2025-02-01') }), cutoff);
    expect(r).toMatchObject({ status: 'drifted', reason: 'new-package', severity: 'high', driftDays: 31 });
  });

  it('a major line that started after the cutoff is high', () => {
    const r = classify(info({ majorLineStart: d('2025-03-01'), minorLineStart: d('2025-03-01') }), cutoff);
    expect(r).toMatchObject({ reason: 'new-major', severity: 'high' });
  });

  it('a new minor line is low at first, medium after 90 days', () => {
    expect(classify(info({ minorLineStart: d('2025-02-01') }), cutoff)).toMatchObject({ reason: 'new-minor', severity: 'low' });
    expect(classify(info({ minorLineStart: d('2025-06-01') }), cutoff)).toMatchObject({ reason: 'new-minor', severity: 'medium' });
  });

  it('missing registry data is unknown, not safe', () => {
    expect(classify(info({ packageCreated: null }), cutoff).status).toBe('unknown');
    expect(classify(info({ resolvedVersion: null }), cutoff).status).toBe('unknown');
  });
});

describe('analyze', () => {
  it('sorts by severity and summarises', () => {
    const report = analyze(
      [info({}), info({ majorLineStart: d('2025-03-01') }), info({ minorLineStart: d('2025-06-01') })],
      'test-model',
      cutoff,
    );
    expect(report.results.map((r) => r.severity)).toEqual(['high', 'medium', 'none']);
    expect(report.summary).toMatchObject({ total: 3, safe: 1, drifted: 2, highSeverity: 1, mediumSeverity: 1 });
  });
});
