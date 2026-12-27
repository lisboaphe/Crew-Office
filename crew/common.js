// Small shared helpers for the lobby and the in-office overlay. No framework: a DOM
// builder, an API client, toasts, modals, and the browser half of crash reporting.

export const BRAND = 'Crew Office';

/** h('div.card', {onclick}, child, …) — strings become text nodes, never HTML. */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { children.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; } }
    else if (k === 'class') el.className += ` ${v}`;
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export async function api(method, path, body) {
  const res = await fetch(path, {
    method, credentials: 'same-origin',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Crew': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

let toastWrap = null;
export function toast(text, ms = 3500) {
  if (!toastWrap) { toastWrap = h('div.cr.cr-toast-wrap'); document.body.append(toastWrap); }
  const t = h('div.cr-toast', text);
  toastWrap.append(t);
  setTimeout(() => t.remove(), ms);
}

/** A modal dialog. `build(close)` returns its content; resolves when closed. */
export function modal(title, build) {
  return new Promise((resolve) => {
    const close = (v) => { back.remove(); document.removeEventListener('keydown', esc); resolve(v); };
    const esc = (e) => { if (e.key === 'Escape') close(null); };
    const box = h('div.cr-modal', { role: 'dialog', 'aria-label': title }, h('h2', title), build(close));
    const back = h('div.cr.cr-modal-back', { onclick: (e) => { if (e.target === back) close(null); } }, box);
    document.addEventListener('keydown', esc);
    document.body.append(back);
    box.querySelector('input,textarea,select')?.focus();
  });
}

const COLOURS = ['#e07a5f', '#f15bb5', '#9b5de5', '#3d85c6', '#00bbf9', '#2a9d8f', '#81b29a', '#f2cc8f'];

/** A row of colour swatches. Read the choice from the element's `.value`. */
const CHARACTER_SHEET = '/assets/pixel-art/office/established/worker.png';
const CHARACTER_FRAMES = 16; // each person's frames on the sheet
const CHARACTER_NAMES = ['Sam', 'Kai', 'Bea', 'Noor', 'Rue', 'Sage'];

/** A row of characters to choose from, drawn from the office's own sprites. Read `.value`. */
export function characterPicker(initial = 0) {
  const row = h('div.cr-characters', { role: 'radiogroup', 'aria-label': 'Character' });
  row.value = initial;
  const paint = () => { for (const b of row.children) { const on = Number(b.dataset.character) === row.value; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } };
  const sheet = new Image();
  CHARACTER_NAMES.forEach((name, i) => {
    const portrait = h('canvas', { width: 26, height: 44 });
    row.append(h('button', { type: 'button', role: 'radio', title: name, 'aria-label': name, 'data-character': i, onclick: () => { row.value = i; paint(); } }, portrait, h('span', name)));
    sheet.addEventListener('load', () => {
      const g = portrait.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(sheet, i * CHARACTER_FRAMES * 26, 0, 26, 44, 0, 0, 26, 44);
    });
  });
  sheet.src = CHARACTER_SHEET;
  paint();
  return row;
}

export function colourPicker(initial) {
  const row = h('div.cr-swatches', { role: 'radiogroup', 'aria-label': 'Colour' });
  row.value = initial && COLOURS.includes(initial) ? initial : COLOURS[Math.floor(Math.random() * COLOURS.length)];
  const paint = () => { for (const b of row.children) { const on = b.dataset.colour === row.value; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } };
  row.append(...COLOURS.map((c) => h('button', { type: 'button', role: 'radio', 'aria-label': c, 'data-colour': c, style: { background: c }, onclick: () => { row.value = c; paint(); } })));
  paint();
  return row;
}

/**
 * A small “?” that explains something on hover or keyboard focus.
 *
 * The explanation is shown on the page itself, not inside the “?”: panels clip what overflows them,
 * and a “?” near a panel's edge opened its box off screen. It is placed from where the “?” is,
 * below it or else above, and kept inside the window.
 */
/** What each mode is for, shown wherever someone can switch one. */
const MODE_HELP = {
  caveman: ['Caveman mode', [
    'Compresses the conversation: agents write terse messages, and older tool results are trimmed harder before each step.',
    'Good for long chats and for tasks that call many tools, where the history is what costs most.',
    'Code and files are never shortened. An agent that needs an old result again simply asks for it again.',
    'Turn it off when you want fuller, friendlier explanations.',
  ]],
  ponytail: ['Ponytail mode', [
    'Asks agents for the least code and explanation that does the job: the smallest change, no extras, no comments restating the code.',
    'Good for code work where you want small diffs that are quick to review.',
    'Leave it off for new designs or exploratory work, where some extra room helps.',
    'Both modes can be on at once: Caveman trims what is said, Ponytail trims what is made.',
  ]],
  autoRoute: ['Best-agent routing', [
    'When your message names nobody, the one of your agents whose role and skills best fit it answers, as if you had typed it into that agent’s own chat.',
    'In a project chat it chooses among your agents on the project, and falls back to the project lead. Elsewhere it answers only when the message clearly suits someone, so chatting with people starts nothing.',
    'A short, simple question goes to a lighter model when two agents fit equally; bigger work goes to the stronger one.',
    'Turn it off to have only the agents you @name answer (and, in a project, its lead). Set it for a single project on the Working Rules page.',
  ]],
  fallback: ['Fallback agents', [
    'When best-agent routing finds nobody who fits a message, your first fallback takes it instead, ahead of a project’s lead.',
    'Fallbacks go in the order you click them. One that is paused, offline or not on the project is skipped for the next.',
    'A fallback answers anywhere, so with one set a message that names nobody always starts a run. Leave the list empty to keep chatting with people free.',
  ]],
};

/** The "?" for one of the modes. */
export function modeHelp(key) {
  const [title, lines] = MODE_HELP[key];
  return helpTip(title, lines);
}

export function helpTip(title, lines) {
  const tip = h('div.cr.cr-help-tip', { role: 'tooltip' }, h('b', title), h('ol', ...lines.map((l) => h('li', l))));
  const q = h('span.cr-help', { tabIndex: 0, role: 'button', 'aria-label': `Help: ${title}` }, '?');
  let hideTimer = null;
  const show = () => {
    clearTimeout(hideTimer);
    if (!tip.isConnected) document.body.append(tip);
    placeTip(tip, q.getBoundingClientRect());
    tip.classList.add('open');
  };
  // A moment's grace, so the pointer can cross from the “?” onto the box to read or select it.
  const hide = () => { clearTimeout(hideTimer); hideTimer = setTimeout(() => { tip.classList.remove('open'); tip.remove(); }, 120); };
  q.addEventListener('mouseenter', show);
  q.addEventListener('mouseleave', hide);
  q.addEventListener('focus', show);
  q.addEventListener('blur', hide);
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { tip.classList.remove('open'); tip.remove(); } });
  tip.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  tip.addEventListener('mouseleave', hide);
  return q;
}

/** Put a help box next to the “?” at `at`, wholly inside the window. Exported for its test. */
export function placeTip(tip, at, view = { width: window.innerWidth, height: window.innerHeight }) {
  const GAP = 8;
  const MARGIN = 12;
  tip.style.maxWidth = `${Math.max(160, view.width - 2 * MARGIN)}px`;
  const w = tip.offsetWidth || 300;
  const ht = tip.offsetHeight || 0;
  // Its right edge under the “?”'s, as before, then pushed back in from whichever side it crosses.
  const left = Math.min(Math.max(at.right + 6 - w, MARGIN), view.width - MARGIN - w);
  const below = at.bottom + GAP;
  const wanted = below + ht <= view.height - MARGIN || at.top - GAP - ht < MARGIN ? below : at.top - GAP - ht;
  const place = { left: Math.max(MARGIN, left), top: Math.max(MARGIN, Math.min(wanted, view.height - MARGIN - ht)) };
  tip.style.left = `${place.left}px`;
  tip.style.top = `${place.top}px`;
  return place;
}

const ICONS = {
  office: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 10h.01M15 10h.01"/>',
  agents: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.6 3.3-5.5 6.5-5.5s5.8 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.9c1.6.8 2.6 2.4 3 5.1"/>',
  orchestrator: '<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6c5 0 4 6 9 6M7.5 18c5 0 4-6 9-6"/>',
  projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  connections: '<path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5"/>',
  usage: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  workspace: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  ai: '<rect x="5" y="7" width="14" height="12" rx="3"/><path d="M12 7V3M9 12v2M15 12v2M2 12v3M22 12v3"/>',
  multiplayer: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.8M18 14.5c1.9.9 3 2.9 3 5.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  building: '<path d="M4 21V6l8-3 8 3v15M4 21h16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M6 8h0M12 8h0M18 8h0"/>',
  file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
  git: '<circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="9" r="2.4"/><path d="M6 8.4v7.2M18 11.4c0 3-3 3.6-6 4-2 .3-3.6.6-4.6 1.5"/>',
  memory: '<path d="M12 4c-3 0-5 2-5 4.5C5 9 4 10.5 4 12s1 3 3 3.5C7 18 9 20 12 20s5-2 5-4.5c2-.5 3-2 3-3.5s-1-3-3-3.5C17 6 15 4 12 4z"/><path d="M12 4v16M8 11h4M12 14h4"/>',
  door: '<path d="M5 21V4a1 1 0 0 1 1-1h9v18M3 21h16M19 8v13M11 12h.01"/>',
  plugin: '<path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3"/>',
  rules: '<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  logs: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
  graph: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8.5 7h7M7.5 9l8 7.5M6 9.5v5M8.5 17h6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  // The chat app's own chrome (crew/app-shell.js).
  plus: '<path d="M12 5v14M5 12h14"/>',
  hash: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3.5 15h16"/>',
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M14.5 4.5v15"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  collapse: '<path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
};

export function icon(name) {
  const box = h('span.cr-icon', { 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ''}</svg>`;
  return box;
}

/** Deleting an office cannot be undone, so the name has to be typed. Resolves true if it went. */
export function confirmDeleteOffice(room) {
  return modal('Delete this office?', (close) => {
    const name = h('input', { placeholder: room.name, autocomplete: 'off' });
    const err = h('p.error');
    const go = async () => {
      err.textContent = '';
      try {
        await api('POST', `/api/crew/rooms/${room.id}/delete`, { confirm: name.value });
        close(true);
      } catch (e) { err.textContent = e.message; }
    };
    return h('div',
      h('p', 'This permanently deletes the office and everything in it: its projects, tasks, messages, files, Git repositories and agents. Everyone in it is sent back to the lobby. It cannot be undone.'),
      h('p.hint', 'Want to keep a copy? Press Export office under Dashboard → Office first.'),
      h('label', `Type “${room.name}” to confirm`), name, err,
      h('div.actions', h('button.btn', { onclick: () => close(false) }, 'Keep it'), h('button.btn.danger', { onclick: go }, 'Delete office')));
  });
}

let updateCheck = null;

/**
 * The update option, on the computer that hosts and nowhere else. It is always there, and turns
 * into “Update available” once there is one, so finding out never depends on being told.
 */
export function updateNotice() {
  const slot = h('span.cr-update');
  updateCheck ??= api('GET', '/api/crew/update').catch(() => null);
  updateCheck.then((u) => {
    if (!u || (u.available === false && u.enabled === undefined)) return; // Not the hosting computer.
    slot.replaceChildren(u.available
      ? h('button.btn.primary', { onclick: () => updateDialog(u), title: `Build ${u.latest.build} is ready to install` }, 'Update available')
      : h('button.btn.small', { onclick: () => updateDialog(u), title: 'Check GitHub for a newer version' }, h('span.cr-says-less', 'Check for updates'), h('span.cr-says-more', 'Updates')));
  });
  return slot;
}

function updateDialog(first) {
  modal('Update Crew Office', (close) => {
    const body = h('div');
    const err = h('p.error');
    // Each step shows as it happens, so nobody wonders whether pressing the button did anything.
    const install = async (u) => {
      err.textContent = '';
      const view = updateProgress();
      body.replaceChildren(view.el, err);
      view.set('downloading', { text: 'Starting the download…' });
      let watching = true;
      (async () => {
        while (watching) {
          try {
            const p = await api('GET', '/api/crew/update/progress');
            if (!watching) break;
            if (p.stage === 'downloading') view.set('downloading', { pct: p.total ? Math.round((100 * p.received) / p.total) : null, text: p.total ? `${mb(p.received)} of ${mb(p.total)} MB` : `${mb(p.received)} MB so far` });
            else if (p.stage === 'checking') view.set('checking', { pct: 100, text: 'Making sure it is exactly what was published…' });
          } catch { /* the next look will do */ }
          await new Promise((r) => { setTimeout(r, 400); });
        }
      })();
      try {
        await api('POST', '/api/crew/update/install');
        watching = false;
        view.set('installing', { text: 'Installing over this version. The office stops for a moment and everyone in it reconnects when it is back.' });
        waitForUpdate(u.current.build, view, () => body.append(h('div.actions', cancel('Close'))));
      } catch (e) {
        watching = false;
        view.set('failed', { text: 'The update was not installed. You are still on this version.' });
        err.textContent = e.message;
        body.append(h('div.actions', cancel('Close'), h('button.btn.primary', { onclick: () => install(u) }, 'Try again')));
      }
    };
    const check = async () => {
      body.replaceChildren(h('p.hint', 'Asking GitHub…'));
      try { draw(await api('GET', '/api/crew/update?force=1')); } catch (e) { body.replaceChildren(h('p.error', e.message)); }
    };
    const cancel = (label) => h('button.btn', { onclick: () => close() }, label);
    const again = () => h('button.btn', { onclick: check }, 'Check again');
    const draw = (u) => {
      if (!u.enabled) { body.replaceChildren(h('p', u.reason), h('div.actions', cancel('Close'))); return; }
      const have = `You have build ${u.current.build}${u.current.commit ? ` (${String(u.current.commit).slice(0, 7)})` : ''}.`;
      if (u.needsSignIn) {
        body.replaceChildren(h('p', 'This app’s updates come from a private repository, so GitHub needs to know it is you.'),
          h('p.hint', `${have} Sign in once with an account that can see ${u.repo}. It uses the official GitHub CLI, in its own window, and nothing here sees your password.`), err,
          h('div.actions', cancel('Not now'), again(), h('button.btn.primary', { onclick: async () => { err.textContent = ''; try { const r = await api('POST', '/api/crew/update/sign-in'); err.textContent = r.command ? `Run this in a terminal, then press Check again: ${r.command}` : 'A black window opened with a one-time code. Copy the code, press Enter there, and paste it into the GitHub page that opens. Then press Check again. If no window opened, install GitHub CLI from cli.github.com first.'; } catch (e) { err.textContent = e.message; } } }, 'Sign in to GitHub')));
        return;
      }
      if (u.error) { body.replaceChildren(h('p', 'Could not check for updates.'), h('p.hint', u.error), h('div.actions', cancel('Close'), again())); return; }
      if (!u.available) { body.replaceChildren(h('p', u.latest ? 'You are up to date.' : 'No version has been published yet.'), h('p.hint', `${have}${u.latest ? ` The newest published is build ${u.latest.build}.` : ''}`), h('div.actions', cancel('Close'), again())); return; }
      body.replaceChildren(h('p', `Build ${u.latest.build} is ready. ${have}`), ...(u.canInstall
        ? [h('p.hint', 'It downloads from GitHub, is checked against its published checksum, and installs over this one. The office stops for a moment and everyone in it is disconnected until it is back. Your offices, projects and sign-ins are kept. Close any worker window first: it runs from the same folder and would block the update.'),
          err, h('div.actions', cancel('Not now'), h('button.btn.primary', { onclick: () => install(u) }, 'Update now'))]
        : [h('p.hint', u.reason), h('div.actions', cancel('Close'), h('a.btn.primary', { href: u.latest.url, target: '_blank', rel: 'noopener' }, 'Open the download page'))]));
    };
    draw(first);
    check();
    return body;
  });
}

const mb = (n) => (n / 1048576).toFixed(1);

const UPDATE_STEPS = [
  ['downloading', 'Downloading from GitHub'],
  ['checking', 'Checking the download'],
  ['installing', 'Installing'],
  ['restarting', 'Restarting the office'],
  ['done', 'Done'],
];

/** The steps of an update, the one under way marked, with a bar for how far it has got. */
function updateProgress() {
  const steps = h('ol.cr-update-steps', ...UPDATE_STEPS.map(([key, label]) => h('li', { 'data-step': key }, h('span.cr-update-mark', { 'aria-hidden': 'true' }), label)));
  const bar = h('div.cr-progress.cr-update-bar', { role: 'progressbar', 'aria-label': 'Update progress' }, h('div'));
  const note = h('p.hint', { 'aria-live': 'polite' });
  const set = (stage, { pct = null, text = '' } = {}) => {
    const at = UPDATE_STEPS.findIndex(([key]) => key === stage);
    steps.querySelectorAll('li').forEach((li, i) => {
      li.className = stage === 'failed' ? (li.className === 'now' ? 'failed' : li.className) : i < at ? 'done' : i === at ? 'now' : '';
    });
    // No number to show: the bar moves on its own, so it still says something is happening.
    bar.classList.toggle('indeterminate', pct === null && stage !== 'failed');
    bar.firstChild.style.width = pct === null ? '' : `${pct}%`;
    if (pct === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', String(pct));
    bar.hidden = stage === 'failed';
    if (text) note.textContent = text;
  };
  return { el: h('div.cr-update-progress', steps, bar, note), set };
}

/** Waits for the office to come back on a new build, showing it restart, then reloads into it. */
function waitForUpdate(from, view, giveUp) {
  const started = Date.now();
  let wentAway = false;
  const poll = setInterval(async () => {
    let info = null;
    try { info = await api('GET', '/api/crew/host-info'); } catch { /* restarting */ }
    if (!info && !wentAway) {
      wentAway = true;
      view.set('restarting', { text: 'The office is restarting on the new version…' });
    }
    if (info && info.build !== from) {
      clearInterval(poll);
      view.set('done', { pct: 100, text: `Updated to build ${info.build}. Opening it…` });
      setTimeout(() => location.reload(), 1200);
      return;
    }
    if (Date.now() - started > 180_000) {
      clearInterval(poll);
      view.set('failed', { text: info ? 'The update did not install, so you are still on the old build. The reason is in update.log in the Crew Office data folder.' : 'The office has not come back. Start Crew Office from its shortcut.' });
      giveUp?.();
    }
  }, 1500);
}

export function initials(name) {
  return String(name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

// Every AI agent is drawn as the same little mascot, coloured by the AI behind it, so the
// colour says which AI it is and the name beside it says which agent. One family per maker:
// a Claude plan and an Anthropic key are both Claude.
const AI_FAMILIES = [
  [/^(claude|anthropic)/, 'Claude', '#d97757'],
  [/^(chatgpt|codex|openai)/, 'ChatGPT', '#10a37f'],
  [/^gemini/, 'Gemini', '#4285f4'],
  [/^mistral/, 'Mistral', '#f2b705'],
  [/^(local|ollama)/, 'Local model', '#38bdf8'],
  [/^kiro/, 'Kiro', '#8b5cf6'],
  [/^nvidia/, 'NVIDIA', '#76b900'],
  [/^zai/, 'Z.ai', '#2dd4bf'],
  [/^cloudflare/, 'Cloudflare', '#f472b6'],
  [/^opencode/, 'OpenCode', '#e2e8f0'],
  [/^scripted/, 'Scripted', '#8d99ae'],
];

/** Which AI a provider key belongs to: `{ label, color }`, or null for one this page does not know. */
export function aiFamily(provider) {
  const hit = provider ? AI_FAMILIES.find(([re]) => re.test(provider)) : null;
  return hit ? { label: hit[1], color: hit[2] } : null;
}

/**
 * A colour for an AI this page has no entry for, made from its name: every agent on the same new
 * AI gets the same orb with nobody choosing one. Bright enough for the white eyes either way.
 */
export function autoColor(key) {
  let seed = 7;
  for (const c of String(key ?? '')) seed = (seed * 33 + c.charCodeAt(0)) % 360;
  const l = 0.52, sat = 0.62, a = sat * Math.min(l, 1 - l);
  const ch = (n) => { const k = (n + seed / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${ch(0)}${ch(8)}${ch(4)}`;
}

/** An agent's orb colour: the one its owner picked, else its AI's, else one made for a new AI. */
export const mascotColor = (agent) => agent?.mascotColor || aiFamily(agent?.provider)?.color || autoColor(agent?.provider);

/**
 * The mascot: a flat orb with two eyes that blink now and then and glance about. Only the orb takes the
 * colour. The page redraws often and every redraw makes a new orb, so the blink is timed from
 * the clock (a negative delay) rather than from when this one was made: an orb keeps its rhythm
 * across redraws, and the name staggers the rhythm so a list does not blink in unison. The glance
 * runs on its own, longer period, so the two do not fall into step.
 */
const BLINK_S = 6;
const LOOK_S = 11;
export function mascot(color, name = '') {
  const fill = /^#[0-9a-f]{3,8}$/i.test(color ?? '') ? color : '#8d99ae';
  let seed = 0;
  for (const c of String(name)) seed = (seed * 31 + c.charCodeAt(0)) % 997;
  const now = Date.now() / 1000;
  const delay = (period) => `-${((now + seed) % period).toFixed(2)}s`;
  const box = h('span.cr-mascot', { 'aria-hidden': 'true', style: { '--cr-blink-delay': delay(BLINK_S), '--cr-look-delay': delay(LOOK_S) } });
  box.innerHTML = `<svg viewBox="0 0 32 32" width="100%" height="100%">
<circle cx="16" cy="16" r="15" fill="${fill}"/>
<g class="cr-mascot-look"><g class="cr-mascot-eyes" fill="#fff"><rect x="10.2" y="11.5" width="3.6" height="7.5" rx="1.8"/><rect x="18.2" y="11.5" width="3.6" height="7.5" rx="1.8"/></g></g>
</svg>`;
  return box;
}

/**
 * A person's avatar is their initials on their colour. An AI agent's is the mascot, in the
 * colour of its AI when `provider` is given, else in the agent's own colour.
 */
export function avatar(name, color, { ai = false, online = false, title, provider, agent } = {}) {
  if (ai) {
    const who = agent ?? { provider };
    const fam = aiFamily(who.provider);
    return h('span.avatar.ai.mascot', { title: title ?? (fam ? `${name} · ${fam.label}` : name) }, mascot(who.provider || who.mascotColor ? mascotColor(who) : color, name), online ? h('span.on') : null);
  }
  return h('span.avatar', { style: { background: color || '#8d99ae' }, title: title ?? name }, initials(name), online ? h('span.on') : null);
}

export function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString();
}

export const money = (usd) => `$${Number(usd || 0).toFixed(usd < 1 ? 4 : 2)}`;

/** Errors in the page become crash logs on the host, rate-limited there. */
export function reportErrors(context) {
  const send = (message, stack) => {
    fetch('/api/crew/client-error', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Crew': '1' }, body: JSON.stringify({ context, message, stack, url: location.pathname }) }).catch(() => {});
  };
  window.addEventListener('error', (e) => send(e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => send(String(e.reason?.message ?? e.reason), e.reason?.stack));
}

