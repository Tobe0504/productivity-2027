# Dots

Goals that keep themselves out of the way. Everything you enter stays in the browser on your own device: no account, no server, nothing sent anywhere.

The daily reminder is a repeating event you add to your own calendar, because a web app cannot set an alarm by itself. If you choose Google Calendar, the words "Open Dots" and the time are passed to Google. Your goals are not.

## Run it

- `npm start` opens it at http://localhost:4320
- `npm test` checks the date and goal rules

There is nothing to install and no build step.

## Put it online

The site is the `public` folder.

- **Cloudflare:** import this repository and keep the project name `productivity-2027`, which matches `wrangler.jsonc`. Leave the build command empty.
- **Any other host:** no build command, output folder `public`.

On a phone, open the address, add it to the Home Screen, then add your goals from there.

## Where things are

- `public/v5/engine.js`: the rules for goals, timelines, scores, habits to stay away from, and streaks
- `public/v5/store.js`: saving and encryption, in IndexedDB with a second copy in localStorage
- `public/v5/app.js`: the screens and backup files
- `public/v5/icons.js`: icons, and which icon suits a goal

  If a change makes these files depend on each other in a new way, rename the folder to `v6` (and update `index.html` and `sw.js`), so a phone never mixes old files with new ones.
- `public/sw.js`: offline use
- `test/`: tests for the rules

The font is Geist, under the SIL Open Font License. The icons are Hugeicons, under the MIT License.
