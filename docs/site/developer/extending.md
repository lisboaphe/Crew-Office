# Extending the office

Two recipes, each ending in a working thing. They share one shape, because the
codebase does: **a data file owns what exists, a registry owns how it is built,
and import-time checks weld the two together** — forget one half and the first
run tells you, loudly, instead of a click failing quietly. `src/data/sources.js`
is the original of the pattern.

Every recipe ends the same way: `npm test`, and a look at the office
([developing.md](developing.md) has the loop). Docs update in the same PR as the
change — this repo's documentation is accurate because that is a rule, not a
hope.

## Add a source

A source fills an office with agents. The six that exist are declared in
`src/data/sources.js`, and the picker, the badge and the switcher all read that
list — none of them know the roster.

1. **Declare it** — a record in `SOURCES`: `id`, `label`, `blurb`, `accent`,
   a `mark` (inline SVG in `ui/marks.js`), `kind`, and a `create(ctx)` factory. An `image` field (a static-asset path) optionally swaps a portrait in for the
   mark in the chrome — picker, badge, switcher and rows.
2. **Implement it** — a class with the `AgentSource` shape (`start(onEvent)`,
   `stop()`, optional capabilities like `sendJob`). For a live harness that
   speaks AOP, `AopSource` already is the implementation — a new AOP harness is
   a `SOURCES` record with `kind: 'aop'` and the harness slug, nothing more on
   the browser side.
3. **Document it** — a page in `docs/sources/`, saying what it can see and how
   to install its adapter.

The events a source emits are the office's own vocabulary — `spawn`, `status`,
`job`, `research`, `dispatch`, `exit` — documented at the top of
`agents/office-state.js`. Capabilities are feature-detected, never named: a
source that implements `sendJob` gets the **T** key, and nothing downstream
ever asks what kind of source it is talking to.

## Add a harness adapter

An adapter turns a harness's own events into AOP on the wire — it runs on the
agent's machine, not in the browser. [aop-harness-adapters.md](protocol/aop-harness-adapters.md)
describes the four that exist; [aop-spec.md](protocol/aop-spec.md) is the wire format.

1. **Write the mapper** — `bin/mappers/<harness>.cjs`, exporting
   `map({ event, payload, state, redaction, helpers, endpointId })` → an array
   of AOP events, plus a `CAPABILITIES` list and a `TOOL_CLASSES` table.
   `aop-send.cjs` resolves the mapper from the harness slug, so the filename is
   the registration. `rovo-cli.cjs` is the smaller worked example;
   `claude-code.cjs` shows held introductions and real subagents.
2. **Honour the contract.** The parts every mapper must get right:
   - **Redaction is the adapter's job** (spec §10) — the decision about what
     leaves the machine is made where the secret already lives. In `metadata`
     mode no free text reaches a desk label (titles become "Working", errors are
     dropped); `summary` clamps everything through `helpers.clamp`; `full`
     carries prompts only with the second opt-in. Never emit a whole command
     line — `targetOf` takes the binary name only — and paths leave through
     `helpers.tidyPath`, relative or `~`-prefixed, never absolute.

     **Pass the mode to `targetOf`.** A `target` is not one kind of thing: a
     file path is what `metadata` promises, and a search pattern, a web query
     or a URL is the model's own text. `TARGET_KEYS` in
     `mappers/lib/tool-classes.cjs` says which key is which category and
     `TARGET_KINDS` says what each may say at `metadata` — a search says
     nothing, a URL says its host. A call site that forgets the argument gets
     `metadata` behaviour, so the worst it can do is say too little.
   - **Introduce before use, and never before.** Any event may be the first the
     office hears (hooks get installed mid-session, receivers restart), so a
     mapper carries `session.start` ahead of whatever needs it — and a session
     that never does anything is never introduced at all (see `QUIET_EVENTS`
     in the Claude mapper).
   - **Declare capabilities honestly** on `session.start`: a session that
     promises `session.end` gets the long reaping leash, so only promise what
     the harness reliably delivers.
   - **Classify, don't name.** The office renders `tool_class`, never tool
     names. Exact names go in your `TOOL_CLASSES` table; everything unknown
     falls through the shared heuristics in `mappers/lib/tool-classes.cjs`.
3. **Write the installer** — `bin/aop-<harness>-install.cjs` with `--status`,
   `--dry-run` and `--uninstall`, scaffolding the shared config through
   `bin/lib/local-config.cjs`. The three that exist show the range, and their
   headers say why each is shaped the way it is.
4. **Fixture-test it** — recorded payloads → expected events, next to
   `test/mapper-claude-code.test.cjs`. The recorded shapes are the contract;
   the tests are where the next reader learns the dialect.
5. **Document it** — a page in `docs/sources/`, and a row in
   [aop-harness-adapters.md](protocol/aop-harness-adapters.md).

If the change touches `hooks/`, `bin/aop-send.cjs`, `bin/aop-node.sh`, `bin/aop-plugin-hook.sh`,
`bin/mappers/`, `.claude-plugin/` or `.codex-plugin/`, bump the plugin version — every time. The
why is in [AGENTS.md](https://github.com/atlassian-labs/roving-office/blob/main/AGENTS.md).
