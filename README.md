# OTL RedGIFs Audio Fix 2.0

This free helper connects the active RedGIFs player to [Obey The Light](https://obeythelight.com). It waits for playback, then uses the player's speaker button and follows OTL's Media volume for the current light. The helper never starts, pauses or restarts the video. Some clips have no audio track.

**Already installed?** If automatic updates are enabled, your userscript manager will pick up 2.0 on its next check. To update now, open the install link below and confirm the update. Refresh OTL between sessions.

## Install the userscript

1. Open **Settings → Audio → Media volume → OTL browser script** in OTL. The guide recommends a manager for your browser. Skip this step if you already have a userscript manager.
2. [Install or update the audio fix](https://obeythelight.com/scripts/otl-redgifs-audio.user.js) and confirm the prompt. Allow the extension to run in embedded videos on `www.redgifs.com`.
3. Start a session with a Library clip. Reopen Media volume to check whether the helper connected. The standalone Media Library grid keeps its own speaker controls.

For desktop Chrome or Brave use [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo), enabling **Allow User Scripts** if prompted. For Firefox use [Tampermonkey on desktop](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/) or [Firefox for Android](https://addons.mozilla.org/en-US/android/addon/tampermonkey/). For Safari on Mac see [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887). On iPhone and iPad use the player's speaker for each clip. Automatic unmute is disabled there.

## Standalone extension for desktop testing

The [extension manifest](./manifest.json) runs the [same script](./otl-redgifs-audio.user.js) directly. Choose one installation method. Disable the userscript before testing the standalone extension.

1. Download this repository and extract it to a folder.
2. In Chrome, open `chrome://extensions` and enable **Developer mode**. Choose **Load unpacked** and select the folder containing `manifest.json`.
3. Start a new OTL session. Remove the unpacked extension when testing is complete.

This build is for manual installation. It has no store listing or automatic store updates. To package it, include only `manifest.json`, `otl-redgifs-audio.user.js` and `LICENSE` at the root of a ZIP archive.

## Playback and privacy

- The script runs inside `https://www.redgifs.com/ifr/*`. It changes audio only after a request from its direct parent at `https://obeythelight.com`.
- OTL sends a volume level to the active clip. The helper reports playback and mute status. It sends no clip IDs, URLs or account data and makes no network requests.
- A volume of 0% silences the clip. A manual speaker action takes priority for the rest of the clip. If autoplay is blocked, try the speaker directly.
- The userscript uses `@grant none`. Its update and download URLs point to the OTL-hosted script. The standalone extension needs no background worker or additional extension APIs.

## Verification

Run `node --test tests/*.test.mjs` with Node 24. The tests exercise the parent connection, volume, manual control, pauses during unmute, iOS handling and package metadata. Player controls or browser autoplay behavior can change. Check real devices and live clips before making compatibility claims.

## License and support

[MIT License](./LICENSE) · [Email support](mailto:support@obeythelight.com) · [Report an issue](https://github.com/TheDaydreamingDev/otl-redgifs-audio-fix/issues)
