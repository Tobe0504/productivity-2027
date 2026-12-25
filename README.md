# One dot

Goals that keep themselves out of the way. Everything you enter stays in the browser on your own device: no account, no server, nothing sent anywhere.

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

- `public/engine.js`: the rules for goals, timelines and scores
- `public/app.js`: the screens, saving and backups
- `public/sw.js`: offline use
- `test/`: tests for the rules

The font is Geist, under the SIL Open Font License.
