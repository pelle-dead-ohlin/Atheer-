<p align="center">
  <a href="https://pelle-dead-ohlin.github.io/Atheer-/"><img src="docs/images/0-atheer.png" alt="Atheer, a helper for the whole family. “Did Mum take her tablet?” A phone shows: Good afternoon, Fatima. Cholesterol tablet. Done." width="100%"></a>
</p>

# Atheer helps families look after Mum and Dad

### It is a helper on your phone. It reminds an older person about tablets, asks how they are, and tells the family when something needs them.

### You talk to it, the way you talk to a person.

<p align="center">
  <a href="https://pelle-dead-ohlin.github.io/Atheer-/"><img src="docs/images/try.png" alt="Try Atheer now" width="70%"></a>
</p>

### 1. Press the green button above.
### 2. Press “Try the sample family”.
### 3. Look around. The family is made up, so you can press everything.

No account, and nothing to install. You start as Sara, the daughter. To see her mother’s screen, press the black bar at
the top, and then **Be Fatima**.

---

## Easy to see, easy to press

<img src="docs/images/1-simple.png" alt="One thing at a time. Large letters and large buttons. When a tablet is due, press Done. The black button for help is at the bottom." width="100%">

### Keep Atheer open on the phone, so that the reminders can come.

## Talk to it

<img src="docs/images/2-talk.png" alt="Just say it. “Remind me to take my tablet at eight.” I will remind you. “Tell Sara I need milk.” Sent to your family. Talk or write, in English or Arabic." width="100%">

### Said something wrong? Say “no, I meant nine”, or press Undo.

Only a message or a call for help can’t be taken back.

## Your family knows

<img src="docs/images/3-family.png" alt="Did Mum forget a tablet? Atheer tells the family. One person says “I’ll check”, and the others see it. It also says when a medicine is running low: about 4 days left." width="100%">

### Nobody has to phone five times a day to ask.

## When you need help

<img src="docs/images/4-help.png" alt="“I fell and I can’t get up.” First, her daughter Sara sees it and can press “I’m on my way”. Then Fatima sees: Sara is on the way." width="100%">

### Say “I fell and I can’t get up”. Or press “I need assistance”, and then “Alert family”.

> [!IMPORTANT]
> **Atheer does not call an ambulance.** In danger, phone the emergency number first.
>
> Your family sees the alert when they have Atheer open, or have turned on alerts. Phone them too, in case nobody sees it.

## In Arabic too

<img src="docs/images/5-arabic.png" alt="The same screen in Arabic. The buttons and the voice are in Arabic too. One press changes the language." width="100%">

---

## Who is it for?

👵 **You are older.** You want to stay in your own home, and do things yourself.

👩 **You have an older parent.** You want to know that they are well.

👨‍👩‍👧 **You share the care.** You want to see who is doing what, so that nobody does it twice, or not at all.

## Questions people ask

### Do I need to be good with phones?
No. You can talk to it, and someone in the family can set it up.

### How do we start with our own family?
One person opens Atheer, makes an account, and chooses **Start a new family**. Atheer gives a code. The others choose
**Join with a code**.

### Which phones does it work on?
Atheer is a web page, so it opens in the browser of an iPhone, an Android phone, a tablet or a computer. To get alerts
on an iPhone, first add Atheer to the home screen.

### What does it cost?
Nothing today.

### Does it tell me which medicine to take?
No. Ask your doctor or pharmacist. Atheer only reminds you of what you or your family put in.

### Who can see what I say?
In Atheer, only your own family. The AI, Google’s Gemini, gets only what it needs for your question. It never sees the
family chat, or where you are. **What Atheer can see**, on the first page, tells you everything.

### Is it finished?
Not yet. It works, and you can try it today, but it is a first version. Please do not rely on it alone.

---

<details>
<summary><b>More about what Atheer does</b></summary>

<br>

Say “I took my tablet”, and it is marked as done. When someone taps “I’m on my way”, the person waiting sees and hears
who is coming. The family also shares a schedule, notes, a chat and a map.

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

</details>

<details>
<summary><b>For developers: how it works, privacy, where it runs, tests</b></summary>

<br>

### How the agent works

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

### Privacy

The AI gets only what it needs for each request, never the chat or where anyone is, and every answer shows what
it looked at. "What Atheer can see", on the first page and in the family menu, tells the family all of it. If
you change what the AI gets ([looks.ts](src/lib/looks.ts)) or who may read what
([firestore.rules](firestore.rules)), change those words too.

Use a Gemini key from a Google project with billing switched on before real families use Atheer. With a free
key, [Google's terms](https://ai.google.dev/gemini-api/terms) let it use what is sent to improve its products.

### Where it runs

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

### Tests

`npm test` checks the agent, its tools, the check-in, the history of the medicines, which of them nobody marked,
the count of the tablets, the sample family, the emergency words and the server. `npm run lint` checks the types.

</details>

---

<p align="center"><b>Made by</b><br>Khalifa Alameri · Yousuf Alremeithi · Thani Almarzooqi<br>Mohamed Alyassi · Mansoor Alhammadi · Abdallah Alfawaeer</p>
