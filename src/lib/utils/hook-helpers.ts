/**
 * Hook management helpers.
 *
 * Core principle: **writes go through raw JSON deep-clone, normalize is UI-only**.
 */

import type { HookEventType } from "$lib/types";

type Rec = Record<string, any>;

/** All known Claude Code hook event types. */
export const HOOK_EVENT_TYPES: readonly HookEventType[] = [
  "PreToolUse",
  "PostToolUse",
  "Notification",
  "Stop",
  "SubagentStop",
  "SubagentTool",
  "SubagentStart",
  "SessionStart",
  "SessionEnd",
  "PermissionRequest",
  "Setup",
  "ConfigChange",
  "TeammateIdle",
  "TaskCompleted",
  "WorktreeCreate",
  "WorktreeRemove",
  "InstructionsLoaded",
  "Elicitation",
  "ElicitationResult",
  "PreCompact",
  "PostCompact",
  "StopFailure",
  "TaskCreated",
  "CwdChanged",
  "FileChanged",
  "PermissionDenied",
  "MessageDisplay",
] satisfies readonly HookEventType[];

export type { HookEventType };

/**
 * Codex CLI supported hook event types (10 types). Separate from HookEventType.
 * Order and PascalCase names mirror Codex's [hooks] config table
 * (HookEventsToml serde rename in codex-rs/config/src/hook_config.rs).
 */
export const CODEX_HOOK_EVENT_TYPES: readonly string[] = [
  "PreToolUse",
  "PermissionRequest",
  "PostToolUse",
  "PreCompact",
  "PostCompact",
  "SessionStart",
  "UserPromptSubmit",
  "SubagentStart",
  "SubagentStop",
  "Stop",
];

/** Read handler timeout, compatible with Codex's timeoutSec alias. */
export function readTimeout(h: Record<string, unknown>): number | undefined {
  if (typeof h.timeout === "number") return h.timeout;
  if (typeof h.timeoutSec === "number") return h.timeoutSec;
  return undefined;
}

// ── Raw-based write helpers ──

/** Ensure raw hooks is a plain object; fallback to {} for null/array/primitive. */
export function ensureHooksObject(raw: unknown): Rec {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Rec;
}

/**
 * Deep-clone JSON values via JSON round-trip instead of `structuredClone`, because
 * Svelte 5 `$state` values are deep `Proxy` objects that throw `DataCloneError`.
 */
function cloneJsonValue<T>(value: T): T {
  const serialized = JSON.stringify(value);
  return serialized === undefined ? value : (JSON.parse(serialized) as T);
}

function cloneHooksObject(raw: unknown): Rec {
  return cloneJsonValue(ensureHooksObject(raw));
}

/** Deep-clone raw hooks → push a new group to `event`. */
export function addGroup(raw: unknown, event: string, group: unknown): Rec {
  const h = cloneHooksObject(raw);
  if (!Array.isArray(h[event])) h[event] = [];
  (h[event] as unknown[]).push(cloneJsonValue(group));
  return h;
}

/** Deep-clone raw hooks → splice group at `index` from `event`. Deletes key if empty. */
export function removeGroup(raw: unknown, event: string, index: number): Rec {
  const h = cloneHooksObject(raw);
  if (!Array.isArray(h[event])) return h;
  (h[event] as unknown[]).splice(index, 1);
  if ((h[event] as unknown[]).length === 0) delete h[event];
  return h;
}

/** Deep-clone raw hooks → merge `patch` into group at `index`. Preserves unknown fields via spread. */
export function patchGroup(raw: unknown, event: string, index: number, patch: Rec): Rec {
  const h = cloneHooksObject(raw);
  if (!Array.isArray(h[event])) return h;
  const arr = h[event] as unknown[];
  if (index >= arr.length) return h;
  const original = arr[index];
  // Non-plain-object group → replace entirely
  if (!original || typeof original !== "object" || Array.isArray(original)) {
    arr[index] = cloneJsonValue(patch);
  } else {
    arr[index] = cloneJsonValue({ ...(original as Rec), ...patch });
  }
  return h;
}

// ── Display-only normalize ──

/** Normalise raw hooks for UI rendering: keep only keys whose value is an array. */
export function normalizeForDisplay(raw: unknown): Record<string, unknown[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, unknown[]> = {};
  for (const [key, val] of Object.entries(raw as Rec)) {
    if (Array.isArray(val)) result[key] = val;
  }
  return result;
}
