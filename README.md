# Check yesterday

A working prototype: a freelancer repairs yesterday's time record on a laptop, and the phone agrees.

**[Open the prototype](https://bourdonner.github.io/prototype-26/)**

Everything is fake data and frontend only. The laptop is a 1920 × 1080 screen that scales to fit your window, next to a phone. Nothing moves until you select Start prototype. Reloading, or Start over, goes back to it.

The laptop page and the phone app behind the check are modelled on the time tracker I used while researching. They are rebuilt with Mantine: no code, logo or assets were copied. Only what the task needs is interactive.

## What to try
Use the bar at the top. It is not part of the product. The menu groups the situations in main flow, new features, sync conflicts and edge cases, and the arrows go through them.

1. **3 alerts.** The check opens by itself on the laptop. On the phone, tap the notification on the lock screen. Answer the three questions on either device and watch the other one follow.
2. **No problems yesterday.** Check yesterday does not open. Check today is offered.
3. **Same answer: merged.** Two devices gave the same answer while one was offline. It comes back after a moment and the two answers become one. There is one for each alert, and one for all three.
4. **Different answers: conflict.** The same, with different answers. Both devices show "Sync conflict" and ask which one is right.
5. **Your own conflict.** Turn the signal off, answer differently on each device, and turn it back on.

## Other features
The button under the screens goes straight to three of them: a timer past its planned end, three and four entries at once, and the same answer given on two devices.

## Notes
With only the laptop or only the phone on the screen, notes next to it name what this prototype adds, as each part shows. Hover a note to see what it is about. They can be turned off in the bar.

## Telling the AI the plan
A floating button in Check today opens a chat. Say or type a change, for example "Move blog images to 2 pm", "I can only work 3 hours today" or "Add invoice review at 4 pm for 1 hour". The proposal shows before and after, and only Apply changes the plan.

The voice is real where the browser supports it (Chrome, Edge, Safari), in English. The browser may send the audio to its own speech service. The understanding is a stand-in: `src/plan.ts` handles a small set of requests with rules, with no AI model behind it. A real version would put a model there and keep the same proposal step.

## Answering on the timeline
On the laptop, click an entry to open its question. Drag the edge, or click a time, to set the answer. The form shows the same answer, and only Save changes the record. Arrow keys move an edge by one minute.

## Two tasks in one block
When a planned block names two tasks, such as "Blog images and newsletter", Check today proposes a split. It also does this for a block added by voice. The proposal starts at half and half because nothing says how long each task takes. It reads the name with a rule, not with an AI model.

## The week behind the checks
The tracker shows the week as planned next to recorded, and always draws what is saved. An answer saved on any device moves the blocks here. Nothing depends on the checks: a skipped item stays marked on its block, and any block can be clicked, dragged and undone. A block opens its settings and its problem together, next to it. The icon on a block opens only the problem. The page is never dimmed for that. "Hide previously planned" leaves only what was recorded on past days.

## Setting a time
Three ways, one control. Click a time to open the wheel, or just type: the active part is highlighted and two digits move on to the minutes. On the laptop, the edge on the calendar can also be dragged.

## First words
Check yesterday first appears as a small card with one sentence, then opens in full. It can be skipped at any moment, and a click goes straight on. The sun and the moon turn back a day for yesterday and ahead to tonight for today. When each check is done they return to now, with a check mark. With reduced motion there is no movement.

## Sync
The device that saves shows its change at once. The other one keeps what it had until the change arrives, and both show a small "Syncing devices" panel, then "All devices synced". Offline, the panel says that the changes are saved and will sync when the device reconnects. The delay is simulated: there is no server.

## Check today
On the laptop the plan sits on the calendar. Click a block to drag its edges, set the times on a wheel or remove it. Voice proposals show on the calendar as highlighted blocks before they are applied. Every change can be undone.

## Two checks
- **Check yesterday** opens only when something was flagged or two devices disagree.
- **Check today** is offered once a day in a small card at the bottom of the screen, on whichever device comes first. It never opens by itself. When both apply, yesterday comes first.
- Neither shows information about the other. The calendar of yesterday ends at midnight, even when an entry does not.

## Rules the record follows
- On the phone, the last saved answer can be undone on its own.
- Three things are flagged: a timer running for more than 8h, planned time with nothing recorded, and entries that overlap. The title of each item says which one it is.
- A long timer can be right, so keeping it as it is, still running, is one of the answers.
- An entry belongs to the day it started, with all its hours, even when it ends after midnight. It never appears under today.
- Questions follow the day, from the oldest entry to the newest, the same way the calendar reads.
- The timeline zooms to what is being asked, so a 16 hour timer never hides a 20 minute problem.
- Planned work with nothing recorded is drawn as a dashed block, as a reminder. It never counts by itself.
- Times are picked on a wheel that only holds hours that can be true, so there is no wrong value to type.
- The app never fills time on its own. The plan is shown as a hint, and nothing is preselected.
- Every answer shows the new total before it is saved.
- If two devices disagree, the entry stays out of the total until the person chooses. The newest edit does not win silently.
- A device only gets a message about changes made on another one. Messages never name a device, because the app cannot be sure which one it was.
- Every change can be undone from either device.

## Assumptions
- 8h is a starting threshold for a timer left on. It needs real usage data to be tuned.
- The person remembers enough of yesterday to answer, with the plan as a cue.
- The work is for one client at one hourly rate, and two tasks at once are billed once.
- The timer belongs to a client call.

## Not built
A real AI model, speaking to change yesterday's record, several separate stretches inside the empty time, invoices, and a native phone app.

## Run it
```
npm install
npm run dev
npm test                               # record rules
npm run build && npm run preview       # then, in another terminal:
npm run test:e2e                       # full flows and accessibility, needs Microsoft Edge
```

Built with React and [Mantine](https://mantine.dev), and written with Claude Code. The rules live in `src/model.ts`, apart from the interface.

## A task past its planned end
A forgotten timer is cheaper to catch while it runs. Twenty minutes after the planned end, a browser notification and a Live Activity on the phone ask the same question. "Still working" keeps the timer going. "Finished" asks for the end: the planned one, now, or another time. Without an answer the timer keeps running and is left for the next check.

Both are simulated here. In a real product the notification would come from the browser extension, and the Live Activity from the iOS app. Choose "Timer past its planned end" in the prototype controls to see it.

## The phone
The checks ask one thing at a time and only show the part of the day it is about. "Later" goes to the next question. Check today is a list, and a task opens on its own page. A first version kept the whole calendar behind every question and was too much for a small screen. The record and the rules are the same as on the laptop. The overlap can also be answered by dragging on its strip, as a first test of touch: the form follows, and Save still decides.

## More than two entries at once
"Overlap, 3 and 4 entries at once" in the prototype controls is a day of its own, apart from the main flow. Entries that overlap, directly or through another one, become one alert, and the number of answers does not grow with them: the last started counts, one entry counts, or each interval is set. The rules are in `src/stack.ts` and hold for any number of entries. In this test the two screens share the record at once, without the simulated delay.

## When something is not possible
It is blocked, and the reason shows in the same place: the limit of a dragged edge, a time that has passed, the AI without a connection. A day without a plan says so.

## Credits
The glow of the chat while it listens is [`voice-glow`](https://libraries.dev/voice.html), by Jakub Antalik (MIT).

The error shake uses CSS from [transitions.dev](https://transitions.dev) by Jakub Antalik, under its own license (see `src/transitions.css`).
