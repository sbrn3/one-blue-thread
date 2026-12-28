---
name: dev
description: Run, preview or screenshot One Blue Thread, or stop its Node, Metro, Expo or Vitest processes when the user explicitly asks.
---

# Run the app

Use synthetic data only. Never show or upload the owner's real reading data.

- **On the phone or emulator:** follow `docs/agents/device.md`. Start your own Metro; don't
  reuse one you found running. Only the orchestrator and its checker use the emulator.
- **Quick look in a browser:** `npm run web`. Notifications, SQLite and haptics are missing or
  faked there, so it proves nothing about them.
- **A new dev app:** needed only after a native change. `npm run android` can't build on this
  machine, so run `gh workflow run "Dev client APK"` and install its artifact.
- **Speed:** a debug build is slower than a release. Find a slowdown there, but confirm the fix
  on a release build.
- **Logic bugs:** use a failing test or a Node benchmark first. It is faster than a device.

Report the target, the address, and how to stop what you started. Stop it when you are done.

# Stop processes

Stopping processes you didn't start is destructive. Do it only when the user explicitly asks.

1. List them: `Get-CimInstance Win32_Process -Filter "Name='node.exe'"`, with process ID and
   command line. Don't print environment values.
2. Pick out the ones running from this repository. Another worktree's Metro may belong to
   another session, so check the Build queue's `Emulator:` and `Phone:` lines first. If the
   user said "all", state the count and what they are before stopping them.
3. `Stop-Process -Id <pid> -Force`, by exact ID only.
4. List again, and report what stopped and what remains.
