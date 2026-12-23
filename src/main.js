import {
  keycard, loadOffice, officeInfo, watchOffice, claimLocalEndpoint,
  listScenes, getScene, initialSceneId, rememberActive,
  addScene, setSceneSources, removeScene, renameScene,
  isOwner, tryPasscode, setPasscode, closeOffice,
} from './office/office.js';
import { openNewOffice } from './office/new-office.js';
import { OfficeState } from './agents/office-state.js';
import { createFeeds } from './data/feeds.js';
import { createOffice2D } from './office2d/view.js';
import { startHostApi } from './host.js';
import { createOverlay } from './ui/overlay.js';
import { createSceneSwitcher } from './ui/switcher.js';
import { createKeycardChip } from './ui/keycard-chip.js';
import { createKeycardDialog } from './ui/keycard-dialog.js';
import { askForPasscode } from './ui/passcode-prompt.js';
import { createSourcePicker } from './ui/source-picker.js';
import { createSourceBadge } from './ui/source-badge.js';
import { createShortcutsPanel, press, register, registerGesture } from './ui/shortcuts.js';
import { createWelcomeHint } from './ui/welcome-hint.js';
import { createDevPanel } from './ui/dev-panel.js';
import { recallPanel, rememberPanel } from './ui/panel-state.js';
import { officePath } from './office/keycard.js';

// The canvas the office is drawn on, and the one above it that takes the pointer.
const canvas = document.getElementById('scene');
const loading = document.getElementById('loading');
const office2d = createOffice2D(document.getElementById('office-2d'), canvas);

let selectedId = null;

/**
 * The live world: the scene on screen, who is in it (src/agents/office-state.js) and the
 * feeds filling it. Everything in here is replaced on a switch of scene; `null` only
 * before the first build.
 * @type {?{project: object, manager: OfficeState, feeds: object}}
 */
let world = null;

/**
 * The source badge and the picker, declared here rather than where they are built: the
 * very first world is constructed *before* the UI exists, and its feeds report their
 * state synchronously as they are created. Referencing a `const` from that callback
 * would hit the temporal dead zone and take down boot.
 * @type {?object}
 */
let badge = null;
/** @type {?object} */
let sourcePicker = null;

/** Feed status lands on the badge — which may not exist yet at first build. */
const onFeedStatus = (summary, states) => badge?.setStatus(summary, states);

/** Fill a scene with its people and start its feeds. */
function makeWorld(sceneId) {
  const project = getScene(sceneId) ?? listScenes()[0];
  const manager = new OfficeState();
  const feeds = createFeeds(project.sources, { project, manager, onStatus: onFeedStatus });
  feeds.start((ev, def) => manager.handleEvent(ev, def));
  return { project, manager, feeds };
}

/** Leave the scene on screen for another one. */
function activateScene(sceneId) {
  world?.feeds?.stop();
  world = makeWorld(sceneId);
  overlay.attach(world.manager);
  // The new world brings its own source, which may not support the same pokes.
  syncSourceShortcuts();
  switcher.setActive(world.project);
  paintBadge();
  rememberActive(world.project.id);

  // A scene with no feeds has nothing to show and nothing to wait for, so ask
  // straight away rather than leaving an empty room with no explanation.
  if (!world.feeds.defs.length) openPicker();
  return world.project;
}

/**
 * Point the badge at the active scene's sources: the feeds rather than the scene record,
 * because the record holds ids, some of which may no longer exist.
 */
function paintBadge() {
  const feeds = world?.feeds;
  badge.setSources(feeds?.defs ?? [], { clickable: true });
  badge.setStatus(feeds?.summary ?? { state: 'idle' }, feeds?.states ?? []);
}

/**
 * Ask which sources should fill the active scene. The choice is stored with the scene,
 * so anyone else holding the keycard finds the room fed the same way.
 */
function openPicker() {
  const scene = world?.project;
  if (!scene) return;

  sourcePicker.show({
    current: scene.sources,
    testDataPinned: scene.record?.testDataPinned ?? false,
    // The demo office is shared and authored, so the live sources are shown but not
    // offered, and the note says where they can be had instead.
    locked: reserved,
    onOpenOwnOffice: () => leaveForOwnOffice(),
    onPick: async (sourceIds, { testDataPinned } = {}) => {
      const updated = await setSceneSources(scene.id, sourceIds, { testDataPinned });
      switcher.setScenes(listScenes());
      applySources(sourceIds, updated);
    },
  });
}

