import { describe, it, expect } from 'vitest';
import { compareVersions, isStable, majorLine, minorLine, parseVersion } from '../src/semver.js';

describe('semver helpers', () => {
  it('orders versions numerically, prereleases first', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0-beta.1', '2.0.0')).toBeLessThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
  });

  it('treats 0.x minors as their own major line', () => {
    expect(majorLine('5.3.1')).toBe('5');
    expect(majorLine('0.7.5')).toBe('0.7');
    expect(minorLine('5.3.1')).toBe('5.3');
    expect(minorLine('0.7.5')).toBe('0.7.5');
  });

  it('knows npm and PEP 440 prereleases', () => {
    for (const v of ['2.0.0-rc.1', '1.0a1', '1.0b2', '1.0rc1', '1.0.dev3']) expect(isStable(v)).toBe(false);
    for (const v of ['2.0.0', '1.0.post1', '2024.1', 'v3.1.0']) expect(isStable(v)).toBe(true);
  });

  it('rejects garbage', () => {
    expect(parseVersion('latest')).toBeNull();
  });
});
