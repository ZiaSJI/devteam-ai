import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { localStateRoot } from "./delete-chat.js";

export type ModelParam = {
  id: string;
  value: string;
};

export type RuntimeModel = {
  id: string;
  params?: ModelParam[];
};

export const DEFAULT_RUNTIME_MODEL: RuntimeModel = {
  id: "grok-4.7",
  params: [
    { id: "reasoning_effort", value: "high" },
    { id: "fast", value: "true" },
  ],
};

const MODEL_ID = /^[a-z0-9][a-z0-9.-]{0,127}$/;
const PARAM_ID = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const PARAM_VALUE = /^[A-Za-z0-9._-]{1,64}$/;

/** Shared object discovery stores by reference, so a later mutation reaches the next turn. */
export const runtimeModel: RuntimeModel = loadPersistedModel() ?? cloneModel(DEFAULT_RUNTIME_MODEL);

export function selectedModelPath(stateRoot = localStateRoot()): string {
  return join(stateRoot, "selected-model.json");
}

export function currentModel(): RuntimeModel {
  return cloneModel(runtimeModel);
}

export function isModelId(value: string): boolean {
  return MODEL_ID.test(value);
}

export function parseModelParams(value: unknown): ModelParam[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    return undefined;
  }
  const params: ModelParam[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (item === null || typeof item !== "object") {
      return undefined;
    }
    const id = "id" in item && typeof item.id === "string" ? item.id : "";
    const paramValue = "value" in item && typeof item.value === "string" ? item.value : "";
    if (!PARAM_ID.test(id) || !PARAM_VALUE.test(paramValue) || seen.has(id)) {
      return undefined;
    }
    seen.add(id);
    params.push({ id, value: paramValue });
  }
  return params;
}

export function applyRuntimeModel(next: RuntimeModel): RuntimeModel {
  runtimeModel.id = next.id;
  if (next.params === undefined || next.params.length === 0) {
    delete runtimeModel.params;
  } else {
    runtimeModel.params = next.params.map((param) => ({ id: param.id, value: param.value }));
  }
  persistModel(runtimeModel);
  return currentModel();
}

function cloneModel(model: RuntimeModel): RuntimeModel {
  return {
    id: model.id,
    ...(model.params === undefined
      ? {}
      : { params: model.params.map((param) => ({ id: param.id, value: param.value })) }),
  };
}

function loadPersistedModel(): RuntimeModel | undefined {
  try {
    const raw = readFileSync(selectedModelPath(), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || !("id" in parsed) || typeof parsed.id !== "string") {
      return undefined;
    }
    if (!isModelId(parsed.id)) {
      return undefined;
    }
    const params = "params" in parsed ? parseModelParams(parsed.params) : undefined;
    if ("params" in parsed && parsed.params !== undefined && params === undefined) {
      return undefined;
    }
    return {
      id: parsed.id,
      ...(params === undefined || params.length === 0 ? {} : { params }),
    };
  } catch {
    return undefined;
  }
}

function persistModel(model: RuntimeModel): void {
  const path = selectedModelPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(cloneModel(model), null, 2)}\n`, { encoding: "utf8" });
}
