# MergeCrew

<img src="assets/mergecrew.png" alt="MergeCrew logo: three agent nodes merging into a checked result" width="120">

Run real coding agents from a numbered dashboard in **VS Code** or a browser. Add tasks as you work, send comments, watch milestone progress, and review what each agent changed without touching the original checkout.

## Install and run

1. Install **Node.js 20+**, **Git**, and the **Codex CLI** on the computer that will run agents. Sign into Codex on that computer.
2. Install the [MergeCrew v0.2.1 VSIX](dist/MergeCrew-0.2.1.vsix) using **Extensions: Install from VSIX…** in VS Code 1.90 or later.
3. Open a trusted Git project with at least one commit. Open **MergeCrew: Open Agent Board**, then click **Start local runner** and confirm.
4. Enter a task. The board assigns **Agent 1** through **Agent 100** and gives each card a color. Optionally choose an earlier agent to wait for, or use **Queue multiple agents** to add up to 100 from a list. Click **View diff** after completion to review the patch.

The local button uses Codex. To use another provider, launch the standalone runner and connect the same VS Code board to it. The browser dashboard is at http://127.0.0.1:8787 when the runner is local.

## Run a separate cloud or local runner

Open an authorized, committed repository. The runner is independent of VS Code when started as a separate process:

```bash
MERGECREW_REPO=/absolute/path/to/project npm start
```

On Windows PowerShell use `$env:MERGECREW_REPO = 'C:\path\to\project'` followed by `npm start`.

- **Codex CLI** (default): works in the isolated checkout under the CLI's workspace-write sandbox. It can edit multiple files. Codex must support noninteractive JSON output. The runner keeps each checkout and displays an agent summary, changed files, and a patch preview.
- **OpenAI-compatible Chat Completions endpoint**: set `MERGECREW_MODEL_ENDPOINT` to the complete endpoint (for example http://127.0.0.1:8080/v1/chat/completions), `MERGECREW_MODEL` to its model ID, and optionally set `MERGECREW_MODEL_KEY` on the runner. Give each task one relative target file. This adapter sends the task, user comments and that file's contents to the configured model, writes the returned text only to the target in a separate checkout, and never executes the generated code. Use only a provider authorized for the code you send. Compatibility with one endpoint does not guarantee compatibility with every provider.

Use **MergeCrew: Runner Url** to connect VS Code to a separate runner and **MergeCrew: Set Runner Token** to store a token in VS Code SecretStorage. For remote use, use an always-on machine, a private network or access controls, HTTPS, and persistent storage. Closing VS Code doesn't stop a separately hosted runner; sleeping or shutting down its host does.

| Runner setting | Purpose |
| --- | --- |
| `MERGECREW_REPO` | Authorized, committed Git project |
| `MERGECREW_MAX_ACTIVE` | 1–100 active worker slots; defaults to 3 |
| `MERGECREW_STATE` | State file, default `.mergecrew/live-v2.json`; start a new file for a fresh board |
| `MERGECREW_WORKSPACES` | Root for separate checkouts; defaults to `workspaces` next to state |
| `MERGECREW_TIMEOUT_MS` | Per-task deadline; defaults to 10 minutes |
| `MERGECREW_HOST`, `PORT` | Default `127.0.0.1:8787`; non-loopback requires a strong token |
| `MERGECREW_TOKEN` | Runner access token; 24+ characters when binding beyond loopback |
| `MERGECREW_CODEX`, `MERGECREW_CODEX_MODEL` | Optional Codex executable and model overrides |

## How progress works

- **0%** queued; **20%** separate Git checkout ready; **40%** provider started or accepted the request; **60%** tool work or generated content received; **80%** collecting the result; **100%** agent finished and the review result is available. These are observed milestones, not ETAs. 100% does not mean the changes were merged or tests passed.
- Browser and editor can reconnect to saved board state. In-flight jobs are marked interrupted if the runner restarts. Comments queued while an agent is running are picked up on a follow-up turn (up to three turns per task). The board flags comments that weren't sent.
- The runner only clones committed content. Agents see the committed snapshot, not uncommitted edits or earlier agents' unreconciled diffs. Dependencies order tasks but don't integrate changes. There is no automatic merge, push or cloud deployment.
- The **100-agent board** and scheduler are capacity limits. Concurrent model throughput depends on the provider, cost and host resources. Start small. All users of a runner token can see that board's tasks and outputs.

## Tests

`npm test` exercises queue numbering and concurrency, dependencies, cancellation, comment delivery, API access, the VS Code bridge, and the compatible provider's isolated Git output path. Fixture-backed tests verify scheduler behavior at 100 tasks without making 100 paid inference calls. Recordings of live inference are identified separately below.

## Live walkthrough

Three real agents used **Qwen2.5-Coder-0.5B-Instruct** through a local llama.cpp endpoint to build separate parts of the [CSV sample](docs/sample/README.md). Two workers were available; the third waited for Agent 1. The generated edits were reviewed, combined in a disposable checkout, and passed three sample tests. Reproduce the check with `node --test docs/sample/verified/csv.test.js`.

[Watch the screen recording (MP4)](docs/media/live-coding-agents.mp4)

**During the run:** numbered agents, colored milestone bars, and waiting tasks.

![Live MergeCrew board while the sample agents are running](docs/media/live-agents-running.png)

**After the run:** what each agent completed and the actual Git diff.

![Three completed agents and a generated diff](docs/media/live-agents-completed.png)

**In VS Code:** the installed MergeCrew extension connected to the same live runner.

![MergeCrew Agent Board inside cloud VS Code](docs/media/mergecrew-in-vscode.png)


## Live 100-agent check

**100 tasks finished and 100 outputs matched the expected JSON in 29.2 seconds**, using Qwen2.5-Coder-0.5B-Instruct on a local llama.cpp endpoint with **4 active workers**. Every agent wrote a separate file in its own checkout. These were small, controlled tasks for validating the queue and isolation, not a benchmark for 100 concurrent agents or a large production build.

[Read the test report](docs/media/live-100-results.json) · [Reproduce the opt-in test](test/live_100.py)

![100 agents queued with four running in the live board](docs/media/live-100-queue.png)

![All 100 live-agent tasks complete](docs/media/live-100-finished.png)