/**
 * Point the room at a new set of sources without replacing it: the feeds that went are
 * stopped and their people shown out, and the ones that arrived start.
 *
 * @param {string[]} sourceIds
 * @param {?object} [updated]  the scene record the office now holds, if it changed
 */
function applySources(sourceIds, updated = null) {
  if (!world) return;
  if (updated) world.project = updated;

  const { removed } = world.feeds.sync(sourceIds, { project: world.project });
  world.manager.showOut(removed);

  syncSourceShortcuts();
  switcher.setActive(world.project);
  paintBadge();

  if (!world.feeds.defs.length) openPicker();
}

/** "New scene", filled with test agents. */
async function createScene() {
  const scene = await addScene();
  if (!scene) return;
  switcher.setScenes(listScenes());
  activateScene(scene.id);
}

/**
 * Leave the demo office for one of your own. A failure opens Your offices, where the
 * retry button and the keycard field are.
 */
async function leaveForOwnOffice() {
  try {
    await openNewOffice();
  } catch (err) {
    console.warn(`[office] could not cut a keycard: ${err.message}`);
    window.location.href = '/offices?create-failed=1';
  }
}

/** Delete a scene, walking into the next one first if it is the one on screen. */
async function deleteScene(id) {
  const list = listScenes();
  const at = list.findIndex((s) => s.id === id);
  const successor = list[at + 1] ?? list[at - 1] ?? null;
  const standingHere = world?.project?.id === id;

  if (standingHere && successor) activateScene(successor.id);

  const result = await removeScene(id);
  switcher.setScenes(listScenes());
  if (!result.ok) {
    // The last scene cannot go, so put us back where we were.
    if (standingHere && successor) activateScene(id);
    console.warn(`[office] scene not deleted: ${result.reason}`);
  }
}

/** Name a scene, or clear the name and let its feeds name it again. */
async function nameScene(id, name) {
  const updated = await renameScene(id, name);
  if (!updated) return;
  if (world?.project?.id === id) world.project = updated;
  switcher.setScenes(listScenes());
  switcher.setActive(world?.project);
}

// --- The office ----------------------------------------------------------

// Everything below needs this office's scenes, and they live on the server: the keycard
// in the URL is the whole address. A locked office asks for its passcode first.
const office = await loadOffice({
  onLocked: () => {
    loading.textContent = '';
    return askForPasscode({ keycard, submit: (typed) => tryPasscode(typed) });
  },
});
if (!office) throw new Error('no office to open');   // loadOffice() has redirected

/**
 * Whether this is the reserved demo office (`TEST-0000`), as the server says. None of it
 * is a stranger's to change, so the controls that would repoint it offer an office of
 * their own instead.
 */
const reserved = Boolean(office.reserved);

const startId = initialSceneId();
world = makeWorld(startId);

const overlay = createOverlay(world.manager, {
  onSelect: (id) => selectionChanged(id),
});

badge = createSourceBadge({ onClick: () => openPicker() });
sourcePicker = createSourcePicker();

const switcher = createSceneSwitcher({
  scenes: listScenes(),
  initialId: startId,
  onChange: (id) => activateScene(id),
  // In the demo office the row is a way out rather than a way to add: see `reserved`.
  onCreate: () => (reserved ? leaveForOwnOffice() : createScene()),
  ...(reserved
    ? {
      createLabel: 'Open your own office',
      createNote: 'A fresh keycard, and rooms you can point at your own agents',
    }
    : {}),
  onDelete: reserved ? undefined : deleteScene,
  onRename: reserved ? undefined : nameScene,
});

/**
 * The office itself, behind the keycard: the link, the headcount, the passcode and the
 * way to close the room. Closing goes to reception (`/offices`), not to `/`, which is
 * the demo office.
 */
