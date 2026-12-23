# Keys and panels

*Everything the keyboard does. Press `?` in the app for the same list — or tap the
**?** button in the title bar, which is the way in on a phone or tablet where there is
no key to press.*

**The list is also the menu.** Every row whose shortcut can be fired on its own is a
button: tap it and it does what the key does. The rows that stay plain text are the ones
that need a gesture, such as a drag or a scroll.

<img src="../images/panels/shortcuts.png" width="584" alt="The shortcuts panel: keys grouped under Agents, Scene and Developer, each with the key on the left and what it does on the right.">

*Press **`?`** in the office and you get this — the same list as below, generated from the same registry.*

The compact top bar holds your keycard, scene switcher and source picker. Hover over
each control for a tooltip explaining what it does. Press `A` for the agents roster, or
`?` for help.

## The view

| | |
| --- | --- |
| **Scroll**, `+` / `-` | Zoom between a room and the whole floor. |
| **Drag** | Look around. The camera never turns. |
| **Click an agent** | Their detail panel: status, current job, and the last ten jobs. |

## The keys

| Key | Does |
| --- | --- |
| `?` | The shortcuts panel. |
| `Esc` | Close the open panel, or drop the selected agent. |
| `+` / `-` | Zoom in on a room, or out to the whole floor. |
| `D` | **Datasources** — which harnesses fill this office. It can hold several at once. |
| `A` | Show or hide the agents roster. |
| `T` | Post a job in. Only offered with the Test Data source. |
| `Y` | Post a job that comes with a checklist. Only offered with the Test Data source. |
| `G` | The activity log: every event, as text. |
| `V` | The developer panel: the event log and the links to the debug log. |

## Every panel also closes with a click

Each one carries an **×** in its own top-right corner — the strips along the bottom, the
agents roster, the agent detail panel, the shortcuts card and the source picker.

A key is a shortcut, not the only door. If you opened a panel by clicking something, you
should not have to learn a key to put it away again. It is the same × everywhere, and it
does whatever the key does rather than merely hiding the panel.

## The room comes back the way you left it

Put the agents roster away and it stays away. Leave the **Developer** strip open and it is
still open next time. The panels you can show and hide with `A` and `V` are remembered
**by this browser**, not by the office. Send somebody your keycard and they get the room,
not your screen. If your browser will not keep anything — a private window, for
instance — the panels simply open the way they always did.

An agent's **detail panel** is not remembered: it needs an agent, so it waits for you to
pick one.

## One key that behaves oddly on purpose

**`T` disappears.** It offers to invent a job, so it is only there when something selected
can actually invent one — Test Data can, a live harness cannot. It vanishes from the
keyboard *and* from the `?` panel in that case, because fabricating work on a live feed
would be the office telling you a lie about your agents.
