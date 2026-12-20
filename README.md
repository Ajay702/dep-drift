# dep-drift

**Tells your AI assistant what changed in deps newer than it.**

[![npm downloads](https://img.shields.io/npm/dw/llm-dep-drift)](https://www.npmjs.com/package/llm-dep-drift)
[![npm](https://img.shields.io/npm/v/llm-dep-drift)](https://www.npmjs.com/package/llm-dep-drift)
[![ci](https://github.com/Ajay702/dep-drift/actions/workflows/ci.yml/badge.svg)](https://github.com/Ajay702/dep-drift/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- Demo GIF goes here once recorded: ![dep-drift demo](docs/demo.gif) -->

```bash
npx llm-dep-drift --model gpt-5.5 --write AGENTS.md
```

One command, no account or API key. It finds the packages your model has never seen and writes what changed into the file your assistant reads first.

## Why

Every model stops learning at some date. If your project uses Next 16, Zod 4 or ESLint 10 and your assistant was trained before they came out, it will happily write code for the old API. dep-drift reads your lockfile, checks each package against npm, PyPI or crates.io, and tells you which ones your model has never seen. Where it can, it also pulls the breaking changes between the version your model knows and the one you actually have.

```bash
npx llm-dep-drift --model gpt-5
```

```
dep-drift  gpt-5 · knows packages up to 2024-09-30

┌──────────┬──────────────────────────┬──────────┬─────────────┬──────────────────────────────────────────────────────────┐
│ Severity │ Package                  │ Version  │ Model knows │ Why                                                      │
├──────────┼──────────────────────────┼──────────┼─────────────┼──────────────────────────────────────────────────────────┤
│ high     │ nodemailer               │ 10.6.6   │ 6.9.15      │ v10 line first released 2026-09-04 · 4 breaking changes  │
│ high     │ @tailwindcss/turbopack   │ 4.3.3    │ nothing     │ whole package first published 2026-07-31                 │
│ high     │ @types/nodemailer        │ 8.0.2    │ 6.4.16      │ v8 line first released 2026-04-04                        │
│ high     │ lucide-react             │ 1.90.0   │ 0.446.0     │ v1 line first released 2026-03-23 · 2 breaking changes   │
│ high     │ eslint                   │ 10.16.0  │ 9.11.1      │ v10 line first released 2026-02-06 · 23 breaking changes │
│ …        │                          │          │             │                                                          │
└──────────┴──────────────────────────┴──────────┴─────────────┴──────────────────────────────────────────────────────────┘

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
Don't rely on memory for them. Check the changes listed here, and read the docs, changelog or installed type definitions before writing code that uses them.

- `nodemailer@10.6.6`: v10 line first released 2026-09-04. You probably know 6.9.15; 77 releases since then.
  Breaking changes:
  - Error code 'NoAuth' renamed to 'ENOAUTH'
  - SESv2 SDK support, removed older SES SDK v2 and v3 , removed SES rate limiting and idling features
  - Node.js 20 or newer is required. The Node.js 6 syntax compatibility check and the .npmignore file are gone.
  Full changelog: https://cdn.jsdelivr.net/npm/nodemailer@10.6.6/CHANGELOG.md
- `next@16.5.1`: v16 line first released 2025-10-22. You probably know 14.2.13; 284 releases since then.
  It's a new major version, but the changelog doesn't mark any change as breaking. Read the upgrade or migration guide first.
  Full changelog: https://github.com/vercel/next.js/releases
- ...
```

This is the part a prompt can't easily do for you. The assistant doesn't know which of your packages moved on, and reading dozens of changelogs on every task would be slow and expensive. dep-drift does it once, in seconds, and the assistant reads the result.

### Where the changes come from

For each package that moved to a new major, or a minor more than 90 days past the cutoff, dep-drift works out the newest release before the cutoff ("Model knows") and looks for a changelog covering everything after it:

1. the `CHANGELOG.md` inside `node_modules` (or Cargo's downloaded source for Rust), so no network needed
2. the published npm package, through jsDelivr
3. a changelog file in the GitHub repo
4. GitHub release notes

It keeps entries under headings like "Breaking", "Major changes" or "Removed", plus anything marked `BREAKING` or `feat!:`, and puts removals and renames first. Results are cached for a week. Pass `--no-changes` to skip all of this.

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

**GitLab CI.** Add this job to `.gitlab-ci.yml` to save a Markdown report for each merge request:

```yaml
dependency-drift:
  image: node:22
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  script:
    - npx --yes llm-dep-drift --model gpt-5.5 --format markdown > dep-drift-report.md
  artifacts:
    when: always
    paths:
      - dep-drift-report.md
```

Replace `gpt-5.5` with the model your team uses. Add `--fail-on high` to the command to fail the job when high-severity drift is found. The report remains available in the job's artifacts.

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
    --no-changes        don't look up changelogs
    --no-cache          skip the local cache (~/.cache/dep-drift)
    --verbose           print each package as it is checked
```

## Limits

- **A cutoff is a date, not a guarantee.** Models know less about the last few months before their cutoff, and assistants with web search or docs tools can look things up. Treat this as a "check the docs" list, not proof the model is wrong.
- **0.x packages can be over-flagged.** Under semver, every 0.x minor can break things, so `0.163` counts as a new line. Projects like FastAPI stay on 0.x for years and rarely break, so read their "high" as "check the changelog".
- **One folder per run.** In a monorepo, run it in each package with `--dir`.
- **Public registries only.** Private npm registries and internal PyPI mirrors aren't read yet, so those packages show up as "could not check".
- **Changelogs vary a lot.** If a project doesn't mark breaking changes, or keeps them in a blog post, dep-drift can't find them. Big frameworks like Next.js do this, so for a new major version with nothing marked, the note tells the assistant to read the upgrade guide instead. Some packages (`@types/*`, for one) have no changelog at all.
- **GitHub allows 60 requests an hour without a token.** On a big project that runs out, and dep-drift tells you. Set `GITHUB_TOKEN` to get the rest. The GitHub Action passes one automatically.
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