const keycardDialog = createKeycardDialog({
  keycard,
  isOwner,
  onPasscode: async (passcode) => {
    const result = await setPasscode(passcode);
    if (result.ok) keycardChip.setOffice(officeInfo());
    return result;
  },
  onClose: async () => {
    const result = await closeOffice();
    if (result.ok) window.location.href = '/offices?closed=1';
    return result;
  },
  // `openNewOffice` is the one mint path, shared with reception, and it keeps the new
  // office's write token. A failure is reported in the dialog rather than by navigating.
  onOpenAnother: async () => {
    try {
      await openNewOffice();
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: `Could not open an office: ${err.message}` };
    }
  },
});

const keycardChip = createKeycardChip({
  keycard,
  onOpen: () => keycardDialog.show(officeInfo()),
});
keycardChip.setOffice(office);

// Hold the presence stream open so the office is not reaped while someone is watching
// it, and take the local adapter feed if any scene here wants live agents.
watchOffice({
  onOffice: (info) => {
    keycardChip.setOffice(info);
    keycardDialog.setOffice(info);
  },
  onLost: () => officeLost(),
});
claimLocalEndpoint().then(() => keycardChip.setOffice(officeInfo()));

/**
 * The office was deleted while we were in it. Reloading would silently make a new empty
 * office at the same keycard, so it says what happened and leaves the choice.
 */
let lost = false;
function officeLost() {
  if (lost) return;
  lost = true;
  loading.textContent = 'This office was deleted — nobody was watching it, and no agents arrived. ';
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'loading-action';
  again.textContent = 'Open it again';
  again.addEventListener('click', () => window.location.reload());
  loading.appendChild(again);
  loading.classList.remove('done');
}

// The first world was built before the badge existed, so its feeds reported into nothing.
paintBadge();
// A freshly minted keycard opens setup once. Remove only the setup flag so a refresh or
// shared link opens the office normally.
const entryUrl = new URL(window.location.href);
const setupSources = entryUrl.searchParams.get('setup') === 'sources';
if (setupSources) {
  entryUrl.searchParams.delete('setup');
  window.history.replaceState(window.history.state, '', entryUrl);
}
if ((!reserved && setupSources) || !world.feeds.defs.length) openPicker();

// --- Shortcuts and the panels ----------------------------------------------

const shortcutsPanel = createShortcutsPanel();
const devPanel = createDevPanel();

// After the developer panel, which decides in its constructor whether it is on screen:
// the hint declines to appear over a panel.
if (reserved) createWelcomeHint();

register({
  id: 'zoom-in',
  keys: ['+'],
  label: 'Zoom in on a room',
  group: 'Scene',
  order: 4,
  onPress: () => office2d.zoomIn(),
});
register({
  id: 'zoom-out',
  keys: ['-'],
  label: 'Zoom out to the floor',
  group: 'Scene',
  order: 5,
  onPress: () => office2d.zoomOut(),
});

// Bound but not listed: the panel prints `?` beside its own title.
register({
  id: 'help',
  keys: ['?'],
  label: 'Show/hide {SHORTCUTS} panel',
  group: 'Scene',
  order: 3,
  hidden: true,
  onPress: () => shortcutsPanel.toggle(),
});

// The same binding, for a finger.
document.getElementById('help-button')
  ?.addEventListener('click', () => press('help'));

register({
  id: 'dev',
  keys: ['V'],
  label: 'Show/hide {DEVELOPER} panel',
  group: 'Developer',
  order: 0,
  onPress: () => devPanel.toggle(),
});

// The event log is a page, not a panel, so this navigates rather than toggling.
register({
  id: 'logs',
  keys: ['G'],
  label: 'Show activity logs',
  group: 'Developer',
  order: 1,
  onPress: () => {
    const at = officePath(window.location?.pathname ?? '');
    if (at) window.location.href = `/office/${at.keycard}/debuglog`;
  },
});

// The roster ships open, and putting it away is kept across a reload
// (src/ui/panel-state.js).
const ROSTER = 'agent-panel';
const roster = document.getElementById(ROSTER);
roster?.classList.toggle('hidden', !recallPanel(ROSTER, true));

