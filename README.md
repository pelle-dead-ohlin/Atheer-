# Atheer

Atheer helps a family look after an elderly relative: reminders, a family chat, shared location, and
a voice assistant in Arabic and English.

It runs at <https://atheer-family-care.ai.studio>, hosted by Google. You can also run it from an
Android phone at home. Both use the same Firebase database, so families see the same data in either
place, and nothing is lost if the phone breaks.

## Run it on an Android phone

You need a phone that stays plugged in and online, and a domain name that you own. Sign-in, the
microphone, location and notifications only work on a secure web address, and a Cloudflare tunnel
gives the phone one on your domain. The tunnel is free; the domain is not.

### 1. Prepare the phone

1. Install [Termux](https://f-droid.org/packages/com.termux/) and
   [Termux:Boot](https://f-droid.org/packages/com.termux.boot/), both from F-Droid. They don't work
   together with the Google Play versions.
2. Open Termux:Boot once. From then on, Atheer starts by itself when the phone restarts.
3. In Android's settings for Termux, set battery use to **Unrestricted**.
4. On Android 14 or newer, also turn on **Disable child process restrictions** in Developer options.
   Without it, Android may stop Atheer in the background.

### 2. Install Atheer

Open Termux and run these two lines, one after the other. If the first one asks a question, press
Enter.

```sh
pkg upgrade -y
```

```sh
curl -fsSLO https://github.com/pelle-dead-ohlin/Atheer-/releases/download/phone/atheer.sh && bash atheer.sh
```

It asks for a Gemini API key, which you can get at <https://aistudio.google.com/apikey>. The key
stays on the phone.

You can now open the local address it shows, but signing in only works after the next part.

### 3. Give it a web address

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/),
   [buy a domain](https://developers.cloudflare.com/registrar/get-started/register-domain/) or
   [add one you own](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/).
2. Go to **Networking** > **Tunnels** > **Create a tunnel** and name it `atheer`. Cloudflare then
   shows an install command. Copy it, but don't run it.
3. In Termux, run this and paste what you copied:

   ```sh
   atheer tunnel
   ```

4. Back in Cloudflare, open the tunnel's **Routes** and choose **Add route** > **Published
   application**. Pick the address you want, such as `atheer.example.com`, and set the Service URL
   to the local address that `atheer` shows, normally `http://127.0.0.1:3000`.
5. In [Firebase](https://console.firebase.google.com/project/confident-bearing-zsjh2/authentication/settings),
   open **Authorized domains** > **Add domain** and enter the same address without `https://`.

### Commands

| Command | What it does |
| --- | --- |
| `atheer` | Shows whether everything is running |
| `atheer update` | Installs the newest version, and goes back to the old one if it doesn't start |
| `atheer key` | Changes the Gemini API key |
| `atheer tunnel` | Changes the Cloudflare tunnel |
| `atheer logs` | Shows the latest messages, for finding out what went wrong |
| `atheer stop`, `atheer start` | Turns Atheer off or on |
| `atheer remove` | Uninstalls Atheer |

GitHub builds and tests the phone version after every change to `main`
([phone.yml](.github/workflows/phone.yml)). When that has finished, `atheer update` installs it.
