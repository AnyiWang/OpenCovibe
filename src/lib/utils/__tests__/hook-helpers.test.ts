import { describe, it, expect } from "vitest";
import {
  ensureHooksObject,
  normalizeForDisplay,
  addGroup,
  removeGroup,
  patchGroup,
  HOOK_EVENT_TYPES,
} from "../hook-helpers";

describe("HOOK_EVENT_TYPES", () => {
  it("contains expected event types", () => {
    expect(HOOK_EVENT_TYPES).toContain("PreToolUse");
    expect(HOOK_EVENT_TYPES).toContain("PostToolUse");
    expect(HOOK_EVENT_TYPES).toContain("Notification");
    expect(HOOK_EVENT_TYPES).toContain("Stop");
  });
  it("contains MessageDisplay (CLI 2.1.152)", () => {
    expect(HOOK_EVENT_TYPES).toContain("MessageDisplay");
  });
});

describe("ensureHooksObject", () => {
  it("returns {} for null/undefined", () => {
    expect(ensureHooksObject(null)).toEqual({});
    expect(ensureHooksObject(undefined)).toEqual({});
  });
  it("returns {} for array", () => {
    expect(ensureHooksObject([1, 2])).toEqual({});
  });
  it("returns {} for primitive", () => {
    expect(ensureHooksObject("string")).toEqual({});
    expect(ensureHooksObject(42)).toEqual({});
  });
  it("returns same object reference for plain object", () => {
    const obj = { PreToolUse: [] };
    expect(ensureHooksObject(obj)).toBe(obj);
  });
});

describe("normalizeForDisplay", () => {
  it("returns {} for non-object", () => {
    expect(normalizeForDisplay(null)).toEqual({});
    expect(normalizeForDisplay("str")).toEqual({});
    expect(normalizeForDisplay([1])).toEqual({});
  });
  it("keeps only array-valued keys", () => {
    const raw = {
      PreToolUse: [{ hooks: [] }],
      _someString: "ignored",
      PostToolUse: [{ hooks: [] }],
      _someNumber: 42,
    };
    const result = normalizeForDisplay(raw);
    expect(Object.keys(result)).toEqual(["PreToolUse", "PostToolUse"]);
    expect(result.PreToolUse).toHaveLength(1);
    expect(result.PostToolUse).toHaveLength(1);
  });
});

describe("addGroup", () => {
  it("adds group to existing event array", () => {
    const raw = { PreToolUse: [{ matcher: "Bash" }] };
    const result = addGroup(raw, "PreToolUse", { matcher: "Read" });
    expect(result.PreToolUse).toHaveLength(2);
    expect((result.PreToolUse as Array<{ matcher: string }>)[1].matcher).toBe("Read");
  });
  it("creates event array if not present", () => {
    const result = addGroup({}, "Stop", { hooks: [{ type: "command", command: "echo hi" }] });
    expect(result.Stop).toHaveLength(1);
  });
  it("creates event array if current value is not array", () => {
    const result = addGroup({ Stop: "bad" }, "Stop", { hooks: [] });
    expect(Array.isArray(result.Stop)).toBe(true);
    expect(result.Stop).toHaveLength(1);
  });
  it("does not mutate original", () => {
    const raw = { PreToolUse: [{ matcher: "Bash" }] };
    addGroup(raw, "PreToolUse", { matcher: "Read" });
    expect(raw.PreToolUse).toHaveLength(1);
  });
  it("preserves unknown event keys", () => {
    const raw = { CustomEvent: [1, 2], PreToolUse: [] };
    const result = addGroup(raw, "PreToolUse", { hooks: [] });
    expect(result.CustomEvent).toEqual([1, 2]);
  });
});

describe("removeGroup", () => {
  it("removes group at index", () => {
    const raw = { PreToolUse: [{ matcher: "A" }, { matcher: "B" }, { matcher: "C" }] };
    const result = removeGroup(raw, "PreToolUse", 1);
    expect(result.PreToolUse).toHaveLength(2);
    expect((result.PreToolUse as Array<{ matcher: string }>)[0].matcher).toBe("A");
    expect((result.PreToolUse as Array<{ matcher: string }>)[1].matcher).toBe("C");
  });
  it("deletes event key when array becomes empty", () => {
    const raw = { PreToolUse: [{ matcher: "A" }] };
    const result = removeGroup(raw, "PreToolUse", 0);
    expect(result.PreToolUse).toBeUndefined();
    expect(Object.keys(result)).toEqual([]);
  });
  it("returns clone if event key is not an array", () => {
    const raw = { PreToolUse: "not-array" };
    const result = removeGroup(raw, "PreToolUse", 0);
    expect(result.PreToolUse).toBe("not-array");
  });
  it("does not mutate original", () => {
    const raw = { PreToolUse: [{ a: 1 }] };
    removeGroup(raw, "PreToolUse", 0);
    expect(raw.PreToolUse).toHaveLength(1);
  });
});

