# opencode-claude-setup

A setup that forces [Opencode](https://opencode.ai) to delegate all code writing to the [Claude Code CLI](https://claude.ai/code), creating a two-layer AI workflow: Opencode plans and reasons, Claude Code implements.

## What this does

Opencode is an AI coding agent that runs in your terminal. By default it reads, plans, and writes files itself. This setup strips its ability to write files and routes every edit through Claude Code CLI instead.

The result: Opencode stays in "think and orchestrate" mode, Claude Code stays in "execute" mode. Neither does the other's job.

```
You → Opencode (plans, reasons, tracks spec)
           ↓
      Claude Code CLI (writes files, runs commands)
```

## How it works

### 1. The `claude-coder` agent (`opencode-setup/claude-coder.md`)

A custom Opencode agent with `edit: deny` in its permissions. It physically cannot write files. Its only allowed commands are `claude -p` (to call Claude Code) and `cat` (to read the spec). Every task it receives follows the same loop:

1. Read the current spec from `.opencode/spec.md`
2. Call `claude --dangerously-skip-permissions -p "<full prompt>"` with all context
3. Relay the output back
4. Append what happened to the spec under `## Completed`

### 2. The `ForceClaudeCode` plugin (`opencode-setup/force-claude-code.js`)

A tool interception plugin that runs before any `edit`, `write`, or `apply_patch` call. It reroutes the edit to Claude Code CLI and blocks Opencode's own write — acting as an enforced backstop even if the agent config is bypassed.

**Persistent session design:** rather than spawning a fresh `claude -p` per edit, the plugin maintains a single Claude Code session across all edits in an Opencode session:

- **First edit:** runs `claude -p --output-format json`, captures `session_id` from the JSON response
- **Subsequent edits:** runs `claude -p --resume <session_id>`, so Claude retains full context of every prior edit, file read, and tool call in the session
- Before each handoff, the plugin reads the live file content from disk so Claude always sees the current state, not a remembered snapshot

**Safeguards:**
- If `--resume` fails for any reason, the plugin catches the error and falls back to a fresh `claude -p` so the edit still completes
- If the first call returns no valid `session_id`, a warning is logged and the next edit starts fresh rather than failing silently
- Set `FORCE_CLAUDE=0` to disable rerouting entirely and let Opencode write files directly
- Every reroute, session capture, resume, and fallback is logged via `client.app.log` for debugging

### 3. `CLAUDE.md` (`opencode-setup/CLAUDE.md`)

Placed in the project root, this tells Claude Code its role: pure implementation agent. It must implement exactly what it's given, not re-plan or second-guess. After every task it outputs a structured summary of what changed.

### 4. `opencode.json` (`opencode-setup/opencode.json`)

Opencode config that sets `plan` as the default agent and pre-approves safe read-only commands (`ls`, `cat`, `grep`, `git log`, etc.) so Opencode can explore code without prompting for every command.

### 5. `.opencode/spec.md`

A living spec file that tracks current state, what's left to do, and a log of completed work. The `claude-coder` agent reads this at the start of every task and appends to it on completion, so context carries forward across sessions. Not committed to the repo — it's local session state.

## File layout

```
.
├── opencode-setup/
│   ├── claude-coder.md       # Custom Opencode agent definition
│   ├── force-claude-code.js  # Tool interception plugin (persistent-session)
│   ├── opencode.json         # Opencode config (copy to project root)
│   └── CLAUDE.md             # Claude Code role instructions (copy to project root)
└── .opencode/
    └── spec.md               # Living spec / task log (gitignored, local only)
```

## Setup for a new project

1. Copy `opencode-setup/CLAUDE.md` → project root as `CLAUDE.md`
2. Copy `opencode-setup/opencode.json` → project root as `opencode.json`
3. Register the `claude-coder` agent in Opencode and the `ForceClaudeCode` plugin
4. Create `.opencode/spec.md` with an initial project description
5. Start Opencode — it will plan, Claude Code will build

## Known limitations

- **Edit-by-edit, not whole-task:** Claude Code receives one edit instruction at a time (whatever Opencode was about to write). It doesn't see the full task intent unless Opencode includes it in the instruction. The persistent session helps with continuity, but Claude is still reacting to individual edits rather than planning end-to-end.
- **Concurrent edits untested:** If Opencode somehow triggers two edits simultaneously, both will try to use the same `sessionId`. The second call may fail or produce unexpected output. In practice Opencode's edits are sequential, so this hasn't been an issue.
- **Very large files untested:** The plugin reads the full current file content and injects it into the prompt before each edit. For very large files this may hit token limits or produce slow responses. A line-range truncation strategy would be needed for files over a few thousand lines.
- **Session resets on Opencode restart:** `sessionId` lives in the plugin closure, so it's lost when Opencode restarts. The next edit starts a new session with no memory of the previous one. Claude Code's `--resume` flag could be used to persist across restarts, but that would require storing the session ID to disk.
