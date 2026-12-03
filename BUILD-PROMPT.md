# MergeCrew roadmap

Start from the existing real-agent implementation and run npm test. Preserve the numbered progress board, isolated checkouts, provider selection, and truthful distinction between agent completion and verified integration.

1. Add team authentication, durable orchestration and separately isolated, restartable workers. Persist job IDs, events, results, and user comments independently of editor sessions. Use strict per-run resource, quota and budget caps. Do not provision paid resources without obtaining authorization.
2. Add automatic planning only with explicit task boundaries. Separate task assignment from execution and keep a cap on work the planner can generate. Keep a recorded Git base, user-chosen workspace, and scoped credentials.
3. Add a review branch where authorized selected patches can be combined. Detect overlapping changes, preserve user edits, run configured checks in isolation, and require human approval to merge. Agent completion is not integration success.
4. Validate real provider support separately per provider and platform. First run a five-worker sample; qualify higher concurrency with measured load and quotas, not a demo/fixture test. Include setup and reproducible test results.
5. Do not claim Marketplace publication or cloud hosting until independently verified.
