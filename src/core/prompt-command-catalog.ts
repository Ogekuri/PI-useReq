/**
 * @file
 * @brief Declares the canonical bundled prompt-backed `req-*` command inventory.
 * @details Centralizes only prompt-template-backed command names shared by extension registration, configuration normalization, debug-menu rendering, and prompt-runtime orchestration. Specialized slash commands such as `req-references` and `req-wtd` are registered outside this inventory. The module is side-effect free. Lookup cost is O(1) per exported constant access.
 */

/**
 * @brief Lists bundled prompt-backed command names handled by the extension.
 * @details Provides the single source of truth for prompt-template-backed `req-*` registration, required-document routing, debug-prompt inventory derivation, and prompt-command worktree orchestration. Access complexity is O(1).
 */
export const PROMPT_COMMAND_NAMES = [
  "analyze",
  "change",
  "check",
  "cover",
  "create",
  "fix",
  "flowchart",
  "implement",
  "new",
  "readme",
  "recreate",
  "refactor",
  "workflow",
  "write",
] as const;

/**
 * @brief Narrows prompt-command identifiers to the bundled command set.
 * @details Compile-time alias reused by orchestration helpers, debug inventory normalization, and command registration. The alias introduces no runtime cost.
 */
export type PromptCommandName = (typeof PROMPT_COMMAND_NAMES)[number];

/**
 * @brief Formats one bundled prompt-command identifier as its slash-command name.
 * @details Prefixes the canonical prompt name with `req-` so debug menus and log filters can use the invokable slash-command form without duplicating the underlying inventory. Runtime is O(n) in prompt-name length. No external state is mutated.
 * @param[in] promptName {PromptCommandName} Canonical bundled prompt name.
 * @return {`req-${PromptCommandName}`} Invokable slash-command name.
 */
export function formatPromptCommandName(
  promptName: PromptCommandName,
): `req-${PromptCommandName}` {
  return `req-${promptName}`;
}

/**
 * @brief Lists all specialized non-prompt UI slash commands registered by the extension.
 * @details Includes direct operator/UI commands (`req-audit`, `req-wtd`, `req-print-result`, `req-continue`), non-agentic release commands (`req-ver`, `req-chver`, `req-release`), and native mutating/documentation commands (`req-references`, `req-renumber`). Access complexity is O(1).
 * @satisfies REQ-655, REQ-780, REQ-1144
 */
export const UI_SPECIALIZED_COMMAND_NAMES = [
  "req-references",
  "req-renumber",
  "req-audit",
  "req-wtd",
  "req-print-result",
  "req-continue",
  "req-ver",
  "req-chver",
  "req-release",
] as const;

/**
 * @brief Lists every UI slash command registered by pi-usereq.
 * @details Separates the complete operator UI slash-command catalog from the narrower model-allowed `next_commands` allowlist so UI commands stay directly invocable while control commands remain blocked from model suggestion. Access complexity is O(1).
 * @satisfies REQ-655, REQ-780
 */
export const UI_SLASH_COMMAND_NAMES: readonly string[] = [
  ...PROMPT_COMMAND_NAMES.map((promptName) => formatPromptCommandName(promptName)),
  ...UI_SPECIALIZED_COMMAND_NAMES,
];

/**
 * @brief Lists specialized non-prompt commands permitted in model-suggested `next_commands`.
 * @details Strictly excludes operator-only and control-plane commands (`req-continue`, `req-wtd`, `req-print-result`, `req-audit`). Access complexity is O(1).
 * @satisfies REQ-655, REQ-780, REQ-973
 */
export const MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES = [
  "req-references",
  "req-renumber",
] as const;

/**
 * @brief Lists UI slash commands strictly forbidden as model-suggested `next_commands`.
 * @details Enforces control-plane separation so models cannot suggest cyclic `/req-continue` re-entry, destructive `/req-wtd` cleanup, `/req-print-result`, `/req-audit`, or direct release commands (`/req-ver`, `/req-chver`, `/req-release`). Access complexity is O(1).
 * @satisfies REQ-655, REQ-780, REQ-1144
 */
export const FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES = [
  "req-continue",
  "req-wtd",
  "req-print-result",
  "req-audit",
  "req-ver",
  "req-chver",
  "req-release",
] as const;

/**
 * @brief Lists every pi-usereq slash command permitted in model-suggested `next_commands`.
 * @details Combines the 14 bundled prompt commands with `req-references` and `req-renumber`, strictly excluding `FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES`. Access complexity is O(1).
 * @satisfies REQ-655, REQ-678, REQ-726, REQ-780
 */
export const MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES: readonly string[] = [
  ...PROMPT_COMMAND_NAMES.map((promptName) => formatPromptCommandName(promptName)),
  ...MODEL_ALLOWED_NEXT_WORKFLOW_SPECIALIZED_COMMAND_NAMES,
];
