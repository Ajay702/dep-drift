# dep-drift — Architecture

## High-Level Flow

```
┌─────────────┐     ┌──────────────┐     ┌────────────────┐     ┌──────────────┐
│  Dep File   │────▶│   Parser     │────▶│ Registry Fetch │────▶│   Analyzer   │
│  Discovery  │     │  (per-eco)   │     │  (publish date)│     │  (drift calc)│
└─────────────┘     └──────────────┘     └────────────────┘     └──────────────┘
                                                                        │
                                                                        ▼
                                                                 ┌──────────────┐
                                                                 │   Reporter   │
                                                                 │ (term/json/md)│
                                                                 └──────────────┘
```

---

## Directory Structure

```
dep-drift/
├── src/
│   ├── index.ts              # CLI entry point
│   ├── cli.ts                # Commander setup, arg parsing
│   ├── config.ts             # Config loading + defaults
│   ├── cutoffs.ts            # LLM training cutoff database
│   ├── parsers/
│   │   ├── index.ts          # Parser registry + auto-detection
│   │   ├── npm.ts            # package.json parser
│   │   ├── python.ts         # requirements.txt + pyproject.toml parser
│   │   └── rust.ts           # Cargo.toml parser
│   ├── registries/
│   │   ├── index.ts          # Registry router
│   │   ├── npm.ts            # npm registry API client
│   │   ├── pypi.ts           # PyPI JSON API client
│   │   └── crates.ts         # crates.io API client
│   ├── analyzer.ts           # Core drift calculation logic
│   ├── cache.ts              # Local filesystem cache
│   └── reporters/
│       ├── index.ts          # Reporter selection
│       ├── terminal.ts       # Colored CLI output
│       ├── json.ts           # JSON output
│       └── markdown.ts       # Markdown output
├── data/
│   └── cutoffs.json          # Default model cutoff dates (shipped with package)
├── tests/
│   ├── parsers/
│   ├── registries/
│   ├── analyzer.test.ts
│   └── fixtures/
├── package.json
├── tsconfig.json
├── tsup.config.ts
├── vitest.config.ts
├── CONTEXT.md
├── ARCHITECTURE.md
├── TASKS.md
└── README.md
```

---

## Module Responsibilities

### `cli.ts`
- Parse CLI args via commander
- Flags: `--model`, `--format`, `--ecosystem`, `--dir`, `--cache`, `--no-cache`, `--verbose`
- Orchestrates the pipeline: discover → parse → fetch → analyze → report

### `cutoffs.ts`
- Ships a default `cutoffs.json` with known model cutoff dates
- Users can override/extend via `.depdriftrc.json` or `--cutoff` flag
- Exports: `getCutoffDate(modelName: string): Date | null`
- Exports: `listModels(): ModelInfo[]`

### `parsers/`
- Each parser implements: `parse(filePath: string): Dependency[]`
- A `Dependency` is: `{ name, version, ecosystem, source_file }`
- Auto-detection: scan cwd for known files, run matching parsers
- Version ranges are resolved to the installed/locked version when lockfile exists

### `registries/`
- Each registry implements: `fetchPublishDate(name: string, version: string): Date | null`
- Concurrent fetching with configurable concurrency limit (default: 10)
- Graceful degradation: if a fetch fails, mark as "unknown" not crash

### `analyzer.ts`
- Input: `Dependency[]` + cutoff `Date`
- Output: `DriftReport` containing:
  - `safe`: deps published before cutoff (AI knows about them)
  - `drifted`: deps published after cutoff (AI might hallucinate)
  - `unknown`: couldn't determine publish date
  - `summary`: counts, percentages, severity

### `cache.ts`
- Location: `~/.dep-drift/cache/`
- Cache key: `{registry}/{package}/{version}.json`
- TTL: 7 days (publish dates don't change)
- Respects `--no-cache` flag

### `reporters/`
- Terminal: colored output with tables, severity indicators
- JSON: machine-readable, for CI integration
- Markdown: for PRs, docs, reports

---

## Data Model

### Dependency

```typescript
interface Dependency {
  name: string;
  version: string;          // resolved version (not range)
  ecosystem: 'npm' | 'pypi' | 'crates';
  sourceFile: string;       // which file it came from
}
```

### DriftResult

```typescript
interface DriftResult {
  dependency: Dependency;
  publishDate: Date | null;
  status: 'safe' | 'drifted' | 'unknown';
  driftDays: number | null;  // days after cutoff (null if safe/unknown)
  severity: 'none' | 'low' | 'medium' | 'high';
}
```

### Severity Levels

| Severity | Condition |
|----------|-----------|
| none | Published before cutoff |
| low | 1–90 days after cutoff (AI might know partial info) |
| medium | 91–365 days after cutoff |
| high | 365+ days after cutoff (AI definitely doesn't know this) |

---

## Model Cutoff Database (default)

```json
{
  "models": [
    { "name": "gpt-4o", "provider": "OpenAI", "cutoff": "2024-10-01" },
    { "name": "gpt-4.1", "provider": "OpenAI", "cutoff": "2025-03-01" },
    { "name": "gpt-4.5", "provider": "OpenAI", "cutoff": "2025-06-01" },
    { "name": "claude-3.5-sonnet", "provider": "Anthropic", "cutoff": "2025-04-01" },
    { "name": "claude-4-sonnet", "provider": "Anthropic", "cutoff": "2025-11-01" },
    { "name": "claude-4.5-sonnet", "provider": "Anthropic", "cutoff": "2026-03-01" },
    { "name": "gemini-2.5-pro", "provider": "Google", "cutoff": "2025-08-01" },
    { "name": "copilot", "provider": "GitHub", "cutoff": "2025-06-01" },
    { "name": "cursor-default", "provider": "Cursor", "cutoff": "2026-03-01" }
  ]
}
```

> These dates are approximate and will be updated as providers publish official cutoff info.

---

## CLI Interface

```bash
# Basic usage (scans cwd, uses cursor-default model)
dep-drift

# Specify model
dep-drift --model claude-4-sonnet

# Specify output format
dep-drift --format json
dep-drift --format markdown

# Scan specific directory
dep-drift --dir ./my-project

# Only scan specific ecosystem
dep-drift --ecosystem npm

# List known models
dep-drift models

# Skip cache
dep-drift --no-cache

# Verbose mode (show each dep being checked)
dep-drift --verbose
```

---

## Error Handling Strategy

- **Network failures**: retry once, then mark dep as "unknown"
- **Parse failures**: skip unparseable files, warn in verbose mode
- **Rate limiting**: respect registry rate limits, back off exponentially
- **Missing versions**: if exact version not found, try latest — mark as "approximate"

---

## Performance Targets

- 50 deps: < 5 seconds (with cache: < 500ms)
- 200 deps: < 15 seconds (with cache: < 1 second)
- Achieved via: concurrent registry fetches (10 parallel), local caching
