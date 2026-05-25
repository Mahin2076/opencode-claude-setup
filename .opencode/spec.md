# Specification

## Current State
Initial project — minimal Express server set up.

## Still To Do
None.

## Completed
- Created a simple Express server (`index.js`) that listens on port 3000 and exposes `GET /hello` returning `"hi there"`.
- **Files changed:** `package.json` (created via `npm init -y`), `package-lock.json` (auto-generated), `node_modules/` (auto-generated), `index.js` (written manually).
- **Commands used:** `npm init -y`, `npm install express`, `node index.js` (test), `curl http://localhost:3000/hello` (test).
- **Test result:** `curl http://localhost:3000/hello` responded with `hi there`.

## Decisions Made
- Use CommonJS (`require`) rather than ESM since the project default is `"type": "commonjs"`.
- Simple inline `listen` callback for the startup log message.
