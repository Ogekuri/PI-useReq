# Files Structure
```
.
└── src
    ├── cli.ts
    ├── core
    │   ├── agent-final-output.ts
    │   ├── agent-tool-json.ts
    │   ├── ansi-style.ts
    │   ├── bin-deploy.ts
    │   ├── command-report-entry.ts
    │   ├── compress-files.ts
    │   ├── compress.ts
    │   ├── config-cli-render.ts
    │   ├── config-cli-schema.ts
    │   ├── config-cli.ts
    │   ├── config.ts
    │   ├── context-file-size.ts
    │   ├── debug-runtime.ts
    │   ├── doxygen-parser.ts
    │   ├── errors.ts
    │   ├── extension-instance-guard.ts
    │   ├── extension-status.ts
    │   ├── find-constructs.ts
    │   ├── generate-markdown.ts
    │   ├── next-workflow.ts
    │   ├── notification-replay.ts
    │   ├── package-manager.ts
    │   ├── path-context.ts
    │   ├── pi-host-version.ts
    │   ├── pi-notify.ts
    │   ├── pi-usereq-tools.ts
    │   ├── prompt-closure-decisions.ts
    │   ├── prompt-command-args.ts
    │   ├── prompt-command-catalog.ts
    │   ├── prompt-command-runtime.ts
    │   ├── prompt-command-state.ts
    │   ├── prompt-front-matter.ts
    │   ├── prompts-contract-verifier.ts
    │   ├── prompts.ts
    │   ├── req-audit-command.ts
    │   ├── req-references-command.ts
    │   ├── req-renumber-command.ts
    │   ├── req-wtd-command.ts
    │   ├── resources.ts
    │   ├── result-json-validator.ts
    │   ├── result-retention.ts
    │   ├── retention-notification.ts
    │   ├── runtime-project-paths.ts
    │   ├── settings-menu.ts
    │   ├── source-analyzer.ts
    │   ├── source-presence.ts
    │   ├── srs-tools.ts
    │   ├── static-check-default-config.ts
    │   ├── static-check.ts
    │   ├── token-counter.ts
    │   ├── tool-runner.ts
    │   ├── utils.ts
    │   └── verification-ledger.ts
    └── index.ts
```

## `src/cli.ts` (TypeScript, 333L, 9 symbols)
> Implements the standalone pi-usereq command-line entry point.
> Imports: `node:process`, `./core/errors.js`, `./core/config.js`, `./core/tool-runner.js`, `./core/config-cli.js`, `./core/static-check.js`, `./core/package-manager.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ParsedArgs`|iface|priv|54-70|Represents the parsed CLI flag state for one invocation.||
|`parseArgs`|fn|priv|78-170|Parses raw CLI tokens into a normalized argument object.||
|`takeUntilOption`|fn|priv|80-88|||
|`writeStdout`|fn|priv|178-180|Writes text to stdout when non-empty.||
|`writeStderr`|fn|priv|188-191|Writes text to stderr and ensures a trailing newline.||
|`writeResult`|fn|priv|199-203|Emits a tool result object to process streams.||
|`loadMutableProjectConfig`|fn|priv|212-216|Loads mutable project config state without persisting runtime path metadata.|REQ-035, REQ-146|
|`applyEnableStaticCheckSpecs`|fn|priv|227-250|Applies repeatable `--enable-static-check` specifications to project-local config.|REQ-035, REQ-036, REQ-037, REQ-253, CTN-001, REQ-954, REQ-955, REQ-956|
|`main`|fn|pub|260-329|Executes one pi-usereq CLI invocation.|PRJ-009, DES-026, DES-027, DES-034, REQ-473, REQ-474, REQ-487, REQ-511, REQ-515, REQ-558|

## `src/core/agent-final-output.ts` (TypeScript, 786L, 41 symbols)
> Implements final-output JSON extraction, parsing, mandatory-field validation, markdown report rendering, and process-scoped report capture.
> Satisfies: DES-042, REQ-584, REQ-677, REQ-678, REQ-679, REQ-680, REQ-681, REQ-682, REQ-683, REQ-684, REQ-710, REQ-711, REQ-713, REQ-714, REQ-715, REQ-720, REQ-721, REQ-763, REQ-764, REQ-765, REQ-766, REQ-767, REQ-811, REQ-812
> Imports: `./ansi-style.js`, `./config-cli-render.js`, `./prompt-command-catalog.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`MAX_FINAL_OUTPUT_SUMMARY_CODE_POINTS`|const|pub|16|Maximum number of Unicode code points allowed in `summary`.|REQ-678, REQ-726|
|`MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_SET`|const|priv|18|||
|`AGENT_FINAL_OUTPUT_RESULT_VALUES`|const|pub|25|Lists the only allowed values of the mandatory `result` field.|REQ-678|
|`AgentFinalOutputResult`|type|pub|32|Represents one validated terminal result of an agentic flow.|REQ-678|
|`isAgentFinalOutputResult`|fn|pub|41-43|Tests whether one candidate value is one valid final-output terminal result.|REQ-678, REQ-726|
|`AgentFinalOutputCommandEntry`|iface|pub|50-55|Represents one validated `next_commands` entry of the final-output JSON.|REQ-688|
|`AgentFinalOutputReport`|iface|pub|62-87|Describes one validated final-output JSON report.|REQ-677, REQ-679|
|`FinalOutputValidationOptions`|iface|pub|93-100|Controls strictness options for shared final-output JSON validation.|REQ-677, REQ-678, REQ-679, REQ-726|
|`AgentFinalOutputParse`|type|pub|107|Describes the discriminated outcome of one final-output parse attempt.|REQ-677, REQ-678|
|`AgentFinalOutputReportField`|iface|priv|116-121|Describes one report field rendered as one markdown section.|REQ-682, REQ-683|
|`AGENT_FINAL_OUTPUT_REPORT_FIELDS`|const|pub|128|Lists the report fields rendered as markdown sections in the fixed order.|REQ-682|
|`AGENT_FINAL_OUTPUT_SUMMARY_SECTION_LABEL`|const|priv|145|Heading label identifying the report section whose body renders with the intense-white base foreground.|REQ-811, REQ-812|
|`isPlainJsonObject`|fn|priv|153-155|Tests whether one candidate value is a plain JSON object.||
|`describeJsonValueType`|fn|priv|164-172|Normalizes the mandatory `next_commands` payload into command entries.|REQ-688|
|`KNOWN_FINAL_OUTPUT_FIELD_SET`|const|priv|174|||
|`validateFinalOutputJsonObject`|fn|pub|197-288|Pure shared validator for parsed final-output JSON objects used by both `req-result-json-validator` and runtime closure.|REQ-677, REQ-678, REQ-679, REQ-726, REQ-727, REQ-728|
|`normalizeValidatedAgentFinalOutputCommands`|fn|priv|297-305|Normalizes pre-validated `next_commands` entries into canonical `{command, text}` pairs.|REQ-688|
|`isFinalOutputCandidateShape`|fn|priv|314-316|Extracts the single embedded final-output JSON object from one terminal agent output.|REQ-584, REQ-710, REQ-711, REQ-728|
|`extractFinalOutputJsonObject`|fn|priv|318-402|||
|`parseAgentFinalOutput`|fn|pub|412-476|Extracts and parses the terminal agent output as exactly one validated final-output JSON object.|REQ-584, REQ-677, REQ-678, REQ-679, REQ-680, REQ-710, REQ-711, REQ-726, REQ-728|
|`renderAgentFinalOutputMarkdownReport`|fn|pub|485-497|Renders the captured report fields as the fixed-order markdown section block.|REQ-681, REQ-682, REQ-683, REQ-684|
|`AGENT_FINAL_OUTPUT_ANSI_CODE_SPAN_PATTERN`|const|priv|504|Matches the inline-code spans colored atomically by the ANSI report renderer.|REQ-715|
|`AGENT_FINAL_OUTPUT_ANSI_INLINE_PATTERN`|const|priv|511|Matches the non-code inline markdown elements colored by the ANSI report renderer.|REQ-715|
|`AGENT_FINAL_OUTPUT_ANSI_PROTECTED_SPAN_PATTERN`|const|priv|519|Matches the protected spans colored atomically by the ANSI report renderer: inline code spans and single-quote spans.|REQ-763, REQ-765, REQ-766|
|`replaceAgentFinalOutputAnsiInline`|fn|priv|529-543|Replaces one matched inline markdown element with its ANSI-colored rendering.|REQ-715|
|`replaceAgentFinalOutputAnsiProtectedSpan`|fn|priv|552-557|Replaces one matched protected span with its ANSI-colored rendering.|REQ-763, REQ-764|
|`colorizeAgentFinalOutputQuotedSpan`|fn|priv|566-575|Colorizes one single-quote span with italic wrapping and composed italic-plus-code inline code tokens.|REQ-763, REQ-764, REQ-767|
|`colorizeAgentFinalOutputSummaryQuotedSpan`|fn|priv|584-593|Composes the intense-white base foreground into one single-quote span rendering inside the `Summary` body.|REQ-811, REQ-763, REQ-764, REQ-767|
|`colorizeAgentFinalOutputSummaryProtectedSpan`|fn|priv|602-607|Renders one protected span inside the `Summary` body with its inline-element styling preserved.|REQ-811, REQ-812, REQ-715|
|`colorizeAgentFinalOutputSummaryPlainSegment`|fn|priv|616-630|Styles every plain text run between inline markdown elements of one `Summary` body segment with the intense-white foreground.|REQ-811, REQ-812, REQ-715|
|`colorizeAgentFinalOutputSummaryBodyLine`|fn|priv|639-648|Colorizes one non-fence body line of the `Summary` report section with the intense-white base foreground.|REQ-811, REQ-812, REQ-715, REQ-763, REQ-764, REQ-765, REQ-766, REQ-767|
|`renderAgentFinalOutputSectionTitleBox`|fn|priv|658-661|Renders one report section label as a rounded box frame sized from the label length.|REQ-720, REQ-721|
|`colorizeAgentFinalOutputInlineLine`|fn|priv|670-679|Colorizes one non-fence, non-heading markdown line with protected spans treated as atomic tokens.|REQ-715, REQ-763, REQ-764, REQ-765, REQ-766, REQ-767|
|`colorizeAgentFinalOutputMarkdownText`|fn|pub|688-717|Converts one rendered markdown report or table into ANSI-colored text.|REQ-713, REQ-714, REQ-715, REQ-732, REQ-763, REQ-764, REQ-811, REQ-812|
|`renderAgentFinalOutputAnsiReport`|fn|pub|726-728|Renders the captured report fields as the fixed-order ANSI-colored markdown section block.|REQ-713, REQ-714, REQ-715|
|`ProcessScopedAgentFinalOutputStore`|iface|priv|735-738|Stores the process-scoped captured final-output report persisted across extension rebinds.|REQ-681|
|`GlobalAgentFinalOutputStore`|type|priv|740|||
|`getProcessScopedAgentFinalOutputStore`|fn|priv|749-755|Returns the process-scoped captured final-output report store.||
|`captureAgentFinalOutputReport`|fn|pub|764-766|Captures the final-output report of one completed agentic run into the process-scoped store.|REQ-681|
|`getCapturedAgentFinalOutputReport`|fn|pub|774-777|Returns a detached snapshot of the captured final-output report.|REQ-681|
|`resetAgentFinalOutputStateForTests`|fn|pub|784-786|Resets the process-scoped final-output capture state for deterministic tests.||

## `src/core/agent-tool-json.ts` (TypeScript, 297L, 14 symbols)
> Builds shared agent-tool result helpers plus static-check payloads.
> Imports: `node:fs`, `node:path`, `./config.js`, `./errors.js`, `./static-check.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ToolExecutionSection`|iface|pub|21-29|Describes normalized execution metadata shared by structured tool payloads.||
|`StructuredToolExecuteResult`|iface|pub|35-38|Describes the standard execute return wrapper used by structured agent tools.||
|`StaticCheckFileRecord`|iface|pub|44-50|Describes one file-selection record inside a static-check payload.||
|`StaticCheckToolPayload`|iface|pub|56-66|Describes the structured payload returned by static-check agent tools.||
|`formatJsonToolPayload`|fn|priv|74-76|Serializes one structured payload as pretty-printed JSON.||
|`splitToolOutputLines`|fn|priv|84-87|Splits one stdout or stderr text block into normalized non-empty lines.||
|`canonicalizeToolPath`|fn|priv|96-103|Normalizes one path into a canonical slash-separated form relative to the project base when possible.||
|`buildStructuredToolExecuteResult`|fn|pub|111|Converts one structured tool payload into the standard execute wrapper.||
|`buildToolExecutionSection`|fn|pub|126-140|Converts one raw `ToolResult` into a normalized execution section.||
|`selectMonolithicToolText`|fn|priv|149-159|Selects the monolithic tool text exposed to the LLM-facing content channel.|REQ-867|
|`buildMonolithicToolExecuteResult`|fn|pub|167-176|Builds the minimal execute wrapper used by monolithic agent-tool outputs.||
|`normalizeToolFailure`|fn|pub|184-204|Converts one runner failure into a synthetic `ToolResult`.||
|`buildStaticCheckFileRecord`|fn|priv|215-251|Builds one static-check file-selection record.||
|`buildStaticCheckToolPayload`|fn|pub|266-297|Builds the structured payload returned by `req-files-static-check` or `req-static-check`.||

## `src/core/ansi-style.ts` (TypeScript, 92L, 11 symbols)
> Centralizes the ANSI SGR styling constants and wrap helpers shared by colored terminal printouts.
> Satisfies: REQ-713, REQ-714, REQ-715, REQ-716, REQ-717, REQ-718

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ANSI_STYLE_RESET`|const|pub|12|ANSI SGR reset sequence terminating every wrapped colored fragment.||
|`ANSI_INTENSE_YELLOW`|const|pub|19|ANSI SGR parameter selecting the intense-yellow foreground color.|REQ-714, REQ-717|
|`ANSI_INTENSE_WHITE`|const|pub|26|ANSI SGR parameter selecting the intense-white foreground color.|REQ-716|
|`ANSI_INTENSE_RED`|const|pub|33|ANSI SGR parameter selecting the intense-red foreground color.|REQ-718|
|`ANSI_BOLD`|const|pub|40|ANSI SGR parameter selecting bold emphasis for markdown bold elements.|REQ-715|
|`ANSI_ITALIC`|const|pub|47|ANSI SGR parameter selecting italic emphasis for markdown italic elements.|REQ-715, REQ-763, REQ-764|
|`ANSI_UNDERLINE`|const|pub|54|ANSI SGR parameter selecting underline emphasis for markdown underlined elements.|REQ-715|
|`ANSI_LINK`|const|pub|61|ANSI SGR parameters selecting colored link text.|REQ-715|
|`ANSI_CODE`|const|pub|68|ANSI SGR parameters selecting colored code text for fences and inline code quotes.|REQ-715|
|`wrapAnsiStyle`|fn|pub|77-82|Wraps one text fragment into the ANSI escape sequence selected by the supplied SGR parameters.||
|`openAnsiStyle`|fn|pub|90-92|Opens one ANSI styling scope with the escape sequence selected by the supplied SGR parameters.||

## `src/core/bin-deploy.ts` (TypeScript, 355L, 17 symbols)
> Imports: `node:fs`, `node:os`, `node:path`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PI_USEREQ_LAUNCHER_NAME`|const|pub|12|||
|`PI_USEREQ_LAUNCHER_RELATIVE_PATH`|const|priv|15|||
|`PI_CODING_AGENT_DIR_ENV`|const|priv|18|||
|`PiUsereqLauncherDeployOutcome`|type|pub|21|||
|`PiUsereqLauncherDeployResult`|iface|pub|28-35|||
|`PiUsereqLauncherDeployOptions`|iface|pub|38-45|||
|`expandLeadingTilde`|fn|priv|55-63|Expands one leading user-home tilde inside a path candidate.||
|`resolvePiAgentBinDir`|fn|pub|73-80|Resolves the pi-managed agent bin directory receiving the launcher link.|REQ-504|
|`resolveLauncherPackageRoot`|fn|priv|90-95|Resolves the npm package root anchoring launcher target composition plus ownership containment.|REQ-504, REQ-508, REQ-509|
|`resolvePiUsereqLauncherTarget`|fn|pub|105-107|Resolves the installation-owned launcher target backing the deployed link.|REQ-504|
|`isProjectPiPackageInstallationPath`|fn|priv|117-132|Tests whether one resolved installation path belongs to a project-scope pi package tree.|REQ-619|
|`isPiPackageInstallation`|fn|pub|143-158|Tests whether the executing installation resides inside a pi package installation tree.|REQ-504, REQ-619, DES-038|
|`deployPiUsereqLauncher`|fn|pub|168-169|Best-effort deploys one idempotent `pi-usereq` launcher symlink into the pi agent bin directory.|REQ-504, REQ-505, REQ-506, REQ-507|
|`removeDeployedPiUsereqLauncher`|fn|pub|213-214|Best-effort removes the deployed `pi-usereq` launcher link owned by the executing installation.|REQ-508, REQ-509|
|`resolveUserBinDir`|fn|pub|248-250|Resolves the user-home `bin` directory receiving the secondary launcher link.|REQ-516, REQ-517|
|`deployUserBinPiUsereqLauncher`|fn|pub|260-261|Best-effort deploys one conditional `pi-usereq` launcher symlink inside the user-home `bin` directory targeting the deployed pi agent bin...|REQ-516, REQ-517, REQ-518, REQ-519, REQ-520|
|`removeUserBinPiUsereqLauncher`|fn|pub|315-316|Best-effort removes the user-home `bin` `pi-usereq` launcher link owned by the executing installation.|REQ-509, REQ-521, REQ-522, REQ-523|

## `src/core/command-report-entry.ts` (TypeScript, 285L, 16 symbols)
> Persists durable non-agentic command execution reports as custom session entries.
> Imports: `@earendil-works/pi-coding-agent`, `@earendil-works/pi-tui`, `./path-context.js`, `./prompts.js`, `./req-references-command.js`, `./req-renumber-command.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`COMMAND_REPORT_ENTRY_TYPE`|const|pub|25|Declares the stable custom-entry type used for durable command execution reports.||
|`CommandReportEntryData`|iface|pub|31-36|Describes one durable command execution report entry payload.||
|`CommandReportEntryRegistrar`|iface|priv|42-48|Describes the loosely-typed pi runtime surface required for durable report entries.||
|`isCommandReportEntryData`|fn|priv|56-67|Validates one loosely-typed payload as a command report entry payload.||
|`buildReqReferencesCommandReportLines`|fn|pub|76-92|Builds the ordered per-operation outcome lines for one completed `req-references` run.|REQ-436, REQ-437, REQ-438|
|`buildReqReferencesCommandReportEntryData`|fn|pub|101-110|Builds the durable report entry payload for one completed `req-references` run.|REQ-436, REQ-437, REQ-438|
|`buildReqRenumberCommandReportEntryData`|fn|pub|119-138|Builds the durable report entry payload for one completed `req-renumber` run.|REQ-972|
|`buildCommandReportErrorEntryData`|fn|pub|147-157|Builds the durable report entry payload for one failed non-agentic command run.||
|`appendCommandReportEntry`|fn|pub|166-173|Appends one durable command report entry to the active session when the host supports custom entries.||
|`renderCommandReportEntry`|fn|priv|183-198|Renders one durable command report entry as a transcript component.||
|`registerCommandReportEntryRenderer`|fn|pub|206-212|Registers the durable command report transcript renderer when the host supports entry rendering.||
|`PromptCommandSummaryEntryData`|iface|pub|219-221|Payload stored in a UI-only custom session entry for a prompt-command invocation summary.|DES-016, REQ-334, REQ-335|
|`PromptCommandSummaryEntryRegistrar`|iface|priv|223-229|||
|`appendPromptCommandSummaryEntry`|fn|pub|239-255|Appends one UI-only prompt-command invocation summary as a custom session entry excluded from LLM history.|DES-016, REQ-334, REQ-335|
|`renderPromptCommandSummaryEntry`|fn|priv|257-271|||
|`registerPromptCommandSummaryEntryRenderer`|fn|pub|279-285|Registers the UI-only transcript renderer for prompt-command invocation summary entries.|DES-016, REQ-334, REQ-335|

## `src/core/compress-files.ts` (TypeScript, 71L, 2 symbols)
> Compresses explicit source-file lists into compact fenced-markdown excerpts.
> Imports: `node:fs`, `node:path`, `./compress.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`formatOutputPath`|fn|priv|18-21|Formats one source path for markdown output.||
|`compressFiles`|fn|pub|33-71|Compresses a list of explicit source files into concatenated markdown sections.|REQ-012, REQ-083|

## `src/core/compress.ts` (TypeScript, 684L, 18 symbols)
> Removes comments and redundant whitespace from source code while preserving semantic structure.
> Imports: `node:fs`, `node:path`, `./source-analyzer.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`EXT_LANG_MAP`|const|priv|15|Maps filename extensions to compression language identifiers.||
|`INDENT_SIGNIFICANT`|const|priv|59|Identifies languages whose indentation must be preserved during compression.||
|`CompressedLineEntry`|iface|pub|71-76|Describes one structured compressed output line.||
|`CompressedSourceResult`|iface|pub|82-92|Describes one structured compression result.||
|`getSpecs`|fn|priv|99-102|Returns the cached language specification table.||
|`detectLanguage`|fn|pub|110-112|Infers a compression language from a file path extension.||
|`countLogicalLines`|fn|priv|120-126|Counts logical lines in one text payload.||
|`isInString`|fn|priv|136-171|Tests whether a character position falls inside a string literal.||
|`removeInlineComment`|fn|priv|181-221|Removes a trailing single-line comment from a source line.||
|`buildCompressedLineEntry`|fn|priv|232-243|Builds one rendered compressed line entry.|REQ-012|
|`formatCompressedSourceText`|fn|priv|251-253|Formats compressed line entries as newline-delimited text.||
|`normalizeRetainedLineIndentation`|fn|priv|262-274|Normalizes one retained source line while preserving requested indentation semantics.||
|`canStartJsRegexLiteral`|fn|priv|284-312|Determines whether a `/` at `pos` in a JS/TS line begins a regular-expression literal.|REQ-012|
|`stripJsTsCommentsFromLine`|fn|priv|322-324|Strips JS/TS single-line and multi-line comments from one line while tracking regex and template literals.|REQ-012|
|`compressSourceDetailed`|fn|pub|441-640|Compresses in-memory source text into the structured compression model.|REQ-012|
|`compressSource`|fn|pub|651-653|Compresses in-memory source text for one language.|REQ-012|
|`compressFileDetailed`|fn|pub|664-671|Compresses one source file from disk into the structured compression model.|REQ-012|
|`compressFile`|fn|pub|682-684|Compresses one source file from disk.|REQ-012|

## `src/core/config-cli-render.ts` (TypeScript, 249L, 17 symbols)
> Renders deterministic configuration trees and tables for the configuration CLI.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`CONFIG_TREE_BRANCH`|const|pub|12|Defines the branch edge emitted for a non-terminal real node.|REQ-541, REQ-542|
|`CONFIG_TREE_LAST`|const|pub|19|Defines the terminal edge emitted for the final real sibling at one depth.|REQ-541, REQ-542|
|`CONFIG_TREE_INDENT`|const|pub|26|Defines one horizontal ancestor indent segment.|REQ-541|
|`CONFIG_TREE_CONTINUE`|const|pub|33|Defines one vertical ancestor continuation segment.|REQ-541|
|`ConfigRenderTreeNode`|iface|pub|40-44|Describes one real configuration node prepared for rendering.|REQ-541, REQ-542|
|`ConfigRenderRoot`|iface|pub|51-55|Describes the display root of one configuration tree render.|REQ-541, REQ-544|
|`emitConfigTreeNode`|fn|priv|67-89|Emits one real node and its descendants into the output line buffer.|REQ-541, REQ-542|
|`renderConfigTree`|fn|pub|98-107|Renders one configuration tree through the shared deterministic algorithm.|REQ-541, REQ-542, REQ-544|
|`isWideCodePoint`|fn|priv|116-133|Tests whether one code point occupies two terminal cells.|REQ-547|
|`isZeroWidthCodePoint`|fn|priv|142-152|Tests whether one code point occupies zero terminal cells.|REQ-547|
|`measureDisplayWidth`|fn|pub|161-171|Measures the terminal display width of one text fragment.|REQ-547|
|`padTableCell`|fn|priv|181-183|Pads one table cell to a measured display width.|REQ-547|
|`escapeTableCellText`|fn|priv|192-198|Escapes control characters inside one table cell before measurement.|REQ-547|
|`ConfigTableFrame`|type|pub|206|Enumerates the supported rendered table frame styles.|REQ-547, REQ-863|
|`formatConfigTable`|fn|pub|218-249|Renders one configuration table from headers plus row cells.|REQ-547, REQ-551, REQ-861, REQ-862, REQ-863|
|`borderLine`|fn|priv|232-236|||
|`contentLine`|fn|priv|234-236|||

## `src/core/config-cli-schema.ts` (TypeScript, 1811L, 54 symbols)
> Defines the canonical configuration CLI schema plus typed path operations.
> Satisfies: REQ-533, REQ-535, REQ-536, REQ-541, REQ-545, REQ-546, REQ-551, REQ-556, REQ-561, REQ-562, REQ-693, REQ-954, REQ-955
> Imports: `./config.js`, `./debug-runtime.js`, `./errors.js`, `./pi-usereq-tools.js`, `./pi-notify.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ConfigScope`|type|pub|24|Enumerates the supported configuration scopes.|REQ-533, REQ-955|
|`ConfigValueKind`|type|pub|31|Enumerates supported parameter value kinds.|REQ-536|
|`ConfigSchemaField`|iface|pub|45-55|Describes one fixed field inside an object-array item schema.|REQ-555|
|`ConfigSchemaSection`|iface|pub|62-70|Describes one fixed-schema configuration section.|REQ-541, REQ-543|
|`ConfigSchemaParameter`|iface|pub|77-95|Describes one configurable parameter leaf.|REQ-552, REQ-554, REQ-555|
|`ConfigSchemaNode`|type|pub|102|Represents one schema section or parameter.|REQ-541|
|`ConfigTarget`|type|pub|109|Describes one resolved display or mutation target.|REQ-545, REQ-546|
|`ConfigScopeState`|iface|pub|122-125|Stores one mutable configuration scope state pair.|REQ-533|
|`ENABLE_DISABLE_VALUES`|const|priv|132|Defines the canonical `enable\|disable` selection domain.|REQ-562|
|`ENABLE_DISABLE_MEANINGS`|const|priv|139|Defines English meanings for the `enable\|disable` selection domain.|REQ-554|
|`SOUND_LEVEL_MEANINGS`|const|priv|149|Defines English meanings for the sound-level selection domain.|REQ-554|
|`PUSHOVER_PRIORITY_MEANINGS`|const|priv|161|Defines English meanings for the Pushover priority domain.|REQ-554|
|`STATIC_CHECK_FIELDS`|const|priv|171|Defines the fixed object-array fields of one static-check checker entry.|REQ-555, REQ-556, REQ-869, REQ-931|
|`getSchemaDefaults`|fn|priv|267-276|Resolves the projected default payloads for both scopes.|REQ-562|
|`isPlainObject`|fn|priv|292-294|Tests whether one value is a plain JSON object.|REQ-535|
|`cloneConfigSchemaValue`|fn|pub|303-305|Clones one JSON-compatible schema value.|REQ-561|
|`getAtPath`|fn|priv|315-324|Reads one nested value from a payload.|REQ-545|
|`setAtPath`|fn|priv|335-349|Writes one nested value into a payload, creating intermediate objects.|REQ-545|
|`getScopeToken`|fn|priv|358-360|Resolves the scope token rendered as the top-level section identifier.|REQ-533|
|`createParameter`|fn|priv|369-407|Builds one parameter schema node with defaults resolved from the shared default payloads.|REQ-552, REQ-562|
|`createStaticCheckLanguageSections`|fn|priv|415-452|Builds the per-language static-check sections for the project-local scope.|REQ-249, REQ-541, REQ-562, REQ-955|
|`getConfigSchema`|fn|pub|460-941|Builds the complete canonical configuration schema tree.|REQ-533, REQ-541, REQ-562, REQ-955|
|`getScopeSection`|fn|pub|950-952|Resolves one top-level schema section by scope.|REQ-533|
|`parseIndexToken`|fn|priv|963-968|Parses one array index token into a non-negative integer.|REQ-545, REQ-546|
|`resolveParameterTail`|fn|priv|980-1019|Resolves the array-operation tail of one parameter path.|REQ-545, REQ-546|
|`resolveConfigTarget`|fn|pub|1029-1058|Resolves one canonical configuration path against the schema.|REQ-545, REQ-546|
|`readParameterValue`|fn|pub|1068-1074|Reads one parameter value from a scope payload with default fallback.|REQ-539|
|`projectObjectRow`|fn|priv|1084-1102|Projects one object-array row onto the fixed field schema.|REQ-561|
|`projectParameterValue`|fn|pub|1112-1126|Projects one parameter value onto the schema.|REQ-561|
|`projectSectionValue`|fn|pub|1136-1147|Projects one section subtree onto the schema.|REQ-561|
|`projectScopePayload`|fn|pub|1157-1162|Projects one complete scope payload onto the schema.|REQ-561|
|`getSectionDefaultValue`|fn|pub|1171-1173|Resolves the projected default subtree of one section.|REQ-556, REQ-562|
|`collectScopeParameters`|fn|priv|1181-1192|Collects every schema parameter leaf of one scope section.||
|`visit`|fn|priv|1183-1189|||
|`isSameSchemaValue`|fn|priv|1201-1203|Tests whether two schema values render identical JSON text.||
|`mergeScopeAbsentDefaults`|fn|pub|1214-1230|Merges one fallback value into every absent parameter chain of one raw scope payload.|REQ-690, REQ-691|
|`buildScopeMutationWritePayload`|fn|pub|1242-1262|Builds the complete write payload of one `--set` or `--unset` mutation.|REQ-693, REQ-954|
|`parseJsonInput`|fn|priv|1273-1280|Parses one raw JSON value for a configuration input.|REQ-536|
|`validateStringArray`|fn|priv|1293-1313|Validates one string-array field or parameter item list.|REQ-535, REQ-536|
|`validateFieldValue`|fn|priv|1325-1342|Validates one fixed object-array field value.|REQ-535|
|`validateObjectRow`|fn|priv|1354-1378|Validates one object-array row against its fixed field schema.|REQ-535, REQ-555|
|`validateParameterValue`|fn|pub|1390-1434|Validates one parameter value against the strict schema.|REQ-535|
|`validateSectionPayload`|fn|priv|1445-1463|Recursively validates one section subtree against the schema.|REQ-535|
|`validateScopePayload`|fn|pub|1474-1476|Validates one complete schema-projected scope payload.|REQ-535|
|`parseWholeParameterInput`|fn|pub|1487-1503|Parses one whole-parameter `--set` input into the schema type.|REQ-536|
|`parseArrayItemInput`|fn|pub|1515-1528|Parses one array-item `--set` input into the item type.|REQ-536, REQ-555|
|`parseFieldInput`|fn|pub|1539-1545|Parses one object-array field `--set` input into the field type.|REQ-536|
|`parseSectionInput`|fn|priv|1556-1562|Parses one section `--set` input into a JSON object.|REQ-536|
|`completeSectionValue`|fn|priv|1574-1604|Completes one section replacement value from supplied keys plus schema defaults.|REQ-535, REQ-561|
|`getMutableArray`|fn|priv|1614-1626|Resolves the mutable array value of one array parameter.|REQ-546|
|`throwIndexRangeError`|fn|priv|1639-1651|Rejects one out-of-range array index with a deterministic diagnostic.|REQ-546|
|`applyConfigSet`|fn|pub|1663-1727|Applies one `--set` mutation to a mutable scope state.|REQ-535, REQ-536, REQ-546, REQ-556|
|`applyConfigUnset`|fn|pub|1738-1779|Applies one `--unset` mutation to a mutable scope state.|REQ-546, REQ-556|
|`readArrayTargetValue`|fn|pub|1790-1792|Reads one array row or field value for `--get`.|REQ-546|

## `src/core/config-cli.ts` (TypeScript, 860L, 38 symbols)
> Implements the additive pi-usereq configuration CLI.
> Satisfies: PRJ-010, DES-032, DES-034, DES-043, REQ-532, REQ-533, REQ-534, REQ-537, REQ-538, REQ-540, REQ-541, REQ-544, REQ-548, REQ-549, REQ-550, REQ-551, REQ-552, REQ-553, REQ-554, REQ-555, REQ-557, REQ-558, REQ-559, REQ-560, REQ-563, REQ-689, REQ-690, REQ-691, REQ-692, REQ-693, REQ-954, REQ-955, REQ-956
> Imports: `node:fs`, `node:path`, `node:process`, `./config.js`, `./config-cli-render.js`, `./config-cli-schema.js`, `./errors.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`CONFIG_CLI_FLAGS`|const|priv|54|Defines the leading tokens owned by the configuration CLI.|REQ-558|
|`isConfigCliInvocation`|fn|pub|63-65|Tests whether one argv belongs to the configuration CLI surface.|REQ-558|
|`renderJsonValue`|fn|priv|74-77|Renders one value as compact JSON text.|REQ-539, REQ-548|
|`formatShellArgument`|fn|priv|86-95|Formats one shell-safe argument for a generated command example.|REQ-553|
|`formatSetCommand`|fn|priv|105-107|Formats one `--set` command example.|REQ-553|
|`formatValueStatus`|fn|priv|117-122|Formats the default-or-custom status suffix of one `--print` value.|REQ-548|
|`renderTableCell`|fn|priv|131-133|Renders one table cell from a typed configuration value.|REQ-547|
|`getArrayItemExample`|fn|priv|142-144|Resolves the example item used by append, insert, and replace commands.|REQ-551|
|`buildPrintParameterHeading`|fn|priv|154-166|Builds the complete `--print` heading of one parameter.|REQ-548, REQ-550, REQ-551|
|`buildPrintParameterDetails`|fn|priv|176-207|Builds the attached `--print` details of one parameter.|REQ-549, REQ-550, REQ-551, REQ-861, REQ-862, REQ-863|
|`buildInfoParameterHeading`|fn|priv|216-218|Builds the complete `--info` heading of one parameter.|REQ-552|
|`resolveInfoExampleValue`|fn|priv|227-238|Resolves one schema-valid example value distinct from the default when possible.|REQ-553|
|`buildInfoAllowedValuesTable`|fn|priv|247-259|Builds the provided `Value`, `Default`, `Meaning`, and `Set cmd` table.|REQ-554, REQ-861, REQ-862, REQ-863|
|`formatItemSchemaDescription`|fn|priv|268-270|Builds the field-description cell of one item-schema row.|REQ-555|
|`buildInfoItemSchemaTable`|fn|priv|279-292|Builds the `Item Schema` table of one object-array parameter.|REQ-555, REQ-861, REQ-862, REQ-863|
|`buildInfoArrayDetails`|fn|priv|301-325|Builds the array command details of one primitive or object array.|REQ-553, REQ-555, REQ-556|
|`buildInfoParameterDetails`|fn|priv|334-349|Builds the attached `--info` details of one parameter.|REQ-553, REQ-554, REQ-555, REQ-556|
|`buildSectionRenderNode`|fn|priv|360-372|Builds one rendered section node.|REQ-541, REQ-543|
|`buildParameterRenderNode`|fn|priv|383-394|Builds one rendered parameter node.|REQ-541, REQ-548, REQ-549, REQ-550, REQ-552, REQ-553|
|`buildFullRenderRoot`|fn|priv|404-411|Builds the complete rendered root for one display command.|REQ-541, REQ-543|
|`buildRequestedRenderRoot`|fn|priv|423-438|Builds the rendered root for one requested subtree or parameter.|REQ-544, REQ-545|
|`loadConfigCliState`|fn|priv|447-453|Loads mutable scope state from the existing configuration loader.|REQ-532, REQ-533, REQ-955|
|`resolveScopeWritePath`|fn|priv|463-465|Resolves the persisted file path owned by one scope.|REQ-533, REQ-955|
|`atomicWriteJsonPayload`|fn|priv|476-527|Atomically replaces one JSON configuration file.|REQ-537|
|`ensureGlobalConfigFile`|fn|priv|537-552|Ensures the global configuration file exists as complete valid JSON.|REQ-534, REQ-954|
|`assertCommandArgumentCount`|fn|priv|566-576|Enforces the exact argument count of one configuration command.|REQ-557|
|`assertPathArgument`|fn|priv|586-590|Rejects one path operand that is actually another option token.|REQ-545|
|`reconcileScopePolicy`|fn|priv|601-614|Reconciles scope-level policy after one mutation.|REQ-560|
|`validateCrossFieldConstraints`|fn|priv|625-647|Validates cross-field scope constraints before a write.|REQ-559, REQ-560|
|`persistScopeMutation`|fn|priv|660-677|Validates, projects, and atomically persists one mutated scope as a complete payload.|REQ-535, REQ-537, REQ-559, REQ-560, REQ-561, REQ-693, REQ-954, REQ-955, REQ-956|
|`runDisplayCommand`|fn|priv|688-694|Executes one `--print` or `--info` display command.|REQ-541, REQ-543, REQ-544, REQ-557|
|`runGetCommand`|fn|priv|704-720|Executes one `--get` command.|REQ-539, REQ-545|
|`runSetCommand`|fn|priv|731-737|Executes one `--set` command.|REQ-535, REQ-536, REQ-537, REQ-546, REQ-556, REQ-563, REQ-693|
|`runUnsetCommand`|fn|priv|747-753|Executes one `--unset` command.|REQ-535, REQ-546, REQ-556, REQ-563, REQ-693, REQ-954|
|`runPrintRawCommand`|fn|priv|762-765|Executes one `--print-raw` command.|REQ-540|
|`runWriteConfigCommand`|fn|priv|775-786|Executes one `--write-config` command.|REQ-689, REQ-690, REQ-691, REQ-692|
|`executeConfigCli`|fn|priv|796-842|Executes one parsed configuration CLI invocation.|REQ-534, REQ-538, REQ-558, REQ-689|
|`runConfigCli`|fn|pub|851-860|Runs one configuration CLI invocation and normalizes its exit contract.|REQ-538, REQ-557, REQ-563|

## `src/core/config.ts` (TypeScript, 974L, 53 symbols)
> Loads, normalizes, merges, and persists split local and global pi-usereq configuration.
> Satisfies: REQ-954, REQ-956
> Imports: `node:fs`, `node:path`, `./errors.js`, `./static-check-default-config.js`, `./path-context.js`, `./pi-notify.js`, `./debug-runtime.js`, `./pi-usereq-tools.js`, `./static-check.js`, `./utils.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`StaticCheckEntry`|iface|pub|66-77|Describes one static-check module configuration entry.|REQ-694, REQ-849, REQ-869, REQ-931|
|`StaticCheckEnabled`|type|pub|83|Represents the persisted per-language static-check enable flag.||
|`StaticCheckLanguageConfig`|iface|pub|89-92|Describes one persisted per-language static-check configuration object.||
|`UseReqLocalConfig`|iface|pub|99-104|Defines the project-local persisted configuration subset.|CTN-001, REQ-104, REQ-249, REQ-955|
|`UseReqGlobalConfig`|iface|pub|111-150|Defines the cross-project global persisted configuration subset.|CTN-018, REQ-955|
|`UseReqConfig`|iface|pub|157|Defines the effective merged pi-usereq configuration schema.|CTN-001, CTN-018, REQ-955|
|`DEFAULT_DOCS_DIR`|const|pub|164|Defines the default documentation directory relative to the project root.|CTN-001|
|`DEFAULT_TESTS_DIR`|const|pub|169|Defines the default tests directory relative to the project root.||
|`DEFAULT_SRC_DIRS`|const|pub|174|Defines the default set of source directories relative to the project root.||
|`DEFAULT_CONTEXT_FILES_FLAG`|const|pub|180|Defines the default value for every persisted context-file injection flag.|REQ-328|
|`normalizeContextFilesFlag`|fn|pub|189-191|Normalizes one persisted context-file injection flag.|REQ-328|
|`STATIC_CHECK_DEFAULT_CONFIG`|const|priv|197|Holds the static-check default configuration loaded from the bundled external resource at module bootstrap.|REQ-927, REQ-928|
|`DEFAULT_STATIC_CHECK_LANGUAGES`|const|pub|204|Defines the canonical supported static-check language order loaded at bootstrap from the bundled external resource.|REQ-927, REQ-928|
|`DEFAULT_STATIC_CHECK_CHECKERS`|const|priv|211|Holds the default static-check entries per language loaded at bootstrap from the bundled external resource.|REQ-250, REQ-251, REQ-340, REQ-699, REQ-853, REQ-855, REQ-857, REQ-858, REQ-859, REQ-900, REQ-901, REQ-904, REQ-905, REQ-906, REQ-907, REQ-908, REQ-909, REQ-913, REQ-914, REQ-915, REQ-916, REQ-917, REQ-918, REQ-919, REQ-920, REQ-921, REQ-922, REQ-923, REQ-924, REQ-925, REQ-926, REQ-927, REQ-928|
|`cloneStaticCheckEntry`|fn|priv|220-240|Clones one static-check entry into its persisted shape.|REQ-933|
|`createStaticCheckLanguageConfig`|fn|pub|249-258|Builds one per-language static-check configuration object.||
|`getDefaultStaticCheckConfig`|fn|pub|266-271|Returns the documented default static-check configuration derived from the bundled external resource.|REQ-249, REQ-250, REQ-251, REQ-316, REQ-853, REQ-927, REQ-928|
|`normalizeStaticCheckEnabled`|fn|pub|281-286|Normalizes one persisted per-language static-check enable flag.|REQ-249|
|`getActiveStaticCheckEntries`|fn|pub|296-305|Resolves the active checker list for one language.|REQ-019|
|`DEFAULT_AUTO_GIT_COMMIT`|const|pub|312|Defines the default automatic git-commit prompt mode.|CTN-018, REQ-212|
|`normalizeAutoGitCommit`|fn|pub|320-322|Normalizes one persisted automatic git-commit mode value.|REQ-212|
|`DEFAULT_GIT_WORKTREE_ENABLED`|const|pub|328|Defines the default worktree orchestration mode.|CTN-018, REQ-204|
|`normalizeGitWorktreeEnabled`|fn|pub|336-338|Normalizes one persisted worktree-enable flag value.|REQ-204|
|`resolveEffectiveGitWorktreeEnabled`|fn|pub|347-352|Resolves the effective worktree mode after automatic-commit policy is applied.|REQ-204, REQ-215|
|`DEFAULT_GIT_WORKTREE_PREFIX`|const|pub|358|Defines the default static prefix used by generated prompt-command worktree names.|CTN-018, REQ-205|
|`normalizeGitWorktreePrefix`|fn|pub|366-372|Normalizes one persisted worktree-name prefix value.|REQ-205|
|`getProjectConfigPath`|fn|pub|380-382|Computes the per-project local config file path.|CTN-001, REQ-030|
|`getGlobalConfigPath`|fn|pub|390-392|Computes the cross-project global config file path.|CTN-018, REQ-317|
|`normalizePersistedDir`|fn|priv|401-403|Normalizes one persisted relative-directory string.|REQ-104, CTN-014|
|`normalizePersistedDirArray`|fn|priv|412-420|Normalizes one persisted string-array directory list.|REQ-104, CTN-014|
|`normalizeLocalConfigPayload`|fn|priv|429-437|Normalizes one raw persisted project-local configuration payload.|CTN-001, REQ-104, REQ-249, REQ-316, REQ-955|
|`normalizeGlobalConfigPayload`|fn|priv|446-504|Normalizes one raw persisted global configuration payload.|CTN-013, CTN-018, CTN-019, REQ-066, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-215, REQ-234, REQ-235, REQ-236, REQ-237, REQ-238, REQ-239, REQ-254, REQ-277, REQ-315, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955|
|`getDefaultConfig`|fn|pub|513-518|Builds the default effective configuration.|CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-066, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-236, REQ-237, REQ-238, REQ-239, REQ-249, REQ-250, REQ-251, REQ-277, REQ-315, REQ-316, REQ-328, REQ-413, REQ-414, REQ-853|
|`normalizeStaticCheckEntries`|fn|priv|527-564|Normalizes one raw checker-entry array from persisted config.|REQ-694, REQ-695, REQ-849, REQ-850, REQ-869, REQ-870, REQ-933|
|`readConfigPayload`|fn|pub|573-589|Reads and validates one persisted config payload.||
|`normalizeStaticCheckConfig`|fn|priv|598-617|Normalizes the persisted static-check map.|REQ-249, REQ-250, REQ-251, REQ-316|
|`loadLocalConfig`|fn|priv|627-629|Loads and sanitizes the persisted project-local configuration.|CTN-001, REQ-104, REQ-249, REQ-955|
|`loadGlobalConfig`|fn|priv|638-640|Loads and sanitizes the persisted global configuration.|CTN-013, CTN-018, CTN-019, REQ-254, REQ-277, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955|
|`loadConfig`|fn|pub|650-655|Loads and sanitizes the effective merged configuration for one project base.|CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-955|
|`buildPersistedLocalConfig`|fn|priv|664-685|Builds the complete project-local configuration payload.|CTN-001, REQ-104, REQ-249, REQ-955|
|`buildPersistedGlobalConfig`|fn|priv|694-739|Builds the complete cross-project global configuration payload.|CTN-012, CTN-013, CTN-018, CTN-019, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-196, REQ-204, REQ-205, REQ-212, REQ-234, REQ-236, REQ-238, REQ-239, REQ-254, REQ-277, REQ-315, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955|
|`writeConfigFile`|fn|priv|748-751|Writes one normalized config payload to disk.||
|`getPersistedLocalConfigPayload`|fn|pub|760-762|Builds the complete project-local configuration payload for external readers and writers.|CTN-001, REQ-533, REQ-561, REQ-955|
|`getPersistedGlobalConfigPayload`|fn|pub|771-773|Builds the complete global configuration payload for external readers and writers.|CTN-018, REQ-533, REQ-561, REQ-955|
|`saveLocalConfig`|fn|pub|783-785|Persists the complete project-local configuration to `<base-path>/.usereq.conf`.|CTN-001, REQ-104, REQ-249, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956|
|`saveGlobalConfig`|fn|pub|794-796|Persists the complete cross-project global configuration to `~/.config/pi-usereq/config.json`.|CTN-012, CTN-018, REQ-137, REQ-146, REQ-315, REQ-831, REQ-832, REQ-834, REQ-954, REQ-955|
|`saveConfig`|fn|pub|806-809|Persists both project-local and global configuration scopes completely.|CTN-001, CTN-018, REQ-104, REQ-249, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956|
|`normalizeConfigPaths`|fn|pub|818-836|Normalizes persisted directory fields to project-relative forms.||
|`GUIDELINE_FILE_LANGUAGES`|const|priv|846|Builds placeholder replacements for bundled prompt rendering.|REQ-002, REQ-103, REQ-106, REQ-107, CTN-011|
|`SOURCE_EXT_TO_GUIDELINE_LANGUAGE`|const|priv|856|||
|`detectSourceGuidelineLanguages`|fn|priv|888-918|Detects which guideline-mapped languages are present under configured source directories.|REQ-967|
|`walk`|fn|priv|891-910|||
|`buildPromptReplacementPaths`|fn|pub|920-974|||

## `src/core/context-file-size.ts` (TypeScript, 509L, 31 symbols)
> Measures runtime character and token sizes of the canonical context files.
> Imports: `node:crypto`, `node:fs`, `node:path`, `./config.js`, `./path-context.js`, `./token-counter.js`, `./ansi-style.js`, `./errors.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`CONTEXT_FILE_NAMES`|const|pub|21|Stores the canonical context-file names in their documented injection order.|REQ-373|
|`ContextFileName`|type|pub|27|Narrows context-file identifiers to the canonical measured document set.||
|`ContextFileSizeFacts`|iface|pub|34-38|Describes the measured size facts of one canonical context file.|REQ-374|
|`MISSING_CONTEXT_FILE_SIZE`|const|pub|45|Stores the canonical missing-file size facts.|REQ-374|
|`CachedContextFileSizeEntry`|iface|priv|51-54|Stores one memoized context-file measurement with its staleness signature.||
|`CONTEXT_FILE_SIZE_CACHE_LIMIT`|const|priv|60|Bounds the module-local context-file measurement cache.||
|`ProcessScopedContextFileSizeStore`|iface|priv|66-69|Describes the process-scoped context-file measurement state persisted across extension rebinds.||
|`getProcessScopedContextFileSizeStore`|fn|priv|76-85|Returns the process-scoped context-file measurement store.||
|`resolveContextFilePath`|fn|pub|96-103|Resolves one canonical context-file absolute path for one project base.|REQ-373|
|`measureContextFileSize`|fn|pub|112-139|Measures one context file into deterministic size facts.|REQ-373, REQ-374|
|`measureContextFileSizes`|fn|pub|149-158|Measures every canonical context file for one project base.|REQ-373, REQ-374|
|`yieldToEventLoop`|fn|priv|165-167|Yields one macrotask turn to the host event loop.||
|`measureContextFileSizeAsync`|fn|pub|176-204|Measures one context file into deterministic size facts with an event-loop yield before re-encoding.|REQ-373, REQ-374|
|`measureContextFileSizesAsync`|fn|pub|214-223|Measures every canonical context file for one project base with event-loop yields between files.|REQ-373, REQ-374|
|`prewarmContextFileMeasurements`|fn|pub|232-259|Schedules idle-time pre-warm measurement of the canonical context files for one project base.||
|`releaseSchedule`|fn|priv|239-241|||
|`measureRemaining`|fn|priv|244-257|||
|`formatContextFileSize`|fn|pub|268-270|Formats one measured context-file size as a compact character and token estimate.|REQ-375, REQ-376, REQ-377|
|`CONTEXT_OCCUPANCY_FALLBACK_CONTEXT_WINDOW_TOKENS`|const|pub|277|Stores the documented fallback context-window token budget.|REQ-403|
|`CONTEXT_FILE_FLAG_KEYS`|const|priv|283|Maps every canonical context file to its persisted configuration flag key.||
|`ContextOccupancyFacts`|iface|pub|294-302|Describes the computed context-occupancy facts of one enabled context-file set.|REQ-400|
|`CONTEXT_OCCUPANCY_MENU_ALERT_THRESHOLD_PERCENT`|const|pub|309|Bounds the displayed occupancy percentage above which configuration-menu suffixes render in alert color.|REQ-768, REQ-769|
|`sumEnabledContextFileTokens`|fn|pub|319-332|Sums the `cl100k_base` token estimates of every enabled existing context file.|REQ-400|
|`formatContextWindowTokensLabel`|fn|pub|341-349|Formats one context-window token count as a compact human-readable label.|REQ-403|
|`formatContextOccupancyPercentLabel`|fn|pub|358-361|Formats one occupancy percentage as a compact label with one decimal place.|REQ-402|
|`computeContextOccupancyFacts`|fn|pub|371-388|Computes the context-occupancy facts of one enabled context-file token total.|REQ-400, REQ-402, REQ-403|
|`formatConfigMenuContextOccupancySuffix`|fn|pub|397-401|Renders the configuration-menu occupancy suffix with alert styling above the documented threshold.|REQ-768, REQ-769, REQ-770|
|`formatEnabledContextFileSegments`|fn|pub|411-424|Renders every enabled existing context file as a `name(<chars>c/<tokens>t)` segment list.|REQ-410|
|`enforceContextOccupancyLimit`|fn|pub|436-456|Enforces the context-occupancy early check for one prepared prompt command.|REQ-408, REQ-409, REQ-410|
|`computeContextDocsConfigKey`|fn|pub|464-477|Computes a deterministic configuration key identifying active context-file flags and docs directory.|REQ-329, REQ-649, REQ-652|
|`computeContextDocsFingerprint`|fn|pub|488-509|Computes SHA-256 content hashes of enabled canonical context documents (detecting same-byte-length edits).|REQ-329, REQ-649, REQ-652|

## `src/core/debug-runtime.ts` (TypeScript, 1459L, 87 symbols)
> Declares debug inventories, normalizers, and JSON log persistence helpers.
> Imports: `node:fs`, `node:path`, `./config.js`, `./pi-usereq-tools.js`, `./prompt-command-catalog.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`DEFAULT_DEBUG_ENABLED`|const|pub|25|Defines the default global debug mode.|CTN-013, REQ-236|
|`PromptDebugRunIdentity`|iface|pub|32-35|Describes the active prompt-run identity used by debug filename prefixes.|REQ-798|
|`ProcessScopedPromptDebugRunIdentityStore`|iface|priv|42-44|Describes the process-scoped active prompt-run identity store persisted across session rebinds.|REQ-798, REQ-799|
|`getProcessScopedPromptDebugRunIdentityStore`|fn|priv|51-57|Returns the process-scoped active prompt-run identity store.||
|`setActivePromptDebugRunIdentity`|fn|pub|67-72|Establishes the active prompt-run identity for debug filename prefixes.|REQ-798, REQ-799|
|`getActivePromptDebugRunIdentity`|fn|pub|80-82|Resolves the active prompt-run identity for the current pi host process.|REQ-798|
|`clearActivePromptDebugRunIdentity`|fn|pub|90-92|Discards the active prompt-run identity.|REQ-800|
|`formatPromptDebugRunTimestamp`|fn|pub|101-111|Formats one write-time timestamp as the `YYYYMMDDHHMMSS` run-prefix component.|REQ-800|
|`pad`|fn|priv|102-121|||
|`resolveFallbackPromptDebugRunPrefix`|fn|pub|121-123|Builds the fallback debug filename prefix for entries written without an active run identity.|REQ-800|
|`resolveActivePromptDebugRunPrefix`|fn|priv|132-134|Resolves the effective debug filename prefix for one project base.|REQ-798, REQ-800|
|`DEFAULT_DEBUG_STATUS_CHANGES`|const|pub|141|Defines the default workflow-transition logging mode.|CTN-013, REQ-254|
|`DEFAULT_DEBUG_WORKFLOW_EVENTS`|const|pub|148|Defines the default dedicated workflow-event logging mode.|CTN-013, REQ-277|
|`DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED`|const|pub|155|Defines the default debug-tool command-wrapper mode.|CTN-019, REQ-322|
|`DEFAULT_DEBUG_PROMPTS_ENABLED`|const|pub|162|Defines the default debug-prompt content logging mode.|CTN-013, REQ-413, REQ-416|
|`DEFAULT_DEBUG_PROMPTS_LOG_PATH`|const|pub|169|Defines the default debug prompt log path.|CTN-013, CTN-014, REQ-414|
|`DebugToolName`|type|pub|175|Represents one valid debug-enabled tool selector.||
|`DebugPromptName`|type|pub|183|Represents one valid debug-enabled prompt selector.||
|`DEBUG_WORKFLOW_STATES`|const|pub|189|Lists the canonical prompt workflow states accepted by debug filters.||
|`DebugWorkflowStateName`|type|pub|204|Represents one canonical workflow-state name accepted by debug filters.|REQ-238|
|`DEFAULT_DEBUG_LOG_ON_STATUS`|const|pub|211|Defines the default workflow-state selection used by debug logging.|CTN-013, REQ-238|
|`DebugWorkflowState`|type|pub|217|Represents one workflow-state value used by debug gating and payloads.||
|`DebugStatusChanges`|type|pub|223|Represents one persisted workflow-transition logging flag.||
|`DebugWorkflowEvents`|type|pub|229|Represents one persisted dedicated workflow-event logging flag.||
|`DebugToolCommandsEnabled`|type|pub|235|Represents one persisted debug-tool command-wrapper flag.||
|`DebugPromptsEnabled`|type|pub|241|Represents one persisted debug-prompt content logging flag.||
|`DebugLogOnStatus`|type|pub|248|Represents the persisted multi-state workflow-status filter selection.|REQ-238|
|`DebugLogEntry`|iface|pub|254-263|Describes one append-only JSON debug log entry.||
|`DEBUG_PROMPT_NAMES`|const|pub|270|Lists every debuggable prompt selector as its invokable `req-*` name.|REQ-243|
|`DEBUG_TOOL_NAME_SET`|const|priv|278|Provides O(1) membership checks for valid debug tool selectors.||
|`DEBUG_PROMPT_NAME_SET`|const|priv|287|Provides O(1) membership checks for valid debug prompt selectors.||
|`normalizeDebugEnabled`|fn|pub|296-298|Normalizes one persisted debug enable flag.|REQ-236|
|`normalizeDebugStatusChanges`|fn|pub|307-309|Normalizes one persisted workflow-transition logging flag.|REQ-254|
|`normalizeDebugWorkflowEvents`|fn|pub|318-320|Normalizes one persisted dedicated workflow-event logging flag.|REQ-277|
|`normalizeDebugToolCommandsEnabled`|fn|pub|329-331|Normalizes one persisted debug-tool command-wrapper flag.|CTN-019, REQ-322|
|`normalizeDebugPromptsEnabled`|fn|pub|340-342|Normalizes one persisted debug-prompt content logging flag.|REQ-413|
|`normalizeDebugPromptsLogPath`|fn|pub|351-357|Normalizes one persisted debug prompt log path value.|CTN-014, REQ-414|
|`isDebugWorkflowStateName`|fn|pub|366-368|Tests whether one candidate value is a selectable workflow-state name.|REQ-238, REQ-896|
|`normalizeDebugLogOnStatus`|fn|pub|377-383|Normalizes one persisted debug workflow-state selection.|REQ-238, REQ-896|
|`setDebugLogOnStatusState`|fn|pub|394-406|Sets the membership of one workflow state in a debug workflow-state selection.|REQ-897|
|`formatDebugLogOnStatusSummary`|fn|pub|415-424|Formats one debug workflow-state selection as the compact `Log on status` menu value.|REQ-899|
|`normalizeDebugEnabledTools`|fn|pub|433-441|Normalizes one persisted debug-tool selector array.|REQ-239, REQ-242|
|`normalizeDebugEnabledPrompts`|fn|pub|450-458|Normalizes one persisted debug-prompt selector array.|REQ-239, REQ-243|
|`getDebugPromptName`|fn|pub|466-468|Resolves the canonical debug prompt selector for one bundled prompt.||
|`matchesDebugWorkflowState`|fn|pub|478-483|Tests whether one debug workflow-state selection permits logging in the current state.|REQ-247|
|`resolveDebugPromptsLogPath`|fn|pub|493-498|Resolves the absolute debug prompt log directory for one project base.|REQ-414|
|`DEBUG_JSON_LOG_FILE_SUFFIX`|const|pub|505|Defines the JSON debug log filename command suffix.|REQ-237|
|`formatDebugJsonLogFileName`|fn|pub|515-517|Builds the per-run JSON debug log filename.|REQ-237, REQ-798|
|`resolveDebugJsonLogFilePath`|fn|pub|528-540|Resolves the absolute JSON debug log file path for one project base.|REQ-237, REQ-798, REQ-800|
|`shouldLogDebugTool`|fn|pub|551-559|Tests whether one tool execution should be appended to the debug log.|REQ-242, REQ-246, REQ-247|
|`shouldLogDebugPrompt`|fn|pub|570-578|Tests whether one prompt event should be appended to the debug log.|REQ-243, REQ-246, REQ-247|
|`shouldLogDebugPromptWorkflowState`|fn|pub|589-596|Tests whether one prompt workflow-state transition should be appended to the debug log.|REQ-246, REQ-247, REQ-255|
|`shouldLogDebugPromptWorkflowEvent`|fn|pub|607-614|Tests whether one dedicated prompt workflow event should be appended to the debug log.|REQ-245, REQ-246, REQ-247, REQ-277|
|`shouldLogDebugPromptContent`|fn|pub|625-632|Tests whether one dispatched prompt content file should be written.|REQ-413, REQ-416|
|`normalizeDebugValue`|fn|priv|640-668|Serializes arbitrary debug payloads into deterministic JSON-compatible values.||
|`appendDebugLogEntry`|fn|priv|679-704|Appends one normalized debug log entry to the per-run JSON debug log file.|REQ-237, REQ-798, REQ-800|
|`logDebugToolExecution`|fn|pub|719-741|Appends one tool-execution debug entry when the current config enables it.|REQ-244, REQ-246, REQ-247|
|`logDebugPromptEvent`|fn|pub|757-780|Appends one prompt debug entry when the current config enables it.|REQ-245, REQ-246, REQ-247|
|`logDebugPromptWorkflowEvent`|fn|pub|796-819|Appends one dedicated prompt workflow debug entry when the current config enables it.|REQ-245, REQ-246, REQ-247, REQ-277|
|`formatPromptDebugFileName`|fn|pub|829-834|Builds one prompt debug filename base for one run prefix.|REQ-417, REQ-798|
|`formatPromptDebugRequestFileName`|fn|pub|844-849|Builds one command-invocation summary debug filename for one run prefix.|REQ-417, REQ-427, REQ-435, REQ-798|
|`formatPromptDebugPromptFileName`|fn|pub|859-864|Builds one dispatched-prompt content debug filename for one run prefix.|REQ-417, REQ-418, REQ-435, REQ-798|
|`writePromptDebugFile`|fn|priv|878-897|Writes one gated prompt debug file under the configured prompt log directory.|REQ-416|
|`logDebugPromptRequest`|fn|pub|910-928|Writes one command invocation summary debug file when prompt debug logging is enabled.|REQ-416, REQ-417, REQ-427, REQ-428, REQ-435, REQ-798|
|`logDebugPromptContent`|fn|pub|941-964|Writes one dispatched prompt content file when prompt debug logging is enabled.|REQ-416, REQ-417, REQ-418, REQ-428, REQ-435, REQ-798|
|`PromptErrorReplayFacts`|iface|pub|971-980|Describes replay facts captured beside one provider request payload for reproduction.|REQ-430|
|`CapturedPromptErrorPayload`|iface|priv|987-995|Describes one process-scoped captured provider request payload bound to an active prompt run.|REQ-421, REQ-423, REQ-429, REQ-430, REQ-798|
|`FlushedPromptErrorRecord`|iface|priv|1002-1007|Describes the location of one already flushed provider error payload file set.|REQ-429|
|`ProcessScopedPromptErrorCaptureStore`|iface|priv|1013-1017|Describes the process-scoped provider error payload capture state persisted across extension rebinds.||
|`getProcessScopedPromptErrorCaptureStore`|fn|priv|1024-1034|Returns the process-scoped provider error payload capture store.||
|`formatPromptDebugErrorFileName`|fn|pub|1045-1051|Builds the shared extensionless provider error base filename for one captured run.|REQ-423, REQ-798|
|`formatPromptDebugErrorPayloadFileName`|fn|pub|1062-1068|Builds one provider error payload debug filename for one captured run.|REQ-423, REQ-431, REQ-435, REQ-798|
|`formatPromptDebugErrorResponseFileName`|fn|pub|1079-1085|Builds one provider error response debug filename for one captured run.|REQ-423, REQ-429, REQ-435, REQ-798|
|`formatPromptDebugErrorReplayFileName`|fn|pub|1096-1102|Builds one provider error replay sidecar debug filename for one captured run.|REQ-423, REQ-430, REQ-798|
|`formatPromptDebugErrorSessionFileName`|fn|pub|1113-1119|Builds one provider error session-snapshot debug filename for one captured run.|REQ-423, REQ-432, REQ-798|
|`resolveProviderErrorFlushStatusFromMessage`|fn|pub|1128-1148|Resolves the failing HTTP status carried by one finalized agent message.|REQ-422, REQ-423, REQ-425|
|`serializePromptProviderPayload`|fn|priv|1156-1174|Serializes one provider request payload into deterministic text.||
|`resolveProviderPayloadModelId`|fn|priv|1182-1188|Resolves the model identifier embedded in one provider request payload.||
|`capturePromptProviderRequestForDebug`|fn|pub|1201-1215|Captures one exact provider request payload for the active prompt run when prompt debug logging is enabled.|REQ-416, REQ-421, REQ-430|
|`normalizeProviderEnvToken`|fn|priv|1243-1246|Normalizes one provider name into an uppercase environment-variable token.||
|`resolveProviderReplayEndpoint`|fn|priv|1254-1265|Resolves the provider HTTP endpoint targeted by one captured provider request payload.||
|`buildPromptErrorReplaySidecarText`|fn|priv|1276-1314|Builds the replay sidecar JSON text for one flushed provider error payload.|REQ-430, REQ-433|
|`flushCapturedPromptErrorPayload`|fn|pub|1324-1373|Writes the captured provider request payload plus its response text and replay sidecar as error-stage prompt debug files.|REQ-422, REQ-423, REQ-424, REQ-425, REQ-429, REQ-430, REQ-431, REQ-432, REQ-433, REQ-435, REQ-798, REQ-802|
|`writePromptProviderErrorResponseFile`|fn|priv|1384-1391|Writes one provider error response text file under a resolved log directory.|REQ-429|
|`copyPromptErrorSessionSnapshotFile`|fn|priv|1401-1416|Copies the retained execution-session file beside one flushed provider error payload.|REQ-432|
|`writeFlushedPromptProviderErrorResponse`|fn|pub|1426-1447|Appends the provider error response text beside one already flushed error payload file.|REQ-429|
|`discardCapturedPromptErrorPayload`|fn|pub|1455-1459|Discards any captured provider request payload and flushed error record for the ended prompt run.|REQ-421, REQ-425, REQ-429|

## `src/core/doxygen-parser.ts` (TypeScript, 385L, 19 symbols)
> Parses repository-approved Doxygen tags and renders them as markdown bullets.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`DOXYGEN_TAGS`|const|pub|11|Defines the ordered repository Doxygen tag taxonomy.||
|`NON_PARAM_TAGS`|const|priv|36|Lists supported tags that are not parameter variants.||
|`NON_PARAM_TAG_ALTERNATION`|const|priv|44|Builds the escaped alternation fragment for non-parameter tags.||
|`DOXYGEN_TAG_PATTERN`|const|priv|53|Matches repository-supported Doxygen tags inside comment text.||
|`findInlineBacktickRanges`|fn|priv|65-79|Collects character index ranges enclosed in inline markdown backticks.|REQ-965|
|`DoxygenFieldMap`|type|pub|85|Represents parsed Doxygen fields grouped by normalized tag name.||
|`StructuredDoxygenParamDirection`|type|pub|91|Enumerates supported structured parameter directions.||
|`StructuredDoxygenParameterEntry`|iface|pub|97-103|Describes one structured Doxygen parameter field.||
|`StructuredDoxygenFields`|iface|pub|109-124|Describes the structured Doxygen field contract used by LLM-oriented JSON payloads.||
|`parseDoxygenComment`|fn|pub|132-169|Parses repository-approved Doxygen fields from one comment block.||
|`stripCommentDelimiters`|fn|pub|177-197|Removes language comment delimiters from raw comment text.||
|`normalizeWhitespace`|fn|pub|205-221|Collapses redundant whitespace while preserving paragraph boundaries.||
|`formatDoxygenFieldsAsMarkdown`|fn|pub|229-238|Serializes parsed Doxygen fields into markdown bullet lines.||
|`countDoxygenFieldValues`|fn|pub|246-248|Counts the total number of parsed Doxygen field values.||
|`structureDoxygenParameterValue`|fn|priv|257-322|Parses one raw Doxygen parameter value into structured fields.||
|`extractBalancedBraceType`|fn|priv|259-276|||
|`splitCommaSeparatedDoxygenValues`|fn|priv|330-335|Splits comma-delimited Doxygen value strings into normalized items.||
|`extractSatisfiedRequirementIds`|fn|pub|344-347|Extracts normalized requirement IDs from raw `@satisfies` values.|REQ-964|
|`structureDoxygenFields`|fn|pub|356-385|Converts raw parsed Doxygen fields into the structured JSON contract.|REQ-078|

## `src/core/errors.ts` (TypeScript, 31L, 2 symbols)
> Defines the repository-specific error class used by CLI and extension workflows.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ReqError`|class|pub|11-31|Represents a useReq failure with a stable numeric exit code.||
|`ReqError.constructor`|method|priv|26-30|Initializes a ReqError instance.||

## `src/core/extension-instance-guard.ts` (TypeScript, 108L, 8 symbols)
> Guards one pi host process against duplicate pi-usereq extension activation.
> Imports: `node:path`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PiUsereqExtensionActivationClaim`|iface|pub|14-19|Describes one extension activation claim attempt.||
|`ProcessScopedExtensionInstanceStore`|iface|priv|25-28|Stores the process-scoped activated-installation fact.||
|`GlobalExtensionInstanceStore`|type|priv|34|Describes the `globalThis` extension carrying the process-scoped activation store.||
|`getProcessScopedExtensionInstanceStore`|fn|priv|43-47|Returns the process-scoped extension activation store.||
|`normalizeInstallationPath`|fn|priv|56-59|Normalizes one installation path for activation ownership comparison.||
|`claimPiUsereqExtensionActivation`|fn|pub|69-82|Claims the extension activation for one installation path.|REQ-004, REQ-009, REQ-044, DES-002|
|`releasePiUsereqExtensionActivation`|fn|pub|92-99|Releases the extension activation claim owned by one installation path.|REQ-009, DES-002|
|`resetPiUsereqExtensionActivationForTests`|fn|pub|106-108|Clears the process-scoped extension activation store for deterministic tests.||

## `src/core/extension-status.ts` (TypeScript, 1479L, 72 symbols)
> Tracks pi-usereq extension status state and renders status-bar telemetry.
> Imports: `@earendil-works/pi-coding-agent`, `./agent-final-output.js`, `./config.js`, `./pi-notify.js`, `./pi-usereq-tools.js`, `./prompt-command-runtime.js`, `./prompt-command-state.js`, `./path-context.js`, `./runtime-project-paths.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`StatusForegroundColor`|type|priv|37|Enumerates the CLI-supported theme tokens consumed by status rendering.||
|`RawStatusTheme`|iface|priv|47-49|Describes the raw theme capabilities required for status rendering.||
|`StatusThemeAdapter`|iface|priv|57-62|Describes the normalized theme adapter used by status formatters.||
|`PI_USEREQ_STATUS_HOOK_NAMES`|const|pub|70|Lists every pi lifecycle hook intercepted by pi-usereq status logic.||
|`PiUsereqStatusHookName`|type|pub|107|Represents one hook name handled by the pi-usereq status controller.||
|`PiUsereqPromptRequest`|type|pub|113|Describes one prompt request tracked across extension command delivery and runtime execution.||
|`PiUsereqWorkflowState`|type|pub|119|Represents one prompt-orchestration workflow state displayed in the status bar.||
|`PiUsereqStatusState`|iface|pub|125-146|Stores the mutable runtime facts displayed by the status bar.||
|`PiUsereqStatusController`|iface|pub|157-168|Stores the controller state required for event-driven status updates.||
|`PiUsereqStatusPersistenceStore`|iface|priv|174-182|Stores the process-scoped elapsed-timer snapshot reused across session replacement.||
|`PI_USEREQ_STATUS_PERSISTENCE_KEY`|const|priv|188|Defines the global property name used for elapsed-timer persistence.||
|`getPiUsereqStatusPersistenceStore`|fn|priv|196-209|Returns the process-scoped elapsed-timer persistence store.||
|`restorePersistedElapsedState`|fn|priv|218-224|Restores persisted elapsed-timer facts into one mutable status snapshot.|REQ-809|
|`persistElapsedState`|fn|priv|233-239|Persists elapsed-timer facts from one mutable status snapshot.|REQ-809|
|`reconcileReboundOrchestrationElapsedState`|fn|priv|249-259|Reconciles one rebound controller's stale in-flight elapsed state with the process-scoped store.|REQ-159, REQ-803, REQ-804, REQ-808, REQ-809|
|`freezeAdoptedTerminalOrchestrationElapsed`|fn|priv|269-280|Freezes one controller's stale in-flight elapsed record after a terminal workflow-state adoption.|REQ-159, REQ-803, REQ-804, REQ-808, REQ-809|
|`persistActiveRunOwnership`|fn|priv|289-291|Persists the in-flight agent-run prompt-ownership flag into the process-scoped store.|REQ-187, REQ-809|
|`clearPersistedActiveRunOwnership`|fn|priv|299-301|Clears the process-scoped in-flight agent-run ownership record.|REQ-809|
|`persistPromptCommandState`|fn|priv|309-316|Mirrors one controller prompt state into the process-scoped persistence store.||
|`shouldPreservePromptCommandStateOnShutdown`|fn|pub|325-328|Detects whether `session_shutdown` must preserve prompt-command state.|REQ-278|
|`readPendingPromptTerminalCandidate`|fn|pub|337-350|Reads the terminal candidate recorded at the latest `agent_end` event.|REQ-882, REQ-883|
|`clearPendingPromptFinalization`|fn|pub|359-365|Clears every in-memory terminal candidate field of the controller state.|REQ-882|
|`restorePersistedPromptCommandState`|fn|priv|374-386|Restores prompt-command persistence into one fresh controller when the active session matches.||
|`getContextSessionFile`|fn|priv|394-398|Resolves the active session file exposed by one extension context.||
|`isStaleExtensionContextError`|fn|pub|407-410|Detects stale extension-context access after session replacement.|REQ-280|
|`shouldCloseInFlightOrchestrationOnSessionStart`|fn|priv|419-422|Detects whether a `session_start` event must close an in-flight orchestration.|REQ-217|
|`isSessionStartReasonStartup`|fn|priv|431-433|Detects whether a `session_start` event is the pi process bootstrap boundary.|REQ-807|
|`isSessionStartReasonNewSession`|fn|priv|442-444|Detects whether a `session_start` event marks the `/new` fresh-context boundary.|REQ-805, REQ-806|
|`markPendingEmptyContextReset`|fn|priv|452-454|Records the one-shot empty-context reset fact at the `/new` session-start boundary.|REQ-805, REQ-806, REQ-809|
|`consumePendingEmptyContextReset`|fn|priv|462-467|Consumes the one-shot empty-context reset fact recorded at the `/new` boundary.|REQ-805, REQ-806|
|`resetPiUsereqElapsedTimerState`|fn|priv|476-488|Re-establishes the process-fresh elapsed-timer state at pi client start.|REQ-807|
|`isPiUsereqContextEmptyAtOrchestrationStart`|fn|pub|497-513|Detects whether the active context is empty at orchestration start.|REQ-805, REQ-806|
|`startPiUsereqOrchestrationElapsed`|fn|priv|524-536|Starts the elapsed-timer lifecycle for one new orchestration.|REQ-803, REQ-805, REQ-806, REQ-807|
|`closeInFlightOrchestration`|fn|priv|546-558|Closes the in-flight orchestration and freezes all elapsed timers.|REQ-159, REQ-803, REQ-805, REQ-807|
|`isPiUsereqWorkflowStateInFlight`|fn|priv|567-571|Tests whether one workflow state admits an in-flight orchestration.|REQ-804|
|`applyOrchestrationElapsedLifecycle`|fn|priv|583-602|Drives the elapsed-timer lifecycle across one workflow-state transition.|REQ-159, REQ-803, REQ-804, REQ-805, REQ-806, REQ-807|
|`shouldResetWorkflowStateOnSessionStart`|fn|pub|611-614|Detects whether a `session_start` event must reset the workflow state to `idle`.|REQ-009, REQ-221, REQ-633|
|`isPiUsereqWorkflowStartable`|fn|pub|623-625|Tests whether one workflow state admits a new orchestration.|REQ-635|
|`createStatusThemeAdapter`|fn|priv|635-644|Builds the normalized theme adapter used by pi-usereq status formatters.||
|`colorize`|fn|priv|636-643|||
|`PI_USEREQ_STATUS_BRANCH_PREFIX`|const|priv|651|Prefixes the rendered status-bar `branch` field value.|REQ-121|
|`resolveStatusBranchValue`|fn|priv|660-662|Resolves the active git branch value rendered in the status bar.|REQ-121, REQ-283|
|`normalizeContextUsage`|fn|priv|673-690|Normalizes one raw context-usage snapshot.||
|`resolveModelContextWindowTokens`|fn|pub|699-706|Resolves the selected model max input context tokens from one normalized context-usage snapshot.|REQ-401|
|`refreshContextUsage`|fn|priv|718-723|Refreshes the stored context-usage snapshot from the active extension context.|REQ-118, REQ-119|
|`resolveContextUsageIconText`|fn|priv|732-749|Resolves the icon text for one normalized context-usage snapshot.|REQ-122, REQ-284|
|`formatContextUsageBar`|fn|priv|759-774|Formats one icon-based context-usage gauge rendered as the `usage` status-bar field value.|REQ-122, REQ-126, REQ-127, REQ-128, REQ-233, REQ-284, REQ-936|
|`formatStatusDuration`|fn|priv|783-795|Formats one elapsed-duration value as `M:SS` below 60 minutes and as `HH:MM:SS` at 60 minutes or above.|REQ-124, REQ-125|
|`twoDigit`|fn|priv|789-808|||
|`resolveElapsedTimerSnapshot`|fn|priv|805-823|Resolves the three elapsed-timer values for one status render.|REQ-803, REQ-804, REQ-808, REQ-810|
|`formatElapsedStatusValue`|fn|priv|837-843|Formats the consolidated `time` status-bar value.|REQ-123, REQ-124, REQ-125, REQ-803, REQ-810|
|`formatToolStatusValue`|fn|priv|852-854|Formats the `tool` status-bar value as the enabled/total tool pair.|REQ-840, TST-272|
|`formatCheckStatusValue`|fn|priv|863-868|Formats the `check` status-bar value as the enabled/total static-check language pair.|REQ-860, TST-278|
|`formatStatusField`|fn|priv|879-885|Formats one standard status-bar field.||
|`formatRenderedStatusField`|fn|priv|897-903|Formats one pre-rendered status-bar field value.||
|`PI_USEREQ_STATUS_REQUEST_STATE_SEPARATOR`|const|priv|910|Separates the request token from the workflow state inside the `status` field value.|REQ-632|
|`formatWorkflowStateValue`|fn|priv|921-933|Formats the rendered workflow-state value for the `status` field.|REQ-112, REQ-223, REQ-590, REQ-632, REQ-633, REQ-638|
|`resolvePiUsereqRuntimeSoundLevel`|fn|priv|943-948|Resolves the active runtime sound level used by status and notify flows.|REQ-180, REQ-285|
|`formatExtensionIdentityStatusField`|fn|priv|957-962|Formats the runtime extension identity prefix for the status bar.|REQ-112, REQ-120|
|`buildPiUsereqStatusText`|fn|priv|975-1002|Builds the full single-line pi-usereq status-bar payload.|REQ-109, REQ-112, REQ-120, REQ-121, REQ-123, REQ-124, REQ-125, REQ-126, REQ-127, REQ-128, REQ-156, REQ-159, REQ-180, REQ-222, REQ-223, REQ-233, REQ-283, REQ-284, REQ-840, REQ-860|
|`stopStatusTicker`|fn|priv|1012-1017|Stops the live elapsed-time ticker when it is active.||
|`syncPiUsereqStatusTicker`|fn|priv|1039-1068|Synchronizes the live elapsed-time ticker with the in-flight orchestration.|REQ-123, REQ-803, REQ-808, REQ-837, REQ-839|
|`createPiUsereqStatusController`|fn|pub|1076-1103|Creates an empty pi-usereq status controller.|DES-010|
|`setPiUsereqStatusConfig`|fn|pub|1116-1121|Stores the effective project configuration used by status rendering.||
|`getPiUsereqRuntimeSoundLevel`|fn|pub|1130-1134|Returns the active runtime sound level tracked by the status controller.|REQ-180, REQ-285|
|`setPiUsereqRuntimeSoundLevel`|fn|pub|1145-1155|Stores one new runtime sound level and refreshes the status bar.|REQ-180, REQ-286, REQ-287|
|`renderPiUsereqStatus`|fn|pub|1165-1196|Renders the current pi-usereq status bar into the active UI context.|REQ-118, REQ-119, REQ-120, REQ-121, REQ-123, REQ-124, REQ-125, REQ-126, REQ-127, REQ-128, REQ-159, REQ-180, REQ-233, REQ-280, REQ-283, REQ-284|
|`setPiUsereqWorkflowState`|fn|pub|1207-1231|Transitions the prompt-orchestration workflow state and refreshes the status bar.|REQ-159, REQ-221, REQ-222, REQ-223, REQ-803, REQ-804, REQ-805, REQ-806, REQ-808, REQ-809|
|`setPiUsereqWorkflowRequest`|fn|pub|1242-1253|Stores the active orchestration request token and refreshes the status bar.|REQ-630, REQ-631, REQ-637|
|`resynchronizePersistedTerminalWorkflowState`|fn|pub|1264-1283|Resynchronizes one stale idle controller from the persisted terminal workflow state.|REQ-222, REQ-279, REQ-629, REQ-633, REQ-656, REQ-663|
|`updateExtensionStatus`|fn|pub|1295-1464|Updates mutable status state for one intercepted lifecycle hook.|REQ-009, REQ-117, REQ-118, REQ-119, REQ-123, REQ-124, REQ-125, REQ-159, REQ-169, REQ-187, REQ-217, REQ-221, REQ-278, REQ-279, REQ-280, REQ-285, REQ-421, REQ-461, REQ-803, REQ-804, REQ-807, REQ-808, REQ-809|
|`disposePiUsereqStatusController`|fn|pub|1473-1479|Disposes the pi-usereq status controller.|REQ-837, REQ-838, REQ-839|

## `src/core/find-constructs.ts` (TypeScript, 285L, 12 symbols)
> Searches named language constructs in explicit source-file lists and renders compact excerpts.
> Imports: `node:fs`, `./compress.js`, `./doxygen-parser.js`, `./source-analyzer.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`LANGUAGE_TAGS`|const|pub|16|Maps each supported language to the construct tags that can be queried.||
|`formatAvailableTags`|fn|pub|46-51|Formats the supported tag matrix for user-facing error messages.||
|`parseTagFilter`|fn|pub|59-66|Parses a pipe-delimited construct tag filter.||
|`languageSupportsTags`|fn|pub|75-78|Tests whether a language supports at least one requested tag.||
|`constructMatches`|fn|pub|88-96|Tests whether one analyzed element satisfies tag and name filters.||
|`mergeDoxygenFields`|fn|priv|105-111|Merges parsed Doxygen field arrays into one accumulator.||
|`extractConstructDoxygenFields`|fn|priv|119-129|Collects Doxygen fields associated with one construct.||
|`extractFileLevelDoxygenFields`|fn|priv|137-148|||
|`ConstructLineEntry`|iface|pub|154-159|Describes one as-is code line extracted from a matched construct.||
|`buildConstructLineEntries`|fn|pub|169-180|Extracts a construct excerpt verbatim and returns structured as-is line entries.|REQ-013, REQ-092|
|`formatConstruct`|fn|pub|190-207|Formats one matched construct as markdown.|REQ-013, REQ-092|
|`searchConstructsInFiles`|fn|pub|220-285|Searches named constructs across explicit files and renders markdown excerpts.|REQ-013, REQ-092|

## `src/core/generate-markdown.ts` (TypeScript, 255L, 6 symbols)
> Generates useReq reference markdown from explicit source-file lists.
> Imports: `node:fs`, `node:path`, `./errors.js`, `./source-analyzer.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`EXT_LANG_MAP`|const|priv|23|Maps filename extensions to analyzer language identifiers.||
|`detectLanguage`|fn|pub|69-71|Infers the analyzer language from a file path extension.||
|`formatOutputPath`|fn|priv|80-83|Formats one analyzed file path for markdown output.||
|`generateMarkdown`|fn|pub|94-142|Generates reference markdown for explicit source files.||
|`collectSourceSymbolTraceability`|fn|pub|154-157|Collects symbol-to-requirement traceability entries across explicit source files.|REQ-966, REQ-969|
|`generateCompactReferencesMarkdown`|fn|pub|214-255|Generates compact reference markdown plus a Requirement Traceability Index for `REFERENCES.md`.|REQ-293, REQ-966|

## `src/core/next-workflow.ts` (TypeScript, 674L, 46 symbols)
> Implements Next-Workflow command capture, process-scoped storage, rounded-table rendering, `/req-continue` selection, and parameter-less `/req-continue` printing helpers.
> Satisfies: DES-040, REQ-653, REQ-654, REQ-655, REQ-656, REQ-657, REQ-658, REQ-659, REQ-662, REQ-663, REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-733, REQ-734, REQ-749, REQ-750
> Imports: `node:path`, `node:process`, `./agent-final-output.js`, `./config-cli-render.js`, `./errors.js`, `./prompt-command-catalog.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES`|const|pub|24|Lists the specialized non-prompt pi-usereq commands permitted in model-suggested Next-Workflow entries.|REQ-655, REQ-780, REQ-973|
|`NEXT_WORKFLOW_COMMAND_NAMES`|const|pub|31|Lists every pi-usereq slash command permitted in model-suggested Next-Workflow entries.|REQ-655, REQ-780|
|`NEXT_WORKFLOW_COMMAND_SET`|const|priv|33|||
|`FORBIDDEN_NEXT_WORKFLOW_COMMAND_SET`|const|priv|34|||
|`isForbiddenNextWorkflowCommand`|fn|pub|42-45|Tests whether one command name is strictly forbidden as a model-delegable Next-Workflow target.|REQ-655, REQ-780|
|`NextWorkflowBinding`|iface|pub|51-60|Stores execution-context provenance bound to retained Next-Workflow entries.|REQ-654, REQ-656|
|`NextWorkflowEntryStatus`|type|pub|66|Tracks per-entry execution lifecycle status inside the Next-Workflow queue.|REQ-654, REQ-656, REQ-663|
|`REQ_CONTINUE_COMMAND_DESCRIPTION`|const|pub|73|Stores the dedicated `/req-continue` slash-command description.|REQ-659|
|`NextWorkflowCommandEntry`|iface|pub|81-88|Describes one captured Next-Workflow command entry.|REQ-654, REQ-656|
|`NextWorkflowDelegationOptions`|iface|pub|94-97|Options forwarded when `/req-continue` delegates a captured command handler.|REQ-663, REQ-783|
|`NextWorkflowCommandHandler`|type|pub|104|Describes the loosely-typed command handler dispatched by `/req-continue`.|REQ-663|
|`ProcessScopedNextWorkflowStore`|iface|priv|114-121|Stores the process-scoped Next-Workflow state persisted across extension rebinds.|REQ-654, REQ-656|
|`GlobalNextWorkflowStore`|type|priv|123|||
|`getNextWorkflowStore`|fn|priv|127-133|||
|`appendNextWorkflowEntry`|fn|priv|144-154|Appends one parsed `next_commands` entry when it names an allowed pi-usereq command.|REQ-654, REQ-655|
|`parseNextWorkflowCommandEntries`|fn|pub|164-175|Maps the `next_commands` entries of one parsed final-output JSON into Next-Workflow entries.|REQ-653, REQ-654, REQ-655|
|`normalizeNextWorkflowBinding`|fn|priv|185-195|Captures the Next-Workflow commands of one parsed final agent output into the process-scoped array.|REQ-653, REQ-654, REQ-655, REQ-656|
|`CaptureNextWorkflowOptions`|iface|pub|201-206|Options controlling Next-Workflow capture persistence semantics.|REQ-654, REQ-656|
|`captureNextWorkflowCommands`|fn|pub|216-244|Captures the Next-Workflow commands of one parsed final agent output into the process-scoped store.|REQ-653, REQ-654, REQ-655, REQ-656, REQ-677|
|`getNextWorkflowCommands`|fn|pub|251-253|Returns a detached snapshot of the captured Next-Workflow commands.|REQ-656|
|`getNextWorkflowBinding`|fn|pub|260-263|Returns a detached snapshot of the active Next-Workflow provenance binding.|REQ-654, REQ-656|
|`updateNextWorkflowBindingRevision`|fn|pub|271-276|Updates the stored workspace revision on the active Next-Workflow binding (e.g. after a successful worktree merge).|REQ-654, REQ-656|
|`markNextWorkflowEntryConsumed`|fn|pub|284-290|Marks exactly one Next-Workflow entry as `consumed` while keeping all unconsumed sibling entries intact.|REQ-654, REQ-656, REQ-663|
|`validateNextWorkflowBinding`|fn|pub|300-335|Validates the retained Next-Workflow provenance binding against the live execution context.|REQ-654, REQ-656|
|`clearNextWorkflowCommands`|fn|pub|342-346|Clears the captured Next-Workflow commands and provenance binding.|REQ-656, REQ-669, REQ-670|
|`registerNextWorkflowCommandHandler`|fn|pub|357-362|Registers the reusable handler for one pi-usereq command dispatched by `/req-continue`.|REQ-663|
|`resolveNextWorkflowCommandHandler`|fn|pub|372-374|Resolves the registered handler for one captured command name.|REQ-663|
|`NEXT_WORKFLOW_CONDENSED_PREFIX_LENGTH`|const|priv|376|||
|`NEXT_WORKFLOW_CONDENSED_SUFFIX_LENGTH`|const|priv|377|||
|`NEXT_WORKFLOW_CONDENSED_VERBATIM_LIMIT`|const|priv|378|||
|`NEXT_WORKFLOW_TEXT_COLUMN_MAX_WIDTH`|const|pub|386|Stores the fixed minimum display width of the Next-Workflow table `Text` column wrap target.|REQ-729, REQ-750|
|`NEXT_WORKFLOW_TABLE_ROW_FIXED_CHROME_WIDTH`|const|priv|393|Stores the fixed display-width chrome of one Next-Workflow table physical row outside the three column widths.|REQ-749|
|`NEXT_WORKFLOW_TABLE_RIGHT_MARGIN_WIDTH`|const|priv|400|Stores the fixed display-width right margin reserved between the widest derived Next-Workflow table row and the identified pi CLI termina...|REQ-749|
|`resolveNextWorkflowTextColumnTargetWidth`|fn|pub|411-424|Resolves the effective Next-Workflow table `Text` column wrap target from one terminal column count.|REQ-749, REQ-750|
|`readNextWorkflowTerminalColumns`|fn|priv|433-436|Reads the pi CLI terminal column count from the hosting process standard output.|REQ-749, REQ-750|
|`splitUnbreakableWordByDisplayWidth`|fn|priv|447-466|Splits one unbreakable word into display-width-bounded chunks without splitting wide characters.|REQ-729|
|`wrapNextWorkflowTableCellText`|fn|pub|477-507|Wraps one captured input text into cell lines bounded by the effective wrap target.|REQ-724, REQ-729, REQ-846|
|`condenseNextWorkflowTableInputText`|fn|pub|517-525|Condenses one captured input text for Next-Workflow and `/req-continue` table cell rendering.|REQ-658|
|`renderNextWorkflowRoundedTable`|fn|priv|536-566|Renders headers plus per-cell line arrays as one dynamically sized rounded table printout.|REQ-725, REQ-730, REQ-731|
|`border`|fn|priv|543-563|||
|`dataRow`|fn|priv|545-563|||
|`formatNextWorkflowCommandTable`|fn|pub|577-598|Renders the captured Next-Workflow commands as the dynamically sized full-text rounded table printout.|REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-749, REQ-750|
|`formatNextWorkflowContinueCommandTable`|fn|pub|608-619|Renders the captured Next-Workflow commands as the `/req-continue` command table appended after the retention line.|REQ-657, REQ-658, REQ-731, REQ-733, REQ-734|
|`NEXT_WORKFLOW_EMPTY_LIST_TEXT`|const|pub|626|Stores the empty-list placeholder printed by parameter-less `/req-continue` when no Next-Workflow entry is captured.|REQ-741|
|`resolveNextWorkflowEntryIndex`|fn|pub|638-660|Resolves the zero-based entry index selected by one mandatory `/req-continue` ordinal argument.|REQ-661, REQ-662|
|`resetNextWorkflowStateForTests`|fn|pub|668-674|Resets the process-scoped Next-Workflow state for deterministic tests.||

## `src/core/notification-replay.ts` (TypeScript, 112L, 10 symbols)
> Persists deferred UI notifications across session rebinding for later replay.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`DEFERRED_NOTIFICATION_REPLAY_SESSION_START_REASONS`|const|priv|11|Enumerates the `session_start` reasons that trigger deferred-notification replay.||
|`DeferredNotificationRecord`|iface|pub|22-25|Describes one deferred notification queued for later replay.||
|`PI_USEREQ_NOTIFICATION_REPLAY_KEY`|const|priv|31|Defines the global property used for deferred-notification replay persistence.||
|`ProcessScopedNotificationReplayStore`|iface|priv|38-40|Describes the process-scoped deferred-notification replay state persisted across extension rebinds.|REQ-439|
|`getProcessScopedNotificationReplayStore`|fn|priv|48-54|Returns the process-scoped deferred-notification replay store.|REQ-439|
|`enqueueDeferredNotification`|fn|pub|64-66|Queues one undeliverable notification for later replay.|REQ-439, REQ-442|
|`readDeferredNotifications`|fn|pub|74-76|Returns a snapshot of the queued deferred notifications.|REQ-439|
|`drainDeferredNotifications`|fn|pub|84-89|Atomically removes and returns every queued deferred notification.|REQ-440|
|`clearDeferredNotifications`|fn|pub|97-99|Clears every queued deferred notification.|REQ-439|
|`shouldReplayDeferredNotificationsOnSessionStart`|fn|pub|108-112|Tests whether one `session_start` event must trigger deferred-notification replay.|REQ-440|

## `src/core/package-manager.ts` (TypeScript, 1645L, 96 symbols)
> Implements pi-usereq package-management commands (`--help`, `--ver\|--version`, `--upgrade [--dev\|--develop] [--force]`, `--uninstall`).
> Imports: `node:fs`, `node:path`, `node:process`, `node:child_process`, `node:os`, `./bin-deploy.js`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PACKAGE_MANAGER_PACKAGE_NAME`|const|pub|26|||
|`PACKAGE_MANAGER_NPM_SOURCE`|const|pub|29|||
|`PI_CODING_AGENT_DIR_ENV`|const|priv|32|||
|`PACKAGE_MANAGER_REGISTRY_BASE_URL`|const|pub|35|||
|`PACKAGE_MANAGER_GITHUB_REPOSITORY`|const|pub|38|||
|`PACKAGE_MANAGER_GIT_SOURCE`|const|pub|41|||
|`PACKAGE_MANAGER_GITHUB_RELEASES_API_URL`|const|pub|44|||
|`PACKAGE_MANAGER_PROBE_TIMEOUT_MS`|const|pub|48|||
|`PACKAGE_MANAGER_UNKNOWN_VERSION`|const|pub|51|||
|`PACKAGE_UPGRADE_COMMAND`|const|pub|54|||
|`buildPackageManagerDevelopSource`|fn|pub|68-70|Builds the ref-pinned pi package source of one GitHub release tag for the develop channel.|REQ-613, REQ-639, REQ-644|
|`PACKAGE_UNINSTALL_COMMAND`|const|pub|73|||
|`PackageManagerCommandName`|type|pub|81|||
|`PackageManagerUpgradeChannel`|type|pub|89|||
|`PackageManagerInstalledPackage`|iface|pub|96-99|||
|`PackageManagerHelpTopic`|type|pub|102|||
|`PackageManagerLogger`|iface|pub|111-116|||
|`PackageManagerStdout`|iface|pub|119-122|||
|`PackageManagerSpawnResult`|iface|pub|125-130|||
|`PackageManagerSpawnOptions`|iface|pub|133-140|||
|`PackageManagerSpawn`|type|pub|143|||
|`PackageManagerRegistryProbe`|type|pub|150|||
|`PackageManagerGitHubProbe`|type|pub|161|||
|`PackageManagerRegistryProbeDeps`|iface|pub|166-177|||
|`PackageManagerGitHubProbeDeps`|iface|pub|180-187|||
|`PackageManagerCommandOptions`|iface|pub|190-199|||
|`PackageManagerCommandDeps`|iface|pub|202-231|||
|`defaultPackageManagerSpawn`|fn|priv|251-285|Compares two dotted numeric version strings for strict-newness.||
|`isNewerPackageManagerVersion`|fn|pub|262-285|Compares two dotted numeric version strings for strict-newness.||
|`toSegments`|fn|priv|263-275|||
|`isParseablePackageManagerVersion`|fn|priv|294-297|Tests whether one dotted version string parses into numeric release segments.||
|`comparePackageManagerVersionOrder`|fn|pub|307-338|Orders two dotted version strings with release-over-prerelease semantics.||
|`parse`|fn|priv|308-319|||
|`resolveHighestPackageManagerVersion`|fn|pub|348-362|Resolves the highest semver-ordered version from one candidate list.||
|`resolvePackageManagerManifestLatest`|fn|pub|373-390|Resolves the npmjs latest version from one registry package manifest document.|REQ-489|
|`stripPackageManagerReleaseTagPrefix`|fn|priv|399-401|Strips the release-tag prefix from a GitHub release tag.||
|`probeLatestRegistryVersion`|fn|pub|412-413|Probes the npmjs package manifest document for the latest published package version.|REQ-477, REQ-489|
|`resolveGitHubProbeFailureReason`|fn|priv|454-464|Extracts the upstream failure reason from one GitHub error response body.|REQ-503|
|`probeLatestGitHubRelease`|fn|pub|474-475|Probes the GitHub releases API for the latest published release version.|REQ-477, REQ-478, REQ-503|
|`resolveRegistryProbeLatestVersionText`|fn|priv|519-524|Maps one registry probe outcome to its manifest latest-version text.|REQ-475, REQ-489|
|`resolveGitHubProbeLatestVersionText`|fn|priv|534-542|Maps one GitHub probe outcome to its version-report text.|REQ-475, REQ-476, REQ-502|
|`PACKAGE_MANAGER_VERSION_REPORT_LABEL_WIDTH`|const|priv|548|Fixed right-padded label column width of the `--ver`/`--version` version report.||
|`formatPackageManagerVersionReportLine`|fn|priv|559-561|Formats one aligned `--ver`/`--version` report line.|REQ-475, REQ-529|
|`parsePackageManagerCommand`|fn|pub|571-606|Detects an exact management-command argv shape in a raw argv array.|REQ-473, REQ-511, REQ-524, REQ-525|
|`parsePackageManagerUpgradeChannel`|fn|pub|615-617|Resolves the `--upgrade` install channel from a raw argv array.||
|`parsePackageManagerForceFlag`|fn|pub|627-629|Resolves the `--force` auxiliary option from a raw argv array.|REQ-524, REQ-525|
|`parsePackageManagerHelpTopic`|fn|pub|639-657|Resolves the `--help` topic operand from a raw argv array.|REQ-511|
|`normalizePackageManagerVersionText`|fn|priv|667-670|Normalizes one resolved package-version text value.|REQ-476, REQ-647|
|`resolvePiManagedPackageManagerVersion`|fn|pub|680-694|Resolves the pi-usereq version exposed by the pi-managed installations.|REQ-487, REQ-647|
|`resolveReportedPackageManagerVersion`|fn|priv|704-712|Resolves one reported installed version through the pi-managed-first rule.|REQ-487, REQ-647, REQ-648|
|`resolvePackageManagerInstalledVersion`|fn|pub|720-722|Resolves the installed package version backing the management commands.|REQ-475, REQ-487, REQ-647, REQ-648|
|`resolvePiAgentDir`|fn|priv|731-744|Resolves the pi agent directory backing the managed package install roots.||
|`resolvePackageManagerChannelInstallRoot`|fn|pub|755-768|Resolves the installation package root owned by one `--upgrade` channel target source.|REQ-484, REQ-504, REQ-613|
|`defaultRepairPackageManagerLauncher`|fn|priv|777-783|Repairs the deployed agent-bin `pi-usereq` launcher after one successful upgrade child.|REQ-504, REQ-505, REQ-506, REQ-507|
|`readPackageManagerPackageRootVersion`|fn|priv|793-805|Reads the version field of one installation-owned package manifest.|REQ-484|
|`resolveInstalledPackageManagerSource`|fn|pub|816-838|Identifies the package source of the executing pi-usereq installation.|REQ-609, REQ-610, REQ-611, REQ-612|
|`buildPackageManagerRemoveCommand`|fn|pub|848-850|Builds the pi CLI package-removal command for one identified source.|REQ-614|
|`buildPackageManagerInstallCommand`|fn|pub|860-862|Builds the pi CLI package-installation command for one target source.|REQ-482, REQ-617, REQ-641, REQ-644, REQ-645|
|`resolvePackageManagerUpgradeSource`|fn|pub|873-883|Resolves the pi package source targeted by one `--upgrade` channel.|REQ-613|
|`requiresPackageManagerSourceSwitch`|fn|pub|894-900|Tests whether one upgrade run must remove the installed package before installing the target source.|REQ-614, REQ-615|
|`switchPackageManagerSource`|fn|priv|912-928|Removes the identified installed package and installs the target source.|REQ-614, REQ-616, REQ-617|
|`runPackageManagerChildCommand`|fn|priv|938-940|Runs one package-manager command as a child process with inherited stdio.||
|`reportSpawnFailure`|fn|priv|944-948|||
|`PACKAGE_MANAGER_PI_SETTINGS_FILE_NAME`|const|pub|966|||
|`PACKAGE_MANAGER_EXTENSION_CHANGELOG_VERSIONS_FIELD`|const|pub|969|||
|`PackageManagerChangelogScope`|type|pub|972|||
|`PackageManagerChangelogMigrationResult`|iface|pub|975-982|||
|`PackageManagerChangelogMigrationDeps`|iface|pub|985-994|||
|`parsePackageManagerGitSourceIdentity`|fn|pub|1004-1022|Parses one pi package git source token into its repository identity plus optional ref.|REQ-745|
|`buildPackageManagerExtensionChangelogKey`|fn|pub|1033-1035|Composes the pi CLI extension-changelog settings key for one package source and scope.|REQ-744, REQ-747|
|`parseExtensionChangelogKeyCandidate`|fn|priv|1044-1058|Parses one pi CLI extension-changelog settings key into its source and scope record.||
|`defaultReadPackageManagerSettingsFile`|fn|priv|1061-1067|||
|`defaultWritePackageManagerSettingsFile`|fn|priv|1070-1072|||
|`migratePackageManagerExtensionChangelogVersion`|fn|pub|1082-1086|Best-effort migrates the pi CLI recorded extension-changelog version onto the new develop-channel tag-pinned key.|REQ-744, REQ-745, REQ-746, REQ-747, DES-045|
|`buildPackageManagerChangelogMigrationDeps`|fn|priv|1154-1163|||
|`runPackageManagerVersionCommand`|fn|pub|1174-1176|Handles `--ver`/`--version`: dual online probe plus three-line aligned version report.|REQ-473, REQ-475, REQ-476, REQ-502, REQ-529|
|`defaultResolveUpgradedPackageManagerVersion`|fn|priv|1202-1206|Reads the post-upgrade installed version through the pi-managed-first rule.|REQ-484, REQ-487, REQ-647|
|`resolveUpdatedPackageManagerVersion`|fn|priv|1217-1230|Resolves the updated package version reported by the upgrade summary.|REQ-484|
|`reportPackageManagerUpgradeCompletion`|fn|priv|1241-1258|Reports one successful upgrade child through the completion summary and unchanged-version warning.|REQ-484, REQ-531|
|`isPackageManagerUpgradeNecessary`|fn|priv|1267-1269|Decides whether the default-channel `--upgrade` flow must proceed after the pre-upgrade probe.||
|`runPackageManagerUpgradeCommand`|fn|pub|1280-1282|Handles `--upgrade`: installed-source identification, optional source-switch removal plus installation, force mode, pi-CLI package reinst...|REQ-480, REQ-481, REQ-482, REQ-484, REQ-485, REQ-504, REQ-526, REQ-527, REQ-528, REQ-531, REQ-613, REQ-614, REQ-615, REQ-616, REQ-617, REQ-618, REQ-639, REQ-640, REQ-641, REQ-644, REQ-645, REQ-646, REQ-744, REQ-745, REQ-746, REQ-747, REQ-748, DES-026, DES-037, DES-045|
|`runPackageManagerUninstallCommand`|fn|pub|1366-1372|Handles `--uninstall`: removes the globally installed package plus the deployed agent-bin and user-home bin launcher links.|REQ-486, REQ-508, REQ-509, REQ-521, REQ-522, REQ-523, DES-031|
|`PackageManagerHelpSectionRow`|iface|priv|1375-1380|||
|`PackageManagerHelpRow`|iface|priv|1383-1386|||
|`PackageManagerHelpSection`|iface|priv|1393-1398|Describes one `--help` screen section holding a heading plus its ordered help rows.|REQ-512, REQ-513, PRJ-002, PRJ-010|
|`PACKAGE_MANAGER_ANALYSIS_HELP_ROWS`|const|priv|1401|||
|`PACKAGE_MANAGER_CONFIG_HELP_ROWS`|const|priv|1453|||
|`PACKAGE_MANAGER_OPTION_HELP_ROWS`|const|priv|1485|||
|`PACKAGE_MANAGER_HELP_ROWS`|const|priv|1501|||
|`PACKAGE_MANAGER_HELP_SECTIONS`|const|priv|1536|Describes the ordered sections composing the full `--help` screen.|REQ-512, REQ-513, PRJ-002, PRJ-010|
|`PACKAGE_MANAGER_HELP_TOKEN_WIDTH`|const|priv|1544|||
|`formatPackageManagerHelpRow`|fn|priv|1556-1558|Formats one help row as an indented `<token> - <description>` line.||
|`buildPackageManagerHelpScreen`|fn|pub|1568-1583|Builds the full `--help` screen for one installed version.|REQ-512, REQ-513, REQ-515|
|`buildPackageManagerHelpTopicText`|fn|pub|1593-1597|Builds the single-row help text for one management topic token.|REQ-514|
|`runPackageManagerHelpCommand`|fn|pub|1608-1610|Handles `--help`: full help screen or single management topic row.|REQ-512, REQ-513, REQ-514|
|`runPackageManagerManagementCommand`|fn|pub|1629-1632|Dispatches one management command to its handler.||

## `src/core/path-context.ts` (TypeScript, 558L, 31 symbols)
> Derives shared runtime path contracts for prompts, tools, and configuration flows.
> Imports: `node:fs`, `node:os`, `node:path`, `node:url`, `./config.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PROJECT_CONFIG_FILENAME`|const|pub|18|Defines the project-local configuration file name.|CTN-001, REQ-030|
|`GLOBAL_CONFIG_RELATIVE_PATH`|const|pub|25|Defines the home-relative global configuration file path.|CTN-018|
|`RESOURCE_ROOT_DIRNAME`|const|pub|31|Defines the bundled resources directory name under the installation path.||
|`InstallationPackageMetadata`|iface|pub|37-40|Describes the installation package metadata used by runtime status rendering.||
|`DEFAULT_INSTALLATION_PACKAGE_METADATA`|const|priv|46|Defines the fallback installation package metadata used when `package.json` is unavailable.||
|`RuntimePathState`|iface|pub|61-69|Stores the mutable runtime path state shared across extension callbacks.||
|`RuntimePathContext`|iface|pub|75-88|Describes the absolute runtime path context shared across extension components.||
|`RuntimePathFacts`|iface|pub|94-115|Describes the prompt/tool-facing runtime paths rendered for display.||
|`getInstallationPath`|fn|pub|130-132|Resolves the installed extension root that owns `index.ts` and bundled resources.||
|`getInstallationPackageMetadata`|fn|pub|139-144|Resolves the installation-owned extension package metadata.||
|`readInstallationPackageMetadataFromDisk`|fn|priv|151-174|Reads the installation-owned package manifest from disk.||
|`refreshInstallationPackageMetadata`|fn|pub|182-185|Re-reads the installation-owned extension package metadata bypassing the process cache.|REQ-484|
|`normalizePathSlashes`|fn|pub|193-195|Formats one path with slash separators.||
|`trimTrailingSeparatorsPreserveRoot`|fn|priv|203-217|Removes trailing separators while preserving a filesystem root.||
|`normalizeAbsolutePathContract`|fn|pub|225-227|Normalizes one absolute path contract value.||
|`normalizeRelativeDirContract`|fn|pub|235-240|Normalizes one relative-directory contract value.||
|`getProjectConfigPath`|fn|pub|249-251|Computes the absolute project-local config path under one project base.|CTN-001, REQ-030|
|`getGlobalConfigPath`|fn|pub|259-261|Computes the absolute global config path for the current user.|CTN-018, REQ-317|
|`isSameOrAncestorPath`|fn|pub|270-284|Tests whether one path is identical to or an ancestor of another path.||
|`deriveStaticRuntimePathState`|fn|priv|293-318|Derives repository-relative runtime state from one base path and optional git path.||
|`bootstrapRuntimePathState`|fn|pub|327-329|Bootstraps the shared runtime path state for one extension session or command preflight.||
|`ensureRuntimePathState`|fn|pub|347-353|Ensures the shared runtime path state has at least fallback base and context values.||
|`getRuntimeBasePath`|fn|pub|361-366|Returns the current static base path.||
|`getRuntimeContextPath`|fn|pub|374-379|Returns the current dynamic context path.||
|`setRuntimeGitPath`|fn|pub|387-394|Stores the derived git-root facts in the shared runtime path state.||
|`setRuntimeContextPath`|fn|pub|402-404|Stores the current dynamic context path.||
|`setRuntimeWorktreePathState`|fn|pub|412-422|Stores the current worktree directory and path facts.||
|`getRuntimePathState`|fn|pub|429-440|Returns a snapshot of the shared runtime path state.||
|`formatRuntimePathForDisplay`|fn|pub|448-461|Formats one absolute path relative to the user home using `~` when possible.||
|`buildRuntimePathContext`|fn|pub|473-482|Builds the absolute runtime path context for one base path, context path, and configuration.|CTN-001, REQ-030|
|`buildRuntimePathFacts`|fn|pub|533-558|Converts the absolute runtime path context into prompt/tool-facing path facts.||

## `src/core/pi-host-version.ts` (TypeScript, 204L, 12 symbols)
> Probes the installed pi CLI host version for extension compatibility reporting.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`MINIMUM_SUPPORTED_PI_HOST_VERSION`|const|pub|12|Declares the minimum pi CLI host version supported by the extension.|REQ-457, REQ-458|
|`PiHostVersionProbeState`|iface|pub|18-29|Describes the process-scoped pi CLI host version probe state.||
|`ProcessScopedPiHostVersionStore`|iface|priv|35-37|Describes the process-scoped pi host version store persisted across extension rebinds.||
|`getProcessScopedPiHostVersionStore`|fn|priv|44-63|Returns the process-scoped pi host version probe store.||
|`parsePiHostSemanticVersion`|fn|priv|71-87|Parses one version string into its leading numeric semantic triple.||
|`comparePiHostVersions`|fn|pub|96-108|Compares two version strings using numeric semantic-triple ordering.||
|`resolvePiHostVersionFromModule`|fn|pub|116-122|Extracts the pi CLI host version from one resolved pi-coding-agent module namespace.||
|`loadPiHostVersionModule`|fn|priv|129-131|Loads the pi CLI host module namespace for version probing.||
|`getPiHostVersionProbeState`|fn|pub|138-141|Returns a snapshot of the current pi host version probe state.||
|`schedulePiHostVersionProbe`|fn|pub|149-166|Schedules the once-per-process pi CLI host version probe.|REQ-456|
|`buildPiHostVersionWarningMessage`|fn|pub|174-179|Builds the deterministic pi CLI host compatibility warning message.||
|`consumePiHostVersionWarningForSessionStart`|fn|pub|187-204|Consumes the below-minimum pi CLI host version warning for one `session_start`.|REQ-457, REQ-458|

## `src/core/pi-notify.ts` (TypeScript, 982L, 60 symbols)
> Implements pi-usereq command-notify, sound, and Pushover prompt-end helpers.
> Imports: `node:os`, `node:path`, `node:child_process`, `node:https`, `@earendil-works/pi-coding-agent`, `./path-context.js`, `./config.js`, `./agent-final-output.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PI_NOTIFY_SOUND_LEVELS`|const|pub|20|Enumerates supported sound levels.||
|`PiNotifySoundLevel`|type|pub|26|Represents one supported sound level.||
|`PI_NOTIFY_OUTCOMES`|const|pub|32|Enumerates supported prompt-end outcomes.||
|`PiNotifyOutcome`|type|pub|38|Represents one supported prompt-end outcome.||
|`DEFAULT_PI_NOTIFY_SOUND_TOGGLE_SHORTCUT`|const|pub|45|Defines the default sound toggle shortcut.|REQ-134|
|`DEFAULT_PI_NOTIFY_CMD`|const|pub|52|Defines the default command-notify shell command.|REQ-175|
|`DEFAULT_PI_NOTIFY_SOUND_LOW_CMD`|const|pub|59|Defines the default low-volume sound command.|REQ-133|
|`DEFAULT_PI_NOTIFY_SOUND_MID_CMD`|const|pub|66|Defines the default mid-volume sound command.|REQ-133|
|`DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD`|const|pub|73|Defines the default high-volume sound command.|REQ-133|
|`DEFAULT_PI_NOTIFY_PUSHOVER_TITLE`|const|pub|80|Defines the default Pushover title template.|REQ-185|
|`DEFAULT_PI_NOTIFY_PUSHOVER_TEXT`|const|pub|87|Defines the default Pushover text template.|REQ-185, REQ-450|
|`PI_NOTIFY_PUSHOVER_MESSAGE_LIMIT`|const|pub|94|Defines the Pushover Message API `message` field limit in characters.|REQ-445|
|`PI_NOTIFY_PUSHOVER_TITLE_LIMIT`|const|pub|101|Defines the Pushover Message API `title` field limit in characters.|REQ-453|
|`PI_NOTIFY_PUSHOVER_TRUNCATION_MARKER`|const|priv|108|Defines the deterministic head-truncation marker for over-limit Pushover field values.|REQ-445, REQ-453|
|`PI_NOTIFY_PUSHOVER_PRIORITIES`|const|pub|114|Enumerates supported Pushover priorities.||
|`PiNotifyPushoverPriority`|type|pub|120|Represents one supported Pushover priority value.||
|`PiNotifyEventRequest`|iface|pub|126-133|Describes one prompt-end request used for command-notify and Pushover substitution.||
|`PiNotifyConfigFields`|type|pub|139|Describes the configuration fields consumed by pi-notify helpers.||
|`PiNotifySpawn`|type|priv|169|Describes the shell-spawn callback used by prompt-end command dispatch.||
|`normalizePiNotifySoundLevel`|fn|pub|190-194|Normalizes one persisted sound level.|REQ-131|
|`normalizePiNotifyShortcut`|fn|pub|203-207|Normalizes one persisted sound toggle shortcut.|REQ-134|
|`normalizePiNotifyCommand`|fn|pub|217-219|Normalizes one persisted shell-command string.|REQ-133, REQ-175|
|`normalizePiNotifyTemplateValue`|fn|pub|229-231|Normalizes one persisted template string.|REQ-185, REQ-235|
|`formatPiNotifyControlSequenceText`|fn|pub|240-274|Formats control characters for single-line menu rendering.|REQ-235|
|`parsePiNotifyControlSequenceText`|fn|pub|283-328|Decodes supported escaped control sequences from one menu input string.|REQ-235|
|`hasPiNotifyPushoverCredentials`|fn|pub|337-342|Tests whether both persisted Pushover credentials are non-empty.|REQ-168, REQ-234|
|`normalizePiNotifyPushoverCredential`|fn|pub|351-353|Normalizes one persisted Pushover credential string.|REQ-163|
|`normalizePiNotifyPushoverPriority`|fn|pub|362-364|Normalizes one persisted Pushover priority value.|REQ-172|
|`formatPiNotifyStatus`|fn|pub|373-375|Formats the global command-notify flag for UI value rendering.|REQ-196|
|`formatPiNotifyPushoverStatus`|fn|pub|384-386|Formats the global Pushover flag for UI value rendering.|REQ-163|
|`cyclePiNotifySoundLevel`|fn|pub|395-401|Cycles one sound level through the canonical shortcut order.|REQ-286|
|`isPiNotifyOutcomeEnabled`|fn|priv|412-426|Tests whether one outcome-specific toggle is enabled.||
|`hasAgentEndStopReason`|fn|priv|435-445|Detects whether one agent-end payload contains the requested stop reason.||
|`classifyPiNotifyOutcome`|fn|pub|453-461|Classifies one agent-end payload into the canonical pi-notify outcome.||
|`formatPiNotifyDuration`|fn|priv|470-475|Formats one prompt-end duration for runtime placeholders.|REQ-187|
|`formatPiNotifyBasePath`|fn|priv|484-495|Formats one runtime base path for placeholder substitution.|REQ-187|
|`formatPiNotifyResult`|fn|priv|504-513|Formats one prompt-end outcome for `%%RESULT%%` substitution.|REQ-169, REQ-186, REQ-199|
|`resolvePiNotifyAgentOutput`|fn|priv|523-533|Resolves the notification-channel agent-output value for one prompt-end request.|REQ-469, REQ-470, REQ-471, REQ-472|
|`buildPiNotifyRuntimeTemplateValues`|fn|priv|543-556|Builds the raw runtime placeholder map for one prompt-end request.|REQ-169, REQ-186, REQ-443, REQ-444, REQ-469, REQ-470, REQ-471, REQ-472|
|`quotePiNotifyInstallPath`|fn|priv|564-586|Quotes one installation path for shell substitution.||
|`escapePiNotifyShellTemplateValue`|fn|priv|577-586|Escapes one placeholder value for double-quoted shell insertion.||
|`substitutePiNotifyInstallPath`|fn|pub|596-601|Substitutes `%%INSTALLATION_PATH%%` inside one shell command.|REQ-169|
|`substitutePiNotifyShellTemplate`|fn|priv|613-625|Substitutes runtime placeholders inside one shell-command template.|REQ-169, REQ-199, REQ-443, REQ-444|
|`substitutePiNotifyTextTemplate`|fn|priv|636-647|Substitutes runtime placeholders inside one text template.|REQ-186, REQ-187, REQ-199, REQ-443, REQ-444, REQ-469, REQ-470, REQ-471, REQ-472|
|`runPiNotifyShellCommand`|fn|priv|655-666|Executes one detached shell command without waiting for completion.||
|`shouldRunPiNotifyCommand`|fn|priv|677-690|Determines whether one prompt-end outcome should trigger command-notify.|REQ-174, REQ-176|
|`runPiNotifyCommand`|fn|priv|701-714|Executes the configured command-notify shell command.|REQ-169, REQ-175, REQ-176, REQ-199|
|`resolvePiNotifySoundCommand`|fn|priv|723-735|Resolves the configured command for one non-`none` sound level.||
|`shouldRunPiNotifySound`|fn|priv|745-756|Determines whether one prompt-end outcome should trigger sound-command execution.|REQ-178|
|`runPiNotifySoundCommand`|fn|pub|766-773|Executes the configured sound command on an external shell.|REQ-132, REQ-133|
|`shouldRunPiNotifyPushover`|fn|priv|784-798|Determines whether one prompt-end outcome should trigger Pushover delivery.|REQ-166, REQ-168, REQ-184|
|`buildPiNotifyPushoverTitle`|fn|priv|809-822|Builds the Pushover notification title for one prompt-end request.|REQ-185, REQ-186, REQ-187, REQ-199, REQ-453, REQ-469, REQ-470, REQ-471, REQ-472|
|`truncatePiNotifyPushoverText`|fn|priv|832-838|Head-truncates one substituted Pushover field value to one Pushover Message API limit.|REQ-445, REQ-453|
|`buildPiNotifyPushoverBody`|fn|priv|849-863|Builds the Pushover message body for one prompt-end request.|REQ-185, REQ-186, REQ-187, REQ-199, REQ-443, REQ-444, REQ-445, REQ-450, REQ-469, REQ-470, REQ-471, REQ-472|
|`buildPiNotifyPushoverPayload`|fn|priv|874-886|Builds the Pushover API payload for one prompt-end request.|REQ-167, REQ-172, REQ-185, REQ-186, REQ-199, REQ-443, REQ-444, REQ-445, REQ-453, REQ-454, REQ-455, REQ-469, REQ-471|
|`runPiNotifyPushoverRequest`|fn|priv|897-916|Dispatches one native HTTPS request to the Pushover Message API.|REQ-167, REQ-199|
|`setPiNotifyHttpsRequestForTests`|fn|pub|924-926|Replaces the native HTTPS request function used for Pushover delivery in deterministic tests.||
|`setPiNotifySpawnForTests`|fn|pub|934-936|Replaces the shell-spawn function used for notify and sound commands in deterministic tests.||
|`runPiNotifyEffects`|fn|pub|947-953|Dispatches prompt-end notify, sound, and Pushover effects for one agent-end payload.|REQ-131, REQ-132, REQ-133, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-176, REQ-178, REQ-184, REQ-185, REQ-186, REQ-187, REQ-199, REQ-443, REQ-444, REQ-445, REQ-453, REQ-469, REQ-470, REQ-471, REQ-472|
|`runPiNotifyEffectsForOutcome`|fn|pub|964-982|Dispatches prompt-end notify, sound, and Pushover effects for one explicit prompt-end outcome.|REQ-131, REQ-132, REQ-133, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-176, REQ-178, REQ-184, REQ-185, REQ-186, REQ-187, REQ-199, REQ-443, REQ-444, REQ-445, REQ-450, REQ-453, REQ-469, REQ-470, REQ-471, REQ-472|

## `src/core/pi-usereq-tools.ts` (TypeScript, 295L, 19 symbols)
> Declares the configurable pi-usereq active-tool inventory.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PI_USEREQ_CUSTOM_TOOL_NAMES`|const|pub|11|Enumerates extension-owned tools configurable through `enabled-tools`.||
|`PI_USEREQ_EMBEDDED_TOOL_NAMES`|const|pub|36|Enumerates supported embedded pi CLI tools configurable through `enabled-tools`.|REQ-063|
|`PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES`|const|pub|54|Enumerates embedded pi CLI tools enabled by default.|REQ-064, REQ-742, REQ-841|
|`PI_USEREQ_STARTUP_TOOL_NAMES`|const|pub|70|Enumerates every configurable active-tool name.||
|`PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES`|const|pub|80|Enumerates the default enabled-tool configuration.|REQ-064, REQ-742|
|`PI_USEREQ_DEFAULT_ENABLED_TOOL_SET`|const|pub|90|Provides O(1) membership checks for default-enabled configurable tools.|REQ-064|
|`PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS`|const|pub|99|Enumerates the legacy shipped default-enabled tool selections recognized by upgrade adoption.|REQ-978|
|`buildLegacyToolSelectionKey`|fn|priv|176-178|Builds the order-insensitive recognition key of one raw `enabled-tools` array.||
|`PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTION_KEYS`|const|priv|185|Provides O(1) membership checks for recognized legacy shipped default-enabled selections.|REQ-978|
|`PiUsereqCustomToolName`|type|pub|193|Represents one valid extension-owned configurable tool identifier.||
|`PiUsereqEmbeddedToolName`|type|pub|199|Represents one valid embedded configurable tool identifier.||
|`PiUsereqStartupToolName`|type|pub|205|Represents one valid configurable active-tool identifier.||
|`PI_USEREQ_CUSTOM_TOOL_SET`|const|pub|211|Provides O(1) membership checks for extension-owned configurable tools.||
|`PI_USEREQ_EMBEDDED_TOOL_SET`|const|pub|217|Provides O(1) membership checks for embedded configurable tools.||
|`PI_USEREQ_STARTUP_TOOL_SET`|const|pub|223|Provides O(1) membership checks for all configurable active tools.||
|`isPiUsereqEmbeddedToolName`|fn|pub|231-233|Tests whether one tool name belongs to the supported embedded-tool subset.||
|`normalizeEnabledPiUsereqTools`|fn|pub|243-253|Normalizes a user-configured active-tool list.|REQ-064, REQ-742, REQ-978, REQ-979|
|`buildPiUsereqStartupToolSortKey`|fn|priv|262-270|Builds the menu-order partition key for one configurable tool name.|REQ-007, REQ-231, REQ-232|
|`comparePiUsereqStartupToolNames`|fn|pub|280-295|Compares two configurable tool names using the documented menu order.|REQ-007, REQ-231, REQ-232|

## `src/core/prompt-closure-decisions.ts` (TypeScript, 574L, 28 symbols)
> Computes pure, side-effect-free decision plans for prompt-orchestration closure.
> Imports: `./agent-final-output.js`, `./pi-notify.js`, `./prompt-command-runtime.js`, `./prompt-command-state.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS`|const|pub|21|Maximum number of automatic JSON-repair follow-up turns permitted per prompt run.|REQ-974|
|`AgentEndRoutingInput`|iface|pub|27-33|Describes the pure inputs required to route one `agent_end` lifecycle event.||
|`AgentEndRoutingDecision`|iface|pub|39-44|Describes the immediate notification and prompt-closure routing decision for one `agent_end` event.||
|`PromptJsonRepairEligibilityInput`|iface|pub|50-56|Describes the inputs required to check automatic JSON-repair follow-up eligibility.||
|`AgentEndClosureAction`|type|pub|62|Describes the post-repair action to perform for an owned prompt run at `agent_end`.||
|`AgentEndClosureActionInput`|iface|pub|71-77|Describes the inputs required to resolve the post-repair `agent_end` closure action.||
|`AgentEndClosureActionDecision`|iface|pub|83-86|Describes the resolved `agent_end` closure action plus matched-success debug flag.||
|`AgentSettledRoutingInput`|iface|pub|92-97|Describes the inputs required to route one `agent_settled` lifecycle event.||
|`AgentSettledRoutingDecision`|type|pub|103|Describes the routing decision computed for one `agent_settled` event.||
|`PromptOrchestrationFinalizationInput`|iface|pub|121-125|Describes the inputs required to plan prompt orchestration finalization branching.||
|`PromptOrchestrationFinalizationBranch`|type|pub|131|Describes the selected finalization execution branch for one terminal prompt candidate.||
|`PromptOrchestrationFinalizationPlan`|iface|pub|158-164|Describes the complete pre-branch cleanup and branching plan for `finalizePromptOrchestration(...)`.||
|`NonWorktreePostRestoreInput`|iface|pub|170-173|Describes the inputs required to plan post-restore terminal effects for a non-worktree run.||
|`NonWorktreePostRestorePlan`|iface|pub|179-186|Describes the post-restore state transition and notification plan for a non-worktree run.||
|`MatchedSuccessFinalizationOutcome`|iface|pub|192-200|Describes the pure outcome facts returned by worktree matched-success finalization.||
|`MatchedSuccessPreTransitionNotification`|type|pub|206|Describes one notification emitted before pending-state clearing and error parking on matched-success closure failure.||
|`MatchedSuccessPostTransitionNotification`|iface|pub|222-226|Describes one notification emitted after transitioning a matched-success run to `done`.||
|`MatchedSuccessFinalizationPlan`|iface|pub|232-240|Describes the complete pure effect plan derived from one matched-success worktree finalization outcome.||
|`buildPromptTerminalCandidate`|fn|pub|253-277|Builds the terminal candidate of one ended prompt run from its classified outcome and inspected final output.|REQ-584, REQ-586, REQ-587, REQ-588, REQ-882|
|`resolveSettledPromptOutcome`|fn|pub|287-296|Resolves the terminal outcome of a settled orchestration from the recorded candidate and the `agent_settled` payload.|REQ-884|
|`buildJsonRepairFollowUpMessage`|fn|pub|305-311|Builds the single-turn follow-up prompt instructing the model to re-emit a valid final-output JSON object.|REQ-974|
|`isPromptJsonRepairEligible`|fn|pub|320-325|Evaluates whether an owned `agent_end` run is eligible to dispatch a bounded JSON-repair follow-up turn.|REQ-974|
|`planAgentEndRouting`|fn|pub|334-349|Computes the immediate notification and prompt-closure routing decision for one `agent_end` event.|REQ-461, REQ-462, REQ-464, REQ-465, REQ-881, REQ-883, REQ-948, REQ-949, REQ-951|
|`resolveAgentEndClosureAction`|fn|pub|358-380|Resolves the post-repair `agent_end` closure action for an owned prompt run.|REQ-463, REQ-464, REQ-465, REQ-881, REQ-882, REQ-974|
|`planAgentSettledRouting`|fn|pub|389-419|Computes the routing decision for one `agent_settled` lifecycle event.|REQ-279, REQ-463, REQ-881, REQ-882, REQ-883, REQ-884, REQ-948, REQ-949, REQ-951|
|`planPromptOrchestrationFinalization`|fn|pub|428-472|Computes the pre-branch publication, cleanup, and branching plan for `finalizePromptOrchestration(...)`.|REQ-208, REQ-209, REQ-227, REQ-228, REQ-229, REQ-230, REQ-354, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-656, REQ-681, REQ-712, REQ-796|
|`planNonWorktreePostRestore`|fn|pub|481-503|Computes the post-restore state transition and notification plan for a non-worktree prompt run.|REQ-228, REQ-229, REQ-230, REQ-712, REQ-719|
|`planMatchedSuccessFinalization`|fn|pub|512-574|Classifies one matched-success worktree finalization outcome into its pure state-transition and notification plan.|REQ-208, REQ-209, REQ-228, REQ-229, REQ-230, REQ-291, REQ-292, REQ-354, REQ-355, REQ-665, REQ-666, REQ-667, REQ-668, REQ-712, REQ-718, REQ-719|

## `src/core/prompt-command-args.ts` (TypeScript, 254L, 12 symbols)
> Resolves the user-request text of prompt commands, including `@` file-reference loading.
> Satisfies: DES-047, REQ-781, REQ-782, REQ-783, REQ-784, REQ-785, REQ-786, REQ-787, REQ-788, REQ-789, REQ-790, REQ-791, REQ-793
> Imports: `node:fs`, `node:os`, `node:path`, `./errors.js`, `./prompt-command-catalog.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PROMPT_COMMAND_FILE_REQUEST_NAMES`|const|pub|19|Lists the bundled prompt command names that resolve file-based user requests.|REQ-781, REQ-793|
|`PROMPT_COMMAND_EMPTY_REQUEST_PLACEHOLDER`|const|pub|37|Stores the fixed `%%ARGS%%` replacement for empty prompt-command input.|REQ-782|
|`USER_REQUEST_BINARY_SAMPLE_SIZE`|const|priv|45|Defines the byte length of the leading sample used for textual-content verification.|REQ-789|
|`PromptCommandUserRequestSource`|type|pub|52|Represents the resolved source kind of one prompt-command user request.|REQ-781, REQ-782, REQ-783, REQ-793|
|`PromptCommandUserRequest`|iface|pub|59-77|Represents one resolved prompt-command user request.|REQ-782, REQ-783, REQ-790, REQ-792|
|`isPromptCommandFileRequestName`|fn|pub|86-88|Reports whether one prompt command resolves file-based user requests.|REQ-781, REQ-793|
|`unescapeUserRequestPath`|fn|priv|97-99|Unescapes every `\X` backslash escape sequence into the literal character `X`.|REQ-784|
|`parsePromptCommandFileSpec`|fn|pub|109-148|Extracts the referenced file path from the input text following the `@` marker.|REQ-784, REQ-785, REQ-786|
|`expandPromptCommandHomePath`|fn|pub|158-166|Expands a leading tilde in a user-request file path against the runtime home directory.|REQ-787|
|`loadTextualUserRequestFile`|fn|priv|177-210|Loads one user-request file after existence, regular-file, and textual-content verification.|REQ-788, REQ-789, REQ-790, REQ-791|
|`ResolvePromptCommandUserRequestOptions`|iface|pub|226-229|Resolves the effective user-request text of one prompt command from raw command input.|REQ-781, REQ-782, REQ-783, REQ-784, REQ-785, REQ-786, REQ-787, REQ-788, REQ-789, REQ-790, REQ-791, REQ-793, REQ-663|
|`resolvePromptCommandUserRequest`|fn|pub|231-254|||

## `src/core/prompt-command-catalog.ts` (TypeScript, 100L, 8 symbols)
> Declares the canonical bundled prompt-backed `req-*` command inventory.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PROMPT_COMMAND_NAMES`|const|pub|11|Lists bundled prompt-backed command names handled by the extension.||
|`PromptCommandName`|type|pub|32|Narrows prompt-command identifiers to the bundled command set.||
|`formatPromptCommandName`|fn|pub|40-44|Formats one bundled prompt-command identifier as its slash-command name.||
|`UI_SPECIALIZED_COMMAND_NAMES`|const|pub|51|Lists all specialized non-prompt UI slash commands registered by the extension.|REQ-655, REQ-780|
|`UI_SLASH_COMMAND_NAMES`|const|pub|65|Lists every UI slash command registered by pi-usereq.|REQ-655, REQ-780|
|`MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES`|const|pub|75|Lists specialized non-prompt commands permitted in model-suggested `next_commands`.|REQ-655, REQ-780, REQ-973|
|`FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES`|const|pub|85|Lists UI slash commands strictly forbidden as model-suggested `next_commands`.|REQ-655, REQ-780|
|`MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES`|const|pub|97|Lists every pi-usereq slash command permitted in model-suggested `next_commands`.|REQ-655, REQ-678, REQ-726, REQ-780|

## `src/core/prompt-command-runtime.ts` (TypeScript, 3179L, 93 symbols)
> Implements bundled prompt-command preflight and worktree orchestration.
> Imports: `node:crypto`, `node:fs`, `node:path`, `node:child_process`, `./errors.js`, `./context-file-size.js`, `./agent-final-output.js`, `./pi-notify.js`, `./config.js`, `./debug-runtime.js`, `./prompt-command-catalog.js`, `./path-context.js`, `@earendil-works/pi-coding-agent`, `./runtime-project-paths.js`, `./prompt-command-state.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PromptRequiredDocSpec`|iface|pub|51-54|Describes one canonical required-document probe.||
|`PromptCommandExecutionPlan`|iface|pub|60-81|Describes one prompt-command execution plan tracked across lifecycle hooks.||
|`PromptCommandModelSelection`|iface|pub|88-91|Describes one serializable model-selection fact captured at prompt-command preflight.|REQ-366, CTN-022|
|`PromptCommandModelSelectionSurface`|iface|pub|98-104|Describes the loosely-typed runtime surface required to re-apply one captured selection.|REQ-367, REQ-370, REQ-371|
|`PromptCommandModelSelectionReapplyOptions`|iface|pub|110-115|Describes the re-apply request consumed by `reapplyPromptCommandSessionSelection`.||
|`PromptCommandModelSelectionReapplyResult`|iface|pub|122-127|Describes the deterministic outcome facts of one guarded selection re-application.|REQ-370, REQ-372|
|`reapplyPromptCommandSessionSelection`|fn|pub|136-199|Re-applies one captured model selection onto the active post-switch session.|REQ-366, REQ-367, REQ-368, REQ-369, REQ-370, REQ-371, REQ-372, DES-021|
|`PromptCommandPostCreateHookContext`|iface|priv|205-210|Describes one post-create test hook payload for prompt-command worktrees.||
|`PromptCommandPostCreateHook`|type|priv|216|Represents one synchronous test hook invoked after prompt worktree creation.||
|`PromptCommandDebugOptions`|iface|priv|222-225|Describes optional debug logging context for prompt orchestration helpers.||
|`PromptCommandSessionMessageOptions`|iface|priv|231-233|Describes prompt-delivery options supported by replacement-session callbacks.||
|`PromptCommandSessionSwitchOptions`|iface|priv|239-241|Describes the replacement-session callback options accepted by session switching.||
|`PromptCommandActiveContext`|iface|priv|247-252|Describes the minimal session-bound surface available after session replacement.||
|`PromptCommandSessionEntry`|iface|priv|258-263|Describes one serializable session entry copied into a materialized execution-session file.||
|`PromptCommandSessionContext`|iface|priv|269-281|Describes the minimal command-context session surface used by prompt orchestration.||
|`PromptCommandContextError`|iface|priv|287-289|Describes one error object enriched with a replacement-session context.||
|`isUsablePromptSessionFile`|fn|priv|304-322|Tests whether the current session file remains reusable for prompt-command bootstrap.||
|`resolvePromptSessionFile`|fn|priv|332-342|Resolves the session file path used as the origin for prompt-command session switching.||
|`writePromptExecutionSessionSnapshot`|fn|priv|357-383|Writes one execution-session snapshot file with the target worktree cwd.|REQ-271, REQ-940|
|`createPromptExecutionSessionFile`|fn|priv|396-419|Creates the persisted session file used for worktree-backed prompt execution.|REQ-271|
|`getPromptSessionCwd`|fn|priv|427-435|Reads the current active session cwd from a prompt-command context.||
|`getPromptSessionFile`|fn|priv|443-451|Reads the current active session file from a prompt-command context.||
|`getPromptContextCwd`|fn|priv|459-465|Reads the current context cwd from a prompt-command context.||
|`resolvePromptCommandSwitchContext`|fn|priv|475-490|Resolves the best available command-capable context for prompt session switching.|REQ-272, REQ-276|
|`syncPromptCommandProcessCwd`|fn|priv|501-521|Aligns the host process cwd to one expected prompt-orchestration path.|REQ-257, REQ-272|
|`readPromptSessionFileHeader`|fn|priv|529-551|Parses the persisted header record of one session file.||
|`readPromptSessionFileCwd`|fn|priv|559-562|Reads the persisted working directory recorded in one prompt-command session file header.||
|`readPromptSessionParentSessionFile`|fn|priv|571-574|Reads the persisted `parentSession` link from one session file header.|REQ-829|
|`readPromptSessionJsonLines`|fn|priv|583-630|Reads one persisted session file as ordered parsed JSONL records.||
|`preservePromptCommandExecutionTranscript`|fn|pub|641-738|Copies successful execution-session transcript records into the restored base session file.|REQ-208, REQ-940|
|`verifyPromptCommandSessionTarget`|fn|priv|751-795|Verifies that the active session file and cwd surfaces match one expected prompt-orchestration target.|REQ-257, REQ-272|
|`verifyPromptCommandClosureArtifacts`|fn|priv|806-879|Verifies persisted prompt execution artifacts before successful closure merge.|REQ-208, REQ-219, REQ-258, REQ-282, REQ-959|
|`switchPromptCommandSession`|fn|pub|890-919|Switches the active prompt session to one persisted session file when required.|REQ-068, REQ-271, REQ-272|
|`isPromptCommandStaleContextError`|fn|priv|928-931|Detects the documented stale-extension-context runtime error during prompt-command session switching.|REQ-280|
|`attachPromptCommandErrorContext`|fn|priv|940-948|Attaches the last valid prompt-command context to one thrown error.||
|`getPromptCommandErrorContext`|fn|pub|956-962|Reads an attached prompt-command context from one thrown error.||
|`PROMPT_REQUIRED_DOCS`|const|priv|969|Defines the canonical doc-validation matrix for bundled prompt commands.|REQ-201, REQ-202|
|`runCapture`|fn|priv|1035-1040|Executes one git subprocess synchronously and captures UTF-8 output.||
|`listPromptTrackedBasePathChanges`|fn|priv|1050-1068|Lists tracked `base-path` status rows that require stash-assisted merge handling.|REQ-291|
|`PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE`|const|pub|1075|Stores the hardcoded uniform fast-forward merge-failure error message.|REQ-667|
|`resolveCurrentGitBranchName`|fn|priv|1086-1094|Executes the successful-closure merge sequence from restored `base-path`.|REQ-208, REQ-245, REQ-291, REQ-292|
|`resolveCurrentGitHeadOid`|fn|priv|1096-1103|||
|`dropSpecificStashByOid`|fn|priv|1105-1123|||
|`restoreTrackedStashByOid`|fn|priv|1125-1136|||
|`verifyReadOnlyWorkflowIntegrity`|fn|pub|1145-1184|Verifies read-only workflows (`analyze`, `check`) made zero repository modifications or commits.|REQ-209, REQ-959|
|`executeHostCommitForClosure`|fn|pub|1195-1260|Executes host-owned staging and single commit under `host-commit@1` when active.|REQ-213, REQ-357|
|`finalizePromptCommandMerge`|fn|priv|1262-1416|||
|`setPromptCommandPostCreateHookForTests`|fn|pub|1424-1428|Stores or clears the prompt-command post-create test hook.||
|`resolvePromptDocsRoot`|fn|priv|1437-1440|Resolves the configured docs root for one project base.||
|`resolveWorktreePaths`|fn|priv|1450-1477|Resolves the effective worktree project base relative to the git root.||
|`sanitizePromptWorktreeBranchName`|fn|priv|1485-1487|Rewrites a branch name into a filesystem-safe token for prompt worktrees.||
|`validatePromptWorktreeName`|fn|priv|1495-1500|Validates a prompt-command-generated worktree or branch name.||
|`escapePromptWorktreeRegExpLiteral`|fn|priv|1508-1510|Escapes one literal string for safe JavaScript regular-expression reuse.||
|`buildPromptWorktreeNamePattern`|fn|priv|1520-1527|Builds the generated-worktree name matcher used by prompt-command reuse detection.|REQ-825|
|`PromptCommandReusedWorktree`|iface|pub|1534-1544|Describes one previously generated worktree reused by a prompt command.|REQ-825, REQ-829|
|`resolveReusedPromptWorktree`|fn|pub|1554-1612|Resolves the previously generated worktree anchoring the live project base.|REQ-825, REQ-827, REQ-829|
|`throwPromptGitStatusError`|fn|priv|1620-1622|Throws the canonical prompt-command git-preflight failure.||
|`validatePromptGitState`|fn|pub|1633-1679|Runs slash-command-owned git validation and returns the runtime git root.|REQ-200, REQ-220|
|`resolveCurrentPromptBranchName`|fn|priv|1687-1692|Resolves the current local branch name used by prompt-command orchestration.||
|`PI_USEREQ_PROMPT_WORKTREE_EXECUTION_ID_KEY`|const|priv|1698|Defines the process-scoped prompt-worktree execution-id key.||
|`formatPromptWorktreeExecutionId`|fn|priv|1706-1708|Formats one prompt-worktree execution identifier.||
|`getNextPromptWorktreeExecutionId`|fn|priv|1715-1728|Resolves the next unique prompt-worktree execution identifier.||
|`PromptRunIdentity`|iface|priv|1735-1741|Describes the shared run token consumed by worktree naming and debug filename prefixes.|REQ-206, REQ-798|
|`buildPromptRunIdentity`|fn|priv|1752-1764|Builds the shared prompt-run identity for worktree naming and debug filename prefixes.|REQ-206, REQ-798, REQ-799|
|`buildReusedPromptRunIdentity`|fn|priv|1775-1806|Builds the shared prompt-run identity for one run dispatched on a retained generated worktree.|REQ-798, REQ-799, REQ-826|
|`PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY`|const|priv|1813|Defines the process-scoped pending prompt-run identity slot.|REQ-798, REQ-799|
|`establishPromptRunIdentity`|fn|pub|1824-1843|Establishes the shared prompt-run identity at dispatch time.|REQ-798, REQ-799, REQ-825, REQ-826|
|`consumePromptRunIdentity`|fn|priv|1854-1868|Consumes the pending prompt-run identity for one matching execution preparation.|REQ-798, REQ-799|
|`consumeReusedPromptRunIdentity`|fn|priv|1879-1893|Consumes the pending prompt-run identity for one matching reused-worktree execution preparation.|REQ-798, REQ-799, REQ-826|
|`buildPromptWorktreeName`|fn|priv|1904-1914|Builds the prompt-command worktree name without invoking agent-tool executors.|REQ-206, REQ-220|
|`promptWorktreeBranchExists`|fn|priv|1923-1932|Tests whether the exact prompt-command branch is present in the local branch list.||
|`RegisteredGitWorktree`|iface|pub|1939-1946|Represents one registered Git worktree parsed from `git worktree list --porcelain`.|REQ-309, REQ-310, REQ-311, REQ-822|
|`canonicalizeWorktreePath`|fn|pub|1954-1969|Resolves one path to its canonical realpath, falling back to canonicalized parent plus basename when the leaf is absent.||
|`isSymbolicLinkPath`|fn|pub|1977-1983|Tests whether a filesystem path itself is a symbolic link without following it.||
|`resolveGitCommonDir`|fn|pub|1991-2001|Resolves the canonical `--git-common-dir` of one Git worktree or repository directory.||
|`listRegisteredGitWorktrees`|fn|pub|2011-2059|Lists every registered Git worktree with branch, detached, locked, and prunable metadata.|REQ-309, REQ-310, REQ-822|
|`promptWorktreeRegistered`|fn|priv|2068-2075|Tests whether the exact prompt-command worktree is registered.||
|`rollbackCreatedPromptWorktree`|fn|priv|2085-2133|Rolls back newly created prompt-command worktree resources after a startup failure.||
|`copyPromptWorktreeNodeModules`|fn|priv|2145-2168|Copies the original project `node_modules` directory into the created worktree base.|REQ-877, REQ-878, REQ-879|
|`createPromptWorktree`|fn|priv|2182-2303|Creates and verifies the prompt-command worktree and branch.|REQ-206, REQ-219, REQ-220, REQ-245, REQ-877, REQ-878, REQ-879|
|`deletePromptWorktree`|fn|pub|2318-2324|Deletes one verified registered prompt-command worktree and its associated branch without invoking custom-tool executors.|REQ-208, REQ-220, REQ-245, REQ-309, REQ-310|
|`failDelete`|fn|priv|2345-2352|||
|`getPromptRequiredDocs`|fn|pub|2471-2473|Returns the canonical required-document probes for one prompt command.|REQ-201, REQ-202|
|`validatePromptRequiredDocs`|fn|pub|2486-2537|Runs prompt-specific required-document validation.|REQ-201, REQ-202, REQ-203, REQ-245|
|`preparePromptCommandExecution`|fn|pub|2557-2735|Prepares prompt-command execution for one bundled prompt.|REQ-200, REQ-203, REQ-206, REQ-207, REQ-215, REQ-219, REQ-220, REQ-245, REQ-256, REQ-271, REQ-366, REQ-408, REQ-409, REQ-410, REQ-411, REQ-798, REQ-799, REQ-825, REQ-826, REQ-827, REQ-829|
|`activatePromptCommandExecution`|fn|pub|2746-2802|Activates the prepared prompt execution path before prompt dispatch or agent start.|REQ-206, REQ-207, REQ-257, REQ-272, REQ-276, REQ-826|
|`restorePromptCommandExecution`|fn|pub|2814-2878|Restores the original project base path before merge or session-closure return.|REQ-208, REQ-209, REQ-245, REQ-257, REQ-272, REQ-276|
|`redirectPromptCommandExecutionToRetainedWorktree`|fn|pub|2889-2931|Re-points the pi CLI execution surfaces to the retained worktree after one fast-forward merge failure.|REQ-209, REQ-665|
|`abortPromptCommandExecution`|fn|pub|2942-3001|Aborts one prepared prompt-command execution before pi CLI takes ownership.|REQ-226, REQ-220, REQ-245, REQ-828|
|`finalizePromptCommandExecution`|fn|pub|3012-3139|Finalizes one matched successful worktree-backed prompt execution.|REQ-208, REQ-209, REQ-220, REQ-245, REQ-282, REQ-291, REQ-292, REQ-665|
|`classifyPromptCommandOutcome`|fn|pub|3147-3151|Maps one `agent_end` payload into the canonical prompt-worktree finalization outcome.||
|`PromptCommandStatusMarker`|type|pub|3158|Represents one inspected final-output gate of a terminal prompt-orchestration run.|REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-589|
|`resolvePromptCommandMergeGate`|fn|pub|3168-3179|Resolves the merge gate for one terminal prompt-orchestration run.|REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-589|

## `src/core/prompt-command-state.ts` (TypeScript, 559L, 42 symbols)
> Persists prompt-command runtime state across session rebinding.
> Imports: `node:path`, `./agent-final-output.js`, `./pi-notify.js`, `./prompt-command-runtime.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PromptCommandRuntimeWorkflowState`|type|pub|19|Represents the workflow-state domain persisted across session rebinding.||
|`PersistedPromptCommandRuntimeState`|iface|pub|25-30|Stores the prompt-command facts persisted across extension rebinding.||
|`PersistedPromptCommandSessionContext`|iface|pub|36-52|Describes the reusable command-capable session context persisted for prompt closure.||
|`PI_USEREQ_PROMPT_COMMAND_STATE_KEY`|const|priv|58|Defines the global property used for prompt-command runtime persistence.||
|`PI_USEREQ_PROMPT_COMMAND_CONTEXT_KEY`|const|priv|64|Defines the global property used for reusable prompt command-context persistence.||
|`getPersistedPromptCommandRuntimeStateStore`|fn|priv|71-82|Returns the process-scoped prompt-command persistence store.||
|`getPersistedPromptCommandSessionContextStore`|fn|priv|89-104|Returns the process-scoped reusable prompt command-context store.||
|`readPersistedPromptCommandRuntimeState`|fn|pub|111-119|Returns a snapshot of the persisted prompt-command runtime state.||
|`writePersistedPromptCommandRuntimeState`|fn|pub|127-135|Replaces the persisted prompt-command runtime state.||
|`clearPersistedPromptCommandRuntimeState`|fn|pub|142-150|Clears the persisted prompt-command runtime state.||
|`writePersistedPromptCommandSessionContext`|fn|pub|159-166|Replaces the reusable prompt command-capable session context.||
|`clearPersistedPromptCommandSessionContext`|fn|pub|173-177|Clears the reusable prompt command-capable session context.||
|`readPersistedPromptCommandSessionContext`|fn|pub|185-196|Restores the reusable prompt command-capable session context for one execution-session file.||
|`restorePersistedPromptCommandRuntimeStateForSession`|fn|pub|204-221|Restores persisted prompt-command runtime state for one active session file.||
|`readPersistedPromptCommandTerminalState`|fn|pub|229-230|Reads the persisted terminal workflow state plus active request token across extension rebinding.|REQ-629, REQ-637|
|`PromptTerminalCandidate`|iface|pub|251-262|Describes the terminal candidate facts recorded at one `agent_end` event.|REQ-882, REQ-883|
|`PersistedPromptCommandFinalizationSnapshot`|iface|pub|269-274|Describes the terminal candidate facts persisted across extension rebinding.|REQ-463, REQ-464, REQ-882|
|`PI_USEREQ_PROMPT_COMMAND_FINALIZATION_KEY`|const|priv|280|Defines the global property used for deferred finalization persistence.||
|`getPersistedPromptCommandFinalizationStore`|fn|priv|287-292|Returns the process-scoped deferred finalization snapshot store.||
|`writePersistedPromptCommandFinalizationSnapshot`|fn|pub|301-311|Records the terminal candidate facts of the latest `agent_end` event.|REQ-463, REQ-464, REQ-882|
|`readPersistedPromptCommandFinalizationSnapshot`|fn|pub|320-331|Reads the persisted finalization snapshot owned by one execution-session file.|REQ-463, REQ-464, REQ-882|
|`clearPersistedPromptCommandFinalizationSnapshot`|fn|pub|339-344|Clears the persisted deferred finalization snapshot.|REQ-882|
|`PersistedPromptCommandRuntimeApi`|iface|pub|351-355|Describes the loosely-typed extension-api surface persisted for model re-application.|REQ-367, REQ-368, REQ-369|
|`PI_USEREQ_PROMPT_COMMAND_RUNTIME_API_KEY`|const|priv|361|Defines the global property used for latest live extension-api persistence.||
|`writePersistedPromptCommandRuntimeApi`|fn|pub|370-377|Writes the latest live extension api into process-scoped persistence.|REQ-367, REQ-368, REQ-369|
|`readPersistedPromptCommandRuntimeApi`|fn|pub|385-390|Reads the latest live extension api from process-scoped persistence.|REQ-367, REQ-368, REQ-369|
|`PI_USEREQ_JSON_REPAIR_ATTEMPTS_KEY`|const|priv|392|||
|`getPromptJsonRepairAttemptsStore`|fn|priv|394-400|||
|`readPromptJsonRepairAttempts`|fn|pub|409-411|Reads the process-scoped automatic JSON-repair attempt count for one prompt run key.|REQ-974|
|`incrementPromptJsonRepairAttempts`|fn|pub|420-425|Increments and returns the process-scoped JSON-repair attempt count for one prompt run key.|REQ-974|
|`clearPromptJsonRepairAttempts`|fn|pub|433-440|Clears process-scoped automatic JSON-repair attempt tracking for one key or all keys.|REQ-974|
|`ReusablePromptContextState`|iface|pub|447-455|Tracks reusable LLM prompt-context provenance decoupled from native-command `done` workflow state.|REQ-329, REQ-649, REQ-652|
|`PI_USEREQ_REUSABLE_PROMPT_CONTEXT_KEY`|const|priv|457|||
|`readReusablePromptContextState`|fn|pub|464-476|Reads the process-scoped reusable LLM prompt context state.|REQ-649, REQ-652|
|`writeReusablePromptContextState`|fn|pub|484-493|Persists the reusable LLM prompt context state after an actual LLM prompt execution.|REQ-649, REQ-652|
|`clearReusablePromptContextState`|fn|pub|501-506|Clears the process-scoped reusable LLM prompt context state.|REQ-649, REQ-652|
|`PI_USEREQ_CONSUMED_TERMINAL_RUNS_KEY`|const|priv|508|||
|`MAX_CONSUMED_TERMINAL_RUN_IDS`|const|priv|509|||
|`getConsumedTerminalRunIdsStore`|fn|priv|511-517|||
|`hasConsumedTerminalRun`|fn|pub|525-530|Checks whether a prompt execution runId has already consumed its terminal lifecycle event.|REQ-948|
|`markTerminalRunConsumed`|fn|pub|538-550|Marks a prompt execution runId as terminally consumed across extension rebinds.|REQ-948|
|`clearConsumedTerminalRuns`|fn|pub|557-559|Clears consumed terminal run tracking (used at startup/reload reset and tests).|REQ-948|

## `src/core/prompt-front-matter.ts` (TypeScript, 161L, 13 symbols)
> Parses the leading YAML front-matter block of bundled prompt markdown.

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PROMPT_FRONT_MATTER_BLOCK_PATTERN`|const|priv|11|Matches the leading YAML front-matter block of one bundled prompt.||
|`FRONT_MATTER_SCALAR_LINE_PATTERN`|const|priv|17|Matches one top-level front-matter scalar line.||
|`FRONT_MATTER_BLOCK_SCALAR_INDICATOR_PATTERN`|const|priv|23|Matches YAML block-scalar indicators occupying a whole scalar value.||
|`PROMPT_BODY_HEADING_PATTERN`|const|priv|29|Matches the first Markdown level-one heading of one prompt body.||
|`PromptFrontMatter`|iface|pub|35-39|Describes the parsed YAML front matter of one bundled prompt.||
|`stripFrontMatterScalarQuotes`|fn|priv|47-55|Strips one surrounding quote pair from a front-matter scalar value.||
|`parseFrontMatterScalarLine`|fn|priv|63-82|Parses one front-matter line into a top-level scalar key-value pair.||
|`formatGeneratedPromptDescription`|fn|priv|90-92|Builds the generated command-description label used when a bundled prompt exposes neither a front-matter `description` scalar nor a level...||
|`parsePromptFrontMatter`|fn|pub|101-115|Parses the leading YAML front-matter block of one prompt text.|REQ-943|
|`stripPromptFrontMatter`|fn|pub|123-125|Removes the leading YAML front-matter block from one prompt text.||
|`readPromptFrontMatterScalar`|fn|pub|134-136|Reads one top-level scalar from the leading YAML front matter.||
|`readPromptBodyHeading`|fn|pub|144-147|Extracts the first Markdown level-one heading payload from the prompt body.||
|`resolvePromptDescription`|fn|pub|157-161|Resolves the slash-command description for one bundled prompt text.|REQ-004, REQ-944|

## `src/core/prompts-contract-verifier.ts` (TypeScript, 1609L, 45 symbols)
> Implements offline verification of `pi-prompts-contract.json` candidate bundles.
> Satisfies: DES-053, REQ-980, REQ-981, REQ-982, REQ-983, REQ-984, REQ-985, REQ-986
> Imports: `node:crypto`, `node:fs`, `node:path`, `./path-context.js`, `./pi-usereq-tools.js`, `./prompt-command-catalog.js`, `./prompts.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`SUPPORTED_CONTRACT_SCHEMA_VERSION`|const|pub|21|Declares the frozen contract schema version supported by this verifier.|REQ-980|
|`SUPPORTED_CONTRACT_CAPABILITIES`|const|pub|28|Lists capabilities locally supported by `pi-usereq`.|REQ-981|
|`SupportedContractCapability`|type|pub|40|Represents one locally supported contract capability string.|REQ-981|
|`ContractFileRole`|type|pub|47|Enumerates asset roles recognized in `pi-prompts-contract.json`.|REQ-982|
|`ContractFileEntry`|iface|pub|54-58|Represents one declared asset file entry inside `pi-prompts-contract.json`.|REQ-982|
|`ContractPlaceholderRule`|iface|pub|65-69|Represents placeholder cardinality and section bounds for one workflow prompt.|REQ-984|
|`ContractWorkflowEntry`|iface|pub|76-91|Represents one workflow declaration inside `pi-prompts-contract.json`.|REQ-984|
|`PromptsContractV1`|iface|pub|98-105|Represents a validated `pi-prompts-contract.json` v1 manifest object.|REQ-980, REQ-981, REQ-982, REQ-984|
|`ContractVerificationIssue`|iface|pub|112-116|Describes one structured verification error finding.|REQ-980, REQ-986|
|`VerifyPromptsContractOptions`|iface|pub|123-127|Describes options accepted by `verifyPromptsContract`.|REQ-980, REQ-986|
|`PromptsContractVerificationResult`|iface|pub|134-148|Represents the structured result returned by `verifyPromptsContract`.|DES-053, REQ-980, REQ-985, REQ-986|
|`SEMVER_3_PATTERN`|const|priv|150|||
|`SHA256_HEX_PATTERN`|const|priv|151|||
|`ASSET_RELATIVE_PATH_PATTERN`|const|priv|152|||
|`STATIC_PLACEHOLDER_PATTERN`|const|priv|153|||
|`TEMPLATE_REFERENCE_PATTERN`|const|priv|154|||
|`SUPPORTED_CAPABILITY_SET`|const|priv|156|||
|`CANONICAL_ACTIVE_WORKFLOW_SET`|const|priv|157|||
|`CANONICAL_LEGACY_WORKFLOW_SET`|const|priv|158|||
|`CANONICAL_ALL_WORKFLOW_SET`|const|priv|159|||
|`ASSET_DIR_TO_ROLE`|const|priv|164|||
|`CANONICAL_REQUIRED_DOC_SET`|const|priv|170|||
|`ALLOWED_INPUT_SET`|const|priv|177|||
|`ALLOWED_WRITES_SET`|const|priv|179|||
|`CORE_RESULT_FIELDS`|const|priv|190|||
|`ALL_VALID_RESULT_FIELD_SET`|const|priv|200|||
|`FORBIDDEN_ALLOWED_NEXT_SET`|const|priv|209|||
|`LOCAL_ALLOWED_NEXT_SET`|const|priv|216|||
|`REQUIRED_PLACEHOLDER_KEYS`|const|priv|222|||
|`isPlainObject`|fn|priv|229-231|Checks whether a runtime value is a non-null non-array plain object.||
|`parseStrictSemver`|fn|pub|240-249|Parses a strict 3-component `X.Y.Z` semver string into integer components.|REQ-980|
|`compareSemver`|fn|pub|260-275|Compares two strict 3-component `X.Y.Z` semver strings numerically.|REQ-980|
|`compareCodeUnitOrder`|fn|priv|283-285|Compares two strings strictly by UTF-16 code-unit lexicographic order.||
|`sha256Hex`|fn|priv|293-295|Computes the lowercase hex SHA-256 digest of a raw byte buffer.|REQ-982|
|`safeLstat`|fn|priv|302-308|Safely invokes `fs.lstatSync` returning `null` on missing path.||
|`resolveAssetRootLayout`|fn|priv|318-355|Resolves whether a candidate source directory uses the `src/` layout or flat resource layout.|REQ-982, REQ-983|
|`scanCandidateAssetDirectories`|fn|priv|365-456|Scans candidate `prompts`, `instructions`, and `templates` directories without following symlinks.|REQ-982, REQ-983|
|`validateManifestFiles`|fn|priv|468-620|Validates manifest `files[]` entries against the scanned regular-file inventory and SHA-256 digests.|REQ-982, REQ-983|
|`validatePlaceholderRule`|fn|priv|632-708|Validates one placeholder cardinality/section specification and verifies actual occurrences in prompt text.|REQ-984|
|`validateManifestWorkflows`|fn|priv|720-1090|Validates manifest `workflows[]` catalog completeness, tool allowlists, result fields, placeholders, and `allowedNext` rules.|REQ-984|
|`runIsolatedDryRenderChecks`|fn|priv|1103-1220|Runs an isolated in-memory dry-render check over all 14 active prompts and both git instructions.|REQ-985|
|`verifyPromptsContract`|fn|pub|1229-1459|Verifies a candidate `pi-prompts-contract.json` bundle strictly offline.|DES-053, REQ-980, REQ-981, REQ-982, REQ-983, REQ-984, REQ-985|
|`VerifyPromptsContractCliArgs`|iface|pub|1466-1473|Describes parsed CLI arguments for `scripts/verify-prompts-contract.mjs`.|REQ-986|
|`parseVerifyPromptsContractCliArgs`|fn|pub|1482-1536|Parses CLI argv tokens for the offline prompt-contract verifier.|REQ-986|
|`runVerifyPromptsContractCli`|fn|pub|1546-1551|Executes the standalone offline contract-verification CLI and writes formatted output.|DES-053, REQ-986|

## `src/core/prompts.ts` (TypeScript, 660L, 28 symbols)
> Renders bundled pi-usereq prompts for the current project context.
> Imports: `node:fs`, `node:path`, `./config.js`, `./pi-usereq-tools.js`, `./context-file-size.js`, `./prompt-command-state.js`, `./path-context.js`, `./prompt-command-runtime.js`, `./resources.js`, `./extension-status.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`TOOL_REFERENCE_REPLACEMENTS`|const|priv|48|Defines regex rewrites from legacy CLI spellings to internal tool names.||
|`PI_DEV_AWARE_PROMPT_NAMES`|const|priv|67|Lists prompt names that may require pi.dev manifest governance rules.||
|`PI_DEV_MANIFEST_PROMPT_PATH`|const|priv|83|Stores the repository-relative optional pi.dev manifest path used in prompt guidance.||
|`PI_DEV_DOCS_PROMPT_PATH`|const|priv|88|Stores the repository-relative base directory for pi.dev documentation.||
|`PI_DEV_CODING_AGENT_DOCS_PROMPT_PATH`|const|priv|93|Stores the repository-relative base directory for pi.dev coding-agent documentation.||
|`PI_DEV_SOURCE_PROMPT_PATH`|const|priv|98|Stores the repository-relative pi client source path used for interface validation guidance.||
|`PI_DEV_SOURCE_ROOT_PROMPT_PATH`|const|priv|103|Stores the repository-relative root directory of the pi CLI client sources.||
|`resolvePiDevSourcePromptPath`|fn|priv|111-117|Resolves the active pi CLI client source directory path inside one project root.|REQ-962|
|`formatPiDevConformanceBlock`|fn|priv|126-156|Builds the injected pi.dev governance guidance block for one project root.|CTN-017, CTN-023, CTN-024, REQ-033, REQ-034, REQ-108, REQ-273, REQ-274, REQ-275, REQ-378, REQ-962|
|`buildPiDevConformanceBlock`|fn|priv|166-175|Builds the conditional pi.dev governance block for one rendered prompt.|CTN-023, CTN-024, REQ-032, REQ-033, REQ-034, REQ-108, REQ-273, REQ-274, REQ-275, REQ-378, REQ-962|
|`injectPiDevConformanceBlock`|fn|priv|186-193|Injects the pi.dev governance block into the prompt behavior section.|REQ-032, REQ-033, REQ-034, REQ-108, REQ-273, REQ-274, REQ-275, REQ-378|
|`CONTEXT_FILE_DESCRIPTORS`|const|priv|200|Defines the ordered context-file injection descriptors used by `%%CONTEXT_FILES%%`.|REQ-329|
|`PromptCommandFlowKind`|type|pub|211|Represents the resolved agentic-flow kind of one prompt-command bootstrap.|REQ-649|
|`resolvePromptCommandFlowKind`|fn|pub|220-222|Resolves the agentic-flow kind of one prompt-command bootstrap from the observed workflow state.|REQ-649, REQ-635|
|`PromptContextFlowDecision`|iface|pub|228-234|Describes the resolved flow kind and exact document injection list for one prompt execution.|REQ-329, REQ-649, REQ-652|
|`resolvePromptContextFlowDecision`|fn|pub|243-297|Resolves `new` vs `continue` and changed-doc re-injection from reusable LLM prompt context state.|REQ-329, REQ-649, REQ-652|
|`computeSafeBacktickFence`|fn|priv|306-314|Computes a backtick fence strictly longer than any backtick run in `content`.|REQ-330|
|`buildContextFilesBlock`|fn|priv|325-355|Builds the markdown block that replaces the `%%CONTEXT_FILES%%` prompt token.|REQ-329, REQ-330, REQ-331, REQ-332|
|`adaptPromptForInternalTools`|fn|pub|364-370|Rewrites bundled prompt tool references from legacy `req --...` syntax to internal tool names.|REQ-003|
|`applyReplacements`|fn|pub|380-393|Applies single-pass literal placeholder replacements to bundled prompt markdown.|REQ-002|
|`buildPromptExecutionBlock`|fn|priv|403-427|Builds the prompt-command execution block injected at prompt start.|REQ-200, REQ-201, REQ-202, REQ-206, REQ-207, REQ-208, REQ-209|
|`injectPromptExecutionBlock`|fn|priv|437-448|Injects the prompt-command execution block near the start of the rendered prompt.||
|`buildPromptReplacements`|fn|priv|461-474|Builds prompt-specific runtime placeholder replacements.|REQ-002, REQ-211, REQ-945, REQ-946|
|`renderBundledCommitInstruction`|fn|priv|486-500|Renders the bundled git instruction injected through `%%COMMIT%%`.|REQ-211, REQ-213, REQ-214, REQ-945|
|`normalizeInlinePromptPlaceholders`|fn|priv|510-522|Normalizes inline backticked placeholder references in bundled prompt templates.|REQ-002, REQ-213, REQ-214|
|`renderPrompt`|fn|pub|536-582|Renders a bundled prompt for the current project context.|REQ-002, REQ-003, REQ-032, REQ-033, REQ-034, REQ-108, REQ-200, REQ-201, REQ-202, REQ-206, REQ-207, REQ-208, REQ-209, REQ-211, REQ-213, REQ-214, REQ-273, REQ-274, REQ-275, REQ-378, REQ-329, REQ-330, REQ-331, REQ-332, REQ-649, REQ-652, REQ-945, REQ-947|
|`PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE`|const|pub|589|Defines the custom-message type used for pi-usereq prompt-command screen summaries and hidden LLM prompt delivery.|DES-016, REQ-334|
|`renderPromptCommandSummary`|fn|pub|603-660|Builds the on-screen command invocation summary for one bundled prompt-backed `req-<prompt>` command.|REQ-335, REQ-336, REQ-337, REQ-338, REQ-353, REQ-377, REQ-402, REQ-403, REQ-404, REQ-407, REQ-650, REQ-651, REQ-795|

## `src/core/req-audit-command.ts` (TypeScript, 304L, 17 symbols)
> Implements the specialized non-agentic `req-audit` slash-command workflow.
> Satisfies: DES-049, REQ-843, REQ-844, REQ-845, REQ-846, REQ-847, REQ-848, REQ-934, REQ-935
> Imports: `node:path`, `./config.js`, `./errors.js`, `./config-cli-render.js`, `./path-context.js`, `./static-check.js`, `./next-workflow.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`REQ_AUDIT_COMMAND_DESCRIPTION`|const|pub|25|Stores the dedicated `req-audit` slash-command description.|REQ-842|
|`REQ_AUDIT_NO_CHECKERS_LINE`|const|pub|33|Stores the documented line rendered instead of a table when no static checker is configured.|REQ-848|
|`REQ_AUDIT_TABLE_ROW_CHROME_WIDTH`|const|pub|41|Stores the fixed per-table chrome width of one rendered audit table row.|REQ-846|
|`REQ_AUDIT_TEXT_COLUMN_MIN_WIDTH`|const|pub|48|Stores the minimum display-column budget granted to the wrapped static-check column.|REQ-846|
|`REQ_AUDIT_TEXT_COLUMN_WRAP_WIDTH`|const|pub|55|Stores the fixed display-column cap applied to the wrapped static-check column.|REQ-934|
|`ReqAuditExecuteOptions`|iface|pub|62-65|Describes the optional execution controls of one `req-audit` command execution.|REQ-846, REQ-847|
|`ReqAuditInstalledState`|type|pub|72|Represents the verification outcome of one configured static checker entry.|REQ-845, REQ-846|
|`ReqAuditCheckerRow`|iface|pub|79-86|Describes one audit table row for one configured static checker entry.|REQ-846|
|`ReqAuditResult`|iface|pub|93-104|Describes the outcome facts of one completed `req-audit` run.|REQ-846, REQ-847|
|`formatReqAuditCheckerEntry`|fn|priv|114-121|Formats one configured static checker entry as a shell-like command summary.|REQ-846|
|`resolveReqAuditInstalledState`|fn|priv|131-140|Resolves the executable verification outcome of one configured static checker entry.|REQ-845|
|`assertReqAuditNoArgs`|fn|pub|151-159|Validates that one `req-audit` invocation carries no arguments.|REQ-843|
|`readReqAuditTerminalColumns`|fn|priv|168-173|Reads the pi CLI terminal column count from the hosting process standard output.|REQ-846|
|`resolveReqAuditTextColumnTargetWidth`|fn|priv|185-203|Resolves the effective static-check column wrap target for one audit table rendering.|REQ-934|
|`buildReqAuditTableRows`|fn|priv|214-227|Builds the audit table cells with the static-check column wrapped into continuation rows.|REQ-846, REQ-847, REQ-935|
|`executeReqAuditCommand`|fn|pub|239-242|Executes the specialized `req-audit` direct workflow and returns the rendered audit report.|REQ-844, REQ-845, REQ-846, REQ-847, REQ-848, REQ-934, REQ-935|
|`renderReqAuditTable`|fn|priv|280-304|Renders the audit table with rounded borders, a double-line header separator, and the static-check column bounded to the fixed 120 displa...|REQ-846, REQ-847, REQ-934, REQ-935|

## `src/core/req-references-command.ts` (TypeScript, 264L, 12 symbols)
> Implements the specialized `req-references` slash-command workflow.
> Imports: `node:child_process`, `node:fs`, `node:path`, `./config.js`, `./errors.js`, `./prompt-command-runtime.js`, `./source-presence.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`REQ_REFERENCES_COMMAND_DESCRIPTION`|const|pub|20|Declares the fixed slash-command description for `req-references`.||
|`REQ_REFERENCES_COMMIT_MESSAGE`|const|pub|26|Declares the fixed git commit message used by `req-references`.||
|`ReqReferencesCommandPlan`|iface|pub|32-37|Describes the prepared execution facts for one `req-references` run.||
|`ReqReferencesCommandExecutionResult`|iface|pub|44-53|Describes the per-operation outcome facts of one completed `req-references` run.|REQ-436|
|`runCapture`|fn|priv|62-67|Executes one synchronous subprocess and captures UTF-8 output.||
|`buildIgnoredGitStatusPaths`|fn|priv|77-91|Builds the set of git-status path prefixes ignored for cleanliness checks.||
|`listResidualGitStatusLines`|fn|priv|102-122|Lists residual git-status rows after ignored extension-owned paths are filtered out.||
|`getGitAddTargetPath`|fn|priv|131-137|Converts one absolute repository path into the preferred git-add target syntax.||
|`hasStagedChangesForPaths`|fn|priv|148-154|Detects whether the git index holds staged differences for the given target paths.|REQ-357|
|`runGuardedGitCommit`|fn|priv|166-179|Executes one guarded `git commit` invocation for the staged target paths.|REQ-357, REQ-358|
|`prepareReqReferencesCommandExecution`|fn|pub|190-203|Prepares the specialized `req-references` execution plan.|REQ-200, REQ-299|
|`executeReqReferencesCommandExecution`|fn|pub|214-264|Executes the specialized `req-references` direct-write workflow and reports per-operation outcome facts.|REQ-300, REQ-301, REQ-302, REQ-303, REQ-357, REQ-358, REQ-436, REQ-620|

## `src/core/req-renumber-command.ts` (TypeScript, 1290L, 33 symbols)
> Implements the dedicated non-agentic `/req-renumber` slash-command workflow.
> Satisfies: DES-052, REQ-201, REQ-357, REQ-972, REQ-973
> Imports: `node:child_process`, `node:fs`, `node:path`, `./config.js`, `./errors.js`, `./prompt-command-runtime.js`, `./srs-tools.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`REQ_RENUMBER_COMMAND_DESCRIPTION`|const|pub|21|Declares the fixed slash-command description for `req-renumber`.|REQ-972|
|`REQ_RENUMBER_COMMIT_MESSAGE`|const|pub|28|Declares the fixed git commit message used by `req-renumber`.|REQ-972|
|`ReqRenumberCommandPlan`|iface|pub|35-42|Describes the prepared execution facts for one `req-renumber` run.|REQ-201, REQ-972|
|`ReqRenumberMappingEntry`|iface|pub|48-51|Describes one old-to-new requirement ID mapping entry.|REQ-972|
|`SrsRenumberResult`|iface|pub|57-61|Describes the pure renumbering result over `REQUIREMENTS.md` text.|REQ-972|
|`ReqRenumberCommandExecutionResult`|iface|pub|67-74|Describes the full execution result of one `/req-renumber` command run.|REQ-972|
|`REQ_ID_TOKEN_PATTERN`|const|priv|76|||
|`C_LIKE_COMMENT_EXTENSIONS`|const|priv|78|||
|`HDL_EXTENSIONS`|const|priv|114|||
|`JS_TS_EXTENSIONS`|const|priv|121|||
|`HASH_COMMENT_EXTENSIONS`|const|priv|132|||
|`HASH_COMMENT_BASENAMES`|const|priv|154|||
|`DASH_COMMENT_EXTENSIONS`|const|priv|156|||
|`REGEX_PRECEDING_KEYWORDS`|const|priv|158|||
|`CommentFamily`|type|priv|174|||
|`TextSpan`|iface|priv|176-179|||
|`runCapture`|fn|priv|181-186|||
|`applySinglePassIdMap`|fn|pub|195-200|Applies a single-pass collision-free ID substitution map to text.|REQ-972|
|`applyIdMapToSrsDocument`|fn|priv|210-260|Rewrites requirement IDs across SRS text while skipping YAML front matter and fenced code blocks.|REQ-972|
|`renumberSrsContent`|fn|pub|270-323|Deterministically renumbers every requirement prefix independently in document order.|REQ-972|
|`classifyCommentFamily`|fn|priv|331-347|Classifies one file path into its source-comment lexer family.||
|`canStartJsRegexLiteral`|fn|priv|356-364|Tests whether a `/` token in JS/TS starts a regular-expression literal based on the previous lexical token.||
|`extractCLikeCommentSpans`|fn|priv|375-681|Extracts all real source-comment character spans from C-like / JS / TS / Go / Rust source code.||
|`extractHashCommentSpans`|fn|priv|690-747|Extracts all real `#` source-comment spans from Python, Shell, YAML, Ruby, Perl, or Elixir files.||
|`extractDashCommentSpans`|fn|priv|758-845|Extracts all real `--`, `{- ... -}`, and `/* ... *\/` comment spans from Haskell, Lua, or SQL files.||
|`rewriteSatisfiesInCommentBlock`|fn|priv|854-919|Rewrites `@satisfies` requirement IDs within one extracted source-comment text block.||
|`isInBackticks`|fn|priv|880-911|||
|`rewriteSatisfiesTagsInBuffer`|fn|pub|931-982|Computes comment-only `@satisfies` rewrites for one source or test text buffer without writing to disk.|REQ-972|
|`collectRenumberTestFiles`|fn|priv|991-1032|Collects regular test files recursively under `rootDir` while failing closed on scan errors.||
|`walk`|fn|priv|1010-1029|||
|`prepareReqRenumberCommandExecution`|fn|pub|1043-1076|Prepares the non-agentic `/req-renumber` execution plan.|REQ-201, REQ-972|
|`executeReqRenumberCommandExecution`|fn|pub|1087-1290|Executes the deterministic `/req-renumber` workflow with upfront planning, scoped staging, and exact transactional rollback.|REQ-201, REQ-357, REQ-972|
|`rollbackTouchedState`|fn|priv|1199-1211|||

## `src/core/req-wtd-command.ts` (TypeScript, 1159L, 29 symbols)
> Implements the specialized `req-wtd` slash-command workflow.
> Satisfies: DES-048, REQ-308, REQ-309, REQ-310, REQ-311, REQ-815, REQ-816, REQ-817, REQ-818, REQ-819, REQ-820, REQ-821
> Imports: `node:fs`, `node:path`, `node:child_process`, `@earendil-works/pi-coding-agent`, `./config.js`, `./errors.js`, `./prompt-command-runtime.js`, `./path-context.js`, `./runtime-project-paths.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`REQ_WTD_COMMAND_DESCRIPTION`|const|pub|42|Declares the fixed slash-command description for `req-wtd`.|REQ-815|
|`ReqWtdCommandPlan`|iface|pub|48-54|Describes the prepared execution facts for one `req-wtd` run.||
|`ReqWtdCommandExecutionResult`|iface|pub|60-67|Describes the outcome of one `req-wtd` execution attempt.||
|`ReqWtdCommandContext`|type|priv|73|Describes the session-bound context surface reused during `req-wtd` recovery.||
|`runCapture`|fn|priv|82-87|Executes one synchronous subprocess and captures UTF-8 output.||
|`escapeReqWtdRegExpLiteral`|fn|priv|95-97|Escapes one literal string for safe JavaScript regular-expression reuse.||
|`buildReqWtdWorktreeNamePattern`|fn|priv|107-114|Builds the generated-worktree name matcher used by `req-wtd` cleanup.|REQ-309, REQ-310, REQ-311|
|`ReqWtdResolvedTarget`|iface|priv|121-127|Describes one verified, uniquely resolved `req-wtd` target worktree.|REQ-309, REQ-310, REQ-311, REQ-822|
|`readReqWtdCurrentSessionHeaderCwd`|fn|priv|135-148|Reads the persisted `cwd` header from the live session file attached to a command context.||
|`verifyReqWtdRegisteredTarget`|fn|priv|163-250|Verifies all safety invariants for one registered Git worktree candidate targeted by `req-wtd`.|REQ-309, REQ-310, REQ-311, REQ-822|
|`resolveReqWtdTarget`|fn|priv|261-417|Resolves the single verified target worktree removed by `req-wtd`.|REQ-309, REQ-310, REQ-311, REQ-822|
|`inspectDirectParentChild`|fn|priv|349-359|||
|`reverifyReqWtdTarget`|fn|priv|428-455|Re-verifies target invariants immediately before branch switching or deletion.|REQ-309, REQ-310, REQ-311, REQ-822|
|`resolveReqWtdMainWorktreeRoot`|fn|priv|463-476|Resolves the main repository worktree root for one git path.||
|`resolveReqWtdMainBranchName`|fn|priv|484-511|Resolves the repository main branch name used by `req-wtd` cleanup.||
|`ensureReqWtdMainBranch`|fn|priv|522-546|Ensures the main repository HEAD stays off the target branch before cleanup.|REQ-309, REQ-310, REQ-819|
|`readReqWtdSessionHeader`|fn|priv|554-580|Reads the persisted header record from one session file.||
|`resolveReqWtdParentSessionFile`|fn|priv|597-629|Resolves the original base-path session file from the active session header.||
|`ensureReqWtdBaseSessionFile`|fn|priv|648-669|Guarantees one switchable persisted base-path session file for `req-wtd` re-anchoring.|REQ-941|
|`readReqWtdContextSessionDir`|fn|priv|680-689|Reads one live session-bound context session directory while tolerating stale contexts.||
|`allocateReqWtdBaseSessionFile`|fn|priv|706-720|Allocates one fresh persisted base-path session file for `req-wtd` re-anchoring.|REQ-941|
|`resolveReqWtdMainSessionFile`|fn|priv|728-738|Resolves the most recent persisted session file rooted at the main base path.||
|`reqWtdExecutionPathNeedsRedirect`|fn|priv|748-769|Tests whether one execution path must be re-anchored to the main base path before cleanup.||
|`readReqWtdContextCwd`|fn|priv|780-788|Reads one live session-bound context cwd while tolerating stale contexts.||
|`redirectReqWtdExecutionToMainBranch`|fn|priv|811-874|Returns the pi CLI to the main base path before generated worktrees are removed.|REQ-257, REQ-818, REQ-308, REQ-821|
|`resolveReqWtdAnchoredWorktreeRoots`|fn|priv|888-905|Lists matching worktree roots that still anchor the live session cwd.||
|`restoreReqWtdExecutionCwd`|fn|priv|914-940|Restores live process and context cwd surfaces after worktree removal.||
|`prepareReqWtdCommandExecution`|fn|pub|952-977|Prepares the specialized `req-wtd` execution plan.|REQ-817, REQ-309, REQ-310, REQ-311|
|`executeReqWtdCommandExecution`|fn|pub|987-1159|Executes the specialized `req-wtd` recovery and cleanup workflow.|REQ-816, REQ-818, REQ-308, REQ-309, REQ-310, REQ-821, REQ-822|

## `src/core/resources.ts` (TypeScript, 158L, 9 symbols)
> Resolves installation-owned bundled resource locations.
> Imports: `node:fs`, `node:path`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`getBundledResourceRoot`|fn|pub|16-18|Resolves the bundled resource directory inside the installed extension payload.||
|`ensureBundledResourcesAccessible`|fn|pub|26-38|Validates that installed bundled resources are accessible.||
|`readBundledMarkdownResource`|fn|priv|48-54|Reads one bundled markdown resource by logical name and directory.||
|`readBundledPrompt`|fn|pub|63-65|Reads one bundled markdown prompt by logical prompt name.||
|`readBundledInstruction`|fn|pub|74-76|Reads one bundled markdown instruction by logical instruction name.||
|`listBundledPromptNames`|fn|pub|83-89|Lists bundled prompt identifiers available in the installed extension payload.||
|`InstalledPromptsContractSummary`|iface|pub|95-106|Minimal installed prompt-contract manifest metadata consumed at runtime.|REQ-213, REQ-678, REQ-981|
|`readInstalledPromptsContractManifest`|fn|pub|115-142|Reads the installed `pi-prompts-contract.json` manifest when present under bundled resources.|REQ-213, REQ-678, REQ-981|
|`hasInstalledPromptCapability`|fn|pub|152-158|Tests whether the installed prompt pack declares a specific protocol capability.|REQ-213, REQ-678, REQ-981|

## `src/core/result-json-validator.ts` (TypeScript, 481L, 16 symbols)
> Implements final-output JSON contract validation for the `req-result-json-validator` agent tool.
> Satisfies: DES-044, REQ-702, REQ-703, REQ-704, REQ-705, REQ-706, REQ-707, REQ-726, REQ-727, REQ-728
> Imports: `node:fs`, `node:path`, `./agent-final-output.js`, `./errors.js`, `./resources.js`, `./token-counter.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`JsonParsePosition`|iface|pub|33-38|Represents one deterministic JSON parse-position diagnostic.|REQ-705|
|`JsonRootSummary`|iface|pub|47-60|Describes one structured summary of a parsed JSON root value.|REQ-704|
|`ResultJsonValidatorEntry`|iface|pub|71-104|Describes one validation record inside the monolithic verdict document.|REQ-703, REQ-704, REQ-705, REQ-707, REQ-726, REQ-727, REQ-728|
|`ResultJsonValidatorRequest`|iface|pub|113-118|Describes the accepted `req-result-json-validator` request parameters.|REQ-706|
|`extractJsonParsePosition`|fn|pub|132-153|Extracts the one-based line and column diagnostics from one JSON parser message.|REQ-705|
|`measureJsonDepth`|fn|priv|164-180|Measures the maximum container nesting depth of one parsed JSON value.|REQ-704|
|`countJsonKeys`|fn|priv|190-202|Counts every object key across all nesting levels of one parsed JSON value.|REQ-704|
|`countJsonItems`|fn|priv|212-224|Counts every array element across all nesting levels of one parsed JSON value.|REQ-704|
|`summarizeJsonRoot`|fn|pub|236-257|Summarizes one parsed JSON root into its type and structural counts.|REQ-704|
|`isJsonObjectValue`|fn|priv|266-268|Tests whether one parsed JSON value is a plain JSON object.||
|`evaluateFinalOutputContractIssues`|fn|pub|282-292|Evaluates one parsed JSON value against the orchestration final-output mandatory-field contract.|REQ-726, REQ-727, REQ-728|
|`buildResultJsonValidatorEntry`|fn|priv|309-338|Validates one text payload into one structured verdict record.|REQ-703, REQ-704, REQ-705, REQ-726, REQ-727, REQ-728|
|`buildResultJsonValidatorFileEntry`|fn|priv|351-370|Validates one file entry into one structured verdict record.|REQ-707|
|`renderResultJsonValidatorEntry`|fn|priv|383-415|Renders one verdict record as the `@@@ <label> \| JSON` markdown block.|REQ-703, REQ-727, REQ-728|
|`renderResultJsonValidationMarkdown`|fn|pub|427-437|Renders the complete monolithic markdown verdict document for one validation run.|REQ-703|
|`runResultJsonValidator`|fn|pub|456-481|Executes one `req-result-json-validator` request and returns the monolithic verdict tool result.|REQ-702, REQ-703, REQ-705, REQ-706, REQ-707, REQ-726, REQ-727, REQ-728|

## `src/core/result-retention.ts` (TypeScript, 87L, 8 symbols)
> Persists the exact final context-retention notification message across session rebinding for identical reprinting by `/req-print-result`.
> Satisfies: REQ-771, REQ-772, REQ-773, REQ-774, REQ-775, REQ-776

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`REQ_PRINT_RESULT_COMMAND_DESCRIPTION`|const|pub|13|Stores the dedicated `/req-print-result` slash-command description.|REQ-776|
|`ProcessScopedResultRetentionStore`|iface|priv|21-24|Describes the process-scoped retained final-output notification state persisted across extension rebinds.|REQ-771, REQ-772|
|`GlobalResultRetentionStore`|type|priv|26|||
|`getResultRetentionStore`|fn|priv|37-43|Returns the process-scoped retained final-output notification store.|REQ-772|
|`captureRetainedResultMessage`|fn|pub|53-55|Captures the exact final context-retention notification message at emission time.|REQ-771|
|`getRetainedResultMessage`|fn|pub|64-66|Returns the retained final-output notification message.|REQ-772|
|`clearRetainedResultMessage`|fn|pub|75-77|Clears the retained final-output notification message.|REQ-773, REQ-774, REQ-775|
|`resetResultRetentionStateForTests`|fn|pub|85-87|Resets the process-scoped result-retention state for deterministic tests.||

## `src/core/retention-notification.ts` (TypeScript, 120L, 7 symbols)
> Composes the single merged context-retention notification message: ANSI report printout, ANSI-styled Next-Workflow command table, styled retention sentence, and `/req-continue` command table.
> Satisfies: REQ-360, REQ-361, REQ-362, REQ-363, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-684, REQ-712, REQ-713, REQ-714, REQ-715, REQ-716, REQ-717, REQ-719, REQ-720, REQ-721, REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-732, REQ-733, REQ-734, REQ-796
> Imports: `./agent-final-output.js`, `./ansi-style.js`, `./next-workflow.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`CONTEXT_RETENTION_USAGE_PREFIX`|const|pub|17|Stores the fixed retention-sentence prefix preceding the percentage segment.|REQ-716|
|`CONTEXT_RETENTION_USAGE_SUFFIX`|const|pub|24|Stores the fixed retention-sentence suffix following the percentage segment.|REQ-716|
|`CONTEXT_RETENTION_PLAIN_SENTENCE`|const|pub|31|Stores the fixed retention sentence emitted when no finite context-usage percentage exists.|REQ-363, REQ-716|
|`buildContextRetentionLine`|fn|pub|42-49|Builds the context-retention sentence with ANSI styling for a finite percentage.|REQ-360, REQ-361, REQ-362, REQ-363, REQ-716, REQ-717|
|`buildAgentFinalOutputAnsiPrintout`|fn|pub|60-73|Builds the ANSI final-output printout composed of the boxed report sections plus the ANSI-styled Next-Workflow command table.|REQ-712, REQ-713, REQ-714, REQ-715, REQ-720, REQ-721, REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-732|
|`buildContextRetentionNotificationMessage`|fn|pub|87-99|Builds the single merged context-retention notification message for every workflow outcome.|REQ-360, REQ-361, REQ-362, REQ-363, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-684, REQ-712, REQ-713, REQ-716, REQ-717, REQ-719, REQ-722, REQ-733, REQ-734|
|`buildAgentFinalOutputBlockedGateMessage`|fn|pub|113-120|Builds the single merged blocked-gate notification message composed of the retention printout, the retention line, the `/req-continue` co...|REQ-657, REQ-716, REQ-717, REQ-719, REQ-722, REQ-733, REQ-734, REQ-796|

## `src/core/runtime-project-paths.ts` (TypeScript, 129L, 8 symbols)
> Derives runtime-only repository facts.
> Imports: `node:path`, `node:child_process`, `./errors.js`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`runGitCapture`|fn|priv|19-24|Executes one git subprocess and captures UTF-8 output.||
|`isInsideGitRepo`|fn|pub|33-36|Tests whether one path is inside a git work tree.|REQ-145|
|`resolveGitRoot`|fn|pub|46-52|Resolves the repository root for one path inside a git work tree.|REQ-145|
|`resolveRuntimeGitPath`|fn|pub|61-68|Resolves the runtime git root for one execution path.|REQ-105, REQ-145|
|`GIT_BRANCH_CACHE_TTL_MS`|const|priv|75|Stores the bounded TTL for cached runtime git branch lookups.|REQ-961|
|`CachedGitBranchEntry`|iface|priv|77-80|||
|`invalidateRuntimeGitBranchCache`|fn|pub|91-97|Clears cached runtime git branch entries for one path or all paths.|REQ-961|
|`resolveRuntimeGitBranchName`|fn|pub|106-127|Resolves the active branch name for one runtime execution path.|REQ-121, REQ-283, REQ-961|

## `src/core/settings-menu.ts` (TypeScript, 321L, 15 symbols)
> Renders pi-usereq configuration menus with the shared pi.dev settings style.
> Imports: `@earendil-works/pi-coding-agent`, `@earendil-works/pi-tui`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`PiUsereqSettingsMenuChoice`|iface|pub|14-23|Describes one selectable pi-usereq settings-menu choice.||
|`PiUsereqSettingsMenuBridge`|iface|pub|29-35|Describes the offline bridge exposed by shared settings-menu components.||
|`PiUsereqSettingsMenuOptions`|iface|pub|41-45|Describes optional behavior overrides for one settings-menu render.||
|`PiUsereqSettingsMenuComponent`|iface|pub|51-53|Represents a custom menu component augmented with the offline bridge.||
|`PiUsereqSettingsThemeColor`|type|priv|61|Enumerates the CLI-supported theme tokens consumed by settings menus.||
|`PiUsereqSettingsTheme`|iface|priv|70-73|Describes the callback-local theme surface required by settings menus.||
|`buildFallbackPiUsereqSettingsListTheme`|fn|priv|85-97|Builds the fallback settings-list theme matching CLI settings semantics.|REQ-151, REQ-156|
|`buildPiUsereqSettingsListTheme`|fn|priv|110-124|Resolves the settings-list theme used by pi-usereq configuration menus.|REQ-151, REQ-156|
|`formatPiUsereqSettingsMenuTitle`|fn|priv|136-141|Formats the settings-menu title with active-theme semantics.|REQ-151, REQ-156|
|`createImmediateSelectionComponent`|fn|priv|150-162|Closes a settings menu immediately with one selected action identifier.||
|`buildSettingItems`|fn|priv|172-193|Builds `SettingsList` items from one menu-choice vector.||
|`setSettingsListSelectedIndex`|fn|priv|202-207|Writes one best-effort selected row index into a `SettingsList` instance.||
|`getSettingsListSelectedIndex`|fn|priv|215-220|Reads the current selected row index from a `SettingsList` instance.||
|`showPiUsereqSettingsMenu`|fn|pub|232-236|Renders one shared pi-usereq settings menu and resolves the selected action.|REQ-151, REQ-152, REQ-153, REQ-154, REQ-156, REQ-192|
|`rebuildMenu`|fn|priv|272-279|||

## `src/core/source-analyzer.ts` (TypeScript, 2395L, 51 symbols)
> Analyzes source files into language-agnostic structural elements and markdown references.
> Imports: `node:fs`, `node:os`, `node:path`, `./doxygen-parser.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ElementType`|enum|pub|16-42|Enumerates the normalized source-element kinds emitted by the analyzer.||
|`SourceElement`|class|pub|48-95|Represents one analyzed source element or comment block.||
|`SourceElement.constructor`|method|priv|69-79|Initializes a source-element record.||
|`SourceElement.typeLabel`|method|priv|86-94|Returns the normalized public type label for the element.||
|`LanguageSpec`|iface|pub|101-108|Describes language-specific parsing behavior for the source analyzer.||
|`re`|fn|priv|116-118|Creates a regular expression from a raw pattern string.||
|`normalizeSourceLines`|fn|priv|127-132|Normalizes split file content to the physical line count.|DES-003|
|`REGEX_START_PRECEDING_CHARACTERS`|const|priv|138|Declares the code characters after which a `/` starts a regex literal.||
|`isRegexLiteralStart`|fn|priv|146-152|Tests whether a `/` at the current scan position starts a regex literal.||
|`skipRegexLiteral`|fn|priv|161-180|Skips one regex literal body and returns the index after its closing delimiter.||
|`matchCharLiteralLength`|fn|priv|189-192|Measures one single-character literal starting at an apostrophe.||
|`buildLanguageSpecs`|fn|pub|199-604|Builds the analyzer language-spec registry.||
|`SourceAnalyzer`|class|pub|610-1684|Performs language-aware structural analysis and metadata enrichment on source files.||
|`SourceAnalyzer.constructor`|method|priv|627-629|Initializes a source analyzer with the full language-spec registry.||
|`SourceAnalyzer.analyze`|method|priv|639-839|Parses a source file into raw source-element records.||
|`SourceAnalyzer.enrich`|method|priv|849-861|Enriches raw analyzed elements with derived metadata.||
|`SourceAnalyzer.cleanNames`|method|priv|870-897|Refines element names using the primary language patterns.||
|`SourceAnalyzer.extractSignatures`|method|priv|905-942|Derives single-line signatures for non-comment elements.||
|`SourceAnalyzer.detectHierarchy`|method|priv|950-981|Assigns one-level parent relationships for nested elements.||
|`SourceAnalyzer.extractVisibility`|method|priv|990-999|Derives visibility metadata for applicable elements.||
|`SourceAnalyzer.parseVisibility`|method|priv|1009-1046|Infers visibility from a signature and language rules.||
|`SourceAnalyzer.extractInheritance`|method|priv|1055-1064|Derives inheritance metadata for class-like elements.||
|`SourceAnalyzer.parseInheritance`|method|priv|1073-1100|Parses inheritance syntax from one declaration line.||
|`SourceAnalyzer.extractBodyAnnotations`|method|priv|1110-1198|Extracts body comments and exit points for multi-line elements.||
|`SourceAnalyzer.extractDoxygenFields`|method|priv|1206-1296|Associates parsed Doxygen comments with analyzed elements.||
|`SourceAnalyzer.isFileLevelComment`|fn|priv|1210-1213|||
|`SourceAnalyzer.hasBlockingElement`|fn|priv|1234-1254|||
|`SourceAnalyzer.isPostfixDoxygenComment`|method|priv|1304-1306|Tests whether a comment uses postfix-Doxygen marker syntax.||
|`SourceAnalyzer.cleanCommentLine`|method|priv|1315-1325|Removes language comment markers from one comment line.||
|`SourceAnalyzer.inStringContext`|method|priv|1335-1365|Tests whether a character position falls inside a string literal for the active language.||
|`SourceAnalyzer.findComment`|method|priv|1374-1402|Locates the first real single-line comment marker in a line.||
|`SourceAnalyzer.findBlockEnd`|method|priv|1413-1471|Estimates the inclusive end line for a block-like construct.||
|`SourceAnalyzer.scanHdlBlockEnd`|method|priv|1482-1593|Computes the inclusive end line of one Verilog/SystemVerilog keyword-pair block.|REQ-012, REQ-013, REQ-965|
|`SourceAnalyzer.scanBraceBlockEnd`|method|priv|1606-1683|Computes the inclusive end line of one brace-delimited block with literal-aware scanning.|DES-003|
|`mdLoc`|fn|priv|1692-1694|Formats one element location for markdown output.||
|`mdKind`|fn|priv|1702-1731|Maps an element type to its compact markdown kind code.||
|`extractCommentText`|fn|priv|1740-1761|Extracts normalized plain text from a comment element.||
|`extractCommentLines`|fn|priv|1769-1784|Extracts cleaned individual lines from a comment element.||
|`buildCommentMaps`|fn|priv|1792-1832|Builds lookup structures linking comments to definitions and file descriptions.||
|`mergeDoxygenFields`|fn|priv|1841-1847|Merges Doxygen field values into one accumulator map.||
|`collectElementDoxygenFields`|fn|pub|1855-1869|Aggregates all Doxygen fields associated with one element.||
|`collectFileLevelDoxygenFields`|fn|pub|1877-1888|||
|`normalizeSourceLineForExtraction`|fn|priv|1896-1908|Normalizes one source-derived line for markdown extraction output.||
|`formatMarkdown`|fn|pub|1921-2136|Renders analyzed source elements as the repository reference-markdown format.||
|`SourceSymbolTraceEntry`|iface|pub|2143-2150|Describes one symbol-to-requirement traceability record extracted from source analysis.|REQ-966|
|`escapeCompactTableCell`|fn|priv|2157-2159|Escapes pipe characters and newlines for compact Markdown table cells.||
|`extractCompactImportTarget`|fn|priv|2166-2177|Extracts a compact module specifier from one import statement line.||
|`extractFileTraceEntries`|fn|pub|2187-2221|Extracts traceability entries for all symbols (plus file-level `@satisfies`) in one analyzed file.|REQ-966, REQ-969|
|`formatCompactMarkdown`|fn|pub|2233-2284|Renders one file's compact reference markdown for `REFERENCES.md`.|REQ-293, REQ-963|
|`buildRequirementTraceabilityIndex`|fn|pub|2296-2358|Renders the `## Requirement Traceability Index` section for compact `REFERENCES.md`.|REQ-966|
|`renderBodyAnnotations`|fn|priv|2369-2395|Renders body comments and exit-point annotations for one element.||

## `src/core/source-presence.ts` (TypeScript, 101L, 7 symbols)
> Detects analyzable source presence and writes no-source placeholder documents.
> Imports: `node:fs`, `node:path`, `./config.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`NoSourcePlaceholderFileName`|type|pub|16|Enumerates the document filenames receiving no-source placeholder payloads.||
|`NO_SOURCE_REFERENCES_PLACEHOLDER`|const|pub|23|Declares the exact `REFERENCES.md` payload written when no analyzable source exists.|REQ-620, REQ-622|
|`NO_SOURCE_WORKFLOW_PLACEHOLDER`|const|pub|36|Declares the exact `WORKFLOW.md` payload written when no analyzable source exists.|REQ-621, REQ-622|
|`NO_SOURCE_STATIC_CHECK_RESULT`|const|pub|49|Declares the exact `req-static-check` result payload emitted when no analyzable source exists.|REQ-813, REQ-814|
|`resolveNoSourcePlaceholderContent`|fn|pub|63-67|Resolves the placeholder payload for one targeted document.|REQ-622|
|`hasAnalyzableSourceFiles`|fn|pub|78-80|Tests whether the configured source directories hold at least one supported source file.|REQ-620, REQ-621|
|`writeNoSourcePlaceholderDocument`|fn|pub|92-101|Writes one no-source placeholder document under the configured docs directory.|REQ-620, REQ-621, REQ-622|

## `src/core/srs-tools.ts` (TypeScript, 944L, 25 symbols)
> Implements SRS-native agent tools: `req-srs-lookup`, `req-trace`, `req-srs-lint`, and `req-test`.
> Satisfies: DES-051, REQ-968, REQ-969, REQ-970, REQ-971
> Imports: `node:fs`, `node:path`, `node:child_process`, `./config.js`, `./errors.js`, `./generate-markdown.js`, `./tool-runner.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`ParsedSrsRequirement`|iface|pub|20-30|Represents one parsed requirement bullet from `REQUIREMENTS.md`.|REQ-968, REQ-970|
|`ParsedSrsDocument`|iface|pub|36-42|Represents the parsed structure of `REQUIREMENTS.md`.|REQ-968, REQ-970|
|`REQUIREMENT_BULLET_PATTERN`|const|priv|44|||
|`TOMBSTONED_BULLET_PATTERN`|const|priv|45|||
|`MALFORMED_BULLET_ID_PATTERN`|const|priv|46|||
|`RFC2119_KEYWORD_PATTERN`|const|priv|47|||
|`FORBIDDEN_SHALL_PATTERN`|const|priv|48|||
|`REQ_ID_TOKEN_PATTERN`|const|priv|49|||
|`DEFAULT_TEST_TIMEOUT_MS`|const|priv|50|||
|`DEFAULT_MAX_TEST_OUTPUT_CHARS`|const|priv|51|||
|`resolveRequirementsDocPath`|fn|pub|59-62|Resolves the absolute `<docs-dir>/REQUIREMENTS.md` path for one project base.||
|`parseSrsDocument`|fn|pub|70-173|Parses all requirement bullets, section headings, duplicates, and next IDs from `REQUIREMENTS.md`.|REQ-968, REQ-970|
|`buildIdFilter`|fn|priv|180-203|Expands caller-supplied ID tokens and `PREFIX-A..PREFIX-B` ranges into a filter predicate.||
|`SrsLookupParams`|iface|pub|209-216|Parameters accepted by `req-srs-lookup`.|REQ-968|
|`runSrsLookup`|fn|pub|228-230|Executes `req-srs-lookup` against `<docs-dir>/REQUIREMENTS.md`.|REQ-968|
|`collectTestFiles`|fn|priv|311-352|Recursively collects regular text/source files under a test directory.||
|`walk`|fn|priv|330-349|||
|`SrsTraceParams`|iface|pub|358-362|Parameters accepted by `req-trace`.|REQ-969|
|`runSrsTrace`|fn|pub|374-376|Executes `req-trace` producing live bidirectional SRS ↔ source ↔ test traceability.|REQ-969|
|`runSrsLint`|fn|pub|539-653|Executes deterministic `req-srs-lint` validation on `<docs-dir>/REQUIREMENTS.md`.|REQ-970|
|`RunProjectTestsParams`|iface|pub|659-664|Parameters accepted by `req-test`.|REQ-971|
|`tokenizeCommandArgs`|fn|pub|681-752|Auto-detects the default unit-test command vector for a project root.|REQ-971|
|`detectPythonUnittestFiles`|fn|priv|760-784|Detects Python `unittest` test files under the configured tests directory when present.||
|`detectDefaultTestCommand`|fn|priv|794-849|Auto-detects the default unit-test command vector for a project root.|REQ-971|
|`runProjectTests`|fn|pub|860-862|Executes `req-test` with finite timeout and bounded output truncation.|REQ-971|

## `src/core/static-check-default-config.ts` (TypeScript, 188L, 9 symbols)
> Loads and validates the bundled external static-check default configuration resource.
> Satisfies: REQ-927, REQ-928, REQ-929
> Imports: `node:fs`, `node:path`, `./config.js`, `./errors.js`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`STATIC_CHECK_DEFAULT_CONFIG_FILENAME`|const|pub|19|Defines the distributed external static-check default configuration filename.|REQ-927|
|`StaticCheckDefaultConfig`|iface|pub|25-30|Describes the validated static-check default configuration payload.||
|`resolveStaticCheckDefaultConfigPath`|fn|pub|38-40|Resolves the bundled external static-check default configuration file path.|REQ-927, REQ-928|
|`readStaticCheckDefaultConfigPayload`|fn|priv|50-62|Reads and parses the bundled external static-check default configuration file.|REQ-928, REQ-929|
|`parseStaticCheckDefaultEntry`|fn|priv|73-119|Validates one shipped static-check checker entry record.|REQ-929, REQ-930, REQ-933|
|`parseStaticCheckDefaultConfigPayload`|fn|pub|130-158|Validates and canonicalizes one static-check default configuration payload.|REQ-928, REQ-929|
|`loadStaticCheckDefaultConfig`|fn|pub|168-170|Loads the bundled external static-check default configuration from disk.|REQ-928, REQ-929|
|`STATIC_CHECK_DEFAULT_CONFIG`|const|priv|177|Holds the static-check default configuration loaded once at module bootstrap.|REQ-928|
|`getStaticCheckDefaultConfig`|fn|pub|186-188|Returns the static-check default configuration loaded at module bootstrap.|REQ-928|

## `src/core/static-check.ts` (TypeScript, 1136L, 56 symbols)
> Defines static-check language mappings and checker dispatch implementations.
> Imports: `node:fs`, `node:path`, `node:process`, `node:child_process`, `fast-glob`, `./config.js`, `./errors.js`, `./path-context.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`STATIC_CHECK_LANG_CANONICAL`|const|pub|21|Maps user-facing language aliases to canonical static-check language names.||
|`STATIC_CHECK_EXT_TO_LANG`|const|pub|57|Maps file extensions to canonical static-check language names.||
|`STATIC_CHECK_MODULES`|const|pub|87|Lists the user-configurable static-check module identifiers.||
|`StaticCheckLanguageSupport`|iface|pub|93-96|Describes supported extensions for one canonical static-check language.||
|`CANONICAL_MODULES`|const|priv|102|Maps case-insensitive user module names to canonical static-check module identifiers.||
|`getSupportedStaticCheckLanguages`|fn|pub|111-113|Returns the sorted list of canonical languages with extension support.||
|`getSupportedStaticCheckLanguageSupport`|fn|pub|120-131|Returns supported languages paired with their known file extensions.||
|`formatStaticCheckModules`|fn|priv|138-140|Formats the user-configurable module list for diagnostics.||
|`splitCsvLikeTokens`|fn|priv|148-170|Splits a comma-delimited static-check specification while honoring quotes.||
|`parseEnableStaticCheck`|fn|pub|179-227|Parses one `LANG=Command,CMD[,PARAM...]` static-check specification.||
|`buildStaticCheckEntryIdentity`|fn|pub|237-242|Builds the duplicate-identity token for one static-check entry.|REQ-036|
|`validateStaticCheckEntry`|fn|pub|252-263|Validates pre-persistence invariants for one static-check entry.|REQ-037|
|`resolveFiles`|fn|priv|271-295|Resolves explicit files, directories, and glob patterns into absolute file paths.||
|`STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS`|const|priv|302|Maps directory-scan-capable command basenames to their native exclusion-argument builders.|REQ-695, REQ-698, REQ-830|
|`normalizeStaticCheckDirScanCommand`|fn|priv|315-317|Normalizes one checker command for directory-scan capability comparison.||
|`STATIC_CHECK_TSC_IGNORE_CONFIG_PARAM`|const|priv|324|Recognized `tsc` static-check pseudo-parameter selecting project TypeScript-config ignorance.|REQ-864|
|`isStaticCheckTscCommand`|fn|priv|333-335|Tests whether one configured Command checker targets the `tsc` TypeScript compiler.|REQ-864|
|`StaticCheckConfigScanContract`|iface|priv|341-345|Describes the project config-file scan contract of one config-scan-capable command.||
|`STATIC_CHECK_CONFIG_SCAN_COMMANDS`|const|priv|352|Maps config-scan-capable command basenames to their project config-file scan contracts.|REQ-873, REQ-930, REQ-932|
|`getStaticCheckConfigScanFileName`|fn|pub|378-380|Returns the project-managed config-file name of one config-scan-capable command.|REQ-873, REQ-874|
|`resolveStaticCheckEntryConfigScanArgs`|fn|priv|390-395|Resolves the effective config-file scan arguments of one static-check entry.|REQ-931, REQ-932|
|`resolveStaticCheckEntryConfigFallbackArgs`|fn|priv|405-410|Resolves the effective batched fallback arguments of one static-check entry.|REQ-931, REQ-932|
|`supportsStaticCheckConfigScan`|fn|pub|419-424|Tests whether one Command checker supports project config-file scan execution.|REQ-870|
|`resolveStaticCheckConfigScanFile`|fn|pub|434-441|Resolves the project-managed config-file path of one config-scan-capable command.|REQ-872, REQ-874|
|`filterStaticCheckTscIgnoreConfigArgs`|fn|priv|451-453|Strips the recognized `tsc` `--ignoreConfig` pseudo-parameter from one argument vector.|REQ-864|
|`supportsStaticCheckDirScan`|fn|pub|463-468|Tests whether one Command checker supports recursive directory-scan execution.|REQ-695|
|`supportsStaticCheckCrateScan`|fn|pub|477-483|Tests whether one Command checker supports crate-level execution.|REQ-850|
|`StaticCheckBase`|class|pub|489-560|Provides the shared base implementation for file-oriented static checks.||
|`StaticCheckBase.constructor`|method|priv|501-505|Initializes a base static-check runner.||
|`StaticCheckBase.run`|method|priv|513-525|Runs the checker against all resolved files.|REQ-887|
|`StaticCheckBase.headerLine`|method|prot|533-536|Formats the standard result header for one file.||
|`StaticCheckBase.checkFile`|method|prot|545-549|Performs the default no-op successful check.|REQ-886, REQ-891|
|`StaticCheckBase.emitLine`|method|prot|557-559|Emits one output line for checker reporting.||
|`StaticCheckCommand`|class|pub|567-626|Runs the user-facing external-command static checker.|REQ-864|
|`StaticCheckCommand.constructor`|method|priv|580-590|Initializes a command-backed checker instance.|REQ-864|
|`StaticCheckCommand.headerLine`|method|prot|599-601|Formats the executed command line for one per-file checker invocation.|REQ-885|
|`StaticCheckCommand.checkFile`|method|prot|611-625|Runs the configured external command for one file.|REQ-885, REQ-886, REQ-891, REQ-893, REQ-902, REQ-903|
|`buildStaticCheckDirScanExclusionArgs`|fn|priv|636-642|Builds checker-native exclusion arguments for one directory-scan-capable command.|REQ-698, REQ-830|
|`formatStaticCheckEvidence`|fn|priv|651-657|Wraps non-empty captured checker evidence in one Markdown fenced code block.|REQ-893, REQ-886|
|`STATIC_CHECK_SHELL_CONTROL_OPERATOR_PATTERN`|const|priv|664|Recognized shell control operator characters triggering shell-mode static-check execution.|REQ-902|
|`staticCheckArgumentsRequireShell`|fn|priv|673-677|Tests whether one static-check argument vector requires system-shell execution.|REQ-902, REQ-903|
|`renderStaticCheckShellCommandLine`|fn|priv|688-696|Renders one shell-mode static-check command line from the executable and its argument vector.|REQ-902, REQ-910|
|`spawnStaticCheckProcess`|fn|priv|708-711|Spawns one static-check external command selecting direct argv or system-shell execution.|REQ-902, REQ-903, REQ-910|
|`emitStaticCheckCommandBlock`|fn|priv|729-737|Emits one executed checker command block for a completed external command invocation.|REQ-885, REQ-886, REQ-887, REQ-891, REQ-893|
|`dispatchStaticCheckForDirectories`|fn|pub|750-753|Dispatches one configured static checker over directory roots as a single recursive invocation.|REQ-697, REQ-698, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903|
|`dispatchStaticCheckForConfig`|fn|pub|798-800|Dispatches one configured static checker as a single project config-file scan invocation.|REQ-872, REQ-873, REQ-930, REQ-931, REQ-932, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903|
|`dispatchStaticCheckForFiles`|fn|pub|846-849|Dispatches one configured static checker as one batched per-file invocation over explicit file targets.|REQ-864, REQ-875, REQ-931, REQ-932, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903|
|`filterCrateEvidenceLines`|fn|priv|900-924|Filters captured crate-level checker evidence lines that reference excluded fixture roots.|REQ-852|
|`dispatchStaticCheckForCrate`|fn|pub|936-938|Dispatches one configured static checker as a single crate-level invocation.|REQ-851, REQ-852, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903|
|`isExecutableFile`|fn|priv|978-988|Tests whether one filesystem path is executable.||
|`findExecutable`|fn|pub|996-1007|Locates an executable by scanning the current PATH.||
|`resolveCheckerExecutable`|fn|pub|1016-1023|Resolves one checker executable across installation-keyword, explicit-path, and PATH locations.|REQ-023, REQ-037, DES-018, DES-019, REQ-350, REQ-351, REQ-865, REQ-866|
|`checkDefaultCheckersAvailability`|fn|pub|1032-1052|Determines which enabled static-check executables are missing from the runtime environment.|REQ-341, REQ-343, REQ-344|
|`isStaticCheckEntryExecutableAvailable`|fn|pub|1061-1070|Reports whether one configured static-check entry has an available executable.|REQ-023, REQ-865, REQ-866|
|`dispatchStaticCheckForFile`|fn|pub|1082-1085|Dispatches one configured static checker for a single file.|REQ-854, REQ-885, REQ-886, REQ-887, REQ-891|
|`runStaticCheck`|fn|pub|1114-1136|Runs the standalone static-check test driver.||

## `src/core/token-counter.ts` (TypeScript, 702L, 44 symbols)
> Provides token, size, and structure counting utilities for agent-oriented file payloads.
> Imports: `node:fs`, `node:path`, `node:module`, `./compress.js`, `./doxygen-parser.js`, `./errors.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`TOKEN_COUNTER_ENCODING`|const|pub|18|Declares the tokenizer encoding used by token-count workflows.||
|`TokenToolScope`|type|pub|24|Enumerates supported token-payload scopes.||
|`TokenFileStatus`|type|pub|30|Enumerates supported per-file token-entry statuses.||
|`CountFileMetricsResult`|iface|pub|36-49|Describes one per-file token metric record.||
|`TokenToolFileEntry`|iface|pub|55-65|Describes one file entry in the agent-oriented token payload.||
|`TokenToolRequestSection`|iface|pub|71-81|Describes the request section of the agent-oriented token payload.||
|`TokenToolSummarySection`|iface|pub|87-96|Describes the summary section of the agent-oriented token payload.||
|`TokenToolPathIssue`|iface|pub|102-106|Describes one skipped-input or read-error observation.||
|`TokenToolDominantFileObservation`|iface|pub|112-116|Describes the dominant counted file for one metric ordering.||
|`TokenToolSourceObservationsSection`|iface|pub|122-128|Describes the source-observation subsection of the guidance payload.||
|`TokenToolRecommendation`|iface|pub|134-138|Describes one derived recommendation in the guidance payload.||
|`TokenToolNextStepHint`|iface|pub|144-148|Describes one actionable next-step hint in the guidance payload.||
|`TokenToolGuidanceSection`|iface|pub|154-158|Describes the guidance section of the agent-oriented token payload.||
|`TokenToolPayload`|iface|pub|164-167|Describes the full agent-oriented token payload.||
|`BuildTokenToolPayloadOptions`|iface|pub|173-181|Describes the options required to build one agent-oriented token payload.||
|`TokenCounterEncoding`|type|priv|183|||
|`JsTiktokenModule`|type|priv|187|||
|`defaultJsTiktokenModuleLoader`|fn|priv|193-195|||
|`ProcessScopedTokenCounterStore`|iface|priv|203-205|Describes the process-scoped tokenizer state persisted across extension rebinds.||
|`getProcessScopedTokenCounterStore`|fn|priv|212-218|Returns the process-scoped tokenizer encoding cache.||
|`resolveTokenCounterEncoding`|fn|priv|227-236|Resolves one shared tokenizer encoding for a `TokenCounter` construction.||
|`setJsTiktokenModuleLoaderForTests`|fn|pub|244-247|Overrides the `js-tiktoken` loader for tests.||
|`prewarmTokenCounterEncoder`|fn|pub|255-263|Pre-warms the shared tokenizer encoder during idle time.||
|`loadJsTiktokenModule`|fn|priv|271-288|Loads the `js-tiktoken` module on demand.||
|`TokenCounter`|class|pub|294-334|Encapsulates one tokenizer instance for repeated token counting.||
|`TokenCounter.constructor`|method|priv|307-309|Initializes a token counter for one encoding family.||
|`TokenCounter.countTokens`|method|priv|317-323|Counts tokenizer tokens for one content string.||
|`TokenCounter.countChars`|method|priv|331-333|Counts UTF-16 code-unit characters for one string.||
|`canonicalizeTokenPath`|fn|priv|343-351|Converts one filesystem path into the canonical token-payload path form.||
|`countLines`|fn|priv|359-365|Counts logical lines in one text payload.||
|`stripMarkdownFrontMatter`|fn|priv|373-376|Strips YAML front matter from markdown content before heading extraction.||
|`extractPrimaryHeadingText`|fn|priv|385-392|Extracts the first level-one markdown heading when present.||
|`inferLanguageName`|fn|priv|400-409|Infers a file language label optimized for agent payloads.||
|`extractLeadingDoxygenFields`|fn|priv|417-435|Extracts leading Doxygen file fields when present.||
|`probeRequestedPath`|fn|priv|443-457|Probes one requested path before token counting.||
|`buildCountFileMetricsResult`|fn|priv|467-482|Builds one rich per-file metrics record from readable content.||
|`countTextTokensAndChars`|fn|pub|491-500|Counts only tokenizer tokens and characters for one in-memory content string.||
|`FileMetricsCacheEntry`|iface|priv|506-509|Describes one stat-signed full-metrics cache entry.||
|`FILE_METRICS_CACHE_LIMIT`|const|priv|515|Bounds the process-scoped per-file metrics cache.||
|`ProcessScopedFileMetricsStore`|iface|priv|521-523|Describes the process-scoped per-file metrics state persisted across extension rebinds.||
|`getProcessScopedFileMetricsStore`|fn|priv|530-536|Returns the process-scoped per-file metrics cache.||
|`countFilesMetrics`|fn|pub|546-588|Counts tokens, characters, bytes, and lines for multiple files.|REQ-010, REQ-070, REQ-073|
|`buildTokenToolPayload`|fn|pub|597-670|Builds the agent-oriented JSON payload for token-centric tools.|REQ-010, REQ-017, REQ-069, REQ-070, REQ-071, REQ-073, REQ-074, REQ-075|
|`formatPackSummary`|fn|pub|678-702|Formats per-file token metrics as a human-readable summary block.||

## `src/core/tool-runner.ts` (TypeScript, 778L, 30 symbols)
> Implements the executable back-end for pi-usereq CLI analysis and static-check commands.
> Imports: `node:fs`, `node:path`, `node:child_process`, `./errors.js`, `./config.js`, `./token-counter.js`, `./compress-files.js`, `./find-constructs.js`, `./generate-markdown.js`, `./static-check.js`, `./utils.js`, `./source-presence.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`StaticCheckExecutionStatus`|type|pub|45|Represents the normalized output contract for a tool invocation.||
|`ToolResult`|iface|pub|47-55|||
|`EXCLUDED_DIRS`|const|pub|61|Lists directory names excluded during source-file collection.||
|`SUPPORTED_EXTENSIONS`|const|pub|66|Lists source-file extensions accepted by collection and tool workflows.||
|`ok`|fn|priv|91-93|Creates a successful tool result payload.||
|`fail`|fn|priv|105-110|Throws a `ReqError` populated with tool-result stream content.||
|`runCapture`|fn|priv|119-124|Executes a subprocess synchronously and captures its output.||
|`collectSourceFiles`|fn|pub|134-162|Collects tracked and untracked source files from configured source directories.||
|`buildAsciiTree`|fn|priv|170-198|Builds an ASCII tree from relative file paths.||
|`emit`|fn|priv|186-195|||
|`formatFilesStructureMarkdown`|fn|priv|207-210|Formats the collected file structure as markdown.||
|`resolveProjectBase`|fn|pub|219-225|Resolves and validates the project base directory.||
|`resolveProjectSrcDirs`|fn|pub|235-243|Resolves the project base and effective source-directory list.||
|`loadAndRepairConfig`|fn|pub|252-257|Loads the merged configuration and persists the complete normalized local and global payloads.|CTN-001, CTN-012, REQ-146, REQ-954, REQ-955, REQ-956|
|`runFilesTokens`|fn|pub|266-278|Counts tokens and characters for explicit files.||
|`runFilesSummarize`|fn|pub|289-295|Generates the monolithic summary markdown for explicit files.|REQ-011, REQ-076, REQ-077, REQ-078, REQ-079|
|`runFilesCompress`|fn|pub|306-308|Compresses explicit files into compact source excerpts.|REQ-012, REQ-083|
|`runFilesSearch`|fn|pub|319-325|Searches named constructs in explicit files.|REQ-013, REQ-092|
|`runSummarize`|fn|pub|337-348|Generates the monolithic summary markdown for configured source directories.|REQ-014, REQ-076, REQ-077, REQ-078, REQ-079|
|`runReferences`|fn|pub|360-384|Writes configured project references markdown to the canonical docs file.|REQ-293, REQ-294, REQ-300, REQ-620, REQ-622|
|`runCompress`|fn|pub|396-401|Compresses all source files from configured source directories.|REQ-012, REQ-015, REQ-083|
|`runSearch`|fn|pub|415-424|Searches named constructs across configured project source files.|REQ-013, REQ-016, REQ-092|
|`runTokens`|fn|pub|434-443|Counts tokens for canonical documentation files.||
|`runFilesStaticCheck`|fn|pub|454-513|Runs configured static checks for explicit files.|REQ-700, REQ-865, REQ-866, REQ-867, REQ-868, REQ-885, REQ-886, REQ-887, REQ-888, REQ-891|
|`captureStaticCheckOutput`|fn|priv|521-534|Captures stdout text emitted by one static-check dispatch callback.||
|`resolveStaticCheckDirScanTargets`|fn|priv|544-559|Resolves the directory-scan target roots for project static-check execution.||
|`recordUnavailableStaticCheckerSkip`|fn|priv|570-574|Appends one unavailable-checker skip diagnostic to aggregated static-check stderr.|REQ-866, REQ-868|
|`recordMissingConfigScanFallbackWarning`|fn|priv|585-594|Appends one missing-config-file fallback warning to aggregated static-check stderr.|REQ-874|
|`runProjectStaticCheck`|fn|pub|605-778|Runs configured static checks for project source and test directories.|REQ-696, REQ-697, REQ-698, REQ-813, REQ-814, REQ-851, REQ-852, REQ-865, REQ-866, REQ-867, REQ-868, REQ-871, REQ-872, REQ-874, REQ-875, REQ-885, REQ-886, REQ-887, REQ-888, REQ-891|
|`formatCheckerLabel`|fn|priv|650-724|||

## `src/core/utils.ts` (TypeScript, 185L, 8 symbols)
> Provides path-normalization, shell-tokenization, and regex-escaping helpers.
> Imports: `node:fs`, `node:os`, `node:path`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`formatSubstitutedPath`|fn|pub|17-19|Normalizes path separators to forward slashes.||
|`makeRelativeIfContainsProject`|fn|pub|28-68|Rewrites a path to be project-relative when it resolves inside the project root.||
|`resolveAbsolute`|fn|pub|77-80|Resolves a normalized path against the project root.||
|`computeSubPath`|fn|pub|90-99|Computes a slash-normalized project subpath for display or config storage.||
|`makeRelativeToken`|fn|pub|108-114|Normalizes a raw path token into a relative slash-separated fragment.||
|`shellSplit`|fn|pub|122-160|Splits a shell-style argument string into tokens.||
|`homeRelative`|fn|pub|168-175|Rewrites an absolute path relative to the user's home directory when possible.||
|`escapeRegExp`|fn|pub|183-185|Escapes regular-expression metacharacters in a literal string.||

## `src/core/verification-ledger.ts` (TypeScript, 1279L, 49 symbols)
> Implements workspace content fingerprinting, automatic host tool-gate tracking, and the 2-action session-scoped `req-verification` ledger.
> Satisfies: DES-054, REQ-987, REQ-988, REQ-989, REQ-990, REQ-991, REQ-992, REQ-993, REQ-994
> Imports: `node:crypto`, `node:fs`, `node:os`, `node:path`, `node:child_process`, `./config.js`, `./errors.js`, `./srs-tools.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`TRACKED_TOOL_GATE_NAMES`|const|pub|22|Enumerates host-executed verification tool gates tracked automatically by the ledger.|REQ-988|
|`ToolGateName`|type|pub|35|Represents one host-tracked verification tool gate identifier.|REQ-988|
|`ToolGateStatus`|type|pub|42|Represents one host-recorded verification tool gate outcome.|REQ-988|
|`VERIFICATION_WORKFLOW_NAMES`|const|pub|49|Enumerates workflows supported by the `req-verification` ledger.|REQ-990, REQ-993|
|`VerificationWorkflowName`|type|pub|64|Represents one workflow name supported by `req-verification`.|REQ-990, REQ-993|
|`ActiveSrsRequirement`|iface|pub|71-77|Represents one active parsed SRS requirement entry with its normalized content hash.|REQ-987, REQ-990|
|`WorkspaceFingerprintSnapshot`|iface|pub|84-91|Represents the deterministic workspace content fingerprint snapshot.|REQ-987|
|`VerificationSessionContext`|iface|pub|98-107|Represents the session-scoped execution context for `req-verification`.|REQ-989, REQ-990, REQ-994|
|`VerificationRecordItem`|iface|pub|114-118|Represents one verdict item supplied to `action: "record"`.|REQ-992|
|`VerificationToolGateView`|iface|pub|125-129|Represents one tool gate status view emitted inside `VerificationStatusSummary`.|REQ-988|
|`VerificationStatusSummary`|iface|pub|136-147|Represents the structured summary emitted by both `status` and `record` actions.|DES-054, REQ-988, REQ-989, REQ-991, REQ-993|
|`RecordHostToolGateInput`|iface|pub|154-159|Represents one host-executed tool-gate update payload.|REQ-988|
|`VerificationActionInput`|type|pub|166|Represents the strict 2-action input union accepted by `executeVerificationAction`.|REQ-989|
|`StoredVerdictEntry`|iface|priv|170-180|||
|`StoredToolGateEntry`|iface|priv|182-188|||
|`PersistedVerificationLedger`|iface|priv|190-199|||
|`ACTIVE_REQ_BULLET_PATTERN`|const|priv|201|||
|`DEFAULT_NEXT_PENDING_LIMIT`|const|priv|204|||
|`MAX_STORED_EVIDENCE_CHARS`|const|priv|205|||
|`MAX_STORED_SUMMARY_CHARS`|const|priv|206|||
|`VERIFICATION_WORKFLOW_SET`|const|priv|208|||
|`TRACKED_TOOL_GATE_SET`|const|priv|209|||
|`DELIVERY_BLOCKING_WORKFLOW_SET`|const|priv|210|||
|`DEFAULT_REQUIRED_TOOL_GATES`|const|priv|219|||
|`ABSENCE_PROOF_HINT_PATTERN`|const|priv|229|||
|`FALLBACK_SKIP_DIRS`|const|priv|232|||
|`sha256Hex`|fn|priv|244-246|Computes lowercase hex SHA-256 for string or byte-buffer input.||
|`resolveCanonicalProjectRoot`|fn|priv|253-260|Resolves the canonical real path of a project root directory.||
|`isPathInsideOrEqual`|fn|priv|268-275|Tests whether `candidatePath` is identical to or strictly inside `baseDir`.||
|`parseActiveSrsRequirements`|fn|pub|284-353|Parses active SRS requirement entries from `REQUIREMENTS.md` text.|REQ-987, REQ-990|
|`collectNonGitWorkspaceFiles`|fn|priv|360-386|Recursively collects sorted POSIX relative file paths for non-git workspace directories.||
|`walk`|fn|priv|362-383|||
|`computeWorkspaceFingerprint`|fn|pub|396-519|Computes a deterministic SHA-256 workspace content fingerprint over SRS and workspace file state.|REQ-987|
|`resolveLedgerStorageDir`|fn|priv|530-544|Resolves and validates the out-of-repo storage directory for verification ledgers.|REQ-994|
|`resolveVerificationLedgerPath`|fn|pub|554-571|Resolves the deterministic out-of-repo ledger file path for one session context.|REQ-989, REQ-994|
|`persistLedgerAtomically`|fn|priv|580-600|Persists a verification ledger atomically using `0700` directory and `0600` file modes.|REQ-994|
|`loadPersistedLedger`|fn|priv|612-645|Loads an existing persisted ledger from disk if present and bound to the same context.|REQ-989, REQ-994|
|`resolveEffectiveScope`|fn|priv|658-689|Derives initial or synchronized requirement scope for a workflow against active SRS IDs.|REQ-990|
|`extractEvidenceFilePaths`|fn|priv|698-729|Extracts candidate file path references from an evidence string.|REQ-992|
|`validateAndHashEvidencePaths`|fn|priv|740-788|Validates all file paths cited in an evidence string against `projectRoot` and hashes their bytes.|REQ-992|
|`isStoredVerdictStale`|fn|priv|799-833|Determines whether a stored verdict has become stale relative to live SRS and workspace state.|REQ-991|
|`buildStatusSummary`|fn|priv|846-932|Computes the live `VerificationStatusSummary` from persisted ledger state and workspace snapshot.|REQ-988, REQ-991, REQ-993|
|`loadOrInitLedger`|fn|priv|941-1001|Loads or auto-initializes the persisted verification ledger for one session context.|REQ-989, REQ-990, REQ-994|
|`getVerificationStatus`|fn|pub|1011-1025|Executes `req-verification` `status` action, auto-initializing or resuming the session ledger and reporting freshness and blockers.|DES-054, REQ-988, REQ-989, REQ-990, REQ-991, REQ-993, REQ-994|
|`recordVerificationVerdicts`|fn|pub|1036-1128|Executes `req-verification` `record` action to upsert verified `OK` or `FAIL` verdicts atomically.|DES-054, REQ-989, REQ-991, REQ-992, REQ-993, REQ-994|
|`recordHostToolGate`|fn|pub|1139-1178|Records a host-executed tool gate outcome bound to the live workspace content fingerprint.|REQ-988, REQ-994|
|`executeVerificationAction`|fn|pub|1189-1213|Dispatches the strict 2-action agent-facing `req-verification` contract (`status` \| `record`).|DES-054, REQ-989, REQ-992|
|`cleanupVerificationLedger`|fn|pub|1222-1243|Deletes the persisted out-of-repo ledger file and stray temporary files for one session context.|REQ-994|
|`pruneExpiredVerificationLedgers`|fn|pub|1253-1279|Removes expired verification ledger files older than `maxAgeMs` from the out-of-repo storage directory.|REQ-994|

## `src/index.ts` (TypeScript, 7025L, 167 symbols)
> Registers the pi-usereq extension commands, tools, and configuration UI.
> Imports: `node:child_process`, `node:fs`, `node:path`, `@earendil-works/pi-coding-agent`, `typebox`, `@earendil-works/pi-tui`, `./core/agent-tool-json.js`, `./core/config.js`, `./core/agent-final-output.js`, `./core/ansi-style.js`, `./core/retention-notification.js`, `./core/pi-notify.js`, `./core/path-context.js`, `./core/settings-menu.js`, `./core/pi-usereq-tools.js`, `./core/context-file-size.js`, `./core/token-counter.js`, `./core/prompts.js`, `./core/prompt-command-runtime.js`, `./core/prompt-closure-decisions.js`, `./core/req-references-command.js`, `./core/req-renumber-command.js`, `./core/srs-tools.js`, `./core/req-audit-command.js`, `./core/req-wtd-command.js`, `./core/next-workflow.js`, `./core/result-retention.js`, `./core/debug-runtime.js`, `./core/prompt-command-catalog.js`, `./core/prompt-command-args.js`, `./core/source-presence.js`, `./core/runtime-project-paths.js`, `./core/prompt-command-state.js`, `./core/verification-ledger.js`, `./core/notification-replay.js`, `./core/pi-host-version.js`, `./core/prompt-front-matter.js`, `./core/resources.js`, `./core/command-report-entry.js`, `./core/errors.js`, `./core/bin-deploy.js`, `./core/extension-instance-guard.js`, `./core/extension-status.js`, `./core/tool-runner.js`, `./core/result-json-validator.js`, `./core/find-constructs.js`, `./core/static-check.js`, `./core/utils.js`

| Symbol | Kind | Vis | Lines | Brief | Satisfies |
|---|---|---|---|---|---|
|`VERSION`|const|pub|11|Declares the runtime extension version string.||
|`FindToolScope`|type|priv|33|Enumerates the search-tool scopes accepted by the search agent-tool registrations.||
|`PiShortcutRegistrar`|iface|priv|360-368|Describes the optional shortcut-registration surface used by pi-usereq.||
|`getProjectBase`|fn|priv|376-385|Resolves the effective project base from a working directory.||
|`getProcessCwdSafe`|fn|priv|392-401|Resolves a safe process working directory for extension-load paths.||
|`resolveLiveBootstrapCwd`|fn|priv|409-421|Resolves the live working directory used for bootstrap-sensitive flows.||
|`syncContextCwdMirror`|fn|priv|430-439|Best-effort synchronizes one context `cwd` mirror with bootstrap reality.||
|`loadPromptRunBaseConfig`|fn|priv|448-450|Loads the effective configuration anchored at one exact prompt-run project base.|REQ-416, REQ-421|
|`buildPromptProviderReplayFacts`|fn|priv|460-475|Builds the replay facts captured beside one provider request payload.|REQ-430|
|`loadProjectConfig`|fn|priv|484-487|Loads project configuration for the extension runtime.|REQ-030, REQ-145, REQ-146|
|`DebugToolCommandExecuteResult`|type|priv|493|Describes the execute-result surface reused by debug tool wrapper commands.||
|`shouldRegisterDebugToolCommands`|fn|priv|502-508|Tests whether debug tool wrapper commands should be registered for one runtime cwd.|REQ-323|
|`notifyDebugToolCommandResult`|fn|priv|518-524|Delivers one debug tool-wrapper result as a single main-window UI notification.|REQ-324, REQ-894, REQ-439, REQ-442|
|`executeDebugToolCommand`|fn|priv|536-554|Executes one config-gated debug tool wrapper slash command.|REQ-324, REQ-325|
|`registerDebugToolCommands`|fn|priv|563-602|Registers config-gated debug slash-command wrappers for selected project analysis tools.|DES-015, REQ-323, REQ-324, REQ-325, REQ-895|
|`saveProjectConfig`|fn|priv|612-615|Persists the complete effective configuration from the extension runtime.|CTN-001, CTN-018, REQ-104, REQ-146, REQ-249, REQ-315, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956|
|`formatLocalConfigPathForMenu`|fn|priv|624-628|Formats the current local config path for top-level menu display.|REQ-953|
|`formatGlobalConfigPathForMenu`|fn|priv|636-638|Formats the global config path for top-level menu display.|REQ-319|
|`buildTerminalSettingsMenuChoices`|fn|priv|647-658|Builds the standardized terminal rows appended to every configuration menu.|REQ-193|
|`ResetConfirmationChange`|iface|priv|664-668|Describes one pending reset value change shown in confirmation menus.||
|`formatResetConfirmationValue`|fn|priv|677-679|Formats one reset-confirmation value pair for menu display.||
|`buildResetConfirmationChoices`|fn|priv|689-728|Builds the shared settings-menu choices for one reset-confirmation submenu.||
|`confirmResetChanges`|fn|priv|740-753|Opens one explicit reset-confirmation submenu.||
|`writePersistedConfigToEditor`|fn|priv|762-767|Writes one already-persisted config file text into the editor.||
|`writePersistedLocalConfigToEditor`|fn|priv|777-783|Writes the already-persisted local configuration file text into the editor.|REQ-952|
|`writePersistedGlobalConfigToEditor`|fn|priv|792-796|Writes the already-persisted global configuration file text into the editor.|REQ-318|
|`FIND_TOOL_LANGUAGE_LABELS`|const|priv|802|Maps search-tool language identifiers to stable registration labels.||
|`FIND_TOOL_LANGUAGE_ORDER`|const|priv|831|Defines the stable language order used by search-tool supported-tag guidance.||
|`buildSearchToolSupportedTagGuidelines`|fn|priv|861-865|Builds the supported-tag guidance lines embedded in search-tool registrations.||
|`buildSearchToolSchemaDescription`|fn|priv|873-878|Builds the schema description for one search-tool registration.||
|`buildSearchToolPromptGuidelines`|fn|priv|886-899|Builds the prompt-guideline set for one search-tool registration.||
|`MonolithicToolRenderResult`|type|priv|905|Describes the monolithic tool-result surface consumed by tool-row renderers.||
|`getMonolithicToolText`|fn|priv|922-925|Extracts the primary monolithic text block from one tool result.||
|`getMonolithicToolErrorText`|fn|priv|933-943|Reads the first residual execution error string from one monolithic tool result.||
|`formatCompactToolArgumentValue`|fn|priv|951-990|Formats one scalar or structural tool argument for compact render summaries.||
|`buildCompactToolInvocationText`|fn|priv|998-1009|Builds the compact invocation summary appended to collapsed tool rows.||
|`summarizeStructuredToolResult`|fn|priv|1019-1034|Builds the compact default text for one monolithic tool result row.||
|`buildStructuredToolRenderResult`|fn|priv|1043-1066|Builds a custom `renderResult` implementation for one monolithic tool.|REQ-210|
|`executeMonolithicTool`|fn|priv|1074-1080|Executes one CLI-style runner for a monolithic agent tool.||
|`executeStatusTool`|fn|priv|1089-1118|Executes one CLI-style runner for a status-only agent tool.|REQ-294, REQ-295, REQ-296|
|`deliverPromptCommand`|fn|priv|1130-1192|Starts delivery of one rendered prompt into the current active session.|REQ-004, REQ-067, REQ-068, REQ-227, REQ-281, REQ-334, REQ-335, REQ-459, DES-016|
|`shouldIgnoreLatePromptDeliveryFailure`|fn|priv|1203-1219|Detects prompt-delivery failures that can be ignored after prompt ownership has moved past the command handler.|REQ-208, REQ-280, REQ-281, REQ-282|
|`logPromptWorkflowStateChange`|fn|priv|1232-1251|Appends one workflow-state debug entry for a bundled prompt when selected.|REQ-245, REQ-246, REQ-247|
|`logPromptWorkflowEvent`|fn|priv|1267-1287|Appends one dedicated prompt workflow debug entry when selected.|REQ-245, REQ-246, REQ-247, REQ-277|
|`transitionPromptWorkflowState`|fn|priv|1300-1313|Transitions one prompt workflow state and logs the transition immediately after the state update.||
|`resolvePromptCommandDescription`|fn|priv|1322-1326|Resolves the runtime slash-command description for one bundled prompt.|REQ-004, REQ-944|
|`resolveDebugProjectBase`|fn|priv|1335-1339|Resolves the original project base used for debug-log file writes.||
|`hasLeadingSeverityMarker`|fn|priv|1348-1350|Detects whether one notification message already opens with a severity marker.|REQ-797|
|`notifyContextSafely`|fn|priv|1361-1381|Delivers one best-effort UI notification, deferring the payload when the context is stale.|REQ-280, REQ-439, REQ-442, REQ-797|
|`notifyAgentFinalOutputBlockedGate`|fn|priv|1393-1410|Emits one merged blocked-gate notification composing the ANSI report printout, the Next-Workflow command table, the retention line, the `...|REQ-587, REQ-588, REQ-680, REQ-657, REQ-712, REQ-713, REQ-716, REQ-717, REQ-718, REQ-719, REQ-733, REQ-796, REQ-439, REQ-442|
|`notifyTerminalOrchestrationDiagnostic`|fn|priv|1421-1427|Notifies one terminal orchestration error or warning diagnostic in intense red.|REQ-718, REQ-719, REQ-439, REQ-442|
|`notifyContextRetentionReminder`|fn|priv|1439-1465|Emits the single merged final context-retention notification for a completed `/req-*` orchestration and captures it for identical reprint...|REQ-292, REQ-360, REQ-361, REQ-362, REQ-363, REQ-364, REQ-365, REQ-439, REQ-441, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-684, REQ-712, REQ-713, REQ-714, REQ-715, REQ-716, REQ-717, REQ-719, REQ-720, REQ-721, REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-732, REQ-733, REQ-734, REQ-771, REQ-772|
|`rejectNonIdleReqCommand`|fn|priv|1477-1488|Rejects one non-startable req-command invocation and records the workflow error state.|REQ-224, REQ-635, REQ-823|
|`autoRecoverTerminalReqCommandState`|fn|priv|1498-1518|Auto-recovers terminal non-startable workflow state before a req command bootstrap.|REQ-224, REQ-633, REQ-636, REQ-656, REQ-670, REQ-775, REQ-824|
|`getPiUsereqStartupTools`|fn|priv|1527-1535|Returns the configurable active-tool inventory visible to the extension.|REQ-007, REQ-063, REQ-231, REQ-232|
|`getConfiguredEnabledPiUsereqTools`|fn|priv|1543-1547|Normalizes and returns the configured enabled active tools.||
|`applyConfiguredPiUsereqTools`|fn|priv|1557-1574|Applies the configured active-tool enablement to the current session.|REQ-009, REQ-064|
|`isPiAgentSettledEventSupported`|fn|priv|1584-1601|Probes whether the running pi host emits the `agent_settled` event and caches the result on the status controller state.|REQ-354, REQ-355|
|`adoptPersistedPromptFinalizationSnapshot`|fn|priv|1611-1628|Adopts the persisted terminal candidate snapshot into one controller that lost the in-memory pending facts.|REQ-279, REQ-463, REQ-882|
|`recordPromptTerminalCandidate`|fn|priv|1639-1654|Records one `agent_end` run as the terminal candidate of the active prompt orchestration.|REQ-463, REQ-464, REQ-882|
|`dispatchPromptEndEffectsForCandidate`|fn|priv|1666-1690|Dispatches the command-notify, sound, and Pushover prompt-end effects for one terminal candidate.|REQ-131, REQ-132, REQ-133, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-176, REQ-178, REQ-184, REQ-185, REQ-186, REQ-187, REQ-199, REQ-443, REQ-444, REQ-469, REQ-470, REQ-471, REQ-472, REQ-883|
|`parkPromptOrchestrationError`|fn|priv|1701-1719|Parks one prompt orchestration in `error` through the debug-aware transition.|REQ-209, REQ-223, REQ-255, REQ-587, REQ-588|
|`resolveGitHeadRevisionForBinding`|fn|priv|1733-1743|Finalizes one prompt orchestration at its terminal agent event from the recorded terminal candidate.|REQ-208, REQ-209, REQ-227, REQ-228, REQ-229, REQ-230, REQ-354, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-656, REQ-681, REQ-712, REQ-796|
|`resolveCanonicalSessionId`|fn|priv|1745-1756|||
|`sm`|fn|priv|1746|||
|`resolveAuthorizedBaseSessionId`|fn|priv|1758-1763|||
|`countSessionBranchCompactions`|fn|priv|1765-1777|||
|`branch`|fn|priv|1766|||
|`finalizePromptOrchestration`|fn|priv|1779-1970|||
|`finalizeMatchedPromptSuccess`|fn|priv|1982-2109|Finalizes a matched successful worktree-backed prompt at the current lifecycle point.|REQ-208, REQ-228, REQ-229, REQ-230, REQ-282, REQ-291, REQ-292, REQ-354, REQ-355, REQ-368, REQ-370, REQ-371, REQ-372, REQ-665, REQ-666, REQ-667, REQ-668, REQ-718, REQ-719|
|`concatenateAssistantTextBlocks`|fn|priv|2117-2138|Concatenates the text content blocks of one assistant message.||
|`buildAgentEndOutputText`|fn|priv|2147-2164|Extracts the final agent output text for prompt-end `%%OUTPUT%%` substitution.|REQ-443, REQ-444|
|`buildAgentFinalOutputInspectionText`|fn|priv|2173-2193|Extracts the final-output inspection text of the terminal `agent_end` payload.|REQ-653, REQ-654|
|`buildPromptJsonRepairKey`|fn|priv|2201-2203|Computes the stable per-run key used to bound automatic JSON-repair follow-ups.|REQ-974|
|`clearPromptJsonRepairAttempt`|fn|priv|2211-2217|Clears tracked automatic JSON-repair attempts for one prompt run or all runs.|REQ-974|
|`maybeDispatchJsonRepairFollowUp`|fn|priv|2230-2257|Attempts to queue at most one bounded JSON-repair follow-up turn for an invalid completed run.|REQ-974|
|`handleExtensionStatusEvent`|fn|priv|2271-2668|Handles one intercepted pi lifecycle hook for pi-usereq status updates.|REQ-117, REQ-118, REQ-119, REQ-131, REQ-132, REQ-133, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-176, REQ-178, REQ-184, REQ-185, REQ-186, REQ-187, REQ-208, REQ-209, REQ-221, REQ-228, REQ-229, REQ-230, REQ-244, REQ-245, REQ-246, REQ-247, REQ-276, REQ-277, REQ-278, REQ-279, REQ-280, REQ-291, REQ-292, REQ-421, REQ-422, REQ-425, REQ-440, REQ-443, REQ-444, REQ-461, REQ-462, REQ-463, REQ-464, REQ-465, REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-655, REQ-677, REQ-680, REQ-681, REQ-712, REQ-713, REQ-714, REQ-715, REQ-718, REQ-719, REQ-773, REQ-881, REQ-882, REQ-883, REQ-884, REQ-948, REQ-949, REQ-950, REQ-951|
|`registerExtensionStatusHooks`|fn|priv|2684-2703|Registers shared wrappers for every supported pi lifecycle hook.|DES-002, REQ-113, REQ-114, REQ-115, REQ-116, REQ-117|
|`setConfiguredPiUsereqTools`|fn|priv|2713-2716|Replaces the configured active-tool selection and applies it immediately.||
|`getDebugToolToggleNames`|fn|priv|2724-2726|Returns the canonical debug-tool toggle order.|REQ-242|
|`resetDebugConfigToDefaults`|fn|priv|2735-2745|Restores the debug configuration subtree to its documented defaults.|REQ-236, REQ-238, REQ-239, REQ-195, REQ-277, REQ-322, REQ-413, REQ-414, REQ-420|
|`formatDebugMenuSummary`|fn|priv|2753-2759|Formats the top-level Debug summary value.||
|`buildDebugMenuChoice`|fn|priv|2769-2782|Builds one debug-menu row with optional disabled styling.|REQ-241|
|`DEBUG_LOG_ON_STATUS_MENU_TITLE`|const|priv|2788|Defines the settings-menu title shared by every `Log on status` submenu render.||
|`DEBUG_LOG_ON_STATUS_STATE_CHOICE_PREFIX`|const|priv|2794|Defines the choice-identifier prefix of the per-state `Log on status` toggle rows.||
|`buildDebugLogOnStatusMenuChoices`|fn|priv|2803-2829|Builds the shared settings-menu choices for the `Log on status` workflow-state selection submenu.|REQ-897, REQ-193|
|`configureDebugLogOnStatusMenu`|fn|priv|2840-2916|Runs the interactive `Log on status` workflow-state selection submenu.|REQ-192, REQ-193, REQ-195, REQ-238, REQ-897, REQ-898|
|`applySelection`|fn|priv|2845-2849|||
|`applyStateMembership`|fn|priv|2850-2865|||
|`buildDebugMenuChoices`|fn|priv|2925-3039|Builds the shared settings-menu choices for debug logging configuration.|REQ-240, REQ-241, REQ-242, REQ-243, REQ-193, REQ-277, REQ-321, REQ-322, REQ-415, REQ-801, REQ-899|
|`configureDebugMenu`|fn|priv|3050-3250|Runs the interactive Debug submenu.|REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-192, REQ-193, REQ-195, REQ-277, REQ-321, REQ-322, REQ-323, REQ-413, REQ-414, REQ-415, REQ-420, REQ-426, REQ-801|
|`updateDebugToolCommandsEnabled`|fn|priv|3056-3063|||
|`PiNotifyBooleanConfigKey`|type|priv|3256|Represents one persisted boolean notification-setting key.||
|`PiNotifyEventBooleanConfigKey`|type|priv|3273|Represents one persisted boolean notification event-toggle key.||
|`PiNotifyEventId`|type|priv|3282|Represents one shared prompt-end event identifier used by notification menus.||
|`PiNotifyEventRowDefinition`|iface|priv|3288-3292|Describes one shared prompt-end event row rendered inside notification event submenus.||
|`PiNotifyEventMenuDefinition`|iface|priv|3298-3304|Describes one notification-system event submenu contract.||
|`togglePiNotifyFlag`|fn|priv|3313-3316|Flips one persisted boolean notification setting.||
|`resetPiNotifyConfigToDefaults`|fn|priv|3325-3349|Restores notification-related settings to their documented defaults.|REQ-174, REQ-178, REQ-184, REQ-195, REQ-196|
|`formatPiNotifyPushoverPriority`|fn|priv|3358-3360|Formats one persisted Pushover priority for menu display.|REQ-172|
|`PI_NOTIFY_EVENT_ROW_DEFINITIONS`|const|priv|3367|Defines the shared prompt-end event rows reused across notification submenus.|REQ-188, REQ-198|
|`PI_NOTIFY_BOOT_SOUND_LABEL`|const|priv|3434|Defines the canonical label used for persisted boot-sound menu rows.|REQ-149, REQ-179|
|`formatPiNotifyEventMenuSummary`|fn|priv|3444-3452|Formats the top-level summary value for one notification event submenu.|REQ-198|
|`buildPiNotifyEventLauncherChoice`|fn|priv|3462-3472|Builds the top-level launcher row for one notification event submenu.|REQ-181, REQ-183, REQ-165, REQ-198|
|`buildPiNotifyEventMenuChoices`|fn|priv|3482-3498|Builds the shared settings-menu choices for one notification event submenu.|REQ-188, REQ-193, REQ-198|
|`resetPiNotifyEventMenuToDefaults`|fn|priv|3508-3516|Restores one notification event submenu to its documented defaults.|REQ-174, REQ-178, REQ-184, REQ-195|
|`resolvePiNotifyEventLabel`|fn|priv|3526-3533|Resolves the human-readable event label for one event-toggle config key.|REQ-188, REQ-198|
|`configurePiNotifyEventMenu`|fn|priv|3544-3620|Runs one dedicated notification event submenu.|REQ-188, REQ-192, REQ-193, REQ-195, REQ-198|
|`buildPiNotifyPushoverRows`|fn|priv|3629-3679|Builds the direct Pushover rows rendered inside `Notifications`.|REQ-163, REQ-165, REQ-172, REQ-184, REQ-185, REQ-198, REQ-234, REQ-235, REQ-443, REQ-444, REQ-446|
|`selectPiNotifyPushoverPriority`|fn|priv|3689-3717|Opens the shared settings-menu selector for Pushover priority.|REQ-172, REQ-192|
|`buildPiNotifyMenuChoices`|fn|priv|3726-3784|Builds the shared settings-menu choices for notification configuration.|REQ-137, REQ-149, REQ-150, REQ-151, REQ-152, REQ-163, REQ-164, REQ-165, REQ-172, REQ-179, REQ-181, REQ-183, REQ-188, REQ-193, REQ-198, REQ-234, REQ-235, REQ-289|
|`selectPiNotifySoundLevel`|fn|priv|3794-3834|Opens the shared settings-menu selector for the persisted boot sound level.|REQ-131, REQ-179, REQ-192, REQ-289|
|`configurePiNotifyMenu`|fn|priv|3844-4130|Runs the interactive notification-configuration menu.|REQ-131, REQ-133, REQ-134, REQ-137, REQ-163, REQ-164, REQ-165, REQ-172, REQ-179, REQ-181, REQ-183, REQ-184, REQ-188, REQ-192, REQ-193, REQ-195, REQ-196, REQ-198, REQ-234, REQ-235, REQ-288, REQ-289|
|`registerPiNotifyShortcut`|fn|priv|4145-4168|Registers the configurable notification-sound shortcut when supported.|REQ-134, REQ-180, REQ-286, REQ-287|
|`PromptModelSelectionApiSurface`|type|priv|4174|Describes the loosely-typed pi extension API surface required by model re-application.||
|`PromptModelSelectionContextSurface`|type|priv|4184|Describes the loosely-typed context surface required by model re-application.||
|`resolveCurrentModelSelection`|fn|priv|4197-4213|Captures the active model provider and identifier from one loosely-typed context model.|REQ-366|
|`resolveCurrentThinkingLevel`|fn|priv|4223-4241|Captures the active thinking level from the runtime API or fallback context.|REQ-366, REQ-371|
|`resolvePromptCommandModelSurface`|fn|priv|4251-4275|Builds the loosely-typed model-selection surface from the runtime API plus context.|REQ-367, REQ-370, REQ-371|
|`reapplyCapturedPromptModelSelection`|fn|priv|4287-4303|Re-applies one captured model selection onto the active post-switch session.|REQ-367, REQ-368, REQ-369, REQ-370, REQ-371, REQ-372|
|`resolveReqWtdPromptRequest`|fn|priv|4311-4337|Resolves the prompt execution plan targeted by `req-wtd` worktree disposal.||
|`isWorktreeBacked`|fn|priv|4314-4321|||
|`registerReqWtdCommand`|fn|priv|4347-4427|Registers the specialized `req-wtd` slash command.|REQ-308, REQ-309, REQ-310, REQ-311, REQ-369, REQ-447, REQ-441, REQ-656, REQ-663, REQ-670, REQ-775, REQ-815, REQ-816, REQ-817, REQ-818, REQ-819, REQ-820, REQ-821|
|`wtdCommandHandler`|fn|priv|4351-4422|||
|`registerReqReferencesCommand`|fn|priv|4437-4504|Registers the specialized `req-references` slash command.|REQ-200, REQ-221, REQ-224, REQ-298, REQ-299, REQ-300, REQ-301, REQ-302, REQ-303, REQ-436, REQ-437, REQ-438, REQ-441, REQ-447, REQ-663|
|`referencesCommandHandler`|fn|priv|4441-4498|||
|`registerReqRenumberCommand`|fn|priv|4514-4567|Registers the specialized non-agentic `req-renumber` slash command.|DES-052, REQ-200, REQ-221, REQ-224, REQ-663, REQ-972, REQ-973|
|`renumberCommandHandler`|fn|priv|4518-4561|||
|`registerReqAuditCommand`|fn|priv|4577-4628|Registers the specialized non-agentic `req-audit` slash command.|DES-049, REQ-221, REQ-224, REQ-439, REQ-441, REQ-447, REQ-635, REQ-663, REQ-842, REQ-843, REQ-844, REQ-845, REQ-846, REQ-847, REQ-848, REQ-911, REQ-912|
|`auditCommandHandler`|fn|priv|4581-4623|||
|`registerReqContinueCommand`|fn|priv|4638-4715|Registers the specialized `req-continue` slash command.|DES-040, REQ-656, REQ-659, REQ-660, REQ-661, REQ-662, REQ-663, REQ-664, REQ-670, REQ-738, REQ-739, REQ-740, REQ-741, REQ-911, REQ-912|
|`continueCommandHandler`|fn|priv|4642-4710|||
|`registerReqPrintResultCommand`|fn|priv|4724-4744|Registers the specialized non-agentic `req-print-result` slash command.|REQ-655, REQ-663, REQ-776, REQ-777, REQ-778, REQ-779, REQ-780|
|`printResultCommandHandler`|fn|priv|4725-4739|||
|`registerPromptCommands`|fn|priv|4754-5035|Registers bundled prompt-backed commands with the extension.|REQ-004, REQ-067, REQ-068, REQ-169, REQ-200, REQ-201, REQ-202, REQ-203, REQ-206, REQ-207, REQ-219, REQ-220, REQ-221, REQ-224, REQ-225, REQ-226, REQ-227, REQ-245, REQ-246, REQ-247, REQ-277, REQ-281, REQ-377, REQ-416, REQ-417, REQ-418, REQ-427, REQ-428, REQ-621, REQ-622, REQ-623, REQ-649, REQ-663, REQ-669, REQ-774, REQ-781, REQ-792, REQ-794, REQ-795, REQ-823, REQ-824, REQ-825, REQ-826, REQ-827, REQ-828, REQ-829|
|`resolveActiveVerificationSessionContext`|fn|priv|5045-5065|Registers pi-usereq agent tools exposed to the model.|REQ-005, REQ-010, REQ-011, REQ-014, REQ-017, REQ-044, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073, REQ-074, REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080, REQ-089, REQ-090, REQ-091, REQ-092, REQ-093, REQ-094, REQ-095, REQ-096, REQ-097, REQ-098, REQ-099, REQ-100, REQ-101, REQ-102, REQ-293, REQ-294, REQ-295, REQ-296, REQ-297|
|`recordHostVerificationToolOutcome`|fn|priv|5067-5103|||
|`registerAgentTools`|fn|priv|5105-5671|||
|`buildPiUsereqToolsMenuChoices`|fn|priv|5681-5706|Builds the shared settings-menu choices for startup-tool management.|REQ-007, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193|
|`buildPiUsereqToolToggleChoices`|fn|priv|5716-5730|Builds the shared settings-menu choices for per-tool startup toggles.|REQ-007, REQ-151, REQ-152, REQ-153, REQ-154, REQ-231, REQ-232|
|`configurePiUsereqToolsMenu`|fn|priv|5741-5858|Runs the interactive active-tool configuration menu.|REQ-007, REQ-063, REQ-064, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193, REQ-231, REQ-232|
|`getStaticCheckLanguageConfigForMenu`|fn|priv|5867-5872|Resolves one static-check language config for menu rendering.||
|`countConfiguredStaticCheckLanguages`|fn|priv|5880-5882|Counts languages that currently expose at least one configured checker.||
|`countEnabledStaticCheckLanguages`|fn|priv|5890-5892|Counts languages whose static-check enable flag is on.||
|`resetStaticCheckConfig`|fn|priv|5901-5903|Restores the documented static-check default configuration.|REQ-250, REQ-251, REQ-348, REQ-835, REQ-836|
|`formatStaticCheckLanguagesSummary`|fn|priv|5911-5913|Summarizes enabled and configured static-check languages.||
|`buildStaticCheckMenuChoices`|fn|priv|5922-5966|Builds the shared settings-menu choices for static-check management.|REQ-008, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-160, REQ-193, REQ-248, REQ-345, REQ-347|
|`buildSupportedStaticCheckLanguageChoices`|fn|priv|5974-5991|Builds the shared settings-menu choices for supported static-check languages.||
|`buildConfiguredStaticCheckLanguageChoices`|fn|priv|5999-6016|Builds the shared settings-menu choices for configured static-check languages.||
|`formatStaticCheckCheckerEntry`|fn|priv|6024-6028|Formats one static-check checker entry as a compact command summary.||
|`formatStaticCheckLanguageCheckerSummary`|fn|priv|6037-6043|Summarizes every configured checker for one language as a delimited command list.||
|`buildStaticCheckViewChoices`|fn|priv|6052-6097|Builds the shared settings-menu choices for the read-only static-check inspection submenu.|REQ-346|
|`buildStaticCheckRemovalConfirmationChoices`|fn|priv|6107-6145|Builds the confirmation submenu choices for removing one configured static-check language.|REQ-349|
|`confirmStaticCheckRemoval`|fn|priv|6156-6167|Opens one explicit removal-confirmation submenu for a configured static-check language.|REQ-349|
|`configureStaticCheckMenu`|fn|priv|6177-6356|Runs the interactive static-check configuration menu.|REQ-008, REQ-151, REQ-152, REQ-153, REQ-154, REQ-160, REQ-193, REQ-195, REQ-248, REQ-253, REQ-345, REQ-346, REQ-347, REQ-348, REQ-349, REQ-835, REQ-836|
|`formatContextFilesSummary`|fn|priv|6367-6382|Summarizes the `Context Files` flag state with measured sizes and context occupancy for the top-level menu value column.|REQ-327, REQ-376, REQ-402, REQ-403, REQ-404, REQ-405, REQ-768|
|`buildContextFilesMenuChoices`|fn|priv|6393-6436|Builds the shared settings-menu choices for the `Context Files` submenu.|REQ-327, REQ-328, REQ-333, REQ-375, REQ-403, REQ-404, REQ-406, REQ-412, REQ-769|
|`configureContextFilesMenu`|fn|priv|6448-6508|Runs the `Context Files` configuration submenu.|REQ-327, REQ-328, REQ-333, REQ-406|
|`setFlag`|fn|priv|6455-6459|||
|`buildPiUsereqMenuChoices`|fn|priv|6519-6625|Builds the shared settings-menu choices for the top-level pi-usereq configuration UI.|REQ-006, REQ-137, REQ-150, REQ-151, REQ-152, REQ-190, REQ-191, REQ-197, REQ-204, REQ-205, REQ-212, REQ-215, REQ-216, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-314, REQ-318, REQ-319, REQ-320, REQ-326, REQ-376, REQ-405, CTN-001|
|`buildSrcDirMenuChoices`|fn|priv|6634-6652|Builds the shared settings-menu choices for source-directory management.|REQ-006, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193|
|`buildSrcDirRemovalChoices`|fn|priv|6661-6673|Builds the shared settings-menu choices for removing one source-directory entry.|REQ-006, REQ-151, REQ-152, REQ-153, REQ-154|
|`configurePiUsereq`|fn|priv|6684-6947|Runs the top-level pi-usereq configuration menu.|REQ-006, REQ-137, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-190, REQ-191, REQ-192, REQ-194, REQ-195, REQ-204, REQ-205, REQ-212, REQ-215, REQ-216, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-314, REQ-318, REQ-319, REQ-320, REQ-326, REQ-327, REQ-328, REQ-333, REQ-952, REQ-953, CTN-001|
|`persistConfigChange`|fn|priv|6699-6704|||
|`registerConfigCommands`|fn|priv|6957-6967|Registers configuration-management commands.|REQ-006|
|`activatePiUsereqExtension`|fn|priv|6976-7006|Activates the complete pi-usereq extension surface.|DES-002, DES-015, DES-030, DES-040, REQ-004, REQ-005, REQ-009, REQ-044, REQ-067, REQ-068, REQ-109, REQ-111, REQ-112, REQ-113, REQ-114, REQ-115, REQ-116, REQ-117, REQ-118, REQ-119, REQ-120, REQ-121, REQ-122, REQ-123, REQ-124, REQ-125, REQ-126, REQ-127, REQ-128, REQ-131, REQ-132, REQ-133, REQ-134, REQ-137, REQ-159, REQ-163, REQ-164, REQ-165, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-174, REQ-179, REQ-180, REQ-184, REQ-188, REQ-190, REQ-191, REQ-192, REQ-193, REQ-194, REQ-195, REQ-196, REQ-197, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-244, REQ-245, REQ-246, REQ-247, REQ-298, REQ-299, REQ-300, REQ-301, REQ-302, REQ-303, REQ-308, REQ-309, REQ-310, REQ-311, REQ-369, REQ-815, REQ-816, REQ-817, REQ-818, REQ-819, REQ-820, REQ-821, REQ-323, REQ-324, REQ-325, REQ-326, REQ-327, REQ-456, REQ-504, REQ-505, REQ-506, REQ-507, REQ-516, REQ-517, REQ-518, REQ-519, REQ-520, REQ-653, REQ-656, REQ-659, REQ-663, REQ-776, REQ-777, REQ-778, REQ-779, REQ-780|
|`piUsereqExtension`|fn|pub|7015-7025|Registers the complete pi-usereq extension at most once per installation in one pi host process.|DES-002, REQ-004, REQ-005, REQ-009, REQ-044|

---

## Requirement Traceability Index

| Requirement | Implementing Symbols |
|---|---|
| `CTN-001` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/config.ts#UseReqLocalConfig (L99-104)`, `src/core/config.ts#UseReqConfig (L157)`, `src/core/config.ts#DEFAULT_DOCS_DIR (L164)`, `src/core/config.ts#getProjectConfigPath (L380-382)`, `src/core/config.ts#normalizeLocalConfigPayload (L429-437)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadLocalConfig (L627-629)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedLocalConfig (L664-685)`, `src/core/config.ts#getPersistedLocalConfigPayload (L760-762)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/core/path-context.ts#PROJECT_CONFIG_FILENAME (L18)`, `src/core/path-context.ts#getProjectConfigPath (L249-251)`, `src/core/path-context.ts#buildRuntimePathContext (L473-482)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)`, `src/index.ts#saveProjectConfig (L612-615)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `CTN-011` | `src/core/config.ts#GUIDELINE_FILE_LANGUAGES (L846)` |
| `CTN-012` | `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)` |
| `CTN-013` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_ENABLED (L25)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_STATUS_CHANGES (L141)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_WORKFLOW_EVENTS (L148)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_ENABLED (L162)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_LOG_PATH (L169)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_LOG_ON_STATUS (L211)` |
| `CTN-014` | `src/core/config.ts#normalizePersistedDir (L401-403)`, `src/core/config.ts#normalizePersistedDirArray (L412-420)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_LOG_PATH (L169)`, `src/core/debug-runtime.ts#normalizeDebugPromptsLogPath (L351-357)` |
| `CTN-017` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)` |
| `CTN-018` | `src/core/config.ts#UseReqGlobalConfig (L111-150)`, `src/core/config.ts#UseReqConfig (L157)`, `src/core/config.ts#DEFAULT_AUTO_GIT_COMMIT (L312)`, `src/core/config.ts#DEFAULT_GIT_WORKTREE_ENABLED (L328)`, `src/core/config.ts#DEFAULT_GIT_WORKTREE_PREFIX (L358)`, `src/core/config.ts#getGlobalConfigPath (L390-392)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#getPersistedGlobalConfigPayload (L771-773)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/core/path-context.ts#GLOBAL_CONFIG_RELATIVE_PATH (L25)`, `src/core/path-context.ts#getGlobalConfigPath (L259-261)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `CTN-019` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED (L155)`, `src/core/debug-runtime.ts#normalizeDebugToolCommandsEnabled (L329-331)` |
| `CTN-022` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelection (L88-91)` |
| `CTN-023` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)` |
| `CTN-024` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)` |
| `DES-002` | `src/core/extension-instance-guard.ts#claimPiUsereqExtensionActivation (L69-82)`, `src/core/extension-instance-guard.ts#releasePiUsereqExtensionActivation (L92-99)`, `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)`, `src/index.ts#piUsereqExtension (L7015-7025)` |
| `DES-003` | `src/core/source-analyzer.ts#normalizeSourceLines (L127-132)`, `src/core/source-analyzer.ts#SourceAnalyzer.scanBraceBlockEnd (L1606-1683)` |
| `DES-010` | `src/core/extension-status.ts#createPiUsereqStatusController (L1076-1103)` |
| `DES-015` | `src/index.ts#registerDebugToolCommands (L563-602)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `DES-016` | `src/core/command-report-entry.ts#PromptCommandSummaryEntryData (L219-221)`, `src/core/command-report-entry.ts#appendPromptCommandSummaryEntry (L239-255)`, `src/core/command-report-entry.ts#registerPromptCommandSummaryEntryRenderer (L279-285)`, `src/core/prompts.ts#PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE (L589)`, `src/index.ts#deliverPromptCommand (L1130-1192)` |
| `DES-018` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)` |
| `DES-019` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)` |
| `DES-021` | `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)` |
| `DES-026` | `src/cli.ts#main (L260-329)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `DES-027` | `src/cli.ts#main (L260-329)` |
| `DES-030` | `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `DES-031` | `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `DES-032` | `src/core/config-cli.ts#<file> (1)` |
| `DES-034` | `src/cli.ts#main (L260-329)`, `src/core/config-cli.ts#<file> (1)` |
| `DES-037` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `DES-038` | `src/core/bin-deploy.ts#isPiPackageInstallation (L143-158)` |
| `DES-040` | `src/core/next-workflow.ts#<file> (1)`, `src/index.ts#registerReqContinueCommand (L4638-4715)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `DES-042` | `src/core/agent-final-output.ts#<file> (1)` |
| `DES-043` | `src/core/config-cli.ts#<file> (1)` |
| `DES-044` | `src/core/result-json-validator.ts#<file> (1)` |
| `DES-045` | `src/core/package-manager.ts#migratePackageManagerExtensionChangelogVersion (L1082-1086)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `DES-047` | `src/core/prompt-command-args.ts#<file> (1)` |
| `DES-048` | `src/core/req-wtd-command.ts#<file> (1)` |
| `DES-049` | `src/core/req-audit-command.ts#<file> (1)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `DES-051` | `src/core/srs-tools.ts#<file> (1)` |
| `DES-052` | `src/core/req-renumber-command.ts#<file> (1)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)` |
| `DES-053` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#PromptsContractVerificationResult (L134-148)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)`, `src/core/prompts-contract-verifier.ts#runVerifyPromptsContractCli (L1546-1551)` |
| `DES-054` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VerificationStatusSummary (L136-147)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)`, `src/core/verification-ledger.ts#executeVerificationAction (L1189-1213)` |
| `PRJ-002` | `src/core/package-manager.ts#PackageManagerHelpSection (L1393-1398)`, `src/core/package-manager.ts#PACKAGE_MANAGER_HELP_SECTIONS (L1536)` |
| `PRJ-009` | `src/cli.ts#main (L260-329)` |
| `PRJ-010` | `src/core/config-cli.ts#<file> (1)`, `src/core/package-manager.ts#PackageManagerHelpSection (L1393-1398)`, `src/core/package-manager.ts#PACKAGE_MANAGER_HELP_SECTIONS (L1536)` |
| `REQ-002` | `src/core/config.ts#GUIDELINE_FILE_LANGUAGES (L846)`, `src/core/prompts.ts#applyReplacements (L380-393)`, `src/core/prompts.ts#buildPromptReplacements (L461-474)`, `src/core/prompts.ts#normalizeInlinePromptPlaceholders (L510-522)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-003` | `src/core/prompts.ts#adaptPromptForInternalTools (L364-370)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-004` | `src/core/extension-instance-guard.ts#claimPiUsereqExtensionActivation (L69-82)`, `src/core/prompt-front-matter.ts#resolvePromptDescription (L157-161)`, `src/index.ts#deliverPromptCommand (L1130-1192)`, `src/index.ts#resolvePromptCommandDescription (L1322-1326)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)`, `src/index.ts#piUsereqExtension (L7015-7025)` |
| `REQ-005` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)`, `src/index.ts#piUsereqExtension (L7015-7025)` |
| `REQ-006` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#buildSrcDirRemovalChoices (L6661-6673)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#registerConfigCommands (L6957-6967)` |
| `REQ-007` | `src/core/pi-usereq-tools.ts#buildPiUsereqStartupToolSortKey (L262-270)`, `src/core/pi-usereq-tools.ts#comparePiUsereqStartupToolNames (L280-295)`, `src/index.ts#getPiUsereqStartupTools (L1527-1535)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)` |
| `REQ-008` | `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-009` | `src/core/extension-instance-guard.ts#claimPiUsereqExtensionActivation (L69-82)`, `src/core/extension-instance-guard.ts#releasePiUsereqExtensionActivation (L92-99)`, `src/core/extension-status.ts#shouldResetWorkflowStateOnSessionStart (L611-614)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#applyConfiguredPiUsereqTools (L1557-1574)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)`, `src/index.ts#piUsereqExtension (L7015-7025)` |
| `REQ-010` | `src/core/token-counter.ts#countFilesMetrics (L546-588)`, `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-011` | `src/core/tool-runner.ts#runFilesSummarize (L289-295)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-012` | `src/core/compress-files.ts#compressFiles (L33-71)`, `src/core/compress.ts#buildCompressedLineEntry (L232-243)`, `src/core/compress.ts#canStartJsRegexLiteral (L284-312)`, `src/core/compress.ts#stripJsTsCommentsFromLine (L322-324)`, `src/core/compress.ts#compressSourceDetailed (L441-640)`, `src/core/compress.ts#compressSource (L651-653)`, `src/core/compress.ts#compressFileDetailed (L664-671)`, `src/core/compress.ts#compressFile (L682-684)`, `src/core/source-analyzer.ts#SourceAnalyzer.scanHdlBlockEnd (L1482-1593)`, `src/core/tool-runner.ts#runFilesCompress (L306-308)`, `src/core/tool-runner.ts#runCompress (L396-401)` |
| `REQ-013` | `src/core/find-constructs.ts#buildConstructLineEntries (L169-180)`, `src/core/find-constructs.ts#formatConstruct (L190-207)`, `src/core/find-constructs.ts#searchConstructsInFiles (L220-285)`, `src/core/source-analyzer.ts#SourceAnalyzer.scanHdlBlockEnd (L1482-1593)`, `src/core/tool-runner.ts#runFilesSearch (L319-325)`, `src/core/tool-runner.ts#runSearch (L415-424)` |
| `REQ-014` | `src/core/tool-runner.ts#runSummarize (L337-348)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-015` | `src/core/tool-runner.ts#runCompress (L396-401)` |
| `REQ-016` | `src/core/tool-runner.ts#runSearch (L415-424)` |
| `REQ-017` | `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-019` | `src/core/config.ts#getActiveStaticCheckEntries (L296-305)` |
| `REQ-023` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)`, `src/core/static-check.ts#isStaticCheckEntryExecutableAvailable (L1061-1070)` |
| `REQ-030` | `src/core/config.ts#getProjectConfigPath (L380-382)`, `src/core/path-context.ts#PROJECT_CONFIG_FILENAME (L18)`, `src/core/path-context.ts#getProjectConfigPath (L249-251)`, `src/core/path-context.ts#buildRuntimePathContext (L473-482)`, `src/index.ts#loadProjectConfig (L484-487)` |
| `REQ-032` | `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-033` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-034` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-035` | `src/cli.ts#loadMutableProjectConfig (L212-216)`, `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)` |
| `REQ-036` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/static-check.ts#buildStaticCheckEntryIdentity (L237-242)` |
| `REQ-037` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/static-check.ts#validateStaticCheckEntry (L252-263)`, `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)` |
| `REQ-044` | `src/core/extension-instance-guard.ts#claimPiUsereqExtensionActivation (L69-82)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)`, `src/index.ts#piUsereqExtension (L7015-7025)` |
| `REQ-063` | `src/core/pi-usereq-tools.ts#PI_USEREQ_EMBEDDED_TOOL_NAMES (L36)`, `src/index.ts#getPiUsereqStartupTools (L1527-1535)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)` |
| `REQ-064` | `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES (L54)`, `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES (L80)`, `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_ENABLED_TOOL_SET (L90)`, `src/core/pi-usereq-tools.ts#normalizeEnabledPiUsereqTools (L243-253)`, `src/index.ts#applyConfiguredPiUsereqTools (L1557-1574)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)` |
| `REQ-066` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)` |
| `REQ-067` | `src/index.ts#deliverPromptCommand (L1130-1192)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-068` | `src/core/prompt-command-runtime.ts#switchPromptCommandSession (L890-919)`, `src/index.ts#deliverPromptCommand (L1130-1192)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-069` | `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-070` | `src/core/token-counter.ts#countFilesMetrics (L546-588)`, `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-071` | `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-072` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-073` | `src/core/token-counter.ts#countFilesMetrics (L546-588)`, `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-074` | `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-075` | `src/core/token-counter.ts#buildTokenToolPayload (L597-670)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-076` | `src/core/tool-runner.ts#runFilesSummarize (L289-295)`, `src/core/tool-runner.ts#runSummarize (L337-348)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-077` | `src/core/tool-runner.ts#runFilesSummarize (L289-295)`, `src/core/tool-runner.ts#runSummarize (L337-348)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-078` | `src/core/doxygen-parser.ts#structureDoxygenFields (L356-385)`, `src/core/tool-runner.ts#runFilesSummarize (L289-295)`, `src/core/tool-runner.ts#runSummarize (L337-348)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-079` | `src/core/tool-runner.ts#runFilesSummarize (L289-295)`, `src/core/tool-runner.ts#runSummarize (L337-348)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-080` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-083` | `src/core/compress-files.ts#compressFiles (L33-71)`, `src/core/tool-runner.ts#runFilesCompress (L306-308)`, `src/core/tool-runner.ts#runCompress (L396-401)` |
| `REQ-089` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-090` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-091` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-092` | `src/core/find-constructs.ts#buildConstructLineEntries (L169-180)`, `src/core/find-constructs.ts#formatConstruct (L190-207)`, `src/core/find-constructs.ts#searchConstructsInFiles (L220-285)`, `src/core/tool-runner.ts#runFilesSearch (L319-325)`, `src/core/tool-runner.ts#runSearch (L415-424)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-093` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-094` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-095` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-096` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-097` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-098` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-099` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-100` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-101` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-102` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-103` | `src/core/config.ts#GUIDELINE_FILE_LANGUAGES (L846)` |
| `REQ-104` | `src/core/config.ts#UseReqLocalConfig (L99-104)`, `src/core/config.ts#normalizePersistedDir (L401-403)`, `src/core/config.ts#normalizePersistedDirArray (L412-420)`, `src/core/config.ts#normalizeLocalConfigPayload (L429-437)`, `src/core/config.ts#loadLocalConfig (L627-629)`, `src/core/config.ts#buildPersistedLocalConfig (L664-685)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-105` | `src/core/runtime-project-paths.ts#resolveRuntimeGitPath (L61-68)` |
| `REQ-106` | `src/core/config.ts#GUIDELINE_FILE_LANGUAGES (L846)` |
| `REQ-107` | `src/core/config.ts#GUIDELINE_FILE_LANGUAGES (L846)` |
| `REQ-108` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-109` | `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-111` | `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-112` | `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)`, `src/core/extension-status.ts#formatExtensionIdentityStatusField (L957-962)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-113` | `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-114` | `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-115` | `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-116` | `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-117` | `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerExtensionStatusHooks (L2684-2703)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-118` | `src/core/extension-status.ts#refreshContextUsage (L718-723)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-119` | `src/core/extension-status.ts#refreshContextUsage (L718-723)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-120` | `src/core/extension-status.ts#formatExtensionIdentityStatusField (L957-962)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-121` | `src/core/extension-status.ts#PI_USEREQ_STATUS_BRANCH_PREFIX (L651)`, `src/core/extension-status.ts#resolveStatusBranchValue (L660-662)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/runtime-project-paths.ts#resolveRuntimeGitBranchName (L106-127)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-122` | `src/core/extension-status.ts#resolveContextUsageIconText (L732-749)`, `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-123` | `src/core/extension-status.ts#formatElapsedStatusValue (L837-843)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#syncPiUsereqStatusTicker (L1039-1068)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-124` | `src/core/extension-status.ts#formatStatusDuration (L783-795)`, `src/core/extension-status.ts#formatElapsedStatusValue (L837-843)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-125` | `src/core/extension-status.ts#formatStatusDuration (L783-795)`, `src/core/extension-status.ts#formatElapsedStatusValue (L837-843)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-126` | `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-127` | `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-128` | `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-131` | `src/core/pi-notify.ts#normalizePiNotifySoundLevel (L190-194)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#selectPiNotifySoundLevel (L3794-3834)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-132` | `src/core/pi-notify.ts#runPiNotifySoundCommand (L766-773)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-133` | `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_SOUND_LOW_CMD (L59)`, `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_SOUND_MID_CMD (L66)`, `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD (L73)`, `src/core/pi-notify.ts#normalizePiNotifyCommand (L217-219)`, `src/core/pi-notify.ts#runPiNotifySoundCommand (L766-773)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-134` | `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_SOUND_TOGGLE_SHORTCUT (L45)`, `src/core/pi-notify.ts#normalizePiNotifyShortcut (L203-207)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#registerPiNotifyShortcut (L4145-4168)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-137` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-145` | `src/core/runtime-project-paths.ts#isInsideGitRepo (L33-36)`, `src/core/runtime-project-paths.ts#resolveGitRoot (L46-52)`, `src/core/runtime-project-paths.ts#resolveRuntimeGitPath (L61-68)`, `src/index.ts#loadProjectConfig (L484-487)` |
| `REQ-146` | `src/cli.ts#loadMutableProjectConfig (L212-216)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)`, `src/index.ts#loadProjectConfig (L484-487)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-149` | `src/index.ts#PI_NOTIFY_BOOT_SOUND_LABEL (L3434)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)` |
| `REQ-150` | `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-151` | `src/core/settings-menu.ts#buildFallbackPiUsereqSettingsListTheme (L85-97)`, `src/core/settings-menu.ts#buildPiUsereqSettingsListTheme (L110-124)`, `src/core/settings-menu.ts#formatPiUsereqSettingsMenuTitle (L136-141)`, `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#buildSrcDirRemovalChoices (L6661-6673)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-152` | `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#buildSrcDirRemovalChoices (L6661-6673)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-153` | `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#buildSrcDirRemovalChoices (L6661-6673)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-154` | `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#buildSrcDirRemovalChoices (L6661-6673)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-156` | `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/settings-menu.ts#buildFallbackPiUsereqSettingsListTheme (L85-97)`, `src/core/settings-menu.ts#buildPiUsereqSettingsListTheme (L110-124)`, `src/core/settings-menu.ts#formatPiUsereqSettingsMenuTitle (L136-141)`, `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)` |
| `REQ-159` | `src/core/extension-status.ts#reconcileReboundOrchestrationElapsedState (L249-259)`, `src/core/extension-status.ts#freezeAdoptedTerminalOrchestrationElapsed (L269-280)`, `src/core/extension-status.ts#closeInFlightOrchestration (L546-558)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-160` | `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-163` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#normalizePiNotifyPushoverCredential (L351-353)`, `src/core/pi-notify.ts#formatPiNotifyPushoverStatus (L384-386)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-164` | `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-165` | `src/index.ts#buildPiNotifyEventLauncherChoice (L3462-3472)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-166` | `src/core/pi-notify.ts#shouldRunPiNotifyPushover (L784-798)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-167` | `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyPushoverRequest (L897-916)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-168` | `src/core/pi-notify.ts#hasPiNotifyPushoverCredentials (L337-342)`, `src/core/pi-notify.ts#shouldRunPiNotifyPushover (L784-798)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-169` | `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/core/pi-notify.ts#formatPiNotifyResult (L504-513)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyInstallPath (L596-601)`, `src/core/pi-notify.ts#substitutePiNotifyShellTemplate (L613-625)`, `src/core/pi-notify.ts#runPiNotifyCommand (L701-714)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-172` | `src/core/pi-notify.ts#normalizePiNotifyPushoverPriority (L362-364)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#formatPiNotifyPushoverPriority (L3358-3360)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#selectPiNotifyPushoverPriority (L3689-3717)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-174` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#shouldRunPiNotifyCommand (L677-690)`, `src/index.ts#resetPiNotifyConfigToDefaults (L3325-3349)`, `src/index.ts#resetPiNotifyEventMenuToDefaults (L3508-3516)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-175` | `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_CMD (L52)`, `src/core/pi-notify.ts#normalizePiNotifyCommand (L217-219)`, `src/core/pi-notify.ts#runPiNotifyCommand (L701-714)` |
| `REQ-176` | `src/core/pi-notify.ts#shouldRunPiNotifyCommand (L677-690)`, `src/core/pi-notify.ts#runPiNotifyCommand (L701-714)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-178` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#shouldRunPiNotifySound (L745-756)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#resetPiNotifyConfigToDefaults (L3325-3349)`, `src/index.ts#resetPiNotifyEventMenuToDefaults (L3508-3516)` |
| `REQ-179` | `src/index.ts#PI_NOTIFY_BOOT_SOUND_LABEL (L3434)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#selectPiNotifySoundLevel (L3794-3834)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-180` | `src/core/extension-status.ts#resolvePiUsereqRuntimeSoundLevel (L943-948)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#getPiUsereqRuntimeSoundLevel (L1130-1134)`, `src/core/extension-status.ts#setPiUsereqRuntimeSoundLevel (L1145-1155)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/index.ts#registerPiNotifyShortcut (L4145-4168)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-181` | `src/index.ts#buildPiNotifyEventLauncherChoice (L3462-3472)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-183` | `src/index.ts#buildPiNotifyEventLauncherChoice (L3462-3472)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-184` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#shouldRunPiNotifyPushover (L784-798)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#resetPiNotifyConfigToDefaults (L3325-3349)`, `src/index.ts#resetPiNotifyEventMenuToDefaults (L3508-3516)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-185` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_PUSHOVER_TITLE (L80)`, `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_PUSHOVER_TEXT (L87)`, `src/core/pi-notify.ts#normalizePiNotifyTemplateValue (L229-231)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)` |
| `REQ-186` | `src/core/pi-notify.ts#formatPiNotifyResult (L504-513)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-187` | `src/core/extension-status.ts#persistActiveRunOwnership (L289-291)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/core/pi-notify.ts#formatPiNotifyDuration (L470-475)`, `src/core/pi-notify.ts#formatPiNotifyBasePath (L484-495)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-188` | `src/index.ts#PI_NOTIFY_EVENT_ROW_DEFINITIONS (L3367)`, `src/index.ts#buildPiNotifyEventMenuChoices (L3482-3498)`, `src/index.ts#resolvePiNotifyEventLabel (L3526-3533)`, `src/index.ts#configurePiNotifyEventMenu (L3544-3620)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-190` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-191` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-192` | `src/core/settings-menu.ts#showPiUsereqSettingsMenu (L232-236)`, `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#configurePiNotifyEventMenu (L3544-3620)`, `src/index.ts#selectPiNotifyPushoverPriority (L3689-3717)`, `src/index.ts#selectPiNotifySoundLevel (L3794-3834)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-193` | `src/index.ts#buildTerminalSettingsMenuChoices (L647-658)`, `src/index.ts#buildDebugLogOnStatusMenuChoices (L2803-2829)`, `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiNotifyEventMenuChoices (L3482-3498)`, `src/index.ts#configurePiNotifyEventMenu (L3544-3620)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#buildPiUsereqToolsMenuChoices (L5681-5706)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)`, `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#buildSrcDirMenuChoices (L6634-6652)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-194` | `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-195` | `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#resetPiNotifyConfigToDefaults (L3325-3349)`, `src/index.ts#resetPiNotifyEventMenuToDefaults (L3508-3516)`, `src/index.ts#configurePiNotifyEventMenu (L3544-3620)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-196` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#formatPiNotifyStatus (L373-375)`, `src/index.ts#resetPiNotifyConfigToDefaults (L3325-3349)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-197` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-198` | `src/index.ts#PI_NOTIFY_EVENT_ROW_DEFINITIONS (L3367)`, `src/index.ts#formatPiNotifyEventMenuSummary (L3444-3452)`, `src/index.ts#buildPiNotifyEventLauncherChoice (L3462-3472)`, `src/index.ts#buildPiNotifyEventMenuChoices (L3482-3498)`, `src/index.ts#resolvePiNotifyEventLabel (L3526-3533)`, `src/index.ts#configurePiNotifyEventMenu (L3544-3620)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-199` | `src/core/pi-notify.ts#formatPiNotifyResult (L504-513)`, `src/core/pi-notify.ts#substitutePiNotifyShellTemplate (L613-625)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#runPiNotifyCommand (L701-714)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyPushoverRequest (L897-916)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)` |
| `REQ-200` | `src/core/prompt-command-runtime.ts#validatePromptGitState (L1633-1679)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/core/req-references-command.ts#prepareReqReferencesCommandExecution (L190-203)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-201` | `src/core/prompt-command-runtime.ts#PROMPT_REQUIRED_DOCS (L969)`, `src/core/prompt-command-runtime.ts#getPromptRequiredDocs (L2471-2473)`, `src/core/prompt-command-runtime.ts#validatePromptRequiredDocs (L2486-2537)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/core/req-renumber-command.ts#<file> (1)`, `src/core/req-renumber-command.ts#ReqRenumberCommandPlan (L35-42)`, `src/core/req-renumber-command.ts#prepareReqRenumberCommandExecution (L1043-1076)`, `src/core/req-renumber-command.ts#executeReqRenumberCommandExecution (L1087-1290)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-202` | `src/core/prompt-command-runtime.ts#PROMPT_REQUIRED_DOCS (L969)`, `src/core/prompt-command-runtime.ts#getPromptRequiredDocs (L2471-2473)`, `src/core/prompt-command-runtime.ts#validatePromptRequiredDocs (L2486-2537)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-203` | `src/core/prompt-command-runtime.ts#validatePromptRequiredDocs (L2486-2537)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-204` | `src/core/config.ts#DEFAULT_GIT_WORKTREE_ENABLED (L328)`, `src/core/config.ts#normalizeGitWorktreeEnabled (L336-338)`, `src/core/config.ts#resolveEffectiveGitWorktreeEnabled (L347-352)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-205` | `src/core/config.ts#DEFAULT_GIT_WORKTREE_PREFIX (L358)`, `src/core/config.ts#normalizeGitWorktreePrefix (L366-372)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-206` | `src/core/prompt-command-runtime.ts#PromptRunIdentity (L1735-1741)`, `src/core/prompt-command-runtime.ts#buildPromptRunIdentity (L1752-1764)`, `src/core/prompt-command-runtime.ts#buildPromptWorktreeName (L1904-1914)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-207` | `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-208` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#preservePromptCommandExecutionTranscript (L641-738)`, `src/core/prompt-command-runtime.ts#verifyPromptCommandClosureArtifacts (L806-879)`, `src/core/prompt-command-runtime.ts#resolveCurrentGitBranchName (L1086-1094)`, `src/core/prompt-command-runtime.ts#deletePromptWorktree (L2318-2324)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#shouldIgnoreLatePromptDeliveryFailure (L1203-1219)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-209` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#verifyReadOnlyWorkflowIntegrity (L1145-1184)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)`, `src/core/prompt-command-runtime.ts#redirectPromptCommandExecutionToRetainedWorktree (L2889-2931)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/core/prompts.ts#buildPromptExecutionBlock (L403-427)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#parkPromptOrchestrationError (L1701-1719)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-210` | `src/index.ts#buildStructuredToolRenderResult (L1043-1066)` |
| `REQ-211` | `src/core/prompts.ts#buildPromptReplacements (L461-474)`, `src/core/prompts.ts#renderBundledCommitInstruction (L486-500)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-212` | `src/core/config.ts#DEFAULT_AUTO_GIT_COMMIT (L312)`, `src/core/config.ts#normalizeAutoGitCommit (L320-322)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-213` | `src/core/prompt-command-runtime.ts#executeHostCommitForClosure (L1195-1260)`, `src/core/prompts.ts#renderBundledCommitInstruction (L486-500)`, `src/core/prompts.ts#normalizeInlinePromptPlaceholders (L510-522)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/core/resources.ts#InstalledPromptsContractSummary (L95-106)`, `src/core/resources.ts#readInstalledPromptsContractManifest (L115-142)`, `src/core/resources.ts#hasInstalledPromptCapability (L152-158)` |
| `REQ-214` | `src/core/prompts.ts#renderBundledCommitInstruction (L486-500)`, `src/core/prompts.ts#normalizeInlinePromptPlaceholders (L510-522)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-215` | `src/core/config.ts#resolveEffectiveGitWorktreeEnabled (L347-352)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-216` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-217` | `src/core/extension-status.ts#shouldCloseInFlightOrchestrationOnSessionStart (L419-422)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-219` | `src/core/prompt-command-runtime.ts#verifyPromptCommandClosureArtifacts (L806-879)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-220` | `src/core/prompt-command-runtime.ts#validatePromptGitState (L1633-1679)`, `src/core/prompt-command-runtime.ts#buildPromptWorktreeName (L1904-1914)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)`, `src/core/prompt-command-runtime.ts#deletePromptWorktree (L2318-2324)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompt-command-runtime.ts#abortPromptCommandExecution (L2942-3001)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-221` | `src/core/extension-status.ts#shouldResetWorkflowStateOnSessionStart (L611-614)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)`, `src/index.ts#registerReqAuditCommand (L4577-4628)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-222` | `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)` |
| `REQ-223` | `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/index.ts#parkPromptOrchestrationError (L1701-1719)` |
| `REQ-224` | `src/index.ts#rejectNonIdleReqCommand (L1477-1488)`, `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)`, `src/index.ts#registerReqAuditCommand (L4577-4628)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-225` | `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-226` | `src/core/prompt-command-runtime.ts#abortPromptCommandExecution (L2942-3001)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-227` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/index.ts#deliverPromptCommand (L1130-1192)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-228` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planNonWorktreePostRestore (L481-503)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-229` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planNonWorktreePostRestore (L481-503)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-230` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planNonWorktreePostRestore (L481-503)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-231` | `src/core/pi-usereq-tools.ts#buildPiUsereqStartupToolSortKey (L262-270)`, `src/core/pi-usereq-tools.ts#comparePiUsereqStartupToolNames (L280-295)`, `src/index.ts#getPiUsereqStartupTools (L1527-1535)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)` |
| `REQ-232` | `src/core/pi-usereq-tools.ts#buildPiUsereqStartupToolSortKey (L262-270)`, `src/core/pi-usereq-tools.ts#comparePiUsereqStartupToolNames (L280-295)`, `src/index.ts#getPiUsereqStartupTools (L1527-1535)`, `src/index.ts#buildPiUsereqToolToggleChoices (L5716-5730)`, `src/index.ts#configurePiUsereqToolsMenu (L5741-5858)` |
| `REQ-233` | `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)` |
| `REQ-234` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/pi-notify.ts#hasPiNotifyPushoverCredentials (L337-342)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-235` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/pi-notify.ts#normalizePiNotifyTemplateValue (L229-231)`, `src/core/pi-notify.ts#formatPiNotifyControlSequenceText (L240-274)`, `src/core/pi-notify.ts#parsePiNotifyControlSequenceText (L283-328)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)`, `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-236` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_ENABLED (L25)`, `src/core/debug-runtime.ts#normalizeDebugEnabled (L296-298)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-237` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/debug-runtime.ts#DEBUG_JSON_LOG_FILE_SUFFIX (L505)`, `src/core/debug-runtime.ts#formatDebugJsonLogFileName (L515-517)`, `src/core/debug-runtime.ts#resolveDebugJsonLogFilePath (L528-540)`, `src/core/debug-runtime.ts#appendDebugLogEntry (L679-704)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-238` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DebugWorkflowStateName (L204)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_LOG_ON_STATUS (L211)`, `src/core/debug-runtime.ts#DebugLogOnStatus (L248)`, `src/core/debug-runtime.ts#isDebugWorkflowStateName (L366-368)`, `src/core/debug-runtime.ts#normalizeDebugLogOnStatus (L377-383)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-239` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#normalizeDebugEnabledTools (L433-441)`, `src/core/debug-runtime.ts#normalizeDebugEnabledPrompts (L450-458)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-240` | `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-241` | `src/index.ts#buildDebugMenuChoice (L2769-2782)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-242` | `src/core/debug-runtime.ts#normalizeDebugEnabledTools (L433-441)`, `src/core/debug-runtime.ts#shouldLogDebugTool (L551-559)`, `src/index.ts#getDebugToolToggleNames (L2724-2726)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-243` | `src/core/debug-runtime.ts#DEBUG_PROMPT_NAMES (L270)`, `src/core/debug-runtime.ts#normalizeDebugEnabledPrompts (L450-458)`, `src/core/debug-runtime.ts#shouldLogDebugPrompt (L570-578)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-244` | `src/core/debug-runtime.ts#logDebugToolExecution (L719-741)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-245` | `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowEvent (L607-614)`, `src/core/debug-runtime.ts#logDebugPromptEvent (L757-780)`, `src/core/debug-runtime.ts#logDebugPromptWorkflowEvent (L796-819)`, `src/core/prompt-command-runtime.ts#resolveCurrentGitBranchName (L1086-1094)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)`, `src/core/prompt-command-runtime.ts#deletePromptWorktree (L2318-2324)`, `src/core/prompt-command-runtime.ts#validatePromptRequiredDocs (L2486-2537)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)`, `src/core/prompt-command-runtime.ts#abortPromptCommandExecution (L2942-3001)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#logPromptWorkflowStateChange (L1232-1251)`, `src/index.ts#logPromptWorkflowEvent (L1267-1287)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-246` | `src/core/debug-runtime.ts#shouldLogDebugTool (L551-559)`, `src/core/debug-runtime.ts#shouldLogDebugPrompt (L570-578)`, `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowState (L589-596)`, `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowEvent (L607-614)`, `src/core/debug-runtime.ts#logDebugToolExecution (L719-741)`, `src/core/debug-runtime.ts#logDebugPromptEvent (L757-780)`, `src/core/debug-runtime.ts#logDebugPromptWorkflowEvent (L796-819)`, `src/index.ts#logPromptWorkflowStateChange (L1232-1251)`, `src/index.ts#logPromptWorkflowEvent (L1267-1287)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-247` | `src/core/debug-runtime.ts#matchesDebugWorkflowState (L478-483)`, `src/core/debug-runtime.ts#shouldLogDebugTool (L551-559)`, `src/core/debug-runtime.ts#shouldLogDebugPrompt (L570-578)`, `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowState (L589-596)`, `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowEvent (L607-614)`, `src/core/debug-runtime.ts#logDebugToolExecution (L719-741)`, `src/core/debug-runtime.ts#logDebugPromptEvent (L757-780)`, `src/core/debug-runtime.ts#logDebugPromptWorkflowEvent (L796-819)`, `src/index.ts#logPromptWorkflowStateChange (L1232-1251)`, `src/index.ts#logPromptWorkflowEvent (L1267-1287)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-248` | `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-249` | `src/core/config-cli-schema.ts#createStaticCheckLanguageSections (L415-452)`, `src/core/config.ts#UseReqLocalConfig (L99-104)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/config.ts#normalizeStaticCheckEnabled (L281-286)`, `src/core/config.ts#normalizeLocalConfigPayload (L429-437)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#normalizeStaticCheckConfig (L598-617)`, `src/core/config.ts#loadLocalConfig (L627-629)`, `src/core/config.ts#buildPersistedLocalConfig (L664-685)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-250` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#normalizeStaticCheckConfig (L598-617)`, `src/index.ts#resetStaticCheckConfig (L5901-5903)` |
| `REQ-251` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#normalizeStaticCheckConfig (L598-617)`, `src/index.ts#resetStaticCheckConfig (L5901-5903)` |
| `REQ-253` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-254` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_STATUS_CHANGES (L141)`, `src/core/debug-runtime.ts#normalizeDebugStatusChanges (L307-309)` |
| `REQ-255` | `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowState (L589-596)`, `src/index.ts#parkPromptOrchestrationError (L1701-1719)` |
| `REQ-256` | `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-257` | `src/core/prompt-command-runtime.ts#syncPromptCommandProcessCwd (L501-521)`, `src/core/prompt-command-runtime.ts#verifyPromptCommandSessionTarget (L751-795)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)`, `src/core/req-wtd-command.ts#redirectReqWtdExecutionToMainBranch (L811-874)` |
| `REQ-258` | `src/core/prompt-command-runtime.ts#verifyPromptCommandClosureArtifacts (L806-879)` |
| `REQ-271` | `src/core/prompt-command-runtime.ts#writePromptExecutionSessionSnapshot (L357-383)`, `src/core/prompt-command-runtime.ts#createPromptExecutionSessionFile (L396-419)`, `src/core/prompt-command-runtime.ts#switchPromptCommandSession (L890-919)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-272` | `src/core/prompt-command-runtime.ts#resolvePromptCommandSwitchContext (L475-490)`, `src/core/prompt-command-runtime.ts#syncPromptCommandProcessCwd (L501-521)`, `src/core/prompt-command-runtime.ts#verifyPromptCommandSessionTarget (L751-795)`, `src/core/prompt-command-runtime.ts#switchPromptCommandSession (L890-919)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)` |
| `REQ-273` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-274` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-275` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-276` | `src/core/prompt-command-runtime.ts#resolvePromptCommandSwitchContext (L475-490)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/core/prompt-command-runtime.ts#restorePromptCommandExecution (L2814-2878)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-277` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_WORKFLOW_EVENTS (L148)`, `src/core/debug-runtime.ts#normalizeDebugWorkflowEvents (L318-320)`, `src/core/debug-runtime.ts#shouldLogDebugPromptWorkflowEvent (L607-614)`, `src/core/debug-runtime.ts#logDebugPromptWorkflowEvent (L796-819)`, `src/index.ts#logPromptWorkflowEvent (L1267-1287)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-278` | `src/core/extension-status.ts#shouldPreservePromptCommandStateOnShutdown (L325-328)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-279` | `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/index.ts#adoptPersistedPromptFinalizationSnapshot (L1611-1628)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-280` | `src/core/extension-status.ts#isStaleExtensionContextError (L407-410)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/core/prompt-command-runtime.ts#isPromptCommandStaleContextError (L928-931)`, `src/index.ts#shouldIgnoreLatePromptDeliveryFailure (L1203-1219)`, `src/index.ts#notifyContextSafely (L1361-1381)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-281` | `src/index.ts#deliverPromptCommand (L1130-1192)`, `src/index.ts#shouldIgnoreLatePromptDeliveryFailure (L1203-1219)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-282` | `src/core/prompt-command-runtime.ts#verifyPromptCommandClosureArtifacts (L806-879)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#shouldIgnoreLatePromptDeliveryFailure (L1203-1219)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-283` | `src/core/extension-status.ts#resolveStatusBranchValue (L660-662)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)`, `src/core/runtime-project-paths.ts#resolveRuntimeGitBranchName (L106-127)` |
| `REQ-284` | `src/core/extension-status.ts#resolveContextUsageIconText (L732-749)`, `src/core/extension-status.ts#formatContextUsageBar (L759-774)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)`, `src/core/extension-status.ts#renderPiUsereqStatus (L1165-1196)` |
| `REQ-285` | `src/core/extension-status.ts#resolvePiUsereqRuntimeSoundLevel (L943-948)`, `src/core/extension-status.ts#getPiUsereqRuntimeSoundLevel (L1130-1134)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-286` | `src/core/extension-status.ts#setPiUsereqRuntimeSoundLevel (L1145-1155)`, `src/core/pi-notify.ts#cyclePiNotifySoundLevel (L395-401)`, `src/index.ts#registerPiNotifyShortcut (L4145-4168)` |
| `REQ-287` | `src/core/extension-status.ts#setPiUsereqRuntimeSoundLevel (L1145-1155)`, `src/index.ts#registerPiNotifyShortcut (L4145-4168)` |
| `REQ-288` | `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-289` | `src/index.ts#buildPiNotifyMenuChoices (L3726-3784)`, `src/index.ts#selectPiNotifySoundLevel (L3794-3834)`, `src/index.ts#configurePiNotifyMenu (L3844-4130)` |
| `REQ-291` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#listPromptTrackedBasePathChanges (L1050-1068)`, `src/core/prompt-command-runtime.ts#resolveCurrentGitBranchName (L1086-1094)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-292` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#resolveCurrentGitBranchName (L1086-1094)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-293` | `src/core/generate-markdown.ts#generateCompactReferencesMarkdown (L214-255)`, `src/core/source-analyzer.ts#formatCompactMarkdown (L2233-2284)`, `src/core/tool-runner.ts#runReferences (L360-384)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-294` | `src/core/tool-runner.ts#runReferences (L360-384)`, `src/index.ts#executeStatusTool (L1089-1118)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-295` | `src/index.ts#executeStatusTool (L1089-1118)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-296` | `src/index.ts#executeStatusTool (L1089-1118)`, `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-297` | `src/index.ts#resolveActiveVerificationSessionContext (L5045-5065)` |
| `REQ-298` | `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-299` | `src/core/req-references-command.ts#prepareReqReferencesCommandExecution (L190-203)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-300` | `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/core/tool-runner.ts#runReferences (L360-384)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-301` | `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-302` | `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-303` | `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-308` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#redirectReqWtdExecutionToMainBranch (L811-874)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-309` | `src/core/prompt-command-runtime.ts#RegisteredGitWorktree (L1939-1946)`, `src/core/prompt-command-runtime.ts#listRegisteredGitWorktrees (L2011-2059)`, `src/core/prompt-command-runtime.ts#deletePromptWorktree (L2318-2324)`, `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#buildReqWtdWorktreeNamePattern (L107-114)`, `src/core/req-wtd-command.ts#ReqWtdResolvedTarget (L121-127)`, `src/core/req-wtd-command.ts#verifyReqWtdRegisteredTarget (L163-250)`, `src/core/req-wtd-command.ts#resolveReqWtdTarget (L261-417)`, `src/core/req-wtd-command.ts#reverifyReqWtdTarget (L428-455)`, `src/core/req-wtd-command.ts#ensureReqWtdMainBranch (L522-546)`, `src/core/req-wtd-command.ts#prepareReqWtdCommandExecution (L952-977)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-310` | `src/core/prompt-command-runtime.ts#RegisteredGitWorktree (L1939-1946)`, `src/core/prompt-command-runtime.ts#listRegisteredGitWorktrees (L2011-2059)`, `src/core/prompt-command-runtime.ts#deletePromptWorktree (L2318-2324)`, `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#buildReqWtdWorktreeNamePattern (L107-114)`, `src/core/req-wtd-command.ts#ReqWtdResolvedTarget (L121-127)`, `src/core/req-wtd-command.ts#verifyReqWtdRegisteredTarget (L163-250)`, `src/core/req-wtd-command.ts#resolveReqWtdTarget (L261-417)`, `src/core/req-wtd-command.ts#reverifyReqWtdTarget (L428-455)`, `src/core/req-wtd-command.ts#ensureReqWtdMainBranch (L522-546)`, `src/core/req-wtd-command.ts#prepareReqWtdCommandExecution (L952-977)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-311` | `src/core/prompt-command-runtime.ts#RegisteredGitWorktree (L1939-1946)`, `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#buildReqWtdWorktreeNamePattern (L107-114)`, `src/core/req-wtd-command.ts#ReqWtdResolvedTarget (L121-127)`, `src/core/req-wtd-command.ts#verifyReqWtdRegisteredTarget (L163-250)`, `src/core/req-wtd-command.ts#resolveReqWtdTarget (L261-417)`, `src/core/req-wtd-command.ts#reverifyReqWtdTarget (L428-455)`, `src/core/req-wtd-command.ts#prepareReqWtdCommandExecution (L952-977)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-314` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-315` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-316` | `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/config.ts#normalizeLocalConfigPayload (L429-437)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#normalizeStaticCheckConfig (L598-617)` |
| `REQ-317` | `src/core/config.ts#getGlobalConfigPath (L390-392)`, `src/core/path-context.ts#getGlobalConfigPath (L259-261)` |
| `REQ-318` | `src/index.ts#writePersistedGlobalConfigToEditor (L792-796)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-319` | `src/index.ts#formatGlobalConfigPathForMenu (L636-638)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-320` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-321` | `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-322` | `src/core/debug-runtime.ts#DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED (L155)`, `src/core/debug-runtime.ts#normalizeDebugToolCommandsEnabled (L329-331)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-323` | `src/index.ts#shouldRegisterDebugToolCommands (L502-508)`, `src/index.ts#registerDebugToolCommands (L563-602)`, `src/index.ts#configureDebugMenu (L3050-3250)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-324` | `src/index.ts#notifyDebugToolCommandResult (L518-524)`, `src/index.ts#executeDebugToolCommand (L536-554)`, `src/index.ts#registerDebugToolCommands (L563-602)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-325` | `src/index.ts#executeDebugToolCommand (L536-554)`, `src/index.ts#registerDebugToolCommands (L563-602)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-326` | `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-327` | `src/index.ts#formatContextFilesSummary (L6367-6382)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)`, `src/index.ts#configureContextFilesMenu (L6448-6508)`, `src/index.ts#configurePiUsereq (L6684-6947)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-328` | `src/core/config.ts#DEFAULT_CONTEXT_FILES_FLAG (L180)`, `src/core/config.ts#normalizeContextFilesFlag (L189-191)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)`, `src/index.ts#configureContextFilesMenu (L6448-6508)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-329` | `src/core/context-file-size.ts#computeContextDocsConfigKey (L464-477)`, `src/core/context-file-size.ts#computeContextDocsFingerprint (L488-509)`, `src/core/prompt-command-state.ts#ReusablePromptContextState (L447-455)`, `src/core/prompts.ts#CONTEXT_FILE_DESCRIPTORS (L200)`, `src/core/prompts.ts#PromptContextFlowDecision (L228-234)`, `src/core/prompts.ts#resolvePromptContextFlowDecision (L243-297)`, `src/core/prompts.ts#buildContextFilesBlock (L325-355)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-330` | `src/core/prompts.ts#computeSafeBacktickFence (L306-314)`, `src/core/prompts.ts#buildContextFilesBlock (L325-355)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-331` | `src/core/prompts.ts#buildContextFilesBlock (L325-355)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-332` | `src/core/prompts.ts#buildContextFilesBlock (L325-355)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-333` | `src/index.ts#buildContextFilesMenuChoices (L6393-6436)`, `src/index.ts#configureContextFilesMenu (L6448-6508)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-334` | `src/core/command-report-entry.ts#PromptCommandSummaryEntryData (L219-221)`, `src/core/command-report-entry.ts#appendPromptCommandSummaryEntry (L239-255)`, `src/core/command-report-entry.ts#registerPromptCommandSummaryEntryRenderer (L279-285)`, `src/core/prompts.ts#PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE (L589)`, `src/index.ts#deliverPromptCommand (L1130-1192)` |
| `REQ-335` | `src/core/command-report-entry.ts#PromptCommandSummaryEntryData (L219-221)`, `src/core/command-report-entry.ts#appendPromptCommandSummaryEntry (L239-255)`, `src/core/command-report-entry.ts#registerPromptCommandSummaryEntryRenderer (L279-285)`, `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#deliverPromptCommand (L1130-1192)` |
| `REQ-336` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-337` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-338` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-340` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-341` | `src/core/static-check.ts#checkDefaultCheckersAvailability (L1032-1052)` |
| `REQ-343` | `src/core/static-check.ts#checkDefaultCheckersAvailability (L1032-1052)` |
| `REQ-344` | `src/core/static-check.ts#checkDefaultCheckersAvailability (L1032-1052)` |
| `REQ-345` | `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-346` | `src/index.ts#buildStaticCheckViewChoices (L6052-6097)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-347` | `src/index.ts#buildStaticCheckMenuChoices (L5922-5966)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-348` | `src/index.ts#resetStaticCheckConfig (L5901-5903)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-349` | `src/index.ts#buildStaticCheckRemovalConfirmationChoices (L6107-6145)`, `src/index.ts#confirmStaticCheckRemoval (L6156-6167)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-350` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)` |
| `REQ-351` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)` |
| `REQ-353` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-354` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#isPiAgentSettledEventSupported (L1584-1601)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-355` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#isPiAgentSettledEventSupported (L1584-1601)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-357` | `src/core/prompt-command-runtime.ts#executeHostCommitForClosure (L1195-1260)`, `src/core/req-references-command.ts#hasStagedChangesForPaths (L148-154)`, `src/core/req-references-command.ts#runGuardedGitCommit (L166-179)`, `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/core/req-renumber-command.ts#<file> (1)`, `src/core/req-renumber-command.ts#executeReqRenumberCommandExecution (L1087-1290)` |
| `REQ-358` | `src/core/req-references-command.ts#runGuardedGitCommit (L166-179)`, `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)` |
| `REQ-360` | `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-361` | `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-362` | `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-363` | `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#CONTEXT_RETENTION_PLAIN_SENTENCE (L31)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-364` | `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-365` | `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-366` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelection (L88-91)`, `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#resolveCurrentModelSelection (L4197-4213)`, `src/index.ts#resolveCurrentThinkingLevel (L4223-4241)` |
| `REQ-367` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelectionSurface (L98-104)`, `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/core/prompt-command-state.ts#PersistedPromptCommandRuntimeApi (L351-355)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandRuntimeApi (L370-377)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandRuntimeApi (L385-390)`, `src/index.ts#resolvePromptCommandModelSurface (L4251-4275)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)` |
| `REQ-368` | `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/core/prompt-command-state.ts#PersistedPromptCommandRuntimeApi (L351-355)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandRuntimeApi (L370-377)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandRuntimeApi (L385-390)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)` |
| `REQ-369` | `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/core/prompt-command-state.ts#PersistedPromptCommandRuntimeApi (L351-355)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandRuntimeApi (L370-377)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandRuntimeApi (L385-390)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-370` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelectionSurface (L98-104)`, `src/core/prompt-command-runtime.ts#PromptCommandModelSelectionReapplyResult (L122-127)`, `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#resolvePromptCommandModelSurface (L4251-4275)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)` |
| `REQ-371` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelectionSurface (L98-104)`, `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#resolveCurrentThinkingLevel (L4223-4241)`, `src/index.ts#resolvePromptCommandModelSurface (L4251-4275)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)` |
| `REQ-372` | `src/core/prompt-command-runtime.ts#PromptCommandModelSelectionReapplyResult (L122-127)`, `src/core/prompt-command-runtime.ts#reapplyPromptCommandSessionSelection (L136-199)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#reapplyCapturedPromptModelSelection (L4287-4303)` |
| `REQ-373` | `src/core/context-file-size.ts#CONTEXT_FILE_NAMES (L21)`, `src/core/context-file-size.ts#resolveContextFilePath (L96-103)`, `src/core/context-file-size.ts#measureContextFileSize (L112-139)`, `src/core/context-file-size.ts#measureContextFileSizes (L149-158)`, `src/core/context-file-size.ts#measureContextFileSizeAsync (L176-204)`, `src/core/context-file-size.ts#measureContextFileSizesAsync (L214-223)` |
| `REQ-374` | `src/core/context-file-size.ts#ContextFileSizeFacts (L34-38)`, `src/core/context-file-size.ts#MISSING_CONTEXT_FILE_SIZE (L45)`, `src/core/context-file-size.ts#measureContextFileSize (L112-139)`, `src/core/context-file-size.ts#measureContextFileSizes (L149-158)`, `src/core/context-file-size.ts#measureContextFileSizeAsync (L176-204)`, `src/core/context-file-size.ts#measureContextFileSizesAsync (L214-223)` |
| `REQ-375` | `src/core/context-file-size.ts#formatContextFileSize (L268-270)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)` |
| `REQ-376` | `src/core/context-file-size.ts#formatContextFileSize (L268-270)`, `src/index.ts#formatContextFilesSummary (L6367-6382)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)` |
| `REQ-377` | `src/core/context-file-size.ts#formatContextFileSize (L268-270)`, `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-378` | `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)`, `src/core/prompts.ts#injectPiDevConformanceBlock (L186-193)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-400` | `src/core/context-file-size.ts#ContextOccupancyFacts (L294-302)`, `src/core/context-file-size.ts#sumEnabledContextFileTokens (L319-332)`, `src/core/context-file-size.ts#computeContextOccupancyFacts (L371-388)` |
| `REQ-401` | `src/core/extension-status.ts#resolveModelContextWindowTokens (L699-706)` |
| `REQ-402` | `src/core/context-file-size.ts#formatContextOccupancyPercentLabel (L358-361)`, `src/core/context-file-size.ts#computeContextOccupancyFacts (L371-388)`, `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#formatContextFilesSummary (L6367-6382)` |
| `REQ-403` | `src/core/context-file-size.ts#CONTEXT_OCCUPANCY_FALLBACK_CONTEXT_WINDOW_TOKENS (L277)`, `src/core/context-file-size.ts#formatContextWindowTokensLabel (L341-349)`, `src/core/context-file-size.ts#computeContextOccupancyFacts (L371-388)`, `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#formatContextFilesSummary (L6367-6382)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)` |
| `REQ-404` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#formatContextFilesSummary (L6367-6382)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)` |
| `REQ-405` | `src/index.ts#formatContextFilesSummary (L6367-6382)`, `src/index.ts#buildPiUsereqMenuChoices (L6519-6625)` |
| `REQ-406` | `src/index.ts#buildContextFilesMenuChoices (L6393-6436)`, `src/index.ts#configureContextFilesMenu (L6448-6508)` |
| `REQ-407` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-408` | `src/core/context-file-size.ts#enforceContextOccupancyLimit (L436-456)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-409` | `src/core/context-file-size.ts#enforceContextOccupancyLimit (L436-456)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-410` | `src/core/context-file-size.ts#formatEnabledContextFileSegments (L411-424)`, `src/core/context-file-size.ts#enforceContextOccupancyLimit (L436-456)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-411` | `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-412` | `src/index.ts#buildContextFilesMenuChoices (L6393-6436)` |
| `REQ-413` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_ENABLED (L162)`, `src/core/debug-runtime.ts#normalizeDebugPromptsEnabled (L340-342)`, `src/core/debug-runtime.ts#shouldLogDebugPromptContent (L625-632)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-414` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#getDefaultConfig (L513-518)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_LOG_PATH (L169)`, `src/core/debug-runtime.ts#normalizeDebugPromptsLogPath (L351-357)`, `src/core/debug-runtime.ts#resolveDebugPromptsLogPath (L493-498)`, `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-415` | `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-416` | `src/core/debug-runtime.ts#DEFAULT_DEBUG_PROMPTS_ENABLED (L162)`, `src/core/debug-runtime.ts#shouldLogDebugPromptContent (L625-632)`, `src/core/debug-runtime.ts#writePromptDebugFile (L878-897)`, `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/core/debug-runtime.ts#capturePromptProviderRequestForDebug (L1201-1215)`, `src/index.ts#loadPromptRunBaseConfig (L448-450)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-417` | `src/core/debug-runtime.ts#formatPromptDebugFileName (L829-834)`, `src/core/debug-runtime.ts#formatPromptDebugRequestFileName (L844-849)`, `src/core/debug-runtime.ts#formatPromptDebugPromptFileName (L859-864)`, `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-418` | `src/core/debug-runtime.ts#formatPromptDebugPromptFileName (L859-864)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-420` | `src/index.ts#resetDebugConfigToDefaults (L2735-2745)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-421` | `src/core/debug-runtime.ts#CapturedPromptErrorPayload (L987-995)`, `src/core/debug-runtime.ts#capturePromptProviderRequestForDebug (L1201-1215)`, `src/core/debug-runtime.ts#discardCapturedPromptErrorPayload (L1455-1459)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/index.ts#loadPromptRunBaseConfig (L448-450)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-422` | `src/core/debug-runtime.ts#resolveProviderErrorFlushStatusFromMessage (L1128-1148)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-423` | `src/core/debug-runtime.ts#CapturedPromptErrorPayload (L987-995)`, `src/core/debug-runtime.ts#formatPromptDebugErrorFileName (L1045-1051)`, `src/core/debug-runtime.ts#formatPromptDebugErrorPayloadFileName (L1062-1068)`, `src/core/debug-runtime.ts#formatPromptDebugErrorResponseFileName (L1079-1085)`, `src/core/debug-runtime.ts#formatPromptDebugErrorReplayFileName (L1096-1102)`, `src/core/debug-runtime.ts#formatPromptDebugErrorSessionFileName (L1113-1119)`, `src/core/debug-runtime.ts#resolveProviderErrorFlushStatusFromMessage (L1128-1148)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-424` | `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-425` | `src/core/debug-runtime.ts#resolveProviderErrorFlushStatusFromMessage (L1128-1148)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/core/debug-runtime.ts#discardCapturedPromptErrorPayload (L1455-1459)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-426` | `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-427` | `src/core/debug-runtime.ts#formatPromptDebugRequestFileName (L844-849)`, `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-428` | `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-429` | `src/core/debug-runtime.ts#CapturedPromptErrorPayload (L987-995)`, `src/core/debug-runtime.ts#FlushedPromptErrorRecord (L1002-1007)`, `src/core/debug-runtime.ts#formatPromptDebugErrorResponseFileName (L1079-1085)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/core/debug-runtime.ts#writePromptProviderErrorResponseFile (L1384-1391)`, `src/core/debug-runtime.ts#writeFlushedPromptProviderErrorResponse (L1426-1447)`, `src/core/debug-runtime.ts#discardCapturedPromptErrorPayload (L1455-1459)` |
| `REQ-430` | `src/core/debug-runtime.ts#PromptErrorReplayFacts (L971-980)`, `src/core/debug-runtime.ts#CapturedPromptErrorPayload (L987-995)`, `src/core/debug-runtime.ts#formatPromptDebugErrorReplayFileName (L1096-1102)`, `src/core/debug-runtime.ts#capturePromptProviderRequestForDebug (L1201-1215)`, `src/core/debug-runtime.ts#buildPromptErrorReplaySidecarText (L1276-1314)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/index.ts#buildPromptProviderReplayFacts (L460-475)` |
| `REQ-431` | `src/core/debug-runtime.ts#formatPromptDebugErrorPayloadFileName (L1062-1068)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-432` | `src/core/debug-runtime.ts#formatPromptDebugErrorSessionFileName (L1113-1119)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/core/debug-runtime.ts#copyPromptErrorSessionSnapshotFile (L1401-1416)` |
| `REQ-433` | `src/core/debug-runtime.ts#buildPromptErrorReplaySidecarText (L1276-1314)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-435` | `src/core/debug-runtime.ts#formatPromptDebugRequestFileName (L844-849)`, `src/core/debug-runtime.ts#formatPromptDebugPromptFileName (L859-864)`, `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/core/debug-runtime.ts#formatPromptDebugErrorPayloadFileName (L1062-1068)`, `src/core/debug-runtime.ts#formatPromptDebugErrorResponseFileName (L1079-1085)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-436` | `src/core/command-report-entry.ts#buildReqReferencesCommandReportLines (L76-92)`, `src/core/command-report-entry.ts#buildReqReferencesCommandReportEntryData (L101-110)`, `src/core/req-references-command.ts#ReqReferencesCommandExecutionResult (L44-53)`, `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)` |
| `REQ-437` | `src/core/command-report-entry.ts#buildReqReferencesCommandReportLines (L76-92)`, `src/core/command-report-entry.ts#buildReqReferencesCommandReportEntryData (L101-110)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)` |
| `REQ-438` | `src/core/command-report-entry.ts#buildReqReferencesCommandReportLines (L76-92)`, `src/core/command-report-entry.ts#buildReqReferencesCommandReportEntryData (L101-110)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)` |
| `REQ-439` | `src/core/notification-replay.ts#ProcessScopedNotificationReplayStore (L38-40)`, `src/core/notification-replay.ts#getProcessScopedNotificationReplayStore (L48-54)`, `src/core/notification-replay.ts#enqueueDeferredNotification (L64-66)`, `src/core/notification-replay.ts#readDeferredNotifications (L74-76)`, `src/core/notification-replay.ts#clearDeferredNotifications (L97-99)`, `src/index.ts#notifyDebugToolCommandResult (L518-524)`, `src/index.ts#notifyContextSafely (L1361-1381)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyTerminalOrchestrationDiagnostic (L1421-1427)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-440` | `src/core/notification-replay.ts#drainDeferredNotifications (L84-89)`, `src/core/notification-replay.ts#shouldReplayDeferredNotificationsOnSessionStart (L108-112)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-441` | `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-442` | `src/core/notification-replay.ts#enqueueDeferredNotification (L64-66)`, `src/index.ts#notifyDebugToolCommandResult (L518-524)`, `src/index.ts#notifyContextSafely (L1361-1381)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyTerminalOrchestrationDiagnostic (L1421-1427)` |
| `REQ-443` | `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyShellTemplate (L613-625)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#buildAgentEndOutputText (L2147-2164)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)` |
| `REQ-444` | `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyShellTemplate (L613-625)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#buildAgentEndOutputText (L2147-2164)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)` |
| `REQ-445` | `src/core/pi-notify.ts#PI_NOTIFY_PUSHOVER_MESSAGE_LIMIT (L94)`, `src/core/pi-notify.ts#PI_NOTIFY_PUSHOVER_TRUNCATION_MARKER (L108)`, `src/core/pi-notify.ts#truncatePiNotifyPushoverText (L832-838)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)` |
| `REQ-446` | `src/index.ts#buildPiNotifyPushoverRows (L3629-3679)` |
| `REQ-447` | `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-450` | `src/core/pi-notify.ts#DEFAULT_PI_NOTIFY_PUSHOVER_TEXT (L87)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)` |
| `REQ-453` | `src/core/pi-notify.ts#PI_NOTIFY_PUSHOVER_TITLE_LIMIT (L101)`, `src/core/pi-notify.ts#PI_NOTIFY_PUSHOVER_TRUNCATION_MARKER (L108)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#truncatePiNotifyPushoverText (L832-838)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)` |
| `REQ-454` | `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)` |
| `REQ-455` | `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)` |
| `REQ-456` | `src/core/pi-host-version.ts#schedulePiHostVersionProbe (L149-166)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-457` | `src/core/pi-host-version.ts#MINIMUM_SUPPORTED_PI_HOST_VERSION (L12)`, `src/core/pi-host-version.ts#consumePiHostVersionWarningForSessionStart (L187-204)` |
| `REQ-458` | `src/core/pi-host-version.ts#MINIMUM_SUPPORTED_PI_HOST_VERSION (L12)`, `src/core/pi-host-version.ts#consumePiHostVersionWarningForSessionStart (L187-204)` |
| `REQ-459` | `src/index.ts#deliverPromptCommand (L1130-1192)` |
| `REQ-461` | `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)`, `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-462` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-463` | `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/core/prompt-command-state.ts#PersistedPromptCommandFinalizationSnapshot (L269-274)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandFinalizationSnapshot (L301-311)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandFinalizationSnapshot (L320-331)`, `src/index.ts#adoptPersistedPromptFinalizationSnapshot (L1611-1628)`, `src/index.ts#recordPromptTerminalCandidate (L1639-1654)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-464` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/core/prompt-command-state.ts#PersistedPromptCommandFinalizationSnapshot (L269-274)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandFinalizationSnapshot (L301-311)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandFinalizationSnapshot (L320-331)`, `src/index.ts#recordPromptTerminalCandidate (L1639-1654)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-465` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-469` | `src/core/pi-notify.ts#resolvePiNotifyAgentOutput (L523-533)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)` |
| `REQ-470` | `src/core/pi-notify.ts#resolvePiNotifyAgentOutput (L523-533)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)` |
| `REQ-471` | `src/core/pi-notify.ts#resolvePiNotifyAgentOutput (L523-533)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#buildPiNotifyPushoverPayload (L874-886)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)` |
| `REQ-472` | `src/core/pi-notify.ts#resolvePiNotifyAgentOutput (L523-533)`, `src/core/pi-notify.ts#buildPiNotifyRuntimeTemplateValues (L543-556)`, `src/core/pi-notify.ts#substitutePiNotifyTextTemplate (L636-647)`, `src/core/pi-notify.ts#buildPiNotifyPushoverTitle (L809-822)`, `src/core/pi-notify.ts#buildPiNotifyPushoverBody (L849-863)`, `src/core/pi-notify.ts#runPiNotifyEffects (L947-953)`, `src/core/pi-notify.ts#runPiNotifyEffectsForOutcome (L964-982)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)` |
| `REQ-473` | `src/cli.ts#main (L260-329)`, `src/core/package-manager.ts#parsePackageManagerCommand (L571-606)`, `src/core/package-manager.ts#runPackageManagerVersionCommand (L1174-1176)` |
| `REQ-474` | `src/cli.ts#main (L260-329)` |
| `REQ-475` | `src/core/package-manager.ts#resolveRegistryProbeLatestVersionText (L519-524)`, `src/core/package-manager.ts#resolveGitHubProbeLatestVersionText (L534-542)`, `src/core/package-manager.ts#formatPackageManagerVersionReportLine (L559-561)`, `src/core/package-manager.ts#resolvePackageManagerInstalledVersion (L720-722)`, `src/core/package-manager.ts#runPackageManagerVersionCommand (L1174-1176)` |
| `REQ-476` | `src/core/package-manager.ts#resolveGitHubProbeLatestVersionText (L534-542)`, `src/core/package-manager.ts#normalizePackageManagerVersionText (L667-670)`, `src/core/package-manager.ts#runPackageManagerVersionCommand (L1174-1176)` |
| `REQ-477` | `src/core/package-manager.ts#probeLatestRegistryVersion (L412-413)`, `src/core/package-manager.ts#probeLatestGitHubRelease (L474-475)` |
| `REQ-478` | `src/core/package-manager.ts#probeLatestGitHubRelease (L474-475)` |
| `REQ-480` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-481` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-482` | `src/core/package-manager.ts#buildPackageManagerInstallCommand (L860-862)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-484` | `src/core/package-manager.ts#resolvePackageManagerChannelInstallRoot (L755-768)`, `src/core/package-manager.ts#readPackageManagerPackageRootVersion (L793-805)`, `src/core/package-manager.ts#defaultResolveUpgradedPackageManagerVersion (L1202-1206)`, `src/core/package-manager.ts#resolveUpdatedPackageManagerVersion (L1217-1230)`, `src/core/package-manager.ts#reportPackageManagerUpgradeCompletion (L1241-1258)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)`, `src/core/path-context.ts#refreshInstallationPackageMetadata (L182-185)` |
| `REQ-485` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-486` | `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-487` | `src/cli.ts#main (L260-329)`, `src/core/package-manager.ts#resolvePiManagedPackageManagerVersion (L680-694)`, `src/core/package-manager.ts#resolveReportedPackageManagerVersion (L704-712)`, `src/core/package-manager.ts#resolvePackageManagerInstalledVersion (L720-722)`, `src/core/package-manager.ts#defaultResolveUpgradedPackageManagerVersion (L1202-1206)` |
| `REQ-489` | `src/core/package-manager.ts#resolvePackageManagerManifestLatest (L373-390)`, `src/core/package-manager.ts#probeLatestRegistryVersion (L412-413)`, `src/core/package-manager.ts#resolveRegistryProbeLatestVersionText (L519-524)` |
| `REQ-502` | `src/core/package-manager.ts#resolveGitHubProbeLatestVersionText (L534-542)`, `src/core/package-manager.ts#runPackageManagerVersionCommand (L1174-1176)` |
| `REQ-503` | `src/core/package-manager.ts#resolveGitHubProbeFailureReason (L454-464)`, `src/core/package-manager.ts#probeLatestGitHubRelease (L474-475)` |
| `REQ-504` | `src/core/bin-deploy.ts#resolvePiAgentBinDir (L73-80)`, `src/core/bin-deploy.ts#resolveLauncherPackageRoot (L90-95)`, `src/core/bin-deploy.ts#resolvePiUsereqLauncherTarget (L105-107)`, `src/core/bin-deploy.ts#isPiPackageInstallation (L143-158)`, `src/core/bin-deploy.ts#deployPiUsereqLauncher (L168-169)`, `src/core/package-manager.ts#resolvePackageManagerChannelInstallRoot (L755-768)`, `src/core/package-manager.ts#defaultRepairPackageManagerLauncher (L777-783)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-505` | `src/core/bin-deploy.ts#deployPiUsereqLauncher (L168-169)`, `src/core/package-manager.ts#defaultRepairPackageManagerLauncher (L777-783)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-506` | `src/core/bin-deploy.ts#deployPiUsereqLauncher (L168-169)`, `src/core/package-manager.ts#defaultRepairPackageManagerLauncher (L777-783)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-507` | `src/core/bin-deploy.ts#deployPiUsereqLauncher (L168-169)`, `src/core/package-manager.ts#defaultRepairPackageManagerLauncher (L777-783)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-508` | `src/core/bin-deploy.ts#resolveLauncherPackageRoot (L90-95)`, `src/core/bin-deploy.ts#removeDeployedPiUsereqLauncher (L213-214)`, `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-509` | `src/core/bin-deploy.ts#resolveLauncherPackageRoot (L90-95)`, `src/core/bin-deploy.ts#removeDeployedPiUsereqLauncher (L213-214)`, `src/core/bin-deploy.ts#removeUserBinPiUsereqLauncher (L315-316)`, `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-511` | `src/cli.ts#main (L260-329)`, `src/core/package-manager.ts#parsePackageManagerCommand (L571-606)`, `src/core/package-manager.ts#parsePackageManagerHelpTopic (L639-657)` |
| `REQ-512` | `src/core/package-manager.ts#PackageManagerHelpSection (L1393-1398)`, `src/core/package-manager.ts#PACKAGE_MANAGER_HELP_SECTIONS (L1536)`, `src/core/package-manager.ts#buildPackageManagerHelpScreen (L1568-1583)`, `src/core/package-manager.ts#runPackageManagerHelpCommand (L1608-1610)` |
| `REQ-513` | `src/core/package-manager.ts#PackageManagerHelpSection (L1393-1398)`, `src/core/package-manager.ts#PACKAGE_MANAGER_HELP_SECTIONS (L1536)`, `src/core/package-manager.ts#buildPackageManagerHelpScreen (L1568-1583)`, `src/core/package-manager.ts#runPackageManagerHelpCommand (L1608-1610)` |
| `REQ-514` | `src/core/package-manager.ts#buildPackageManagerHelpTopicText (L1593-1597)`, `src/core/package-manager.ts#runPackageManagerHelpCommand (L1608-1610)` |
| `REQ-515` | `src/cli.ts#main (L260-329)`, `src/core/package-manager.ts#buildPackageManagerHelpScreen (L1568-1583)` |
| `REQ-516` | `src/core/bin-deploy.ts#resolveUserBinDir (L248-250)`, `src/core/bin-deploy.ts#deployUserBinPiUsereqLauncher (L260-261)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-517` | `src/core/bin-deploy.ts#resolveUserBinDir (L248-250)`, `src/core/bin-deploy.ts#deployUserBinPiUsereqLauncher (L260-261)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-518` | `src/core/bin-deploy.ts#deployUserBinPiUsereqLauncher (L260-261)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-519` | `src/core/bin-deploy.ts#deployUserBinPiUsereqLauncher (L260-261)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-520` | `src/core/bin-deploy.ts#deployUserBinPiUsereqLauncher (L260-261)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-521` | `src/core/bin-deploy.ts#removeUserBinPiUsereqLauncher (L315-316)`, `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-522` | `src/core/bin-deploy.ts#removeUserBinPiUsereqLauncher (L315-316)`, `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-523` | `src/core/bin-deploy.ts#removeUserBinPiUsereqLauncher (L315-316)`, `src/core/package-manager.ts#runPackageManagerUninstallCommand (L1366-1372)` |
| `REQ-524` | `src/core/package-manager.ts#parsePackageManagerCommand (L571-606)`, `src/core/package-manager.ts#parsePackageManagerForceFlag (L627-629)` |
| `REQ-525` | `src/core/package-manager.ts#parsePackageManagerCommand (L571-606)`, `src/core/package-manager.ts#parsePackageManagerForceFlag (L627-629)` |
| `REQ-526` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-527` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-528` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-529` | `src/core/package-manager.ts#formatPackageManagerVersionReportLine (L559-561)`, `src/core/package-manager.ts#runPackageManagerVersionCommand (L1174-1176)` |
| `REQ-531` | `src/core/package-manager.ts#reportPackageManagerUpgradeCompletion (L1241-1258)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-532` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#loadConfigCliState (L447-453)` |
| `REQ-533` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigScope (L24)`, `src/core/config-cli-schema.ts#ConfigScopeState (L122-125)`, `src/core/config-cli-schema.ts#getScopeToken (L358-360)`, `src/core/config-cli-schema.ts#getConfigSchema (L460-941)`, `src/core/config-cli-schema.ts#getScopeSection (L950-952)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#loadConfigCliState (L447-453)`, `src/core/config-cli.ts#resolveScopeWritePath (L463-465)`, `src/core/config.ts#getPersistedLocalConfigPayload (L760-762)`, `src/core/config.ts#getPersistedGlobalConfigPayload (L771-773)` |
| `REQ-534` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#ensureGlobalConfigFile (L537-552)`, `src/core/config-cli.ts#executeConfigCli (L796-842)` |
| `REQ-535` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#isPlainObject (L292-294)`, `src/core/config-cli-schema.ts#validateStringArray (L1293-1313)`, `src/core/config-cli-schema.ts#validateFieldValue (L1325-1342)`, `src/core/config-cli-schema.ts#validateObjectRow (L1354-1378)`, `src/core/config-cli-schema.ts#validateParameterValue (L1390-1434)`, `src/core/config-cli-schema.ts#validateSectionPayload (L1445-1463)`, `src/core/config-cli-schema.ts#validateScopePayload (L1474-1476)`, `src/core/config-cli-schema.ts#completeSectionValue (L1574-1604)`, `src/core/config-cli-schema.ts#applyConfigSet (L1663-1727)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config-cli.ts#runSetCommand (L731-737)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)` |
| `REQ-536` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigValueKind (L31)`, `src/core/config-cli-schema.ts#parseJsonInput (L1273-1280)`, `src/core/config-cli-schema.ts#validateStringArray (L1293-1313)`, `src/core/config-cli-schema.ts#parseWholeParameterInput (L1487-1503)`, `src/core/config-cli-schema.ts#parseArrayItemInput (L1515-1528)`, `src/core/config-cli-schema.ts#parseFieldInput (L1539-1545)`, `src/core/config-cli-schema.ts#parseSectionInput (L1556-1562)`, `src/core/config-cli-schema.ts#applyConfigSet (L1663-1727)`, `src/core/config-cli.ts#runSetCommand (L731-737)` |
| `REQ-537` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#atomicWriteJsonPayload (L476-527)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config-cli.ts#runSetCommand (L731-737)` |
| `REQ-538` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#executeConfigCli (L796-842)`, `src/core/config-cli.ts#runConfigCli (L851-860)` |
| `REQ-539` | `src/core/config-cli-schema.ts#readParameterValue (L1068-1074)`, `src/core/config-cli.ts#renderJsonValue (L74-77)`, `src/core/config-cli.ts#runGetCommand (L704-720)` |
| `REQ-540` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runPrintRawCommand (L762-765)` |
| `REQ-541` | `src/core/config-cli-render.ts#CONFIG_TREE_BRANCH (L12)`, `src/core/config-cli-render.ts#CONFIG_TREE_LAST (L19)`, `src/core/config-cli-render.ts#CONFIG_TREE_INDENT (L26)`, `src/core/config-cli-render.ts#CONFIG_TREE_CONTINUE (L33)`, `src/core/config-cli-render.ts#ConfigRenderTreeNode (L40-44)`, `src/core/config-cli-render.ts#ConfigRenderRoot (L51-55)`, `src/core/config-cli-render.ts#emitConfigTreeNode (L67-89)`, `src/core/config-cli-render.ts#renderConfigTree (L98-107)`, `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigSchemaSection (L62-70)`, `src/core/config-cli-schema.ts#ConfigSchemaNode (L102)`, `src/core/config-cli-schema.ts#createStaticCheckLanguageSections (L415-452)`, `src/core/config-cli-schema.ts#getConfigSchema (L460-941)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildSectionRenderNode (L360-372)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)`, `src/core/config-cli.ts#buildFullRenderRoot (L404-411)`, `src/core/config-cli.ts#runDisplayCommand (L688-694)` |
| `REQ-542` | `src/core/config-cli-render.ts#CONFIG_TREE_BRANCH (L12)`, `src/core/config-cli-render.ts#CONFIG_TREE_LAST (L19)`, `src/core/config-cli-render.ts#ConfigRenderTreeNode (L40-44)`, `src/core/config-cli-render.ts#emitConfigTreeNode (L67-89)`, `src/core/config-cli-render.ts#renderConfigTree (L98-107)` |
| `REQ-543` | `src/core/config-cli-schema.ts#ConfigSchemaSection (L62-70)`, `src/core/config-cli.ts#buildSectionRenderNode (L360-372)`, `src/core/config-cli.ts#buildFullRenderRoot (L404-411)`, `src/core/config-cli.ts#runDisplayCommand (L688-694)` |
| `REQ-544` | `src/core/config-cli-render.ts#ConfigRenderRoot (L51-55)`, `src/core/config-cli-render.ts#renderConfigTree (L98-107)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildRequestedRenderRoot (L423-438)`, `src/core/config-cli.ts#runDisplayCommand (L688-694)` |
| `REQ-545` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigTarget (L109)`, `src/core/config-cli-schema.ts#getAtPath (L315-324)`, `src/core/config-cli-schema.ts#setAtPath (L335-349)`, `src/core/config-cli-schema.ts#parseIndexToken (L963-968)`, `src/core/config-cli-schema.ts#resolveParameterTail (L980-1019)`, `src/core/config-cli-schema.ts#resolveConfigTarget (L1029-1058)`, `src/core/config-cli.ts#buildRequestedRenderRoot (L423-438)`, `src/core/config-cli.ts#assertPathArgument (L586-590)`, `src/core/config-cli.ts#runGetCommand (L704-720)` |
| `REQ-546` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigTarget (L109)`, `src/core/config-cli-schema.ts#parseIndexToken (L963-968)`, `src/core/config-cli-schema.ts#resolveParameterTail (L980-1019)`, `src/core/config-cli-schema.ts#resolveConfigTarget (L1029-1058)`, `src/core/config-cli-schema.ts#getMutableArray (L1614-1626)`, `src/core/config-cli-schema.ts#throwIndexRangeError (L1639-1651)`, `src/core/config-cli-schema.ts#applyConfigSet (L1663-1727)`, `src/core/config-cli-schema.ts#applyConfigUnset (L1738-1779)`, `src/core/config-cli-schema.ts#readArrayTargetValue (L1790-1792)`, `src/core/config-cli.ts#runSetCommand (L731-737)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)` |
| `REQ-547` | `src/core/config-cli-render.ts#isWideCodePoint (L116-133)`, `src/core/config-cli-render.ts#isZeroWidthCodePoint (L142-152)`, `src/core/config-cli-render.ts#measureDisplayWidth (L161-171)`, `src/core/config-cli-render.ts#padTableCell (L181-183)`, `src/core/config-cli-render.ts#escapeTableCellText (L192-198)`, `src/core/config-cli-render.ts#ConfigTableFrame (L206)`, `src/core/config-cli-render.ts#formatConfigTable (L218-249)`, `src/core/config-cli.ts#renderTableCell (L131-133)` |
| `REQ-548` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#renderJsonValue (L74-77)`, `src/core/config-cli.ts#formatValueStatus (L117-122)`, `src/core/config-cli.ts#buildPrintParameterHeading (L154-166)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)` |
| `REQ-549` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)` |
| `REQ-550` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildPrintParameterHeading (L154-166)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)` |
| `REQ-551` | `src/core/config-cli-render.ts#formatConfigTable (L218-249)`, `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#getArrayItemExample (L142-144)`, `src/core/config-cli.ts#buildPrintParameterHeading (L154-166)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)` |
| `REQ-552` | `src/core/config-cli-schema.ts#ConfigSchemaParameter (L77-95)`, `src/core/config-cli-schema.ts#createParameter (L369-407)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildInfoParameterHeading (L216-218)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)` |
| `REQ-553` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#formatShellArgument (L86-95)`, `src/core/config-cli.ts#formatSetCommand (L105-107)`, `src/core/config-cli.ts#resolveInfoExampleValue (L227-238)`, `src/core/config-cli.ts#buildInfoArrayDetails (L301-325)`, `src/core/config-cli.ts#buildInfoParameterDetails (L334-349)`, `src/core/config-cli.ts#buildParameterRenderNode (L383-394)` |
| `REQ-554` | `src/core/config-cli-schema.ts#ConfigSchemaParameter (L77-95)`, `src/core/config-cli-schema.ts#ENABLE_DISABLE_MEANINGS (L139)`, `src/core/config-cli-schema.ts#SOUND_LEVEL_MEANINGS (L149)`, `src/core/config-cli-schema.ts#PUSHOVER_PRIORITY_MEANINGS (L161)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#buildInfoAllowedValuesTable (L247-259)`, `src/core/config-cli.ts#buildInfoParameterDetails (L334-349)` |
| `REQ-555` | `src/core/config-cli-schema.ts#ConfigSchemaField (L45-55)`, `src/core/config-cli-schema.ts#ConfigSchemaParameter (L77-95)`, `src/core/config-cli-schema.ts#STATIC_CHECK_FIELDS (L171)`, `src/core/config-cli-schema.ts#validateObjectRow (L1354-1378)`, `src/core/config-cli-schema.ts#parseArrayItemInput (L1515-1528)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#formatItemSchemaDescription (L268-270)`, `src/core/config-cli.ts#buildInfoItemSchemaTable (L279-292)`, `src/core/config-cli.ts#buildInfoArrayDetails (L301-325)`, `src/core/config-cli.ts#buildInfoParameterDetails (L334-349)` |
| `REQ-556` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#STATIC_CHECK_FIELDS (L171)`, `src/core/config-cli-schema.ts#getSectionDefaultValue (L1171-1173)`, `src/core/config-cli-schema.ts#applyConfigSet (L1663-1727)`, `src/core/config-cli-schema.ts#applyConfigUnset (L1738-1779)`, `src/core/config-cli.ts#buildInfoArrayDetails (L301-325)`, `src/core/config-cli.ts#buildInfoParameterDetails (L334-349)`, `src/core/config-cli.ts#runSetCommand (L731-737)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)` |
| `REQ-557` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#assertCommandArgumentCount (L566-576)`, `src/core/config-cli.ts#runDisplayCommand (L688-694)`, `src/core/config-cli.ts#runConfigCli (L851-860)` |
| `REQ-558` | `src/cli.ts#main (L260-329)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#CONFIG_CLI_FLAGS (L54)`, `src/core/config-cli.ts#isConfigCliInvocation (L63-65)`, `src/core/config-cli.ts#executeConfigCli (L796-842)` |
| `REQ-559` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#validateCrossFieldConstraints (L625-647)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)` |
| `REQ-560` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#reconcileScopePolicy (L601-614)`, `src/core/config-cli.ts#validateCrossFieldConstraints (L625-647)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)` |
| `REQ-561` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#cloneConfigSchemaValue (L303-305)`, `src/core/config-cli-schema.ts#projectObjectRow (L1084-1102)`, `src/core/config-cli-schema.ts#projectParameterValue (L1112-1126)`, `src/core/config-cli-schema.ts#projectSectionValue (L1136-1147)`, `src/core/config-cli-schema.ts#projectScopePayload (L1157-1162)`, `src/core/config-cli-schema.ts#completeSectionValue (L1574-1604)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config.ts#getPersistedLocalConfigPayload (L760-762)`, `src/core/config.ts#getPersistedGlobalConfigPayload (L771-773)` |
| `REQ-562` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ENABLE_DISABLE_VALUES (L132)`, `src/core/config-cli-schema.ts#getSchemaDefaults (L267-276)`, `src/core/config-cli-schema.ts#createParameter (L369-407)`, `src/core/config-cli-schema.ts#createStaticCheckLanguageSections (L415-452)`, `src/core/config-cli-schema.ts#getConfigSchema (L460-941)`, `src/core/config-cli-schema.ts#getSectionDefaultValue (L1171-1173)` |
| `REQ-563` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runSetCommand (L731-737)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)`, `src/core/config-cli.ts#runConfigCli (L851-860)` |
| `REQ-584` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#isFinalOutputCandidateShape (L314-316)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/core/prompt-closure-decisions.ts#buildPromptTerminalCandidate (L253-277)`, `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-585` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-586` | `src/core/prompt-closure-decisions.ts#buildPromptTerminalCandidate (L253-277)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-587` | `src/core/prompt-closure-decisions.ts#buildPromptTerminalCandidate (L253-277)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#parkPromptOrchestrationError (L1701-1719)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-588` | `src/core/prompt-closure-decisions.ts#buildPromptTerminalCandidate (L253-277)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#parkPromptOrchestrationError (L1701-1719)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-589` | `src/core/prompt-command-runtime.ts#PromptCommandStatusMarker (L3158)`, `src/core/prompt-command-runtime.ts#resolvePromptCommandMergeGate (L3168-3179)` |
| `REQ-590` | `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)` |
| `REQ-609` | `src/core/package-manager.ts#resolveInstalledPackageManagerSource (L816-838)` |
| `REQ-610` | `src/core/package-manager.ts#resolveInstalledPackageManagerSource (L816-838)` |
| `REQ-611` | `src/core/package-manager.ts#resolveInstalledPackageManagerSource (L816-838)` |
| `REQ-612` | `src/core/package-manager.ts#resolveInstalledPackageManagerSource (L816-838)` |
| `REQ-613` | `src/core/package-manager.ts#buildPackageManagerDevelopSource (L68-70)`, `src/core/package-manager.ts#resolvePackageManagerChannelInstallRoot (L755-768)`, `src/core/package-manager.ts#resolvePackageManagerUpgradeSource (L873-883)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-614` | `src/core/package-manager.ts#buildPackageManagerRemoveCommand (L848-850)`, `src/core/package-manager.ts#requiresPackageManagerSourceSwitch (L894-900)`, `src/core/package-manager.ts#switchPackageManagerSource (L912-928)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-615` | `src/core/package-manager.ts#requiresPackageManagerSourceSwitch (L894-900)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-616` | `src/core/package-manager.ts#switchPackageManagerSource (L912-928)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-617` | `src/core/package-manager.ts#buildPackageManagerInstallCommand (L860-862)`, `src/core/package-manager.ts#switchPackageManagerSource (L912-928)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-618` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-619` | `src/core/bin-deploy.ts#isProjectPiPackageInstallationPath (L117-132)`, `src/core/bin-deploy.ts#isPiPackageInstallation (L143-158)` |
| `REQ-620` | `src/core/req-references-command.ts#executeReqReferencesCommandExecution (L214-264)`, `src/core/source-presence.ts#NO_SOURCE_REFERENCES_PLACEHOLDER (L23)`, `src/core/source-presence.ts#hasAnalyzableSourceFiles (L78-80)`, `src/core/source-presence.ts#writeNoSourcePlaceholderDocument (L92-101)`, `src/core/tool-runner.ts#runReferences (L360-384)` |
| `REQ-621` | `src/core/source-presence.ts#NO_SOURCE_WORKFLOW_PLACEHOLDER (L36)`, `src/core/source-presence.ts#hasAnalyzableSourceFiles (L78-80)`, `src/core/source-presence.ts#writeNoSourcePlaceholderDocument (L92-101)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-622` | `src/core/source-presence.ts#NO_SOURCE_REFERENCES_PLACEHOLDER (L23)`, `src/core/source-presence.ts#NO_SOURCE_WORKFLOW_PLACEHOLDER (L36)`, `src/core/source-presence.ts#resolveNoSourcePlaceholderContent (L63-67)`, `src/core/source-presence.ts#writeNoSourcePlaceholderDocument (L92-101)`, `src/core/tool-runner.ts#runReferences (L360-384)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-623` | `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-629` | `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandTerminalState (L229-230)` |
| `REQ-630` | `src/core/extension-status.ts#setPiUsereqWorkflowRequest (L1242-1253)` |
| `REQ-631` | `src/core/extension-status.ts#setPiUsereqWorkflowRequest (L1242-1253)` |
| `REQ-632` | `src/core/extension-status.ts#PI_USEREQ_STATUS_REQUEST_STATE_SEPARATOR (L910)`, `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)` |
| `REQ-633` | `src/core/extension-status.ts#shouldResetWorkflowStateOnSessionStart (L611-614)`, `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)`, `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)`, `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)` |
| `REQ-635` | `src/core/extension-status.ts#isPiUsereqWorkflowStartable (L623-625)`, `src/core/prompts.ts#resolvePromptCommandFlowKind (L220-222)`, `src/index.ts#rejectNonIdleReqCommand (L1477-1488)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-636` | `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)` |
| `REQ-637` | `src/core/extension-status.ts#setPiUsereqWorkflowRequest (L1242-1253)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandTerminalState (L229-230)` |
| `REQ-638` | `src/core/extension-status.ts#formatWorkflowStateValue (L921-933)` |
| `REQ-639` | `src/core/package-manager.ts#buildPackageManagerDevelopSource (L68-70)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-640` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-641` | `src/core/package-manager.ts#buildPackageManagerInstallCommand (L860-862)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-644` | `src/core/package-manager.ts#buildPackageManagerDevelopSource (L68-70)`, `src/core/package-manager.ts#buildPackageManagerInstallCommand (L860-862)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-645` | `src/core/package-manager.ts#buildPackageManagerInstallCommand (L860-862)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-646` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-647` | `src/core/package-manager.ts#normalizePackageManagerVersionText (L667-670)`, `src/core/package-manager.ts#resolvePiManagedPackageManagerVersion (L680-694)`, `src/core/package-manager.ts#resolveReportedPackageManagerVersion (L704-712)`, `src/core/package-manager.ts#resolvePackageManagerInstalledVersion (L720-722)`, `src/core/package-manager.ts#defaultResolveUpgradedPackageManagerVersion (L1202-1206)` |
| `REQ-648` | `src/core/package-manager.ts#resolveReportedPackageManagerVersion (L704-712)`, `src/core/package-manager.ts#resolvePackageManagerInstalledVersion (L720-722)` |
| `REQ-649` | `src/core/context-file-size.ts#computeContextDocsConfigKey (L464-477)`, `src/core/context-file-size.ts#computeContextDocsFingerprint (L488-509)`, `src/core/prompt-command-state.ts#ReusablePromptContextState (L447-455)`, `src/core/prompt-command-state.ts#readReusablePromptContextState (L464-476)`, `src/core/prompt-command-state.ts#writeReusablePromptContextState (L484-493)`, `src/core/prompt-command-state.ts#clearReusablePromptContextState (L501-506)`, `src/core/prompts.ts#PromptCommandFlowKind (L211)`, `src/core/prompts.ts#resolvePromptCommandFlowKind (L220-222)`, `src/core/prompts.ts#PromptContextFlowDecision (L228-234)`, `src/core/prompts.ts#resolvePromptContextFlowDecision (L243-297)`, `src/core/prompts.ts#renderPrompt (L536-582)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-650` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-651` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)` |
| `REQ-652` | `src/core/context-file-size.ts#computeContextDocsConfigKey (L464-477)`, `src/core/context-file-size.ts#computeContextDocsFingerprint (L488-509)`, `src/core/prompt-command-state.ts#ReusablePromptContextState (L447-455)`, `src/core/prompt-command-state.ts#readReusablePromptContextState (L464-476)`, `src/core/prompt-command-state.ts#writeReusablePromptContextState (L484-493)`, `src/core/prompt-command-state.ts#clearReusablePromptContextState (L501-506)`, `src/core/prompts.ts#PromptContextFlowDecision (L228-234)`, `src/core/prompts.ts#resolvePromptContextFlowDecision (L243-297)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-653` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#parseNextWorkflowCommandEntries (L164-175)`, `src/core/next-workflow.ts#normalizeNextWorkflowBinding (L185-195)`, `src/core/next-workflow.ts#captureNextWorkflowCommands (L216-244)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#buildAgentFinalOutputInspectionText (L2173-2193)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-654` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NextWorkflowBinding (L51-60)`, `src/core/next-workflow.ts#NextWorkflowEntryStatus (L66)`, `src/core/next-workflow.ts#NextWorkflowCommandEntry (L81-88)`, `src/core/next-workflow.ts#ProcessScopedNextWorkflowStore (L114-121)`, `src/core/next-workflow.ts#appendNextWorkflowEntry (L144-154)`, `src/core/next-workflow.ts#parseNextWorkflowCommandEntries (L164-175)`, `src/core/next-workflow.ts#normalizeNextWorkflowBinding (L185-195)`, `src/core/next-workflow.ts#CaptureNextWorkflowOptions (L201-206)`, `src/core/next-workflow.ts#captureNextWorkflowCommands (L216-244)`, `src/core/next-workflow.ts#getNextWorkflowBinding (L260-263)`, `src/core/next-workflow.ts#updateNextWorkflowBindingRevision (L271-276)`, `src/core/next-workflow.ts#markNextWorkflowEntryConsumed (L284-290)`, `src/core/next-workflow.ts#validateNextWorkflowBinding (L300-335)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#buildAgentFinalOutputInspectionText (L2173-2193)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-655` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L24)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_COMMAND_NAMES (L31)`, `src/core/next-workflow.ts#isForbiddenNextWorkflowCommand (L42-45)`, `src/core/next-workflow.ts#appendNextWorkflowEntry (L144-154)`, `src/core/next-workflow.ts#parseNextWorkflowCommandEntries (L164-175)`, `src/core/next-workflow.ts#normalizeNextWorkflowBinding (L185-195)`, `src/core/next-workflow.ts#captureNextWorkflowCommands (L216-244)`, `src/core/prompt-command-catalog.ts#UI_SPECIALIZED_COMMAND_NAMES (L51)`, `src/core/prompt-command-catalog.ts#UI_SLASH_COMMAND_NAMES (L65)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L75)`, `src/core/prompt-command-catalog.ts#FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES (L85)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES (L97)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)`, `src/index.ts#registerReqPrintResultCommand (L4724-4744)` |
| `REQ-656` | `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)`, `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NextWorkflowBinding (L51-60)`, `src/core/next-workflow.ts#NextWorkflowEntryStatus (L66)`, `src/core/next-workflow.ts#NextWorkflowCommandEntry (L81-88)`, `src/core/next-workflow.ts#ProcessScopedNextWorkflowStore (L114-121)`, `src/core/next-workflow.ts#normalizeNextWorkflowBinding (L185-195)`, `src/core/next-workflow.ts#CaptureNextWorkflowOptions (L201-206)`, `src/core/next-workflow.ts#captureNextWorkflowCommands (L216-244)`, `src/core/next-workflow.ts#getNextWorkflowCommands (L251-253)`, `src/core/next-workflow.ts#getNextWorkflowBinding (L260-263)`, `src/core/next-workflow.ts#updateNextWorkflowBindingRevision (L271-276)`, `src/core/next-workflow.ts#markNextWorkflowEntryConsumed (L284-290)`, `src/core/next-workflow.ts#validateNextWorkflowBinding (L300-335)`, `src/core/next-workflow.ts#clearNextWorkflowCommands (L342-346)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#registerReqContinueCommand (L4638-4715)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-657` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#formatNextWorkflowContinueCommandTable (L608-619)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-658` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#condenseNextWorkflowTableInputText (L517-525)`, `src/core/next-workflow.ts#formatNextWorkflowContinueCommandTable (L608-619)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-659` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#REQ_CONTINUE_COMMAND_DESCRIPTION (L73)`, `src/index.ts#registerReqContinueCommand (L4638-4715)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-660` | `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-661` | `src/core/next-workflow.ts#resolveNextWorkflowEntryIndex (L638-660)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-662` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#resolveNextWorkflowEntryIndex (L638-660)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-663` | `src/core/extension-status.ts#resynchronizePersistedTerminalWorkflowState (L1264-1283)`, `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NextWorkflowEntryStatus (L66)`, `src/core/next-workflow.ts#NextWorkflowDelegationOptions (L94-97)`, `src/core/next-workflow.ts#NextWorkflowCommandHandler (L104)`, `src/core/next-workflow.ts#markNextWorkflowEntryConsumed (L284-290)`, `src/core/next-workflow.ts#registerNextWorkflowCommandHandler (L357-362)`, `src/core/next-workflow.ts#resolveNextWorkflowCommandHandler (L372-374)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#registerReqReferencesCommand (L4437-4504)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)`, `src/index.ts#registerReqAuditCommand (L4577-4628)`, `src/index.ts#registerReqContinueCommand (L4638-4715)`, `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#registerPromptCommands (L4754-5035)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-664` | `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-665` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#redirectPromptCommandExecutionToRetainedWorktree (L2889-2931)`, `src/core/prompt-command-runtime.ts#finalizePromptCommandExecution (L3012-3139)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-666` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-667` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/prompt-command-runtime.ts#PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE (L1075)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-668` | `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)` |
| `REQ-669` | `src/core/next-workflow.ts#clearNextWorkflowCommands (L342-346)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-670` | `src/core/next-workflow.ts#clearNextWorkflowCommands (L342-346)`, `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-677` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AgentFinalOutputReport (L62-87)`, `src/core/agent-final-output.ts#FinalOutputValidationOptions (L93-100)`, `src/core/agent-final-output.ts#AgentFinalOutputParse (L107)`, `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/core/next-workflow.ts#captureNextWorkflowCommands (L216-244)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-678` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#MAX_FINAL_OUTPUT_SUMMARY_CODE_POINTS (L16)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_RESULT_VALUES (L25)`, `src/core/agent-final-output.ts#AgentFinalOutputResult (L32)`, `src/core/agent-final-output.ts#isAgentFinalOutputResult (L41-43)`, `src/core/agent-final-output.ts#FinalOutputValidationOptions (L93-100)`, `src/core/agent-final-output.ts#AgentFinalOutputParse (L107)`, `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES (L97)`, `src/core/resources.ts#InstalledPromptsContractSummary (L95-106)`, `src/core/resources.ts#readInstalledPromptsContractManifest (L115-142)`, `src/core/resources.ts#hasInstalledPromptCapability (L152-158)` |
| `REQ-679` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AgentFinalOutputReport (L62-87)`, `src/core/agent-final-output.ts#FinalOutputValidationOptions (L93-100)`, `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)` |
| `REQ-680` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-681` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#renderAgentFinalOutputMarkdownReport (L485-497)`, `src/core/agent-final-output.ts#ProcessScopedAgentFinalOutputStore (L735-738)`, `src/core/agent-final-output.ts#captureAgentFinalOutputReport (L764-766)`, `src/core/agent-final-output.ts#getCapturedAgentFinalOutputReport (L774-777)`, `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-682` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AgentFinalOutputReportField (L116-121)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_REPORT_FIELDS (L128)`, `src/core/agent-final-output.ts#renderAgentFinalOutputMarkdownReport (L485-497)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-683` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AgentFinalOutputReportField (L116-121)`, `src/core/agent-final-output.ts#renderAgentFinalOutputMarkdownReport (L485-497)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-684` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#renderAgentFinalOutputMarkdownReport (L485-497)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-688` | `src/core/agent-final-output.ts#AgentFinalOutputCommandEntry (L50-55)`, `src/core/agent-final-output.ts#describeJsonValueType (L164-172)`, `src/core/agent-final-output.ts#normalizeValidatedAgentFinalOutputCommands (L297-305)` |
| `REQ-689` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runWriteConfigCommand (L775-786)`, `src/core/config-cli.ts#executeConfigCli (L796-842)` |
| `REQ-690` | `src/core/config-cli-schema.ts#mergeScopeAbsentDefaults (L1214-1230)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runWriteConfigCommand (L775-786)` |
| `REQ-691` | `src/core/config-cli-schema.ts#mergeScopeAbsentDefaults (L1214-1230)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runWriteConfigCommand (L775-786)` |
| `REQ-692` | `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#runWriteConfigCommand (L775-786)` |
| `REQ-693` | `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#buildScopeMutationWritePayload (L1242-1262)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config-cli.ts#runSetCommand (L731-737)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)` |
| `REQ-694` | `src/core/config.ts#StaticCheckEntry (L66-77)`, `src/core/config.ts#normalizeStaticCheckEntries (L527-564)` |
| `REQ-695` | `src/core/config.ts#normalizeStaticCheckEntries (L527-564)`, `src/core/static-check.ts#STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS (L302)`, `src/core/static-check.ts#supportsStaticCheckDirScan (L463-468)` |
| `REQ-696` | `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-697` | `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-698` | `src/core/static-check.ts#STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS (L302)`, `src/core/static-check.ts#buildStaticCheckDirScanExclusionArgs (L636-642)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-699` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-700` | `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)` |
| `REQ-702` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-703` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)`, `src/core/result-json-validator.ts#renderResultJsonValidatorEntry (L383-415)`, `src/core/result-json-validator.ts#renderResultJsonValidationMarkdown (L427-437)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-704` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#JsonRootSummary (L47-60)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#measureJsonDepth (L164-180)`, `src/core/result-json-validator.ts#countJsonKeys (L190-202)`, `src/core/result-json-validator.ts#countJsonItems (L212-224)`, `src/core/result-json-validator.ts#summarizeJsonRoot (L236-257)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)` |
| `REQ-705` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#JsonParsePosition (L33-38)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#extractJsonParsePosition (L132-153)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-706` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorRequest (L113-118)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-707` | `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#buildResultJsonValidatorFileEntry (L351-370)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-710` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#isFinalOutputCandidateShape (L314-316)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)` |
| `REQ-711` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#isFinalOutputCandidateShape (L314-316)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)` |
| `REQ-712` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/prompt-closure-decisions.ts#planNonWorktreePostRestore (L481-503)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-713` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/agent-final-output.ts#renderAgentFinalOutputAnsiReport (L726-728)`, `src/core/ansi-style.ts#<file> (1)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-714` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/agent-final-output.ts#renderAgentFinalOutputAnsiReport (L726-728)`, `src/core/ansi-style.ts#<file> (1)`, `src/core/ansi-style.ts#ANSI_INTENSE_YELLOW (L19)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-715` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_ANSI_CODE_SPAN_PATTERN (L504)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_ANSI_INLINE_PATTERN (L511)`, `src/core/agent-final-output.ts#replaceAgentFinalOutputAnsiInline (L529-543)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryProtectedSpan (L602-607)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryPlainSegment (L616-630)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/agent-final-output.ts#renderAgentFinalOutputAnsiReport (L726-728)`, `src/core/ansi-style.ts#<file> (1)`, `src/core/ansi-style.ts#ANSI_BOLD (L40)`, `src/core/ansi-style.ts#ANSI_ITALIC (L47)`, `src/core/ansi-style.ts#ANSI_UNDERLINE (L54)`, `src/core/ansi-style.ts#ANSI_LINK (L61)`, `src/core/ansi-style.ts#ANSI_CODE (L68)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-716` | `src/core/ansi-style.ts#<file> (1)`, `src/core/ansi-style.ts#ANSI_INTENSE_WHITE (L26)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#CONTEXT_RETENTION_USAGE_PREFIX (L17)`, `src/core/retention-notification.ts#CONTEXT_RETENTION_USAGE_SUFFIX (L24)`, `src/core/retention-notification.ts#CONTEXT_RETENTION_PLAIN_SENTENCE (L31)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-717` | `src/core/ansi-style.ts#<file> (1)`, `src/core/ansi-style.ts#ANSI_INTENSE_YELLOW (L19)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionLine (L42-49)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-718` | `src/core/ansi-style.ts#<file> (1)`, `src/core/ansi-style.ts#ANSI_INTENSE_RED (L33)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyTerminalOrchestrationDiagnostic (L1421-1427)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-719` | `src/core/prompt-closure-decisions.ts#planNonWorktreePostRestore (L481-503)`, `src/core/prompt-closure-decisions.ts#planMatchedSuccessFinalization (L512-574)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyTerminalOrchestrationDiagnostic (L1421-1427)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)`, `src/index.ts#finalizeMatchedPromptSuccess (L1982-2109)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-720` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#renderAgentFinalOutputSectionTitleBox (L658-661)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-721` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#renderAgentFinalOutputSectionTitleBox (L658-661)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-722` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-723` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-724` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#wrapNextWorkflowTableCellText (L477-507)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-725` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#renderNextWorkflowRoundedTable (L536-566)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-726` | `src/core/agent-final-output.ts#MAX_FINAL_OUTPUT_SUMMARY_CODE_POINTS (L16)`, `src/core/agent-final-output.ts#isAgentFinalOutputResult (L41-43)`, `src/core/agent-final-output.ts#FinalOutputValidationOptions (L93-100)`, `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES (L97)`, `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#evaluateFinalOutputContractIssues (L282-292)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-727` | `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#evaluateFinalOutputContractIssues (L282-292)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)`, `src/core/result-json-validator.ts#renderResultJsonValidatorEntry (L383-415)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-728` | `src/core/agent-final-output.ts#validateFinalOutputJsonObject (L197-288)`, `src/core/agent-final-output.ts#isFinalOutputCandidateShape (L314-316)`, `src/core/agent-final-output.ts#parseAgentFinalOutput (L412-476)`, `src/core/result-json-validator.ts#<file> (1)`, `src/core/result-json-validator.ts#ResultJsonValidatorEntry (L71-104)`, `src/core/result-json-validator.ts#evaluateFinalOutputContractIssues (L282-292)`, `src/core/result-json-validator.ts#buildResultJsonValidatorEntry (L309-338)`, `src/core/result-json-validator.ts#renderResultJsonValidatorEntry (L383-415)`, `src/core/result-json-validator.ts#runResultJsonValidator (L456-481)` |
| `REQ-729` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_TEXT_COLUMN_MAX_WIDTH (L386)`, `src/core/next-workflow.ts#splitUnbreakableWordByDisplayWidth (L447-466)`, `src/core/next-workflow.ts#wrapNextWorkflowTableCellText (L477-507)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-730` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#renderNextWorkflowRoundedTable (L536-566)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-731` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#renderNextWorkflowRoundedTable (L536-566)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)`, `src/core/next-workflow.ts#formatNextWorkflowContinueCommandTable (L608-619)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-732` | `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputAnsiPrintout (L60-73)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-733` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#formatNextWorkflowContinueCommandTable (L608-619)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-734` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#formatNextWorkflowContinueCommandTable (L608-619)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildContextRetentionNotificationMessage (L87-99)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-738` | `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-739` | `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-740` | `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-741` | `src/core/next-workflow.ts#NEXT_WORKFLOW_EMPTY_LIST_TEXT (L626)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-742` | `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES (L54)`, `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES (L80)`, `src/core/pi-usereq-tools.ts#normalizeEnabledPiUsereqTools (L243-253)` |
| `REQ-744` | `src/core/package-manager.ts#buildPackageManagerExtensionChangelogKey (L1033-1035)`, `src/core/package-manager.ts#migratePackageManagerExtensionChangelogVersion (L1082-1086)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-745` | `src/core/package-manager.ts#parsePackageManagerGitSourceIdentity (L1004-1022)`, `src/core/package-manager.ts#migratePackageManagerExtensionChangelogVersion (L1082-1086)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-746` | `src/core/package-manager.ts#migratePackageManagerExtensionChangelogVersion (L1082-1086)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-747` | `src/core/package-manager.ts#buildPackageManagerExtensionChangelogKey (L1033-1035)`, `src/core/package-manager.ts#migratePackageManagerExtensionChangelogVersion (L1082-1086)`, `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-748` | `src/core/package-manager.ts#runPackageManagerUpgradeCommand (L1280-1282)` |
| `REQ-749` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_TABLE_ROW_FIXED_CHROME_WIDTH (L393)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_TABLE_RIGHT_MARGIN_WIDTH (L400)`, `src/core/next-workflow.ts#resolveNextWorkflowTextColumnTargetWidth (L411-424)`, `src/core/next-workflow.ts#readNextWorkflowTerminalColumns (L433-436)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)` |
| `REQ-750` | `src/core/next-workflow.ts#<file> (1)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_TEXT_COLUMN_MAX_WIDTH (L386)`, `src/core/next-workflow.ts#resolveNextWorkflowTextColumnTargetWidth (L411-424)`, `src/core/next-workflow.ts#readNextWorkflowTerminalColumns (L433-436)`, `src/core/next-workflow.ts#formatNextWorkflowCommandTable (L577-598)` |
| `REQ-763` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_ANSI_PROTECTED_SPAN_PATTERN (L519)`, `src/core/agent-final-output.ts#replaceAgentFinalOutputAnsiProtectedSpan (L552-557)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputQuotedSpan (L566-575)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryQuotedSpan (L584-593)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/ansi-style.ts#ANSI_ITALIC (L47)` |
| `REQ-764` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#replaceAgentFinalOutputAnsiProtectedSpan (L552-557)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputQuotedSpan (L566-575)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryQuotedSpan (L584-593)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)`, `src/core/ansi-style.ts#ANSI_ITALIC (L47)` |
| `REQ-765` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_ANSI_PROTECTED_SPAN_PATTERN (L519)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)` |
| `REQ-766` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_ANSI_PROTECTED_SPAN_PATTERN (L519)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)` |
| `REQ-767` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputQuotedSpan (L566-575)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryQuotedSpan (L584-593)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputInlineLine (L670-679)` |
| `REQ-768` | `src/core/context-file-size.ts#CONTEXT_OCCUPANCY_MENU_ALERT_THRESHOLD_PERCENT (L309)`, `src/core/context-file-size.ts#formatConfigMenuContextOccupancySuffix (L397-401)`, `src/index.ts#formatContextFilesSummary (L6367-6382)` |
| `REQ-769` | `src/core/context-file-size.ts#CONTEXT_OCCUPANCY_MENU_ALERT_THRESHOLD_PERCENT (L309)`, `src/core/context-file-size.ts#formatConfigMenuContextOccupancySuffix (L397-401)`, `src/index.ts#buildContextFilesMenuChoices (L6393-6436)` |
| `REQ-770` | `src/core/context-file-size.ts#formatConfigMenuContextOccupancySuffix (L397-401)` |
| `REQ-771` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#ProcessScopedResultRetentionStore (L21-24)`, `src/core/result-retention.ts#captureRetainedResultMessage (L53-55)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-772` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#ProcessScopedResultRetentionStore (L21-24)`, `src/core/result-retention.ts#getResultRetentionStore (L37-43)`, `src/core/result-retention.ts#getRetainedResultMessage (L64-66)`, `src/index.ts#notifyContextRetentionReminder (L1439-1465)` |
| `REQ-773` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#clearRetainedResultMessage (L75-77)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-774` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#clearRetainedResultMessage (L75-77)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-775` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#clearRetainedResultMessage (L75-77)`, `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)`, `src/index.ts#registerReqWtdCommand (L4347-4427)` |
| `REQ-776` | `src/core/result-retention.ts#<file> (1)`, `src/core/result-retention.ts#REQ_PRINT_RESULT_COMMAND_DESCRIPTION (L13)`, `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-777` | `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-778` | `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-779` | `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-780` | `src/core/next-workflow.ts#NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L24)`, `src/core/next-workflow.ts#NEXT_WORKFLOW_COMMAND_NAMES (L31)`, `src/core/next-workflow.ts#isForbiddenNextWorkflowCommand (L42-45)`, `src/core/prompt-command-catalog.ts#UI_SPECIALIZED_COMMAND_NAMES (L51)`, `src/core/prompt-command-catalog.ts#UI_SLASH_COMMAND_NAMES (L65)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L75)`, `src/core/prompt-command-catalog.ts#FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES (L85)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES (L97)`, `src/index.ts#registerReqPrintResultCommand (L4724-4744)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-781` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#PROMPT_COMMAND_FILE_REQUEST_NAMES (L19)`, `src/core/prompt-command-args.ts#PromptCommandUserRequestSource (L52)`, `src/core/prompt-command-args.ts#isPromptCommandFileRequestName (L86-88)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-782` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#PROMPT_COMMAND_EMPTY_REQUEST_PLACEHOLDER (L37)`, `src/core/prompt-command-args.ts#PromptCommandUserRequestSource (L52)`, `src/core/prompt-command-args.ts#PromptCommandUserRequest (L59-77)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-783` | `src/core/next-workflow.ts#NextWorkflowDelegationOptions (L94-97)`, `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#PromptCommandUserRequestSource (L52)`, `src/core/prompt-command-args.ts#PromptCommandUserRequest (L59-77)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-784` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#unescapeUserRequestPath (L97-99)`, `src/core/prompt-command-args.ts#parsePromptCommandFileSpec (L109-148)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-785` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#parsePromptCommandFileSpec (L109-148)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-786` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#parsePromptCommandFileSpec (L109-148)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-787` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#expandPromptCommandHomePath (L158-166)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-788` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#loadTextualUserRequestFile (L177-210)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-789` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#USER_REQUEST_BINARY_SAMPLE_SIZE (L45)`, `src/core/prompt-command-args.ts#loadTextualUserRequestFile (L177-210)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-790` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#PromptCommandUserRequest (L59-77)`, `src/core/prompt-command-args.ts#loadTextualUserRequestFile (L177-210)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-791` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#loadTextualUserRequestFile (L177-210)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-792` | `src/core/prompt-command-args.ts#PromptCommandUserRequest (L59-77)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-793` | `src/core/prompt-command-args.ts#<file> (1)`, `src/core/prompt-command-args.ts#PROMPT_COMMAND_FILE_REQUEST_NAMES (L19)`, `src/core/prompt-command-args.ts#PromptCommandUserRequestSource (L52)`, `src/core/prompt-command-args.ts#isPromptCommandFileRequestName (L86-88)`, `src/core/prompt-command-args.ts#ResolvePromptCommandUserRequestOptions (L226-229)` |
| `REQ-794` | `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-795` | `src/core/prompts.ts#renderPromptCommandSummary (L603-660)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-796` | `src/core/prompt-closure-decisions.ts#planPromptOrchestrationFinalization (L428-472)`, `src/core/retention-notification.ts#<file> (1)`, `src/core/retention-notification.ts#buildAgentFinalOutputBlockedGateMessage (L113-120)`, `src/index.ts#notifyAgentFinalOutputBlockedGate (L1393-1410)`, `src/index.ts#resolveGitHeadRevisionForBinding (L1733-1743)` |
| `REQ-797` | `src/index.ts#hasLeadingSeverityMarker (L1348-1350)`, `src/index.ts#notifyContextSafely (L1361-1381)` |
| `REQ-798` | `src/core/debug-runtime.ts#PromptDebugRunIdentity (L32-35)`, `src/core/debug-runtime.ts#ProcessScopedPromptDebugRunIdentityStore (L42-44)`, `src/core/debug-runtime.ts#setActivePromptDebugRunIdentity (L67-72)`, `src/core/debug-runtime.ts#getActivePromptDebugRunIdentity (L80-82)`, `src/core/debug-runtime.ts#resolveActivePromptDebugRunPrefix (L132-134)`, `src/core/debug-runtime.ts#formatDebugJsonLogFileName (L515-517)`, `src/core/debug-runtime.ts#resolveDebugJsonLogFilePath (L528-540)`, `src/core/debug-runtime.ts#appendDebugLogEntry (L679-704)`, `src/core/debug-runtime.ts#formatPromptDebugFileName (L829-834)`, `src/core/debug-runtime.ts#formatPromptDebugRequestFileName (L844-849)`, `src/core/debug-runtime.ts#formatPromptDebugPromptFileName (L859-864)`, `src/core/debug-runtime.ts#logDebugPromptRequest (L910-928)`, `src/core/debug-runtime.ts#logDebugPromptContent (L941-964)`, `src/core/debug-runtime.ts#CapturedPromptErrorPayload (L987-995)`, `src/core/debug-runtime.ts#formatPromptDebugErrorFileName (L1045-1051)`, `src/core/debug-runtime.ts#formatPromptDebugErrorPayloadFileName (L1062-1068)`, `src/core/debug-runtime.ts#formatPromptDebugErrorResponseFileName (L1079-1085)`, `src/core/debug-runtime.ts#formatPromptDebugErrorReplayFileName (L1096-1102)`, `src/core/debug-runtime.ts#formatPromptDebugErrorSessionFileName (L1113-1119)`, `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)`, `src/core/prompt-command-runtime.ts#PromptRunIdentity (L1735-1741)`, `src/core/prompt-command-runtime.ts#buildPromptRunIdentity (L1752-1764)`, `src/core/prompt-command-runtime.ts#buildReusedPromptRunIdentity (L1775-1806)`, `src/core/prompt-command-runtime.ts#PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY (L1813)`, `src/core/prompt-command-runtime.ts#establishPromptRunIdentity (L1824-1843)`, `src/core/prompt-command-runtime.ts#consumePromptRunIdentity (L1854-1868)`, `src/core/prompt-command-runtime.ts#consumeReusedPromptRunIdentity (L1879-1893)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-799` | `src/core/debug-runtime.ts#ProcessScopedPromptDebugRunIdentityStore (L42-44)`, `src/core/debug-runtime.ts#setActivePromptDebugRunIdentity (L67-72)`, `src/core/prompt-command-runtime.ts#buildPromptRunIdentity (L1752-1764)`, `src/core/prompt-command-runtime.ts#buildReusedPromptRunIdentity (L1775-1806)`, `src/core/prompt-command-runtime.ts#PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY (L1813)`, `src/core/prompt-command-runtime.ts#establishPromptRunIdentity (L1824-1843)`, `src/core/prompt-command-runtime.ts#consumePromptRunIdentity (L1854-1868)`, `src/core/prompt-command-runtime.ts#consumeReusedPromptRunIdentity (L1879-1893)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)` |
| `REQ-800` | `src/core/debug-runtime.ts#clearActivePromptDebugRunIdentity (L90-92)`, `src/core/debug-runtime.ts#formatPromptDebugRunTimestamp (L101-111)`, `src/core/debug-runtime.ts#resolveFallbackPromptDebugRunPrefix (L121-123)`, `src/core/debug-runtime.ts#resolveActivePromptDebugRunPrefix (L132-134)`, `src/core/debug-runtime.ts#resolveDebugJsonLogFilePath (L528-540)`, `src/core/debug-runtime.ts#appendDebugLogEntry (L679-704)` |
| `REQ-801` | `src/index.ts#buildDebugMenuChoices (L2925-3039)`, `src/index.ts#configureDebugMenu (L3050-3250)` |
| `REQ-802` | `src/core/debug-runtime.ts#flushCapturedPromptErrorPayload (L1324-1373)` |
| `REQ-803` | `src/core/extension-status.ts#reconcileReboundOrchestrationElapsedState (L249-259)`, `src/core/extension-status.ts#freezeAdoptedTerminalOrchestrationElapsed (L269-280)`, `src/core/extension-status.ts#startPiUsereqOrchestrationElapsed (L524-536)`, `src/core/extension-status.ts#closeInFlightOrchestration (L546-558)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#resolveElapsedTimerSnapshot (L805-823)`, `src/core/extension-status.ts#formatElapsedStatusValue (L837-843)`, `src/core/extension-status.ts#syncPiUsereqStatusTicker (L1039-1068)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-804` | `src/core/extension-status.ts#reconcileReboundOrchestrationElapsedState (L249-259)`, `src/core/extension-status.ts#freezeAdoptedTerminalOrchestrationElapsed (L269-280)`, `src/core/extension-status.ts#isPiUsereqWorkflowStateInFlight (L567-571)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#resolveElapsedTimerSnapshot (L805-823)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-805` | `src/core/extension-status.ts#isSessionStartReasonNewSession (L442-444)`, `src/core/extension-status.ts#markPendingEmptyContextReset (L452-454)`, `src/core/extension-status.ts#consumePendingEmptyContextReset (L462-467)`, `src/core/extension-status.ts#isPiUsereqContextEmptyAtOrchestrationStart (L497-513)`, `src/core/extension-status.ts#startPiUsereqOrchestrationElapsed (L524-536)`, `src/core/extension-status.ts#closeInFlightOrchestration (L546-558)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)` |
| `REQ-806` | `src/core/extension-status.ts#isSessionStartReasonNewSession (L442-444)`, `src/core/extension-status.ts#markPendingEmptyContextReset (L452-454)`, `src/core/extension-status.ts#consumePendingEmptyContextReset (L462-467)`, `src/core/extension-status.ts#isPiUsereqContextEmptyAtOrchestrationStart (L497-513)`, `src/core/extension-status.ts#startPiUsereqOrchestrationElapsed (L524-536)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)` |
| `REQ-807` | `src/core/extension-status.ts#isSessionStartReasonStartup (L431-433)`, `src/core/extension-status.ts#resetPiUsereqElapsedTimerState (L476-488)`, `src/core/extension-status.ts#startPiUsereqOrchestrationElapsed (L524-536)`, `src/core/extension-status.ts#closeInFlightOrchestration (L546-558)`, `src/core/extension-status.ts#applyOrchestrationElapsedLifecycle (L583-602)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-808` | `src/core/extension-status.ts#reconcileReboundOrchestrationElapsedState (L249-259)`, `src/core/extension-status.ts#freezeAdoptedTerminalOrchestrationElapsed (L269-280)`, `src/core/extension-status.ts#resolveElapsedTimerSnapshot (L805-823)`, `src/core/extension-status.ts#syncPiUsereqStatusTicker (L1039-1068)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-809` | `src/core/extension-status.ts#restorePersistedElapsedState (L218-224)`, `src/core/extension-status.ts#persistElapsedState (L233-239)`, `src/core/extension-status.ts#reconcileReboundOrchestrationElapsedState (L249-259)`, `src/core/extension-status.ts#freezeAdoptedTerminalOrchestrationElapsed (L269-280)`, `src/core/extension-status.ts#persistActiveRunOwnership (L289-291)`, `src/core/extension-status.ts#clearPersistedActiveRunOwnership (L299-301)`, `src/core/extension-status.ts#markPendingEmptyContextReset (L452-454)`, `src/core/extension-status.ts#setPiUsereqWorkflowState (L1207-1231)`, `src/core/extension-status.ts#updateExtensionStatus (L1295-1464)` |
| `REQ-810` | `src/core/extension-status.ts#resolveElapsedTimerSnapshot (L805-823)`, `src/core/extension-status.ts#formatElapsedStatusValue (L837-843)` |
| `REQ-811` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_SUMMARY_SECTION_LABEL (L145)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryQuotedSpan (L584-593)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryProtectedSpan (L602-607)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryPlainSegment (L616-630)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)` |
| `REQ-812` | `src/core/agent-final-output.ts#<file> (1)`, `src/core/agent-final-output.ts#AGENT_FINAL_OUTPUT_SUMMARY_SECTION_LABEL (L145)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryProtectedSpan (L602-607)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryPlainSegment (L616-630)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputSummaryBodyLine (L639-648)`, `src/core/agent-final-output.ts#colorizeAgentFinalOutputMarkdownText (L688-717)` |
| `REQ-813` | `src/core/source-presence.ts#NO_SOURCE_STATIC_CHECK_RESULT (L49)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-814` | `src/core/source-presence.ts#NO_SOURCE_STATIC_CHECK_RESULT (L49)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-815` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#REQ_WTD_COMMAND_DESCRIPTION (L42)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-816` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-817` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#prepareReqWtdCommandExecution (L952-977)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-818` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#redirectReqWtdExecutionToMainBranch (L811-874)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-819` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#ensureReqWtdMainBranch (L522-546)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-820` | `src/core/req-wtd-command.ts#<file> (1)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-821` | `src/core/req-wtd-command.ts#<file> (1)`, `src/core/req-wtd-command.ts#redirectReqWtdExecutionToMainBranch (L811-874)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)`, `src/index.ts#registerReqWtdCommand (L4347-4427)`, `src/index.ts#activatePiUsereqExtension (L6976-7006)` |
| `REQ-822` | `src/core/prompt-command-runtime.ts#RegisteredGitWorktree (L1939-1946)`, `src/core/prompt-command-runtime.ts#listRegisteredGitWorktrees (L2011-2059)`, `src/core/req-wtd-command.ts#ReqWtdResolvedTarget (L121-127)`, `src/core/req-wtd-command.ts#verifyReqWtdRegisteredTarget (L163-250)`, `src/core/req-wtd-command.ts#resolveReqWtdTarget (L261-417)`, `src/core/req-wtd-command.ts#reverifyReqWtdTarget (L428-455)`, `src/core/req-wtd-command.ts#executeReqWtdCommandExecution (L987-1159)` |
| `REQ-823` | `src/index.ts#rejectNonIdleReqCommand (L1477-1488)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-824` | `src/index.ts#autoRecoverTerminalReqCommandState (L1498-1518)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-825` | `src/core/prompt-command-runtime.ts#buildPromptWorktreeNamePattern (L1520-1527)`, `src/core/prompt-command-runtime.ts#PromptCommandReusedWorktree (L1534-1544)`, `src/core/prompt-command-runtime.ts#resolveReusedPromptWorktree (L1554-1612)`, `src/core/prompt-command-runtime.ts#establishPromptRunIdentity (L1824-1843)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-826` | `src/core/prompt-command-runtime.ts#buildReusedPromptRunIdentity (L1775-1806)`, `src/core/prompt-command-runtime.ts#establishPromptRunIdentity (L1824-1843)`, `src/core/prompt-command-runtime.ts#consumeReusedPromptRunIdentity (L1879-1893)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/core/prompt-command-runtime.ts#activatePromptCommandExecution (L2746-2802)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-827` | `src/core/prompt-command-runtime.ts#resolveReusedPromptWorktree (L1554-1612)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-828` | `src/core/prompt-command-runtime.ts#abortPromptCommandExecution (L2942-3001)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-829` | `src/core/prompt-command-runtime.ts#readPromptSessionParentSessionFile (L571-574)`, `src/core/prompt-command-runtime.ts#PromptCommandReusedWorktree (L1534-1544)`, `src/core/prompt-command-runtime.ts#resolveReusedPromptWorktree (L1554-1612)`, `src/core/prompt-command-runtime.ts#preparePromptCommandExecution (L2557-2735)`, `src/index.ts#registerPromptCommands (L4754-5035)` |
| `REQ-830` | `src/core/static-check.ts#STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS (L302)`, `src/core/static-check.ts#buildStaticCheckDirScanExclusionArgs (L636-642)` |
| `REQ-831` | `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-832` | `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-833` | `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-834` | `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-835` | `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)`, `src/index.ts#resetStaticCheckConfig (L5901-5903)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-836` | `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/index.ts#saveProjectConfig (L612-615)`, `src/index.ts#resetStaticCheckConfig (L5901-5903)`, `src/index.ts#configureStaticCheckMenu (L6177-6356)` |
| `REQ-837` | `src/core/extension-status.ts#syncPiUsereqStatusTicker (L1039-1068)`, `src/core/extension-status.ts#disposePiUsereqStatusController (L1473-1479)` |
| `REQ-838` | `src/core/extension-status.ts#disposePiUsereqStatusController (L1473-1479)` |
| `REQ-839` | `src/core/extension-status.ts#syncPiUsereqStatusTicker (L1039-1068)`, `src/core/extension-status.ts#disposePiUsereqStatusController (L1473-1479)` |
| `REQ-840` | `src/core/extension-status.ts#formatToolStatusValue (L852-854)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)` |
| `REQ-841` | `src/core/pi-usereq-tools.ts#PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES (L54)` |
| `REQ-842` | `src/core/req-audit-command.ts#REQ_AUDIT_COMMAND_DESCRIPTION (L25)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-843` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#assertReqAuditNoArgs (L151-159)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-844` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-845` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#ReqAuditInstalledState (L72)`, `src/core/req-audit-command.ts#resolveReqAuditInstalledState (L131-140)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-846` | `src/core/next-workflow.ts#wrapNextWorkflowTableCellText (L477-507)`, `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#REQ_AUDIT_TABLE_ROW_CHROME_WIDTH (L41)`, `src/core/req-audit-command.ts#REQ_AUDIT_TEXT_COLUMN_MIN_WIDTH (L48)`, `src/core/req-audit-command.ts#ReqAuditExecuteOptions (L62-65)`, `src/core/req-audit-command.ts#ReqAuditInstalledState (L72)`, `src/core/req-audit-command.ts#ReqAuditCheckerRow (L79-86)`, `src/core/req-audit-command.ts#ReqAuditResult (L93-104)`, `src/core/req-audit-command.ts#formatReqAuditCheckerEntry (L114-121)`, `src/core/req-audit-command.ts#readReqAuditTerminalColumns (L168-173)`, `src/core/req-audit-command.ts#buildReqAuditTableRows (L214-227)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/core/req-audit-command.ts#renderReqAuditTable (L280-304)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-847` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#ReqAuditExecuteOptions (L62-65)`, `src/core/req-audit-command.ts#ReqAuditResult (L93-104)`, `src/core/req-audit-command.ts#buildReqAuditTableRows (L214-227)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/core/req-audit-command.ts#renderReqAuditTable (L280-304)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-848` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#REQ_AUDIT_NO_CHECKERS_LINE (L33)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/index.ts#registerReqAuditCommand (L4577-4628)` |
| `REQ-849` | `src/core/config.ts#StaticCheckEntry (L66-77)`, `src/core/config.ts#normalizeStaticCheckEntries (L527-564)` |
| `REQ-850` | `src/core/config.ts#normalizeStaticCheckEntries (L527-564)`, `src/core/static-check.ts#supportsStaticCheckCrateScan (L477-483)` |
| `REQ-851` | `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-852` | `src/core/static-check.ts#filterCrateEvidenceLines (L900-924)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-853` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/config.ts#getDefaultConfig (L513-518)` |
| `REQ-854` | `src/core/static-check.ts#dispatchStaticCheckForFile (L1082-1085)` |
| `REQ-855` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-857` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-858` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-859` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-860` | `src/core/extension-status.ts#formatCheckStatusValue (L863-868)`, `src/core/extension-status.ts#buildPiUsereqStatusText (L975-1002)` |
| `REQ-861` | `src/core/config-cli-render.ts#formatConfigTable (L218-249)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)`, `src/core/config-cli.ts#buildInfoAllowedValuesTable (L247-259)`, `src/core/config-cli.ts#buildInfoItemSchemaTable (L279-292)` |
| `REQ-862` | `src/core/config-cli-render.ts#formatConfigTable (L218-249)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)`, `src/core/config-cli.ts#buildInfoAllowedValuesTable (L247-259)`, `src/core/config-cli.ts#buildInfoItemSchemaTable (L279-292)` |
| `REQ-863` | `src/core/config-cli-render.ts#ConfigTableFrame (L206)`, `src/core/config-cli-render.ts#formatConfigTable (L218-249)`, `src/core/config-cli.ts#buildPrintParameterDetails (L176-207)`, `src/core/config-cli.ts#buildInfoAllowedValuesTable (L247-259)`, `src/core/config-cli.ts#buildInfoItemSchemaTable (L279-292)` |
| `REQ-864` | `src/core/static-check.ts#STATIC_CHECK_TSC_IGNORE_CONFIG_PARAM (L324)`, `src/core/static-check.ts#isStaticCheckTscCommand (L333-335)`, `src/core/static-check.ts#filterStaticCheckTscIgnoreConfigArgs (L451-453)`, `src/core/static-check.ts#StaticCheckCommand (L567-626)`, `src/core/static-check.ts#StaticCheckCommand.constructor (L580-590)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)` |
| `REQ-865` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)`, `src/core/static-check.ts#isStaticCheckEntryExecutableAvailable (L1061-1070)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-866` | `src/core/static-check.ts#resolveCheckerExecutable (L1016-1023)`, `src/core/static-check.ts#isStaticCheckEntryExecutableAvailable (L1061-1070)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#recordUnavailableStaticCheckerSkip (L570-574)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-867` | `src/core/agent-tool-json.ts#selectMonolithicToolText (L149-159)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-868` | `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#recordUnavailableStaticCheckerSkip (L570-574)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-869` | `src/core/config-cli-schema.ts#STATIC_CHECK_FIELDS (L171)`, `src/core/config.ts#StaticCheckEntry (L66-77)`, `src/core/config.ts#normalizeStaticCheckEntries (L527-564)` |
| `REQ-870` | `src/core/config.ts#normalizeStaticCheckEntries (L527-564)`, `src/core/static-check.ts#supportsStaticCheckConfigScan (L419-424)` |
| `REQ-871` | `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-872` | `src/core/static-check.ts#resolveStaticCheckConfigScanFile (L434-441)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-873` | `src/core/static-check.ts#STATIC_CHECK_CONFIG_SCAN_COMMANDS (L352)`, `src/core/static-check.ts#getStaticCheckConfigScanFileName (L378-380)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)` |
| `REQ-874` | `src/core/static-check.ts#getStaticCheckConfigScanFileName (L378-380)`, `src/core/static-check.ts#resolveStaticCheckConfigScanFile (L434-441)`, `src/core/tool-runner.ts#recordMissingConfigScanFallbackWarning (L585-594)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-875` | `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-877` | `src/core/prompt-command-runtime.ts#copyPromptWorktreeNodeModules (L2145-2168)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)` |
| `REQ-878` | `src/core/prompt-command-runtime.ts#copyPromptWorktreeNodeModules (L2145-2168)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)` |
| `REQ-879` | `src/core/prompt-command-runtime.ts#copyPromptWorktreeNodeModules (L2145-2168)`, `src/core/prompt-command-runtime.ts#createPromptWorktree (L2182-2303)` |
| `REQ-881` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-882` | `src/core/extension-status.ts#readPendingPromptTerminalCandidate (L337-350)`, `src/core/extension-status.ts#clearPendingPromptFinalization (L359-365)`, `src/core/prompt-closure-decisions.ts#buildPromptTerminalCandidate (L253-277)`, `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/core/prompt-command-state.ts#PromptTerminalCandidate (L251-262)`, `src/core/prompt-command-state.ts#PersistedPromptCommandFinalizationSnapshot (L269-274)`, `src/core/prompt-command-state.ts#writePersistedPromptCommandFinalizationSnapshot (L301-311)`, `src/core/prompt-command-state.ts#readPersistedPromptCommandFinalizationSnapshot (L320-331)`, `src/core/prompt-command-state.ts#clearPersistedPromptCommandFinalizationSnapshot (L339-344)`, `src/index.ts#adoptPersistedPromptFinalizationSnapshot (L1611-1628)`, `src/index.ts#recordPromptTerminalCandidate (L1639-1654)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-883` | `src/core/extension-status.ts#readPendingPromptTerminalCandidate (L337-350)`, `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/core/prompt-command-state.ts#PromptTerminalCandidate (L251-262)`, `src/index.ts#dispatchPromptEndEffectsForCandidate (L1666-1690)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-884` | `src/core/prompt-closure-decisions.ts#resolveSettledPromptOutcome (L287-296)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-885` | `src/core/static-check.ts#StaticCheckCommand.headerLine (L599-601)`, `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#emitStaticCheckCommandBlock (L729-737)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/static-check.ts#dispatchStaticCheckForFile (L1082-1085)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-886` | `src/core/static-check.ts#StaticCheckBase.checkFile (L545-549)`, `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#formatStaticCheckEvidence (L651-657)`, `src/core/static-check.ts#emitStaticCheckCommandBlock (L729-737)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/static-check.ts#dispatchStaticCheckForFile (L1082-1085)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-887` | `src/core/static-check.ts#StaticCheckBase.run (L513-525)`, `src/core/static-check.ts#emitStaticCheckCommandBlock (L729-737)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/static-check.ts#dispatchStaticCheckForFile (L1082-1085)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-888` | `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-891` | `src/core/static-check.ts#StaticCheckBase.checkFile (L545-549)`, `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#emitStaticCheckCommandBlock (L729-737)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)`, `src/core/static-check.ts#dispatchStaticCheckForFile (L1082-1085)`, `src/core/tool-runner.ts#runFilesStaticCheck (L454-513)`, `src/core/tool-runner.ts#runProjectStaticCheck (L605-778)` |
| `REQ-893` | `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#formatStaticCheckEvidence (L651-657)`, `src/core/static-check.ts#emitStaticCheckCommandBlock (L729-737)` |
| `REQ-894` | `src/index.ts#notifyDebugToolCommandResult (L518-524)` |
| `REQ-895` | `src/index.ts#registerDebugToolCommands (L563-602)` |
| `REQ-896` | `src/core/debug-runtime.ts#isDebugWorkflowStateName (L366-368)`, `src/core/debug-runtime.ts#normalizeDebugLogOnStatus (L377-383)` |
| `REQ-897` | `src/core/debug-runtime.ts#setDebugLogOnStatusState (L394-406)`, `src/index.ts#buildDebugLogOnStatusMenuChoices (L2803-2829)`, `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)` |
| `REQ-898` | `src/index.ts#configureDebugLogOnStatusMenu (L2840-2916)` |
| `REQ-899` | `src/core/debug-runtime.ts#formatDebugLogOnStatusSummary (L415-424)`, `src/index.ts#buildDebugMenuChoices (L2925-3039)` |
| `REQ-900` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-901` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-902` | `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#STATIC_CHECK_SHELL_CONTROL_OPERATOR_PATTERN (L664)`, `src/core/static-check.ts#staticCheckArgumentsRequireShell (L673-677)`, `src/core/static-check.ts#renderStaticCheckShellCommandLine (L688-696)`, `src/core/static-check.ts#spawnStaticCheckProcess (L708-711)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)` |
| `REQ-903` | `src/core/static-check.ts#StaticCheckCommand.checkFile (L611-625)`, `src/core/static-check.ts#staticCheckArgumentsRequireShell (L673-677)`, `src/core/static-check.ts#spawnStaticCheckProcess (L708-711)`, `src/core/static-check.ts#dispatchStaticCheckForDirectories (L750-753)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)`, `src/core/static-check.ts#dispatchStaticCheckForCrate (L936-938)` |
| `REQ-904` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-905` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-906` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-907` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-908` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-909` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-910` | `src/core/static-check.ts#renderStaticCheckShellCommandLine (L688-696)`, `src/core/static-check.ts#spawnStaticCheckProcess (L708-711)` |
| `REQ-911` | `src/index.ts#registerReqAuditCommand (L4577-4628)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-912` | `src/index.ts#registerReqAuditCommand (L4577-4628)`, `src/index.ts#registerReqContinueCommand (L4638-4715)` |
| `REQ-913` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-914` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-915` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-916` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-917` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-918` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-919` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-920` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-921` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-922` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-923` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-924` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-925` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-926` | `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)` |
| `REQ-927` | `src/core/config.ts#STATIC_CHECK_DEFAULT_CONFIG (L197)`, `src/core/config.ts#DEFAULT_STATIC_CHECK_LANGUAGES (L204)`, `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/static-check-default-config.ts#<file> (1)`, `src/core/static-check-default-config.ts#STATIC_CHECK_DEFAULT_CONFIG_FILENAME (L19)`, `src/core/static-check-default-config.ts#resolveStaticCheckDefaultConfigPath (L38-40)` |
| `REQ-928` | `src/core/config.ts#STATIC_CHECK_DEFAULT_CONFIG (L197)`, `src/core/config.ts#DEFAULT_STATIC_CHECK_LANGUAGES (L204)`, `src/core/config.ts#DEFAULT_STATIC_CHECK_CHECKERS (L211)`, `src/core/config.ts#getDefaultStaticCheckConfig (L266-271)`, `src/core/static-check-default-config.ts#<file> (1)`, `src/core/static-check-default-config.ts#resolveStaticCheckDefaultConfigPath (L38-40)`, `src/core/static-check-default-config.ts#readStaticCheckDefaultConfigPayload (L50-62)`, `src/core/static-check-default-config.ts#parseStaticCheckDefaultConfigPayload (L130-158)`, `src/core/static-check-default-config.ts#loadStaticCheckDefaultConfig (L168-170)`, `src/core/static-check-default-config.ts#STATIC_CHECK_DEFAULT_CONFIG (L177)`, `src/core/static-check-default-config.ts#getStaticCheckDefaultConfig (L186-188)` |
| `REQ-929` | `src/core/static-check-default-config.ts#<file> (1)`, `src/core/static-check-default-config.ts#readStaticCheckDefaultConfigPayload (L50-62)`, `src/core/static-check-default-config.ts#parseStaticCheckDefaultEntry (L73-119)`, `src/core/static-check-default-config.ts#parseStaticCheckDefaultConfigPayload (L130-158)`, `src/core/static-check-default-config.ts#loadStaticCheckDefaultConfig (L168-170)` |
| `REQ-930` | `src/core/static-check-default-config.ts#parseStaticCheckDefaultEntry (L73-119)`, `src/core/static-check.ts#STATIC_CHECK_CONFIG_SCAN_COMMANDS (L352)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)` |
| `REQ-931` | `src/core/config-cli-schema.ts#STATIC_CHECK_FIELDS (L171)`, `src/core/config.ts#StaticCheckEntry (L66-77)`, `src/core/static-check.ts#resolveStaticCheckEntryConfigScanArgs (L390-395)`, `src/core/static-check.ts#resolveStaticCheckEntryConfigFallbackArgs (L405-410)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)` |
| `REQ-932` | `src/core/static-check.ts#STATIC_CHECK_CONFIG_SCAN_COMMANDS (L352)`, `src/core/static-check.ts#resolveStaticCheckEntryConfigScanArgs (L390-395)`, `src/core/static-check.ts#resolveStaticCheckEntryConfigFallbackArgs (L405-410)`, `src/core/static-check.ts#dispatchStaticCheckForConfig (L798-800)`, `src/core/static-check.ts#dispatchStaticCheckForFiles (L846-849)` |
| `REQ-933` | `src/core/config.ts#cloneStaticCheckEntry (L220-240)`, `src/core/config.ts#normalizeStaticCheckEntries (L527-564)`, `src/core/static-check-default-config.ts#parseStaticCheckDefaultEntry (L73-119)` |
| `REQ-934` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#REQ_AUDIT_TEXT_COLUMN_WRAP_WIDTH (L55)`, `src/core/req-audit-command.ts#resolveReqAuditTextColumnTargetWidth (L185-203)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/core/req-audit-command.ts#renderReqAuditTable (L280-304)` |
| `REQ-935` | `src/core/req-audit-command.ts#<file> (1)`, `src/core/req-audit-command.ts#buildReqAuditTableRows (L214-227)`, `src/core/req-audit-command.ts#executeReqAuditCommand (L239-242)`, `src/core/req-audit-command.ts#renderReqAuditTable (L280-304)` |
| `REQ-936` | `src/core/extension-status.ts#formatContextUsageBar (L759-774)` |
| `REQ-940` | `src/core/prompt-command-runtime.ts#writePromptExecutionSessionSnapshot (L357-383)`, `src/core/prompt-command-runtime.ts#preservePromptCommandExecutionTranscript (L641-738)` |
| `REQ-941` | `src/core/req-wtd-command.ts#ensureReqWtdBaseSessionFile (L648-669)`, `src/core/req-wtd-command.ts#allocateReqWtdBaseSessionFile (L706-720)` |
| `REQ-943` | `src/core/prompt-front-matter.ts#parsePromptFrontMatter (L101-115)` |
| `REQ-944` | `src/core/prompt-front-matter.ts#resolvePromptDescription (L157-161)`, `src/index.ts#resolvePromptCommandDescription (L1322-1326)` |
| `REQ-945` | `src/core/prompts.ts#buildPromptReplacements (L461-474)`, `src/core/prompts.ts#renderBundledCommitInstruction (L486-500)`, `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-946` | `src/core/prompts.ts#buildPromptReplacements (L461-474)` |
| `REQ-947` | `src/core/prompts.ts#renderPrompt (L536-582)` |
| `REQ-948` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/core/prompt-command-state.ts#hasConsumedTerminalRun (L525-530)`, `src/core/prompt-command-state.ts#markTerminalRunConsumed (L538-550)`, `src/core/prompt-command-state.ts#clearConsumedTerminalRuns (L557-559)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-949` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-950` | `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-951` | `src/core/prompt-closure-decisions.ts#planAgentEndRouting (L334-349)`, `src/core/prompt-closure-decisions.ts#planAgentSettledRouting (L389-419)`, `src/index.ts#handleExtensionStatusEvent (L2271-2668)` |
| `REQ-952` | `src/index.ts#writePersistedLocalConfigToEditor (L777-783)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-953` | `src/index.ts#formatLocalConfigPathForMenu (L624-628)`, `src/index.ts#configurePiUsereq (L6684-6947)` |
| `REQ-954` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#buildScopeMutationWritePayload (L1242-1262)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#ensureGlobalConfigFile (L537-552)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config-cli.ts#runUnsetCommand (L747-753)`, `src/core/config.ts#<file> (1)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-955` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/config-cli-schema.ts#<file> (1)`, `src/core/config-cli-schema.ts#ConfigScope (L24)`, `src/core/config-cli-schema.ts#createStaticCheckLanguageSections (L415-452)`, `src/core/config-cli-schema.ts#getConfigSchema (L460-941)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#loadConfigCliState (L447-453)`, `src/core/config-cli.ts#resolveScopeWritePath (L463-465)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config.ts#UseReqLocalConfig (L99-104)`, `src/core/config.ts#UseReqGlobalConfig (L111-150)`, `src/core/config.ts#UseReqConfig (L157)`, `src/core/config.ts#normalizeLocalConfigPayload (L429-437)`, `src/core/config.ts#normalizeGlobalConfigPayload (L446-504)`, `src/core/config.ts#loadLocalConfig (L627-629)`, `src/core/config.ts#loadGlobalConfig (L638-640)`, `src/core/config.ts#loadConfig (L650-655)`, `src/core/config.ts#buildPersistedLocalConfig (L664-685)`, `src/core/config.ts#buildPersistedGlobalConfig (L694-739)`, `src/core/config.ts#getPersistedLocalConfigPayload (L760-762)`, `src/core/config.ts#getPersistedGlobalConfigPayload (L771-773)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveGlobalConfig (L794-796)`, `src/core/config.ts#saveConfig (L806-809)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-956` | `src/cli.ts#applyEnableStaticCheckSpecs (L227-250)`, `src/core/config-cli.ts#<file> (1)`, `src/core/config-cli.ts#persistScopeMutation (L660-677)`, `src/core/config.ts#<file> (1)`, `src/core/config.ts#saveLocalConfig (L783-785)`, `src/core/config.ts#saveConfig (L806-809)`, `src/core/tool-runner.ts#loadAndRepairConfig (L252-257)`, `src/index.ts#saveProjectConfig (L612-615)` |
| `REQ-959` | `src/core/prompt-command-runtime.ts#verifyPromptCommandClosureArtifacts (L806-879)`, `src/core/prompt-command-runtime.ts#verifyReadOnlyWorkflowIntegrity (L1145-1184)` |
| `REQ-961` | `src/core/runtime-project-paths.ts#GIT_BRANCH_CACHE_TTL_MS (L75)`, `src/core/runtime-project-paths.ts#invalidateRuntimeGitBranchCache (L91-97)`, `src/core/runtime-project-paths.ts#resolveRuntimeGitBranchName (L106-127)` |
| `REQ-962` | `src/core/prompts.ts#resolvePiDevSourcePromptPath (L111-117)`, `src/core/prompts.ts#formatPiDevConformanceBlock (L126-156)`, `src/core/prompts.ts#buildPiDevConformanceBlock (L166-175)` |
| `REQ-963` | `src/core/source-analyzer.ts#formatCompactMarkdown (L2233-2284)` |
| `REQ-964` | `src/core/doxygen-parser.ts#extractSatisfiedRequirementIds (L344-347)` |
| `REQ-965` | `src/core/doxygen-parser.ts#findInlineBacktickRanges (L65-79)`, `src/core/source-analyzer.ts#SourceAnalyzer.scanHdlBlockEnd (L1482-1593)` |
| `REQ-966` | `src/core/generate-markdown.ts#collectSourceSymbolTraceability (L154-157)`, `src/core/generate-markdown.ts#generateCompactReferencesMarkdown (L214-255)`, `src/core/source-analyzer.ts#SourceSymbolTraceEntry (L2143-2150)`, `src/core/source-analyzer.ts#extractFileTraceEntries (L2187-2221)`, `src/core/source-analyzer.ts#buildRequirementTraceabilityIndex (L2296-2358)` |
| `REQ-967` | `src/core/config.ts#detectSourceGuidelineLanguages (L888-918)` |
| `REQ-968` | `src/core/srs-tools.ts#<file> (1)`, `src/core/srs-tools.ts#ParsedSrsRequirement (L20-30)`, `src/core/srs-tools.ts#ParsedSrsDocument (L36-42)`, `src/core/srs-tools.ts#parseSrsDocument (L70-173)`, `src/core/srs-tools.ts#SrsLookupParams (L209-216)`, `src/core/srs-tools.ts#runSrsLookup (L228-230)` |
| `REQ-969` | `src/core/generate-markdown.ts#collectSourceSymbolTraceability (L154-157)`, `src/core/source-analyzer.ts#extractFileTraceEntries (L2187-2221)`, `src/core/srs-tools.ts#<file> (1)`, `src/core/srs-tools.ts#SrsTraceParams (L358-362)`, `src/core/srs-tools.ts#runSrsTrace (L374-376)` |
| `REQ-970` | `src/core/srs-tools.ts#<file> (1)`, `src/core/srs-tools.ts#ParsedSrsRequirement (L20-30)`, `src/core/srs-tools.ts#ParsedSrsDocument (L36-42)`, `src/core/srs-tools.ts#parseSrsDocument (L70-173)`, `src/core/srs-tools.ts#runSrsLint (L539-653)` |
| `REQ-971` | `src/core/srs-tools.ts#<file> (1)`, `src/core/srs-tools.ts#RunProjectTestsParams (L659-664)`, `src/core/srs-tools.ts#tokenizeCommandArgs (L681-752)`, `src/core/srs-tools.ts#detectDefaultTestCommand (L794-849)`, `src/core/srs-tools.ts#runProjectTests (L860-862)` |
| `REQ-972` | `src/core/command-report-entry.ts#buildReqRenumberCommandReportEntryData (L119-138)`, `src/core/req-renumber-command.ts#<file> (1)`, `src/core/req-renumber-command.ts#REQ_RENUMBER_COMMAND_DESCRIPTION (L21)`, `src/core/req-renumber-command.ts#REQ_RENUMBER_COMMIT_MESSAGE (L28)`, `src/core/req-renumber-command.ts#ReqRenumberCommandPlan (L35-42)`, `src/core/req-renumber-command.ts#ReqRenumberMappingEntry (L48-51)`, `src/core/req-renumber-command.ts#SrsRenumberResult (L57-61)`, `src/core/req-renumber-command.ts#ReqRenumberCommandExecutionResult (L67-74)`, `src/core/req-renumber-command.ts#applySinglePassIdMap (L195-200)`, `src/core/req-renumber-command.ts#applyIdMapToSrsDocument (L210-260)`, `src/core/req-renumber-command.ts#renumberSrsContent (L270-323)`, `src/core/req-renumber-command.ts#rewriteSatisfiesTagsInBuffer (L931-982)`, `src/core/req-renumber-command.ts#prepareReqRenumberCommandExecution (L1043-1076)`, `src/core/req-renumber-command.ts#executeReqRenumberCommandExecution (L1087-1290)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)` |
| `REQ-973` | `src/core/next-workflow.ts#NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L24)`, `src/core/prompt-command-catalog.ts#MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES (L75)`, `src/core/req-renumber-command.ts#<file> (1)`, `src/index.ts#registerReqRenumberCommand (L4514-4567)` |
| `REQ-974` | `src/core/prompt-closure-decisions.ts#MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS (L21)`, `src/core/prompt-closure-decisions.ts#buildJsonRepairFollowUpMessage (L305-311)`, `src/core/prompt-closure-decisions.ts#isPromptJsonRepairEligible (L320-325)`, `src/core/prompt-closure-decisions.ts#resolveAgentEndClosureAction (L358-380)`, `src/core/prompt-command-state.ts#readPromptJsonRepairAttempts (L409-411)`, `src/core/prompt-command-state.ts#incrementPromptJsonRepairAttempts (L420-425)`, `src/core/prompt-command-state.ts#clearPromptJsonRepairAttempts (L433-440)`, `src/index.ts#buildPromptJsonRepairKey (L2201-2203)`, `src/index.ts#clearPromptJsonRepairAttempt (L2211-2217)`, `src/index.ts#maybeDispatchJsonRepairFollowUp (L2230-2257)` |
| `REQ-978` | `src/core/pi-usereq-tools.ts#PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS (L99)`, `src/core/pi-usereq-tools.ts#PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTION_KEYS (L185)`, `src/core/pi-usereq-tools.ts#normalizeEnabledPiUsereqTools (L243-253)` |
| `REQ-979` | `src/core/pi-usereq-tools.ts#normalizeEnabledPiUsereqTools (L243-253)` |
| `REQ-980` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#SUPPORTED_CONTRACT_SCHEMA_VERSION (L21)`, `src/core/prompts-contract-verifier.ts#PromptsContractV1 (L98-105)`, `src/core/prompts-contract-verifier.ts#ContractVerificationIssue (L112-116)`, `src/core/prompts-contract-verifier.ts#VerifyPromptsContractOptions (L123-127)`, `src/core/prompts-contract-verifier.ts#PromptsContractVerificationResult (L134-148)`, `src/core/prompts-contract-verifier.ts#parseStrictSemver (L240-249)`, `src/core/prompts-contract-verifier.ts#compareSemver (L260-275)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)` |
| `REQ-981` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#SUPPORTED_CONTRACT_CAPABILITIES (L28)`, `src/core/prompts-contract-verifier.ts#SupportedContractCapability (L40)`, `src/core/prompts-contract-verifier.ts#PromptsContractV1 (L98-105)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)`, `src/core/resources.ts#InstalledPromptsContractSummary (L95-106)`, `src/core/resources.ts#readInstalledPromptsContractManifest (L115-142)`, `src/core/resources.ts#hasInstalledPromptCapability (L152-158)` |
| `REQ-982` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#ContractFileRole (L47)`, `src/core/prompts-contract-verifier.ts#ContractFileEntry (L54-58)`, `src/core/prompts-contract-verifier.ts#PromptsContractV1 (L98-105)`, `src/core/prompts-contract-verifier.ts#sha256Hex (L293-295)`, `src/core/prompts-contract-verifier.ts#resolveAssetRootLayout (L318-355)`, `src/core/prompts-contract-verifier.ts#scanCandidateAssetDirectories (L365-456)`, `src/core/prompts-contract-verifier.ts#validateManifestFiles (L468-620)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)` |
| `REQ-983` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#resolveAssetRootLayout (L318-355)`, `src/core/prompts-contract-verifier.ts#scanCandidateAssetDirectories (L365-456)`, `src/core/prompts-contract-verifier.ts#validateManifestFiles (L468-620)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)` |
| `REQ-984` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#ContractPlaceholderRule (L65-69)`, `src/core/prompts-contract-verifier.ts#ContractWorkflowEntry (L76-91)`, `src/core/prompts-contract-verifier.ts#PromptsContractV1 (L98-105)`, `src/core/prompts-contract-verifier.ts#validatePlaceholderRule (L632-708)`, `src/core/prompts-contract-verifier.ts#validateManifestWorkflows (L720-1090)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)` |
| `REQ-985` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#PromptsContractVerificationResult (L134-148)`, `src/core/prompts-contract-verifier.ts#runIsolatedDryRenderChecks (L1103-1220)`, `src/core/prompts-contract-verifier.ts#verifyPromptsContract (L1229-1459)` |
| `REQ-986` | `src/core/prompts-contract-verifier.ts#<file> (1)`, `src/core/prompts-contract-verifier.ts#ContractVerificationIssue (L112-116)`, `src/core/prompts-contract-verifier.ts#VerifyPromptsContractOptions (L123-127)`, `src/core/prompts-contract-verifier.ts#PromptsContractVerificationResult (L134-148)`, `src/core/prompts-contract-verifier.ts#VerifyPromptsContractCliArgs (L1466-1473)`, `src/core/prompts-contract-verifier.ts#parseVerifyPromptsContractCliArgs (L1482-1536)`, `src/core/prompts-contract-verifier.ts#runVerifyPromptsContractCli (L1546-1551)` |
| `REQ-987` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#ActiveSrsRequirement (L71-77)`, `src/core/verification-ledger.ts#WorkspaceFingerprintSnapshot (L84-91)`, `src/core/verification-ledger.ts#parseActiveSrsRequirements (L284-353)`, `src/core/verification-ledger.ts#computeWorkspaceFingerprint (L396-519)` |
| `REQ-988` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#TRACKED_TOOL_GATE_NAMES (L22)`, `src/core/verification-ledger.ts#ToolGateName (L35)`, `src/core/verification-ledger.ts#ToolGateStatus (L42)`, `src/core/verification-ledger.ts#VerificationToolGateView (L125-129)`, `src/core/verification-ledger.ts#VerificationStatusSummary (L136-147)`, `src/core/verification-ledger.ts#RecordHostToolGateInput (L154-159)`, `src/core/verification-ledger.ts#buildStatusSummary (L846-932)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordHostToolGate (L1139-1178)` |
| `REQ-989` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VerificationSessionContext (L98-107)`, `src/core/verification-ledger.ts#VerificationStatusSummary (L136-147)`, `src/core/verification-ledger.ts#VerificationActionInput (L166)`, `src/core/verification-ledger.ts#resolveVerificationLedgerPath (L554-571)`, `src/core/verification-ledger.ts#loadPersistedLedger (L612-645)`, `src/core/verification-ledger.ts#loadOrInitLedger (L941-1001)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)`, `src/core/verification-ledger.ts#executeVerificationAction (L1189-1213)` |
| `REQ-990` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VERIFICATION_WORKFLOW_NAMES (L49)`, `src/core/verification-ledger.ts#VerificationWorkflowName (L64)`, `src/core/verification-ledger.ts#ActiveSrsRequirement (L71-77)`, `src/core/verification-ledger.ts#VerificationSessionContext (L98-107)`, `src/core/verification-ledger.ts#parseActiveSrsRequirements (L284-353)`, `src/core/verification-ledger.ts#resolveEffectiveScope (L658-689)`, `src/core/verification-ledger.ts#loadOrInitLedger (L941-1001)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)` |
| `REQ-991` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VerificationStatusSummary (L136-147)`, `src/core/verification-ledger.ts#isStoredVerdictStale (L799-833)`, `src/core/verification-ledger.ts#buildStatusSummary (L846-932)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)` |
| `REQ-992` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VerificationRecordItem (L114-118)`, `src/core/verification-ledger.ts#extractEvidenceFilePaths (L698-729)`, `src/core/verification-ledger.ts#validateAndHashEvidencePaths (L740-788)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)`, `src/core/verification-ledger.ts#executeVerificationAction (L1189-1213)` |
| `REQ-993` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VERIFICATION_WORKFLOW_NAMES (L49)`, `src/core/verification-ledger.ts#VerificationWorkflowName (L64)`, `src/core/verification-ledger.ts#VerificationStatusSummary (L136-147)`, `src/core/verification-ledger.ts#buildStatusSummary (L846-932)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)` |
| `REQ-994` | `src/core/verification-ledger.ts#<file> (1)`, `src/core/verification-ledger.ts#VerificationSessionContext (L98-107)`, `src/core/verification-ledger.ts#resolveLedgerStorageDir (L530-544)`, `src/core/verification-ledger.ts#resolveVerificationLedgerPath (L554-571)`, `src/core/verification-ledger.ts#persistLedgerAtomically (L580-600)`, `src/core/verification-ledger.ts#loadPersistedLedger (L612-645)`, `src/core/verification-ledger.ts#loadOrInitLedger (L941-1001)`, `src/core/verification-ledger.ts#getVerificationStatus (L1011-1025)`, `src/core/verification-ledger.ts#recordVerificationVerdicts (L1036-1128)`, `src/core/verification-ledger.ts#recordHostToolGate (L1139-1178)`, `src/core/verification-ledger.ts#cleanupVerificationLedger (L1222-1243)`, `src/core/verification-ledger.ts#pruneExpiredVerificationLedgers (L1253-1279)` |
| `TST-272` | `src/core/extension-status.ts#formatToolStatusValue (L852-854)` |
| `TST-278` | `src/core/extension-status.ts#formatCheckStatusValue (L863-868)` |

### Uncovered SRS Requirements (518)
`CTN-002`, `CTN-003`, `CTN-004`, `CTN-005`, `CTN-006`, `CTN-007`, `CTN-008`, `CTN-009`, `CTN-010`, `CTN-015`, `CTN-016`, `CTN-020`, `CTN-021`, `CTN-025`, `CTN-026`, `CTN-027`, `CTN-028`, `CTN-029`, `CTN-030`, `CTN-031`, `CTN-032`, `CTN-033`, `DES-001`, `DES-004`, `DES-005`, `DES-006`, `DES-007`, `DES-008`, `DES-009`, `DES-011`, `DES-012`, `DES-013`, `DES-017`, `DES-022`, `DES-023`, `DES-024`, `DES-025`, `DES-028`, `DES-029`, `DES-033`, `DES-035`, `DES-036`, `DES-039`, `DES-046`, `DES-050`, `PRJ-001`, `PRJ-003`, `PRJ-004`, `PRJ-005`, `PRJ-006`, `PRJ-007`, `PRJ-011`, `REQ-001`, `REQ-018`, `REQ-020`, `REQ-021`, `REQ-038`, `REQ-040`, `REQ-041`, `REQ-042`, `REQ-043`, `REQ-046`, `REQ-047`, `REQ-048`, `REQ-049`, `REQ-050`, `REQ-051`, `REQ-052`, `REQ-053`, `REQ-054`, `REQ-055`, `REQ-056`, `REQ-057`, `REQ-058`, `REQ-059`, `REQ-060`, `REQ-061`, `REQ-062`, `REQ-065`, `REQ-081`, `REQ-082`, `REQ-084`, `REQ-085`, `REQ-086`, `REQ-087`, `REQ-088`, `REQ-138`, `REQ-139`, `REQ-140`, `REQ-141`, `REQ-142`, `REQ-143`, `REQ-144`, `REQ-155`, `REQ-157`, `REQ-158`, `REQ-173`, `REQ-259`, `REQ-266`, `REQ-269`, `REQ-270`, `REQ-290`, `REQ-356`, `REQ-359`, `REQ-379`, `REQ-380`, `REQ-381`, `REQ-382`, `REQ-383`, `REQ-384`, `REQ-385`, `REQ-386`, `REQ-387`, `REQ-388`, `REQ-389`, `REQ-390`, `REQ-391`, `REQ-392`, `REQ-393`, `REQ-394`, `REQ-395`, `REQ-396`, `REQ-397`, `REQ-398`, `REQ-399`, `REQ-419`, `REQ-434`, `REQ-460`, `REQ-466`, `REQ-467`, `REQ-468`, `REQ-479`, `REQ-488`, `REQ-490`, `REQ-491`, `REQ-492`, `REQ-493`, `REQ-494`, `REQ-495`, `REQ-496`, `REQ-497`, `REQ-498`, `REQ-499`, `REQ-500`, `REQ-501`, `REQ-530`, `REQ-564`, `REQ-565`, `REQ-566`, `REQ-567`, `REQ-568`, `REQ-569`, `REQ-570`, `REQ-571`, `REQ-572`, `REQ-573`, `REQ-574`, `REQ-597`, `REQ-598`, `REQ-599`, `REQ-600`, `REQ-601`, `REQ-602`, `REQ-603`, `REQ-604`, `REQ-605`, `REQ-606`, `REQ-607`, `REQ-608`, `REQ-634`, `REQ-642`, `REQ-643`, `REQ-685`, `REQ-686`, `REQ-687`, `REQ-701`, `REQ-708`, `REQ-709`, `REQ-735`, `REQ-736`, `REQ-737`, `REQ-743`, `REQ-751`, `REQ-752`, `REQ-753`, `REQ-754`, `REQ-755`, `REQ-756`, `REQ-757`, `REQ-758`, `REQ-759`, `REQ-760`, `REQ-761`, `REQ-762`, `REQ-876`, `REQ-880`, `REQ-892`, `REQ-937`, `REQ-938`, `REQ-939`, `REQ-942`, `REQ-957`, `REQ-958`, `REQ-960`, `REQ-975`, `REQ-976`, `REQ-977`, `TST-001`, `TST-002`, `TST-003`, `TST-004`, `TST-005`, `TST-006`, `TST-009`, `TST-010`, `TST-011`, `TST-012`, `TST-013`, `TST-014`, `TST-015`, `TST-016`, `TST-017`, `TST-018`, `TST-019`, `TST-020`, `TST-021`, `TST-022`, `TST-023`, `TST-024`, `TST-025`, `TST-026`, `TST-027`, `TST-028`, `TST-029`, `TST-030`, `TST-031`, `TST-032`, `TST-033`, `TST-034`, `TST-035`, `TST-036`, `TST-037`, `TST-038`, `TST-039`, `TST-040`, `TST-041`, `TST-042`, `TST-043`, `TST-044`, `TST-045`, `TST-046`, `TST-047`, `TST-048`, `TST-049`, `TST-050`, `TST-051`, `TST-052`, `TST-053`, `TST-054`, `TST-055`, `TST-056`, `TST-057`, `TST-058`, `TST-059`, `TST-060`, `TST-061`, `TST-063`, `TST-064`, `TST-065`, `TST-066`, `TST-067`, `TST-068`, `TST-069`, `TST-070`, `TST-071`, `TST-072`, `TST-073`, `TST-074`, `TST-075`, `TST-076`, `TST-077`, `TST-078`, `TST-079`, `TST-080`, `TST-081`, `TST-082`, `TST-083`, `TST-084`, `TST-085`, `TST-086`, `TST-087`, `TST-088`, `TST-089`, `TST-090`, `TST-091`, `TST-092`, `TST-093`, `TST-094`, `TST-095`, `TST-096`, `TST-097`, `TST-098`, `TST-099`, `TST-100`, `TST-101`, `TST-102`, `TST-103`, `TST-104`, `TST-108`, `TST-109`, `TST-110`, `TST-111`, `TST-112`, `TST-113`, `TST-114`, `TST-115`, `TST-116`, `TST-117`, `TST-118`, `TST-119`, `TST-120`, `TST-121`, `TST-122`, `TST-123`, `TST-125`, `TST-126`, `TST-127`, `TST-128`, `TST-129`, `TST-131`, `TST-132`, `TST-133`, `TST-134`, `TST-135`, `TST-136`, `TST-137`, `TST-138`, `TST-139`, `TST-140`, `TST-141`, `TST-142`, `TST-143`, `TST-144`, `TST-145`, `TST-146`, `TST-147`, `TST-148`, `TST-149`, `TST-150`, `TST-151`, `TST-152`, `TST-153`, `TST-154`, `TST-155`, `TST-156`, `TST-157`, `TST-159`, `TST-160`, `TST-161`, `TST-162`, `TST-163`, `TST-164`, `TST-165`, `TST-166`, `TST-167`, `TST-168`, `TST-169`, `TST-170`, `TST-171`, `TST-172`, `TST-173`, `TST-174`, `TST-175`, `TST-176`, `TST-177`, `TST-178`, `TST-179`, `TST-180`, `TST-181`, `TST-182`, `TST-183`, `TST-184`, `TST-185`, `TST-186`, `TST-187`, `TST-188`, `TST-190`, `TST-193`, `TST-194`, `TST-195`, `TST-196`, `TST-197`, `TST-198`, `TST-199`, `TST-200`, `TST-201`, `TST-202`, `TST-203`, `TST-204`, `TST-205`, `TST-206`, `TST-207`, `TST-208`, `TST-209`, `TST-210`, `TST-211`, `TST-212`, `TST-213`, `TST-214`, `TST-215`, `TST-216`, `TST-217`, `TST-218`, `TST-219`, `TST-221`, `TST-225`, `TST-226`, `TST-227`, `TST-228`, `TST-229`, `TST-230`, `TST-231`, `TST-232`, `TST-233`, `TST-234`, `TST-235`, `TST-236`, `TST-237`, `TST-238`, `TST-239`, `TST-240`, `TST-241`, `TST-242`, `TST-243`, `TST-244`, `TST-245`, `TST-246`, `TST-247`, `TST-248`, `TST-249`, `TST-250`, `TST-251`, `TST-252`, `TST-253`, `TST-254`, `TST-255`, `TST-256`, `TST-257`, `TST-258`, `TST-259`, `TST-260`, `TST-261`, `TST-262`, `TST-263`, `TST-264`, `TST-265`, `TST-266`, `TST-267`, `TST-268`, `TST-269`, `TST-270`, `TST-271`, `TST-273`, `TST-274`, `TST-275`, `TST-276`, `TST-277`, `TST-279`, `TST-280`, `TST-281`, `TST-282`, `TST-283`, `TST-284`, `TST-285`, `TST-286`, `TST-287`, `TST-288`, `TST-289`, `TST-290`, `TST-291`, `TST-292`, `TST-295`, `TST-296`, `TST-297`, `TST-298`, `TST-299`, `TST-300`, `TST-301`, `TST-302`, `TST-303`, `TST-304`, `TST-305`, `TST-306`, `TST-307`, `TST-308`, `TST-309`, `TST-310`, `TST-311`, `TST-312`, `TST-313`, `TST-314`, `TST-315`, `TST-316`, `TST-317`, `TST-318`, `TST-319`, `TST-320`, `TST-321`, `TST-322`, `TST-323`, `TST-324`, `TST-325`, `TST-326`, `TST-327`, `TST-328`, `TST-329`, `TST-330`, `TST-331`

### Orphan `@satisfies` IDs (0)
None.
