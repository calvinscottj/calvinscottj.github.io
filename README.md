# calvinscott.work

Calvin Scott's portfolio. Static HTML, CSS and vanilla JavaScript — no
frameworks, no npm packages, no subscription, nothing to renew.

Live at **https://calvinscott.work/**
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

## Unfinished work, and where it goes

The site is live, so **nothing unfinished shows on it**. That is the
`"hideUnfinished": true` line near the top of `data/projects.json`:

- a line you haven't written yet renders as **nothing** — and so does
  whatever wrapped it, so there is never an empty paragraph;
- art that isn't on disk leaves **no grey box**;
- a section whose pictures are all still to come **drops out entirely**,
  heading and all, rather than showing an empty frame under a title.

Nothing is deleted — it is in the data file, just not on the page.

**Open [`TODO.md`](TODO.md) — that's the checklist.** Every line still to
write (with the exact field to put it in), every image still to make (with
its path and size), and any video still missing a link. `node build.js`
rewrites it every run, so it is never out of date and it shrinks as you work.

### Seeing the gaps while you work
Set `"hideUnfinished": false` and rebuild. The grey boxes and the
`[FILLER: …]` lines come back so you can see exactly what is missing and
where it sits on the page. **Set it back to `true` before you push**, or the
gaps go live.

```bash
# edit data/projects.json, then:
node build.js
git add -A && git commit -m "Write the Tubi description" && git push
```

Every grey dashed box on the site is a **placeholder for art that isn't on
disk yet**. It shows the filename it's waiting for and the size it expects.

To fill one in: save your art at exactly that path and filename, then run
`node build.js`. The box becomes your image. Nothing else to change.

```
assets/img/objects/<slug>.webp      ← the six home-page object tiles
assets/img/character/logo.webp      ← the logo, which is the whole masthead
assets/img/covers/<slug>.webp       ← cover frames for Breadth of work
assets/img/<slug>/…                 ← everything on a project page
assets/sketches/…                   ← the Play page's PDFs
```

Export **WebP** (or AVIF) where you can — smaller files, same quality. If a
size in the JSON doesn't match your real file, update `width` and `height`
so the page doesn't jump while it loads.

### The objects are PNG on disk and WebP on the web
`assets/img/objects/` holds both: the trimmed PNG you export from, and a
WebP beside it. The build looks for `.avif`, then `.webp`, then `.png`, and
serves the first one it finds — so the WebP is what goes out, and the PNG
stays as the thing to re-export from.

When you replace an object, save the PNG and make the WebP next to it:

```bash
cwebp -q 88 -alpha_q 100 assets/img/objects/tubi.png -o assets/img/objects/tubi.webp
```

That one change took the home page's first screen from 2.8 MB to 462 KB.
If you skip the WebP step nothing breaks — the build just falls back to
your PNG, and the page gets heavy again.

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

### Why the home page is always one screen
The objects are not sized in pixels. Each one is stored as a fraction of the
tallest object (`--art-r`), and the stylesheet works out one row height from
the space actually left over once the masthead and the footer have taken
theirs. So the masthead can grow, the footer can gain a line, and the objects
simply get smaller together — the footer stays on screen and the three
formats keep their true relative scale. Nothing here needs re-tuning by hand.

On a phone the six objects run down one column and the page scrolls, which is
normal for a phone.

### Adding a project
Copy any entry in `"projects"`, change `slug`, `brand`, `format`, `line`,
`object`, `description` and `modules`, rebuild. A new folder
`work/<slug>/` appears and a seventh tile joins the grid — the stacks grow
on their own, no layout work needed.

Set `"listed": false` on a project to keep it off the home page. It still
gets its own page and still shows up under **Breadth of work** in More Work,
which is where the older campaigns and films live. An unlisted project needs
a `"cover"` image instead of an `"object"`:

```json
"cover": { "src": "assets/img/covers/merlin.webp", "width": 640,
           "height": 360, "alt": "Merlin — Advertisement" }
```

The heading over that second group is `site.workIndexMoreHeading`. A project
with no `"line"` yet just shows its name — nothing breaks.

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

An **unlisted Vimeo** video also needs its privacy hash, or the link answers
404. In `https://vimeo.com/1251954027/0bb493fd75` the number is the `id` and
the second part is the `hash`:

```json
{ "type": "video", "provider": "vimeo",
  "id": "1251954027", "hash": "0bb493fd75", "aspect": "16:9" }
```

Every video has a `"poster"` — the frame behind the play button. The ones
there now were taken from the videos themselves, so they are the thumbnail
YouTube or Vimeo already shows. Swap in a frame you'd rather have whenever
you like; it's just an image path.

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

## The domain

The site is served from **calvinscott.work**, set up in three steps that are
now done:

1. At the registrar, the apex points at GitHub Pages with four `A` records
   (`185.199.108.153`, `.109.153`, `.110.153`, `.111.153`), and `www.` is a
   `CNAME` to `calvinscottj.github.io`.
2. GitHub → this repo → **Settings → Pages → Custom domain** holds the domain,
   with **Enforce HTTPS** ticked. GitHub's `CNAME` file sits in the repo root
   and the build leaves it alone — don't delete it.
3. `data/projects.json` carries the domain on one line:

   ```json
   "siteUrl": "https://calvinscott.work/",
   ```

Every link on the site is relative, so `siteUrl` is the only place the host
appears. It feeds the canonical tag and the share-image URLs that make links
preview properly. `calvinscottj.github.io` still answers and redirects here.

To move the site again, change that one line, run `node build.js`, and push.

---

## What's where

```
build.js              the generator — plain Node, core modules only
data/projects.json    everything you edit
templates/            the page shell, head tags, header, footer
assets/css/site.css   one stylesheet
assets/js/main.mjs    video embeds, carousel, loops — enhancement only
TODO.md               everything still to do, rewritten each build
index.html  work/  about/  play/  404.html   generated, don't hand-edit
.nojekyll             tells GitHub to serve the files as they are
```

The generated HTML files are committed on purpose: GitHub Pages serves them
straight from the repo, so there's nothing to build in the cloud and nothing
that can break at deploy time.

Pages work with JavaScript switched off — videos fall back to a real link,
carousels to a normal scroller.
