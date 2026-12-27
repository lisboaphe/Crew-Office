# Watching the office

> **A room for every agent.** Add `?layout=comb` to the end of the office's address to lay it out as a comb instead: your own room in the middle, the break area beside it, and a room of its own for every agent who joins, the rooms packed together wall to wall in one block, like a real office floor. The comb grows a room when an agent arrives and closes up when one leaves, with the rooms gliding into their new places. An agent alone in its room works at a desk in the middle of it, on a rug; a subagent, when one is shown, sits at a desk in the room of the agent who started it. Leave the address as it was for the usual layout of four desks to a room.

<img src="../images/comb/comb-7.png" width="1000" alt="The office laid out as a comb with seven agents: the player's room in the middle, the break area to its right, and seven rooms with one desk in use each packed around them in a three-by-three block, joined by doors.">

*For anyone looking at the room. Two minutes, no code.*

---

## What you are looking at

An office. The characters in it are AI agents working in programs like Claude Code or
Cursor — one character per conversation. When an agent starts a piece of work, somebody
sits down at a desk. When it finishes, they get up and post it.

Nothing here is a metaphor you have to decode. The room *is* the status board.

<img src="../images/panels/agents-roster.png" width="256" alt="The agents roster: agents with coloured status dots, a status legend beneath it, and the Job Delivery feed at the bottom of the panel.">

*The room and the panels say the same things. The panels are there for when you want a
name or a timestamp; the room is there for when you just want to glance.*

## What's a job?

**A job is one piece of work.** You asked an agent for something; that's a job. It has
a name, it starts, it ends.

The name is on the desk. It's the first line of what you actually asked for — never a
summary someone invented afterwards.

One job at a time, per person. If an agent is doing six things, that's still one job
with six parts to it.

## How work arrives

Work lands in the **mailbox**. If its flag is up, there's work waiting. Some work has a
name on it — a request typed to one particular agent — and only they will collect it.
Unaddressed work goes to whoever gets there first. The **Job Delivery** feed in the agents
panel lists what arrived and who took it
(see [Post, parcels and the bin](work-and-post.md)).

## How an agent shows what it's doing

By the status beside its name and by what it is doing at its desk. Each status is held
for a short beat, so you can see it before the next one replaces it.

| What you see | What it means |
| --- | --- |
| Typing at a desk, screens lit | Working |
| Looking something up | Reading or searching, for a few seconds |
| Posting work | Finished — the job closes as done |
| A failure beat | That job failed |
| Sitting back | Idle between jobs |
| A drink, a sit on the couch, a little dance | A short break, only for show |

## How a job ends

**Always somewhere you can see.** Finished work is posted and recorded as done. A failed
job is marked as failed, and the panel keeps the record. Success and failure never look
the same, and the record outlives the moment: if something fails at three in the morning,
the agent's recent jobs still say so in the morning.

## Reading the room at a glance

A few things worth noticing, because they tell you something a list of rows wouldn't:

- **Work piling up in the mailbox** — jobs are arriving faster than anyone is picking
  them up.
- **Everyone in, nobody working** — plenty of desks taken, none of them typing.
- **Somebody who has been working a very long time** — a job that's been open a
  very long time.

## Things you can do

Scroll, or use the **+** and **−** keys or buttons, to zoom between a room and the whole
floor, and drag to look around. The camera never turns.

| | |
| --- | --- |
| Click anyone | See their details at the top of the panel, followed by current work and recent jobs |
| **A** | Show or hide the agents roster |
| **?** | [Every other key](keys.md) |

The office holds about a dozen desks. It's a way to watch a team work, not a way to
monitor a fleet.

---

Want the thinking behind it? [Jobs: the one idea](concepts.md) covers the concepts.
