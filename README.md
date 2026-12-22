# Fix yesterday

A working prototype: a freelancer repairs yesterday's time record on a laptop, and the phone agrees.

**[Open the prototype](https://bourdonner.github.io/toggl-assignment/)**

Everything is fake data and frontend only. The phone is a second screen in the same page. Reloading starts over.

## What to try
Use the dark bar at the top. It is not part of the product.

1. **Phone online.** Answer the three questions and watch the phone change with you.
2. **Phone ended the timer offline: same time.** Fix yesterday with 17:00, then turn the phone's signal on. The two edits join.
3. **Phone ended the timer offline: other time.** Do the same. Now both devices ask which time is right.

## Rules the record follows
- The app never fills time on its own. The plan is shown as a hint, and nothing is preselected.
- Every answer shows the new total before it is saved.
- If two devices disagree, the entry stays out of the total until the person chooses. The newest edit does not win silently.
- A device only gets a message about changes made on the other one.
- Every change stays in the history and can be undone from either device.

## Assumptions
- The person remembers enough of yesterday to answer, with the plan as a cue.
- The work is for one client at one hourly rate, and two tasks at once are billed once.
- The timer belongs to a client call.

## Not built
Conflicts in anything but the timer's end, several separate stretches inside the empty time, invoices, and a native phone app.

## Run it
```
npm install
npm run dev
npm test                               # record rules
npm run build && npm run preview       # then, in another terminal:
npm run test:e2e                       # full flows and accessibility, needs Microsoft Edge
```

Built with React and [Mantine](https://mantine.dev), and written with Claude Code. The rules live in `src/model.ts`, apart from the interface.
