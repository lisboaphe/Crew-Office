# Developing on it

There is no app build step or npm runtime install. every module loads as an ES module straight from disk — so the whole loop is *edit a file, reload the tab*. Use Node.js 24 and npm for the development tools; [getting the code](getting-the-code.md) covers installation from public npm. The one thing you need running is `server.cjs`, which is the static server, the office API and the AOP receiver in a single process:

```bash
node server.cjs          # takes the first free port from 8080 to 8095
```

Run it as often as you like — one per worktree is the normal state of things. A server
started this way is **private**: it does not write `~/.roving-office/endpoint.json`, so it
cannot redirect the hooks feeding an office somebody is watching, and it prints the
`AOP_URL` / `AOP_TOKEN` pair that points a single shell at it if you want to send a session
there. Name a port (`node server.cjs 8081`) and you get that port or an error, never a
quiet substitution. `npm run serve` is the other one — it publishes, and it is how the
office you actually work in gets fed.

It listens on **loopback only**, so `http://localhost:<port>` works and nothing else on
your network can reach it. That is not caution for its own sake: this server hands out
any file under the checkout, with no allowlist, because that is what makes *edit a file,
reload the tab* work — and the checkout also holds your uncommitted work, your `.git`
and whatever local tool configuration you keep in the tree. A wider bind offers all of
it to whoever shares the wifi. If you genuinely need another device to reach it — a
phone, a tablet, a VM — say so once: `HOST=0.0.0.0 node server.cjs`. The banner then
names the interface it bound, so you can tell at a glance which kind of server you are
looking at. The container recipe sets the same variable, because inside a container
loopback reaches nothing at all.

For a local simulation, open `/office/TEST-0000/` on the server's printed URL. Test Data
runs without any connected harness, company account or external service.

## What CI runs

`.github/workflows/ci.yml`, and it is verification and nothing else — five commands, all
of them ones you can run from a checkout:

```
npm ci
npm run lint
npm test
npm run pack:openclaw
npm run pack:plugins
```

That is the same list by the same script names, on Node 24 and Node 26. `npm test` covers
the unit, reducer, server and documentation suites, and it also asserts the
committed docs site and the third-party inventory are current — so run `npm run docs`
after documentation edits and `node bin/gen-third-party.mjs` after touching a dependency
or a deployment recipe, or CI fails where you would rather it did not.

**It holds no credential and deploys nothing, and that is a security boundary rather than
a simplification.** A public repository takes pull requests from forks, and a job that
touches a deploy token while running a fork's code hands that token to whoever wrote the
diff. So the workflow uses `pull_request` rather than `pull_request_target`, declares
read-only permissions, and references no secret. One guard lives in the repository
settings instead, because a workflow cannot require its own approval: **Settings →
Actions → General → Fork pull request workflows → require approval for all external
contributors.**

Deployment is therefore a maintainer action from a checkout rather than a CI step. The
maintainers' internal mirror of this repository runs its own pipeline that also promotes
the hosted demo on merge; it reaches infrastructure a contributor has no access to,
nothing in verification depends on it, and it is not part of this workflow.

## Look at the office

The office is the product, so for anything visual, **look at it**. A headless screenshot catches what no unit test can, and takes seconds:

```bash
node server.cjs 8081 &
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --disable-gpu --user-data-dir=/tmp/shot-profile \
  --window-size=1600,1000 --screenshot=/tmp/shot.png http://localhost:8081/
```

Give each shot its own `--user-data-dir`, and do **not** reach for `--virtual-time-budget`: virtual time never expires against a render loop, so the flag hangs and writes nothing — and under it `requestAnimationFrame` never fires at all, so no loop-driven animation advances however long the budget. Chrome fires the shutter at load instead, which is the thing to design around, because that is *earlier than you think*: a dynamically imported module never makes it, and neither does anything that fades or walks in. For those, screenshot a throwaway harness page that imports the module statically, mounts it and disables transitions — the same trick as mounting the real panels against a stub manager for UI detail. `--force-prefers-reduced-motion` is the other half of it. On macOS, `sips -c H W --cropOffset Y X` magnifies a region for a closer look.

