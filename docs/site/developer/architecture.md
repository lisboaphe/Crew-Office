# Architecture

The office is drawn in 2D by `src/office2d/view.js`, from one fixed angle, using the art in `assets/pixel-art/office/established/`, with no WebGL. A camera in that file zooms between one room and a whole floor, `src/office2d/allocation.js` gives each agent a workstation, and `src/office2d/ambient.js` sends idle agents to a shared break area, which is only a picture. What each agent is *doing* is kept by `src/agents/office-state.js`, with no geometry at all.

> **The comb layout** is the same view with `?layout=comb` in the address (`combLayoutWanted` in `view.js`, or `createOffice2D(canvas, input, { comb: true })`). `src/office2d/comb.js` replaces `allocation.js` for it: `createCombAllocator` gives the player a room (number 1, with their desk) and every top-level agent a room of their own, in the order they arrived, with a bot whose `parentId` is present seated at the next desk in that room and a fifth person spilling into an annexe in the next cell. `combCells` packs rooms on a plain grid: the player's room and the break room sit side by side, and each next room takes the free cell sharing a wall with the most cells taken (ties to the nearest the middle), so the comb grows 2×2, 2×3, 3×3 and stays a solid block like an office floor. `placeComb` returns a plan with the same shape as `placeFloor`'s plus `comb`, `links` and `bounds`, and `combDoorsOf` in `floor-plan.js` puts a floor-level door in every shared side wall and a doorway in every shared back wall, wherever it is clear on both sides; a doorway only counts where a walk from it reaches the foot of the room. Walking there is the shortest way rather than the lanes. A comb room keeps desks only for who is in it (`seatsIn`), and one with only its agent (`isSolo`) puts that desk in the middle on the hex rug, with no pale workstation patch. When somebody leaves, everybody after them moves one cell inwards, and `easeRooms` glides the drawn rooms to their new places. All of it is tested in `test/office2d-comb.test.js`. Its art is in `assets/pixel-art/office/comb/`, generated with PixelLab; see [visual assets](visual-assets.md).

How a keystroke in a terminal becomes an agent's status changing in the office, and where the seams are.

## The pipeline

```
your harness              a hook fires with a JSON payload on stdin
   │                       ...or, for OpenClaw, an in-process hook bus
   ▼
bin/aop-send.cjs          one adapter for every hook-based harness:
   │  + mappers/*.cjs     payload -> AOP events, tool names -> tool_class,
   │                      redaction applied here, before anything leaves
   │
   │  openclaw-plugin/    the same job for a harness that never spawns a process:
   │                      a long-lived plugin, so it batches and can heartbeat
   │                      (both routes share bin/lib/aop-core.cjs)
   ▼
server.cjs                the receiver: token-checked ingest, ring buffer,
   │                      SSE fan-out, replay of sessions still in flight
   ▼  SSE
src/data/aop-reducer.js   the one reducer: AOP -> stage directions
   │                      ("this person arrived", "they are researching X",
   │                       "they are on part 2 of 5")
   ▼
src/data/feeds.js         one feed per source the office selected, merged into
   │                      one stream: ids namespaced, states summarised
   ▼
src/agents/office-state.js  stage directions -> status, job and post: each
   │                        reaction a short queue of timed beats, ticked by a
   │                        clock in main.js rather than by the render loop
   ▼
src/office2d/ and ui/*    the 2D office, and the panels that describe it
```

These rules hold that chain together.

