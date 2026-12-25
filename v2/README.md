# Portfolio, version 2

Live at https://ryanpriatama.github.io/v2/. The first version stays at
https://ryanpriatama.github.io/, and nothing in this folder touches it.

The page is one long wall with a marble run mounted on it. Every marble is a
request. Each project is a station with a switch, and the switch changes the
machine: a cache opens a short way round the database, a track is pulled tight
to a fifth of its length, a monolith comes apart into nine services. The
timing follows the numbers in the text.

It is plain HTML, CSS and WebGL2, with no framework, no library and no build
step.

    python3 -m http.server      # from the root of the repo, then open http://localhost:8000/v2/

| File | What it does |
| --- | --- |
| `index.html` | All the content. The CV it links to is the one in the root of the repo. It reads fine without JavaScript or WebGL. |
| `css/site.css` | The painted wall and the type. |
| `js/main.js` | Switches, scrolling, "Follow a marble". |
| `js/machine.js` | Measures the page, builds the stations to fit, runs them. |
| `js/stations/` | The ten stations, one file each, top to bottom. |
| `js/track.js` | Curves, rails, and how marbles roll and queue. |
| `js/shape.js` | Bent wire, turned parts, boxes and plates. |
| `js/gl.js`, `js/shaders.js` | The renderer: soft shadows on the wall, then the parts. |

## Changing things

- **Text** lives in `index.html`. The machine re-measures the page, so longer
  or shorter copy is fine.
- **A new job**: add a row to `.runs` and a `<section class="job …">`. Without
  a `data-rig` it simply has no machine.
- **Colours** are at the top of `css/site.css` and in `js/paint.js`.

Fonts: Gabarito and Hanken Grotesk, under the SIL Open Font License
(`fonts/OFL.txt`). Company logos belong to their owners.