One caveat when two servers are up: only one process can hold `~/.roving-office/endpoint.json`, so the second serves the UI but receives no adapter events. Give that one a [Test Data](test-data.md) office and it behaves.

## Where to make a change

Reception, the app and the documentation share `assets/ui-theme.css`: warm cream
surfaces, dark brown ink, teal actions and semantic status colours. Eleventy copies that
stylesheet and the bundled fonts into the documentation site. Prefer its tokens to
hard-coded panel colours so dialogs and documentation stay consistent. Interactive
accents use blue; body text and metadata use ink and muted tokens. 

The fonts are Inter 4.1 and JetBrains Mono 2.304, both under the SIL Open Font License
1.1, committed as `assets/Inter-latin.woff2` and `assets/JetBrainsMono-latin.woff2` and
loaded from there — nothing fetches a font at run time. `vendor/inter/` and
`vendor/jetbrains-mono/` hold each licence and a README recording the upstream release
and the `pyftsubset` command that produced the latin subset, following the same pattern
as the other vendored files; `third-party/inventory.json` and `THIRD_PARTY_NOTICES.txt` carry the
same provenance alongside every other third-party file, and
[Visual assets and their rights](visual-assets.md) records the source and release basis
of every visual asset in prose. The UI uses these
shared foundations with native HTML controls; it does not require a React or Atlaskit
runtime.

Both faces are used with a few of their character variants switched on, through
`--font-variants-sans` and `--font-variants-mono` in `assets/ui-theme.css`: the seriffed
capital `I`, the flat-top `3`, the spurred `G`, square dots and straight quotes, and a
dotted mono zero. **That is more fiddly than it looks, and the reason is one CSS rule.**
`font-feature-settings` is a low-level property that *replaces* the inherited feature
list rather than adding to it, and it also beats `font-variant-numeric`. So a rule that
sets it drops everything it does not restate — which is why the token exists, why the
nine rules in `styles.css` that want tabular figures write
`font-feature-settings: var(--font-variants-sans), 'tnum' 1` instead of
`font-variant-numeric: tabular-nums`, and why the four rules that use the `font`
shorthand restate the token straight after it. Change a font rule without the token and
the symptom is subtle: digits stop lining up in a column, or one letterform quietly
reverts.