register({
  id: 'roster',
  keys: ['A'],
  label: 'Show/hide {AGENTS} panel',
  group: 'Agents',
  order: 2,
  onPress: () => {
    if (!roster) return;
    rememberPanel(ROSTER, !roster.classList.toggle('hidden'));
  },
});

// The roster's × fires that binding rather than repeating it.
document.getElementById('agent-panel-close')
  ?.addEventListener('click', () => press('roster'));

/**
 * Offer `T` and `Y` only while something in this office can invent work, which is the
 * Test Data source. Feature-detected (`sendJob`) rather than tested against the source,
 * and re-run on every world build and change of sources.
 * @type {?function}
 */
let releaseSendJob = null;
let releaseSendRound = null;
function syncSourceShortcuts() {
  releaseSendJob?.();
  releaseSendRound?.();
  releaseSendJob = null;
  releaseSendRound = null;
  if (!world?.feeds?.canSendJob) return;
  if (world.feeds.canSendRound) {
    releaseSendRound = register({
      id: 'send-round',
      keys: ['Y'],
      label: 'Post a job that comes with a checklist (only with Test datasource)',
      group: 'Developer',
      order: 4,
      onPress: () => world.feeds.sendRound(),
    });
  }
  releaseSendJob = register({
    id: 'send-job',
    keys: ['T'],
    label: 'Post a new job (randomized letter or package — only with Test datasource)',
    group: 'Developer',
    order: 3,
    // Read off `world` at press time: the feeds go with the world.
    onPress: () => world.feeds.sendJob(),
  });
}
syncSourceShortcuts();

register({
  id: 'source',
  keys: ['D'],
  label: 'Select Datasources for this scene',
  group: 'Scene',
  order: 0,
  onPress: () => openPicker(),
});

// Bound but not listed: Escape closing whatever is in front of you is a convention.
register({
  id: 'dismiss',
  keys: ['Esc'],
  label: 'Close the open panel, or clear the selected agent',
  group: 'Agents',
  order: 3,
  hidden: true,
  onPress: () => {
    if (shortcutsPanel.isOpen) return shortcutsPanel.hide();
    if (devPanel.isOpen) return devPanel.hide();
    overlay.setSelected(null);
  },
});

registerGesture({
  id: 'select-agent',
  keys: ['Click'],
  label: 'Select an agent',
  group: 'Agents',
  order: 0,
});

/** A new selection (or none), from the roster, a click in the office, or Escape. */
function selectionChanged(id) {
  selectedId = id;
  // The multiplayer overlay (crew/overlay.js) opens its agent panel from this.
  window.dispatchEvent(new CustomEvent('office:select', { detail: { id } }));
}

// Click to select. Drags are ignored: only a pointer that barely moved is a click.
let downXY = null;
canvas.addEventListener('pointerdown', (e) => { downXY = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downXY) return;
  const moved = Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]);
  downXY = null;
  if (moved > 6) return;

  const picked = office2d.pick(e.clientX, e.clientY);
  if (picked !== undefined) overlay.setSelected(picked);
});

window.__dbg = { get world() { return world; } };
// What the multiplayer overlay needs to pin speech bubbles over characters.
window.officeView = { get world() { return world; }, office2d };

/*
 * The office's clock runs on a timer rather than the frame loop: frames stop in a
 * background tab and the feeds do not, so a beat tied to drawing would hold a status
 * for as long as nobody was looking.
 */
let ticked = performance.now();
setInterval(() => {
  const now = performance.now();
  world?.manager.update((now - ticked) / 1000);
  ticked = now;
}, 100);

let last = null;
function animate(timestamp) {
  requestAnimationFrame(animate);
  const dt = last === null ? 0 : Math.min((timestamp - last) / 1000, 0.05);
  last = timestamp;
  office2d.draw(world, dt, { selectedId, ownerOf: window.crewOwnerOf });
}

requestAnimationFrame(animate);

// Hide loading overlay once the first frame is drawn.
requestAnimationFrame(() => loading.classList.add('done'));

/* The embedder's control surface (src/host.js). Started after the first frame so that
 * a `chrome` that came in on the URL is applied to a built office. */
startHostApi({
  apply: {
    // A data attribute: styles.css owns what each level hides.
    chrome: (level) => { document.body.dataset.chrome = level; },
  },
});
