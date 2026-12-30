# {{project name}} Requirements
<!-- Drafting placeholder: replace `{{project name}}` with the actual project name before saving. -->

<!-- Optional: omit a Table of Contents to reduce token footprint for LLM agents. If a TOC is included, it MUST be auto-generated and kept minimal. -->

## 1. Introduction
<!-- Overview of the SRS: purpose, scope, audience, and document organization. Avoid detailed requirements here. -->

### 1.1 Document Rules
This document MUST follow these authoring rules (LLM-first, normative SRS):
- This document MUST be written and maintained in English.
- Use RFC 2119 keywords exclusively (MUST, MUST NOT, SHOULD, SHOULD NOT, MAY). Do not use "shall".
- In requirements sections, every bullet MUST be a requirement and MUST start with a unique, stable Requirement ID (e.g., **REQ-001**).
- Requirement IDs MUST be stable: never renumber, reuse, or repurpose an ID. Only the dedicated `/req-renumber` workflow may renumber and it MUST emit an old→new ID mapping.
- Requirement ID prefixes MUST be consistent; if additional prefixes are needed beyond PRJ/CTN/DES/REQ/TST, they MUST be defined once in this section before first use.
- Each requirement MUST be atomic, single-sentence, and testable; target <= 35 words per requirement; split any compound behavior into separate IDs.
- Write for other LLM Agents and automated parsers (high semantic density; no filler).
- Do NOT add manual `Evidence Matrix` sections or symbol-mapping tables inside `REQUIREMENTS.md`; requirement traceability lives in `@satisfies` source/test tags and the generated `REFERENCES.md` index.
- On every change to this document:
  - Keep the first line as a level-1 title beginning with `# `.
  - Do NOT add YAML front matter or in-document revision history; use git history / CHANGELOG.md for change tracking.

### 1.2 Project Scope
<!-- The project (name/version), primary purpose, key capabilities, and boundaries. Keep brief and focus on the "what" and "why", not the "how". Avoid detailed requirements here. -->
- Fixed repository layout (non-configurable, zero multi-folder source support): canonical documentation in `usereq/docs/`, all source code exclusively inside the single `src/` directory (organized in subfolders of `src/` as optimal or requested), and tests in `tests/`. Do NOT specify configurable or additional top-level source directories.

## 2. Project Requirements
<!-- Background and context that shape the project's requirements. Avoid detailed requirements here. -->

### 2.1 Project Functions
<!-- Major functional areas or features of the project -->
- **PRJ-001**: MUST <single-sentence project function (<= 35 words)>.
- **PRJ-002**: MUST <single-sentence secondary project function (<= 35 words)>.
<!-- add here other project function requirements -->

### 2.2 Project Constraints
<!-- Design and implementation constraints that affect the solution of the project -->
- **CTN-001**: MUST <single-sentence constraint (<= 35 words)>.
- **CTN-002**: MUST NOT <single-sentence prohibited constraint (<= 35 words)>.
<!-- add here other project constraint requirements -->

## 3. Requirements
<!-- Identifiable, verifiable, and testable requirements. Avoid implementation details. For large SRS documents, group requirements by domain or subsystem using level-3 headings (e.g., `### 3.2 Core Runtime`, `### 3.3 CLI`) while preserving the maximum depth of 3 levels. -->

### 3.1 Design and Implementation
<!-- Constraints and mandates on design, deployment, and maintenance -->
- **DES-001**: MUST <single-sentence design constraint (<= 35 words)>.
- **DES-002**: MUST <single-sentence implementation constraint (<= 35 words)>.
<!-- add here other design constraint requirements -->

### 3.2 Functions
<!-- Externally observable behaviors organized by feature, domain, or subsystem (add `### 3.3 <Subsystem>`, etc. for large SRS documents; never exceed depth 3) -->
- **REQ-001**: MUST <single observable behavior with explicit trigger and expected outcome>.
- **REQ-002**: MUST <single observable error or boundary behavior with explicit trigger and expected outcome>.
<!-- add here other function requirements -->

## 4. Test Requirements
<!-- Define each test requirement linked to one or more explicit `REQ-*` / `DES-*` / `CTN-*` IDs and specify a clear, reproducible verification procedure with explicit pass/fail criteria. -->

- **TST-001**: MUST verify `<REQ-ID[, DES-ID...]>` using `<reproducible procedure>` and assert `<explicit pass/fail criteria>`.

<!-- Do not add a revision history section here; use git history / CHANGELOG.md instead. -->
