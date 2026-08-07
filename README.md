# dep-drift

**AI Knowledge Gap Scanner** — flags dependencies your AI coding assistant might hallucinate about.

Every AI model has a training data cutoff. If you're using a library published *after* that date, your AI might invent APIs, reference deprecated patterns, or confidently produce code that doesn't work. `dep-drift` tells you exactly which dependencies are at risk.

```
$ dep-drift --model gpt-4o

dep-drift report
Model: gpt-4o | Cutoff: 2024-10-01

┌───┬────────────────────┬─────────┬────────────┬───────┬──────────┐
│   │ Package            │ Version │ Published  │ Drift │ Severity │
├───┼────────────────────┼─────────┼────────────┼───────┼──────────┤
│ ● │ npm/tsup           │ 8.5.1   │ 2025-11-12 │ +408d │ high     │
├───┼────────────────────┼─────────┼────────────┼───────┼──────────┤
│ ◐ │ npm/@ai-sdk/openai │ 1.3.0   │ 2025-03-21 │ +172d │ medium   │
├───┼────────────────────┼─────────┼────────────┼───────┼──────────┤
│ ○ │ npm/zod            │ 3.24.0  │ 2024-12-10 │ +71d  │ low      │
└───┴────────────────────┴─────────┴────────────┴───────┴──────────┘

  █████████████████████████████░

  2 safe  5 drifted  0 unknown  (7 total)

  ⚠ 1 package(s) with HIGH drift — your AI will likely hallucinate about these
```

---

## Install

```bash
npm install -g dep-drift
```

Or run directly without installing:

```bash
npx dep-drift
```

Requires Node.js 20+.

---

## Usage

```bash
# Scan current directory (defaults to cursor-default model)
dep-drift

# Specify which AI model you're using
dep-drift --model claude-4-sonnet
dep-drift --model gpt-4o
dep-drift --model gemini-2.5-pro

# Output as JSON (for scripts/CI)
dep-drift --format json

# Output as markdown (for PR comments)
dep-drift --format markdown

# Scan a different directory
dep-drift --dir ~/projects/my-app

# Only check npm dependencies
dep-drift --ecosystem npm

# See all supported models
dep-drift models

# Verbose mode (shows each package being checked)
dep-drift --verbose

# Skip the local cache
dep-drift --no-cache
```

---

## CI Integration

Use `--fail-on` to fail your pipeline when drift exceeds a threshold:

```bash
# Fail if any dependency has HIGH drift (365+ days past cutoff)
dep-drift --fail-on high --format json

# Fail on medium or above (91+ days)
dep-drift --fail-on medium

# Fail on any drift at all
dep-drift --fail-on low
```

### GitHub Actions Example

```yaml
- name: Check AI knowledge drift
  run: npx dep-drift --model gpt-4o --fail-on high --format json
```

### Exit Codes

| Code | Meaning |
|------|---------|
| 0 | No drift exceeds the `--fail-on` threshold (or no `--fail-on` used) |
| 1 | Drift severity meets or exceeds the threshold |

---

## Supported Ecosystems

| Ecosystem | Files Parsed | Lockfile Support |
|-----------|-------------|-----------------|
| **npm** | `package.json` | `package-lock.json` (v1 & v3) |
| **Python** | `requirements.txt`, `pyproject.toml` | — |
| **Rust** | `Cargo.toml` | `Cargo.lock` |

When a lockfile is present, exact installed versions are used. Without one, version ranges (`^`, `~`) are resolved to the base version with fuzzy matching against the registry.

---

## Supported Models

Run `dep-drift models` to see all supported models:

```
gpt-4o                 OpenAI       2024-10-01
gpt-4.1                OpenAI       2025-03-01
gpt-4.5                OpenAI       2025-06-01
o3                     OpenAI       2025-03-01
claude-3.5-sonnet      Anthropic    2025-04-01
claude-4-sonnet        Anthropic    2025-11-01
claude-4.5-sonnet      Anthropic    2026-03-01
gemini-2.5-pro         Google       2025-08-01
copilot                GitHub       2025-06-01
cursor-default         Cursor       2026-03-01
```

