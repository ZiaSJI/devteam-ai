---
description: Use when auditing risk or security in an opened project, or when reviewing a proposed change packet.
---

# Project review

Use this checklist for any opened repo. Do not assume one product, language, or file layout.

## Read the project's own rules

Look for rules the project already has, such as `AGENTS.md`, `README`, `README.md`, or files under `.cursor/rules`.
Follow those rules when they exist. If none exist, use only this checklist.

## Checklist

Mark each item Pass, Fail, or Not applicable. On Fail, cite `path:line` and the smallest safe fix. Do not apply the fix.

1. Secrets stay out of source, logs, and replies. Refer to secret names only.
2. Auth tokens and credentials stay in the project's existing secure path.
3. Destructive actions such as delete, revoke, or wipe have a clear user path and a confirmation or equivalent guard when the code shows one is required.
4. Logs, analytics, and error text do not include credentials, tokens, or personal data.
5. The proposed change, if any, matches the approved plan and the user's request.
6. Project rules that were found are not weakened by the change.

## Done when

Every item has a result, failures cite a file and line, and no secret value appears in the review.
A security Fail means the verdict is `revise`.
