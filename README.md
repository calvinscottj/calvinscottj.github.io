# calvinscottj.github.io

Calvin Scott's portfolio. Static HTML, CSS and vanilla JavaScript — no
frameworks, no npm packages, no subscription, nothing to renew.

Live at **https://calvinscottj.github.io/**
(GitHub Pages, deploying from branch `main`, folder `/` (root)).

---

## The one rule

**You edit `data/projects.json`. Then you run one command. That's it.**

```bash
node build.js
```

That reads `data/projects.json` plus the files in `templates/` and writes
every page: `index.html`, `work/<slug>/index.html`, `about/index.html`,
`play/index.html` and `404.html`.

Then publish:

```bash
git add -A && git commit -m "Update work" && git push
```

GitHub Pages redeploys in about a minute.

---

## Seeing it before you publish

```bash
python3 -m http.server 4321
```

Open http://localhost:4321/. Edit, re-run `node build.js`, refresh.

---

## Grey boxes

**Open [`ART-TODO.md`](ART-TODO.md) — that's the checklist.** It lists every
grey box left on the site, grouped by the page it appears on, with the exact
path and size for each, plus the video slots still waiting on a YouTube or
Vimeo link. `node build.js` rewrites it every time it runs, so it is never
out of date and the list shrinks as you work.

Every grey dashed box on the site is a **placeholder for art that isn't on
disk yet**. It shows the filename it's waiting for and the size it expects.

To fill one in: save your art at exactly that path and filename, then run
`node build.js`. The box becomes your image. Nothing else to change.

```
assets/img/objects/psp-umd.webp     ← the six home-page object tiles
assets/img/character/calvino.webp   ← the pixel-art character
assets/img/character/wordmark.webp  ← the big 90s wordmark
assets/img/character/logo.webp      ← the small logo in the header
assets/img/<slug>/…                 ← everything on a project page
assets/img/loops/…                  ← the strip at the bottom of home
```

Export **WebP** (or AVIF) where you can — smaller files, same quality. Keep
anything on the first screen under 300 KB. If a size in the JSON doesn't
match your real file, update `width` and `height` so the page doesn't jump
while it loads.

`build.js` also prints that list in the terminal every time you run it.

---

## Changing things

### Text
Everything readable on the site is in `data/projects.json`. Anything written
as `[FILLER: …]` or `[ALT] …` is waiting for your words. `[ALT]` text is what
a screen reader and a search engine read when they can't see the picture —
describe what's in the image.

### Your contact details
`site.contact` in the data file. Anything in `[square brackets]` renders as a
dashed slot instead of a broken link, so nothing is ever wrong on the live
site. Add a resume with `"resumeUrl"`, and anything else — Instagram, LinkedIn
— in `"links"`.

### Tile sizes
`site.objects` holds one `height` per object, in CSS pixels, at true relative
scale (2.6 px per mm of the real object). Nudge a number, rebuild, look.

```json
"toy-figure": { "label": "toy figure", "height": 260, "width": 120 }
```

### Where the character sits
`site.home.characterSlot.position` — `"right"` (now) or `"below"`.

### Adding a project
Copy any entry in `"projects"`, change `slug`, `brand`, `format`, `line`,
`object`, `description` and `modules`, rebuild. A new folder
`work/<slug>/` appears and a seventh tile joins the grid — the stacks grow
on their own, no layout work needed. The seven in `"upcoming"` are parked:
move one into `"projects"` when it's ready.

Set `"listed": false` on a project to keep its page live but hide its tile
from the home grid — useful for sending one link to one recruiter.

### Work modules
`"modules"` is the work section of a project page, rendered in order. Each
one takes an optional `"heading"` and `"note"`, which is how Tubi shows a TV
spot, three socials and three prints as three labelled groups.

| `"type"` | what it is |
|---|---|
| `video` | poster-first YouTube/Vimeo embed; nothing loads until it's clicked |
| `carousel` | swipe, arrow keys, and prev/next buttons |
| `stills` | `"layout": "grid"` or `"full-bleed"` |
| `mockup` | work shown in place |
| `loop` | a muted looping video file |
| `process` | a collapsed process peek |
| `text` | plain paragraphs |

For a video, fill in `"id"` — the part of the link after `v=` on YouTube, or
the number on Vimeo — and set `"provider"` to `"youtube"` or `"vimeo"`.

### The pitch deck
A project's `"deck"` is `null`, and the whole section stays off the page.
When a deck exists:

```json
"deck": { "heading": "Pitch deck", "embedUrl": "https://…", "aspect": "16/9" }
```

### Adding a whole new page
Pages other than projects are small functions at the bottom of `build.js`
(`renderAbout`, `renderPlay`). Copy one, point it at a new key in the data
file, and call it in `main()`.

---

## Moving to your own domain later

Three steps, in this order:

1. At your registrar, point the domain at GitHub Pages — four `A` records for
   the apex (`185.199.108.153`, `.109.153`, `.110.153`, `.111.153`), or a
   `CNAME` to `calvinscottj.github.io` for a `www.` subdomain.
2. GitHub → this repo → **Settings → Pages → Custom domain**: type the
   domain, save, then tick **Enforce HTTPS** once the certificate is issued.
   GitHub commits a `CNAME` file to the repo — leave it there.
3. In `data/projects.json`, change **one line**:

   ```json
   "siteUrl": "https://your-domain.com/",
   ```

   Then `node build.js`, commit and push.

Every link on the site is relative, so only `siteUrl` needs to change — it
feeds the canonical tag and the share-image URLs that make links preview
properly. The old `calvinscottj.github.io` address keeps redirecting to the
new one.

---

## What's where

```
build.js              the generator — plain Node, core modules only
data/projects.json    everything you edit
templates/            the page shell, head tags, header, footer
assets/css/site.css   one stylesheet
assets/js/main.mjs    video embeds, carousel, loops — enhancement only
ART-TODO.md           the checklist of grey boxes, rewritten each build
index.html  work/  about/  play/  404.html   generated, don't hand-edit
.nojekyll             tells GitHub to serve the files as they are
```

The generated HTML files are committed on purpose: GitHub Pages serves them
straight from the repo, so there's nothing to build in the cloud and nothing
that can break at deploy time.

Pages work with JavaScript switched off — videos fall back to a real link,
carousels to a normal scroller.
