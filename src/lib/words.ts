// Every word Atheer shows, in both languages. `ar` has the type of `en`, so a missing word stops the type check.
//
// Arabic: avoid forms that depend on whether the person is a man or a woman, because the app does not know.
// Digits stay 0-9 in both: the Arabic zero is a small dot, which is hard to see with weak eyesight.

export type Lang = 'en' | 'ar';

/** Keeps a name, or anything else a person typed, in its own direction inside a sentence. */
const own = (text: string) => `\u2068${text}\u2069`;

const count = (n: number, one: string, many: string) => (n === 1 ? one : many);

const arabicForm = new Intl.PluralRules('ar');
/** Arabic counts differently for one, two, 3-10, 11-99 and round hundreds. */
function arabicCount(n: number, one: string, two: string, few: string, many: string, other: string) {
  return { zero: other, one, two, few, many, other }[arabicForm.select(n)];
}

const en = {
  lang: 'en' as Lang,
  dir: 'ltr' as 'ltr' | 'rtl',
  other: 'العربية', // the other language, in its own name
  otherLang: 'ar' as Lang,

  title: 'Atheer Family Care', app: 'Atheer', familyCare: 'Family Care', loading: 'Opening Atheer…', noConnection: 'No connection. Atheer will open as soon as it’s back.',
  close: 'Close', cancel: 'Cancel', back: 'Back', on: 'On', off: 'Off', show: 'Show', hide: 'Hide', save: 'Save', saving: 'Saving…',
  ok: 'OK', yes: 'Yes', comma: ', ', you: 'you',
  dark: 'Dark colours', buttons: 'Language, voice and chat', chat: 'Chat', talkTo: 'Talk to Atheer',

  // ---- Family screen
  overview: 'Family Overview',
  noAlerts: 'No open alerts',
  openAlerts: (n: number) => count(n, '1 open alert', `${n} open alerts`),
  missed: (n: number) => count(n, '1 reminder not marked done', `${n} reminders not marked done`),
  due: (n: number) => count(n, '1 reminder due now', `${n} reminders due now`),
  clear: 'Nothing needs you right now',
  nextIs: (title: string, time: string) => `Next is ${own(title)} at ${time}.`,
  caringFor: 'Caring for',
  nobodyYet: 'Nobody to care for yet',
  nobodyYetText: 'When the person you care for joins with your family code, their day shows here.',
  seeCode: 'See the family code',

  // ---- Schedule
  schedule: 'Care schedule', today: 'Today', later: 'Later today', comingUp: 'Coming up',
  edit: 'Edit', finish: 'Finish', add: 'Add a reminder', undo: 'Undo', done: 'Done',
  kind: { medication: 'Medicine', appointment: 'Appointment', 'check-in': 'Check-in' },
  notMarked: 'Not marked done', dueNow: 'Due now', tomorrow: 'Starts tomorrow', anyTime: 'Any time',
  mayHaveMissed: (name: string) => `${own(name)} may have missed it.`,
  waitingFor: (name: string) => `Waiting for ${own(name)}.`,
  markDone: 'Mark as done', markOne: (title: string) => `Mark “${own(title)}” as done`,
  doneBy: (name: string) => `Done by ${own(name)}`, doneByYou: 'Done by you',
  nothingScheduled: 'Nothing scheduled.', nothingLater: 'Nothing else today.',
  count: (done: number, total: number) => `${done} of ${total} done`,
  localTime: (name: string, time: string) => `Times are ${own(name)}’s local time, now ${time}.`,
  remove: (title: string) => `Remove “${own(title)}”`,
  removeAsk: (title: string) => `Remove “${own(title)}” from the schedule?`, removeYes: 'Remove', removeKeeps: 'What was marked so far is kept.',
  snooze: 'Remind me in 10 minutes', snoozed: (time: string) => `You’ll be reminded again at ${time}.`,
  moreWaiting: (n: number) => `${n} more waiting`,
  reminderAt: (time: string) => `Reminder for ${time}`,

  newReminder: 'New reminder', newReminderFor: (name: string) => `New reminder for ${own(name)}`,
  what: 'What is it for?', whatExample: 'For example, morning tablet',
  type: 'Kind', repeats: 'How often', daily: 'Every day', once: 'Once', time: 'Time', date: 'Date', addToSchedule: 'Add to the schedule',

  // ---- Map and location
  map: 'Family map', openMap: 'Open map', zoomIn: 'Zoom in', zoomOut: 'Zoom out', googleMaps: 'Open in Google Maps',
  centre: (name: string) => `Centre on ${own(name)}`,
  closest: (name: string, far: string) => `${own(name)} is closest, ${far} away`,
  youClosest: (far: string) => `You are closest, ${far} away`,
  nobodySharing: 'No family member is sharing their location.',
  notSharing: (name: string) => `${own(name)} isn’t sharing a location. “Share my location” on their own screen turns it on.`,
  updatedNow: 'Updated just now', lastSeen: (name: string, ago: string) => `${own(name)} was last seen ${ago}.`,
  // Pieces of a line about one person, joined with commas
  person: {
    you: 'you', family: 'family member', elderly: 'being cared for', away: (far: string) => `${far} away`,
    locationOn: 'location on', locationOff: 'location off', now: 'updated just now', seen: (ago: string) => `last seen ${ago}`,
  },
  share: 'Share my location', shareOn: 'Your family can see where you are while Atheer is open.', shareOff: 'Turn it on to let your family see where you are.',
  locationProblem: {
    unsupported: 'This device cannot share its location.',
    blocked: 'Location is blocked. Allow it for Atheer in your browser settings.',
    searching: 'Looking for your location…',
  },

  // ---- Notes
  notes: 'Notes', addNote: 'Add a note', allNotes: 'See all notes', earlierNotes: 'See earlier notes',
  noNotes: 'No notes yet.', newNote: 'New note', noteLabel: 'What happened?', noteExample: 'Medicine given, meal eaten…', saveNote: 'Save note',
  familyNote: 'Family note', noteBy: (who: string, at: string) => `${own(who)}, ${at}`,

  // ---- Asking for help
  help: {
    manual_sos: (name: string) => `${own(name)} asked for help`,
    emergency_services: (name: string) => `${own(name)} needs the emergency services`,
    voice_emergency: (name: string) => `Atheer heard a possible emergency: ${own(name)}`,
    unresponsive: (name: string) => `${own(name)} did not answer the check-in`,
    fall: (name: string) => `Possible fall: ${own(name)}`,
    missed_medication: (name: string) => `Missed medicine: ${own(name)}`,
  },
  someone: 'Someone',
  sentToday: (time: string, ago: string) => `Sent at ${time}, ${ago}`, sent: (at: string) => `Sent ${at}`,
  openMaps: 'Open location in Maps', clearAlert: 'Clear alert', clearing: 'Clearing…',
  helpNote: 'Everyone in the family sees this until someone clears it.',
  helpNeeded: 'Atheer: help needed', see: 'See',
  helpAnswer: 'Tap to open Atheer and answer.', // on a phone where it is closed
  goingButton: 'I’m on my way', notGoing: 'I can’t go after all', youGoing: 'You are on the way.',
  going: (name: string, far?: string) => `${own(name)} is on the way${far ? `, ${far} away` : ''}.`,

  assist: 'I need assistance',
  helpAsk: 'Ask your family for help?', alertFamily: 'Alert family',
  helpText: 'Your family gets an alert in Atheer, with your location if this device allows it.',
  helpTextCall: 'Both also alert your family in Atheer, with your location if this device allows it.',
  noCall: 'Atheer does not call an ambulance.',
  call: (number: string) => `Call ${own(number)}`, ifNothing: (number: string) => `If nothing opens, dial ${own(number)} on any phone.`,
  sending: 'Alerting your family…',
  alertSent: 'Alert sent', alertSentText: 'Your family sees it when they have Atheer open, so phone them too if you need them now.',
  alertReached: (names: string) => `Sent to the phones of ${own(names)}. Phone them too if nobody answers.`,
  alertFailed: 'The alert was not sent', alertFailedText: 'Your family could NOT be alerted. Please phone them.', alertAgain: 'Try the alert again',
  myAlert: 'Your family has been alerted', myAlertText: (at: string) => `Sent ${at}. It stays open until a family member clears it.`,

  // ---- Family panel
  familyOf: (name: string) => `${own(name)}’s family`, myFamily: 'My family',
  alertsOn: 'Turn on alerts', alertsOnText: 'Get calls for help and messages on this device, also when Atheer is closed.',
  sound: 'Alerts', soundText: 'Calls for help and messages on this device.', turnOn: 'Turn on',
  // What this device gets once they are on
  reach: {
    closed: 'On, also when Atheer is closed.',
    open: 'On while Atheer is open.',
    homeScreen: 'On while Atheer is open. To get them when it is closed too: tap Share, then “Add to Home Screen”, and open Atheer from there.',
    blocked: 'On while Atheer is open. This browser blocks notifications. Allow them for Atheer in its settings to get them when it is closed too.',
  },
  code: 'Family code', codeText: 'Anyone who has the code can join. If you make a new one, the old one stops working.', hidden: 'Hidden',
  copy: 'Copy', copied: 'Copied', newCode: 'Make a new code',
  newCodeAsk: 'Make a new family code? The current one stops working. Everyone already in the family stays.', newCodeYes: 'Make a new code',
  emergencyNumber: 'Emergency number', change: 'Change', numberAsk: 'Which number should the emergency button call?', numberWrong: 'Please enter a phone number, for example 998.',
  signOut: 'Sign out',

  // ---- Chat
  familyChat: 'Family chat', message: 'Message the family', send: 'Send', onItsWay: 'Sending…', noMessages: 'No messages yet.', latest: 'The latest 50 messages',

  // ---- Talk to Atheer
  speakIn: 'Speak in', earlier: 'Earlier', more: 'Show more', noTalks: 'Nothing yet. What you ask Atheer shows here.',
  talk: {
    ready: 'Ready when you are', waiting: 'Waiting for the microphone…', listening: 'Listening…', thinking: 'Thinking…',
    start: 'Tap to talk', stop: 'Tap to stop',
    noSpeech: 'I didn’t hear anything. Try again?',
    blocked: 'The microphone is blocked. Allow it for Atheer in your browser settings.',
    offline: 'The connection was lost. Please try again.',
    failed: 'Could not start the microphone.',
    unsupported: 'This browser can’t listen. Please use Chrome or Edge.',
    unreachable: 'I couldn’t reach Atheer. Please try again.',
    kept: 'I can’t answer right now. Your words are saved for your family.',
    alerted: 'I’m alerting your family now.', did: 'Done.',
    write: 'Write instead', speak: 'Talk instead', writeTo: 'Write to Atheer',
    canAsk: 'You can say, for example:',
    examples: {
      elderly: ['Remind me to take my tablet at eight', 'I took my tablet', 'Tell my family that I need milk'],
      family_member: ['How was the week?', 'Eye doctor on Thursday at ten', 'Write down that lunch went well'],
    },
  },
  // What Atheer did
  did: {
    reminder: (title: string, at: string) => `Added: ${own(title)}, ${at}`,
    done: (title: string) => `Marked as done: ${own(title)}`,
    message: (text: string) => `Sent to the family: “${own(text)}”`,
    note: (text: string) => `Added a note: “${own(text)}”`,
    alert: 'Asked the family for help',
    check: 'Will check on this', checkBack: 'Taken back: checking on this',
    buy: (title: string) => `Will buy: ${own(title)}`, stock: (title: string, n: number) => `Counted: ${own(title)}, about ${n} left`,
    back: (what: string) => `Taken back: ${own(what)}`,
  },
  until: (day: string) => `until ${day}`, everyDay: (time: string) => `every day at ${time}`, onDay: (day: string, time: string) => `${day} at ${time}`,
  throughAtheer: 'through Atheer',
  // What it looked at for an answer
  lookedAt: (what: string) => `Looked at ${what}`,
  look: { schedule: 'the schedule', notes: 'the latest notes', week: 'the last seven days', family: 'who is in the family' },

  // ---- The daily check-in, which Atheer starts itself
  checkIn: {
    title: (hour: number): string => (hour < 12 ? 'Morning check-in' : 'Daily check-in'),
    offer: (name: string) => `Atheer can ask ${own(name)} every day how things are, and tell you.`,
    every: (time: string) => `Every day at ${time}`,
    setUp: 'Set a time', at: 'What time should Atheer ask?', turnOff: 'Turn it off',
    how: (name: string) => `Atheer asks out loud and listens, on ${own(name)}’s own device. You get the answer in one line. If nobody answers, it asks once more after 15 minutes, and 15 minutes later it alerts the family. Atheer has to be open on that device, with reminders turned on.`,
    ask: (name: string, hour: number): string => `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${name}. How are you today?`,
    fine: 'I’m fine', isFine: (name: string) => `${own(name)} is fine.`, thanks: 'That is good to hear. I will tell your family.',
    quiet: (name: string) => `${own(name)} is there, but didn’t want to answer.`,
    from: (name: string) => `Check-in with ${own(name)}`,
    told: 'Your family has been told that you have not answered yet.',
  },

  // ---- Medicines nobody has marked, and tablets that run out. "Not marked" is all Atheer knows: never "not taken"
  care: {
    missedTitle: 'Not marked as taken', missedLine: (name: string, titles: string) => `${own(name)} may have missed: ${own(titles)}`,
    missedPush: (name: string, time: string, titles: string) => `${own(name)} may have missed, at ${time}: ${own(titles)}`, // it can arrive late
    mayHaveMissed: (name: string) => `${own(name)} may have missed these medicines.`, // for one: `mayHaveMissed` in the schedule
    check: (name: string) => `I’ll check on ${own(name)}`, checking: (who: string) => `${own(who)} is checking`,
    youChecking: 'You are checking', stop: 'I can’t after all',
    taken: 'Taken', markedBy: (who: string, time: string) => `Marked by ${own(who)} at ${time}`,
    lowTitle: 'Running low',
    lowText: (title: string, days: number) => `${own(title)}: ${days < 1 ? 'less than a day' : `about ${days} ${count(days, 'day', 'days')}`} left`,
    buy: 'I’ll get it', buying: (who: string) => `${own(who)} will get it`, youBuying: 'You will get it',
    bought: 'Bought it', howManyBought: 'How many did you buy?',
    count: 'How many are there now?', each: 'Taken each time',
    optional: 'Optional. Atheer then warns you before they run out.',
    left: (n: number) => `about ${n} left`,
    slow: 'The connection is slow. This should be saved once the connection is back, as long as Atheer stays open. You don’t need to enter it again.',
    countedSince: 'Somebody has counted these tablets since then. That count stays.',
  },

  // ---- What Atheer can see. Privacy.tsx says what these words have to agree with.
  privacy: {
    title: 'What Atheer can see, and who sees it', link: 'What Atheer can see',
    talk: 'Everyone in your family can read what you tell Atheer.',
    intro: 'Everyone in a family sees the same things, and nobody outside it does. The AI, Google’s Gemini, starts with your name, the name of the person being cared for, the day and the time. Everything else is looked up only when your question needs it. Under each answer you see what was looked at.',
    family: 'The family', ai: 'The AI',
    items: [
      { what: 'What you say or write to Atheer', family: 'Can read it, with the answer.', ai: 'Gets your words, and what was said just before.' },
      { what: 'The schedule and the medicines', family: 'Sees them, what was marked and when, how many tablets are left, and who is taking care of it.', ai: 'Looks at them and at how many tablets are left, and for how many days, when it needs them for an answer. It learns whether someone will buy more, but not who. It gets the last two weeks for the weekly summary.' },
      { what: 'Notes about how someone is', family: 'Can read them.', ai: 'Looks at the latest ten when it needs them, and gets those of the week for the weekly summary. It learns whether the family wrote them, but not who.' },
      { what: 'The family chat', family: 'Can read it.', ai: 'Never sees it. It writes a message there only when you ask for one.' },
      { what: 'Where someone is', family: 'Sees it while that person has “Share my location” on, and when the person being cared for calls for help.', ai: 'Never gets it.' },
      { what: 'A call for help', family: 'Everyone gets it at once, with the words that raised it.', ai: 'Gets the day and the words for the weekly summary, but not the place.' },
      { what: 'A photo of a medicine', family: 'Does not get it.', ai: 'Reads it once. Atheer does not keep it.' },
      { what: 'Other names', family: 'Sees everyone’s name.', ai: 'Gets them when it looks who is in the family, or when they are in a note.' },
    ],
    moreTitle: 'Good to know',
    more: [
      'Atheer is not listening all the time. It listens after you tap, or after it has asked how you are, and the screen shows it.',
      'Your browser turns what you say into words. Many browsers send the sound to their maker for that, such as Google for Chrome. Atheer only gets the words.',
      'Everything is kept in Google’s Firebase. In Atheer, only people who joined with the family code can open it. Whoever runs Atheer could reach it there.',
      'Notifications are locked on their way, so the companies that pass them on, such as Google and Apple, can’t read them.',
      'Not possible yet: taking someone out of a family, and deleting a family. So give the family code only to people you trust. You can replace it at any time.',
    ],
    terms: 'What Google does with what the AI gets',
  },

  // ---- The sample family
  sample: {
    looking: 'Just looking?', lookingText: 'Step into a made-up family. Sara looks after her mother Fatima. You need no account, and nobody in it is real.',
    start: 'Try the sample family', starting: 'Setting up the family…', failed: 'That didn’t work. Please check your connection and try again.',
    you: (name: string) => `Sample family: you are ${name}.`, more: 'Switch, or see what to try',
    title: 'The sample family', about: 'Fatima, her daughter Sara and her son Omar are made up. Everything works as it does for a real family, so change whatever you like.',
    become: (name: string) => `Be ${name}`, beside: (name: string) => `Open ${name}’s screen in a new tab`,
    tryThis: 'What to try',
    ideas: [
      'As Fatima, write “I fell in the kitchen”, and watch Sara’s screen.',
      'As Fatima, tell Atheer “Remind me to water the plants at six”, or “Tell Sara I need milk”.',
      'As Sara, move the daily check-in to the next minute. Then Atheer asks Fatima how she is.',
      'As Sara, add a reminder from a photo of a medicine box.',
      'As Sara, see the week, and print the page for the doctor.',
      'As Sara, tap “I’ll check on Fatima” or “I’ll get it” on the amber cards.',
    ],
    leave: 'Leave the sample family',
  },

  // ---- Reminders from a photo
  photo: {
    fromPhoto: 'Read it from a photo', fromPhotoText: 'Of the box, the label or the prescription. You check it before anything is saved.',
    title: 'From a photo', alt: 'Your photo', reading: 'Atheer is reading the photo…',
    privacy: 'The photo goes to Google’s AI to be read. Atheer does not keep it.',
    check: 'Check every line against the photo. Atheer can misread, and nothing is saved until you add it.',
    nothing: 'Atheer found no medicine on this photo. Try again from closer, with more light.',
    failed: 'Atheer can’t read photos right now. You can add the reminder by hand.',
    unreadable: 'This photo can’t be opened here. Please try another one.',
    another: 'Another photo', byHand: 'Add it by hand',
    name: 'Medicine and dose', label: 'On the photo:', times: 'Every day at',
    suggested: 'There are no times on the photo. These are a suggestion.',
    notPrinted: 'The photo does not say how often. Add a time only if it is for every day.',
    someDays: 'This is not for every day, so Atheer adds nothing for it. You can add it by hand for each day it is taken.',
    whenNeeded: 'Only when needed, so there is nothing to remind of.',
    addTime: 'Add a time', removeTime: (time: string) => `Remove ${time}`, lastDay: 'Last day', include: 'Add this medicine',
    printed: 'This is the number on the photo. Change it if there are more or fewer now.',
    add: (n: number): string => (n === 1 ? 'Add 1 reminder' : `Add ${n} reminders`),
  },

  // ---- The last seven days
  week: {
    title: 'The last 7 days', see: 'See the week',
    marked: (n: number, of: number) => `${n} of ${of} doses marked`,
    late: (n: number) => `${n} late`,
    answered: (n: number, of: number) => `${n} of ${of} check-ins answered`,
    states: { taken: 'Marked', late: 'Marked late', missed: 'Not marked', none: 'Not planned' },
    on: (day: string, what: string, at?: string) => `${day}: ${what}${at ? `, ${at}` : ''}`,
    usual: (time: string) => `Usually marked around ${time}.`, removed: 'No longer in the schedule.',
    lateIs: 'Late means marked on their own device more than 30 minutes after the time.',
    calls: 'Calls for help',
    byAtheer: (from: string, to: string) => `Written by Atheer about ${from} to ${to}`,
    write: 'Let Atheer write a summary', again: 'Write it again', writing: 'Atheer is writing the summary…',
    failed: 'Atheer can’t write it right now. The days below are up to date.',
    better: (title: string, time: string, now: string) => `“${own(title)}” is planned at ${now}, but is usually marked around ${time}.`,
    move: (time: string) => `Move it to ${time}`, keep: (time: string) => `Keep ${time}`,
    askFirst: 'If the time matters for this medicine, ask the doctor or pharmacist first.',
    doctor: 'For the doctor', doctorText: 'These 7 days on paper: medicines, notes and calls for help.',
    language: 'Language on paper', print: 'Print or save as PDF',
  },
  sheet: {
    title: (name: string) => `${own(name)}: medicines and notes`, period: (from: string, to: string, printed: string) => `${from} to ${to}. Printed on ${printed}.`,
    short: 'In short', shortBy: 'Written by Atheer, an AI, from the marks and notes below. Please check it against them.',
    medicines: 'Medicines', medicine: 'Medicine', planned: 'Planned', total: 'Marked',
    noMedicines: 'No medicines were planned in these days.',
    key: '✓ marked by the family. A time: marked at that time on the person’s own device. ✗ not marked. Empty: not planned that day. In bold: more than 30 minutes late, or not marked.',
    notes: 'Notes', noNotes: 'No notes in these days.', noCalls: 'None in these days.',
    limits: 'This shows what was marked in Atheer. A medicine can have been taken without being marked, or marked without being taken.',
  },

  // ---- The elderly person's own screen
  greeting: (hour: number): string => (hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,'),
  feel: 'How are you feeling today?', sayIt: 'Say it', writeIt: 'Write it',
  youSaid: (at: string) => `You said ${at}:`, youSaidToday: (time: string) => `You said at ${time}:`, nothingSaid: 'No check-ins yet.',
  remindersOn: 'Turn on reminders', remindersOnText: 'Plays a sound and keeps the screen on. Leave Atheer open to hear them.',
  soundBack: 'Turn the sound back on', soundBackText: 'Needed once each time Atheer is opened.',

  // ---- When a save does not work
  fail: {
    done: 'Could not mark this as done.', undo: 'Could not undo this.', remove: 'Could not remove this.', save: 'Could not save this.',
    clear: 'Could not clear the alert.', code: 'Could not change the code.', number: 'Could not change the number.', send: 'Could not send this.',
  },
  again: 'Please try again.',

  // ---- Sign-in
  signIn: {
    tagline: 'Reminders, messages and location for the whole family',
    google: 'Continue with Google', or: 'or use an email or username',
    login: 'Email or username', password: 'Password', hint: 'At least 8 characters. Without an email, a forgotten password can’t be reset.',
    submit: 'Sign in', create: 'Create account', haveAccount: 'I have an account', newAccount: 'Create an account', forgot: 'Forgot password?',
    emailFirst: 'Enter your email first, then press “Forgot password?” again. An account with only a username has no email to send a reset link to.',
    resetSent: 'If this email has a password account, a reset link is on its way.',
  },
  signInError: {
    wrong: 'That login or password is not right.',
    taken: 'That email or username is taken. Sign in instead, or use Google if you joined with it.',
    login: 'Use a full email address, or a username with only English letters, numbers, dots and dashes.',
    tooMany: 'Too many tries. Please wait a few minutes.',
    offline: 'No connection. Check your internet and try again.',
    popup: 'Your browser blocked the Google window. Allow pop-ups and try again.',
    weak: 'Please choose a longer password.',
    other: 'Could not sign in. Please try again.',
  },

  // ---- First visit
  setup: {
    welcome: 'Welcome to Atheer', first: 'First, a little about you', name: 'Your name', nameExample: 'For example, Sara Hassan',
    who: 'Which one are you?', family: 'Family member', familyText: 'I help look after someone', elderly: 'Being cared for', elderlyText: 'My family looks after me',
    next: 'Next', yourFamily: 'Your family', choose: 'Start a new family here, or join one with its code.',
    start: 'Start a new family', join: 'Join with a code',
    familyName: 'Name for this family', familyNameExample: 'For example, Hassan family',
    codeText: '8 letters and numbers. Anyone in the family can find it in Atheer, under the round initial at the top.',
    startButton: 'Start this family', joinButton: 'Join this family', working: 'Setting up…',
    signedInAs: (account: string) => `Signed in as ${own(account)}.`, signedIn: 'Signed in.', another: 'Use another account',
    codeNotFound: 'That family code was not found. Check it, and ask a family member to open Atheer once if it still fails.',
    failed: 'Atheer couldn’t save this. Check the details and try again.',
  },
};

export type Words = typeof en;

const ar: Words = {
  lang: 'ar', dir: 'rtl', other: 'English', otherLang: 'en',

  title: 'أثير، رعاية العائلة', app: 'أثير', familyCare: 'رعاية العائلة', loading: 'جارٍ فتح أثير…', noConnection: 'لا يوجد اتصال بالإنترنت. سيُفتح أثير تلقائيًا عند عودة الاتصال.',
  close: 'إغلاق', cancel: 'إلغاء', back: 'رجوع', on: 'مفعّل', off: 'متوقف', show: 'إظهار', hide: 'إخفاء', save: 'حفظ', saving: 'جارٍ الحفظ…',
  ok: 'حسنًا', yes: 'نعم', comma: '، ', you: 'أنت',
  dark: 'ألوان داكنة', buttons: 'اللغة والصوت والمحادثة', chat: 'المحادثة', talkTo: 'التحدث إلى أثير',

  overview: 'نظرة على العائلة',
  noAlerts: 'لا توجد تنبيهات مفتوحة',
  openAlerts: n => arabicCount(n, 'تنبيه واحد مفتوح', 'تنبيهان مفتوحان', `${n} تنبيهات مفتوحة`, `${n} تنبيهًا مفتوحًا`, `${n} تنبيه مفتوح`),
  missed: n => arabicCount(n, 'تذكير واحد لم يتم تأكيده', 'تذكيران لم يتم تأكيدهما', `${n} تذكيرات لم يتم تأكيدها`, `${n} تذكيرًا لم يتم تأكيدها`, `${n} تذكير لم يتم تأكيدها`),
  due: n => arabicCount(n, 'تذكير واحد حان وقته', 'تذكيران حان وقتهما', `${n} تذكيرات حان وقتها`, `${n} تذكيرًا حان وقتها`, `${n} تذكير حان وقتها`),
  clear: 'لا شيء ينتظرك الآن',
  nextIs: (title, time) => `التالي: ${own(title)} الساعة ${time}.`,
  caringFor: 'تحت الرعاية',
  nobodyYet: 'لا يوجد أحد تحت الرعاية بعد',
  nobodyYetText: 'يظهر الجدول هنا بعد انضمام الشخص الذي ترعاه العائلة باستخدام رمز العائلة.',
  seeCode: 'عرض رمز العائلة',

  schedule: 'جدول الرعاية', today: 'اليوم', later: 'بقية اليوم', comingUp: 'لاحقًا',
  edit: 'تعديل', finish: 'إنهاء التعديل', add: 'إضافة تذكير', undo: 'تراجع', done: 'تم',
  kind: { medication: 'دواء', appointment: 'موعد', 'check-in': 'اطمئنان' },
  notMarked: 'لم يتم التأكيد', dueNow: 'حان الوقت', tomorrow: 'يبدأ غدًا', anyTime: 'أي وقت',
  mayHaveMissed: name => `ربما فات ${own(name)} هذا التذكير.`,
  waitingFor: name => `في انتظار التأكيد من ${own(name)}.`,
  markDone: 'وضع علامة «تم»', markOne: title => `وضع علامة «تم» على ${own(title)}`,
  doneBy: name => `تم بواسطة ${own(name)}`, doneByYou: 'تم بواسطتك',
  nothingScheduled: 'لا يوجد شيء في الجدول.', nothingLater: 'لا شيء آخر اليوم.',
  count: (done, total) => `تم ${done} من ${total}`,
  localTime: (name, time) => `الأوقات بالتوقيت المحلي عند ${own(name)}، والساعة هناك الآن ${time}.`,
  remove: title => `إزالة «${own(title)}»`,
  removeAsk: title => `إزالة «${own(title)}» من الجدول؟`, removeYes: 'إزالة', removeKeeps: 'يبقى ما تم تأكيده حتى الآن محفوظًا.',
  snooze: 'ذكرني بعد 10 دقائق', snoozed: time => `سيصلك التذكير مرة أخرى الساعة ${time}.`,
  moreWaiting: n => `في الانتظار أيضًا: ${n}`,
  reminderAt: time => `تذكير الساعة ${time}`,

  newReminder: 'تذكير جديد', newReminderFor: name => `تذكير جديد من أجل ${own(name)}`,
  what: 'ما هو التذكير؟', whatExample: 'مثال: حبة الصباح',
  type: 'النوع', repeats: 'التكرار', daily: 'كل يوم', once: 'مرة واحدة', time: 'الوقت', date: 'التاريخ', addToSchedule: 'إضافة إلى الجدول',

  map: 'خريطة العائلة', openMap: 'فتح الخريطة', zoomIn: 'تكبير', zoomOut: 'تصغير', googleMaps: 'فتح في خرائط Google',
  centre: name => `العودة إلى ${own(name)}`,
  closest: (name, far) => `الأقرب ${own(name)}، على بُعد ${far}`,
  youClosest: far => `الأقرب أنت، على بُعد ${far}`,
  nobodySharing: 'لا أحد من العائلة يشارك موقعه الآن.',
  notSharing: name => `موقع ${own(name)} غير متاح الآن. يمكن تشغيله من «مشاركة موقعي» في الشاشة الخاصة بصاحب الموقع.`,
  updatedNow: 'آخر تحديث: الآن', lastSeen: (name, ago) => `آخر ظهور: ${own(name)}، ${ago}.`,
  person: {
    you: 'أنت', family: 'من العائلة', elderly: 'تحت الرعاية', away: far => `على بُعد ${far}`,
    locationOn: 'الموقع مفعّل', locationOff: 'الموقع متوقف', now: 'آخر تحديث: الآن', seen: ago => `آخر ظهور ${ago}`,
  },
  share: 'مشاركة موقعي', shareOn: 'ترى العائلة مكانك ما دام أثير مفتوحًا.', shareOff: 'عند تشغيلها ترى العائلة مكانك.',
  locationProblem: {
    unsupported: 'هذا الجهاز لا يمكنه مشاركة موقعه.',
    blocked: 'الموقع محظور. يمكن السماح به لأثير من إعدادات المتصفح.',
    searching: 'جارٍ البحث عن موقعك…',
  },

  notes: 'ملاحظات', addNote: 'إضافة ملاحظة', allNotes: 'كل الملاحظات', earlierNotes: 'الملاحظات السابقة',
  noNotes: 'لا توجد ملاحظات بعد.', newNote: 'ملاحظة جديدة', noteLabel: 'ماذا حدث؟', noteExample: 'مثال: تم أخذ الدواء، تم تناول الغداء', saveNote: 'حفظ الملاحظة',
  familyNote: 'ملاحظة من العائلة', noteBy: (who, at) => `${own(who)}، ${at}`,

  help: {
    manual_sos: name => `${own(name)}: «أحتاج مساعدة»`,
    emergency_services: name => `${own(name)}: مطلوب خدمات الطوارئ`,
    voice_emergency: name => `سمع أثير ما قد يكون حالة طارئة: ${own(name)}`,
    unresponsive: name => `لم تصل إجابة على الاطمئنان: ${own(name)}`,
    fall: name => `احتمال سقوط: ${own(name)}`,
    missed_medication: name => `دواء فائت: ${own(name)}`,
  },
  someone: 'أحد أفراد العائلة',
  sentToday: (time, ago) => `أُرسل الساعة ${time}، ${ago}`, sent: at => `أُرسل ${at}`,
  openMaps: 'فتح الموقع في الخرائط', clearAlert: 'إغلاق التنبيه', clearing: 'جارٍ الإغلاق…',
  helpNote: 'يظهر هذا لكل العائلة حتى يغلقه أحد أفرادها.',
  helpNeeded: 'أثير: طلب مساعدة', see: 'عرض',
  helpAnswer: 'الرد من داخل أثير.',
  goingButton: 'أنا في الطريق', notGoing: 'لا يمكنني الذهاب', youGoing: 'أنت في الطريق.',
  going: (name, far) => `${own(name)} في الطريق${far ? `، على بُعد ${far}` : ''}.`,

  assist: 'أحتاج مساعدة',
  helpAsk: 'طلب المساعدة من العائلة؟', alertFamily: 'تنبيه العائلة',
  helpText: 'يصل إلى عائلتك تنبيه في أثير، مع موقعك إذا سمح الجهاز بذلك.',
  helpTextCall: 'في الحالتين يصل إلى عائلتك تنبيه في أثير، مع موقعك إذا سمح الجهاز بذلك.',
  noCall: 'أثير لا يتصل بالإسعاف.',
  call: number => `الاتصال بالرقم ${own(number)}`, ifNothing: number => `إذا لم يُفتح شيء، يمكن طلب الرقم ${own(number)} من أي هاتف.`,
  sending: 'جارٍ تنبيه العائلة…',
  alertSent: 'تم إرسال التنبيه', alertSentText: 'تراه العائلة عندما يكون أثير مفتوحًا لديها، لذلك من الأفضل الاتصال بها أيضًا إذا كانت الحاجة عاجلة.',
  alertReached: names => `أُرسل إلى هواتف: ${own(names)}. من الأفضل الاتصال أيضًا إذا لم يرد أحد.`,
  alertFailed: 'لم يُرسل التنبيه', alertFailedText: 'تعذر تنبيه العائلة. يرجى الاتصال بها هاتفيًا.', alertAgain: 'إعادة إرسال التنبيه',
  myAlert: 'تم تنبيه العائلة', myAlertText: at => `أُرسل ${at}. يبقى مفتوحًا حتى يغلقه أحد أفراد العائلة.`,

  familyOf: name => `عائلة ${own(name)}`, myFamily: 'عائلتي',
  alertsOn: 'تشغيل التنبيهات', alertsOnText: 'تصل طلبات المساعدة والرسائل إلى هذا الجهاز، حتى عندما يكون أثير مغلقًا.',
  sound: 'التنبيهات', soundText: 'طلبات المساعدة والرسائل على هذا الجهاز.', turnOn: 'تشغيل',
  reach: {
    closed: 'مفعّلة، حتى عندما يكون أثير مغلقًا.',
    open: 'مفعّلة ما دام أثير مفتوحًا.',
    homeScreen: 'مفعّلة ما دام أثير مفتوحًا. لوصولها وهو مغلق أيضًا: زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»، ثم فتح أثير من هناك.',
    blocked: 'مفعّلة ما دام أثير مفتوحًا. هذا المتصفح يمنع الإشعارات. يمكن السماح بها لأثير من إعداداته لتصل وهو مغلق أيضًا.',
  },
  code: 'رمز العائلة', codeText: 'كل من لديه الرمز يمكنه الانضمام. عند إنشاء رمز جديد يتوقف الرمز القديم عن العمل.', hidden: 'مخفي',
  copy: 'نسخ', copied: 'تم النسخ', newCode: 'إنشاء رمز جديد',
  newCodeAsk: 'إنشاء رمز جديد للعائلة؟ سيتوقف الرمز الحالي عن العمل، ويبقى كل من في العائلة.', newCodeYes: 'إنشاء رمز جديد',
  emergencyNumber: 'رقم الطوارئ', change: 'تغيير', numberAsk: 'ما الرقم الذي يتصل به زر الطوارئ؟', numberWrong: 'يرجى إدخال رقم هاتف، مثل 998.',
  signOut: 'تسجيل الخروج',

  familyChat: 'محادثة العائلة', message: 'رسالة إلى العائلة', send: 'إرسال', onItsWay: 'جارٍ الإرسال…', noMessages: 'لا توجد رسائل بعد.', latest: 'أحدث 50 رسالة',

  speakIn: 'لغة الكلام', earlier: 'سابقًا', more: 'عرض المزيد', noTalks: 'لا شيء بعد. تظهر هنا الأسئلة وإجابات أثير.',
  talk: {
    ready: 'أثير جاهز', waiting: 'في انتظار الميكروفون…', listening: 'أنا أسمع…', thinking: 'أفكر…',
    start: 'بدء التحدث', stop: 'إيقاف',
    noSpeech: 'لم أسمع شيئًا. لنحاول مرة أخرى.',
    blocked: 'الميكروفون محظور. يمكن السماح به لأثير من إعدادات المتصفح.',
    offline: 'انقطع الاتصال. يرجى المحاولة مرة أخرى.',
    failed: 'تعذر تشغيل الميكروفون.',
    unsupported: 'هذا المتصفح لا يدعم الاستماع. يمكن استخدام Chrome أو Edge.',
    unreachable: 'تعذر الاتصال بأثير. يرجى المحاولة مرة أخرى.',
    kept: 'لا يمكنني الإجابة الآن. كلماتك محفوظة لعائلتك.',
    alerted: 'جارٍ تنبيه عائلتك الآن.', did: 'تم.',
    write: 'الكتابة بدلاً من التحدث', speak: 'التحدث بدلاً من الكتابة', writeTo: 'الكتابة إلى أثير',
    canAsk: 'أمثلة لما يمكن طلبه:',
    examples: {
      elderly: ['ذكرني بالدواء الساعة ثمان', 'أخذت الدواء', 'أخبر العائلة أني أحتاج إلى حليب'],
      family_member: ['كيف كان الأسبوع؟', 'موعد طبيب العيون يوم الخميس الساعة عشر', 'سجل ملاحظة: كان الغداء جيدًا'],
    },
  },
  did: {
    reminder: (title, at) => `أُضيف: ${own(title)}، ${at}`,
    done: title => `وُضعت علامة «تم»: ${own(title)}`,
    message: text => `أُرسل إلى العائلة: «${own(text)}»`,
    note: text => `أُضيفت ملاحظة: «${own(text)}»`,
    alert: 'طلب المساعدة من العائلة',
    check: 'ستتم متابعة الأمر', checkBack: 'تم التراجع عن متابعة الأمر',
    buy: title => `سيتم شراء: ${own(title)}`, stock: (title, n) => `تم التحديث: ${own(title)}، المتبقي حوالي ${n}`,
    back: what => `تم التراجع عن: ${own(what)}`,
  },
  until: day => `حتى ${day}`, everyDay: time => `كل يوم الساعة ${time}`, onDay: (day, time) => `${day}، الساعة ${time}`,
  throughAtheer: 'عبر أثير',
  lookedAt: what => `تم الاطلاع على ${what}`,
  look: { schedule: 'الجدول', notes: 'أحدث الملاحظات', week: 'الأيام السبعة الماضية', family: 'أسماء العائلة' },

  checkIn: {
    title: hour => (hour < 12 ? 'اطمئنان الصباح' : 'الاطمئنان اليومي'),
    offer: name => `يمكن لأثير أن يسأل ${own(name)} عن الحال كل يوم، ويخبر العائلة.`,
    every: time => `كل يوم الساعة ${time}`,
    setUp: 'تحديد الوقت', at: 'متى يسأل أثير؟', turnOff: 'إيقاف',
    how: name => `يسأل أثير بصوت مسموع ويستمع، على جهاز ${own(name)}. تصل الإجابة إلى العائلة في سطر واحد. إذا لم تصل إجابة، يسأل مرة أخرى بعد 15 دقيقة، وبعد 15 دقيقة أخرى ينبه العائلة. يجب أن يكون أثير مفتوحًا على ذلك الجهاز، والتذكير مفعّلاً.`,
    ask: (name, hour) => `${hour < 12 ? 'صباح الخير' : 'مساء الخير'} يا ${name}. كيف حالك اليوم؟`,
    fine: 'أنا بخير', isFine: name => `${own(name)} بخير.`, thanks: 'يسعدني ذلك. سأخبر عائلتك.',
    quiet: name => `${own(name)} بالقرب من الجهاز، لكن دون إجابة.`,
    from: name => `الاطمئنان على ${own(name)}`,
    told: 'تم إبلاغ عائلتك بعدم وصول إجابة بعد.',
  },

  care: {
    missedTitle: 'لم يتم تأكيد أخذ الدواء', missedLine: (name, titles) => `ربما فات ${own(name)}: ${own(titles)}`,
    missedPush: (name, time, titles) => `ربما فات ${own(name)} الساعة ${time}: ${own(titles)}`,
    mayHaveMissed: name => `ربما فاتت ${own(name)} هذه الأدوية.`,
    check: name => `سأطمئن على ${own(name)}`, checking: who => `${own(who)} يتابع الأمر`,
    youChecking: 'أنت تتابع الأمر', stop: 'لا أستطيع',
    taken: 'تم أخذه', markedBy: (who, time) => `تم التأكيد من ${own(who)} الساعة ${time}`,
    lowTitle: 'أوشك على النفاد',
    lowText: (title, days) => `${own(title)}: يكفي ${days < 1 ? 'أقل من يوم' : `حوالي ${days === 1 ? 'يوم واحد' : days === 2 ? 'يومين' : `${days} أيام`}`}`,
    buy: 'سأشتريه', buying: who => `${own(who)} سيشتريه`, youBuying: 'أنت ستشتريه',
    bought: 'تم الشراء', howManyBought: 'كم اشتريت؟',
    count: 'كم المتبقي الآن؟', each: 'الكمية في كل مرة',
    optional: 'اختياري. سينبهك أثير قبل نفاد الدواء.',
    left: n => `المتبقي حوالي ${n}`,
    slow: 'الاتصال بطيء. من المفترض أن يتم الحفظ عند عودة الاتصال، ما دام أثير مفتوحًا. لا حاجة إلى إدخال العدد مرة أخرى.',
    countedSince: 'تم تحديث عدد الحبوب بعد ذلك. سيبقى العدد الأخير.',
  },

  privacy: {
    title: 'ما الذي يراه أثير، ومن يراه', link: 'ما الذي يراه أثير',
    talk: 'يمكن لجميع أفراد عائلتك قراءة ما يقال لأثير.',
    intro: 'يرى جميع أفراد العائلة الأشياء نفسها، ولا يراها أحد خارجها. يبدأ الذكاء الاصطناعي، وهو Gemini من Google، باسمك واسم الشخص الذي ترعاه العائلة واليوم والوقت فقط. وكل ما عدا ذلك يتم الاطلاع عليه فقط عندما يحتاجه السؤال. ويظهر تحت كل إجابة ما تم الاطلاع عليه.',
    family: 'العائلة', ai: 'الذكاء الاصطناعي',
    items: [
      { what: 'ما يقال أو يكتب لأثير', family: 'يمكنها قراءته مع الإجابة.', ai: 'تصله الكلمات وما قيل قبلها مباشرة.' },
      { what: 'الجدول والأدوية', family: 'تراها، وترى ما تم تأكيده ومتى، وعدد الحبوب المتبقية، ومن يتابع الأمر.', ai: 'يطّلع عليها وعلى عدد الحبوب المتبقية وكم يومًا تكفي عند الحاجة للإجابة. ويعرف إن كان أحد سيشتري المزيد، دون اسمه. ويصله الأسبوعان الأخيران لكتابة الملخص الأسبوعي.' },
      { what: 'ملاحظات عن الحال', family: 'يمكنها قراءتها.', ai: 'يطّلع على آخر عشر ملاحظات عند الحاجة، وتصله ملاحظات الأسبوع لكتابة الملخص. يعرف إن كانت من العائلة، دون اسم كاتبها.' },
      { what: 'محادثة العائلة', family: 'يمكنها قراءتها.', ai: 'لا يراها أبدًا. يكتب فيها رسالة فقط عند طلب ذلك.' },
      { what: 'المكان', family: 'تراه عند تفعيل «مشاركة موقعي» من صاحب الجهاز، وعند طلب المساعدة من الشخص الذي ترعاه العائلة.', ai: 'لا يصله أبدًا.' },
      { what: 'طلب المساعدة', family: 'يصل الجميع فورًا مع الكلمات التي أطلقته.', ai: 'يصله اليوم والكلمات لكتابة الملخص الأسبوعي، دون المكان.' },
      { what: 'صورة الدواء', family: 'لا تصلها.', ai: 'يقرؤها مرة واحدة. أثير لا يحتفظ بها.' },
      { what: 'الأسماء الأخرى', family: 'ترى أسماء الجميع.', ai: 'تصله عند الاطلاع على أفراد العائلة، أو إذا وردت في ملاحظة.' },
    ],
    moreTitle: 'من المفيد معرفته',
    more: [
      'لا يستمع أثير طوال الوقت. يستمع بعد الضغط على زر التحدث، أو بعد أن يسأل عن الحال، ويظهر ذلك على الشاشة.',
      'المتصفح هو الذي يحوّل الكلام إلى نص. ترسل متصفحات كثيرة الصوت لذلك إلى الشركة التي تصنعها، مثل Google في Chrome. يصل إلى أثير النص فقط.',
      'يُحفظ كل شيء في Firebase من Google. لا يفتحه في أثير إلا من انضم برمز العائلة. ويمكن لمن يدير أثير الوصول إليه هناك.',
      'الإشعارات مشفّرة في طريقها، فلا يمكن للشركات التي تنقلها، مثل Google وApple، قراءتها.',
      'غير متاح بعد: إخراج شخص من العائلة، وحذف العائلة. لذلك من الأفضل إعطاء رمز العائلة للموثوق بهم فقط. ويمكن تغييره في أي وقت.',
    ],
    terms: 'كيف تتعامل Google مع ما يصل إلى الذكاء الاصطناعي',
  },

  sample: {
    looking: 'للتجربة فقط؟', lookingText: 'عائلة خيالية للتجربة: سارة ترعى والدتها فاطمة. لا حاجة إلى حساب، ولا أحد فيها حقيقي. محتواها بالإنجليزية.',
    start: 'تجربة العائلة الخيالية', starting: 'جارٍ إعداد العائلة…', failed: 'تعذر ذلك. يرجى التحقق من الاتصال والمحاولة مرة أخرى.',
    you: name => `عائلة خيالية: هذه شاشة ${name}.`, more: 'التبديل أو أفكار للتجربة',
    title: 'العائلة الخيالية', about: 'فاطمة وابنتها سارة وابنها عمر شخصيات خيالية. كل شيء يعمل كما في عائلة حقيقية، ويمكن تغيير أي شيء.',
    become: name => `الانتقال إلى ${name}`, beside: name => `فتح شاشة ${name} في علامة تبويب جديدة`,
    tryThis: 'أفكار للتجربة',
    ideas: [
      'من شاشة فاطمة: كتابة «طحت في المطبخ»، ثم متابعة شاشة سارة.',
      'من شاشة فاطمة: طلب «ذكرني بسقي الزرع الساعة ست» أو «خبر سارة أني أحتاج حليب» من أثير.',
      'من شاشة سارة: تغيير وقت الاطمئنان اليومي إلى الدقيقة القادمة. عندها يسأل أثير فاطمة عن حالها.',
      'من شاشة سارة: إضافة تذكير من صورة علبة دواء.',
      'من شاشة سارة: عرض الأسبوع وطباعة الورقة للطبيب.',
      'من شاشة سارة: الضغط على «سأطمئن على Fatima» أو «سأشتريه» في البطاقات الكهرمانية.',
    ],
    leave: 'الخروج من العائلة الخيالية',
  },

  photo: {
    fromPhoto: 'القراءة من صورة', fromPhotoText: 'صورة العلبة أو الملصق أو الوصفة. لا يُحفظ شيء قبل المراجعة.',
    title: 'من صورة', alt: 'الصورة', reading: 'أثير يقرأ الصورة…',
    privacy: 'تُرسل الصورة إلى الذكاء الاصطناعي من Google لقراءتها. أثير لا يحتفظ بها.',
    check: 'يرجى مقارنة كل سطر بالصورة. قد يخطئ أثير في القراءة، ولا يُحفظ شيء قبل الإضافة.',
    nothing: 'لم يجد أثير دواءً في هذه الصورة. يمكن المحاولة من مسافة أقرب وبإضاءة أفضل.',
    failed: 'لا يمكن لأثير قراءة الصور الآن. يمكن إضافة التذكير يدويًا.',
    unreadable: 'تعذر فتح هذه الصورة هنا. يرجى تجربة صورة أخرى.',
    another: 'صورة أخرى', byHand: 'إضافة يدوية',
    name: 'الدواء والجرعة', label: 'في الصورة:', times: 'كل يوم الساعة',
    suggested: 'لا توجد أوقات في الصورة. هذه الأوقات اقتراح.',
    notPrinted: 'لا تذكر الصورة عدد المرات. يضاف وقت فقط إذا كان الدواء يوميًا.',
    someDays: 'هذا الدواء ليس يوميًا، لذلك لا يضيف أثير شيئًا له. يمكن إضافته يدويًا لكل يوم يؤخذ فيه.',
    whenNeeded: 'عند الحاجة فقط، لذلك لا يوجد تذكير.',
    addTime: 'إضافة وقت', removeTime: time => `إزالة ${time}`, lastDay: 'آخر يوم', include: 'إضافة هذا الدواء',
    printed: 'هذا هو العدد المكتوب في الصورة. يرجى تغييره إذا كان المتبقي الآن أكثر أو أقل.',
    add: n => (n === 1 ? 'إضافة تذكير واحد' : n === 2 ? 'إضافة تذكيرين' : `إضافة ${n} ${n > 2 && n < 11 ? 'تذكيرات' : 'تذكيرًا'}`),
  },

  week: {
    title: 'الأيام السبعة الماضية', see: 'تفاصيل الأسبوع',
    marked: (n, of) => `تم تأكيد ${n} من ${of} جرعة`,
    late: n => `${n} بتأخير`,
    answered: (n, of) => `تمت الإجابة على ${n} من ${of} رسائل اطمئنان`,
    states: { taken: 'تم التأكيد', late: 'تأكيد متأخر', missed: 'بدون تأكيد', none: 'غير مقرر' },
    on: (day, what, at) => `${day}: ${what}${at ? `، ${at}` : ''}`,
    usual: time => `التأكيد عادةً حوالي الساعة ${time}.`, removed: 'لم يعد في الجدول.',
    lateIs: 'التأخير يعني التأكيد على الجهاز الشخصي بعد أكثر من 30 دقيقة من الموعد.',
    calls: 'طلبات المساعدة',
    byAtheer: (from, to) => `كتبه أثير عن الفترة من ${from} إلى ${to}`,
    write: 'طلب ملخص من أثير', again: 'كتابة ملخص جديد', writing: 'أثير يكتب الملخص…',
    failed: 'تعذرت كتابة الملخص الآن. الأيام أدناه محدثة.',
    better: (title, time, now) => `موعد «${own(title)}» الساعة ${now}، لكن تأكيده يكون عادةً حوالي الساعة ${time}.`,
    move: time => `تغيير الموعد إلى ${time}`, keep: time => `إبقاء ${time}`,
    askFirst: 'إذا كان الموعد مهمًا لهذا الدواء، تجب استشارة الطبيب أو الصيدلي أولاً.',
    doctor: 'للطبيب', doctorText: 'هذه الأيام السبعة على الورق: الأدوية والملاحظات وطلبات المساعدة.',
    language: 'لغة الورقة', print: 'طباعة أو حفظ PDF',
  },
  sheet: {
    title: name => `${own(name)}: الأدوية والملاحظات`, period: (from, to, printed) => `من ${from} إلى ${to}. طُبعت في ${printed}.`,
    short: 'باختصار', shortBy: 'كتبه أثير، وهو ذكاء اصطناعي، من التأكيدات والملاحظات أدناه. يرجى التحقق منها.',
    medicines: 'الأدوية', medicine: 'الدواء', planned: 'الموعد', total: 'المؤكد',
    noMedicines: 'لا توجد أدوية مقررة في هذه الأيام.',
    key: '✓ تأكيد من العائلة. الوقت: وقت التأكيد على الجهاز الشخصي. ✗ بدون تأكيد. فارغ: غير مقرر في ذلك اليوم. بالخط العريض: تأخير أكثر من 30 دقيقة، أو بدون تأكيد.',
    notes: 'الملاحظات', noNotes: 'لا توجد ملاحظات في هذه الأيام.', noCalls: 'لا يوجد في هذه الأيام.',
    limits: 'تعرض هذه الورقة ما تم تأكيده في أثير. قد يؤخذ دواء دون تأكيد، أو يؤكد دون أخذه.',
  },

  greeting: () => 'أهلاً،',
  feel: 'كيف حالك اليوم؟', sayIt: 'بالصوت', writeIt: 'بالكتابة',
  youSaid: at => `رسالتك ${at}:`, youSaidToday: time => `رسالتك الساعة ${time}:`, nothingSaid: 'لا توجد رسائل اطمئنان بعد.',
  remindersOn: 'تشغيل التذكير', remindersOnText: 'يصدر صوتًا ويُبقي الشاشة مضاءة. يجب أن يبقى أثير مفتوحًا لسماعه.',
  soundBack: 'إعادة تشغيل الصوت', soundBackText: 'مطلوب مرة واحدة عند كل فتح لأثير.',

  fail: {
    done: 'تعذر التأكيد.', undo: 'تعذر التراجع.', remove: 'تعذرت الإزالة.', save: 'تعذر الحفظ.',
    clear: 'تعذر إغلاق التنبيه.', code: 'تعذر تغيير الرمز.', number: 'تعذر تغيير الرقم.', send: 'تعذر الإرسال.',
  },
  again: 'يرجى المحاولة مرة أخرى.',

  signIn: {
    tagline: 'تذكير ورسائل ومشاركة موقع لكل العائلة',
    google: 'المتابعة بحساب Google', or: 'أو بالبريد الإلكتروني أو اسم المستخدم',
    login: 'البريد الإلكتروني أو اسم المستخدم', password: 'كلمة المرور', hint: '8 أحرف على الأقل. بدون بريد إلكتروني لا يمكن استعادة كلمة المرور المنسية.',
    submit: 'تسجيل الدخول', create: 'إنشاء الحساب', haveAccount: 'لدي حساب', newAccount: 'إنشاء حساب جديد', forgot: 'نسيت كلمة المرور؟',
    emailFirst: 'يجب كتابة البريد الإلكتروني أولاً، ثم الضغط على «نسيت كلمة المرور؟» مرة أخرى. الحساب الذي له اسم مستخدم فقط ليس له بريد يصل إليه رابط الاستعادة.',
    resetSent: 'إذا كان لهذا البريد حساب بكلمة مرور، فسيصل إليه رابط الاستعادة قريبًا.',
  },
  signInError: {
    wrong: 'بيانات الدخول غير صحيحة.',
    taken: 'هذا البريد أو اسم المستخدم له حساب من قبل. يمكن تسجيل الدخول به، أو المتابعة بحساب Google إذا كان التسجيل به.',
    login: 'يجب كتابة بريد إلكتروني كامل، أو اسم مستخدم من حروف إنجليزية وأرقام ونقاط وشرطات فقط.',
    tooMany: 'محاولات كثيرة. يرجى الانتظار بضع دقائق.',
    offline: 'لا يوجد اتصال. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.',
    popup: 'منع المتصفح نافذة Google. يرجى السماح بالنوافذ المنبثقة والمحاولة مرة أخرى.',
    weak: 'يرجى اختيار كلمة مرور أطول.',
    other: 'تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.',
  },

  setup: {
    welcome: 'مرحبًا بك في أثير', first: 'نبدأ بالتعارف', name: 'الاسم', nameExample: 'مثال: سارة حسن',
    who: 'ما دورك في العائلة؟', family: 'من العائلة', familyText: 'أساعد في الرعاية', elderly: 'تحت الرعاية', elderlyText: 'عائلتي تعتني بي',
    next: 'التالي', yourFamily: 'العائلة', choose: 'يمكن إنشاء عائلة جديدة هنا، أو الانضمام إلى عائلة برمزها.',
    start: 'عائلة جديدة', join: 'الانضمام برمز',
    familyName: 'اسم لهذه العائلة', familyNameExample: 'مثال: عائلة حسن',
    codeText: '8 حروف إنجليزية وأرقام. يجده أي فرد من العائلة في أثير، تحت الحرف داخل الدائرة في أعلى الشاشة.',
    startButton: 'إنشاء العائلة', joinButton: 'الانضمام إلى العائلة', working: 'جارٍ الإعداد…',
    signedInAs: account => `الحساب الحالي: ${own(account)}.`, signedIn: 'تم تسجيل الدخول.', another: 'استخدام حساب آخر',
    codeNotFound: 'لم يتم العثور على رمز العائلة. يرجى التحقق منه، وإذا تكرر ذلك فيجب أن يفتح أحد أفراد العائلة أثير مرة واحدة.',
    failed: 'تعذر الحفظ. يرجى التحقق من البيانات والمحاولة مرة أخرى.',
  },
};

export const WORDS: Record<Lang, Words> = { en, ar };

/** "Being cared for, location on": short pieces joined into one line that starts with a capital */
export function line(w: Words, ...pieces: (string | false | undefined)[]): string {
  const text = pieces.filter(Boolean).join(w.comma);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
