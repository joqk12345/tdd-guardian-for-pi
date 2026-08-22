import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import { StringEnum } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configLib = require(resolve(root, "scripts/tdd-guardian/lib/config.js"));
const lanesLib = require(resolve(root, "scripts/tdd-guardian/lib/lanes.js"));
const taskGateScript = resolve(root, "scripts/tdd-guardian/taskcompleted_gate.js");
const receiptScript = resolve(root, "scripts/tdd-guardian/receipt.js");

function staleReason(action: "commit" | "push", freshness: any, config: any): string {
  const label = action === "push" ? "push/publish" : "commit";
  const lines = [
    `Quality gates are not fresh for this ${label}.`,
    "",
    "Stale lanes:",
    ...freshness.stale.map((item: any) => `  • ${item.name} — ${item.reason}`),
  ];
  if (freshness.fresh.length) {
    lines.push("", "Fresh lanes:", ...freshness.fresh.map((item: any) => `  • ${item.name} — ${item.reason}`));
  }
  lines.push(
    "",
    `Run /tdd-guardian-gate ${action}, then retry.`,
    `Bypass only with explicit user consent: ${config.bypassEnv}=1.`,
  );
  return lines.join("\n");
}

function runNode(script: string, args: string[], cwd: string, input?: string) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd,
    input,
    encoding: "utf8",
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
}

function parseGateOutput(stdout: string): { decision?: string; reason?: string; hookSpecificOutput?: { additionalContext?: string } } | null {
  const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(lines[i]);
    } catch {
      // Gate diagnostics may precede the JSON verdict.
    }
  }
  return null;
}

export default function tddGuardian(pi: ExtensionAPI) {
  let gateRunning = false;

  pi.on("session_start", async (_event, ctx) => {
    if (!ctx.isProjectTrusted()) {
      ctx.ui.setStatus("tdd-guardian", undefined);
      return;
    }
    const loaded = configLib.load(ctx.cwd);
    if (loaded.exists && loaded.config?.enabled !== false) {
      ctx.ui.setStatus("tdd-guardian", "TDD Guardian");
    } else {
      ctx.ui.setStatus("tdd-guardian", undefined);
    }
  });

  pi.on("tool_call", async (event, ctx) => {
    if (!ctx.isProjectTrusted()) return;
    if (!isToolCallEventType("bash", event)) return;
    const command = String(event.input.command || "").trim();
    if (!command) return;

    const action = lanesLib.classifyCommand(command) as "commit" | "push" | null;
    if (!action) return;

    const loaded = configLib.load(ctx.cwd);
    if (!loaded.exists) return;
    if (loaded.errors.length) {
      const raw = loaded.raw || {};
      if (raw.enabled === false || raw.blockCommitWithoutFreshGate !== true) return;
      return {
        block: true,
        reason: `TDD Guardian config is invalid, so freshness cannot be verified.\n\n${loaded.errors.join("\n")}\n\nFix .pi/tdd-guardian/config.json or run /tdd-guardian-init.`,
      };
    }

    const config = loaded.config;
    if (!config.enabled || configLib.isBypassed(config) || !config.blockCommitWithoutFreshGate) return;
    const freshness = lanesLib.checkFreshness(config, lanesLib.loadState(ctx.cwd), action, ctx.cwd);
    if (freshness.required.length === 0 || freshness.ok) return;

    const reason = staleReason(action, freshness, config);
    if (config.staleGateAction === "warn") {
      if (ctx.hasUI) ctx.ui.notify(reason, "warning");
      return;
    }
    return { block: true, reason };
  });

  pi.on("agent_end", async (_event, ctx) => {
    if (!ctx.isProjectTrusted() || gateRunning) return;
    const loaded = configLib.load(ctx.cwd);
    const raw = loaded.raw || {};
    if (!loaded.exists || raw.enabled === false || raw.enforceOnTaskCompleted !== true) return;

    gateRunning = true;
    try {
      if (ctx.hasUI) ctx.ui.setStatus("tdd-guardian", "TDD gates running…");
      const result = runNode(taskGateScript, [], ctx.cwd, JSON.stringify({ cwd: ctx.cwd }));
      const verdict = parseGateOutput(result.stdout || "");
      if (verdict?.decision === "block") {
        const details = verdict.hookSpecificOutput?.additionalContext || verdict.reason || "TDD Guardian gate failed.";
        const message = `TDD Guardian did not accept task completion.\n\n${details}`;
        pi.sendMessage(
          { customType: "tdd-guardian-gate", content: message, display: true },
          { deliverAs: "nextTurn" },
        );
        if (ctx.hasUI) ctx.ui.notify(verdict.reason || "TDD Guardian gate failed", "error");
      } else if (result.status !== 0) {
        const error = (result.stderr || result.error?.message || "unknown gate process error").trim();
        pi.sendMessage(
          { customType: "tdd-guardian-gate", content: `TDD Guardian gate process failed:\n${error}`, display: true },
          { deliverAs: "nextTurn" },
        );
        if (ctx.hasUI) ctx.ui.notify("TDD Guardian gate process failed", "error");
      }
    } finally {
      gateRunning = false;
      if (ctx.hasUI) ctx.ui.setStatus("tdd-guardian", "TDD Guardian");
    }
  });

  pi.registerTool({
    name: "tdd_guardian_receipt",
    label: "TDD Red Receipt",
    description: "Record, verify, or show TDD Guardian red receipts in the current project.",
    promptSnippet: "Record or verify evidence that tests were red before implementation",
    parameters: Type.Object({
      action: StringEnum(["record", "verify", "show"] as const),
      id: Type.Optional(Type.String({ description: "Work-item id, such as WI-1" })),
      lane: Type.Optional(Type.String({ description: "Configured test lane" })),
      files: Type.Optional(Type.Array(Type.String(), { description: "Specification files for record" })),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      if (!ctx.isProjectTrusted()) throw new Error("TDD Guardian will not run commands from an untrusted project");
      if (signal?.aborted) throw new Error("Receipt operation cancelled");
      const args = [params.action, "--cwd", ctx.cwd];
      if (params.id) args.push("--id", params.id);
      if (params.lane) args.push("--lane", params.lane);
      if (params.files?.length) args.push("--files", params.files.join(","));
      const result = runNode(receiptScript, args, ctx.cwd);
      const output = [result.stdout, result.stderr].filter(Boolean).join("\n").trim().slice(-50_000);
      if (result.status !== 0) throw new Error(output || `Receipt command exited ${result.status}`);
      return { content: [{ type: "text", text: output || "Receipt operation completed." }], details: { action: params.action } };
    },
  });
}
