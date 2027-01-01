# Atheer

Atheer is a care agent for families that look after an elderly relative. People talk or write to it, in
Arabic or English, and it gets things done:

- **"Remind me to take my tablet at eight"** puts a reminder in the schedule, and "I took my tablet" marks
  it as done.
- **"Tell Sara I need milk"** goes to the family chat, and to Sara's phone even when Atheer is closed there.
- **"I fell and I can't get up"** alerts the whole family. When someone taps "I'm on my way", the person
  waiting for help sees and hears who is coming.

It also starts things by itself:

- **Every day it asks how they are**, out loud, at a time the family sets. The family gets the answer in one
  line. If nobody answers, Atheer asks once more after 15 minutes, and 15 minutes later it alerts the family.
- **Every week it sums up** the medicines, the notes and the calls for help. The same week fits on one page to
  print for a doctor.
- **When a medicine has not been marked for an hour**, the family hears about it. Someone in the family can
  say "I'll check on ...", so that the others know.
- **When about five days of a medicine are left**, it warns the family, and again at two days. Someone can say
  "I'll get it". It needs somebody to have counted the tablets: without a count there is no warning. The count can
  come from a photo, by hand or by voice ("I bought 30").
- **When a medicine is often marked late**, it suggests a better time. Someone in the family decides.
- **From a photo of a medicine box or a prescription** it drafts the reminders. Nothing is saved before someone
  in the family has checked them.

It shows everything it did, with an Undo button for whatever can be taken back. The family also shares a
schedule, notes, a chat and a map.

**Open it at <https://pelle-dead-ohlin.github.io/Atheer-/>**, and press "Try the sample family" to look around
in a made-up family without an account.

## How the agent works

1. The page sends what was said to the server, with two names, the day and the time. When the words already say
   what they are about, such as the schedule, it sends that along.
2. The AI (Gemini) answers, or asks for one of its tools. It can look at the schedule, the notes, the last
   seven days or the names in the family. It can add a reminder, mark one as done, note how many tablets there
   are, message the family, write a note, alert the family, or take back something it did. For someone who helps,
   it can also show the family that they will check on a missed medicine or buy more.
3. The page checks what the AI asks for, does it with the rights of the person who is signed in, and tells
   the AI what came of it. The AI never touches the family's data itself.

Help must not depend on the AI. If it fails, or takes longer than ten seconds, words that sound like an
emergency still alert the family. That check is in the page itself, in English and Arabic. Atheer gives no
advice about medicine, and never claims to have phoned anyone.

Nobody should have to wait long for an answer. The server sleeps when it is not used, so the page wakes it as soon
as someone opens the conversation. An action and the words for it come in one trip to the AI, and the page only says
those words once it has worked. The voice is played while the rest of it is still being made.

## Privacy

The AI gets only what it needs for each request, never the chat or where anyone is, and every answer shows what
it looked at. "What Atheer can see", on the first page and in the family menu, tells the family all of it. If
you change what the AI gets ([looks.ts](src/lib/looks.ts)) or who may read what
([firestore.rules](firestore.rules)), change those words too.

Use a Gemini key from a Google project with billing switched on before real families use Atheer. With a free
key, [Google's terms](https://ai.google.dev/gemini-api/terms) let it use what is sent to improve its products.

## Where it runs

- **The page** is on GitHub Pages. Every change to `main` updates it
  ([pages.yml](.github/workflows/pages.yml)).
- **The AI and the notifications** run on the Google AI Studio site,
  <https://atheer-family-care.ai.studio>, which keeps the Gemini key private. Keep that site published, and
  republish it after changing `server.ts` or `server/`. Until then the page works with the older version: it
  answers, but does nothing, reads no photos, writes no summaries, and nothing reaches closed phones. Afterwards,
  check in Firebase that the rules are still the ones in `firestore.rules`: AI Studio can overwrite them.
- **Accounts and family data** are in Firebase. Sample families are marked with `sample: true`.

Atheer is a web app, and there is nothing to install. The daily check-in and the reminders need Atheer to be open
on the device of the person being cared for. The news of a medicine that nobody marked, and the warning that one
runs low, need Atheer to be open on at least one device of the family. On an iPhone or iPad, notifications only
arrive while it is closed if it has been added to the home screen (Share, then Add to Home Screen) and is opened
from there.

## Tests

`npm test` checks the agent, its tools, the check-in, the history of the medicines, which of them nobody marked,
the count of the tablets, the sample family, the emergency words and the server. `npm run lint` checks the types.