> Cutoff dates are approximate estimates based on publicly available information. PRs welcome to refine them.

---

## How It Works

1. **Discover** — scans your project directory for dependency files
2. **Parse** — extracts package names and resolved versions
3. **Fetch** — queries public registries (npm, PyPI, crates.io) for publish dates
4. **Analyze** — compares each publish date against your model's training cutoff
5. **Report** — classifies drift severity and outputs the results

### Severity Levels

| Level | Condition | What it means |
|-------|-----------|---------------|
| **high** | 365+ days after cutoff | AI definitely doesn't know this version. Expect hallucinated APIs. |
| **medium** | 91–365 days after cutoff | AI has partial or outdated knowledge. Verify its suggestions. |
| **low** | 1–90 days after cutoff | AI might know most of it, but recent changes could be wrong. |
| **safe** | Before cutoff | AI's training data includes this version. |

### Caching

Registry responses are cached locally at `~/.dep-drift/cache/` with a 7-day TTL. First run hits the network; subsequent runs are near-instant. Use `--no-cache` to bypass.

---

## Contributing

Contributions welcome! Here's how to get started:

### Setup

```bash
git clone https://github.com/YOUR_USERNAME/dep-drift.git
cd dep-drift
npm install
npm run build
```

### Development

```bash
npm run dev        # Watch mode (rebuilds on change)
npm run lint       # Type-check
npm test           # Run tests (watch mode)
npm run test:run   # Run tests once
```

### Project Structure

```
src/
├── index.ts          # Entry point
├── cli.ts            # Commander setup
├── run.ts            # Pipeline orchestration
├── analyzer.ts       # Drift classification logic
├── cache.ts          # Local filesystem cache
├── cutoffs.ts        # Model cutoff database loader
├── types.ts          # Shared TypeScript interfaces
├── parsers/          # Dependency file parsers (npm, python, rust)
├── registries/       # Registry API clients (npm, pypi, crates.io)
└── reporters/        # Output formatters (terminal, json, markdown)
```

### Adding a New Model

Edit `data/cutoffs.json`:

```json
{ "name": "your-model", "provider": "Provider", "cutoff": "2025-06-01" }
```

### Adding a New Ecosystem

1. Create a parser in `src/parsers/` that implements `(dir: string) => Promise<Dependency[]>`
2. Create a registry client in `src/registries/` that implements `(name, version) => Promise<Date | null>`
3. Register both in their respective `index.ts` files

### Running Against Test Fixtures

```bash
node dist/index.js --dir tests/fixtures/npm-project --model gpt-4o --verbose
node dist/index.js --dir tests/fixtures/python-project --model claude-3.5-sonnet
node dist/index.js --dir tests/fixtures/rust-project --model gpt-4.1
```

---

## Roadmap

- [ ] `.depdriftrc.json` — project-level config (default model, ignored packages)
- [ ] Monorepo support — recursive scanning of workspace packages
- [ ] Go modules — `go.mod` parser + proxy.golang.org client
- [ ] Composer (PHP) — `composer.json` parser
- [ ] GitHub Action — first-class action with PR comment integration
- [ ] `--ignore` flag — skip specific packages from the report

---

## FAQ

**Q: Are the cutoff dates exact?**

No. AI providers don't always publish exact cutoff dates. The dates in `dep-drift` are conservative estimates. If a provider publishes an official date, we update. PRs welcome.

**Q: What about packages the AI was fine-tuned on after cutoff?**

Some providers do post-training updates. `dep-drift` only tracks the base training cutoff. If a model received specific fine-tuning on a newer version of a library, it might still know it — but that's hard to verify programmatically.

**Q: Does this work in monorepos?**

Currently it scans the directory you point it at. For monorepos, run it against each package directory or the root (it'll find the top-level `package.json`). Full workspace recursion is on the roadmap.

**Q: Why is my package showing as "unknown"?**

The exact version couldn't be found on the registry. This usually means the version in your `package.json` range doesn't exist as a published release (e.g., `^5.7.0` when the first release was `5.7.2`). With a lockfile present, this is rare.

---

## License

MIT
