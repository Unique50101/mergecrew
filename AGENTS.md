# MergeCrew: Codex handoff

MergeCrew is a UniqueOSS workspace for running and reviewing live coding agents. The same runner serves a browser dashboard, a full VS Code editor workspace, and a compact VS Code sidebar. The repository is `Unique50101/mergecrew`; the Marketplace extension ID is `uniqueoss.mergecrew`.

## Where we left off

- The latest package is **v0.5.0**. The setup dashboard checks the Git workspace and provider before opening the agent composer. VS Code can remember a workspace connection using SecretStorage. The usage strip shows provider-reported input/output tokens for this project and credential. The editor workspace has a task composer and an agent-count selector. Multi-agent prompts open a review step with editable assignments. No agents start until the user confirms the queue. The starter text is deterministic, not an AI-generated plan.
- Each agent uses a separate checkout of committed code. The board shows milestone progress and reviewable results. A completed task does not imply passing tests or merged changes.
- The default adapter is Codex CLI. The OpenAI-compatible adapter edits one specified file per task and does not execute generated code. A remote runner is possible, but no always-on infrastructure is deployed for this repo.

## Start or verify work

- Use the [README](README.md) for installation, runner setup, and the multi-agent workflow. Inside VS Code, run **MergeCrew: Open Agent Board** for the full editor workspace.
- Run `npm test` before and after changes. The last v0.4.0 CI run was [47133143993](https://github.com/uniqueopensource/mergecrew/actions/runs/47133143993).
- `test/workspace_smoke.py` exercises the installed VS Code workspace and sidebar, the review step, real provider outputs, and the diff view. The documented v0.4.0 check completed three live tasks; the separate v0.3.0 scale check validated 125 small live tasks with four workers. Do not describe that as 125 simultaneous agents.
- Entry points: `src/extension.js` wires VS Code, `src/board.html` is the shared dashboard, and `src/server.js`, `src/store.js`, and `src/provider.js` implement the runner, queue, and adapters. Keep browser and VS Code behavior consistent.
- Use [Marketplace Version History](https://marketplace.visualstudio.com/items?itemName=uniqueoss.mergecrew) to verify availability before announcing a release. Do not embed credentials or automatically publish, deploy, or merge agent changes.

The v0.5.0 feature work is a stopping point, not an open assignment. Continue it when asked; keep unrelated new projects separate.
