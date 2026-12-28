/** Browser overlay that adds Delete controls to the playground chat list. */
export const PLAYGROUND_DELETE_UI = `(() => {
  const SESSION_RE = /ses_[0-9a-f]{24}/i;
  const STYLE_ID = "devteam-delete-chat-style";

  function mountBase() {
    const match = location.pathname.match(/^(.*)\\/playground(?:\\/|$)/);
    return match ? match[1] : "";
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = \`
      [data-run-history-row] { position: relative; }
      .devteam-delete-chat {
        border: 1px solid #6e2b2b;
        background: #1a1010;
        color: #f0a8a8;
        border-radius: 6px;
        padding: 4px 8px;
        font: 12px/1.2 ui-sans-serif, system-ui, sans-serif;
        cursor: pointer;
      }
      .devteam-delete-chat:hover { background: #3a1717; }
      .devteam-delete-chat-row {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        z-index: 2;
      }
      .devteam-delete-chat-chatview { margin-right: 8px; }
    \`;
    document.head.appendChild(style);
  }

  async function deleteChat(sessionId) {
    if (!window.confirm("Delete chat " + sessionId + "? This cannot be undone.")) {
      return false;
    }
    const response = await fetch(
      mountBase() + "/v1/channels/chat-admin/sessions/" + encodeURIComponent(sessionId),
      { method: "DELETE" },
    );
    if (!response.ok) {
      let message = "Delete failed (" + response.status + ")";
      try {
        const body = await response.json();
        if (body && typeof body.message === "string") message = body.message;
      } catch {}
      window.alert(message);
      return false;
    }
    return true;
  }

  function addRowButtons() {
    for (const row of document.querySelectorAll("[data-run-history-row]")) {
      if (row.querySelector("[data-delete-chat]")) continue;
      const match = (row.textContent || "").match(SESSION_RE);
      if (!match) continue;
      const sessionId = match[0];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "devteam-delete-chat devteam-delete-chat-row";
      button.dataset.deleteChat = sessionId;
      button.textContent = "Delete";
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (await deleteChat(sessionId)) {
          location.assign(mountBase() + "/playground?section=runs");
        }
      });
      row.appendChild(button);
    }
  }

  function addChatButton() {
    const sessionId = new URLSearchParams(location.search).get("sessionId");
    if (!sessionId || !SESSION_RE.test(sessionId)) return;
    if (document.querySelector("[data-delete-chat-view]")) return;
    const more = document.querySelector('button[aria-label="More actions"]');
    if (!more || !more.parentElement) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "devteam-delete-chat devteam-delete-chat-chatview";
    button.dataset.deleteChatView = sessionId;
    button.textContent = "Delete";
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (await deleteChat(sessionId)) {
        location.assign(mountBase() + "/playground?section=runs");
      }
    });
    more.parentElement.insertBefore(button, more);
  }

  function paint() {
    ensureStyle();
    addRowButtons();
    addChatButton();
  }

  const observer = new MutationObserver(paint);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  paint();
})();
`;
