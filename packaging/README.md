# MergeCrew runner

Run coding tasks in separate Git checkouts, follow each agent in a browser and review its diff. The same runner can serve the [MergeCrew VS Code extension](https://marketplace.visualstudio.com/items?itemName=uniqueoss.mergecrew).

## Install

Use Node.js 20 or later and Git. Sign in to the GitHub npm registry with a GitHub username and a classic personal access token with `read:packages` at the password prompt.

```sh
npm login --scope=@uniqueopensource --auth-type=legacy --registry=https://npm.pkg.github.com
npm install -g @uniqueopensource/mergecrew
```

## Run

Open a terminal in a trusted Git project with at least one commit and run:

```sh
mergecrew
```

Open http://127.0.0.1:8787 and keep the terminal running. Choose Codex sign-in, an OpenAI API key for Codex, or an OpenAI-compatible endpoint and model ID. Select **Check connection**, then **Continue with agents**. The board displays usage reported for agent tasks on this project.

Browser-entered keys stay in runner memory. The runner stores board state in `.mergecrew` under the current directory. You can select a different Git project with the `MERGECREW_REPO` environment variable. The [project guide](https://github.com/uniqueopensource/mergecrew#readme) includes the setup video, provider settings and remote runner instructions.
