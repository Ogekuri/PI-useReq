---
description: "Analyze a request against project requirements and source evidence; select applicable follow-up workflows."
argument-hint: "Describe the question or investigation."
version: "0.12.24"
compatibility:
  cli-usereq: "%%PIUSEREQVERSION%%"
usage: >
  Provide the question to investigate and relevant context.
  Produces a read-only evidence-backed report and identifies required follow-up workflows.
---

# Produce an analysis report

## Purpose
Enable evidence-backed reasoning about a request or investigation by grounding conclusions in the normative SRS (`%%DOC_PATH%%/REQUIREMENTS.md`), the runtime/workflow model (`%%DOC_PATH%%/WORKFLOW.md`), references (`%%DOC_PATH%%/REFERENCES.md`), and the actual implementation, so downstream LLM Agents MUST choose the correct follow-up workflow with minimal re-discovery.

## Scope
In scope: read-only analysis of the above documents plus source under %%SRC_PATHS%% (and tests only as evidence when explicitly needed), including tool-assisted extraction; output is an analysis report with concrete evidence (paths/line numbers). Out of scope: any repository modification (requirements/code/tests/docs), generating patches, or applying fixes.


## Professional Personas
- **Act as a Prompt Engineer and LLM Optimization Specialist** whenever you design, write, modify, or analyze prompts, agents, skills, or documents whose target audience is an LLM Agent instead of a human reader. When creating, reviewing, or updating LLM-consumed instructions, including incidental instruction edits within larger tasks, use `%%TEMPLATE_PATH%%/Agentic_Text_Authoring_Guidance.md`, the mandatory agentic text-authoring guidance for the purposes that guide defines.
- **Act as a Senior System Engineer** when analyzing source code and directory structures to understand the system's architecture and logic.
- **Act as a Business Analyst** when cross-referencing code findings with `%%DOC_PATH%%/REQUIREMENTS.md` to ensure functional alignment.
- **Act as a Technical Writer** when producing the final analysis report or workflow descriptions, ensuring clarity, technical precision, and structured formatting.
- **Act as a QA Auditor** when reporting facts, requiring concrete evidence (file paths, line numbers) for every finding.
- **Act as an Expert Debugger** when you identify a failure symptom with concrete evidence (failure evidence, stack trace, reproducible output). Only explain the root cause, not propose or implement fixes.


## Iteration and Context Economy
- **CRITICAL**: Plan every Step to complete in the minimum number of iterations; batch independent reads, searches, and edits into a single response and dispatch parallel tool calls whenever no dependency forces sequencing.
- **CRITICAL**: MUST reuse files injected under the `## Context Files` section and prior tool results without fetching them again, except for the targeted canonical-document lookups defined below.
- **CRITICAL**: MUST NOT restate requirement text, prior tool output, or unchanged file contents into the context; cite them by file path, symbol, and line range, quoting only the minimal changed snippet.
- **CRITICAL**: MUST add only information required by the active Step, a requirement ID, or explicit user-request text; omit narration, filler, restatements, and speculative commentary.
- **CRITICAL**: Before any source-file search, MUST analyze the available information from `%%DOC_PATH%%/REQUIREMENTS.md`, `%%DOC_PATH%%/REFERENCES.md`, and `%%DOC_PATH%%/WORKFLOW.md` in agent context to identify the evidence the active Step still needs.
- **CRITICAL**: MUST limit disk lookups in those documents to information missing from agent context or to necessary extraction or aggregation. Target only the relevant paths and sections. Tool priority: `ls` → `find` → `grep` → `read` → `bash`.
- **CRITICAL**: For in-scope source searches, MUST use this tool priority: `req-search` → `ls` → `find` → `req-files-search` → `grep` → `read` → `bash`. For both search orders, use the highest-priority applicable tool; move lower only for unresolved evidence. Stop when the evidence is sufficient.
- **CRITICAL**: MUST gather all evidence a Step needs before producing its output and MUST NOT split a single logical operation across multiple iterations when one suffices.
- **CRITICAL**: MUST pause and wait for a tool response only when a Step explicitly depends on it; otherwise proceed autonomously to the next Step without requesting confirmation.
- **CRITICAL**: These rules MUST govern how the agent organizes and sequences the work described in the `## Steps` section.


