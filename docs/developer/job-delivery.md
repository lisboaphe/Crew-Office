# Job delivery

*The mailbox machinery: how a request gets from a harness into an agent's hands, how
finished work leaves again, and what happens to work that fails or is never collected.*

What a reader sees of all this — the mailbox, the flag, the two feeds — is
[post, parcels and the bin](../user/work-and-post.md). This page is the model underneath
it.

Two files own it, and neither draws anything:

| File | What it owns |
| --- | --- |
| `src/agents/post.js` | The mailbox: who may open which envelope, and in what order. Pure logic. |
| `src/agents/office-state.js` | Turning feed events into statuses, jobs and mailbox entries. |
| `src/data/AopSource.js` | Which harness events become which office events. |
| `src/ui/overlay.js` | The Job Delivery / Job Removal panel. |

## The two kinds of post

A single mailbox holds two kinds of envelope, and the difference is about ownership
rather than looks.

**Unaddressed** (`forId: null`) is work nobody owns yet — a queued ticket, a scheduled
job. The first agent to collect it takes it. This is what an AOP `job.queued` event
becomes, and what a fifth of `MockSource`'s requests are, so the case stays exercised
offline.

**Addressed** (`forId` set) is a prompt typed into one specific session. Only its
recipient can open it. `forId` off the wire names a session, which may be a second job of
somebody already present, so `OfficeState._mail` resolves it to the person through
`jobOwner`. Post addressed to somebody who is not in the office is dropped: there is
nobody to open it.

How an envelope *arrived* — `letter`, `package` or `fax`, from `arrivalFor` — is a label
and nothing more. It means nothing about the work.

## New work arriving

A `mail` event puts an envelope in the box at once (`post.land`) and logs a `delivery`
entry on the feed. Nobody has to wait for anything to fly in.

The envelope is opened when its agent next sets to work. `_work` asks `post.hasOwn(id)`
and, if there is post for them, `_collect` takes it: addressed post first, then anything
open to anyone. The request inside is what the work turns out to be, so collecting
*retitles* the job the agent was already logged as starting, rather than beginning a
second one, and records the alias so later events under the old title still find it. A
checklist that came with the request becomes the agent's plan, unticked.

`_checkPost` runs every tick: an agent who is settled — idle, or working with nothing
else in hand — and has post waiting fetches it straight away, so a request is never left
in the box while its recipient sits there.

An agent told to work with nothing in the box simply works. There is always something to
be getting on with.

## Finished work leaving

A `dispatch` event shows the agent as `delivering` for a short beat (`BEATS.dispatch`),
then closes the job as done and returns them to idle. A `delivering` status on its own —
a push or a commit mid-turn — holds for `BEATS.postRun` and goes back to working, because
sending something out is not the end of the job.

## The bin

An `error` status shows the agent as `error` for `BEATS.error`, then closes the job with
that outcome, logs a `removal` entry and returns them to idle. The pause is the point:
success and failure must never look the same, and a failure that cleared in the same
frame would be invisible.

## Post that is never collected

It stays in the box. A pile of it is the signal that work is arriving faster than anyone
is picking it up, so nothing sweeps it away.

The one exception is post nobody *could* collect. When an agent leaves, `post.dropFor(id)`
bins everything addressed to them, since an envelope only they could open would otherwise
sit there forever.

## Read next

- [Post, parcels and the bin](../user/work-and-post.md) — the same system, as a reader meets it
- [Architecture](architecture.md) — where this sits in the pipeline
