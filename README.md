# DevTeam AI

DevTeam AI is a read-only change desk. Clone it, run it on your machine, and name any local project in chat. It can audit that repo with file evidence, or it can run a gated change packet: a Planner writes a plan, a Developer proposes a unified diff, and a Reviewer judges that diff. It then writes a test plan. It does not edit files and it does not run tests.

Each person runs their own copy. Project lookup reads folders on the computer that is running the agent. A hosted link cannot see another person's disk.

## Jobs

1. **Audit.** Ask whether a feature exists, where something lives, or whether a risk is present. The reply cites `path:line` from the named project.
2. **Propose.** Describe a change. Read the plan. Reply with approval, or ask for changes. After you approve, the agent stores a proposed diff, a review, and a test plan with status `not run`. Apply the diff yourself if you accept it.

"Approve" continues to the next role. It does not write the workspace.

## What you need

- Node 22.13 or newer
- A Cursor account, because model turns use that login
- The target project already on your disk

## Clone and run

```bash
git clone https://github.com/ZiaSJI/devteam-ai.git
cd devteam-ai
npm install
npx --yes "@grok/agent-sdk@0.7.8" login
npx --yes "@grok/agent-sdk@0.7.8" whoami
npx --yes "@grok/agent-sdk@0.7.8" dev .
```

Open the playground URL that `dev` prints. It is usually `http://127.0.0.1:3000/devteam-ai/playground`.

The playground lists every model on the signed-in Cursor account. On a chat, the picker sits in the message box. On the Agent overview, it sits in the Model row. On Runs, Evaluations, and Logs, it sits in the header beside New Chat. Pick a model, and any of its options, before you send a message. The next turn uses that choice. Planner, Developer, and Reviewer inherit it.

## Find a local project

By default the agent searches your `Desktop` and nested folders up to three levels down. Name the project in chat. You do not need to restart.

Example audit:

```text
Check the falls android beanstalk project and say whether delete-account exists.
```

If your projects live somewhere else, set extra search folders before starting `dev`. Use absolute paths. Separate more than one path with `:` on macOS or Linux, or `;` on Windows.

```bash
DEVTEAM_SEARCH_ROOTS="$HOME/Projects:$HOME/work" npx --yes "@grok/agent-sdk@0.7.8" dev .
```

You can also open one repo at startup:

```bash
DEVTEAM_REPO="$HOME/Projects/my-app" npx --yes "@grok/agent-sdk@0.7.8" dev .
```

See `.env.example` for the same variables.

## First questions to try

On the sample counter:

```text
Add a subtract method to the counter and a test for it.
```

On a real project, name the project and ask an audit question, or describe the change in that project's own files.

## Checks that do not need a model

From the repo root:

```bash
npx --yes "@grok/agent-sdk@0.7.8" validate --dir .
npx tsc --noEmit
npx --yes "@grok/agent-sdk@0.7.8" tool call record_stage --dir . --input '{"taskId":"counter-subtract","stage":"patch","body":"diff"}'
```

The patch call fails until a plan is stored and approved.
