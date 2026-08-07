# Contributing to dep-drift

Thanks for wanting to contribute! This project is intentionally small and focused — we want to keep it that way.

## Quick Start

```bash
git clone https://github.com/YOUR_USERNAME/dep-drift.git
cd dep-drift
npm install
npm run build
node dist/index.js --help
```

## What We're Looking For

**High-value contributions:**
- New ecosystem parsers (Go, PHP/Composer, Ruby/Bundler)
- Improved model cutoff dates (with sources)
- Bug fixes with failing tests
- Performance improvements (especially registry fetch speed)
- CI integrations (GitHub Action, GitLab CI template)

**Good first issues:**
- Adding a new model to `data/cutoffs.json`
- Improving error messages
- Adding edge case test fixtures

**We'll probably decline:**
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
export async function fetchGoDate(name: string, version: string): Promise<Date | null> {
  // Hit proxy.golang.org or similar API
  // Return the publish/commit date for that version
}
```

### 3. Wire It Up

- Add to `src/parsers/index.ts` (the `parsers` array)
- Add to `src/registries/index.ts` (the `switch` statement)
- Add `'go'` to the `Ecosystem` type in `src/types.ts`
- Add test fixtures in `tests/fixtures/go-project/`
- Add unit tests in `tests/parsers/go.test.ts`

### 4. Test It

```bash
npm run build
node dist/index.js --dir tests/fixtures/go-project --model gpt-4o --verbose
npm run test:run
```

## Adding a New Model

Edit `data/cutoffs.json` and add an entry:

```json
{ "name": "model-name", "provider": "Provider", "cutoff": "2025-06-01" }
```

The cutoff date should be the approximate date after which the model has no training data. If you have a source (blog post, documentation), mention it in your PR description.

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

Open an issue. Keep it concise.
