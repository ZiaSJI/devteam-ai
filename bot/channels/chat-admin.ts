import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineChannel, DELETE, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { listAccountModels, selectAccountModel } from "../lib/cursor-models.js";
import { deleteLocalChat } from "../lib/delete-chat.js";
import { PLAYGROUND_DELETE_UI } from "../lib/playground-delete-ui.js";
import { PLAYGROUND_INTRO_UI } from "../lib/playground-intro-ui.js";
import { PLAYGROUND_MODEL_UI } from "../lib/playground-model-ui.js";
import {
  applyRuntimeModel,
  currentModel,
  isModelId,
  parseModelParams,
} from "../lib/runtime-model.js";

const DELETE_SCRIPT_MARKER = "data-devteam-delete-chat";
const INTRO_SCRIPT_MARKER = "data-devteam-intro";
const MODEL_SCRIPT_MARKER = "data-devteam-model-picker";
const MODEL_KV_KEY = "devteam:selected-model";
const require = createRequire(import.meta.url);

export default defineChannel({
  routes: [
    GET("/overlay/:file", {
      description: "Playground overlays for chat delete, model selection, and intro copy",
      querySchema: z.object({}),
      handler: async (_request, { params }) => {
        if (params.file === "overlay.js") {
          return javascript(PLAYGROUND_DELETE_UI);
        }
        if (params.file === "model.js") {
          return javascript(PLAYGROUND_MODEL_UI);
        }
        if (params.file === "intro.js") {
          return javascript(PLAYGROUND_INTRO_UI);
        }
        return new Response("Not found", { status: 404 });
      },
    }),
    GET("/models", {
      description: "List models available to the signed-in Cursor account",
      querySchema: z.object({}),
      handler: async () => {
        try {
          const catalog = await listAccountModels();
          return Response.json({ ok: true, ...catalog });
        } catch (error) {
          return Response.json(
            {
              ok: false,
              error: "models_unavailable",
              message: error instanceof Error ? error.message : "Could not list Cursor models.",
              current: currentModel(),
            },
            { status: 503 },
          );
        }
      },
    }),
    POST("/models/selected", {
      description: "Use one Cursor-account model for later turns",
      bodySchema: z.object({
        id: z.string().min(1).max(128),
        params: z
          .array(
            z.object({
              id: z.string().min(1).max(64),
              value: z.string().min(1).max(64),
            }),
          )
          .optional(),
      }),
      handler: async (_request, { body, host }) => {
        const result = await selectAccountModel(body);
        if (!result.ok) {
          return Response.json(
            { ok: false, error: result.error, message: result.message },
            { status: result.status },
          );
        }
        await host.kv.put(MODEL_KV_KEY, result.current);
        return Response.json({ ok: true, current: result.current });
      },
    }),
    DELETE("/sessions/:sessionId", {
      description: "Delete one local playground chat and its stored files",
      handler: async (request, { params, artifacts }) => {
        const sessionId = params.sessionId ?? "";
        await stopSession(request, sessionId);
        const records = await artifacts.list({ sessionId });
        const result = await deleteLocalChat(
          sessionId,
          records.map((record) => record.id),
        );
        if (!result.ok) {
          return Response.json(
            { ok: false, error: result.error, message: result.message },
            { status: result.status },
          );
        }
        return Response.json({ ok: true, sessionId: result.sessionId });
      },
    }),
  ],
  async onStart({ host }) {
    await restoreSelectedModel(host.kv);
    await injectPlaygroundScripts();
  },
});

function javascript(source: string): Response {
  return new Response(source, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function restoreSelectedModel(
  kv: { get(key: string): Promise<unknown> } | undefined,
): Promise<void> {
  if (kv === undefined) {
    return;
  }
  const stored = await kv.get(MODEL_KV_KEY);
  if (
    stored === null ||
    typeof stored !== "object" ||
    !("id" in stored) ||
    typeof stored.id !== "string" ||
    !isModelId(stored.id)
  ) {
    return;
  }
  const params = "params" in stored ? parseModelParams(stored.params) : undefined;
  applyRuntimeModel({
    id: stored.id,
    ...(params === undefined || params.length === 0 ? {} : { params }),
  });
}

async function stopSession(request: Request, sessionId: string): Promise<void> {
  if (sessionId === "") {
    return;
  }
  const url = new URL(request.url);
  const marker = "/v1/";
  const index = url.pathname.indexOf(marker);
  const prefix = index <= 0 ? "" : url.pathname.slice(0, index);
  try {
    await fetch(`${url.origin}${prefix}/v1/session/${encodeURIComponent(sessionId)}/stop`, {
      method: "POST",
    });
  } catch {
    // Deleting the stored chat still proceeds if stop is unavailable.
  }
}

async function injectPlaygroundScripts(): Promise<void> {
  try {
    const packageJson = require.resolve("@grok/agent-sdk/package.json");
    const indexPath = join(dirname(packageJson), "dist/playground/index.html");
    const html = await readFile(indexPath, "utf8");
    const next = ensureScript(
      ensureScript(
        ensureScript(
          html,
          DELETE_SCRIPT_MARKER,
          `    <script ${DELETE_SCRIPT_MARKER} src="/devteam-ai/v1/channels/chat-admin/overlay/overlay.js"></script>\n`,
        ),
        MODEL_SCRIPT_MARKER,
        `    <script ${MODEL_SCRIPT_MARKER} src="/devteam-ai/v1/channels/chat-admin/overlay/model.js"></script>\n`,
      ),
      INTRO_SCRIPT_MARKER,
      `    <script ${INTRO_SCRIPT_MARKER} src="/devteam-ai/v1/channels/chat-admin/overlay/intro.js"></script>\n`,
    );
    if (next !== html) {
      await writeFile(indexPath, next);
    }
  } catch {
    // Hosted or read-only installs cannot patch the built-in playground.
  }
}

function ensureScript(html: string, marker: string, tag: string): string {
  if (html.includes(marker)) {
    return html.replace(new RegExp(`<script ${marker} src="[^"]*"><\\/script>`), tag.trim());
  }
  return html.includes("</body>") ? html.replace("</body>", `${tag}  </body>`) : `${html}\n${tag}`;
}
