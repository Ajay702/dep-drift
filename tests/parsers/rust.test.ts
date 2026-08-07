import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRust } from '../../src/parsers/rust.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '..', 'fixtures', 'rust-project');

describe('parseRust', () => {
  it('parses dependencies from Cargo.toml', async () => {
    const deps = await parseRust(fixturesDir);

    expect(deps.length).toBe(5);
    expect(deps.every((d) => d.ecosystem === 'crates')).toBe(true);
    expect(deps.every((d) => d.sourceFile === 'Cargo.toml')).toBe(true);
  });

  it('handles string version format', async () => {
    const deps = await parseRust(fixturesDir);
    const axum = deps.find((d) => d.name === 'axum');

    expect(axum?.version).toBe('0.7.5');
  });

  it('handles table version format with features', async () => {
    const deps = await parseRust(fixturesDir);
    const tokio = deps.find((d) => d.name === 'tokio');

    expect(tokio?.version).toBe('1.40.0');
  });

  it('strips version range prefixes', async () => {
    const deps = await parseRust(fixturesDir);

    for (const dep of deps) {
      expect(dep.version).toMatch(/^\d+\.\d+\.\d+/);
      expect(dep.version).not.toContain('^');
      expect(dep.version).not.toContain('~');
    }
  });

  it('returns empty array for non-existent directory', async () => {
    const deps = await parseRust('/tmp/nonexistent-project-xyz');
    expect(deps).toEqual([]);
  });
});
