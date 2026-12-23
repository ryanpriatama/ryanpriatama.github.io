# ryanpriatama.github.io

My portfolio: https://ryanpriatama.github.io

One set of dots draws everything on the page. They start as my portrait, then
become the systems I have worked on: a cache, a sales map, a monolith that
splits, a Kafka fan-out and a broadcast. Colour is latency: orange waits, blue
is quick. The speeds and proportions follow the numbers in the text.

It is plain HTML, CSS and WebGL2, with no framework and no build step.

    python3 -m http.server      # then open http://localhost:8000

| File | What it does |
| --- | --- |
| `index.html` | All the content. It reads fine without JavaScript or WebGL. |
| `js/main.js` | Scroll position, switches and labels. |
| `js/stage.js` | The WebGL renderer. |
| `js/shapes.js` | Where each dot rests in each scene. |
| `js/shaders.js` | How dots move, and how they travel between scenes. |

Fonts: Science Gothic and Instrument Sans, under the SIL Open Font License
(`fonts/OFL.txt`). Map outline: Natural Earth, public domain. Company logos
belong to their owners.
