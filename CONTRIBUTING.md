# Contributing to dep-drift

Thanks for taking a look. dep-drift is meant to stay a small tool that does one thing well, so I'd rather polish what's here than grow it a lot.

## Quick Start

```bash
git clone https://github.com/Ajay702/dep-drift.git
cd dep-drift
npm install
npm run build
node dist/index.js --help
```

## What helps most

**High-value contributions:**
- New ecosystem parsers (Go, PHP/Composer, Ruby/Bundler)
- Improved model cutoff dates (with sources)
- Bug fixes with failing tests
- Performance improvements (especially registry fetch speed)
- CI templates (GitLab CI, CircleCI)
- Private registry support (.npmrc, pip index-url)

**Good first issues:**
- Adding a new model to `data/cutoffs.json`
- Improving error messages
- Adding edge case test fixtures

**I'll probably say no to:**
- Features that require accounts/cloud services
- Anything that makes the tool slower for the common case
- Large refactors without prior discussion

## Development Workflow

1. Fork and clone
2. Create a branch: `git checkout -b feat/my-feature`
3. Make your changes
4. Run checks: `npm run lint && npm run test:run`
5. Commit with a clear message
6. Open a PR

## Adding a New Ecosystem

Adding support for a new package ecosystem (e.g., Go modules) requires three files:

### 1. Parser (`src/parsers/go.ts`)

```typescript
import type { Dependency } from '../types.js';

export async function parseGo(dir: string): Promise<Dependency[]> {
  // Read go.mod, extract dependencies with versions
  // Return array of Dependency objects
}
```

### 2. Registry Client (`src/registries/go.ts`)

```typescript
import type { Timeline } from '../types.js';

export async function fetchGoTimeline(name: string): Promise<Timeline | null> {
  // Ask proxy.golang.org for every version of the module and its publish date.
  // Return { versions: Map<version, Date>, latest } or null if it does not exist.
}
```

### 3. Wire It Up

- Add to `src/parsers/index.ts` (the `parsers` array)
- Add to `src/registries/index.ts` (the `fetchers` map)
- Add `'go'` to the `Ecosystem` type in `src/types.ts`
- Add tests to `tests/parsers.test.ts` (the `project()` helper makes throwaway fixture folders)

### 4. Test It

```bash
npm run build
node dist/index.js --dir tests/fixtures/go-project --model gpt-4o --verbose
npm run test:run
```

## Adding a New Model

Edit `data/cutoffs.json` and add an entry:

```json
{ "name": "model-name", "provider": "Provider", "cutoff": "2025-06-01", "source": "https://vendor.example/docs/model-name" }
```

Use the training-data or knowledge cutoff from the vendor's own model page, and put that page in `source`. If the vendor gives only a month, use the 1st. Guesses, blog posts or "the model told me" are not enough, because everyone's results depend on these dates.

## Code Style

- TypeScript strict mode
- No comments that just narrate what code does
- Functions should be small and focused
- Errors should be handled gracefully (return null, don't crash)
- New features need tests

## Running Tests

```bash
npm test           # Watch mode
npm run test:run   # Single run (CI-style)
```

Tests are in `tests/` and use Vitest. Parser tests use fixture files in `tests/fixtures/`.

## Questions?

Open an issue. I try to reply within a couple of days.
