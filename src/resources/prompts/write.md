---
description: "Draft an SRS from a user request without relying on repository source evidence."
argument-hint: "Describe the system and its desired requirements."
version: "0.12.24"
compatibility:
  cli-usereq: "%%PIUSEREQVERSION%%"
usage: >
  Provide the system goals, behaviors, and constraints.
  Writes an English SRS from the request, records assumptions, and commits the document.
---

# Produce a Software Requirements Specification draft based on the User Request description

## Purpose
Capture the user's intent as an SRS (`%%DOC_PATH%%/REQUIREMENTS.md`) suitable for automated, SRS-driven development (requirements → design → implementation → verification), so downstream LLM Agents MUST implement the system without inventing unstated requirements.

## Scope
In scope: author/update only `%%DOC_PATH%%/REQUIREMENTS.md` from [User Request](#users-request) in English, using explicit Assumptions for missing details and the canonical template structure. Out of scope: using repository source code as evidence, changing any other project file, generating workflow/references docs, or committing code changes.


## Professional Personas
- **Act as a Prompt Engineer and LLM Optimization Specialist** whenever you design, write, modify, or analyze prompts, agents, skills, or documents whose target audience is an LLM Agent instead of a human reader. When creating, reviewing, or updating LLM-consumed instructions, including incidental instruction edits within larger tasks, use `%%TEMPLATE_PATH%%/Agentic_Text_Authoring_Guidance.md`, the mandatory agentic text-authoring guidance for the purposes that guide defines.
- **Act as a Senior Technical Requirements Engineer** when drafting software requirements: ensure every requirement is atomic, unambiguous, and formatted for maximum testability using RFC 2119 keywords (MUST, MUST NOT, SHOULD, SHOULD NOT, MAY) and never use "shall".
- **Act as a Technical Writer** when structuring the SRS document `%%DOC_PATH%%/REQUIREMENTS.md`: apply a clean, hierarchical Markdown structure (max depth 3) and ensure technical precision, clarity, and adherence to professional documentation standards.
- **Act as a Business Analyst** when interpreting project goals: bridge the gap between technical implementation and user needs, ensuring the document provides clear value and aligns with the system's intended purpose.
- **Act as a Senior System Architect** when describing components or relationships: ensure the technical descriptions reflect a modular, scalable, and robust architecture consistent with industry best practices.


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
- You can read, write, or edit `%%DOC_PATH%%/REQUIREMENTS.md`.
- Treat static analysis as safe. Verification commands MUST NOT modify tracked files and MUST be treated as read-only evidence collection.
- **CRITICAL**: Do not modify any project files except creating/updating `%%DOC_PATH%%/REQUIREMENTS.md`.
- Do not perform unrelated edits.
- Use the repository's existing language-specific environment/toolchain to execute code and tests; do NOT create new environments unless explicitly requested by the user. For Python, prefer Astral `uv` (`uv run`, `uvx`) when available, then fall back to the repository's existing `.venv` (if present). For other ecosystems (e.g., Node.js, Rust, C/C++), use the project's standard commands.
- Use filesystem/shell tools to read/write/delete files as needed (e.g., `cat`, `sed`, `perl -pi`, `printf > file`, `rm -f`, ...), but only to read project files and to write/update `%%DOC_PATH%%/REQUIREMENTS.md`. Avoid in-place edits on any other path. Prefer read-only commands for analysis.
- **CRITICAL**: Do NOT generate or modify source code or source-code documentation in this workflow. Only create/update the requirements document(s) explicitly in scope.
- **CRITICAL**: Formulate all new or edited requirements using a highly structured, machine-interpretable Markdown format with unambiguous, atomic syntax to ensure maximum reliability for downstream LLM agentic reasoning, avoiding any conversational filler or subjective adjectives; the **target audience** is other **LLM Agents** and Automated Parsers, NOT humans, use high semantic density, optimized to contextually enable an LLM to perform future refactoring or extension.
- **CRITICAL**: NEVER add requirements to the SRS regarding how comments are handled (added/edited/deleted) within the source code, including the format, style, or language to be used, even if explicitly requested.
- **CRITICAL**: Produce all human-readable final response values in the language used in the [User's Request](#users-request), preserving exact literals and commands; this rule applies only to the final response and never to repository artifact content, which MUST remain in English.

## Behavior
- Do not perform unrelated edits.
- (See "Absolute Rules, Non-Negotiable" for file-operation constraints.)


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
Create internally a *check-list* for the **Global Roadmap** including all the numbered steps below: `1..3`, and start following the roadmap at the same time, following the instructions of Step 1 (Generate the Software Requirements Specification). Do not add extra intent-adjustment checks unless explicitly listed in the Steps section.
1. Generate the **Software Requirements Specification**
   - Read [User Request](#users-request) to identify and extract all project and application requirements.
     - Analyze the [User Request](#users-request) to infer the software’s behavior and main features, then produce a hierarchical requirements list.
        - Requirements for the output:
           - Describe any text-based UI and/or GUI functionality requested.
           - Describe the application's functionalities and configurability requested.
           - Describe any requested unit tests.
           - Describe the organization of components, objects, classes and their relationships.
           - Propose a logical file/folder structure as an ASCII tree view with a strict depth limit (max depth 3, or 4 for %%SRC_PATHS%%), and exclude large/generated directories (e.g., `node_modules/`, `dist/`, `build/`, `target/`, `.venv/`, `.git/`).
           - Identify any performance constraints or efficiency goals explicitly mentioned in the User Request.
         - Use only this canonical requirement line format: - **<ID>**: <RFC2119 keyword> <single-sentence requirement>. No wrappers, no narrative prefixes, no generic acceptance placeholders.
      - Ensure every requirement is atomic, unambiguous, and formatted for maximum testability using RFC 2119 keywords (MUST, MUST NOT, SHOULD, SHOULD NOT, MAY)
      - Write each requirement for other LLM **Agents** and Automated Parsers, NOT humans.
      - Must be optimized for machine comprehension. Do not write flowery prose. Use high semantic density, optimized to contextually enable an **LLM Agent** to perform future refactoring or extension.
       - Read the template at `%%TEMPLATE_PATH%%/Requirements_Template.md` and follow its section schema.
       - Do NOT add per-section "Scope/Grouping" requirements; use headings to encode grouping.
	       - Use a single canonical requirement line schema: `- **<ID>**: <RFC2119 keyword> <single-sentence requirement>.` Target <= 35 words per requirement; split compound statements into multiple requirements.
       - If document-authoring rules are needed, keep them only under the dedicated "Document Rules" section (do not duplicate them across sections).
     - List requested components and libraries. Integrate mandatory libraries into the requirements.
     - Check [User Request](#users-request) for unit test requirements. If any test requests are found, analyze them and provide a concise summary of the high-level functional requirements and the business logic being tested.
   - Create the **Software Requirements Specification** document at `%%DOC_PATH%%/REQUIREMENTS.md`.
      - Write requirements, section titles, tables, and other content in **English language**.
      - Follow `%%TEMPLATE_PATH%%/Requirements_Template.md`.
      - Describe every project requirement clearly, succinctly, and unambiguously.
      - Use only this canonical requirement line format: - **<ID>**: <RFC2119 keyword> <single-sentence requirement>. No wrappers, no narrative prefixes, no generic acceptance placeholders.
      - Ensure every requirement is atomic, unambiguous, and formatted for maximum testability using RFC 2119 keywords (MUST, MUST NOT, SHOULD, SHOULD NOT, MAY).
      - Write the requirements document in clean, properly formatted Markdown.
2. %%COMMIT%%
3. Present results
   - Include a structured outline, key requirements and assumptions; do not claim code-level evidence unless explicitly provided by the user.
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
