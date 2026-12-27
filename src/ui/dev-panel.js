// The developer panel: instruments, not controls.
//
// The things you open when something looks wrong rather than when you want the office to
// look different: a way into the event log, and where the code and the docs are.

import { node } from './dom.js';
import { officePath } from '../office/keycard.js';
import { createStrip, section } from './strip.js';
import { recallPanel, rememberPanel } from './panel-state.js';

/** Its element id, which is also what it is remembered under. */
const ID = 'dev-panel';

export function createDevPanel() {
  const { host, body } = createStrip({ id: ID, title: 'Developer', onClose: () => hide() });

  let open = false;

  // --- The way to the event log ---
  //
  // A link rather than a control, and it belongs here because this is the panel you
  // are already in when the room stops making sense. The log answers what the room
  // cannot — whether the events arrived at all, and what was in them — and a page
  // nobody can find is a page nobody uses (see src/debuglog.js).
  const logGroup = section('Events');
  const logLink = node('a', 'dev-btn dev-link', 'Debug log');
  logLink.title = 'Every event arriving in this office, as text';
  const at = officePath(window.location?.pathname ?? '');
  // Outside an office there is no stream to tail, so the row says so rather than
  // offering a link into nothing.
  if (at) logLink.href = `/office/${at.keycard}/debuglog`;
  else { logLink.textContent = 'No office'; logLink.title = 'This page is not inside an office'; }
  logGroup.body.appendChild(logLink);

  // --- Links ---
  //
  // Where this office came from, for the reader who has just found something odd in it.
  // They open in a new tab: following one is a detour from watching a room, not a
  // departure from it, and a live feed you navigated away from has to reconnect.
  const linksGroup = section('Links');
  linksGroup.body.append(
    // The repository is one thing and the documentation is another, and this row used to
    // be both: a `Datasource Clients: Download/Docs` link into a *pinned commit* of one
    // Markdown file. It went stale the moment that file moved, and it sent somebody
    // looking for "how do I connect my agents" into a source tree to read raw Markdown.
    // The docs are served by this very office now, so they are a row of their own.
    linkRow('Repository:', 'GitHub', 'https://github.com/atlassian-labs/roving-office'),
    // The links here that do not leave for the internet: these pages ship with the
    // server, so they are served by whichever office you are looking at. Root-relative
    // and not origin-absolute, because a hosted office and one on a laptop are
    // different origins and only one of them could ever be written down here —
    // and not document-relative either, because an office lives at `/office/<keycard>`
    // and that would look for the docs inside it.
    linkRow('Docs:', [
      { text: 'For everyone', href: '/docs/user/index.html' },
      { text: 'For developers', href: '/docs/developer/index.html' },
      { text: 'Connect an agent', href: '/docs/user/connect-your-agents.html' },
    ]),
  );

  body.append(logGroup.el, linksGroup.el);

  /**
   * A `label: link` line, or several
   * links to one label, divided by a rule.
   *
   * @param {string} label
   * @param {string|{text: string, href: string}[]} links  one link's text (with
   *   `href` after it) or a list of them
   * @param {string} [href]  for the single-link form
   */
  function linkRow(label, links, href) {
    const row = node('div', 'dev-kv');
    const k = node('span', 'dev-k', label);
    row.appendChild(k);

    const list = Array.isArray(links) ? links : [{ text: links, href }];
    for (const [i, link] of list.entries()) {
      if (i > 0) {
        const bar = node('span', 'dev-vsep', '|');
        row.appendChild(bar);
      }
      const a = node('a', 'dev-v dev-vlink', link.text);
      a.href = link.href;
      a.target = '_blank';
      // `noopener` so the new tab cannot reach back through `window.opener`.
      a.rel = 'noopener noreferrer';
      row.appendChild(a);
    }
    return row;
  }

  /** On screen or not, without an opinion about whether that is worth remembering. */
  function apply(next) {
    open = next;
    host.classList.toggle('hidden', !next);
  }

  // Declared rather than only living on the returned object, because the panel's own
  // × needs it too — and a strip built before that object exists cannot reach into it.
  function hide() { apply(false); rememberPanel(ID, false); }
  function show() { apply(true); rememberPanel(ID, true); }

  // Back the way it was left. Applied rather than shown, so opening the office does not
  // write back the arrangement it has just read.
  apply(recallPanel(ID, false));

  return {
    get isOpen() { return open; },
    show,
    hide,
    toggle() { open ? hide() : show(); },
  };
}