The visual identity follows the same distinction as Atlassian Design's
[app logos](https://atlassian.design/foundations/logos) and
[illustrations](https://atlassian.design/foundations/illustrations): a simple mark
for recognition, with more expressive artwork where there is room for a story.
The logo is the pixel-art team around a desk in `assets/logo.png`, in a stepped, rounded
frame. Its PNG variants and favicon are exported from it and committed alongside it. Keep the wordmark as native text, and leave the transparent
mark free of an extra background tile or shadow.

Interface colours are Crew Office's own palette of oak, teal, sage, terracotta and cream,
with pixel-art panels: square corners, hard bevels and no blur. Keep body text at 4.5:1 contrast or better in both themes. The office's material palettes remain expressive and separate
from the UI. Inter is the main face; JetBrains Mono is for numeric readouts and code.
Shared definitions live in `assets/ui-theme.css`.
Reception uses the real animated vignette with flat sunshine and leaf shapes.
The small SVG illustrations explain arrivals, research and deliveries; the arrivals
and mug illustrations also give empty states a welcome. Keep these out of dense
settings and active work views. Characters, movement and materials carry the
personality of the room. Blue remains the action colour; yellow and lime are accents
for artwork, not text colours. Shared spacing, type and radius tokens keep the
controls consistent: 6px for controls, 8px for surfaces and 12px for dialogs, following
the [radius foundations](https://atlassian.design/foundations/radius).

| You want to | Start in |
| --- | --- |
| Change the 2D office | `src/office2d/` — the floor plan, desk poses, walkways, sky and the view that zooms and pans over it |
| Change what an agent's status *is* and how long it is held | `src/agents/office-state.js` — status beats on the office's own clock; `BEATS` holds the durations |
| Add a source | `src/data/AgentSource.js` for the interface, `sources.js` to declare it |
| Change how several sources share a room | `src/data/feeds.js` — fan-in, id namespacing, and the state the pill summarises |
| Change what a harness reports | `bin/mappers/` for a hook harness, `openclaw-plugin/lib/map.mjs` for OpenClaw — and bump the version, see below |
| Change something every harness shares | `bin/lib/aop-core.cjs` — the endpoint, the project, the redaction caps and the POST. Both the hook adapter and the OpenClaw bridge read it, which is the point |
| Change a panel | `src/ui/`, and register any new key in `ui/shortcuts.js` |
| Change what a job or a duration reads like | `src/ui/format.js`, shared by every panel that says it |

Two conventions are worth knowing before you start. **A binding cannot exist without a description**: the `?` panel is rendered from the shortcut registry itself, so a key registered without help text is a bug that shows up on screen. And **capabilities are feature-detected, never named** — the **T** binding tests for `source.sendJob` rather than asking whether the source is the mock, which is what lets it disappear from an office where nothing can invent a job.

## The traps

All of these have cost someone an afternoon:

- **A changed mapper needs a version bump** to reach Claude or Codex, which run copied plugin snapshots of this repo. See [Claude Code](adapters/claude-code.md#changing-the-plugin-means-bumping-the-version) and [Codex](adapters/codex.md).

## Driving one agent by hand

A test agent runs a loop of its own, so the status you want to look at arrives when the dice say so. Under **Test Action** at the bottom of the **agent detail panel** — click any **Test Data** agent, in the picture or in the roster — is a row of lozenges, one per behaviour the office has: **Job by air**, **Job by courier**, **Job by bird**, **Work**, **Checklist**, **Wait**, **Look up**, **Search web**, **Post run**, **Deliver**, **Bin it**, **Drink**, **Sofa**, **Dance**, **Wander**, **Go home**, **Beam up**.

Pressing one:

1. **Closes whatever was in hand, quietly.** Nothing posted and nothing in the Job Delivery panel — a hand on the button is neither a delivery nor an error. The press opens a log entry of its own, so "Recent jobs" becomes a record of which buttons you pressed.
2. **Runs the behaviour**, as the status events a feed would have sent. That is the point of it: the office is driven down exactly the path a real harness drives it down, so what you check by hand is what a session gets.
3. **Holds the agent for ten seconds** once it comes to rest — long enough to look at it and read the panel describing it.
4. **Hands them back to the random loop**, unless another button was pressed in the meantime.

While the hold lasts, the pressed lozenge stays lit and the office stops deciding for that one agent: anything the feed says about what they are *doing* is dropped rather than queued. Who somebody *is* — a rename, a colour, a face — still lands, and an `exit` outranks any button.

The buttons are drawn for **simulated agents only**. A live session's character has no row: a press would show a status its harness never reported, and the office being an honest picture of what the sessions are doing is the whole point of it.

The catalogue is `src/agents/pilot.js` and it is one list: the panel draws it and `OfficeState` runs it, so a new button is an entry there and nothing else.

## Driving the receiver by hand

You do not need a harness to test ingest — [Architecture § Receiving events](architecture.md#receiving-events) has a `curl` that posts a `session.start` straight at the server, and `GET /aop/v0/health` answers the question of whether anything is connected at all.

### Reading the events as text

The room is a poor way to answer "did that event arrive, and what was in it?", so every office has a second page that answers only that:

```
/office/<keycard>/debuglog
```

Same header — keycard, scene switcher, source picker — and in place of the building, the events themselves: newest at the top, each one a line with the wall clock to the millisecond, how long ago it was, **which character in the room it is about**, the harness it came from, the session, and a summary of its payload. Click a line for the whole envelope. There is a link to it under **Events** in the office's own developer panel (press **V**), and `G` goes straight there; a link back to the office sits in its header.

A hundred rows are drawn, but two thousand events are remembered — the same ring the receiver holds — so the filters below the strip can reach the whole of it:

| Filter | What it does |
| --- | --- |
| Search | Matches the **whole envelope**, not the line, so a tool call id or a file path that never made it into a summary is still findable. Several words all have to match. `/` puts the cursor in the box from anywhere on the page; `Esc` empties it. |
| Character | One colleague, followed through everything they did — including the errands of any subagent they spawned. |
| Event | One AOP type, grouped by family in the list, with a count beside each: a list that says `tool.start (0)` has already told you the adapter is not sending them. |
| Sender | One harness, for when two adapters are running and only one is misbehaving. |

They compose, and they are all *views*: filtering hides rows and never drops events, so **Clear filters** always gives them back. When they hide everything the empty state says so, and says how many events are sitting behind them — because "nothing matches" and "nothing arrived" look identical and mean opposite things.

**The names are the room's names.** The column says `Ines Name-Sleuth`, not `…a3f21b8c`, and it is the same name on that agent's desk in the office, because both come from the same place — `src/agents/cast.js`, which turns a session into a character and is read by `AopSource` and this page alike. Two implementations of "who is this?" would be two offices. Three consequences worth knowing:

- **A rename rewrites history.** Surnames follow the work, so the prompt that turns Ada Prompt into Ada Filter-Builder repaints every row she already owns. The alternative is a page holding two names for one person, which breaks the promise the column makes: the name you are watching in the room is the name you can search for here, all the way back.
- **A subagent is filed under its parent**, indented with a `↳`. The office does not draw subagents (spec §6.1), so naming one in its own right would promise a colleague you can never go and look at — and it also answers the question the row otherwise provokes: why did nobody move when this arrived?
- **A row about nobody says so**, with an em dash: a queued job belongs to no one yet, and a tab opening is about the office rather than anyone in it.

It does not draw the office at all, which is the point rather than a nicety: the times you most need to know what is arriving are the times the picture is the suspect.

A few things about it are worth knowing before you trust what it shows you:

- **It tails the whole office, not the scene.** Events from a harness the active scene does not listen to still appear, dimmed, with the reason in their tooltip. That row is the answer to the commonest confusion there is — *my agent is running, why is the room empty?* — and filtering it away to match the scene would hide the one thing worth seeing.
- **It reads frames rather than subscribing to types.** `AopSource` listens for each AOP type by name because `EventSource` delivers named frames only to matching listeners, so a type missing from its list is a type the office never sees. The log parses the stream itself (`src/debug/aop-tail.js`), so an event type nobody has added anywhere still shows up, payload and all. If you are adding a type to the spec, this page will show it before any code knows what it is.
- **Test Data has nothing to tail.** Simulated agents are invented in the browser and never cross the network, so a Test Data scene produces no AOP traffic whatsoever. The **Test Data** toggle logs the simulation's stage directions instead — a different vocabulary, marked with a dashed edge so the two are never confused — and the empty state says so rather than looking broken.
- **The log names characters from the whole ring, and the room only from what it replayed.** Both use the same rules, so the same session is the same person in both — the one seam is that first names avoid collisions among the sessions each knows about, and the log knows about more. If two agents would both have been Ada, the log may pick a different alternate for the second than the room did. The session id is the exact identity when it matters.
- **Viewers arriving and leaving are logged too**, and the strip carries the running count — the only place in the app that shows it. These two rows are the exception to the page's rule about time: presence is a thirty second heartbeat that expires after ninety, so a `viewer.join` is up to 30s late and a `viewer.leave` up to two minutes, where every other row carries the emitter's own clock and is exact. The tooltip on each says so. The first reading is a baseline rather than an arrival, since on load it is counting the tab you are reading it in.

The stream it reads is the ordinary one, so `curl` sees exactly the same thing:

```bash
curl -N "http://localhost:8080/office/<keycard>/aop/v0/stream?after=0"   # the whole ring, then live
```

If you are an agent working in this repo, the working agreements — issues, worktrees, merging, and clearing up afterwards — are in [`AGENTS.md`](https://github.com/atlassian-labs/roving-office/blob/main/AGENTS.md).
