import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNpm } from '../src/parsers/npm.js';
import { parsePython, parseRequirement } from '../src/parsers/python.js';
import { discoverAndParse } from '../src/parsers/index.js';
import { parseRust } from '../src/parsers/rust.js';
import { project } from './helpers.js';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const byName = <T extends { name: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.name, x]));

describe('npm', () => {
  it('reads deps and devDeps from package.json', async () => {
    const deps = byName(await parseNpm(path.join(fixtures, 'npm-project')));
    expect(Object.keys(deps)).toEqual(expect.arrayContaining(['express', 'zod', 'hono', '@ai-sdk/openai', 'typescript']));
  });

  it('prefers node_modules, then the lockfile, then an exact spec', async () => {
    const dir = project({
      'package.json': JSON.stringify({ dependencies: { a: '^1.0.0', b: '^2.0.0', c: '3.0.1', d: '^4.0.0' } }),
      'node_modules/a/package.json': JSON.stringify({ version: '1.5.0' }),
      'package-lock.json': JSON.stringify({ packages: { 'node_modules/a': { version: '1.4.0' }, 'node_modules/b': { version: '2.3.0' }, 'node_modules/x/node_modules/b': { version: '9.9.9' } } }),
    });
    const deps = byName(await parseNpm(dir));
    expect(deps.a.version).toBe('1.5.0');
    expect(deps.b.version).toBe('2.3.0');
    expect(deps.c.version).toBe('3.0.1');
    expect(deps.d).toMatchObject({ version: null, spec: '^4.0.0' });
  });

  it('reads pnpm and yarn lockfiles', async () => {
    const pnpm = project({
      'package.json': JSON.stringify({ dependencies: { react: '^18.2.0', '@scope/pkg': '^1.0.0' } }),
      'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      '@scope/pkg':\n        specifier: ^1.0.0\n        version: 1.2.0\n      react:\n        specifier: ^18.2.0\n        version: 18.3.1(@types/react@18.3.0)\n",
    });
    expect(byName(await parseNpm(pnpm)).react.version).toBe('18.3.1');
    expect(byName(await parseNpm(pnpm))['@scope/pkg'].version).toBe('1.2.0');

    const pnpm6 = project({
      'package.json': JSON.stringify({ dependencies: { next: '^13.3.0', local: 'link:../local' } }),
      'pnpm-lock.yaml': "lockfileVersion: '6.0'\n\ndependencies:\n  next:\n    specifier: ^13.3.0\n    version: 13.3.4(react@18.2.0)\n  other:\n    specifier: link:../x\n    version: link:../x\n",
    });
    expect(byName(await parseNpm(pnpm6)).next.version).toBe('13.3.4');

    const yarn = project({
      'package.json': JSON.stringify({ dependencies: { lodash: '^4.17.0' } }),
      'yarn.lock': '"lodash@^4.17.0":\n  version "4.17.21"\n',
    });
    expect(byName(await parseNpm(yarn)).lodash.version).toBe('4.17.21');
  });

  it('skips workspace/git/file specs and unwraps npm: aliases', async () => {
    const dir = project({
      'package.json': JSON.stringify({ dependencies: { w: 'workspace:*', g: 'github:user/repo', f: 'file:../x', r18: 'npm:react@^18.0.0' } }),
    });
    const deps = await parseNpm(dir);
    expect(deps).toHaveLength(1);
    expect(deps[0]).toMatchObject({ name: 'react', spec: '^18.0.0' });
  });

  it('returns nothing for a folder without package.json', async () => {
    expect(await parseNpm('/tmp/nonexistent-project-xyz')).toEqual([]);
  });
});

describe('python', () => {
  it('parses requirement lines with extras, markers and ranges', () => {
    expect(parseRequirement('requests[socks]>=2.31,<3 ; python_version>"3.8"')).toEqual({ name: 'requests', spec: '>=2.31,<3' });
    expect(parseRequirement('flask==3.0.0  # web')).toEqual({ name: 'flask', spec: '==3.0.0' });
    expect(parseRequirement('numpy')).toEqual({ name: 'numpy', spec: '' });
    for (const skip of ['# c', '-r other.txt', '-e .', 'git+https://x/y.git', 'pkg @ https://x/y.whl']) {
      expect(parseRequirement(skip)).toBeNull();
    }
  });

  it('keeps unpinned requirements instead of dropping them', async () => {
    const deps = byName(await parsePython(path.join(fixtures, 'edge-cases')));
    expect(deps.flask.version).toBe('3.0.0');
    expect(deps.requests).toMatchObject({ version: null, spec: '>=2.31.0' });
  });

  it('reads pyproject (PEP 621, dependency-groups, poetry) and uv.lock', async () => {
    const dir = project({
      'pyproject.toml': `[project]\ndependencies = ["Pydantic>=2.6", "rich"]\n[dependency-groups]\ndev = ["pytest>=8"]\n[tool.poetry.dependencies]\npython = "^3.11"\nhttpx = "^0.27"\n`,
      'uv.lock': `version = 1\n[[package]]\nname = "pydantic"\nversion = "2.9.2"\n`,
    });
    const deps = byName(await parsePython(dir));
    expect(Object.keys(deps).sort()).toEqual(['Pydantic', 'httpx', 'pytest', 'rich']);
    expect(deps.Pydantic.version).toBe('2.9.2');
    expect(deps.httpx.spec).toBe('^0.27');
  });
});

describe('rust', () => {
  it('reads all dependency tables and skips path/git crates', async () => {
    const dir = project({
      'Cargo.toml': `[package]\nname="t"\n[dependencies]\nserde = "1.0"\ntokio = { version = "1.40", features = ["full"] }\nlocal = { path = "../local" }\n[dev-dependencies]\ninsta = "1"\n`,
      'Cargo.lock': `[[package]]\nname = "serde"\nversion = "1.0.210"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n`,
    });
    const deps = byName(await parseRust(dir));
    expect(Object.keys(deps).sort()).toEqual(['insta', 'serde', 'tokio']);
    expect(deps.serde.version).toBe('1.0.210');
    expect(deps.tokio).toMatchObject({ version: null, spec: '1.40' });
  });

  it('still parses the bundled fixture', async () => {
    expect(await parseRust(path.join(fixtures, 'rust-project'))).toHaveLength(5);
  });
});

describe('Go modules', () => {
  it('reads single and grouped requirements, ignoring old checksums and replacements', async () => {
    const dir = project({
      'go.mod': `module example.org/app
require example.org/a v1.2.0
require (
  github.com/Example/Lib/v2 v2.1.0 // indirect
  example.org/b v1.0.0
  example.org/c v1.3.0
)
replace example.org/b => ./local
replace (
  example.org/c v1.3.0 => example.org/fork v1.0.0
)
exclude example.org/a v1.0.0
`,
      'go.sum': 'example.org/a v1.0.0 h1:old\n',
    });
    const deps = await discoverAndParse(dir, 'all');
    expect(deps).toEqual([
      { ecosystem: 'go', name: 'example.org/a', spec: 'v1.2.0', version: 'v1.2.0', sourceFile: 'go.mod' },
      { ecosystem: 'go', name: 'github.com/Example/Lib/v2', spec: 'v2.1.0', version: 'v2.1.0', sourceFile: 'go.mod' },
    ]);
    expect(await discoverAndParse(dir, 'npm')).toEqual([]);
  });
});
