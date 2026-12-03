# Three-agent sample: CSV helpers

MergeCrew's live run works on a committed copy of this sample. Each agent gets a separate checkout.

| Agent | Scope |
| --- | --- |
| 1 | Implement a one-line CSV delimiter normalizer in `normalize.js`. |
| 2 | Implement a numeric total function in `total.js`. |
| 3 | Implement a total label function in `label.js`. |

The generated edits can be reviewed and combined manually in a disposable clone. `node --test verified/csv.test.js` verifies the combined files captured from the live run. The demo doesn't give agents push permission or merge into the source checkout.
