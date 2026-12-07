# MergeCrew runner

Run coding tasks in separate Git checkouts, follow each agent in a browser and review its diff. The same runner can serve the [MergeCrew VS Code extension](https://marketplace.visualstudio.com/items?itemName=uniqueoss.mergecrew).

## Install

Use Node.js 20 or later and Git. Sign in to the GitHub npm registry with a GitHub username and a classic personal access token with `read:packages` at the password prompt.

```sh
npm login --scope=@unique50101 --auth-type=legacy --registry=https://npm.pkg.github.com
npm install -g @unique50101/mergecrew
```

## Run

Open a trusted Git project that has at least one commit. Install and sign in to Codex CLI on the runner machine, or configure an OpenAI-compatible model using the project guide.

On macOS or Linux:

```sh
MERGECREW_REPO="$PWD" mergecrew
```

On Windows PowerShell:

```powershell
$env:MERGECREW_REPO = (Get-Location).Path
mergecrew
```

Open http://127.0.0.1:8787 to queue tasks and review changes. The runner stores its state in `.mergecrew` under the current directory. See the [project guide](https://github.com/Unique50101/mergecrew#readme) for provider settings, concurrency and remote use.
