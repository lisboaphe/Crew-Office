# Post, parcels and the bin

*How work gets into the office, and how it leaves.*

<img src="../images/panels/agents-roster.png" width="256" alt="The agents panel: agents with coloured status dots and the job each is on, a status legend beneath them, and a Job Delivery section at the bottom.">

*The **Job Delivery** feed at the bottom of the roster is the written record of everything this page describes.*

Every job you can see in the office arrived as a piece of post and leaves as a finished
or failed one. You read the system by reading the post.

## It arrives in the mailbox

Each request lands in the mailbox. It is marked as having come by **air** (a letter) or
by **courier** (a package); the difference means nothing about the work — both are one
job. If the mailbox flag is up, there is work waiting.

### Some post has a name on it

Work typed at one particular agent is **addressed**, and **only they will collect it**.
Unaddressed work goes to whoever gets there first.

## Somebody collects it

An agent that is free picks up its post and sets to work. Five prompts in five seconds
is five jobs, in order. Nothing is dropped and nothing is merged.

## It gets worked on

The job's name is the first line of what you actually asked for, never a summary invented
afterwards. **The name appears when the post is opened, not when it arrives.**

> **A new turn is not automatically a new job.** Saying "yes, carry on" continues the job
> already open. It does not post a new one.

## It leaves, and always somewhere you can see

**Finished work** is posted, and the job closes as done.

**Failed work** closes as an error, after a short pause so the failure can be seen.

That is deliberate. **Success and failure never look the same**, and the panel keeps the
record, so a failure at three in the morning is still there in the morning.

## The panels keep the receipts

Two feeds run down the side of the agents roster:

- **Job Delivery** — what arrived, and who took it. A first name and a time. Unaddressed
  post shows the time alone, because there is nobody to name yet.
- **Job Removal** — what left, and how.

The agent detail panel keeps each person's last ten jobs, with their outcome. A job that is
made of several parts shows as `Done (5/5)` and expands.

## Post nobody collects

It stays there. The flag stays up, and the pile is the signal: **work is arriving faster
than anyone is picking it up.** Nothing sweeps it away behind your back.

The machinery of all this — who may open what, and what happens when two people reach for
the same post — is in the [developer docs](../developer/job-delivery.md).
