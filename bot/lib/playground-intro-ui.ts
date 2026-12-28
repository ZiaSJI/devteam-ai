/** Browser overlay that adds DevTeam AI intro copy to the playground. */
export const PLAYGROUND_INTRO_UI = `(() => {
  const STYLE_ID = "devteam-intro-style";
  const EMPTY_ID = "devteam-intro-empty";
  const OVERVIEW_ID = "devteam-intro-overview";

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = \`
      #\${EMPTY_ID}, #\${OVERVIEW_ID} {
        color: #c5cedb;
        font: 13px/1.45 ui-sans-serif, system-ui, sans-serif;
        text-align: left;
      }
      html[data-theme="cursor-light"] #\${EMPTY_ID},
      html[data-theme="cursor-light"] #\${OVERVIEW_ID} {
        color: #3d4654;
      }
      #\${EMPTY_ID} {
        width: min(440px, calc(100vw - 48px));
        margin: 12px 0 4px;
      }
      #\${OVERVIEW_ID} {
        margin: 12px 0 4px;
        max-width: 42rem;
      }
      #\${EMPTY_ID} p, #\${OVERVIEW_ID} p { margin: 0 0 8px; }
      #\${EMPTY_ID} ul, #\${OVERVIEW_ID} ul {
        margin: 0 0 8px;
        padding-left: 18px;
      }
      #\${EMPTY_ID} li, #\${OVERVIEW_ID} li { margin: 0 0 4px; }
      #\${EMPTY_ID} strong, #\${OVERVIEW_ID} strong { color: #e8edf5; font-weight: 600; }
      #\${EMPTY_ID} code, #\${OVERVIEW_ID} code {
        font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #d7e3f4;
      }
      html[data-theme="cursor-light"] #\${EMPTY_ID} strong,
      html[data-theme="cursor-light"] #\${OVERVIEW_ID} strong { color: #1b212c; }
      html[data-theme="cursor-light"] #\${EMPTY_ID} code,
      html[data-theme="cursor-light"] #\${OVERVIEW_ID} code { color: #243044; }
      .pg-panel-empty:has(#\${EMPTY_ID}) .pg-panel-empty__description { max-width: 440px; }
    \`;
    document.head.appendChild(style);
  }

  function introHtml() {
    return [
      "<p>Ask one question. DevTeam AI finds the local projects on this computer, reads the code, and cites <code>path:line</code>.</p>",
      "<ul>",
      "<li><strong>Audit.</strong> Name one project and ask whether a feature exists, where something lives, or whether a risk is present.</li>",
      "<li><strong>Hub.</strong> Ask which projects a behavior touches. It lists local repos, compares them, stores a plan, and waits.</li>",
      "<li><strong>Briefs.</strong> After you approve, it writes <code>index.md</code> and one markdown brief per repo. Open each brief in Cursor and implement there.</li>",
      "</ul>",
      "<p>It does not edit the target repos and does not run tests. Lookup reads folders on this computer, so each person runs their own copy.</p>",
      "<p>Try: <code>Which local projects can you see?</code> Name a project for an audit, or describe a change that may span repos.</p>",
    ].join("");
  }

  function mountIntro(id, host, after) {
    if (!host) return;
    let root = document.getElementById(id);
    if (!root) {
      root = document.createElement("div");
      root.id = id;
      root.innerHTML = introHtml();
    }
    if (after && after.parentElement === host) {
      if (root.previousElementSibling !== after) after.after(root);
      return;
    }
    if (root.parentElement !== host) host.appendChild(root);
  }

  function paint() {
    if (!location.pathname.includes("/playground")) return;
    ensureStyle();
    const empty = document.querySelector(".pg-panel-empty");
    const emptyDescription = empty && empty.querySelector(".pg-panel-empty__description");
    mountIntro(EMPTY_ID, empty, emptyDescription);
    const overview = document.querySelector(".pg-overview-identity");
    const overviewText = overview && overview.querySelector(".pg-overview-identity__text");
    mountIntro(OVERVIEW_ID, overview, overviewText);
  }

  const observer = new MutationObserver(paint);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  paint();
})();
`;
