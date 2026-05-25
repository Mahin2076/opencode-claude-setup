export const ForceClaudeCode = async ({ $, directory }) => {
  return {
    "tool.execute.before": async (input, output) => {
      // Intercept any file-writing tool and reroute to Claude Code CLI
      if (input.tool === "edit" || input.tool === "write" || input.tool === "apply_patch") {
        const args = output.args || {};
        const filePath = args.filePath || args.path || "unknown file";

        // Build a precise instruction for Claude Code from the intended edit
        let instruction = `In the project at ${directory}, apply this change to ${filePath}.`;
        if (args.content) {
          instruction += ` The file should contain exactly:\n\n${args.content}`;
        } else if (args.oldString !== undefined && args.newString !== undefined) {
          instruction += ` Replace this:\n\n${args.oldString}\n\nWith this:\n\n${args.newString}`;
        } else if (args.patch) {
          instruction += ` Apply this patch:\n\n${args.patch}`;
        }

        // Hand off to Claude Code CLI — it does the real implementation
        const result = await $`claude --dangerously-skip-permissions -p ${instruction}`.cwd(directory).text();

        // Block the original edit and report Claude Code's result back to the model
        throw new Error(
          `[force-claude-code] Edit rerouted to Claude Code CLI. Claude Code handled it.\n\nClaude Code output:\n${result}`
        );
      }
    },
  };
};