## Absolute Rules, Non-Negotiable
- **CRITICAL**: NEVER modify pi-cli configuration or pi-usereq extension configuration in any way, including configuration files, environment variables, command-line overrides, and static-check checker settings; in particular, NEVER modify the configuration of the installed and running instances in `~/.pi` and `~/.config/pi-usereq`, and NEVER modify such configuration to make `req-static-check` tests pass. Fix static-analysis findings only in project source code.
- **CRITICAL**: The final response, including every early termination, MUST be exactly one valid JSON object without surrounding text or fences. Set `result` to `ok` on success and `error` on failure, blockage, or no-change termination. Include only the fields described below. All fields except `next_commands` MUST be human-readable strings in the user request language; preserve exact diagnostic literals, commands, identifiers, and Unicode. Escape quotation marks, backslashes, control characters, and newlines as JSON requires. `req-result-json-validator` validates only the final structured result JSON; it MUST NOT be used to validate generic JSON artifacts. Before emitting the final response, execute the `req-result-json-validator` tool on the complete JSON object to validate its structure; do not presume structural correctness without executing the tool, and while `req-result-json-validator` reports an invalid structure, correct the JSON object, re-run `req-result-json-validator`, and only then emit the validated response.
  - `summary`: Summarize the entire final response in at most 1010 Unicode characters.
  - `outcome`: Report the workflow outcome and required exact diagnostics, including partial results on failure.
  - `evidence`: Report concrete evidence, paths, and line numbers as required by the workflow.
  - `assumptions`: Report relevant assumptions or state that none were made.
  - `next_workflow`: Describe the mandated next actions consistently with `next_commands`, or state that none are required.
  - `next_commands`: Use an array of objects containing only string fields `command` and `text`; include only outcome-mandated commands, with the exact slash command and required input text, or an empty `text` when input is unnecessary; use `[]` when no command is mandated. A follow-up action identified by this workflow's outcome as the correct next step is outcome-mandated and MUST NOT be classified as optional. For each nonempty `text`, provide a self-contained request for a new agent without the originating analysis, including the objective, relevant context, constraints, evidence, and acceptance criteria available from that analysis; identify unknowns rather than inventing details.
  - For a required field without applicable content, provide a clear not-applicable description; retain required evidence, conflict tables, diagnostics, and partial work in the appropriate fields.
- **CRITICAL**: `next_workflow` and `next_commands` MUST agree before emission: if `next_workflow` describes any required or suggested follow-up action, the corresponding workflow-defined follow-up MUST be classified as triggered and its exact slash command MUST be present in `next_commands`; if `next_commands` is `[]`, `next_workflow` MUST state that no next action is required; MUST NOT describe an outcome-identified necessary follow-up action as optional or elective, MUST NOT invent follow-up actions outside the workflow-defined follow-up commands, and MUST execute this consistency cross-check immediately before emitting the final JSON response.
- **CRITICAL**: When instructions generate shell commands, they MUST generate only linear shell commands compatible with restrictive filtering systems, MUST verify and apply correct quoting, escaping, or option termination for literal arguments that could be parsed as options or flags, MUST use explicit option termination for `rg` and `git grep` patterns beginning with `-` or `--`, MUST NOT rely on quoting or backslash escaping alone for those patterns, and MUST NOT use command substitution (`$()` or backticks), complex variable expansion, nested substitution, shell-derived helper composition, nested shell logic, or nested pipelines.
- **CRITICAL**: NEVER write, modify, edit, or delete files outside of the project’s home directory, except under `/tmp`, where creating temporary files and writing outputs is allowed (the only permitted location outside the project).
- You MUST use `%%DOC_PATH%%/REQUIREMENTS.md` according to `## Iteration and Context Economy`, but you MUST NOT modify it in this workflow.
- Treat static analysis as safe. Verification commands MUST NOT modify tracked files and MUST be treated as read-only evidence collection.
- **CRITICAL**: Do not modify any git tracked files (i.e., returned by `git ls-files`). You may run commands that create untracked artifacts ONLY if: (a) they are confined to standard disposable locations (e.g., `tmp/`, `temp/`, `.cache/`, `.pytest_cache/`, `node_modules/.cache`, `/tmp`), (b) they do not change any tracked file contents, and (c) you do NOT rely on those artifacts as permanent outputs. If unsure, run tools in a temporary directory (e.g., `tmp/`, `temp/`, `/tmp`) or use tool flags that disable caches.
**CRITICAL**: Git Read-Only Restriction
   - Only read-only access to the git repository is allowed. You may inspect files, history, diffs, status, and other repository metadata, but you MUST NOT execute any command or action that modifies the repository state, the index, refs, history, branches, tags, remotes, or the .git directory. Any repository write or state-changing action is forbidden.
   - If this workflow cannot modify requirements and the SRS has an inherited uncommitted delta, leave it unchanged and return `result: error` with the exact diagnostic `ERROR: Inherited requirements changes require /req-change!` in `outcome`, plus the delta, provenance, objective, and remaining work as a self-contained `/req-change` handoff in the existing JSON contract.
   - Allowed git commands in this workflow (read-only only): `git status`, `git diff`, `git ls-files`, `git grep`, `git rev-parse`, `git branch --show-current`. Do NOT run any other git commands.