**Redaction happens at the near end.** The adapter decides what leaves your machine, not the office and not the server, so a decision about privacy is made once, in the process that already has the secret. See [Sources](../user/connect-your-agents.md#how-much-of-your-prompt-the-office-is-told).

**There is exactly one reducer.** `server.cjs` holds a ring buffer and nothing else — it does not interpret events, and it does not know what a desk is. All translation from AOP into office behaviour is in `src/data/aop-reducer.js` — extracted from `AopSource`, which keeps the transport, precisely so the rules can be tested against recorded streams with fake clocks (`test/aop-reducer.test.js`) — so there is one place to look when the room disagrees with reality.

**Every source is the same shape.** `src/data/AgentSource.js` is the interface; `MockSource` and `AopSource` both implement it, `sources.js` declares the six sources and how each is built, and nothing downstream can tell them apart. Optional capabilities are feature-detected rather than branched on by name — that is why **T** vanishes when nothing selected can invent a job, without the UI knowing what a mock is.

**An office is a set of sources, and `feeds.js` is where that stops mattering.** It starts one feed per selected source, prefixes every id with the feed it came from so two harnesses cannot collide on a session id, and collapses their separate connection states into the one line a pill can hold. Downstream of it there is a single stream of stage directions again, so nothing in the room has to reason about how many harnesses it is looking at — only an agent's own mark and detail panel ever name one.

**The set moves without the room moving.** `feeds.sync()` takes a new choice of sources and shifts only the difference: feeds still chosen are left running untouched, feeds that went are stopped and dropped, and feeds that arrived are built and started on the spot. Removing a source is not the same as removing its people, so it hands the removed definitions back and `OfficeState.showOut()` lets those agents go. The office used to answer this by rebuilding the world, which took every *other* feed's agents with it.

## Receiving events

`server.cjs` is both the static dev server and the AOP receiver:

| Endpoint | Who calls it |
| --- | --- |
| `POST /office/<keycard>/aop/v0/events` | Harness adapters, with the URL and token from `~/.roving-office/endpoint.json` |
| `GET /office/<keycard>/aop/v0/stream` | The browser, over SSE — one harness at a time with `?harness=`, or all of them without it (the [debug log](developing.md#reading-the-events-as-text)); `?after=<cursor>` replays from the buffer |
| `GET /office/<keycard>/aop/v0/state` | The browser on load, to replay sessions still in flight |
| `GET /office/<keycard>/aop/v0/health` | You, wondering whether anything is connected |
| `GET`/`POST` `/office/<keycard>/aop/v0/tokens`, `DELETE .../tokens/<id>` | You, adding a second machine to an office or taking one away — each needs a token you already hold |
| `DELETE /office/<keycard>/api` | The keycard dialog, closing the office — needs its write token |
| `POST /office/<keycard>/api/passcode` | The same dialog setting or clearing a passcode (write token), or a visitor typing one (nothing) |

Every office has its own 2 000-event ring buffer and nothing else, and the surface is gated per route rather than per network: a keycard is enough to *watch* an office from another device, and not enough to inject agents into one. Reads (`/stream`, `/state`, `/health`) need only the keycard already in the URL; `POST /events` needs a token as well — either the local receiver's own per-process one from `endpoint.json`, or one of the office's own write tokens. That second kind is what lets a laptop feed an office running on a server somewhere rather than on the machine the agents are on. An office holds a *list* of them, so a second machine can be added and one machine taken away without disturbing the others: `POST /api/offices` returns the first, and `GET`/`POST`/`DELETE` on `/office/<keycard>/aop/v0/tokens` list, mint and revoke the rest — each requiring a token, never the keycard alone ([aop-spec.md §5.5.1](protocol/aop-spec.md)). All reduction from AOP into office behaviour happens in `src/data/aop-reducer.js`, so there is exactly one reducer in the system.

### Owning an office, and the optional passcode

**Holding an office's write token is the whole of owning it.** There is no account, no sign-up and no user store, and there is not going to be one. `POST /api/offices` returns the office's first token exactly once, and the browser that asked keeps it in `localStorage` (`src/office/owner.js`); the CLI keeps its copy in `endpoint.json`. Every privileged act asks for that token and nothing else, which is the same rule the token routes above already followed — capability begets capability. For a long time the browser read the keycard out of that response and dropped the token on the floor, so an office cut at reception was permanently unownable: nothing could add a machine to it, revoke a token on it or close it when its link leaked.

Two acts hang off it, both refused outright on the reserved demo office — asked of the *keycard* rather than of `office.reserved`, so the answer does not change depending on whether anything has instantiated that room yet:

- **`DELETE /office/<keycard>/api`** closes the office, over `store.remove()`, which already closed the bus and hung up every watcher for the reaper's sake. It revokes everything at once, and it has one property worth knowing: because visiting an unknown keycard *creates* an office, a closed office cannot 404. The leaked link opens an empty room and whoever kept it is told nothing.
- **`POST /office/<keycard>/api/passcode`** sets, changes or clears an optional read passcode — `scryptSync` with a per-office salt, because a passcode is a handful of characters a person chose and the store file sits on a mounted volume. The same route with *no* token is an unlock attempt.

A successful unlock is answered with a cookie, and one rule holds the arrangement up: **a seal may only ever admit a read; a write always needs a header token.** Every read it covers is an idempotent GET, so there is no CSRF to have, and `handleAop` matches the writes *above* the gate so a write route can never consult one. The seal is `HMAC-SHA256(key = the stored passcode digest, msg = the keycard)`, which means no new server secret to persist and no session table: it survives a restart, it proves nothing about another office, and changing or clearing the passcode invalidates every browser's copy at once. `passcodeOk` also passes a write token straight through, so an owner cannot lock themselves out of the room they just locked.

Guessing is bounded by a **per-office** attempt limiter as well as a per-client one, and the first is the one that matters: the client key is a header behind a proxy and therefore spoofable, while the office key is in the path. Without it a short passcode would be worth nothing however good the KDF, so the limiter and the scrypt parameters are two halves of one control. Only wrong attempts count, and both limiters are checked before the KDF runs — an unmetered attempt route would be a way to spend the server's CPU as well as a way to guess.

**The app shell is deliberately ungated.** `index.html` is byte-identical for every office, so serving it reveals nothing and the passcode prompt is ordinary client UI reacting to `401 {"passcode": true}` (`src/ui/passcode-prompt.js`). There is no login page and no new template anywhere, which is what keeps `/` and the demo office out of reach of the gate — the one failure mode this could have had, and the thing `test/office-owner.test.js` names a test after. `?peek` degrades to `{keycard, reserved, passcode, locked}` rather than refusing, because reception uses it to ask whether an office in your history is still there and a 401 there would strike a live office out of the only list that records it exists.

**Creating** an office is the one thing on that surface that needs no credential at all, and it cannot be gated without breaking the product: reception's front door and a link shared before the room exists both depend on it. So it is *bounded* instead — a sliding-window rate limit per client and across the whole server, and a hard cap on how many offices may exist (`lib/rate-limit.cjs`, `MAX_OFFICES` in `lib/office-store.cjs`). The limits sit at every door that creates a room rather than only on the mint route, because a first `GET` on an invented keycard and an unauthenticated `POST` to one both create an office too, and a cap that guarded one of three doors would not be a cap. Every refusal names which limit was hit and when to come back — `429` for a rate, `503` for the cap, since a rate is not the problem there — and reception prints that sentence rather than a status code. The defaults, the reasoning behind each number and the `ROVING_OFFICE_MAX_OFFICES` / `ROVING_OFFICE_MINT_*` / `ROVING_OFFICE_TRUST_PROXY` overrides a deployment sets are documented where they are declared, at the top of `server.cjs` and `lib/office-store.cjs`.

Events have to land somewhere in particular, and there is one `endpoint.json` per machine holding one URL — so exactly one office receives local hooks. That office does not have to be on this machine: `node bin/aop-connect.cjs <url>` writes the same file pointing at a remote receiver, and `AOP_URL`/`AOP_TOKEN` override it for a single shell. Only a server started with `--publish` writes that file at all — `npm run serve` does, a bare `node server.cjs` does not, so the four servers running one per worktree cannot take the feed from the office you are watching. Within a publishing server, the office you open takes the endpoint if any of its scenes wants live agents, which means a glance at the demo office cannot quietly unplug your work; `node server.cjs --publish 8080 --office K7F2-9QBX` pins it instead. The chip beside the office name is lit when the room you are looking at is the one being fed.

Adapters read that URL rather than building one, so nothing under `bin/` or `hooks/` knows that keycards exist. You can drive the whole thing by hand:

```bash
EP=$(node -p "JSON.stringify(require(require('os').homedir()+'/.roving-office/endpoint.json'))")
URL=$(node -p "($EP).url"); TOKEN=$(node -p "($EP).token")
curl -s -X POST "$URL" -H "Authorization: Bearer $TOKEN" \
  -d '{"aop":"0.1","id":"1","type":"session.start","harness":{"name":"claude-code"},
       "session":{"id":"S1","label":"hand-rolled"},"payload":{"source":"startup"}}'
```

The unprefixed `/aop/v0/*` paths remain as an alias for whichever office currently holds the endpoint, so a recipe written before offices had addresses still works.

## Where the pieces live

```
index.html            # the office: canvases and UI overlay
home.html             # /offices: enter a keycard or open a personal office
styles.css            # overlay styling, for all three pages
favicon.ico           # the tab icon, at the root because that is where a browser
                      #   looks for one whether or not a page mentions it
assets/               # the logo, and every size cut from it: the icons the pages
                      #   link, and the display copies reception and the title bar use
server.cjs            # static dev server + the AOP receiver (ingest, SSE, replay),
                      #   one buffer per office, and the office lifecycle with it
lib/
  office-store.cjs    # the offices the server knows about: keycards, scenes, sweeping
  aop-bus.cjs         # per-office event buffer and SSE fan-out
  avatar-store.cjs    # agent portraits, addressed by the hash of their own bytes:
                      #   uploaded once by an adapter, shared by every office
.claude-plugin/
  plugin.json         # this repo, declared as a Claude Code plugin
  marketplace.json    # ...and as a one-entry marketplace, so it installs by path
.codex-plugin/
  plugin.json         # the same repo declared as a Codex plugin
plugins/
  claude/             # the *published* plugin: a versioned archive and the marketplace
                      #   JSON that pins it, generated and committed because the site
                      #   serves them and no deploy target may build
hooks/
  hooks.json          # shared Claude/Codex hooks; each host reads the names it supports
bin/
  aop-send.cjs        # the adapter every hook-based harness calls: payload -> AOP
  aop-plugin-hook.sh  # selects claude-code or codex-cli for the shared hook manifest
  aop-node.sh         # finds a Node before running an adapter: a hook launched
                      #   from the GUI inherits launchd's PATH, not your shell's
  aop-rovo-install.cjs   # writes/removes the Rovo CLI eventHooks entries
  aop-claude-install.cjs # installs the plugin, or hooks in Claude's settings.json
  aop-cursor-install.cjs # writes/removes the user-level Cursor hook commands
  aop-codex-install.cjs  # installs/removes the local Codex plugin and reports policy
  aop-openclaw-install.cjs # links openclaw-plugin/ into OpenClaw, sets its config
  aop-openclaw-pack.cjs  # ...or vendors + tarballs it, for a Gateway with no checkout,
                         #   copying the installer below out beside the tarball
  aop-plugin-pack.cjs    # builds the Claude and Codex plugins as distribution
                         #   artifacts: a pinned zip + the marketplace JSON the site
                         #   serves, and a Codex marketplace tree (npm run pack:plugins)
  aop-openclaw-server.sh # runs on that Gateway: mints an office, installs the tarball
                         #   with --force, sets the config keys that matter
  gen-colour-names.mjs   # rewrites src/agents/colour-names.js from a pinned release
  lib/
    cli-args.js       # `--name` and `--name=value`, read the one way every tool
                      #   in bin/ reads them — no parser dependency, no drift
    cli-flags.cjs     # `--name` and `--name <value>` — the same job for the aop
                      #   installers, whose flags carry a path rather than an `=`
    aop-core.cjs      # the emitter core: which office, what may be said, the POST.
                      #   shared by the hook adapter and the OpenClaw bridge
    local-config.cjs  # ~/.roving-office scaffolding shared by every installer
    pack-audit.cjs    # "does this staged artifact reach outside itself, or import
                      #   something it forgot to bring" — asked by both packers
    zip.cjs           # a zip writer with no compressor and no clock, so the archive
                      #   the marketplace pins is the same bytes on every machine
  mappers/
    rovo-cli.cjs      # Rovo hook payloads -> AOP events, tool names -> tool_class
    claude-code.cjs   # shared hook state machine and Claude's names
    codex-cli.cjs     # Codex fields/tool names -> that shared state machine
    cursor.cjs        # Cursor-native hook payloads -> AOP
    lib/
      tool-classes.cjs # tool name/command -> tool_class, shared by every mapper
      todo-steps.cjs   # a harness todo list -> plan + step.start/step.end (spec 4.2).
                       #   TodoWrite and update_todo are nearly one tool with two names:
                       #   it holds the list per turn, because Rovo's may arrive as a
                       #   merge by id rather than a rewrite (adapter notes 4.6)
      event-shape.cjs  # the per-session bookkeeping record, undefined-stripping for a
                       #   merge, and the result byte count — same in every mapper
openclaw-plugin/      # OpenClaw's adapter: a plugin, not a hook. Linked, not copied.
  openclaw.plugin.json # manifest: activation.onStartup, and the config it accepts
  index.mjs           # entry: registers ten hooks, never returns a decision
  lib/
    map.mjs           # OpenClaw hook payloads -> AOP, including real subagents
    publisher.mjs     # queue + batch + retry + heartbeat, so a slow office is
                      #   never a slow agent (OpenClaw awaits hook handlers)
    shared.mjs        # the only file that reaches up into bin/, so it is the only
                      #   one the packer rewrites when vendoring for a server
src/
  main.js             # bootstrap, UI wiring, the state clock and the draw loop
  host.js             # the control surface for whoever is embedding the office:
                      #   `?chrome=` and postMessage, nothing else
  config.js           # the status families and job colours every panel agrees on
  projects.js         # authored scenes and themes, as data
  office-styles/      # the named looks a scene can carry
  local-store.js      # what this browser keeps to itself, and the one rule for
                      #   it: storage may refuse, and nothing breaks when it does
  dice.js             # the choices nobody needs to be able to reproduce
  rovo-mark.js        # the Rovo mark's four polygons, for ui/marks.js
  time.js             # the world clock
  wizard.js           # the optional office-entry page: keycards and recent offices
  office2d/
    view.js           # the 2D office: floor, desks, agents, labels, the camera
    allocation.js     # who sits at which workstation
    ambient.js        # idle agents in the shared break area, as a picture
    floor-plan.js     # rooms and floors, as rectangles
    walkways.js       # the gaps left free between them
    desk-poses.js     # how a seated agent is drawn at each kind of desk
    sky.js            # the window light
  agents/
    office-state.js   # stage directions -> status, job, steps and post, over time
    agent-state.js    # one agent's status, jobs and work log
    cast.js           # who an agent is: name, colour, mark
    colour.js         # the wardrobe, and fitting a described colour to it
    colour-names.js   # the colour table (generated: npm run colours)
    names.js          # job titles from prompts
    drinks.js         # what an agent fetches on a break
    pilot.js          # driving one agent by hand: the events a feed would send
    post.js           # letters and parcels: what is in the box, and for whom
    steps.js          # a job's checklist
  data/
    AgentSource.js    # pluggable source interface
    MockSource.js     # simulated agent lifecycle -> the "Test Data" source
    AopSource.js      # live harness feed: snapshot, SSE and reconnect — the
                      #   transport that drives the reducer
    aop-reducer.js    # the one reducer: AOP -> stage directions, clocks and
                      #   timers injected so a test can drive it
    feeds.js          # one office, several sources: fan-in, id namespacing,
                      #   one pill's worth of state for the whole set, and
                      #   sync() to change the set without rebuilding the room
    sources.js        # the six sources, their marks and how each one is built
  office/
    office.js         # the office client: its scenes and sources, as the server
                      #   holds them — the keycard is the whole address
    keycard.js        # minting and parsing keycards (Crockford base32)
    new-office.js     # asking the server to cut one
    owner.js          # this browser's write token for an office it made
    recent.js         # the offices this browser has been in — a convenience, not a record
  debug/              # the event log: every AOP event as a row (press G)
  ui/
    overlay.js        # roster, legend, inspector + work log
    switcher.js       # scene dropdown in the title bar
    keycard-chip.js   # the keycard beside the office name
    keycard-dialog.js # the office's own dialog: link, passcode, closing it
    keycard-field.js  # typing a keycard
    passcode-prompt.js # the unlock prompt for a locked office
    source-picker.js  # centred modal: which sources fill this office
    source-badge.js   # source + connection pill beside the office name
    format.js         # job wording, clock times and durations, shared by the panels
    marks.js          # source marks
    strip.js          # the bottom strip a panel is built from
    panel-state.js    # which panels were open, kept per browser
    dev-panel.js      # the way to the event log, and links (press V)
    shortcuts.js      # shortcut registry + the help panel it renders (press ?)
    welcome-hint.js   # the first-visit invitation to press ?
    dom.js            # the element-with-a-class-and-words factory every panel uses
docs/
  user/               # for anyone with the app and a browser
  developer/          # for anyone with a checkout: this document among them
  site/               # the built site, committed: npm run docs
```

## Read next

- [Watching the office](../user/watching.md) — the end-user view: what a job is and how agents show work
- [The jobs system](../user/concepts.md) — what the office thinks work *is*, before any of the machinery
- [The Agent Office Protocol](protocol/aop-spec.md) — the wire format, and the reduction rules `aop-reducer.js` implements
- [Adapter notes](protocol/aop-harness-adapters.md) — what each harness can actually see
- [Job delivery](job-delivery.md) — the mailbox, which is the most stateful corner of the system
- [Extending the office](extending.md) — recipes for a source and an adapter
