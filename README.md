# dep-drift

**Find the dependencies your AI coding assistant is too old to know about.**

[![ci](https://github.com/Ajay702/dep-drift/actions/workflows/ci.yml/badge.svg)](https://github.com/Ajay702/dep-drift/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/llm-dep-drift)](https://www.npmjs.com/package/llm-dep-drift)
![license: MIT](https://img.shields.io/badge/license-MIT-blue)

Every model stops learning at some date. If your project uses Next 16, Zod 4 or ESLint 10 and your assistant was trained before they came out, it will happily write code for the old API. dep-drift reads your lockfile, checks each package against npm, PyPI or crates.io, and tells you which ones your model has never seen.

```bash
npx llm-dep-drift --model gpt-5
```

```
dep-drift  gpt-5 · knows packages up to 2024-09-30

┌──────────┬──────────────────────────┬──────────┬──────────────────────────────────────────┐
│ Severity │ Package                  │ Version  │ Why                                      │
├──────────┼──────────────────────────┼──────────┼──────────────────────────────────────────┤
│ high     │ nodemailer               │ 10.6.6   │ v10 line first released 2026-09-04       │
│ high     │ @tailwindcss/turbopack   │ 4.3.3    │ whole package first published 2026-07-31 │
│ high     │ @types/nodemailer        │ 8.0.2    │ v8 line first released 2026-04-04        │
│ high     │ lucide-react             │ 1.90.0   │ v1 line first released 2026-03-23        │
│ high     │ eslint                   │ 10.16.0  │ v10 line first released 2026-02-06       │
│ high     │ eslint-config-next       │ 16.5.1   │ v16 line first released 2025-10-22       │
│ …        │                          │          │                                          │
└──────────┴──────────────────────────┴──────────┴──────────────────────────────────────────┘

  23 high  5 medium  2 low  4 fine  (34 total)
```

<sub>A real run on one of my Next.js apps, cut after the first six rows.</sub>

No account, no API key, nothing sent anywhere except the public registry lookups.

## Make your assistant use it

The list is only useful if your assistant sees it. This writes a short note into your agent instructions file, and running it again replaces the old note instead of adding a second one:

```bash
npx llm-dep-drift --model gpt-5 --write AGENTS.md      # or CLAUDE.md, .cursorrules, .github/copilot-instructions.md
```

```markdown
## Dependencies newer than your training data

These packages are on versions released after a 2024-09-30 training cutoff.
Before writing code that uses them, read their docs, changelog or the installed type definitions instead of relying on memory.

- `next@16.5.1`: v16 line first released 2025-10-22. https://www.npmjs.com/package/next/v/16.5.1
- ...
```

Next.js already ships a note like this for itself. dep-drift writes one for every dependency.

## Add it to CI

**GitHub Actions.** This puts the report in the job summary, and `fail-on` is optional:

```yaml
- uses: actions/checkout@v4
- uses: Ajay702/dep-drift@v0
  with:
    model: gpt-5.5
    fail-on: high      # optional: fail the job if a package is newer than the model
```

**Anything else.** Exit codes are made for scripts: `0` = fine, `1` = `--fail-on` threshold hit, `2` = bad usage.

```bash
npx llm-dep-drift --model gpt-5.5 --fail-on high            # gate a pipeline
npx llm-dep-drift --format markdown >> pr-comment.md         # paste into a PR
npx llm-dep-drift --format json | jq '.results[] | select(.severity=="high") | .name'
```

## What counts as drift

A patch release after the cutoff almost never changes an API, so dep-drift doesn't flag it. It looks at what your installed version belongs to:

| Severity | Meaning |
|---|---|
| **high** | The whole package, or the major line you use (e.g. `v5`, or `0.7.x` for 0.x packages), first shipped after the cutoff. Expect made-up APIs. |
| **medium** | The minor line you use (e.g. `5.3.x`) shipped more than 90 days after the cutoff. New options and functions are likely missing. |
| **low** | The minor line shipped within 90 days of the cutoff. Probably fine. |

Versions come from, in order: `node_modules`, then the lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `uv.lock`, `poetry.lock`, `pdm.lock`, `Cargo.lock`), then an exact pin. If none of those exist, dep-drift works out what a fresh install of your range would get and marks it `(from ^1.2.0)` in the output.

Supported manifests: `package.json`, `requirements.txt`, `pyproject.toml` (PEP 621, dependency groups, Poetry) and `Cargo.toml`.

## Models

```bash
npx llm-dep-drift models
```

Every cutoff in [`data/cutoffs.json`](data/cutoffs.json) comes from the vendor's own model page, and the link is stored next to it. It covers current Claude, GPT and Gemini models. If yours is missing, pass the date yourself:

```bash
npx llm-dep-drift --cutoff 2025-06-01
```

Without `--model`, it uses `claude-sonnet-5-5`. Set the model you actually use, because the results depend on it.

## Options

The npm package is called `llm-dep-drift` because `depdrift` was already taken. If you install it globally (`npm i -g llm-dep-drift`), plain `dep-drift` works too.

```
-m, --model <name>      model to check against (see "npx llm-dep-drift models")
-c, --cutoff <date>     use your own training cutoff, e.g. 2025-06-01
-f, --format <type>     terminal | json | markdown | context
-w, --write <file>      write the assistant note into a file (AGENTS.md, CLAUDE.md, ...)
-d, --dir <path>        folder to scan (default: current folder)
-e, --ecosystem <type>  npm | pypi | crates | all
    --fail-on <level>   exit 1 if anything reaches low | medium | high
    --no-cache          skip the 24-hour local cache (~/.cache/dep-drift)
    --verbose           print each package as it is checked
```

## Limits

- **A cutoff is a date, not a guarantee.** Models know less about the last few months before their cutoff, and assistants with web search or docs tools can look things up. Treat this as a "check the docs" list, not proof the model is wrong.
- **0.x packages can be over-flagged.** Under semver, every 0.x minor can break things, so `0.163` counts as a new line. Projects like FastAPI stay on 0.x for years and rarely break, so read their "high" as "check the changelog".
- **One folder per run.** In a monorepo, run it in each package with `--dir`.
- **Public registries only.** Private npm registries and internal PyPI mirrors aren't read yet, so those packages show up as "could not check".
- **Direct dependencies only.** Your AI writes code against what you import, so transitive packages are skipped on purpose.

## Contributing

Corrections to model cutoffs are the most useful thing you can send. Please include a link to the vendor's page. Go, Ruby and PHP support would be great too. See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
git clone https://github.com/Ajay702/dep-drift && cd dep-drift
npm install && npm run test:run && npm run build
node dist/index.js --dir /path/to/your/project
```

I wrote dep-drift with a lot of help from Claude Code, which is how I kept running into this problem in the first place. The tests, the sample output and a source link for every cutoff date are in this repo if you want to check them.

## License

MIT
