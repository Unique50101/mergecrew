# MergeCrew

<img src="assets/mergecrew.png" alt="MergeCrew monochrome logo: three agents converging into a checked result" width="104">

**A UniqueOSS workspace for live coding agents.** Queue tasks, follow each agent's progress, and review its proposed changes from VS Code or the browser. The browser dashboard and the extension use the same runner and agent board.

## Start here: VS Code

1. Install [MergeCrew from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=uniqueoss.mergecrew), or use **Extensions: Install from VSIX…** with [the v0.3.0 package](dist/MergeCrew-0.3.0.vsix).
2. Install **Node.js 20+**, **Git**, and the **Codex CLI** on the computer where you want the workers to run. Sign into Codex there. If you use a compatible model server instead, follow [Use another model](#use-another-model).
3. Open a trusted Git project with at least one commit. In the Command Palette, run **MergeCrew: Open Agent Board**.
4. Open **Settings** in the Agent Board and choose **Start local runner**. Keep its terminal running. The connection indicator should switch to **Runner connected**.
5. Choose **+ New task**. For a quick example, enter: “Add a function that sums a list of numbers, and test it with an empty list.” Click **Add agent**.

The runner clones the committed repository into a separate checkout for each task. It doesn't see uncommitted files, and it doesn't push, deploy, or merge changes into your project.

## Start here: browser or remote runner

The browser dashboard is built into the runner. It isn't a separate public server.

```bash
MERGECREW_REPO=/absolute/path/to/project npm start
```

In PowerShell:

```powershell
$env:MERGECREW_REPO = 'C:\path\to\project'
npm start
```

Open **http://127.0.0.1:8787** on the runner computer. To use the VS Code extension with a separately hosted runner, set **MergeCrew: Runner Url** and then **MergeCrew: Set Runner Token**. Use HTTPS and a private network or access controls for remote use. A separately hosted runner can keep working when you close VS Code, but not when its host goes offline.

## Work through a task

| What you want to do | Where to go |
| --- | --- |
| Split a feature into subtasks | Choose **Queue multiple agents** and paste one task per line. Add up to 200 tasks in one batch. |
| Start B after A | Add B with A selected under **Start after**. This orders work only; it does not combine their changes. |
| Find Agent 125 | Enter **125** or **Agent 125** in search. Search also matches task text and file paths. |
| See every agent | Select **All agents** and **All rows**, or browse in pages of 12, 25, or 50. |
| Follow progress | Use the running or queued views. Open any row to see its activity and milestone. |
| Redirect work | Open an active agent and send a comment. It can be picked up on a follow-up turn. The activity log shows whether it was sent. |
| Review completed work | Open a completed agent and choose **View diff**. Read the summary and changed files, review the checkout, and apply only the changes you want. |
| Change the look | Open **Settings → Appearance** and choose Light, Dark, or Follow system. |

Progress reflects observed milestones: **0%** queued, **20%** checkout ready, **40%** provider accepted work, **60%** work or generated content received, **80%** collecting the result, and **100%** ready for your review. A result at 100% is not evidence that it passed tests or was merged.

## Use another model

The default **Codex CLI** adapter can make multi-file edits using its workspace sandbox. The **OpenAI-compatible Chat Completions** adapter is a narrower tool: it requests text for **one target file per agent** and does not execute generated code. It was tested against local llama.cpp with Qwen2.5-Coder-0.5B-Instruct. Not all providers expose the same API or behavior.

```bash
export MERGECREW_REPO=/absolute/path/to/project
export MERGECREW_MODEL_ENDPOINT=http://127.0.0.1:8080/v1/chat/completions
export MERGECREW_MODEL=your-model-id
npm start
```

Set `MERGECREW_MODEL_KEY` in the runner environment only when the endpoint requires it. In batch mode with this adapter, use **`relative/path.js | Task instructions`** on each line. Only point the runner at a provider authorized to receive your task and file content.

## Limits and troubleshooting

| Setting | What it controls |
| --- | --- |
| `MERGECREW_MAX_ACTIVE` | Active worker slots (1–100; defaults to 3). Start low for your model and machine. |
| `MERGECREW_STATE` | Board state. Point to a new file for a new board. Existing live boards load on v0.3. |
| `MERGECREW_WORKSPACES` | Location of separate checkouts and the reviewed source files. |
| `MERGECREW_TIMEOUT_MS` | Deadline per agent; default 10 minutes. |
| `MERGECREW_HOST`, `PORT`, `MERGECREW_TOKEN` | Address, port, and optional access token. A non-loopback address requires a strong token and should be behind HTTPS. |
| `MERGECREW_CODEX`, `MERGECREW_CODEX_MODEL` | Optional Codex executable and model overrides. |

The board tracks up to **500 agents per run**, not 500 workers at once. If the runner restarts, queued tasks can continue and work that was in flight is marked **Interrupted**. If an agent fails, open its row for the reason. If the runner won't connect, check the terminal, port, provider sign-in, and token. No workflow automatically changes your Git branch or deploys your project.

## Verify

`npm test` covers queue limits, dependencies, comments, cancellation, extension routing, and the model adapter. Unit tests use fixtures and do not incur model calls. Live proof for the redesigned dashboard is recorded separately below.

## Latest dashboard: 125 live agents

The redesigned browser workspace queued **125 live agents** using Qwen2.5-Coder-0.5B-Instruct through a local llama.cpp endpoint. **All 125 jobs finished and all 125 output files matched the expected JSON**, with four active worker slots and zero failures. This took **35.1 seconds on the controlled sample**, not on a production codebase. The browser test also rendered all 125 rows at once, searched for Agent 125, opened its actual diff, and checked the dark theme at phone width.

[Live test report](docs/media/live-125-results.json) · [Reproducible browser test](test/live_125.py) · [Completed board](docs/media/live-125-finished.png) · [Mobile dark mode](docs/media/live-125-mobile-dark.png)

![MergeCrew with 125 live agents, including four active workers and 121 queued](docs/media/live-125-queue.png)

![Opening Agent 125 and reviewing its live-generated change](docs/media/live-125-agent-detail.png)

## Earlier live walkthrough (v0.2)

Three real agents used **Qwen2.5-Coder-0.5B-Instruct** through a local llama.cpp endpoint to build separate parts of the [CSV sample](docs/sample/README.md). Two workers were available; the third waited for Agent 1. The generated edits were reviewed, combined in a disposable checkout, and passed three sample tests. Reproduce the check with `node --test docs/sample/verified/csv.test.js`.

[Watch the screen recording (MP4)](docs/media/live-coding-agents.mp4)

**During the run:** numbered agents, colored milestone bars, and waiting tasks.

![Live MergeCrew board while the sample agents are running](docs/media/live-agents-running.png)

**After the run:** what each agent completed and the actual Git diff.

![Three completed agents and a generated diff](docs/media/live-agents-completed.png)

**In VS Code:** the installed MergeCrew extension connected to the same live runner.

![MergeCrew Agent Board inside cloud VS Code](docs/media/mergecrew-in-vscode.png)


## Earlier 100-agent run (v0.2)

**100 tasks finished and 100 outputs matched the expected JSON in 29.2 seconds**, using Qwen2.5-Coder-0.5B-Instruct on a local llama.cpp endpoint with **4 active workers**. Every agent wrote a separate file in its own checkout. These were small, controlled tasks for validating the queue and isolation, not a benchmark for 100 concurrent agents or a large production build.

[Read the test report](docs/media/live-100-results.json) · [See the v0.2 test script](https://github.com/Unique50101/mergecrew/blob/1380150a2ffe843c11ca29afdfdc0b76ecdb1537/test/live_100.py)

![100 agents queued with four running in the live board](docs/media/live-100-queue.png)

![All 100 live-agent tasks complete](docs/media/live-100-finished.png)
