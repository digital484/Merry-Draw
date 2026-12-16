# MerryDraw

A white-label live lucky draw that runs on one laptop, with a no-code Branding Studio. No internet is needed during the event.

## Start

Double-click `start.command` (Mac), or run `npm install` once and then `npm start`. It needs Node.js 22.13 or newer, and the internet once for the first install. The launcher opens the admin page already signed in. Passcodes are created on first run; the presenter passcode is on the Live page.

| Page | Who uses it |
|---|---|
| `/admin` | Events, participants, prizes, media, live mode, results |
| `/studio` | The design studio, opened from an event |
| `/presenter` | Phone or tablet remote: GO, STOP, confirm, void, holding screen |
| `/display?start` | Page A, the audience screen. Artwork only, no controls or product branding |

## Run an event

1. Create the event, upload participants (Excel or CSV), set exclusions and add prizes. Higher prize numbers are drawn first.
2. Tick the **Display fields** that may be shown in public. Nothing else is ever sent to the screen.
3. Design it: **Quick Branding** for artwork, logos, colours and fonts; **Design Studio** for layouts, scenes and prize themes.
4. **Publish design**. Drafts never reach the audience.
5. On the Live page, open the display address on the screen device, press **Show on display**, then **Run check and go live**.

## Before the doors open

- Rehearse on the actual LED wall and venue Wi-Fi, and turn off router "client isolation" so devices can reach the laptop.
- Keep the laptop plugged in. The launcher stops it sleeping. On a separate display device, turn off sleep and the screensaver yourself.
- Allow Node through the Mac firewall if asked.
- If the server stops, an open display keeps its last picture and reconnects by itself. Do not reload the display while the server is down.

## Data and privacy

JPG and PNG images over 5 MB are compressed to WebP in the browser as they upload, at the same pixel size, when that saves at least a fifth; a message shows the saving. Smaller images, WebP, SVG, video, audio and fonts are stored as uploaded.

Everything is in `data/`. Copy that folder, with the server stopped, to back up. Pages use plain HTTP on the local network, so use a private, password-protected network. Saved and exported themes hold designs and media only, never participants or winners.

## How a draw works

`server/engine.js` picks winners with the operating system's secure random source and saves them before anything is shown. It has no link to themes or animation, which only play towards a result that is already saved. Each person can win once. "Higher odds" is optional per prize and recorded in the audit log; use it only if your published rules allow it.

## Tests

`npm test` checks the draw, privacy and upload security. `npm run test:acceptance` runs the 15 acceptance tests in Google Chrome with the internet blocked.
