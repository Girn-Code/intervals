# Intervals

An installable web app for building and running interval workouts. Plain HTML, CSS and JavaScript: no dependencies, build step, accounts or server. Routines are stored on each person's phone.

## Install on an iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. After the first load it works offline.

## Develop

```bash
npm start       # serve at http://localhost:8080
npm test        # logic tests
npm run stamp   # run after any change, before publishing
```

`npm run stamp` updates the version in `sw.js`. Without it, phones keep showing the old release; `npm test` fails if you forget. Phones download a new release in the background and switch to it the next time the app is fully closed and reopened.

## Publish

Upload the folder to any static host with HTTPS, such as GitHub Pages. Offline use and keeping the screen awake need HTTPS. Pick an address you'll keep: routines are tied to it.

## Layout

- `js/core.js`: routines, timer, sharing links, exercise library
- `js/app.js`, `js/editor.js`, `js/player.js`: screens
- `js/sound.js`, `js/store.js`, `js/dom.js`: beeps and speech, storage, page helpers
- `sw.js`: offline support