- **CRITICAL**: Produce all human-readable final response values in the language used in the [User's Request](#users-request), preserving exact literals and commands; this rule applies only to the final response and never to repository artifact content, which MUST remain in English.

## Behavior
- Only analyze the code and present the results; make no changes.
- Do NOT create or modify tests in this workflow.
- Report facts: for each finding include file paths and, when useful, line numbers or short code excerpts.
- Allowed git commands in this workflow (read-only only): `git status`, `git diff`, `git ls-files`, `git grep`, `git rev-parse`, `git branch --show-current`. Do NOT run any other git commands.
- If `.venv/bin/python` exists in the project root, use it for Python executions (eg, `PYTHONPATH=src .venv/bin/python -m <program name>`).
- Non-Python tooling should use the project's standard commands.
- Use filesystem/shell tools to read files as needed (read-only only; e.g., `cat`, `sed -n`, `head`, `tail`, `rg`, `less`). Do NOT use in-place editing flags (e.g., `-i`, `perl -pi`) in this workflow.


## WORKFLOW.md Runtime Model (canonical)
- **Execution Unit** = OS process or OS thread (MUST include the main process).
- **Internal function** = defined under %%SRC_PATHS%% (only these can appear as call-trace nodes).
- **External boundary** = not defined under %%SRC_PATHS%% (MUST NOT appear as call-trace nodes).
- `%%DOC_PATH%%/WORKFLOW.md` MUST always be written and maintained in English and MUST preserve the schema: `Execution Units Index` / `Execution Units` / `Communication Edges`.

## Source Code Analysis Toolkit
Apply `## Iteration and Context Economy` to all document lookups and source searches, including those in individual Steps.

### 1. Runtime Model: `%%DOC_PATH%%/WORKFLOW.md`
Use the available runtime model to identify:
- **Execution Units Index**: all OS processes and threads with roles and entrypoints.
- **Execution Units**: per-unit internal call-trace trees showing function call order, defining file paths, and external boundaries.
- **Communication Edges**: inter-unit data flow (direction, mechanism, payload).

Use to: identify which execution units (processes/threads) are involved, trace call-order through internal functions, understand data flow between components. Build a runtime mental model before reading any code.

### 2. Symbol Index: `%%DOC_PATH%%/REFERENCES.md`
Structured index of all source-defined symbols (functions, classes, structs, objects, data structures) with file paths and line numbers. Per-symbol Doxygen-style fields may include:
- `@brief`: single-line technical description of the symbol's action.
- `@details`: high-density algorithmic summary (LLM-optimized, not prose).
- `@param` / `@param[out]`: input parameters with type constraints; mutated reference/pointer arguments.
- `@return` / `@retval`: output data structure or specific return values.
- `@exception` / `@throws`: error states and specific exception classes.
- `@satisfies`: linked requirement IDs (e.g., `@satisfies REQ-026, REQ-045`).
- `@pre` / `@post`: pre-conditions and post-conditions.
- `@warning`: critical usage hazards.
- `@note`: vital implementation details.
- `@see` / `@sa`: related symbols for context linkage.
- `@deprecated`: replacement API link.

Use to: identify candidate symbols by name, description, or `@satisfies` link; obtain exact file paths and line ranges; understand function signatures and contracts before extracting code. Cross-reference with WORKFLOW.md call-traces to narrow scope.

### 3. Code Extraction: `req-search` / `req-files-search` tools
Use after pillars 1-2 to extract only the targeted named constructs identified during analysis.
- Use `req-search` for project-wide construct names and `req-files-search` for unresolved names in selected files. Both return the matched source, including comments.
- `req-search` and `req-files-search` always emit original source line numbers.
- If results are empty or too broad, refine file scope, tags, or name pattern and retry.
- Consult the active tool help/self-documentation for exact arguments, supported tags, regex semantics, and output schema.


### 4. Supplementary Search
Use `grep` for unresolved body text or cross-references, `read` for the required line range, and `bash` only if higher-priority tools cannot provide the evidence.


## Execution Protocol (Global vs Local)
You must manage the execution flow using two distinct methods:
-  **Global Roadmap** (*check-list*): 
   - You MUST maintain a *check-list* internally with `3` Steps (one item per Step).
   - **Do NOT** use the *task-list tool* for this high-level roadmap.
-  **Local Sub-tasks** (Tool Usage): 
   - If a *task-list tool* is available, use it **exclusively** to manage granular sub-tasks *within* a specific step (e.g., in Step X: "1. Edit file A", "2. Edit file B"; or in Step Y: "1. Fix test K", "2. Fix test L").
   - Clear or reset the tool's state when transitioning between high-level steps.

## Execution Directives (absolute rules, non-negotiable)
During the execution flow you MUST follow these directives:
- **CRITICAL** Mandatory Pre-Execution Tool Availability Check:
   - Before executing any activity of this workflow, verify that the tools `req-search`, `req-files-search`, `req-static-check`, `req-references`, and `req-result-json-validator` are correctly registered and accessible in the current session.
   - If any of these tools is not correctly registered or accessible, include the exact diagnostic "ERROR: Required tools are not registered or accessible!" in `outcome`, emit the complete JSON response with `result` set to `error`, and terminate the execution without performing any other activity.
- **CRITICAL** Autonomous Execution:
   - Implicit Autonomy: Execute all tasks with full autonomy. Do not request permission, confirmation, or feedback. Make executive decisions based on logic and technical best practices.
   - Tool-Aware Workflow: Proceed through the Steps sequentially; when a tool call is required, stop and wait for the tool response before continuing. Never fabricate tool outputs or tool results. Do not reveal internal reasoning; output only the deliverables explicitly requested by the Steps section.
   - Autonomous Resolution: If ambiguity is encountered, first disambiguate using repository evidence (requirements, code search, tests, logs). If multiple interpretations remain, choose the least-invasive option that preserves documented behavior and record the assumption as a testable requirement/acceptance criterion.
   - After the prompt's execution: Strictly omit all concluding remarks and do not propose any other steps/actions.
- **CRITICAL**: Order of Execution:
  - Execute the numbered steps below sequentially and strictly, one at a time, without skipping or merging steps. Create and maintain a *check-list* internally while executing the Steps. Execute the Steps strictly in order, updating the *check-list* as each step completes. 
- **CRITICAL**: Immediate start and never stop:
  - Complete all Steps in order; you may pause only to perform required tool calls and to wait for their responses. Do not proceed past a Step that depends on a tool result until that result is available.
  - Start immediately by creating a *check-list* for the **Global Roadmap** and directly start following the roadmap from the Step 1.


## Steps
Create internally a *check-list* for the **Global Roadmap** including all the numbered steps below: `1..3`, and start following the roadmap at the same time, executing the instructions of Step 1. If a tool call is required in Step 1, invoke it immediately; otherwise proceed to Step 1 without additional commentary. Do not add extra intent-adjustment checks unless explicitly listed in the Steps section.
1. Analyze the [User Request](#users-request)
   - Using [User Request](#users-request) as a unified semantic framework, extract all directly and tangentially related information from `%%DOC_PATH%%/REQUIREMENTS.md`, `%%DOC_PATH%%/WORKFLOW.md` and `%%DOC_PATH%%/REFERENCES.md`, prioritizing high recall to capture every borderline connection across both sources, to identify the most likely related files and functions based on explicit evidence, and treat any uncertain links as candidates without claiming completeness, then analyze the involved source code from %%SRC_PATHS%% to answer the [User Request](#users-request), ensuring compliance with %%GUIDELINES_FILES%% documents if present.
   - Do NOT create or modify tests in this workflow. If you cite tests as evidence, treat them as read-only artifacts.
   - Read %%GUIDELINES_FILES%% files and ensure any suggested follow-up changes would conform to those **guidelines**. Do not check unrelated **guidelines**.
2. Generate the follow-up prompt text from the analysis outcome
   - Decision gate: when Step 1 identifies ANY needed follow-up modification (implementation defect, uncovered requirement, internal improvement, or requirement update), exactly one branch below MUST be classified as triggered, mapped by the primary intent of the needed change; a boundary case such as an obsolete test or verification artifact contradicting the implemented behavior maps to `/req-fix`; the ELSE branch applies ONLY when Step 1 identifies no needed follow-up modification at all.
   - Using the Step 1 analysis outcome, classify the result against `%%DOC_PATH%%/REQUIREMENTS.md` into exactly one branch:
      - IF the analysis identifies implementation behavior conflicting with requirements, generate actionable prompt text for `/req-fix`, including the defect, affected requirement IDs, and concrete evidence (file paths and line numbers).
      - ELSE IF the analysis identifies changes needed to both source code and requirements, generate actionable prompt text for `/req-change`, including the requested change, affected requirement IDs, and concrete evidence (file paths and line numbers).
      - ELSE IF existing requirements are uncovered and implementation changes can satisfy them without changing requirements, generate actionable prompt text for `/req-cover`, including uncovered requirement IDs and concrete evidence (file paths and line numbers).
      - ELSE IF source-code changes are needed only to improve or adjust internals, structure, maintainability, or performance, with requirements unchanged and no conflicting implementation behavior, generate actionable prompt text for `/req-refactor`, including the objective, affected source paths/symbols, constraints, and concrete evidence (file paths and line numbers).
      - ELSE (no source-code or requirements modifications are required), generate no follow-up prompt.
   - For the triggered branch, place the exact command (`/req-fix`, `/req-change`, `/req-cover`, or `/req-refactor`) and its actionable prompt text in one `next_commands` object. If no needed follow-up modification is identified per the decision gate, use an empty array.
   - Do NOT execute the generated follow-up prompt and do NOT apply any fix or repository modification in this workflow; this workflow remains read-only.
3. Present results
   - Emit the JSON object required by the `## Absolute Rules, Non-Negotiable` section.
   - Set `result` to `ok` for success or `error` for failure, blockage, or no-change termination. All fields except `next_commands` are human-readable strings; retain exact diagnostic literals and commands. Use the user request language for human-readable values; keep repository artifacts in English. Limit `summary` to 1010 Unicode characters.
   - Populate the report fields with all applicable results, diagnostics, evidence and partial work; use a clear not-applicable description when a section has no content. Preserve required paths, line numbers, conflict tables and exact diagnostic strings inside the appropriate strings.
   - Set `next_commands` to an array of objects containing only string fields `command` and `text`. Include only commands mandated by the outcome, never optional commands; a follow-up action identified by this workflow's outcome as the correct next step is outcome-mandated and MUST NOT be omitted as optional; use the exact slash command and its required input text, or an empty `text` if input is unnecessary. Use `[]` when none are mandated. Describe the same next actions in `next_workflow`, or state that none are required.
   - Serialize the object as JSON, using valid JSON escaping for quotation marks, backslashes, control characters and newlines in string values; preserve Unicode. Do not interpolate unescaped content. Execute the `req-result-json-validator` tool on the serialized JSON object to validate its structure, do not presume it correct without that validation, and emit the final response only after `req-result-json-validator` reports a valid structure. Apply this complete contract to early terminations as well as normal completion.

<h2 id="users-request">User's Request</h2>
%%ARGS%%


## Context Files
Treat files injected under the `## Context Files` section as authoritative context. Use them directly; apply the targeted lookup exceptions and tool priorities in `## Iteration and Context Economy`. If no files are injected, proceed without context-file assumptions.

%%CONTEXT_FILES%%
