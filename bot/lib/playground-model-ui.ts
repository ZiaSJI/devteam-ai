/** Browser overlay that docks the Cursor-account model picker into the playground UI. */
export const PLAYGROUND_MODEL_UI = `(() => {
  const STYLE_ID = "devteam-model-picker-style";
  const ROOT_ID = "devteam-model-picker";
  let catalogCache = null;
  let hydrating = false;

  function mountBase() {
    const match = location.pathname.match(/^(.*)\\/playground(?:\\/|$)/);
    return match ? match[1] : "";
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = \`
      #\${ROOT_ID} {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        min-width: 0;
        color: inherit;
        font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
      }
      #\${ROOT_ID}[data-mode="composer"] {
        margin-right: auto;
        flex: 1 1 auto;
      }
      #\${ROOT_ID}[data-mode="overview"] {
        width: 100%;
      }
      #\${ROOT_ID}[data-mode="overview"] > label {
        gap: 0;
        font-size: 0;
      }
      #\${ROOT_ID}[data-mode="overview"] > label select {
        font-size: 12px;
      }
      #\${ROOT_ID}[data-mode="header"] {
        margin-right: 8px;
      }
      #\${ROOT_ID} label {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #9aa6b8;
      }
      #\${ROOT_ID} select {
        max-width: 180px;
        border: 1px solid #3a4354;
        border-radius: 6px;
        background: #1b212c;
        color: #e8edf5;
        padding: 3px 6px;
      }
      #\${ROOT_ID} .devteam-model-status { color: #9aa6b8; }
      #\${ROOT_ID} .devteam-model-error { color: #f0a8a8; }
      .pg-prompt-toolbar:has(#\${ROOT_ID}) .pg-prompt-hint { display: none; }
      .pg-meta-table__value:has(#\${ROOT_ID}) .pg-meta-table__text { display: none; }
    \`;
    document.head.appendChild(style);
  }

  function overviewModelValue() {
    const label = [...document.querySelectorAll(".pg-meta-table__label")]
      .find((el) => (el.textContent || "").trim() === "Model");
    return label && label.parentElement
      ? label.parentElement.querySelector(".pg-meta-table__value")
      : null;
  }

  function hostForPicker() {
    const toolbar = document.querySelector(".pg-prompt-toolbar");
    if (toolbar) return { el: toolbar, mode: "composer", before: toolbar.firstChild };
    const overviewValue = overviewModelValue();
    if (overviewValue) return { el: overviewValue, mode: "overview", before: null };
    const header = document.querySelector(".pg-overview-header");
    if (header) {
      const actions = header.querySelector(".pg-overview-header__actions") || header;
      const newChat = [...actions.querySelectorAll("button")]
        .find((button) => (button.textContent || "").trim() === "New Chat");
      return { el: actions, mode: "header", before: newChat && newChat.parentElement === actions ? newChat : actions.firstChild };
    }
    return null;
  }

  async function loadCatalog() {
    if (catalogCache) return catalogCache;
    const response = await fetch(mountBase() + "/v1/channels/chat-admin/models");
    const body = await response.json();
    if (!response.ok || !body || body.ok !== true) {
      throw new Error((body && body.message) || ("Could not list models (" + response.status + ")"));
    }
    catalogCache = body;
    return body;
  }

  async function saveSelection(id, params) {
    const response = await fetch(mountBase() + "/v1/channels/chat-admin/models/selected", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: id, params: params }),
    });
    const body = await response.json();
    if (!response.ok || !body || body.ok !== true) {
      throw new Error((body && body.message) || ("Could not set model (" + response.status + ")"));
    }
    if (catalogCache) catalogCache.current = body.current;
    const overviewText = overviewModelValue() && overviewModelValue().querySelector(".pg-meta-table__text");
    if (overviewText) overviewText.textContent = body.current.id;
    return body.current;
  }

  function selectedParams(root, model) {
    return (model.parameters || []).map((parameter) => {
      const select = root.querySelector('[data-model-param="' + parameter.id + '"]');
      return { id: parameter.id, value: select ? select.value : "" };
    }).filter((param) => param.value);
  }

  function fillParams(root, model, current) {
    const box = root.querySelector("[data-model-params]");
    box.replaceChildren();
    const currentMap = {};
    for (const param of current.params || []) currentMap[param.id] = param.value;
    for (const parameter of model.parameters || []) {
      const label = document.createElement("label");
      label.textContent = parameter.displayName || parameter.id;
      const select = document.createElement("select");
      select.dataset.modelParam = parameter.id;
      for (const entry of parameter.values || []) {
        const option = document.createElement("option");
        option.value = entry.value;
        option.textContent = entry.displayName || entry.value;
        select.appendChild(option);
      }
      const preferred = currentMap[parameter.id]
        || ((model.defaultParams || []).find((param) => param.id === parameter.id) || {}).value
        || (parameter.values[0] && parameter.values[0].value)
        || "";
      if (preferred) select.value = preferred;
      select.addEventListener("change", () => apply(root));
      label.appendChild(select);
      box.appendChild(label);
    }
  }

  async function apply(root) {
    const status = root.querySelector("[data-model-status]");
    const modelSelect = root.querySelector("[data-model-id]");
    const catalog = root._catalog;
    const model = (catalog.models || []).find((entry) => entry.id === modelSelect.value);
    if (!model) return;
    status.className = "devteam-model-status";
    status.textContent = "Saving…";
    try {
      const current = await saveSelection(model.id, selectedParams(root, model));
      catalog.current = current;
      status.textContent = model.displayName || model.id;
    } catch (error) {
      status.className = "devteam-model-error";
      status.textContent = error instanceof Error ? error.message : "Could not set model";
    }
  }

  function createPicker() {
    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.innerHTML = '<label>Model <select data-model-id></select></label><span data-model-params></span><span class="devteam-model-status" data-model-status>Loading models…</span>';
    return root;
  }

  async function hydrate(root) {
    if (hydrating || root.dataset.ready === "true") return;
    hydrating = true;
    try {
      const catalog = await loadCatalog();
      root._catalog = catalog;
      const modelSelect = root.querySelector("[data-model-id]");
      modelSelect.replaceChildren();
      for (const model of catalog.models || []) {
        const option = document.createElement("option");
        option.value = model.id;
        option.textContent = model.displayName || model.id;
        modelSelect.appendChild(option);
      }
      const currentId = (catalog.current && catalog.current.id) || (catalog.models[0] && catalog.models[0].id);
      if (currentId) modelSelect.value = currentId;
      const selected = (catalog.models || []).find((entry) => entry.id === modelSelect.value) || catalog.models[0];
      if (selected) fillParams(root, selected, catalog.current || {});
      modelSelect.addEventListener("change", () => {
        const next = (catalog.models || []).find((entry) => entry.id === modelSelect.value);
        if (next) fillParams(root, next, { params: next.defaultParams || [] });
        apply(root);
      });
      const status = root.querySelector("[data-model-status]");
      status.textContent = (catalog.models || []).length + " models";
      root.dataset.ready = "true";
    } catch (error) {
      const status = root.querySelector("[data-model-status]");
      status.className = "devteam-model-error";
      status.textContent = error instanceof Error ? error.message : "Could not list models";
    } finally {
      hydrating = false;
    }
  }

  async function mount() {
    if (!location.pathname.includes("/playground")) return;
    ensureStyle();
    const host = hostForPicker();
    if (!host) return;
    let root = document.getElementById(ROOT_ID);
    if (!root) root = createPicker();
    root.dataset.mode = host.mode;
    if (root.parentElement !== host.el) {
      host.el.insertBefore(root, host.before);
    }
    await hydrate(root);
  }

  const observer = new MutationObserver(() => { mount(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
`;
