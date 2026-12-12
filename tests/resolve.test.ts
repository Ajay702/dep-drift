import { describe, it, expect } from 'vitest';
import { resolveFromSpec } from '../src/registries/index.js';
import type { Dependency, Ecosystem, Timeline } from '../src/types.js';

const timeline: Timeline = {
  latest: '3.1.0',
  versions: new Map(
    ['1.0.0', '1.2.0', '1.2.5', '2.0.0', '2.4.1', '3.0.0-beta.1', '3.0.0', '3.1.0', '4.0.0-rc.1'].map((v, i) => [
      v,
      new Date(2020, i, 1),
    ]),
  ),
};
const dep = (spec: string, ecosystem: Ecosystem = 'npm'): Dependency => ({ name: 'x', version: null, spec, ecosystem, sourceFile: '' });

describe('resolveFromSpec', () => {
  it.each([
    ['^1.0.0', '1.2.5'],
    ['~1.2.0', '1.2.5'],
    ['>=1.0', '3.1.0'],
    ['latest', '3.1.0'],
    ['*', '3.1.0'],
    ['2.0.0', '2.0.0'],
    ['>=2.0,<3', '2.4.1'],
  ])('npm/pip spec %s → %s', (spec, want) => {
    expect(resolveFromSpec(dep(spec), timeline)).toBe(want);
  });

  it('pip ==, cargo bare and cargo =', () => {
    expect(resolveFromSpec(dep('==1.2.0', 'pypi'), timeline)).toBe('1.2.0');
    expect(resolveFromSpec(dep('1.0', 'crates'), timeline)).toBe('1.2.5');
    expect(resolveFromSpec(dep('=1.2.0', 'crates'), timeline)).toBe('1.2.0');
  });

  it('never picks a prerelease for a range', () => {
    expect(resolveFromSpec(dep('^3.0.0'), timeline)).toBe('3.1.0');
  });
});
