# Atheer

Atheer is a care agent for families that look after an elderly relative. People talk or write to it, in
Arabic or English, and it gets things done:

- **"Remind me to take my tablet at eight"** puts a reminder in the schedule, and "I took my tablet" marks
  it as done.
- **"Tell Sara I need milk"** goes to the family chat, and to Sara's phone even when Atheer is closed there.
- **"I fell and I can't get up"** alerts the whole family. When someone taps "I'm on my way", the person
  waiting for help sees and hears who is coming.

It shows everything it did, with an Undo button for whatever can be taken back. The family also shares a
schedule, notes, a chat and a map.

**Open it at <https://pelle-dead-ohlin.github.io/Atheer-/>**

## How the agent works

1. The page sends what was said to the server, with today's schedule and the latest notes.
2. The AI (Gemini) answers, or asks for one of its tools: add a reminder, mark one as done, message the
   family, write a note, alert the family, or take back something it did.
3. The page checks what the AI asks for, does it with the rights of the person who is signed in, and tells
   the AI what came of it. The AI never touches the family's data itself.

Help must not depend on the AI. If it fails, or takes longer than ten seconds, words that sound like an
emergency still alert the family. That check is in the page itself, in English and Arabic. Atheer gives no
advice about medicine, and never claims to have phoned anyone.

## Where it runs

- **The page** is on GitHub Pages. Every change to `main` updates it
  ([pages.yml](.github/workflows/pages.yml)).
- **The AI and the notifications** run on the Google AI Studio site,
  <https://atheer-family-care.ai.studio>, which keeps the Gemini key private. Keep that site published, and
  republish it after changing `server.ts` or `server/`. Until then the page works with the older version: it
  answers, but does nothing, and nothing reaches closed phones.
- **Accounts and family data** are in Firebase.

Atheer is a web app, and there is nothing to install. On an iPhone or iPad, notifications only arrive while it is
closed if it has been added to the home screen (Share, then Add to Home Screen) and is opened from there.

## Tests

`npm test` checks the agent, its tools, the emergency words and the server. `npm run lint` checks the types.
