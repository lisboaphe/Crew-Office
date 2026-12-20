// The office as a chat app: projects, channels and agents on the left, the conversation in the
// middle, the dashboard and the menus on the right. overlay.js owns the state and the chat itself;
// this draws the two sides around it from that state, and is redrawn on every change.
//
// Nothing here is a second way of doing anything. Every menu entry opens an existing dashboard tab,
// and every list row opens the same channel, project or agent panel the rest of the office does.

import { h, icon, avatar, ago, money, api, toast, modeHelp } from './common.js';

/** Tabs that need more room than a side panel: they open the right side wide. */
const WIDE = new Set(['board', 'playbooks', 'runs', 'graph', 'git', 'files', 'shots', 'connections', 'usage', 'costs', 'security', 'memory', 'agents', 'crew', 'deliverables', 'rules', 'feed']);

/**
 * @param ctx  what the shell needs from the office: { S, ui, render, NAV, navKeyFor, activityOf,
 *             healthLight, channelLabel, openChannel, openTab, closeTab, openAgent, chatWithAgent,
 *             newProject, newChannel, invite, profile, tour, stopButton, connectionPill, updateNotice }
 */
/** replaceChildren that skips null and false, as h() does, rather than printing them. */
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));

export function createShell(ctx) {
  const { S, ui } = ctx;
  const left = h('aside.cr-left', { 'aria-label': 'Projects and chats' });
  const right = h('aside.cr-right', { 'aria-label': 'Dashboard and menus' });
  const rightHead = h('header.cr-right-head');
  const overview = h('div.cr-right-view.cr-overview');
  const menu = h('div.cr-right-view.cr-menu');
  const rightFoot = h('footer.cr-right-foot');
  const scrim = h('div.cr-scrim', { onclick: () => showPanel(null) });
  ui.rightView ??= 'overview';

  /** On a narrow window each side is a drawer over the chat, and only one is out at a time. */
  function showPanel(which) {
    app.classList.toggle('show-left', which === 'left');
    app.classList.toggle('show-right', which === 'right');
  }
  const app = h('div.cr-app', left, ui.side, right, scrim);
  right.append(rightHead, h('div.cr-right-body', overview, menu, ui.dash), rightFoot);

  // --- left ---------------------------------------------------------------------------------

  const filter = () => (ui.filter ?? '').trim().toLowerCase();
  const matches = (name) => !filter() || String(name).toLowerCase().includes(filter());
  const unreadOf = (id) => ui.unread?.get(id) ?? 0;
  const count = (n) => (n ? h('span.cr-side-count', n > 99 ? '99+' : String(n)) : null);

  function section(key, title, action, rows) {
    const closed = ui.folded?.has(key);
    return h('section.cr-side-section', { class: closed ? 'folded' : '' },
      h('div.cr-side-title',
        h('button.cr-side-fold', { 'aria-expanded': String(!closed), onclick: () => { (ui.folded ??= new Set())[closed ? 'delete' : 'add'](key); ctx.render(); } }, icon('chevron'), h('span', title)),
        action),
      closed ? null : h('div.cr-side-rows', ...(rows.length ? rows : [h('p.cr-side-empty', filter() ? 'Nothing matches.' : 'None yet.')])));
  }

  function projectRow(p) {
    const on = ui.channelId === p.channelId;
    const pct = p.progress.total ? Math.round((100 * p.progress.done) / p.progress.total) : 0;
    const status = p.status === 'completed' ? 'ok' : ['in_progress', 'planning', 'running'].includes(p.status) ? 'live' : p.status === 'draft' ? 'draft' : '';
    const sub = (key, label, ic) => h('button.cr-side-sub', { class: ui.rightView === 'tab' && ui.tab === key && ui.projectId === p.id ? 'on' : '', onclick: () => { ui.projectId = p.id; ui.git = null; ctx.openTab(key); } }, icon(ic), label);
    return h('div.cr-proj', { class: on ? 'open' : '' },
      h('button.cr-side-row', { class: on ? 'on' : '', title: p.goal ?? p.name, onclick: () => { ui.projectId = p.id; ctx.openChannel(p.channelId); } },
        h('span.cr-proj-mark', { class: status, style: { '--pct': `${pct}%` } }),
        h('span.cr-side-name', p.name),
        count(unreadOf(p.channelId)) ?? h('span.cr-side-meta', p.progress.total ? `${p.progress.done}/${p.progress.total}` : '')),
      on ? h('div.cr-proj-subs', sub('board', 'Task board', 'board'), sub('deliverables', 'Files', 'file'), sub('git', 'Git', 'git')) : null);
  }

  function channelRow(c) {
    const on = ui.channelId === c.id;
    return h('button.cr-side-row', { class: on ? 'on' : '', onclick: () => ctx.openChannel(c.id) },
      icon('hash'), h('span.cr-side-name', ctx.channelLabel(c).replace(/^#/, '')), count(unreadOf(c.id)));
  }

  function agentRow(a) {
    const live = ctx.activityOf(a);
    const dm = S.channels.find((c) => c.kind === 'dm' && c.dmAgentId === a.id);
    const on = dm && ui.channelId === dm.id;
    const busy = live.verb !== 'Idle';
    return h('div.cr-agent-row', { class: on ? 'on' : '' },
      h('button.cr-side-row.tall', {
        title: a.ownerId === S.me.id ? `Chat with ${a.name}` : `${a.name}, ${a.ownerName}’s agent`,
        onclick: () => (a.ownerId === S.me.id ? ctx.chatWithAgent(a) : ctx.openAgent(a.id)),
      },
      avatar(a.name, a.color, { provider: a.provider, ai: true, online: a.available }),
      h('span.cr-side-two',
        h('span.cr-side-name', a.name, ' ', ctx.healthLight(a)),
        h('span.cr-side-live', { class: busy ? 'busy' : '' }, busy ? h('span.cr-live-dot') : null, `${live.verb}${live.target ? ` · ${live.target}` : ''}`)),
      count(dm ? unreadOf(dm.id) : 0)),
      h('button.cr-side-more', { onclick: () => ctx.openAgent(a.id), title: `Open ${a.name}’s panel`, 'aria-label': `Open ${a.name}’s panel` }, icon('sliders')));
  }

  function drawLeft() {
    const scroll = left.querySelector('.cr-side-scroll')?.scrollTop ?? 0;
    const search = left.querySelector('.cr-side-search input');
    const searching = search && document.activeElement === search;
    const canCreate = S.room.myRole !== 'guest';
    const projects = S.projects.filter((p) => matches(p.name));
    const channels = S.channels.filter((c) => c.kind !== 'dm' && c.kind !== 'project' && matches(ctx.channelLabel(c)));
    const agents = [...S.agents].sort((a, b) => (b.ownerId === S.me.id) - (a.ownerId === S.me.id) || a.name.localeCompare(b.name)).filter((a) => matches(a.name));
    const mine = S.members.find((m) => m.userId === S.me.id);
    const online = S.members.filter((m) => m.online && m.userId !== S.me.id);
    const input = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search projects, channels and agents', value: ui.filter ?? '', oninput: (e) => { ui.filter = e.target.value; ctx.render(); } });
    fill(left,
      h('div.cr-side-top',
        h('button.cr-office', { onclick: () => ctx.openTab('room'), title: 'This office' },
          h('span.cr-logo', { 'aria-hidden': 'true' }, S.room.name.slice(0, 1).toUpperCase()),
          h('span.cr-side-two', h('b', S.room.name), h('span.cr-side-live', S.room.status !== 'open' ? 'Stopped' : `${S.members.filter((m) => m.online).length} online · ${S.room.code}`))),
        h('button.cr-ghost.cr-only-narrow', { onclick: () => showPanel(null), 'aria-label': 'Close' }, icon('close'))),
      canCreate ? h('button.cr-new', { onclick: ctx.newProject }, icon('plus'), 'New project') : null,
      h('div.cr-side-search', icon('search'), input),
      h('nav.cr-side-scroll',
        section('projects', 'Projects', null, projects.map(projectRow)),
        section('channels', 'Channels', canCreate ? h('button.cr-ghost.small', { onclick: ctx.newChannel, title: 'New channel', 'aria-label': 'New channel' }, icon('plus')) : null, channels.map(channelRow)),
        section('agents', 'Agents', h('button.cr-ghost.small', { onclick: () => ctx.openTab('crew'), title: 'Add an agent', 'aria-label': 'Add an agent' }, icon('plus')), agents.map(agentRow))),
      h('div.cr-side-foot',
        h('button.cr-me-row', { onclick: ctx.profile, title: 'Your profile' }, avatar(S.me.displayName, S.me.color, { online: true }), h('span.cr-side-two', h('b', S.me.displayName), h('span.cr-side-live', mine?.role ?? S.room.myRole))),
        online.length ? h('div.cr-online', { title: online.map((m) => m.displayName).join(', ') }, ...online.slice(0, 4).map((m) => avatar(m.displayName, m.color, { online: true }))) : null,
        h('button.cr-ghost', { onclick: () => ctx.openTab('prefs'), title: 'Preferences', 'aria-label': 'Preferences' }, icon('settings'))));
    left.querySelector('.cr-side-scroll').scrollTop = scroll;
    if (searching) { const s = left.querySelector('.cr-side-search input'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  }

  // --- right --------------------------------------------------------------------------------

  const pendingApprovals = () => S.approvals.filter((a) => a.status === 'pending' && a.approverId === S.me.id).length;

  function drawRightHead() {
    const unread = S.notifications.filter((n) => !n.read).length;
    const pending = pendingApprovals();
    const seg = (key, label, ic) => h('button', { role: 'tab', 'aria-selected': String(ui.rightView === key || (key === 'menu' && ui.rightView === 'tab')), class: ui.rightView === key || (key === 'menu' && ui.rightView === 'tab') ? 'on' : '', onclick: () => { ctx.closeTab(); ui.rightView = key; ctx.render(); } }, icon(ic), label);
    fill(rightHead,
      h('div.cr-seg', { role: 'tablist' }, seg('overview', 'Dashboard', 'home'), seg('menu', 'Menu', 'menu')),
      h('span.grow'),
      h('button.cr-ghost', { class: pending ? 'alert' : '', onclick: () => ctx.openTab('approvals'), title: 'Approvals', 'aria-label': pending ? `Approvals, ${pending} waiting` : 'Approvals' }, icon('check'), pending ? h('span.cr-dot-count', pending) : null),
      h('button.cr-ghost', { class: unread ? 'alert' : '', onclick: () => ctx.openTab('notifications'), title: 'Notifications', 'aria-label': unread ? `Notifications, ${unread} unread` : 'Notifications' }, icon('bell'), unread ? h('span.cr-dot-count', unread > 99 ? '99+' : unread) : null),
      ui.rightView === 'tab' ? h('button.cr-ghost.cr-only-wide', { onclick: () => { ui.rightWide = !app.classList.contains('wide'); ctx.render(); }, title: app.classList.contains('wide') ? 'Narrower' : 'Wider', 'aria-label': app.classList.contains('wide') ? 'Make the panel narrower' : 'Make the panel wider' }, icon(app.classList.contains('wide') ? 'collapse' : 'expand')) : null,
      h('button.cr-ghost.cr-only-narrow', { onclick: () => showPanel(null), 'aria-label': 'Close' }, icon('close')));
  }

  function stat(label, value, sub, onclick, tone = '') {
    return h('button.cr-stat-card', { class: tone, onclick }, h('span.cr-stat-label', label), h('b', String(value)), sub ? h('span.cr-stat-sub', sub) : null);
  }

  /**
   * Caveman and Ponytail for this player's own agents, at team level. Saving a level replaces it
   * whole, so the rules already set at team level go back with the one that changed. A project,
   * agent or task can still override them on the Working Rules page.
   */
  // The player's own team-level rules: the mode switches and the fallback list both live there,
  // and a save replaces the whole level, so each one merges in what is already set.
  const rulesBase = () => `/api/crew/rooms/${S.room.id}/rules`;
  function loadModes() {
    if (ui.modes || ui.modesLoading) return;
    ui.modesLoading = true;
    api('GET', `${rulesBase()}?ownerId=${S.me.id}`).then((r) => { ui.modes = r.effective; ctx.render(); }).catch(() => {}).finally(() => { ui.modesLoading = false; });
  }
  const saveTeam = (patch) => {
    const team = Object.fromEntries(Object.entries(ui.modes).filter(([, r]) => r.source === 'team').map(([k, r]) => [k, r.value]));
    return api('PUT', `${rulesBase()}/team/${S.me.id}`, { rules: { ...team, ...patch } });
  };

  function fallbackPicker() {
    loadModes();
    const mine = S.agents.filter((a) => a.ownerId === S.me.id);
    const list = String(ui.modes?.fallbackAgents?.value ?? '').split(',').filter((id) => mine.some((a) => a.id === id));
    const toggle = async (id) => {
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      try {
        await saveTeam({ fallbackAgents: next.join(',') });
        ui.modes = { ...ui.modes, fallbackAgents: { ...ui.modes.fallbackAgents, value: next.join(','), source: 'team' } };
        ctx.render();
      } catch (e) { toast(e.message, 6000); }
    };
    return h('section.cr-menu-group.cr-fallbacks',
      h('h3.cr-right-h', icon('agents'), 'Fallback agents', modeHelp('fallback')),
      !mine.length ? h('p.cr-quiet', 'Add an agent first.')
        : !ui.modes ? h('p.cr-quiet', 'Loading…')
          : h('div', ...mine.map((a) => {
            const n = list.indexOf(a.id) + 1;
            return h('button.cr-menu-item', { class: n ? 'on' : '', onclick: () => toggle(a.id), title: n ? `Fallback ${n}: click to remove` : 'Click to add as a fallback', 'aria-pressed': n ? 'true' : 'false' },
              avatar(a.name, a.color, { ai: true, provider: a.provider, online: a.available }), h('span.grow', a.name, h('span.muted', ` ${a.role ?? ''}`)),
              n ? h('span.cr-dot-count', String(n)) : h('span.cr-menu-caret', icon('plus')));
          })),
      h('p.cr-quiet', list.length ? 'Takes a message nobody fits, first available first.' : 'None: a project\'s lead takes a message nobody fits.'));
  }

  function modeSwitches() {
    loadModes();
    const flip = async (key, on, box) => {
      try {
        await saveTeam({ [key]: on });
        toast(`${{ caveman: 'Caveman', ponytail: 'Ponytail', autoRoute: 'Best-agent routing' }[key]} is ${on ? 'on' : 'off'} for your agents`);
      } catch (e) { box.checked = !on; toast(e.message, 6000); }
    };
    const row = (key, label, sub) => {
      const r = ui.modes?.[key];
      const box = h('input', { type: 'checkbox', checked: Boolean(r?.value), disabled: !r, 'aria-label': label });
      box.addEventListener('change', () => flip(key, box.checked, box));
      const overridden = r && !['team', 'office', 'default'].includes(r.source);
      return h('div.cr-mode', h('label.cr-switch', box, h('span.cr-switch-track')),
        h('span.cr-side-two.grow', h('b', label), h('span.cr-side-live', overridden ? `${sub} · set per ${r.source}` : sub)), modeHelp(key));
    };
    return h('div.cr-modes',
      row('caveman', 'Caveman', 'Terse talk, trimmed history'),
      row('ponytail', 'Ponytail', 'Least code and explanation'),
      row('autoRoute', 'Best-agent routing', 'Unnamed messages go to the best fit'));
  }

  function drawOverview() {
    const working = S.agents.filter((a) => ctx.activityOf(a).verb !== 'Idle' && a.available);
    const openTasks = S.tasks.filter((t) => !['completed', 'cancelled', 'failed'].includes(t.status));
    const running = S.projects.filter((p) => p.status !== 'completed' && p.status !== 'draft');
    const pending = pendingApprovals();
    const spent = S.projects.reduce((sum, p) => sum + (p.cost?.c ?? 0), 0);
    const feed = S.feed.slice(-6).reverse();
    fill(overview,
      h('div.cr-stats',
        stat('Agents working', `${working.length}/${S.agents.length}`, S.agents.length ? `${S.agents.filter((a) => a.available).length} online` : 'Add one to start', () => ctx.openTab('agents')),
        stat('Open tasks', openTasks.length, `${S.tasks.filter((t) => t.status === 'completed').length} done`, () => ctx.openTab('board')),
        stat('Approvals', pending, pending ? 'Waiting for you' : 'Nothing waiting', () => ctx.openTab('approvals'), pending ? 'warn' : ''),
        stat('Spent', money(spent), `${running.length} active project${running.length === 1 ? '' : 's'}`, () => ctx.openTab('costs'))),
      h('h3.cr-right-h', 'How your agents work'),
      modeSwitches(),
      h('h3.cr-right-h', 'Working now'),
      working.length ? h('div.cr-now', ...working.map((a) => {
        const live = ctx.activityOf(a);
        return h('button.cr-now-row', { onclick: () => ctx.openAgent(a.id) }, avatar(a.name, a.color, { provider: a.provider, ai: true, online: true }), h('span.cr-side-two', h('b', a.name), h('span.cr-side-live.busy', h('span.cr-live-dot'), `${live.verb}${live.target ? ` · ${live.target}` : ''}`)));
      })) : h('p.cr-quiet', S.agents.length ? 'Nobody is working right now. Give a project a goal and press Start.' : 'No agents yet. Add one under Menu → Agents.'),
      h('h3.cr-right-h', 'Projects'),
      S.projects.length ? h('div.cr-now', ...S.projects.slice(0, 6).map((p) => {
        const pct = p.progress.total ? Math.round((100 * p.progress.done) / p.progress.total) : 0;
        return h('button.cr-proj-card', { onclick: () => { ui.projectId = p.id; ctx.openChannel(p.channelId); } },
          h('div.row', h('b.grow', p.name), h('span.cr-side-meta', p.status.replace(/_/g, ' '))),
          h('div.cr-progress', h('div', { style: { width: `${pct}%` } })),
          h('span.cr-side-live', `${p.progress.done}/${p.progress.total} tasks · ${money(p.cost?.c)}`));
      })) : h('p.cr-quiet', 'No projects yet.'),
      h('h3.cr-right-h', 'Recent activity'),
      feed.length ? h('div.cr-feed', ...feed.map((m) => h('div.cr-feed-row', avatar(m.senderName, m.senderColor, { ai: true, provider: S.agents.find((x) => x.id === m.senderId)?.provider }), h('div.grow', h('div.cr-feed-meta', h('b', m.senderName), h('span', ago(m.createdAt))), h('div.cr-feed-text', m.body.length > 140 ? `${m.body.slice(0, 137)}…` : m.body))))) : h('p.cr-quiet', 'Messages from agents show up here as they work.'),
      h('div.cr-quick',
        S.room.myRole !== 'guest' ? h('button.btn', { onclick: ctx.newProject }, icon('plus'), 'New project') : null,
        ['owner', 'admin'].includes(S.room.myRole) ? h('button.btn', { onclick: ctx.invite }, icon('multiplayer'), 'Invite') : null,
        h('button.btn', { onclick: ctx.tour }, '?', ' How it works')));
  }

  function drawMenu() {
    const badge = (key) => (key === 'approvals' ? pendingApprovals() : 0);
    const here = ui.rightView === 'tab' ? ctx.navKeyFor(ui.tab) : null;
    fill(menu, fallbackPicker(), ...ctx.NAV.map((g) => h('section.cr-menu-group',
      h('h3.cr-right-h', icon(g.icon), g.label),
      ...g.items.map((it) => h('button.cr-menu-item', { class: here === it.key ? 'on' : '', onclick: () => ctx.openTab(it.key), title: it.hint ?? it.label },
        icon(it.icon), h('span.grow', it.label), badge(it.key) ? h('span.cr-dot-count', badge(it.key)) : h('span.cr-menu-caret', icon('chevron')))))));
  }

  function draw() {
    const tabOpen = ui.rightView === 'tab' && !ui.dash.classList.contains('hidden');
    if (!tabOpen && ui.rightView === 'tab') ui.rightView = 'menu';
    app.classList.toggle('wide', tabOpen && (ui.rightWide ?? WIDE.has(ui.tab)));
    app.classList.toggle('right-closed', Boolean(ui.rightClosed));
    drawLeft();
    drawRightHead();
    overview.hidden = ui.rightView !== 'overview';
    menu.hidden = ui.rightView !== 'menu';
    if (ui.rightView === 'overview') drawOverview();
    if (ui.rightView === 'menu') drawMenu();
    fill(rightFoot, ctx.connectionPill(), h('span.grow'), ctx.updateNotice(), ctx.stopButton());
  }

  return {
    el: app,
    draw,
    showPanel,
    /** A tab of the dashboard is about to open: choose the width it wants, unless the person chose. */
    tabOpened: () => { ui.rightView = 'tab'; ui.rightWide = null; ui.rightClosed = false; },
  };
}
