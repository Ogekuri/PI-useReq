> [!CAUTION]
> ### 🚨 STRICTLY EXPERIMENTAL — PROOF OF CONCEPT (PRE-ALPHA)
> 
> ![Status: Proof of Concept](https://img.shields.io/badge/Status-Proof_of_Concept-red?style=flat-square) ![Stage: Pre-Alpha](https://img.shields.io/badge/Stage-Pre--Alpha-critical?style=flat-square) ![Maintenance: Personal Use Only](https://img.shields.io/badge/Scope-Personal_Use_Only-important?style=flat-square) ![Issues: Closed](https://img.shields.io/badge/Issues_%26_PRs-Not_Accepted-inactive?style=flat-square)
>
> **PLEASE READ CAREFULLY BEFORE USING THIS SOFTWARE:**
> 
> * **Very Early Stage:** This project is currently a raw **Proof of Concept (PoC)** in a **pre-alpha** state. It is nowhere near production-ready and may contain severe bugs, breaking changes, or incomplete logic.
> * **Personal Use Only:** This repository is developed, maintained, and shared strictly for **personal use**. 
> * **No Support or Feature Requests:** Please **do not** open issues, bug reports, or feature requests. They will not be addressed or accepted at this stage of development.
> * **No Warranty:** This software is provided **"AS IS"**, without warranty of any kind, express or implied. You may use it strictly for **testing and evaluation purposes** at your own sole risk.

# PI-useReq/pi-usereq (0.115.0)

<p align="center">
  <img src="https://img.shields.io/badge/node-%3E%3D24-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 24">
  <img src="https://img.shields.io/badge/typescript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9">
  <img src="https://img.shields.io/badge/license-GPL--3.0--only-491?style=flat-square" alt="License: GPL-3.0-only">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-6A7EC2?style=flat-square&logo=terminal&logoColor=white" alt="Platforms">
  <img src="https://img.shields.io/badge/docs-live-b31b1b" alt="Docs">
</p>

<p align="center">
<strong>pi-usereq is a pi extension that runs a requirements-first development workflow.</strong><br>
It turns a User Request into a living <em>Software Requirements Specification</em> (SRS), implements the corresponding
source code, and keeps the project documentation (<code>WORKFLOW.md</code>, <code>REFERENCES.md</code>, <code>FLOWCHART.md</code>, <code>README.md</code>)
in sync with the repository. All capabilities are exposed as slash commands and agent tools inside
<a href="https://pi.dev"><strong>pi</strong></a> (<code>pi-coding-agent</code> 1.12.0+).
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> |
  <a href="#requirements">Requirements</a> |
  <a href="#feature-highlights">Feature Highlights</a> |
  <a href="#prompts-and-agents">Prompts and Agents</a> |
  <a href="#default-workflow">Default Workflow</a> |
  <a href="#install-uninstall">Install/Uninstall</a> |
  <a href="#extension-usage">Extension Usage</a> |
  <a href="#note-on-git-usage">Note on Git usage</a>
</p>
<p align="center">
<br>
🚧 <strong>DRAFT:</strong> Proof-of-Concept (PoC) Version 📝 - Work in Progress 🏗️ 🚧<br>
⚠️ <strong>IMPORTANT NOTICE</strong>: Created with <a href="https://www.npmjs.com/package/pi-usereq"><strong>PI-useReq/pi-usereq</strong></a> 🤖✨ ⚠️<br>
<br>
</p>


## Quick Start

1. **Install the extension** (see [Install](#install)) and restart pi.
2. **Configure the project** (optional): run `/pi-usereq` to configure static code checkers, enabled tools, git automation, and notifications. Project directories are hardcoded to `usereq/docs`, `tests`, and `src`.
3. **Write the requirements**: run `/req-write <User Request>` to produce a first SRS draft, or `/req-create` to derive the SRS from the existing source code.
4. **Implement the source code**: run `/req-implement` to build the source from the requirements, or `/req-cover` to make the minimal changes that cover uncovered requirements.
5. **Update the documentation**: run `/req-workflow`, `/req-flowchart`, and/or `/req-references` to regenerate the project documentation from the source; `/req-readme` keeps this file aligned with the implementation.
6. **Iterate**: use `/req-change`, `/req-new`, `/req-fix`, `/req-refactor`, and `/req-check` to evolve requirements and code together.
7. **Recover** (if a run fails or is interrupted): invoke the next `/req-*` command directly — it auto-recovers the errored workflow state and continues on the retained worktree; run `/req-wtd` to restore the original base path and remove generated worktrees and branches.


## Requirements

- **Node.js** - 24.0.0 or newer, per the `engines` constraint in `package.json`.
- **pi CLI** (`pi.dev`) - the extension runs inside pi; requires `@earendil-works/pi-coding-agent` 1.12.0 or newer. A resolvable older host version surfaces one warning notification while the extension keeps working.
- **Git repository** - every prompt-backed `req-*` slash command plus the non-agentic `/req-references` and `/req-renumber` runs slash-command-owned git validation (`/req-print-result`, parameter-less `/req-continue`, and `/req-audit` do not; `/req-wtd` validates only repository discoverability): the project must be inside a git work tree, the tracked working tree must be clean, and `HEAD` must resolve (a detached `HEAD` is tolerated; a working branch is recommended because the branch name is embedded in generated worktree names).
- **Requirements documentation** - the hardcoded `usereq/docs` directory must contain the canonical documents required by the executed commands (`REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md`); the command table below lists each command's requirement, and `/req-write`, `/req-create`, `/req-workflow`, and `/req-references` are the entry points that generate them.
- **Static code checkers** - no checker is bundled or installed by pi-usereq: every configured checker must be installed on the system and reachable through `PATH`, for example from `~/.local/bin`, `~/.npm-global/bin`, or `~/bin` (see [Install](#install)). Unavailable checkers are skipped without failing the run. All 23 supported languages ship with default `Command` checkers (`C`, `C#`, `C++`, `Elixir`, `Go`, `Haskell`, `Java`, `JavaScript`, `Kotlin`, `Lua`, `Perl`, `PHP`, `Python`, `Ruby`, `Rust`, `Scala`, `Shell`, `Swift`, `SystemVerilog`, `TypeScript`, `Verilog`, `VHDL`, `Zig`).
- **Models** - model selection and model configuration are managed by the pi client, not by pi-usereq: the extension bundles no model files and exposes no model-related configuration or management surface (custom providers and models are configured in the pi client, e.g. `~/.pi/agent/models.json`, and selected through its model picker). The extension is model-agnostic: it captures the active provider, model id, and thinking level at command start and re-applies them after a worktree session switch and after `/req-wtd` restoration.


## Feature Highlights

- **20 slash commands** - 14 prompt-backed `req-*` commands plus the dedicated `/req-references`, `/req-renumber`, `/req-audit`, `/req-wtd`, `/req-continue`, and `/req-print-result` commands.
- **17 built-in agent tools** - token counting, summarization, compression, construct search, static-check, final-output JSON validation, SRS lookup/trace/lint, requirement verification, and unit-test execution tools for explicit files or for the configured project surface.
- **Interactive configuration menu** - `/pi-usereq` manages project-local directory and static-check overrides in `<base-path>/.usereq.conf` (anchored to the live cwd) and cross-project settings in `~/.config/pi-usereq/config.json`, persisting the complete configuration payload on every save (values equal to their defaults stay persisted, and `.usereq.conf` is created on every local save).
- **Standalone management and configuration CLI** - the `pi-usereq` bin exposes `--help`, `--ver`/`--version`, `--upgrade [--dev|--develop] [--force]`, `--uninstall`, plus `--get`/`--set`/`--unset`/`--print`/`--info`/`--print-raw`/`--write-config` over the `Local` (`.usereq.conf`) and `Global` (`~/.config/pi-usereq/config.json`) scopes (see [Standalone CLI](#standalone-cli-pi-usereq)).
- **Worktree-isolated runs** - prompt-command executions run in an isolated git worktree (created with `<prefix><project>-<branch>-<YYYYMMDDHHMMSS>` names) and are merged back with a stash-assisted fast-forward only when the final agent output parses as a final-output JSON object with `result` `ok`; runs carrying `result` `error` or violating the final-output JSON contract retain the worktree in `error`, and the next `/req-*` command auto-recovers the errored state and continues on the retained worktree instead of creating a new one.
- **Automatic commit guidance** - `AUTO_GIT_COMMIT=enable` (default) injects structured commit instructions (`<TYPE>(<COMPONENT>)<BREAKING>: <DESCRIPTION> [useReq]`) into every prompt; disabling it forces read-only git behavior and turns worktree orchestration off.
- **Notifications** - desktop notify command, sound effects (levels `none`/`low`/`mid`/`high`, default `alt+s` toggle) and Pushover push messages on prompt completion, interruption, or failure.
- **Runtime status bar** - the extension renders its identity, workflow state, current branch, context usage, active tool and static-check counts, elapsed time, and sound level in the pi status line.
- **Context-occupancy guardrails** - the `Context Files` settings row and every command invocation summary show the measured `[<percent>% context]` occupancy of the enabled context files against the selected model's max input context (or the documented 1,000,000-token fallback); prompt dispatch is aborted before worktree creation when the enabled context files exceed that limit.
- **First-party bundled prompt catalog** - prompts, git instructions, templates, and `src/resources/pi-prompts-contract.json` are maintained directly in this repository; authoring blueprints (`scripts/prompts_src/`) and reusable partials (`scripts/prompts_partials/`) compose deterministically via `scripts/build-prompts.mjs` and verify offline via `scripts/verify-prompts-contract.mjs`.
- **Debug surface** - config-gated `debug-*` slash commands and a standalone debug harness (`scripts/debug-extension.ts`, `scripts/pi-usereq-debug.sh`) for offline inspection and replay.


## Prompts and Agents

Each `/req-<name>` command is invoked inside pi as `/req-<name> [<User Request>]`. Prompt commands first run git validation and the
prompt-specific required-document checks, then (when `Auto git commit` and `Git worktree` are enabled) switch the session into an
isolated worktree, render the bundled prompt with the project context, and on success merge the changes back and leave the
repository clean. Merge and worktree deletion run only when the final agent output parses as a final-output JSON object with
`result` `ok`: outputs carrying `result` `error` park the workflow in `error`, and outputs violating the final-output JSON
contract (mandatory `result`, `summary`, and `next_commands` fields) park it in `error` with a diagnostic, both retaining the
worktree so the next `/req-*` command auto-recovers the errored state and continues on the retained worktree, or `/req-wtd`
disposes of it. Every prompt-backed `req-*` command prints an on-screen invocation summary (command name, passed arguments, and active
configuration); the full rendered prompt content is delivered only to the LLM agent and is never displayed on screen.
`/req-references` is non-agentic: it executes directly without starting an LLM session or
creating a worktree. `/req-audit` is non-agentic too: it anchors the audited project base to the live cwd (accepting no
arguments and rejecting `--prj-base` or `--base`), loads the effective static-check configuration from `<base-path>/.usereq.conf`
without mutating persisted configuration, verifies on the operating system the installation of every configured `Command`
checker executable through the same resolution used by static-check execution, and delivers via the UI-notification channel
one rounded table of all configured static checkers grouped by language with the columns `language`, `static-check`, and
`installed` (or a documented line when no checker is configured). `/req-print-result` reprints the final-output notification
of the last completed agentic workflow through one info notification; parameter-less `/req-continue` delivers the captured
Next-Workflow command table via one info notification; a parameterized `/req-continue` delegates to the selected captured
command, which owns its own orchestration.

> **Clean context between commands** — every `/req-*` orchestration keeps the session context content in place when it
> completes, so a subsequent command continues with the retained transcript. It is therefore recommended to start a new
> session with a clean context (run `/new`, pi's `Start a new session` action) before each new `/req-*` command, unless you
> actually need to keep the previous context (for example when the next command builds on the outputs of the previous one).
> At the end of every successful orchestration the extension emits one info notification with the parsed final-output report
> (markdown sections such as Summary and Outcome), the captured Next-Workflow command table, the context-retention sentence
> stating that the context was retained, the current context-usage percentage when available, and the `/req-continue` command
> table listing the captured follow-up commands. The extension retains that exact notification until the next agentic flow
> starts: `/req-print-result` re-prints it byte-identically (same ANSI formatting, same info severity) whenever the pi TUI
> cleared it, for example after opening the model picker.

> **Recommended context for analysis** — for the most effective analysis it is recommended to place the requirements,
> reference, and workflow documents in the prompt context by enabling the `Context Files` toggles for `REQUIREMENTS.md`,
> `REFERENCES.md`, and `WORKFLOW.md` (the settings-menu row then reads `Context Files  requirements:on (<chars>c/<tokens>t) • references:on (<chars>c/<tokens>t) • workflow:on (<chars>c/<tokens>t) [<percent>% context]`).
> The enabled canonical documents are injected into every bundled prompt through `%%CONTEXT_FILES%%`, so the agent analyzes
> the requirements, the reference index, and the workflow documentation together with the source code. When at least one
> context file is enabled, the measured occupancy is reported as a `[<percent>% context]` suffix whenever at least one enabled
> context file exists and contributes tokens, and prompt dispatch aborts
> before worktree creation if the enabled context files exceed the selected model's max input context (or the 1,000,000-token fallback).

| Command | Description | Required docs |
| --- | --- | --- |
| `/req-write` | Produce a *SRS* draft based on the User Request description | none |
| `/req-create` | Write a *Software Requirements Specification* using the project's source code | none |
| `/req-recreate` | Reorganize and update the *Software Requirements Specification* based on source code analysis (preserve requirement IDs) | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-renumber` | Deterministically renumber requirement IDs in the *Software Requirements Specification* without changing requirement text or order | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-analyze` | Produce an analysis report | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-change` | Update the requirements and implement the corresponding changes | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-check` | Run the requirements check | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-cover` | Implement minimal changes to cover uncovered existing requirements | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-fix` | Fix a defect without changing the requirements | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-implement` | Implement source code from requirements from scratch | `REQUIREMENTS.md` |
| `/req-new` | Implement a new requirement and the corresponding source code changes | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-refactor` | Perform a refactor without changing the requirements | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-readme` | Write `README.md` from user-visible implementation evidence | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-references` | Write a `REFERENCES.md` using the project's source code (non-agentic, commits the regenerated file) | none |
| `/req-workflow` | Write a `WORKFLOW.md` using the project's source code | none |
| `/req-flowchart` | Write a `FLOWCHART.md` using the project's source code | `REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md` |
| `/req-wtd` | Restore the base path, switch to the main branch, and remove the current or generated worktree (non-agentic) | none |
| `/req-audit` | Audit the installation of configured static checker executables (non-agentic; anchored to the live cwd project base; accepts no arguments; delivers the grouped `language`/`static-check`/`installed` table via UI notification) | none |
| `/req-continue` | Continue the previous agentic workflow with a captured Next-Workflow command: with an integer ordinal, dispatch the captured command of that rank with its captured input text; without arguments, deliver the captured Next-Workflow command table via UI notification | depends on the delegated command |
| `/req-print-result` | Re-print the retained final-output notification of the last completed agentic workflow exactly as it was emitted (non-agentic) | none |

Bundled prompts substitute project-derived values through `%%` placeholders, including `%%TEMPLATE_PATH%%` (bundled template directory), `%%GUIDELINES_FILES%%` (applicable language style guides), `%%ARGS%%` (command arguments), `%%PROMPT%%` (command name), `%%COMMIT%%` (git commit or read-only instruction), and `%%CONTEXT_FILES%%` (the canonical docs, when the corresponding context-file toggles are enabled in the settings menu).

The prompt-backed commands `/req-analyze`, `/req-change`, `/req-check`, `/req-cover`, `/req-fix`, `/req-implement`, `/req-new`, `/req-readme`, `/req-refactor`, and `/req-write` resolve their User Request from the raw command input: empty (or whitespace-only) input substitutes a fixed placeholder stating that no specific request was given; input whose first non-whitespace character is `@` is treated as a file reference — the referenced text file's content becomes the request text (the path may be double-quoted, single-quoted, backslash-escaped, or plain; a leading `~` expands to the home directory; missing files, non-regular files, binary content, and empty files are rejected with deterministic errors naming the file path); any other input passes through verbatim. All other prompt-backed commands keep verbatim raw-input passthrough.

> **Note on `pi` CLI >= 1.11.0 `@` file autocomplete** — on `pi` CLI 1.11.0 or newer, selecting an entry from `@` file autocomplete strips the leading `@` prefix in the editor. Because the 10 covered `/req-*` commands above (`analyze`, `change`, `check`, `cover`, `fix`, `implement`, `new`, `readme`, `refactor`, `write`) currently require a leading `@` to load a file's contents as the User Request, type or restore the leading `@` prefix manually when passing `@<path>`.

### Bundled Prompt Catalog and Contract Verification

All runtime prompt assets are first-party resources maintained directly inside this repository under `src/resources/`:

- `src/resources/prompts/` — 15 composed workflow prompt files (`analyze.md` through `write.md`).
- `src/resources/instructions/` — git instruction fragments (`git_commit.md`, `git_read-only.md`).
- `src/resources/templates/` — canonical authoring and documentation templates (`Agentic_Text_Authoring_Guidance.md`, `Document_Source_Code_in_Doxygen_Style.md`, `HDT_Test_Authoring_Guide.md`, `Requirements_Template.md`).
- `src/resources/pi-prompts-contract.json` — deterministic v1 contract manifest recording supported capabilities, SHA-256 asset digests, and canonical workflow profiles.

The bundled prompt files under `src/resources/prompts/` are composed deterministically from first-party authoring sources kept under `scripts/` (excluded from the published npm package):

- `scripts/prompts_src/` — 15 workflow prompt blueprints.
- `scripts/prompts_partials/` — 7 reusable shared partial blocks.

Use the local prompt composer (`scripts/build-prompts.mjs`) to rebuild prompts, regenerate the contract manifest, or check for drift offline:

```text
node scripts/build-prompts.mjs [--build | --check] [--contract | --check-contract]
```

- `--build` *(default when no mode flag is given)* — compose all 15 blueprints and partials into `src/resources/prompts/*.md` while validating placeholders, formatting, size limits, and tool allowlists.
- `--check` — verify zero drift between `scripts/prompts_src/` + `scripts/prompts_partials/` and `src/resources/prompts/*.md` without writing files (cannot be combined with `--build`).
- `--contract` — deterministically regenerate `src/resources/pi-prompts-contract.json` from `src/resources/`.
- `--check-contract` — verify `src/resources/pi-prompts-contract.json` offline against disk assets and canonical workflow profiles (cannot be combined with `--contract`).

```bash
# Compose bundled prompts and regenerate the contract manifest
node scripts/build-prompts.mjs --build --contract

# Verify zero prompt drift and contract parity offline
node scripts/build-prompts.mjs --check --check-contract
```

For standalone offline verification of `src/resources/pi-prompts-contract.json` (schema version, `minPiUseReq` SemVer compatibility, supported capabilities, regular non-symlink asset inventory and SHA-256 digests, canonical workflow profiles, tool/placeholder allowlists, and in-memory dry-rendering with zero network calls or mutations), run:

```bash
node scripts/verify-prompts-contract.mjs --source src/resources
# Optional flags: [--manifest <FILE>] [--target-version <X.Y.Z>] [--json]
```


## Default Workflow

Click to zoom flowchart image.

[![Flowchart](https://raw.githubusercontent.com/Ogekuri/PI-useReq/refs/heads/master/images/flowchart-bw.svg)](https://raw.githubusercontent.com/Ogekuri/PI-useReq/refs/heads/master/images/flowchart-bw.svg)


## Project's Documentation

### Project's Tree

```text
.
├── .usereq.conf               # project-local configuration (static-check only; created by every local save)
├── usereq/                      # hardcoded docs directory (`usereq/docs`)
│   └── docs/
│       ├── REQUIREMENTS.md      # Software Requirements Specification (SRS)
│       ├── WORKFLOW.md          # runtime/execution units and call traces
│       ├── REFERENCES.md        # symbol index generated from the source
│       └── FLOWCHART.md         # workflow flowchart (generated on demand)
├── src/                         # source code and first-party bundled resources (`src/resources/`)
├── tests/                       # unit tests suite
├── scripts/                     # release/build gate, debug harness, launcher, prompt composer/verifier
│   ├── prompts_src/             # first-party prompt authoring blueprints (15 workflows)
│   ├── prompts_partials/        # reusable prompt partials (7 shared blocks)
│   ├── build-prompts.mjs        # deterministic prompt composer and contract generator/checker
│   └── verify-prompts-contract.mjs # offline verifier for `src/resources/pi-prompts-contract.json`
├── images/                      # project assets (flowchart, logo)
└── ~/.config/pi-usereq/         # cross-project global configuration (outside the repo)
    └── config.json              # global overrides (context-files, tools, git, debug, notifications)
```

Configuration is split across two JSON files with complete persistence (every parameter is saved on each write, absent
parameters materialize from the shipped defaults, and values equal to their defaults stay persisted):

- **Project-local configuration (`<base-path>/.usereq.conf`)**, anchored to the live cwd, stores `static-check`
  (per-language `enabled` and `checkers`) only. Project directories are hardcoded to `usereq/docs`, `tests`, and single `src`,
  and removed keys (`docs-dir`, `tests-dir`, `src-dir`) are rejected fail-closed. Every local save persists the complete payload: values equal to their
  defaults stay persisted, and the file is created even when all settings match their defaults.
- **Global configuration (`~/.config/pi-usereq/config.json`)** stores the complete payload of all remaining cross-project
  settings (`context-files-*`, `enabled-tools`, `AUTO_GIT_COMMIT`, `GIT_WORKTREE_*`, `DEBUG_*`, `notify-*`, and
  `PI_NOTIFY_*`). Directory and `static-check` keys are managed exclusively in `.usereq.conf`, are ignored if present
  in `config.json`, and no legacy migration is performed; one upgrade-time exception applies to `enabled-tools`
  (see the `Enable tools` row in [Settings Menu](#settings-menu-pi-usereq)).


## Install/Uninstall

### Install

Install the extension package with the pi CLI:

```bash
pi install npm:pi-usereq
```

Or install it directly from the git repository:

```bash
pi install git:github.com/Ogekuri/PI-useReq
```

Reload pi (restart the session).

On pi-package installations (npm or git source, user scope or project scope) the extension also deploys a best-effort
`pi-usereq` launcher symlink in the pi agent bin directory (`~/.pi/agent/bin` by default, honoring `PI_CODING_AGENT_DIR`)
targeting the packaged `scripts/pi-usereq.js`, plus one additional `~/bin/pi-usereq` link when the `~/bin` directory already
exists. Existing links resolving to the current target are left untouched, divergent symlinks are replaced, and foreign
non-symlink entries are never overwritten. If the same package ends up installed twice from different pi-managed sources,
only one installation activates: the duplicate skips registration instead of emitting per-tool conflict diagnostics.

Static checkers are not bundled or installed by pi-usereq. `req-static-check`, `req-files-static-check`, and `/req-audit` resolve every configured checker from `PATH` (system directories and user-home directories such as `~/.local/bin` or `~/.npm-global/bin`), skip the checkers that are not installed, and `/req-audit` reports which configured checkers resolve on the current system. Install the checkers you need, for example:

- npm (global): `npm install -g pyright ruff eslint typescript`
- Python: `pip install pyright ruff bandit` (or `pipx install ruff`)
- Debian/Ubuntu: `sudo apt install cppcheck clang-format clang-tidy flawfinder bandit`
- macOS: `brew install cppcheck clang-format`
- Arch: `sudo pacman -S cppcheck clang`
- Windows: `choco install cppcheck llvm` or `scoop install cppcheck llvm`
- Rust toolchain (provides `cargo` for the default `cargo clippy` and `cargo geiger` checkers): https://rustup.rs ; optional `cargo geiger` support: `cargo install cargo-geiger`

Every executed checker is printed as one block of the static-check report: the `# Static-Check(...)` header with the complete executed command line (checker, arguments, and the paths or files it runs on), captured output fenced in triple backticks when non-empty, `Result: OK` or `Result: ERROR`, and one empty line.

### Uninstall

Remove the extension package with the pi CLI (use the same source you installed from):

```bash
pi remove npm:pi-usereq
```

Or, if it was installed from git:

```bash
pi remove git:github.com/Ogekuri/PI-useReq
```

Or, for a global npm installation, run the management CLI, which removes the global npm package and the deployed launcher links:

```bash
pi-usereq --uninstall
```

Then reload pi. Optionally delete the global configuration file `~/.config/pi-usereq/config.json` and any project-local
`<base-path>/.usereq.conf` files you created.


## Extension Usage

> The bulk of the extension capabilities are covered by the [Prompts and Agents](#prompts-and-agents) table; this section documents the tools, the standalone CLI, the settings menu, and the side features.

### Extension Custom Tools

The extension registers the following agent tools (available to the LLM inside pi). All parameters are exposed through the pi tool-call contract; `FILE` entries may be project-relative or absolute paths. Compressed and search outputs always prefix every code-block line with its original source line number; search excerpts reproduce matched construct source lines as-is, including comments.

- Count tokens and chars for the given files
  `req-files-tokens FILE [FILE ...]`

- Generate LLM summary markdown for the given files
  `req-files-summarize FILE [FILE ...]`

- Generate compressed output for the given files
  `req-files-compress FILE [FILE ...]`

- Find and extract specific constructs from the given files
  `req-files-search TAG PATTERN FILE [FILE ...]`

- Run static analysis on the given files using the checkers configured for their extensions
  `req-files-static-check FILE [FILE ...]`

- Count tokens and chars for the canonical docs in hardcoded `usereq/docs` (`REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md`)
  `req-tokens`

- Generate LLM summary markdown for hardcoded `src`
  `req-summarize`

- Generate `REFERENCES.md` from hardcoded `src` and overwrite `usereq/docs/REFERENCES.md`
  `req-references`

- Generate compressed output for hardcoded `src`
  `req-compress`

- Find and extract specific constructs from hardcoded `src`
  `req-search TAG PATTERN`

- Run static analysis on hardcoded `src` plus `tests` (excluding `tests/fixtures/`)
  `req-static-check`

- Validate inline JSON text and/or JSON files against the final-output JSON contract (`result` must be `ok` or `error`, `summary` a string, `next_commands` an array) and return a monolithic markdown verdict
  `req-result-json-validator [content] [files FILE [FILE ...]]`

- Query `REQUIREMENTS.md` by requirement IDs or ID ranges, prefix, section, or regex pattern and report the next available ID per prefix
  `req-srs-lookup`

- Build a live bidirectional traceability matrix between `REQUIREMENTS.md`, `@satisfies` source symbols, and unit tests (`summary`, `full`, `uncovered`, or `orphans` modes)
  `req-trace`

- Deterministically lint `REQUIREMENTS.md` for duplicate IDs, forbidden `shall`, missing RFC 2119 keywords, over-long bullets, malformed IDs, and broken internal cross-references
  `req-srs-lint`

- Execute the project unit tests (auto-detected or explicit command/pattern) with a finite timeout and bounded output, returning a structured `PASS`/`FAIL`/`TIMEOUT` verdict
  `req-test`

- Inspect pending and stale requirement IDs and host tool gates (`action` `status`) or record `OK`/`FAIL` verdicts with evidence (`action` `record`, `items`) in the session-scoped verification ledger
  `req-verification action [items]`

The set of startup tools active for a project is configurable through `Enable tools` in the
[settings menu](#settings-menu-pi-usereq).

#### Supported `<TAG>` in search commands

- **Python**: CLASS, FUNCTION, DECORATOR, IMPORT, VARIABLE
- **C**: STRUCT, UNION, ENUM, TYPEDEF, MACRO, FUNCTION, IMPORT, VARIABLE
- **C++**: CLASS, STRUCT, ENUM, NAMESPACE, FUNCTION, MACRO, IMPORT, TYPE_ALIAS
- **C#**: CLASS, INTERFACE, STRUCT, ENUM, NAMESPACE, FUNCTION, PROPERTY, IMPORT, DECORATOR, CONSTANT
- **Rust**: FUNCTION, STRUCT, ENUM, TRAIT, IMPL, MODULE, MACRO, CONSTANT, TYPE_ALIAS, IMPORT, DECORATOR
- **JavaScript**: CLASS, FUNCTION, COMPONENT, CONSTANT, IMPORT, MODULE
- **TypeScript**: INTERFACE, TYPE_ALIAS, ENUM, CLASS, FUNCTION, NAMESPACE, MODULE, IMPORT, DECORATOR
- **Java**: CLASS, INTERFACE, ENUM, FUNCTION, IMPORT, MODULE, DECORATOR, CONSTANT
- **Go**: FUNCTION, METHOD, STRUCT, INTERFACE, TYPE_ALIAS, CONSTANT, IMPORT, MODULE
- **Ruby**: CLASS, MODULE, FUNCTION, CONSTANT, IMPORT, DECORATOR
- **PHP**: CLASS, INTERFACE, TRAIT, FUNCTION, NAMESPACE, IMPORT, CONSTANT
- **Swift**: CLASS, STRUCT, ENUM, PROTOCOL, EXTENSION, FUNCTION, IMPORT, CONSTANT, VARIABLE
- **Kotlin**: CLASS, INTERFACE, ENUM, FUNCTION, CONSTANT, VARIABLE, MODULE, IMPORT, DECORATOR
- **Scala**: CLASS, TRAIT, MODULE, FUNCTION, CONSTANT, VARIABLE, TYPE_ALIAS, IMPORT
- **Lua**: FUNCTION, VARIABLE
- **Shell**: FUNCTION, VARIABLE, IMPORT
- **Perl**: FUNCTION, MODULE, IMPORT, CONSTANT
- **Haskell**: MODULE, TYPE_ALIAS, STRUCT, CLASS, FUNCTION, IMPORT
- **Zig**: FUNCTION, STRUCT, ENUM, UNION, CONSTANT, VARIABLE, IMPORT
- **Elixir**: MODULE, FUNCTION, PROTOCOL, IMPL, STRUCT, IMPORT
- **Verilog**: MODULE, FUNCTION, CONSTANT, MACRO, IMPORT, SIGNAL
- **SystemVerilog**: MODULE, INTERFACE, NAMESPACE, CLASS, FUNCTION, CONSTANT, TYPEDEF, STRUCT, ENUM, MACRO, IMPORT, PROPERTY, SIGNAL
- **VHDL**: MODULE, IMPL, NAMESPACE, COMPONENT, FUNCTION, METHOD, STRUCT, ENUM, TYPE_ALIAS, CONSTANT, SIGNAL, IMPORT

### Standalone CLI (`pi-usereq`)

The npm package ships the `pi-usereq` bin (`scripts/pi-usereq.js`), which runs the TypeScript CLI entry point `src/cli.ts`. Inside a pi-package installation the extension deploys a best-effort `pi-usereq` launcher symlink into the pi agent bin directory, so the command is available directly; from a source checkout run it with `npm run cli -- <options>`.

Analysis and static-check options mirror the agent tools for scripting and debugging:

```text
--files-tokens FILE [FILE ...]
--files-summarize FILE [FILE ...]
--files-compress FILE [FILE ...] [--verbose]
--files-find TAG PATTERN FILE [FILE ...] [--verbose]
--files-static-check FILE [FILE ...]
--summarize [--verbose]
--compress [--verbose]
--find TAG PATTERN [--verbose]
--tokens
--static-check
--test-static-check command [FILES...]
--enable-static-check LANG=Command,CMD[,PARAM...]   (repeatable; e.g. --enable-static-check python=command,ruff,check)
--base <path>        # project base for explicit-file and config-repair flows
--here               # use the current directory as project base
--verbose
```

Project-scoped commands (`--summarize`, `--compress`, `--tokens`, `--find`, `--static-check`) always target the current project configuration and reject `--base` (use `--here`).

Management commands are dispatched before the analysis flags; an empty invocation prints the full help screen:

```text
--help [--upgrade|--dev|--develop|--uninstall|--ver|--version]
--ver | --version    # three aligned lines: Current Installed, Latest @ NPMjs, Latest @ GitHub
--upgrade [--dev|--develop] [--force]
--uninstall
```

`--upgrade` updates through the pi CLI (`pi update npm:pi-usereq` by default; with `--dev`/`--develop` it resolves the latest GitHub release tag and runs `pi install git:github.com/Ogekuri/PI-useReq@<tag>`, aborting with an error when the release probe fails), skips the update when the npm channel is already latest, and reconciles a different installed source with `pi remove` plus `pi install`; `--force` only skips that already-latest gate (the pi CLI `--force` option affects its own self-update path and adds no forced-reinstall semantics for extension packages). `--uninstall` runs `npm uninstall -g pi-usereq` and removes the deployed launcher links.

The additive configuration CLI reads and writes the same `Global` (`~/.config/pi-usereq/config.json`) and `Local`
(`<base-path>/.usereq.conf`) scopes as the settings menu. Paths are case-sensitive, colon-separated, and rooted at `Global`
or `Local` (`static-check` only lives under `Local`; removed directory keys `docs-dir`, `tests-dir`, and `src-dir` are rejected fail-closed; all remaining parameters live under
`Global`). Array tokens support `:append`, `:+`, `:insert:<Idx>`, `:<Idx>`, and `:<Idx>:<Field>`:

```text
--print [Path]        # deterministic tree with current values and default/custom status
--info [Path]         # schema documentation, allowed values, and ready-to-use commands
--print-raw           # unmodified global configuration file bytes
--get Path            # undecorated JSON value
--set Path VALUE      # typed mutation persisting the complete scope payload; silent on success
--unset Path          # restore a default (kept persisted), remove a row, or reset an optional field
--write-config        # materialize absent schema defaults into both Global and Local (.usereq.conf) files, preserving persisted values
```

```bash
pi-usereq --get Local:static-check:Python:enabled
pi-usereq --set Local:static-check:Python:enabled disable
pi-usereq --print Local
pi-usereq --info Local:static-check:Python:checkers
pi-usereq --print Global
```

### Settings Menu (`/pi-usereq`)

The interactive configuration menu exposes every user-facing setting, anchored to the live cwd; every change is
persisted automatically as the complete payload of the corresponding file, including values equal to their defaults:

- **Context Files** — toggles to inject `REQUIREMENTS.md`, `REFERENCES.md`, and `WORKFLOW.md` into the prompt context through `%%CONTEXT_FILES%%`. Each toggle shows the measured file size (`<chars>c/<tokens>t`) plus its occupancy share, and the summary row appends the overall `[<percent>% context]` suffix. It is recommended to keep all three toggles enabled (`requirements:on • references:on • workflow:on`) so the analysis commands receive the canonical documents in their context.
- **Auto git commit** — `enable` (default) injects git commit instructions into every prompt; `disable` forces read-only git behavior (`git_read-only.md`) and turns worktree orchestration off.
- **Git worktree** / **Worktree prefix** — enable/disable prompt-command worktree isolation and set the name prefix (default `PI-useReq-`).
- **Language static code checkers** — project-local (`<base-path>/.usereq.conf`) per-language `enable`/`disable` flags and `Command`-module checker definitions (view/remove/reset with confirmation); the complete per-language configuration, including entries equal to shipped defaults, is persisted on every save.
- **Enable tools** — the subset of configurable startup tools activated for the project: the 17 `req-*` custom tools plus the embedded pi tools (`read`, `bash`, `powershell`, `edit`, `write`, `grep`, `find`, `ls`, and `codemode` enabled by default; `tool_search` configurable and disabled by default). Every configurable `req-*` tool is enabled by default: the shipped defaults derive from the full configurable custom-tool inventory (`PI_USEREQ_CUSTOM_TOOL_NAMES`), so tools introduced by a new release come up enabled. After an upgrade, a persisted `enabled-tools` selection in `~/.config/pi-usereq/config.json` that exactly matches one of the previously shipped default selections is recognized as a stale default and resolves to the current defaults on the next load (and is re-persisted on the next save); every other persisted selection — including explicit per-tool disables and `Disable all` (empty selection) — is kept exactly as saved and never overwritten. Maintainers: when a release changes the shipped default selection, append the previous default selection to `PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS` (`src/core/pi-usereq-tools.ts`) so upgrades keep adopting stale defaults.
- **Notifications** — command-notify, sound, and Pushover settings with per-event routing (completed/interrupted/failed). Non-agentic `/req-references`, `/req-audit`, and `/req-wtd` runs never dispatch command-notify, sound, or Pushover effects.
- **Debug** — debug logging: global enablement, prompt-content logging (`Enable debug prompts` plus `Log path for prompts`), `Generated log files` reference row, `Enable debug commands for tools`, `Log on status` workflow-state multi-select filter, status-change/workflow-event toggles, and enabled tools/prompts.
- **Show local configuration** — persist pending changes, close the menu, and write the persisted `<base-path>/.usereq.conf` text into the editor.
- **Show global configuration** — persist pending changes, close the menu, and write the persisted `~/.config/pi-usereq/config.json` text into the editor.
- **Reset defaults** — restore the default local and global configuration with a confirmation preview.

### Extension Side Features

#### Sound

The extension plays a bundled sound effect when a prompt ends (completed, interrupted, or failed - each event is independently toggleable) and the active sound level is not `none`.

- Sound levels: `none` → `low` → `mid` → `high`.
- Default toggle shortcut: `alt+s` (cycles the active runtime level; configurable via `notify-sound-toggle-shortcut`).
- Each level maps to a configurable shell command; the defaults use `paplay` on the bundled `Soft-high-tech-notification-sound-effect.mp3` with the `%%INSTALLATION_PATH%%` keyword resolved to the installed extension path.

#### Notifications

- **Command notify** — a configurable desktop-notification command (`PI_NOTIFY_CMD`) run when the selected prompt-end events occur for agentic `/req-*` prompt runs.
- **Pushover** — optional Pushover push notifications (`notify-pushover-*`): user key, API token, priority, title, and text template; disabled until both credentials are set. Only agentic `/req-*` prompt runs dispatch Pushover messages.

#### Status Bar

The extension renders a status field in the pi status line showing: extension identity, workflow state (`idle`/`checking`/`running`/`merging`/`done`/`warning`/`error`, prefixed with the active request name while an orchestration runs, e.g. `analyze ➔ running`), current branch, context-usage gauge, active tool count (`tool`), enabled static-check language count (`check`), elapsed timers (running orchestration, accumulated context, and session total), and the active sound level.

#### Debug

- Config-gated slash commands that run the project tools and notify the tool output in the main window: `debug-compress`, `debug-references`, `debug-static-check`, `debug-summarize`, `debug-tokens`.
- Standalone debug harness: `scripts/pi-usereq-debug.sh` (bash wrapper) and `scripts/debug-extension.ts` with subcommands `inspect`, `session-start`, `command`, `tool`, and `sdk-smoke`.
- Debug logging writes JSON entries into one `<project>-<branch>-<timestamp>-<command>-debug.json` file under `Log path for prompts` (`DEBUG_PROMPTS_LOG_PATH`), filtered by prompt/tool name and workflow status; the JSON log filename is derived per run and is not user-configurable.
- **Prompt content logging** — when both `Debug` and `Enable debug prompts` are enabled (the `Debug > Enable debug prompts` menu entry), the exact rendered prompt delivered to the LLM agent through `sendMessage`/`sendUserMessage` is saved under `Log path for prompts` (`DEBUG_PROMPTS_LOG_PATH`, default `/tmp/PI-useReq`). Every debug file of one run is prefixed `<project>-<branch>-<timestamp>-<command>`, reusing exactly the components of the run's generated worktree/branch name without the configured worktree prefix (e.g. `GAlias-work-20261119083733-req-implement-request.md` and `GAlias-work-20261119083733-req-implement-prompt.md` for a run launched from branch `work` of the `GAlias` repository). The `-prompt.md` file is byte-identical to the rendered prompt delivered to the model; the `-request.md` file contains the exact on-screen command invocation summary. Prompt logging depends only on the global `Debug` flag plus `Enable debug prompts` (it is exempt from the `Log on status` workflow filter); nothing is written while `Debug` is disabled. Relative log paths resolve against the project root, and trailing slashes are stripped from the configured path.

  Because the saved file contains exactly what pi-usereq sent, you can replicate the same send from the `pi` CLI, outside pi-usereq and without the extension installed:

  ```bash
  # Replay the exact saved prompt as a one-shot task argument
  pi -p "$(cat /tmp/PI-useReq/GAlias-work-20261119083733-req-implement-prompt.md)"

  # Feed extra material on stdin while replaying an analysis request
  cat errors.log | pi -p "Analyze these errors and suggest how to fix them"

  # Reuse a saved prompt as coding-style guidance through an appended system prompt
  pi -p "Rewrite this function" --append-system-prompt /tmp/PI-useReq/GAlias-work-20261119083733-req-implement-prompt.md
  ```

- **Provider error logging** — when a dispatched `req-*` run receives a provider response with status >= 400, pi-usereq writes the exact failing request payload into `<project>-<branch>-<timestamp>-<command>-error-<status>.json` (raw provider-request JSON), the provider error message text into `<project>-<branch>-<timestamp>-<command>-error-<status>-response.txt`, a byte-for-byte snapshot of the retained execution session into `<project>-<branch>-<timestamp>-<command>-error-<status>-session.jsonl`, and replay metadata into `<project>-<branch>-<timestamp>-<command>-error-<status>-replay.json`, all beside the run's `-request.md` and `-prompt.md` files; additional same-status failures of the same run append a `-retry-<n>` marker before the extension. The `-replay.json` sidecar carries the provider, base URL, model id, thinking level, context window, max output tokens, the retained execution-session file, and ready-to-use replay commands; `replayCommands.piFork` targets the log-local `-session.jsonl` snapshot, which freezes the transcript exactly at the failing provider request (before any context edit or compaction). You can re-generate the failure for immediate pi CLI debugging:

  ```bash
  # Run the complete failing provider request recorded in the sidecar
  # (`replayCommands.provider` is a ready-to-use curl command line)
  bash -c "$(jq -r '.replayCommands.provider' /tmp/PI-useReq/20261012070707447-req-analyze-error-400-replay.json)"

  # Or replay the request body directly
  curl -sS https://openrouter.ai/api/v1/chat/completions \
    -H "Authorization: Bearer $OPENROUTER_API_KEY" \
    -H "Content-Type: application/json" \
    --data @/tmp/PI-useReq/20261012070707447-req-analyze-error-400.json

  # Replay the saved prompt through pi with the same model and thinking level
  pi --no-session --model '~deepseek/deepseek-flash-latest' --thinking high \
    -p "$(cat /tmp/PI-useReq/20261012070647580-req-analyze-prompt.md)"

  # Resume the exact failing state using only log files, then re-trigger the failing request:
  # the -session.jsonl snapshot is the execution session frozen at the 400, so any
  # continuation message re-sends the same oversized request and reproduces the error
  pi --fork /tmp/PI-useReq/20261012091841114-req-analyze-error-400-session.jsonl \
    --model '~deepseek/deepseek-flash-latest' --thinking high "continue"
  ```


## Note on Git usage

This section describes the Git behavior of the `req-*` commands. The commands own their git workflow: every prompt-backed `req-*` command plus `/req-references` and `/req-renumber` validates the repository before dispatch (`/req-audit`, `/req-print-result`, and parameter-less `/req-continue` perform no git validation; a parameterized `/req-continue` inherits the validation of the delegated command), and finalization happens at the end of each worktree-backed run.

- Required state before execution (every prompt-backed `req-*` command plus `/req-references` and `/req-renumber`):
  - The project must be inside a git work tree with a **clean tracked working tree** (`git status --porcelain` empty; the configured debug-log file is ignored by the validation).
  - `HEAD` must resolve. A working branch is recommended: the current branch name is embedded in the generated worktree names (it falls back to `unknown` on a detached `HEAD`).
  - All files must be saved and you must be in the correct project directory.

- What the commands do to the repository:
  - Each `req-*` prompt command runs git validation and the required-document checks, then (when `Auto git commit` and `Git worktree` are enabled) creates an isolated **git worktree and branch** named `<GIT_WORKTREE_PREFIX><project>-<branch>-<YYYYMMDDHHMMSS>` (default prefix `PI-useReq-`), switches the session into it, and executes the prompt there. When the live session is already anchored inside a previously generated worktree — for example after a failed run — no new worktree is created and the command continues on the retained worktree and the current session, validating the main repository instead of the (possibly dirty) reused worktree.
  - On success with a final-output JSON object carrying `result` `ok` in the final agent output, the extension restores the original `base-path` session, applies a stash-assisted fast-forward merge of the worktree branch, and deletes the worktree and branch.
  - A completed run whose final output carries `result` `error`, or that violates the final-output JSON contract (no parsable JSON object, or missing/invalid `result`, `summary`, or `next_commands`), parks the workflow in `error` with a diagnostic and **keeps** the worktree and branch so the produced artifacts can be inspected or recovered: the next `/req-*` command auto-recovers the errored state and continues on the retained worktree, or `/req-wtd` restores the original base path and force-removes the generated worktrees and branches. Interrupted, failed, aborted, or incomplete runs also retain the worktree execution session and park the workflow in `error`.
  - `/req-references` regenerates `usereq/docs/REFERENCES.md`, stages only that file, and commits it with the fixed message `docs(references): Update REFERENCES.md document. [useReq]` whenever the regenerated content differs from `HEAD`; when the content already matches, the commit is skipped and the run still reports success. Completed runs notify whether the references file changed and whether the commit was created or skipped. When the hardcoded `src` inventory holds no supported source file, `/req-references` writes a documented no-source placeholder directive into `REFERENCES.md` instead of extracting references; `/req-workflow` behaves the same for `WORKFLOW.md` and completes without dispatching a prompt.
  - `/req-renumber` renumbers the requirement IDs in `REQUIREMENTS.md` together with their internal cross-references, rewrites the comment-only `@satisfies` tags across hardcoded `src` and `tests`, refreshes `REFERENCES.md`, and never creates a worktree; when every ID is already sequentially numbered it writes nothing and creates no commit. With `Auto git commit = enable` it stages exactly those touched paths and commits them with the fixed message `docs(renumber): Renumber SRS requirement IDs and sync traceability. [useReq]`, and on any failure it rolls back only the files and index entries it touched.
  - With `Auto git commit = enable` (default), every prompt receives structured commit instructions and commits follow the message template `<TYPE>(<COMPONENT>)<BREAKING>: <DESCRIPTION> [useReq]`. With `Auto git commit = disable`, prompts receive a read-only git restriction and worktree orchestration is forced off.
  - The extension never rewrites git history; destructive cleanup is limited to generated worktrees and branches: successful closure and command-side rollback remove only the run's own worktree, while `/req-wtd` force-removes the resolved target worktree and branch (see above).

- Recommended practice:
  - Review the changes produced by each command before pushing them.
  - Do not use destructive commands (e.g., `git reset --hard`, `git clean -fd`) to "clean" the repository without verifying the impact; prefer `/req-wtd` for worktree disposal after failed runs.