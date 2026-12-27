# Atheer

Atheer helps a family look after an elderly relative: reminders, a family chat, shared location, and
a voice assistant in Arabic and English.

**Open it at <https://pelle-dead-ohlin.github.io/Atheer-/>**

## Where it runs

- **The page** is on GitHub Pages. Every change to `main` updates it
  ([pages.yml](.github/workflows/pages.yml)).
- **The AI** runs on the Google AI Studio site, <https://atheer-family-care.ai.studio>, which keeps the
  Gemini key private. Keep that site published, and republish it after changing `server.ts` or
  `server/`.
- **Accounts and family data** are in Firebase.
