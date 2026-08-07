import { describe, it, expect } from 'vitest';
import { analyze } from '../src/analyzer.js';

describe('analyze', () => {
  const cutoff = new Date('2025-01-01');

  it('marks deps published before cutoff as safe', () => {
    const input = [
      {
        dependency: { name: 'express', version: '4.18.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2024-06-15'),
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.results[0].status).toBe('safe');
    expect(report.results[0].severity).toBe('none');
    expect(report.results[0].driftDays).toBe(0);
  });

  it('marks deps published after cutoff as drifted', () => {
    const input = [
      {
        dependency: { name: 'hono', version: '4.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2025-04-15'),
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.results[0].status).toBe('drifted');
    expect(report.results[0].driftDays).toBe(104); // Jan 1 → Apr 15
    expect(report.results[0].severity).toBe('medium');
  });

  it('classifies severity correctly', () => {
    const input = [
      {
        dependency: { name: 'low-drift', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2025-02-15'), // 46 days after cutoff
      },
      {
        dependency: { name: 'med-drift', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2025-06-01'), // ~150 days
      },
      {
        dependency: { name: 'high-drift', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2026-03-01'), // ~425 days
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.results.find((r) => r.dependency.name === 'high-drift')!.severity).toBe('high');
    expect(report.results.find((r) => r.dependency.name === 'med-drift')!.severity).toBe('medium');
    expect(report.results.find((r) => r.dependency.name === 'low-drift')!.severity).toBe('low');
  });

  it('marks deps with null publishDate as unknown', () => {
    const input = [
      {
        dependency: { name: 'mystery', version: '0.0.1', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: null,
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.results[0].status).toBe('unknown');
    expect(report.results[0].severity).toBe('none');
    expect(report.results[0].driftDays).toBeNull();
  });

  it('builds correct summary counts', () => {
    const input = [
      {
        dependency: { name: 'safe-pkg', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2024-06-01'),
      },
      {
        dependency: { name: 'drifted-pkg', version: '2.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2025-08-01'),
      },
      {
        dependency: { name: 'unknown-pkg', version: '3.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: null,
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.summary.total).toBe(3);
    expect(report.summary.safe).toBe(1);
    expect(report.summary.drifted).toBe(1);
    expect(report.summary.unknown).toBe(1);
  });

  it('sorts results by severity (worst first)', () => {
    const input = [
      {
        dependency: { name: 'low', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2025-02-01'),
      },
      {
        dependency: { name: 'high', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2026-06-01'),
      },
      {
        dependency: { name: 'safe', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2024-01-01'),
      },
    ];

    const report = analyze(input, 'test-model', cutoff);
    expect(report.results[0].severity).toBe('high');
    expect(report.results[1].severity).toBe('low');
    expect(report.results[2].severity).toBe('none');
  });

  it('includes model and cutoff in report', () => {
    const input = [
      {
        dependency: { name: 'x', version: '1.0.0', ecosystem: 'npm' as const, sourceFile: 'package.json' },
        publishDate: new Date('2024-06-01'),
      },
    ];

    const report = analyze(input, 'gpt-4o', cutoff);
    expect(report.model).toBe('gpt-4o');
    expect(report.cutoffDate).toEqual(cutoff);
    expect(report.scannedAt).toBeInstanceOf(Date);
  });
});
