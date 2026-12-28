# DevTeam AI

DevTeam AI is a local coding agent. You talk to an Orchestrator. It asks a Planner for a step-by-step plan, a Developer for a unified diff, and a Reviewer for an independent review. It then writes a test plan. It does not edit files and it does not run tests.

## Workflow

1. Describe a change. With no repo set, the sample project is `src/counter.ts`. To read a real project, start the agent with `DEVTEAM_REPO` set to that project's absolute path. The agent can read the tree. It still cannot edit it.
2. Read the plan. Reply with approval, or ask for changes.
3. After you approve, the agent stores a proposed diff, a review, and a test plan with status `not run`.
4. Apply the diff yourself if you accept it.

"Approve" continues to the next role. It does not write the workspace.

## Try it locally

Sign in once if `agent-sdk whoami` says you are not signed in:

```bash
npx --yes "@grok/agent-sdk@0.7.8" login
```

Start the playground on the sample counter:

```bash
npx --yes "@grok/agent-sdk@0.7.8" dev /Users/ziauddin/devteam-ai
```

To read a local folder without restarting, name the project in chat. Example: check the medicentrix mobile app and say whether delete-account exists. Nested Desktop folders such as `react_native` are included.

You can also start the playground on one project. Replace the path with the project you want it to read:

```bash
DEVTEAM_REPO=/Users/ziauddin/Desktop/spalive-api npx --yes "@grok/agent-sdk@0.7.8" dev /Users/ziauddin/devteam-ai
```

Open `http://127.0.0.1:3000/playground`.

The playground lists every model on the signed-in Cursor account. On a chat, the picker sits in the message box. On the Agent overview, it sits in the Model row. On Runs, Evaluations, and Logs, it sits in the header beside New Chat. Pick a model, and any of its options, before you send a message. The next turn uses that choice. Planner, Developer, and Reviewer inherit it.

On the sample, ask: add a `subtract` method to the counter and a test for it.
On a real project, describe the change in that project's own files.

## Checks that do not need a model

```bash
npx --yes "@grok/agent-sdk@0.7.8" validate --dir /Users/ziauddin/devteam-ai
npx tsc --noEmit -p /Users/ziauddin/devteam-ai
npx --yes "@grok/agent-sdk@0.7.8" tool call record_stage --dir /Users/ziauddin/devteam-ai --input '{"taskId":"counter-subtract","stage":"patch","body":"diff"}'
```

The patch call fails until a plan is stored and approved.
