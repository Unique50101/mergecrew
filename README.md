# MergeCrew

MergeCrew is an early UniqueOSS prototype for managing a crew of coding agents from VS Code and a browser.

**This release uses simulated agents only.** It validates the queue and the interface. No model is called; the runner does not read, edit, test, merge, or upload repository code. No paid service or API key is needed for the demo.

## Run the preview

1. Install Node.js 20 or later and VS Code 1.90 or later.
2. Extract the source ZIP. In the `mergecrew` folder, run `npm start`. Leave the terminal running.
3. Open http://127.0.0.1:8787 for the browser board. For VS Code, install the included VSIX using **Extensions: Install from VSIX…**, then open **MergeCrew: Open Agent Board** from the Command Palette.
4. Choose **Add 5 demo agents** or **Add 100 demo agents**. Add a custom agent to the queue, choose a dependency if needed, and post a comment on a running or queued task.
5. Close and reopen the board. While the runner remains active, it keeps processing the queue. Restarting this single runner against the same state file reloads saved simulation tasks and comments.

The default worker cap is **5**, distinct from the number of agents on the board. Set `MERGECREW_MAX_ACTIVE` to a number from 1 to 100 when starting the runner to change the simulated concurrency. The prototype stores up to 500 tasks in a board. It uses one process and a JSON file, not a production database or a distributed queue.

## Settings and remote testing

- `MERGECREW_STATE`: persistent state file path (default: `.mergecrew/board.json`)
- `MERGECREW_HOST`: bind address (default: `127.0.0.1`)
- `PORT`: HTTP port (default: `8787`)
- `MERGECREW_TOKEN`: require a bearer token for the board API. Mandatory when binding beyond loopback.
- VS Code **MergeCrew: Runner Url**: local URL or HTTPS reverse proxy URL. Use **MergeCrew: Set Runner Token** to store a token in VS Code SecretStorage. On the standalone browser board, the token is kept in that tab's session storage.

This runner can run on an always-on machine independent of VS Code. For a remote smoke test, put it behind HTTPS with a private network or other access controls, keep a persistent volume, and run only one process per state file. Don't expose plain HTTP or use it for private code. A production deployment needs proper account authentication, storage, logs and a secure way to run real agents. This extension needs a Node-based VS Code extension host (desktop, Codespaces or code-server); vscode.dev without a remote extension host isn't supported.

## Verify

`npm test` covers a 100-task simulated run with a concurrency limit of 12, dependencies and cancellation, persistence, comments, the runner API, and the VS Code extension-to-runner bridge. GitHub Actions can run these checks after the repository is published.

See [BUILD-PROMPT.md](BUILD-PROMPT.md) for the next milestone: real agent execution, reviewed Git integration, and resilient cloud operation. No production capacity or real agent speed claim is made by this preview.
