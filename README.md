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

A tool interception plugin that runs before any `edit`, `write`, or `apply_patch` call. If Opencode somehow tries to write a file anyway, this catches it and reroutes the edit to `claude -p` instead, then throws to block the original write. It's a backstop — the agent config already prevents writes, this makes it enforced at the tool level too.

### 3. `CLAUDE.md` (`opencode-setup/CLAUDE.md`)

Placed in the project root, this tells Claude Code its role: pure implementation agent. It must implement exactly what it's given, not re-plan or second-guess. After every task it outputs a structured summary of what changed.

### 4. `opencode.json` (`opencode-setup/opencode.json`)

Opencode config that sets `plan` as the default agent and pre-approves safe read-only commands (`ls`, `cat`, `grep`, `git log`, etc.) so Opencode can explore code without prompting for every command.

### 5. `.opencode/spec.md`

A living spec file that tracks current state, what's left to do, and a log of completed work. The `claude-coder` agent reads this at the start of every task and appends to it on completion, so context carries forward across sessions.

## File layout

```
.
├── opencode-setup/
│   ├── claude-coder.md       # Custom Opencode agent definition
│   ├── force-claude-code.js  # Tool interception plugin
│   ├── opencode.json         # Opencode config (copy to project root as opencode.json)
│   └── CLAUDE.md             # Claude Code role instructions (copy to project root)
├── .opencode/
│   └── spec.md               # Living spec / task log
├── .factory/
│   └── settings.json         # Factory plugin config
├── index.js                  # Demo Express + JWT app (built using this workflow)
├── auth.test.js              # Jest tests for the demo app
└── package.json
```

## Demo app

`index.js` is a small Express server built as a proof-of-concept using this workflow. It has:

- `GET /hello` — public route
- `GET /goodbye` — public route  
- `POST /login` — returns a JWT on valid credentials
- `GET /protected` — requires a valid Bearer token

```bash
npm install
node index.js          # runs on port 3000
npm test               # runs the Jest auth test suite
```

## Setup for a new project

1. Copy `opencode-setup/CLAUDE.md` → project root as `CLAUDE.md`
2. Copy `opencode-setup/opencode.json` → project root as `opencode.json`
3. Register the `claude-coder` agent in Opencode and the `ForceClaudeCode` plugin
4. Create `.opencode/spec.md` with an initial project description
5. Start Opencode — it will plan, Claude Code will build
