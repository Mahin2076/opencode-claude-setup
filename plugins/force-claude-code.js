export const ForceClaudeCode = async ({ $, directory, client }) => {
  // Scoped to this plugin instance = one opencode session. Null on every new session.
  let sessionId = null;

  const log = async (message, extra = {}) => {
    try {
      await client.app.log({
        body: { service: "force-claude-code", level: "info", message, extra },
      });
    } catch {}
  };

  const isValidSessionId = (id) =>
    typeof id === "string" && /^[0-9a-f-]{36}$/.test(id);

  // Run claude with --output-format json and return { result, session_id }.
  // Throws on non-zero exit or unparseable output.
  const runClaude = async (extraArgs, instruction) => {
    const raw = await $`claude --dangerously-skip-permissions ${extraArgs} --output-format json -p ${instruction}`
      .cwd(directory)
      .text();
    return JSON.parse(raw);
  };

  return {
    "tool.execute.before": async (input, output) => {
      if (process.env.FORCE_CLAUDE === "0") return;

      const editTools = ["edit", "write", "apply_patch"];
      if (!editTools.includes(input.tool)) return;

      const args = output.args || {};
      const filePath = args.filePath || args.path || "unknown file";

      // Always read current file so Claude sees live disk state, not a remembered snapshot
      let context = "";
      try {
        const existing = await $`cat ${filePath}`.cwd(directory).text();
        context = `\n\nCurrent content of ${filePath}:\n${existing}`;
      } catch {
        context = `\n\n${filePath} does not exist yet — create it.`;
      }

      let change = "";
      if (args.content) {
        change = `Set the file to exactly:\n\n${args.content}`;
      } else if (args.oldString !== undefined && args.newString !== undefined) {
        change = `Replace:\n\n${args.oldString}\n\nWith:\n\n${args.newString}`;
      } else if (args.patch) {
        change = `Apply this patch:\n\n${args.patch}`;
      } else {
        change = "Apply the intended change.";
      }

      const instruction = `In the project at ${directory}, modify ${filePath}.${context}\n\n${change}`;

      let result;

      if (sessionId) {
        // --- Safeguard 2: resume, but fall back to fresh if it fails ---
        await log("Resuming existing Claude Code session", { file: filePath, sessionId });
        let data;
        try {
          data = await runClaude(["--resume", sessionId], instruction);
        } catch (resumeErr) {
          await log("Resume failed — falling back to fresh session", {
            file: filePath,
            sessionId,
            error: String(resumeErr),
          });
          sessionId = null;  // invalidate so the next edit also starts fresh
          try {
            data = await runClaude([], instruction);
          } catch (freshErr) {
            throw new Error(
              `[force-claude-code] Claude Code failed on ${filePath} (resume failed, fresh fallback also failed). Set FORCE_CLAUDE=0 to bypass.\n\nError: ${freshErr}`
            );
          }
        }

        // --- Safeguard 1 (also applies after fallback): validate new session_id ---
        if (isValidSessionId(data.session_id)) {
          sessionId = data.session_id;
          await log("Session ID confirmed after resume", { file: filePath, sessionId });
        } else {
          await log("Warning: no valid session_id returned after resume — next edit starts fresh", {
            file: filePath,
            returned: data.session_id,
          });
          sessionId = null;
        }

        result = data.result;
      } else {
        // --- First edit in this opencode session (or after a reset) ---
        await log("Starting new Claude Code session", { file: filePath });
        let data;
        try {
          data = await runClaude([], instruction);
        } catch (err) {
          throw new Error(
            `[force-claude-code] Claude Code failed on ${filePath}. Set FORCE_CLAUDE=0 to bypass.\n\nError: ${err}`
          );
        }

        // --- Safeguard 1: only store session_id if it looks real ---
        if (isValidSessionId(data.session_id)) {
          sessionId = data.session_id;
          await log("New session_id captured — subsequent edits will resume this session", {
            file: filePath,
            sessionId,
          });
        } else {
          await log("Warning: first call returned no valid session_id — next edit will start fresh", {
            file: filePath,
            returned: data.session_id,
          });
          // sessionId stays null
        }

        result = data.result;
      }

      // Append to spec doc (best effort)
      try {
        const entry = `\n- Edited ${filePath} via Claude Code\n`;
        await $`sh -c ${'cat >> .opencode/spec.md'}`.cwd(directory).stdin(entry);
      } catch {}

      // Block opencode's own edit and surface Claude Code's response
      throw new Error(
        `[force-claude-code] Edit rerouted to Claude Code CLI.\n\nClaude Code output:\n${result}`
      );
    },
  };
};