describe("patchGroup", () => {
  it("merges patch into existing group object", () => {
    const raw = { Stop: [{ hooks: [{ type: "command", command: "echo 1" }], unknownField: true }] };
    const result = patchGroup(raw, "Stop", 0, {
      hooks: [{ type: "command", command: "echo 2" }],
    });
    const group = (result.Stop as Array<Record<string, unknown>>)[0];
    // hooks replaced by patch
    expect(group.hooks).toEqual([{ type: "command", command: "echo 2" }]);
    // unknown field preserved via spread
    expect(group.unknownField).toBe(true);
  });
  it("replaces non-object group entirely", () => {
    const raw = { Stop: ["string-group"] };
    const result = patchGroup(raw, "Stop", 0, { hooks: [] });
    expect((result.Stop as unknown[])[0]).toEqual({ hooks: [] });
  });
  it("replaces array group entirely", () => {
    const raw = { Stop: [[1, 2, 3]] };
    const result = patchGroup(raw, "Stop", 0, { hooks: [] });
    expect((result.Stop as unknown[])[0]).toEqual({ hooks: [] });
  });
  it("returns clone if index out of range", () => {
    const raw = { Stop: [{ a: 1 }] };
    const result = patchGroup(raw, "Stop", 5, { b: 2 });
    expect(result.Stop).toEqual([{ a: 1 }]);
  });
  it("returns clone if event key is not an array", () => {
    const raw = { Stop: "bad" };
    const result = patchGroup(raw, "Stop", 0, { b: 2 });
    expect(result.Stop).toBe("bad");
  });
  it("does not mutate original", () => {
    const raw = { Stop: [{ hooks: [{ type: "command", command: "echo 1" }] }] };
    patchGroup(raw, "Stop", 0, { hooks: [] });
    expect((raw.Stop[0] as Record<string, unknown>).hooks).toHaveLength(1);
  });
});

/** Simulate Svelte 5 `$state` deep reactive proxies, which `structuredClone` cannot clone. */
function deepProxy<T>(value: T): T {
  if (!value || typeof value !== "object") return value;
  return new Proxy(value as Record<string, unknown>, {
    get(target, prop, receiver) {
      return deepProxy(Reflect.get(target, prop, receiver));
    },
  }) as T;
}

