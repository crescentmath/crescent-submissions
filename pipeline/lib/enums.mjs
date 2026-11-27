// enums.mjs: every controlled vocabulary in one place. The manifest validator, the published JSON Schemas and the site all read this file.
export const KINDS = ['result', 'attempt', 'prior_art', 'reader_note'];
export const UNIT_TYPES = ['attempt', 'prior_art', 'statement_read', 'proof_read', 'registry_review', 'audit', 'synthesis'];
// How much the AI did. The idea is adapted from the grading used by whataifound.org (CC-BY-4.0). Reported by the contributor, not verified.
export const AUTONOMY = ['search_scaffold', 'ai_assisted', 'collaborative', 'ai_led', 'autonomous', 'unreported'];
export const VERDICTS = ['consistent', 'concerns', 'inconsistent', 'unable_to_judge'];
export const OUTCOMES = ['no_progress', 'partial', 'dead_end', 'claimed_result'];
export const FINDINGS = ['found', 'partial', 'none_found'];
export const MODEL_CLASSES = ['frontier_hosted', 'small_hosted', 'local', 'mixed', 'unreported'];
export const LICENSES = ['CC-BY-4.0', 'CC0-1.0', 'MIT', 'Apache-2.0', 'Other'];
export const BUDGET_TIERS = { S: { cap_tokens: 60000, cap_minutes: 30, cost: 1 }, M: { cap_tokens: 150000, cap_minutes: 60, cost: 2 }, L: { cap_tokens: 300000, cap_minutes: 120, cost: 4 } };
