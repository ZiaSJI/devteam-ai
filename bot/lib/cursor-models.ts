import { resolveApiKeySync } from "@grok/agent-sdk";
import { Cursor, type ModelListItem, type ModelParameterValue } from "@cursor/sdk";
import {
  applyRuntimeModel,
  currentModel,
  isModelId,
  parseModelParams,
  type ModelParam,
  type RuntimeModel,
} from "./runtime-model.js";

export type CatalogModel = {
  id: string;
  displayName: string;
  description?: string;
  parameters: Array<{
    id: string;
    displayName?: string;
    values: Array<{ value: string; displayName?: string }>;
  }>;
  defaultParams: ModelParam[];
};

export type ModelCatalog = {
  current: RuntimeModel;
  models: CatalogModel[];
};

const CACHE_MS = 60_000;
let cache: { at: number; models: CatalogModel[] } | undefined;

export async function listAccountModels(): Promise<ModelCatalog> {
  return {
    current: currentModel(),
    models: await loadCatalog(),
  };
}

export async function selectAccountModel(input: {
  id: string;
  params?: unknown;
}): Promise<{ ok: true; current: RuntimeModel } | { ok: false; status: 400 | 503; error: string; message: string }> {
  if (!isModelId(input.id)) {
    return {
      ok: false,
      status: 400,
      error: "invalid_model",
      message: "Model id is not valid.",
    };
  }

  let catalog: CatalogModel[];
  try {
    catalog = await loadCatalog();
  } catch (error) {
    return {
      ok: false,
      status: 503,
      error: "models_unavailable",
      message: error instanceof Error ? error.message : "Could not list Cursor models.",
    };
  }

  const match = catalog.find((model) => model.id === input.id);
  if (match === undefined) {
    return {
      ok: false,
      status: 400,
      error: "unknown_model",
      message: "That model is not available on this Cursor account.",
    };
  }

  const requested = parseModelParams(input.params);
  if (input.params !== undefined && requested === undefined) {
    return {
      ok: false,
      status: 400,
      error: "invalid_params",
      message: "Model params are not valid.",
    };
  }

  const params = requested ?? match.defaultParams;
  const checked = validateParams(match, params);
  if (!checked.ok) {
    return checked;
  }

  return {
    ok: true,
    current: applyRuntimeModel({
      id: match.id,
      ...(checked.params.length === 0 ? {} : { params: checked.params }),
    }),
  };
}

async function loadCatalog(): Promise<CatalogModel[]> {
  if (cache !== undefined && Date.now() - cache.at < CACHE_MS) {
    return cache.models;
  }
  const resolved = resolveApiKeySync();
  if (resolved === undefined) {
    throw new Error("Sign in with agent-sdk login to list Cursor models.");
  }
  const listed = await Cursor.models.list({ apiKey: resolved.apiKey });
  const models = listed
    .map(toCatalogModel)
    .filter((model): model is CatalogModel => model !== undefined);
  cache = { at: Date.now(), models };
  return models;
}

function toCatalogModel(item: ModelListItem): CatalogModel | undefined {
  if (!isModelId(item.id)) {
    return undefined;
  }
  const defaultVariant = item.variants?.find((variant) => variant.isDefault) ?? item.variants?.[0];
  return {
    id: item.id,
    displayName: item.displayName || item.id,
    ...(item.description === undefined || item.description === ""
      ? {}
      : { description: item.description }),
    parameters: (item.parameters ?? []).map((parameter) => ({
      id: parameter.id,
      ...(parameter.displayName === undefined ? {} : { displayName: parameter.displayName }),
      values: parameter.values.map((entry) => ({
        value: entry.value,
        ...(entry.displayName === undefined ? {} : { displayName: entry.displayName }),
      })),
    })),
    defaultParams: toParams(defaultVariant?.params),
  };
}

function toParams(params: ModelParameterValue[] | undefined): ModelParam[] {
  if (params === undefined) {
    return [];
  }
  return params
    .filter((param) => PARAM_OK(param.id) && PARAM_OK(param.value))
    .map((param) => ({ id: param.id, value: param.value }));
}

function PARAM_OK(value: string): boolean {
  return /^[A-Za-z0-9._-]{1,64}$/.test(value);
}

function validateParams(
  model: CatalogModel,
  params: ModelParam[],
):
  | { ok: true; params: ModelParam[] }
  | { ok: false; status: 400; error: string; message: string } {
  const allowed = new Map(model.parameters.map((parameter) => [parameter.id, new Set(parameter.values.map((entry) => entry.value))]));
  const seen = new Set<string>();
  const next: ModelParam[] = [];
  for (const param of params) {
    const values = allowed.get(param.id);
    if (values === undefined || !values.has(param.value) || seen.has(param.id)) {
      return {
        ok: false,
        status: 400,
        error: "invalid_params",
        message: `Param ${param.id} is not valid for ${model.id}.`,
      };
    }
    seen.add(param.id);
    next.push(param);
  }
  return { ok: true, params: next };
}
