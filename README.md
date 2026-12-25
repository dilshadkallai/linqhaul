# Linqhaul home page

Plain HTML, CSS and JavaScript. No build step is needed: open `index.html`, or upload the folder to any host.

- `index.html` – all words and links
- `styles.css` – all styling
- `script.js` – scrolling, the agent ring, the time tag, the video button
- `world.js` – the 3D world, ready to use (three.js, MIT licence, is included in this file)
- `lenis.js` – smooth scrolling (Lenis 1.3.32, MIT licence, lenis.dev). To change the feel, edit `lerp` at the top of `script.js`: lower is heavier, higher is snappier
- `src/world.js` – the readable source of the 3D world. After changing it, run:
  `npm i three@0.170 esbuild`, make `entry.js` with `import { createWorld } from './src/world.js'; window.createWorld = createWorld;`, then
  `npx esbuild entry.js --bundle --minify --format=iife --outfile=world.js`

## Video
To change the video, put its YouTube ID in `data-video` on `.player` in `index.html`.
YouTube plays inside the page only on a web address, not when the file is opened from disk.

## Demo data
Times, speeds, notes and card figures in the load story and the agent cards are samples.
