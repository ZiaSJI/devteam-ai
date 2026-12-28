# DevTeam AI

DevTeam AI is a read-only hub over the local projects on your machine. Ask one question. It finds which repos are involved, reads the code, and cites `path:line`. For a change that may span apps, it compares how each repo works today, stores a plan, and waits. After you approve, it writes markdown briefs. Open each brief in Cursor and implement that repo there.

Use it when a question may cross more than one folder: a mobile app and a web repo, a client and an API, or a store listing and the in-app path. Cursor is the place to edit one repo. This hub is the place to see which repos a behavior actually touches before anyone changes code.

Each person runs their own copy. Project lookup reads folders on the computer that is running the agent. A hosted link cannot see another person's disk. The hub does not edit the target repos and does not run tests.

## Jobs

1. **Audit.** Name one project and ask whether a feature exists, where something lives, or whether a risk is present. The reply cites `path:line` from that repo.
2. **Hub.** Ask which projects a behavior touches, or describe a change that may span apps and an API. The hub lists local projects, searches them, and stores a plan. Reply with approval, or ask for changes.
3. **Cursor briefs.** After you approve, the hub writes `index.md` and one markdown brief per affected repo. A Reviewer judges those briefs. Open each brief in Cursor. The hub does not edit the target repos and does not run tests.

"Approve" continues to the briefs. It does not write the workspace.

## What you need

- Node 22.13 or newer
- A Cursor account, because model turns use that login
- The target projects already on your disk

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

By default the agent searches these folders under your home directory, when they exist: `Desktop`, `Documents`, `Projects`, `Developer`, `dev`, `src`, `code`, and `work`. It looks up to three levels down. A folder counts as a project when it has `.git`, `package.json`, `composer.json`, `build.gradle`, `pubspec.yaml`, or an `.xcodeproj`. Name the project in chat, or ask a question that may span several repos. You do not need to restart.

Start with the sample counter, then name a project that exists on your machine:

```text
Which local projects can you see?
```

```text
Check the my-app project and say whether account deletion exists.
```

```text
Account deletion has to change. Which local projects does this touch?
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

On real projects, ask which local repos a behavior touches, or name one project and ask an audit question. After you approve a plan, download the briefs from the playground artifacts and open each one in Cursor.

## Checks that do not need a model

From the repo root:

```bash
npx --yes "@grok/agent-sdk@0.7.8" validate --dir .
npx tsc --noEmit
npx --yes "@grok/agent-sdk@0.7.8" tool call list_local_projects --dir . --input '{}'
npx --yes "@grok/agent-sdk@0.7.8" tool call record_stage --dir . --input '{"taskId":"counter-subtract","stage":"briefs","body":"index","files":[{"name":"index.md","body":"index"},{"name":"counter.md","body":"brief"}]}'
```

The briefs call fails until a plan is stored and approved.

Portable evals do not need any particular repo on disk:

```bash
npx --yes "@grok/agent-sdk@0.7.8" eval --dir . --tag portable
```

## Share with someone else

If the GitHub repository is private, grant that person access first. Then send them this repository. They clone it, sign in with their own Cursor account, and run it on their computer. They should put their projects in one of the default search folders, or set `DEVTEAM_SEARCH_ROOTS`. A hosted playground link cannot read their disk.
