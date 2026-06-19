<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/001-agent-workspace-manager/plan.md
<!-- SPECKIT END -->

## Definition of Done (Constitution VI — Working Software Every Iteration)

A task is NOT done when its tests pass — it is done when the **running app**
does what the task promised. Before marking any story complete:

1. **Launch the real app** (`npm start` for dev, and `npm run package` for the
   packaged build) and exercise the story end-to-end through the UI. Green tests
   are necessary but never sufficient.
2. **Boot must be clean** on a fresh environment: zero unhandled errors in the
   main process log or the renderer console.
3. **Do not mock the startup/wiring path.** Tests must not stub `initDatabase`,
   migration runs, or IPC handler registration in a way that lets a non-bootable
   build pass. At least one test must exercise the real boot.
4. **Verify runtime assets in the build output**, not just in source — migrations
   and other non-JS files must be bundled (e.g. via `import.meta.glob`) and
   confirmed loadable in BOTH the dev run and the packaged artifact.
5. **Never swallow startup failures** in empty `catch` blocks — let them fail loudly.

See `.specify/memory/constitution.md` Principle VI for the full text.
