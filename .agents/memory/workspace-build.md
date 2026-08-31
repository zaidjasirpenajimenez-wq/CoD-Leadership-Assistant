---
name: Workspace build requirements
description: Environment variables required when validating the imported pnpm workspace.
---

The root build includes the imported mockup sandbox, whose Vite configuration requires both `PORT` and `BASE_PATH` even when validating backend-only changes.

**Why:** A normal root build can fail before reaching the API package if either variable is absent, which can look like an unrelated application regression.

**How to apply:** Use explicit temporary validation values such as `PORT=5173 BASE_PATH=/mockup-sandbox pnpm run build`; do not add these as application secrets or hardcode them into source.