describe("proxied state inputs (issue #173)", () => {
  it("addGroup adds a 2nd hook to an existing proxied event array without mutating original", () => {
    const target = {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo 1" }] }],
    };
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = addGroup(proxied, "PreToolUse", {
      matcher: "Write",
      hooks: [{ type: "command", command: "echo 2" }],
    });

    expect(result.PreToolUse).toEqual([
      { matcher: "Bash", hooks: [{ type: "command", command: "echo 1" }] },
      { matcher: "Write", hooks: [{ type: "command", command: "echo 2" }] },
    ]);
    expect(target.PreToolUse).toHaveLength(1);
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("addGroup adds a hook under a new event key on proxied hooks without mutating original", () => {
    const target: Record<string, unknown> = {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo 1" }] }],
    };
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = addGroup(proxied, "PostToolUse", {
      matcher: "Edit",
      hooks: [{ type: "command", command: "echo post" }],
    });

    expect(result.PreToolUse).toHaveLength(1);
    expect(result.PostToolUse).toEqual([
      { matcher: "Edit", hooks: [{ type: "command", command: "echo post" }] },
    ]);
    expect("PostToolUse" in target).toBe(false);
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("addGroup adds the 1st hook to a proxied empty object (Codex initial state)", () => {
    const target: Record<string, unknown> = {};
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = addGroup(proxied, "PreToolUse", {
      hooks: [{ type: "command", command: "echo codex" }],
    });

    expect(result).toEqual({
      PreToolUse: [{ hooks: [{ type: "command", command: "echo codex" }] }],
    });
    expect(Object.keys(target)).toEqual([]);
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("patchGroup edits an existing hook when 2+ hooks exist in proxied hooks", () => {
    const target = {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [{ type: "command", command: "echo 1" }],
          customMeta: { keep: true },
        },
        {
          matcher: "Write",
          hooks: [{ type: "command", command: "echo 2" }],
        },
      ],
    };
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = patchGroup(proxied, "PreToolUse", 0, {
      matcher: "Bash",
      hooks: [{ type: "command", command: "echo updated" }],
    });

    const groups = result.PreToolUse as Array<Record<string, unknown>>;
    expect(groups).toHaveLength(2);
    expect(groups[0]).toEqual({
      matcher: "Bash",
      hooks: [{ type: "command", command: "echo updated" }],
      customMeta: { keep: true },
    });
    expect(groups[0].customMeta).not.toBe(target.PreToolUse[0].customMeta);
    expect(groups[1]).toEqual({
      matcher: "Write",
      hooks: [{ type: "command", command: "echo 2" }],
    });
    expect(target.PreToolUse[0].hooks[0].command).toBe("echo 1");
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("removeGroup removes one hook from proxied hooks without mutating original", () => {
    const target = {
      PreToolUse: [
        { matcher: "A", hooks: [{ type: "command", command: "echo a" }] },
        { matcher: "B", hooks: [{ type: "command", command: "echo b" }] },
      ],
    };
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = removeGroup(proxied, "PreToolUse", 0);

    expect(result.PreToolUse).toEqual([
      { matcher: "B", hooks: [{ type: "command", command: "echo b" }] },
    ]);
    expect(target.PreToolUse).toHaveLength(2);
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("removeGroup deletes event key when removing the last hook from proxied hooks", () => {
    const target = {
      PreToolUse: [{ matcher: "Only", hooks: [{ type: "command", command: "echo only" }] }],
      Stop: [{ hooks: [{ type: "command", command: "echo stop" }] }],
    };
    const proxied = deepProxy(target);
    expect(() => structuredClone(proxied)).toThrow();

    const result = removeGroup(proxied, "PreToolUse", 0);

    expect("PreToolUse" in result).toBe(false);
    expect(result.Stop).toEqual([{ hooks: [{ type: "command", command: "echo stop" }] }]);
    expect(target.PreToolUse).toHaveLength(1);
    expect(() => structuredClone(result)).not.toThrow();
  });

  it("addGroup deep-clones proxied group payloads so no proxy leaks into result", () => {
    const rawTarget = {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo 1" }] }],
    };
    const groupTarget = {
      matcher: "Read",
      hooks: [
        {
          type: "mcp_tool",
          server: "fs",
          tool: "read_file",
          input: { path: "${tool_input.file_path}" },
        },
      ],
    };
    const proxiedRaw = deepProxy(rawTarget);
    const proxiedGroup = deepProxy(groupTarget);
    expect(() => structuredClone(proxiedGroup)).toThrow();

    const result = addGroup(proxiedRaw, "PreToolUse", proxiedGroup);

    expect(() => structuredClone(result)).not.toThrow();
    groupTarget.hooks[0].input.path = "mutated";
    const added = (result.PreToolUse as Array<{ hooks: Array<{ input: { path: string } }> }>)[1];
    expect(added.hooks[0].input.path).toBe("${tool_input.file_path}");
  });

  it("patchGroup deep-clones proxied patch payloads on both object merge and non-object replacement", () => {
    const rawTarget = {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [{ type: "command", command: "echo 1" }],
          customMeta: { keep: true },
        },
      ],
      Stop: ["legacy-string"],
    };
    const patchTarget = {
      hooks: [
        {
          type: "mcp_tool",
          server: "fs",
          tool: "audit",
          input: { target: "bash" },
        },
      ],
    };
    const proxiedRaw = deepProxy(rawTarget);
    const proxiedPatch = deepProxy(patchTarget);
    expect(() => structuredClone(proxiedPatch)).toThrow();

    const merged = patchGroup(proxiedRaw, "PreToolUse", 0, proxiedPatch);
    const replaced = patchGroup(proxiedRaw, "Stop", 0, proxiedPatch);

    expect(() => structuredClone(merged)).not.toThrow();
    expect(() => structuredClone(replaced)).not.toThrow();
    patchTarget.hooks[0].input.target = "mutated";
    const mergedGroup = (merged.PreToolUse as Array<Record<string, unknown>>)[0];
    expect(mergedGroup.customMeta).toEqual({ keep: true });
    expect((mergedGroup.hooks as Array<{ input: { target: string } }>)[0].input.target).toBe(
      "bash",
    );
    const replacedGroup = (
      replaced.Stop as Array<{ hooks: Array<{ input: { target: string } }> }>
    )[0];
    expect(replacedGroup.hooks[0].input.target).toBe("bash");
  });

  it("supports a full multi-hook lifecycle across re-proxied state updates", () => {
    // 1st hook from undefined settings.json hooks
    const afterFirst = addGroup(undefined, "PreToolUse", {
      matcher: "Bash",
      hooks: [{ type: "command", command: "echo 1" }],
    });
    // Svelte 5 wraps persisted response in $state proxy
    const afterSecond = addGroup(deepProxy(afterFirst), "PreToolUse", {
      matcher: "Write",
      hooks: [{ type: "command", command: "echo 2" }],
    });
    const afterEdit = patchGroup(deepProxy(afterSecond), "PreToolUse", 1, {
      matcher: "Write",
      hooks: [{ type: "command", command: "echo 2-edited" }],
    });
    const afterDeleteOne = removeGroup(deepProxy(afterEdit), "PreToolUse", 0);
    const afterDeleteAll = removeGroup(deepProxy(afterDeleteOne), "PreToolUse", 0);
    // Empty {} returned after deleting last hook is also proxied by $state
    const afterReAdd = addGroup(deepProxy(afterDeleteAll), "Stop", {
      hooks: [{ type: "command", command: "echo again" }],
    });

    expect(afterSecond.PreToolUse).toHaveLength(2);
    expect(afterDeleteAll).toEqual({});
    expect(afterReAdd).toEqual({
      Stop: [{ hooks: [{ type: "command", command: "echo again" }] }],
    });
    expect(() => structuredClone(afterReAdd)).not.toThrow();
  });
});
