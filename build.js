#!/usr/bin/env node
/*
 * build.js — zero-dependency static site builder for calvinscott.work
 *
 * Reads  : data/projects.json  +  templates/*.html
 * Writes : index.html, work/<slug>/index.html, about/index.html,
 *          play/index.html, 404.html
 *
 * Core Node only (node:fs). No npm packages, no install step.
 * Run with:  node build.js
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

/* ------------------------------------------------------------------ util */

const ROOT = new URL('.', import.meta.url).pathname;

const read = (p) => readFileSync(ROOT + p, 'utf8');

function write(p, body) {
  const parts = p.split('/');
  if (parts.length > 1) {
    mkdirSync(ROOT + parts.slice(0, -1).join('/'), { recursive: true });
  }
  writeFileSync(ROOT + p, body);
  return p;
}

const exists = (p) => (p ? existsSync(ROOT + p.replace(/^\/+/, '')) : false);

/*
 * Content hash for the stylesheet and the script, appended to their URLs so
 * a browser picks up a change the moment it is deployed instead of serving
 * yesterday's cached copy. Same bytes in, same hash out, so a rebuild with
 * no edits still produces identical HTML.
 */
const VER = {};
function assetVersion(p) {
  if (VER[p]) return VER[p];
  let hash = 0x811c9dc5;
  const bytes = readFileSync(ROOT + p);
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (VER[p] = hash.toString(36));
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* Fill {{TOKEN}} placeholders in a template string. */
function fill(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : ''
  );
}

/* Join siteUrl + relative path into one absolute URL (canonical / OG only). */
function abs(siteUrl, rel) {
  return siteUrl.replace(/\/+$/, '') + '/' + String(rel || '').replace(/^\/+/, '');
}

const indent = (html, pad) =>
  html.split('\n').map((l) => (l.trim() ? pad + l : l)).join('\n');

/* ------------------------------------------------------- image / assets */

let missing = [];
/* which page is being rendered, so the art checklist can say where each
   missing file shows up */
let where = '';
/* video modules with no YouTube/Vimeo id yet */
let pendingVideos = [];

/*
 * Renders an <img> when the file exists on disk, and a flat grey labelled
 * placeholder box when it does not. Calvin drops the real file in at the
 * same path and the box becomes the image on the next build.
 */
function art(spec, opts = {}) {
  const o = { base: '', className: '', lazy: true, sizes: '', ...opts };
  if (!spec || !spec.src) return '';
  const w = spec.width || 800;
  const h = spec.height || 600;
  const cls = ['art', o.className].filter(Boolean).join(' ');
  const styleH = o.heightPx ? ` style="--art-h:${o.heightPx}px"` : '';

  if (exists(spec.src)) {
    return (
      `<img class="${cls}" src="${esc(o.base + spec.src)}" alt="${esc(altOf(spec))}"` +
      ` width="${w}" height="${h}"` +
      (o.lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"') +
      (o.sizes ? ` sizes="${esc(o.sizes)}"` : '') +
      styleH + '>'
    );
  }

  missing.push({ src: spec.src, width: w, height: h, where, alt: spec.alt });
  /* not made yet: leave a gap, not a grey box */
  if (HIDE) return '';
  const name = spec.src.split('/').pop();
  /* alt:"" means decorative — the surrounding link or caption already names
     it, so the placeholder box is hidden from screen readers too. */
  const label =
    spec.alt === ''
      ? ' aria-hidden="true"'
      : ` role="img" aria-label="Placeholder for ${esc(spec.alt || name)}"`;
  return (
    `<div class="${cls} ph"${label}` +
    ` style="aspect-ratio:${w}/${h}${o.heightPx ? `;--art-h:${o.heightPx}px` : ''}">` +
    `<span class="ph-name">${esc(name)}</span>` +
    `<span class="ph-size">${w}&times;${h}</span>` +
    `</div>`
  );
}

/* ------------------------------------------------------------- contact */

/*
 * Any contact value written in square brackets — "[EMAIL — Calvin to supply]"
 * — renders as a visible unlinked slot instead of a broken mailto/tel link.
 */
/* exactly three pictures should share one row, not wrap to 2 + 1 */
const threeUp = (m) =>
  (m.items || []).filter(shown).length === 3 ? ' is-3up' : '';

const isSlot = (v) => typeof v === 'string' && v.trim().startsWith('[');

/*
 * Unfinished work is kept off the live site, not deleted. HIDE is set from
 * site.hideUnfinished (on unless the data file turns it off). With it on:
 *   - a [FILLER: …] slot renders as nothing, and whatever wrapped it goes
 *     too, so there is never an empty paragraph or a stray heading;
 *   - art that is not on disk renders as nothing instead of a grey box;
 *   - an "[ALT] x" alt becomes "x", since the image itself is real.
 * Everything skipped is still recorded, and comes out in TODO.md.
 */
let HIDE = true;
const skipped = [];

/*
 * A page still needs a description for search results and link previews
 * even while the written one is a slot, so these fall back to the facts
 * already in the data file rather than to nothing.
 */
function siteDesc(site) {
  const written = txt(site.description, 'the site description (search results, link previews)');
  if (written) return written;
  return [site.name, site.role].filter(Boolean).join(' — ') +
    (site.studio ? `. ${site.studio}.` : '.');
}
function projDesc(prj) {
  const written = txt(prj.description);
  if (written) return written;
  return [prj.brand, prj.line || prj.format].filter(Boolean).join(' — ') + '.';
}

/*
 * An image only counts as content if it is on disk, once hiding is on.
 * Filtering happens before art() runs, so record the miss here instead —
 * otherwise hiding a picture would also hide it from the to-do list.
 */
function shown(it) {
  if (!it || !it.src) return false;
  if (exists(it.src)) return true;
  missing.push({
    src: it.src,
    width: it.width || 800,
    height: it.height || 600,
    where,
    alt: it.alt,
  });
  return !HIDE;
}

/* visible copy: a slot becomes empty, so the caller can drop its wrapper */
function txt(v, note) {
  if (!isSlot(v)) return v || '';
  if (note) skipped.push({ kind: 'text', what: note, text: String(v), where });
  return HIDE ? '' : v;
}

/* alt text: the image is real even when its description is still a stub */
function altOf(spec) {
  const a = spec && spec.alt;
  if (typeof a !== 'string') return '';
  if (!isSlot(a)) return a;
  const stripped = a.replace(/^\s*\[[^\]]*\]\s*/, '');
  return HIDE ? stripped : a;
}

function cLink(href, text, cls, rel) {
  if (isSlot(text)) return `<span class="${cls} ph-text">${esc(text)}</span>`;
  return `<a class="${cls}" href="${esc(href)}"${rel ? ` rel="${rel}"` : ''}>${esc(text)}</a>`;
}

function contactBits(site, cls) {
  const c = site.contact || {};
  const bits = [];
  if (c.email) bits.push(cLink('mailto:' + c.email, c.email, cls));
  if (c.phone) bits.push(cLink('tel:' + (c.phoneHref || c.phone), c.phone, cls));
  if (c.resumeUrl) bits.push(cLink(c.resumeUrl, c.resumeLabel || 'Resume', cls));
  (c.links || []).forEach((l) => bits.push(cLink(l.url, l.label, cls, 'me')));
  return bits;
}

/* ------------------------------------------------------------ head / chrome */

function head(site, page, T) {
  const title = page.title;
  const desc = page.description || siteDesc(site) || '';
  const ogImg = page.shareImage || site.shareImage;
  /* A share image is only ever a meta tag, so it never passes through art()
   * and a missing one was invisible to the to-do list. Record it here. It is
   * the picture Slack, iMessage and search results show for the page, so a
   * broken path is worth knowing about even though nothing on the page moves. */
  if (ogImg && !exists(ogImg)) {
    missing.push({
      src: ogImg,
      width: 1200,
      height: 630,
      where,
      alt: 'link preview, shown when the page is shared',
    });
  }
  return fill(T.head, {
    TITLE: esc(title),
    DESCRIPTION: esc(desc),
    CANONICAL: esc(abs(site.siteUrl, page.path)),
    OG_TYPE: page.ogType || 'website',
    OG_IMAGE: esc(abs(site.siteUrl, ogImg)),
    OG_IMAGE_ALT: esc(
      altOf({ alt: page.shareImageAlt }) || altOf({ alt: site.shareImageAlt }) || title
    ),
    SITE_NAME: esc(site.name),
    BASE: esc(page.base),
    CSSV: assetVersion('assets/css/site.css'),
    THEME: esc(site.themeColor || '#f4f1ea'),
  });
}

function header(site, page, T) {
  const nav = site.nav
    .map((item) => {
      const href = page.base + item.href.replace(/^\//, '');
      const current = item.href === page.navHref;
      return (
        `<li><a href="${esc(href || './')}"${current ? ' aria-current="page"' : ''}>` +
        `${esc(item.label)}</a></li>`
      );
    })
    .join('\n      ');

  const logo = site.logoSlot && site.logoSlot.image
    ? art(site.logoSlot.image, { base: page.base, lazy: false, className: 'logo-art' })
    : `<span class="logo-type">${esc(site.name)}</span>`;

  return fill(T.header, {
    HOME: esc(page.base || './'),
    LOGO: logo,
    NAV: nav,
    LOGO_LABEL: esc(site.name + ' — home'),
  });
}

function footer(site, page, T) {
  const bits = contactBits(site, 'foot-link');
  return fill(T.footer, {
    CONTACT: bits.join('\n      <span class="sep" aria-hidden="true">/</span>\n      '),
    NAME: esc(site.name),
    YEAR: String(site.year || new Date().getFullYear()),
  });
}

function page(site, p, T) {
  return fill(T.base, {
    HEAD: indent(head(site, p, T), '  '),
    BODYCLASS: esc(p.bodyClass || ''),
    HEADER: indent(header(site, p, T), '  '),
    MAIN: indent(p.main, '  '),
    FOOTER: indent(footer(site, p, T), '  '),
    SCRIPTS: p.scripts || '',
  });
}

/* ------------------------------------------------------------------ home */

/*
 * One object image per project, named after its slug. Whichever format is
 * on disk wins, best first — so dropping in a .webp later takes over from
 * the .png with no edit to the data file.
 */
function tileSrc(slug) {
  for (const ext of ['avif', 'webp', 'png']) {
    const candidate = `assets/img/objects/${slug}.${ext}`;
    if (exists(candidate)) return candidate;
  }
  return `assets/img/objects/${slug}.webp`;
}

function tile(site, prj, page) {
  const obj = site.objects[prj.object] || {};
  const h = obj.height || 150;
  const lay = prj.tileLayout || {};
  /*
   * Every object is sized as a fraction of the tallest one, so one row
   * height drives the whole field and the three formats keep their true
   * proportions at any viewport. The stylesheet picks the row height from
   * the space left over once the masthead and the footer have theirs.
   */
  const maxH = Math.max(
    ...Object.values(site.objects).map((o) => o.height || 150)
  );
  const vars = [
    `--art-h:${h}px`,
    `--art-r:${(h / maxH).toFixed(4)}`,
    `--rot:${lay.rotate || 0}deg`,
    `--raise-r:${((lay.raise || 0) / maxH).toFixed(4)}`,
  ].join(';');
  /* The tile art is decorative: the link's own text says "Tubi, 360
     campaign", so repeating it in alt text would double-announce it. */
  const spec = prj.tile || {
    src: tileSrc(prj.slug),
    width: obj.width || 200,
    height: obj.height || 200,
    alt: '',
  };
  /*
   * No visible label: the object art carries the brand. The name and the
   * format stay in the markup so the link still announces as
   * "Tubi, 360 campaign" to a screen reader and reads well in search.
   */
  const flag = prj.wip ? `<span class="tile-flag">${esc(prj.wip)}</span>` : '';
  return `<li class="tile-cell" style="${vars}">
  <a class="tile" href="${esc(page.base + 'work/' + prj.slug + '/')}">
    <span class="tile-art">
      ${art(spec, { base: page.base, lazy: false, heightPx: h, className: 'tile-img' })}
    </span>
    <span class="vh">${esc(prj.brand)} &mdash; ${esc(prj.format)}${
      prj.wip ? ` (${esc(prj.wip)})` : ''
    }</span>
    ${flag}
  </a>
</li>`;
}

function renderHome(site, projects, T) {
  where = 'Home page  /';
  const p = {
    title: site.homeTitle,
    description: siteDesc(site),
    path: '',
    base: '',
    navHref: '/',
    bodyClass: 'page-home',
    scripts: `  <script type="module" src="assets/js/main.mjs?v=${assetVersion('assets/js/main.mjs')}"></script>`,
  };

  const listed = projects.filter((x) => x.listed !== false);
  const per = site.home.tilesPerStack || 3;

  /*
   * One flat list in slot order 1..6, filling each shelf left to right. The
   * stylesheet lays it out as equal columns on wide screens and a single
   * 1-to-6 column on phones, so source order and reading order always match
   * and a seventh project simply joins the last shelf.
   */
  const tilesHtml = listed.map((prj) => tile(site, prj, p)).join('\n  ');

  const ch = site.home.characterSlot || {};
  const character = ch.image
    ? `<div class="character character--${esc(ch.position || 'right')}">
    ${art(ch.image, { base: '', lazy: false, className: 'character-art' })}
  </div>`
    : '';


  /*
   * The logo in the header is the whole masthead now, so the home page has
   * no separate hero. The h1 stays for screen readers and search engines.
   */
  const h1 = `<h1 class="vh">${esc(site.name)} &mdash; ${esc(site.role)}</h1>`;

  const main = `<main id="main">
${h1}
<section class="stage${ch.image ? ` stage--character-${esc(ch.position || 'right')}` : ' stage--wide'}" aria-labelledby="work-h">
  <h2 class="vh" id="work-h">Selected work</h2>
  <div class="stage-inner">
    <ul class="shelf" style="--cols:${per}">
  ${tilesHtml}
    </ul>
    ${character}
  </div>
</section>

</main>`;

  p.main = main;
  return write('index.html', page(site, p, T));
}

/* --------------------------------------------------------- work modules */

/*
 * An unlisted Vimeo video needs its privacy hash on both the watch page and
 * the player, or the link answers 404. It goes in the module as "hash".
 */
function watchUrl(m) {
  if (m.provider === 'vimeo')
    return `https://vimeo.com/${m.id}${m.hash ? '/' + m.hash : ''}`;
  return `https://www.youtube.com/watch?v=${m.id}`;
}

function embedUrl(m) {
  const q = 'autoplay=1&rel=0';
  if (m.provider === 'vimeo')
    return `https://player.vimeo.com/video/${m.id}?${m.hash ? `h=${m.hash}&` : ''}${q}`;
  return `https://www.youtube-nocookie.com/embed/${m.id}?${q}`;
}

/* Poster-first embed for one video. Nothing loads from YouTube or Vimeo
   until it is clicked; with JavaScript off the poster is a plain link. */
function videoEmbed(m, prj, p) {
  const ar = String(m.aspect || '16:9').replace(':', '/');

  if (!m.id) {
    pendingVideos.push({ label: m.label || m.title || prj.brand, aspect: m.aspect || '16:9', where });
    /* no link yet: a slot in the shape the finished video will be */
    return `<div class="video-slot ph ph--slot" role="img" aria-label="Video embed slot" style="aspect-ratio:${ar}">
    <span class="ph-name">${esc(m.label || 'Video embed')}</span>
    <span class="ph-size">YouTube or Vimeo link needed &middot; ${esc(m.aspect || '16:9')}</span>
  </div>`;
  }

  const poster = m.poster || {
    src: `assets/img/${prj.slug}/poster-${m.id}.webp`,
    width: 1600,
    height: 900,
    alt: `[ALT] ${prj.brand} video poster`,
  };

  return `<a class="video" href="${esc(watchUrl(m))}"
     data-video data-provider="${esc(m.provider || 'youtube')}" data-id="${esc(m.id)}"
     data-embed="${esc(embedUrl(m))}"
     style="aspect-ratio:${ar}">
    ${art(poster, { base: p.base, className: 'video-poster' })}
    <span class="video-play" aria-hidden="true"></span>
    <span class="video-cta">Play <span class="video-title">${esc(m.title || prj.brand)}</span></span>
  </a>`;
}

function moduleHtml(m, prj, p, i) {
  /* deterministic: the same data must always build byte-identical HTML */
  const headingId = `${prj.slug}-m${i + 1}`;
  const heading = m.heading
    ? `<h3 class="hd-module" id="${headingId}">${esc(m.heading)}</h3>`
    : '';
  const noteText = txt(m.note, `module note (${m.heading || m.type})`);
  const note = noteText ? `<p class="module-note">${esc(noteText)}</p>` : '';
  /*
   * A module whose pictures are all still to come renders as nothing —
   * heading included — rather than as an empty frame under a title.
   */
  const wrap = (inner, cls) => {
    const bare = inner.replace(/<[^>]*>/g, '').trim();
    const hasMedia = /<(img|iframe|video|a |div class="video)/.test(inner);
    if (HIDE && !bare && !hasMedia) return '';
    return `<section class="module module--${cls}"${
      m.heading ? ` aria-labelledby="${headingId}"` : ''
    }>
  ${heading}${note}
  ${inner}
</section>`;
  };

  switch (m.type) {
    case 'video':
      return wrap(videoEmbed(m, prj, p), 'video');

    /*
     * A row of videos that belong together — three vertical social cuts,
     * say — so they read as one group instead of three long sections.
     */
    case 'video-group': {
      const cells = (m.items || [])
        .map(
          (v) => `<li class="video-cell">
      <figure>
        ${videoEmbed({ aspect: m.aspect, provider: m.provider, ...v }, prj, p)}
        ${(() => { const c = txt(v.caption, 'video caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
        )
        .join('\n    ');
      const vertical = String(m.aspect || '').startsWith('9');
      return wrap(
        `<ul class="video-row${vertical ? ' video-row--vertical' : ''}">
    ${cells}
  </ul>`,
        'video-group'
      );
    }

    case 'carousel': {
      const items = (m.items || [])
        .filter(shown)
        .map(
          (it, i) => `<li class="car-cell" id="${prj.slug}-${m.key || 'car'}-${i + 1}">
      <figure>
        ${art(it, { base: p.base, className: 'car-img' })}
        ${(() => { const c = txt(it.caption, 'image caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
        )
        .join('\n    ');
      return wrap(
        `<div class="carousel" data-carousel data-label="${esc(m.heading || prj.brand)}">
    <ul class="car-track">
    ${items}
    </ul>
  </div>`,
        'carousel'
      );
    }

    case 'stills': {
      /* full-bleed stills run one per row; grid stills share the row, so the
       * browser needs a different width hint for each. */
      const stillSizes =
        m.layout === 'full-bleed'
          ? '(max-width: 800px) 100vw, 50vw'
          : '(max-width: 620px) 100vw, 33vw';
      const items = (m.items || [])
        .filter(shown)
        .map(
          (it) => `<li class="still-cell">
      <figure>
        ${art(it, { base: p.base, className: 'still-img', sizes: stillSizes })}
        ${(() => { const c = txt(it.caption, 'image caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
        )
        .join('\n    ');
      return wrap(
        /* no srcset yet, but keep this honest so one can be added safely */
        `<ul class="stills stills--${esc(m.layout || 'grid')}${threeUp(m)}">
    ${items}
  </ul>`,
        'stills'
      );
    }

    case 'mockup': {
      const items = (m.items || [])
        .filter(shown)
        .map(
          (it) => `<li class="mock-cell">
      <figure>
        ${art(it, { base: p.base, className: 'mock-img' })}
        ${(() => { const c = txt(it.caption, 'image caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
        )
        .join('\n    ');
      return wrap(`<ul class="mockups${threeUp(m)}">\n    ${items}\n  </ul>`, 'mockup');
    }

    case 'loop': {
      const src = m.src || '';
      if (!exists(src)) {
        return wrap(
          art(
            m.poster || { src, width: m.width || 640, height: m.height || 360, alt: '[ALT] loop' },
            { base: p.base }
          ),
          'loop'
        );
      }
      return wrap(
        `<video class="loop loop--module" src="${esc(p.base + src)}"${
          m.poster && exists(m.poster.src) ? ` poster="${esc(p.base + m.poster.src)}"` : ''
        } width="${m.width || 640}" height="${m.height || 360}" muted loop playsinline preload="none" aria-label="${esc(
          m.alt || '[ALT] looping clip'
        )}"></video>`,
        'loop'
      );
    }

    case 'process': {
      const shownItems = (m.items || []).filter(shown);
      const items = shownItems
        .map((it) => `<li class="peek-cell">${art(it, { base: p.base })}</li>`)
        .join('\n      ');
      const bodyText = txt(m.body, `module body (${m.heading || m.type})`);
      if (HIDE && !items && !bodyText) return '';
      return wrap(
        `<details class="peek">
    <summary>${esc(m.summary || 'Process peek')}</summary>
    <div class="peek-body">
      ${bodyText ? `<p>${esc(bodyText)}</p>` : ''}
      ${items ? `<ul class="peek-grid">\n      ${items}\n      </ul>` : ''}
    </div>
  </details>`,
        'process'
      );
    }

    case 'text':
      return wrap(`<div class="prose">${(m.paragraphs || []).map((t) => `<p>${esc(t)}</p>`).join('\n  ')}</div>`, 'text');

    default:
      return '';
  }
}

/* ------------------------------------------------------------- project */

function renderProject(site, projects, i, T) {
  const prj = projects[i];
  where = `${prj.brand}  /work/${prj.slug}/`;
  const p = {
    title: `${prj.brand}${prj.line ? ' — ' + prj.line : ''} | ${site.name}, ${site.role}`,
    description: projDesc(prj),
    path: `work/${prj.slug}/`,
    base: '../../',
    navHref: '/',
    bodyClass: 'page-project',
    ogType: 'article',
    shareImage: prj.shareImage || site.shareImage,
    scripts: `  <script type="module" src="../../assets/js/main.mjs?v=${assetVersion('assets/js/main.mjs')}"></script>`,
  };

  /*
   * A collaborator's name links to their portfolio. site.people holds one
   * URL per person; a project can override it in "creditLinks" to point at
   * that person's page for this piece of work rather than their front door.
   * Calvin is not in the map — this is his site.
   */
  const peopleUrl = (name) =>
    (prj.creditLinks || {})[name] || (site.people || {})[name] || '';
  const creditName = (name) => {
    const href = peopleUrl(name);
    if (!href) return esc(name);
    return `<a class="credit-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(
      name
    )}<span class="vh"> (opens in a new tab)</span></a>`;
  };

  const credits = (prj.credits || [])
    .map((cr) => ({
      role: cr.role,
      names: (cr.names || []).filter((n) => {
        if (!isSlot(n)) return true;
        skipped.push({ kind: 'text', what: `a name under "${cr.role}"`, text: n, where });
        return !HIDE;
      }),
    }))
    .filter((cr) => cr.names.length)
    .map(
      (cr) => `<div class="credit">
      <dt>${esc(cr.role)}</dt>
      <dd>${cr.names.map(creditName).join(', ')}</dd>
    </div>`
    )
    .join('\n    ');

  const work = (prj.modules || []).map((m, i) => moduleHtml(m, prj, p, i)).join('\n\n');

  /* the heading goes with the paragraphs: no "The thinking" over nothing */
  const deeperText = (prj.deeper || [])
    .map((t) => txt(t, 'a "The thinking" paragraph'))
    .filter(Boolean);
  const deeper = deeperText.length
    ? `<section class="deeper" aria-labelledby="deeper-h">
  <h2 class="hd-section" id="deeper-h">${esc(prj.deeperHeading || 'The thinking')}</h2>
  <div class="prose prose--deeper">
    ${deeperText.map((t) => `<p>${esc(t)}</p>`).join('\n    ')}
  </div>
</section>`
    : '';

  /* Pitch deck slot: rendered only once a deck exists in the data file. */
  const deck = prj.deck
    ? `<section class="deck" aria-labelledby="deck-h">
  <h2 class="hd-section" id="deck-h">${esc(prj.deck.heading || 'Pitch deck')}</h2>
  ${
    prj.deck.embedUrl
      ? `<div class="deck-frame" style="aspect-ratio:${esc(prj.deck.aspect || '16/9')}">
    <iframe src="${esc(prj.deck.embedUrl)}" title="${esc(
          prj.deck.title || prj.brand + ' pitch deck'
        )}" loading="lazy" allowfullscreen></iframe>
  </div>`
      : `<div class="ph ph--slot" role="img" aria-label="Pitch deck slot"><span class="ph-name">Pitch deck</span><span class="ph-size">embed URL needed</span></div>`
  }
  ${prj.deck.downloadUrl ? `<p><a class="btn" href="${esc(prj.deck.downloadUrl)}">Download the deck (PDF)</a></p>` : ''}
</section>`
    : '';

  const btsItems = (prj.bts || []).filter(shown);
  const bts = btsItems.length
    ? `<section class="bts" aria-labelledby="bts-h">
  <h2 class="hd-section" id="bts-h">${esc(prj.btsHeading || 'Behind the scenes')}</h2>
  <ul class="bts-grid">
    ${btsItems
      .map(
        (it) => `<li class="bts-cell">
      <figure>
        ${art(it, { base: p.base, className: 'bts-img' })}
        ${(() => { const c = txt(it.caption, 'image caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
      )
      .join('\n    ')}
  </ul>
</section>`
    : '';

  const listed = projects.filter((x) => x.listed !== false);
  const pos = listed.findIndex((x) => x.slug === prj.slug);
  const next = listed[(pos + 1) % listed.length];
  const nextNav =
    next && next.slug !== prj.slug
      ? `<a class="next-project" href="../${esc(next.slug)}/">
    <span class="next-kicker">Next project</span>
    <span class="next-brand">${esc(next.brand)}</span>
    <span class="next-format">${esc(next.format)}</span>
  </a>`
      : '';

  const main = `<main id="main">
<article class="project">
  <header class="project-top">
    <p class="kicker">
      <span class="brand">${esc(prj.brand)}</span>
      <span class="sep" aria-hidden="true">/</span>
      <span class="format">${esc(prj.format)}</span>
      ${prj.wip ? `<span class="tile-flag tile-flag--page">${esc(prj.wip)}</span>` : ''}
    </p>
    <h1 class="line">${esc(prj.line || prj.brand)}</h1>
    ${(() => { const d = txt(prj.description, 'the project description'); return d ? `<p class="summary">${esc(d)}</p>` : ''; })()}
    <dl class="credits">
    ${credits}
    </dl>
  </header>

  <section class="work" aria-labelledby="work-h">
    <h2 class="hd-section" id="work-h">The work</h2>
${indent(work, '    ')}
  </section>

${indent(deeper, '  ')}
${indent(deck, '  ')}
${indent(bts, '  ')}
</article>

<nav class="project-nav" aria-label="More work">
  ${nextNav}
  <a class="back-all" href="../../">Back to all work</a>
</nav>
</main>`;

  p.main = main;
  return write(`work/${prj.slug}/index.html`, page(site, p, T));
}

/* ------------------------------------------------- about / play / 404 */

function renderSimple(site, cfg, T) {
  const p = {
    title: cfg.title,
    description: cfg.description,
    path: cfg.path,
    base: cfg.base,
    navHref: cfg.navHref,
    bodyClass: cfg.bodyClass,
    scripts: cfg.base === null ? '' : `  <script type="module" src="${cfg.base}assets/js/main.mjs?v=${assetVersion('assets/js/main.mjs')}"></script>`,
  };
  p.main = cfg.main(p);
  return write(cfg.out, page(site, p, T));
}

/*
 * /work/ — the "More Work" page: every project in one list, including any
 * marked "listed": false, which are kept off the home page.
 */
function renderWorkIndex(site, projects, T) {
  where = 'More Work  /work/';
  const p = {
    title: `Work — ${site.name}, ${site.role}`,
    description: siteDesc(site),
    path: 'work/',
    base: '../',
    navHref: '/work/',
    bodyClass: 'page-work',
    scripts: `  <script type="module" src="../assets/js/main.mjs?v=${assetVersion('assets/js/main.mjs')}"></script>`,
  };

  const row = (prj) => `<li class="wi-cell">
      <a class="wi-link" href="${esc(prj.slug)}/">
        <span class="wi-art${prj.cover ? ' wi-art--cover' : ''}">${
          prj.cover
            ? art(prj.cover, { base: p.base, className: 'wi-img wi-img--cover' })
            : art({ src: tileSrc(prj.slug), width: 200, height: 200, alt: '' }, { base: p.base, className: 'wi-img' })
        }</span>
        <span class="wi-text">
          <span class="wi-brand">${esc(prj.brand)}</span>
          <span class="wi-format">${esc(prj.format)}${
            prj.wip ? ` &middot; ${esc(prj.wip)}` : ''
          }</span>
          ${prj.line ? `<span class="wi-line">${esc(prj.line)}</span>` : ''}
        </span>
      </a>
    </li>`;

  /*
   * The home page's six come first, then everything else under its own
   * heading, so a long list still reads as two things rather than one.
   */
  const featured = projects.filter((x) => x.listed !== false);
  const rest = projects.filter((x) => x.listed === false);
  const list = (items) => `<ul class="wi-list">
    ${items.map(row).join('\n    ')}
  </ul>`;

  p.main = `<main id="main">
<article class="workindex">
  <header class="about-top">
    <h1 class="line">Work</h1>
    ${(() => { const l = txt(site.workIndexLede, 'the More Work intro line'); return l ? `<p class="summary">${esc(l)}</p>` : ''; })()}
  </header>
  ${list(featured)}
  ${
    rest.length
      ? `<h2 class="wi-group">${esc(site.workIndexMoreHeading || 'Breadth of work')}</h2>
  ${list(rest)}`
      : ''
  }
</article>
</main>`;

  return write('work/index.html', page(site, p, T));
}

function renderAbout(site, T) {
  where = 'About page  /about/';
  const a = site.about || {};
  return renderSimple(
    site,
    {
      out: 'about/index.html',
      title: `About — ${site.name}, ${site.role}`,
      description: a.description || siteDesc(site),
      path: 'about/',
      base: '../',
      navHref: '/about/',
      bodyClass: 'page-about',
      main: (p) => `<main id="main">
<article class="about">
  <header class="about-top">
    <h1 class="line">${esc(a.heading || 'About')}</h1>
    <p class="summary">${esc(a.lede || '')}</p>
  </header>
  <div class="about-body">
    <div class="prose">
      ${(a.paragraphs || []).map((t) => `<p>${esc(t)}</p>`).join('\n      ')}
    </div>
    <aside class="about-side">
      ${a.portrait ? art(a.portrait, { base: p.base, className: 'portrait' }) : ''}
      ${
        (a.lists || [])
          .map(
            (l) => `<section class="about-list">
        <h2 class="hd-small">${esc(l.heading)}</h2>
        <ul>${(l.items || []).map((it) => `<li>${esc(it)}</li>`).join('')}</ul>
      </section>`
          )
          .join('\n      ')
      }
    </aside>
  </div>
</article>
</main>`,
    },
    T
  );
}

function renderPlay(site, T) {
  where = 'Play page  /play/';
  const pl = site.play || {};
  return renderSimple(
    site,
    {
      out: 'play/index.html',
      title: `Play — ${site.name}, ${site.role}`,
      description: pl.description || 'Side projects and experiments.',
      path: 'play/',
      base: '../',
      navHref: '/play/',
      bodyClass: 'page-play',
      main: (p) => `<main id="main">
<article class="play">
  <header class="about-top">
    <h1 class="line">${esc(pl.heading || 'Play')}</h1>
    <p class="summary">${esc(pl.lede || '')}</p>
  </header>
  ${
    (pl.links || []).length
      ? `<section class="play-links" aria-labelledby="pl-h">
    <h2 class="hd-section" id="pl-h">${esc(pl.linksHeading || 'Scripts')}</h2>
    ${pl.note ? `<p class="play-note">${esc(pl.note)}</p>` : ''}
    <ul class="pl-list">
      ${(pl.links || [])
        .map(
          (l) => `<li class="pl-cell">
        <a class="pl-link" href="${esc(p.base + l.href)}"${
            /\.pdf$/i.test(l.href) ? ' type="application/pdf"' : ''
          }>
          <span class="pl-label">${esc(l.label)}</span>
          <span class="pl-meta">${esc(l.meta || 'PDF')}</span>
        </a>
      </li>`
        )
        .join('\n      ')}
    </ul>
    ${
      pl.linkOut
        ? `<p class="play-out"><a class="btn" href="${esc(pl.linkOut.href)}" rel="noopener">${esc(
            pl.linkOut.label
          )}</a></p>`
        : ''
    }
  </section>`
      : ''
  }
  ${
    (pl.items || []).length
      ? `<ul class="play-grid">
    ${(pl.items || [])
      .map(
        (it) => `<li class="play-cell">
      <figure>
        ${art(it, { base: p.base })}
        ${(() => { const c = txt(it.caption, 'image caption'); return c ? `<figcaption>${esc(c)}</figcaption>` : ''; })()}
      </figure>
    </li>`
      )
      .join('\n    ')}
  </ul>`
      : ''
  }
</article>
</main>`,
    },
    T
  );
}

/*
 * 404.html is served by GitHub Pages for any missing path at any depth, so
 * its links are root-relative rather than relative. They keep working on a
 * custom domain because the site is served from the domain root.
 */
function render404(site, T) {
  const p = {
    title: `Page not found — ${site.name}`,
    description: 'That page does not exist.',
    path: '404.html',
    base: '/',
    navHref: null,
    bodyClass: 'page-404',
    scripts: '',
  };
  p.main = `<main id="main">
<section class="notfound">
  <h1 class="line">Page not found</h1>
  <p class="summary">That link has gone missing. The work is all one click away.</p>
  <p><a class="btn" href="/">Back to all work</a></p>
</section>
</main>`;
  return write('404.html', page(site, p, T));
}

/* ------------------------------------------------------------------ run */

function main() {
  const data = JSON.parse(read('data/projects.json'));
  const site = data.site;
  /* unfinished work stays off the live site unless the data file says otherwise */
  HIDE = site.hideUnfinished !== false;
  const projects = data.projects || [];

  const T = {
    base: read('templates/base.html'),
    head: read('templates/head.html'),
    header: read('templates/header.html'),
    footer: read('templates/footer.html'),
  };

  const slugs = new Set();
  for (const prj of projects) {
    if (!prj.slug) throw new Error('A project is missing "slug".');
    if (slugs.has(prj.slug)) throw new Error(`Duplicate slug: ${prj.slug}`);
    slugs.add(prj.slug);
    /*
     * Only a project on the home page needs an object: that is what the
     * scatter is made of. A back-catalogue project shows a cover image in
     * More Work instead, so it needs one of those rather than an object.
     */
    if (prj.listed === false) {
      if (!prj.cover) {
        throw new Error(`Project "${prj.slug}" is unlisted, so it needs a "cover" image for More Work.`);
      }
    } else if (!site.objects[prj.object]) {
      throw new Error(`Project "${prj.slug}" uses object "${prj.object}", which is not in site.objects.`);
    }
  }

  const written = [];
  written.push(renderHome(site, projects, T));
  projects.forEach((_, i) => written.push(renderProject(site, projects, i, T)));
  written.push(renderWorkIndex(site, projects, T));
  written.push(renderAbout(site, T));
  written.push(renderPlay(site, T));
  written.push(render404(site, T));

  if (!existsSync(ROOT + '.nojekyll')) writeFileSync(ROOT + '.nojekyll', '');

  console.log(`built ${written.length} pages:`);
  written.slice(0, -0 || undefined).forEach((w) => console.log('  ' + w));

  /*
   * TODO.md: everything still unfinished, in one checklist. The art comes
   * from what the render actually looked for; the writing comes from
   * walking the data file for [FILLER: …] slots, so the list is complete
   * rather than only what this build happened to touch.
   */
  const seen = new Set();
  const uniq = missing.filter((m) => !seen.has(m.src) && seen.add(m.src));

  const groups = new Map();
  for (const m of uniq) {
    if (!groups.has(m.where)) groups.set(m.where, []);
    groups.get(m.where).push(m);
  }

  /* every [FILLER: …] left in data/projects.json, with the path to it */
  const slots = [];
  (function walk(node, path) {
    if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${path}[${i}]`));
    else if (node && typeof node === 'object')
      for (const k of Object.keys(node)) walk(node[k], path ? `${path}.${k}` : k);
    else if (typeof node === 'string' && /^\s*\[FILLER/.test(node))
      slots.push({ path, text: node.replace(/^\s*\[FILLER:\s*/, '').replace(/\]\s*$/, '') });
  })(data, '');

  const prettyPath = (path) => {
    const m = path.match(/^projects\[(\d+)\]\.(.*)$/);
    if (!m) return path.replace(/^site\./, '');
    const prj = (data.projects || [])[Number(m[1])] || {};
    return `${prj.brand || prj.slug} — ${m[2]}`;
  };

  const total = uniq.length + slots.length + pendingVideos.length;

  let md = `# To do\n\n`;
  md += total
    ? `${total} thing${total === 1 ? '' : 's'} left: `
    : `Nothing left. `;
  md += `${slots.length} to write, ${uniq.length} image${
    uniq.length === 1 ? '' : 's'
  } to make`;
  md += pendingVideos.length ? `, ${pendingVideos.length} video link${pendingVideos.length === 1 ? '' : 's'}` : '';
  md += `.\n\n`;
  md += `**None of this shows on the live site.** \`site.hideUnfinished\` is\n`;
  md += `${data.site.hideUnfinished === false ? '**off**' : 'on'}, so an unwritten line renders as nothing and art that is not\n`;
  md += `on disk leaves no grey box — a section with nothing in it drops out\n`;
  md += `entirely rather than showing an empty frame.\n\n`;
  md += `To see the gaps while you work, set \`"hideUnfinished": false\` in\n`;
  md += `\`data/projects.json\` and rebuild. Set it back to \`true\` before you push.\n\n`;
  md += `This file is rewritten on every build, so it is always current.\n`;

  if (slots.length) {
    md += `\n---\n\n## Writing\n\n`;
    md += `Each line is a field in \`data/projects.json\`. Replace the whole\n`;
    md += `\`[FILLER: …]\` string with your own words.\n\n`;
    for (const sl of slots) {
      md += `- [ ] **${prettyPath(sl.path)}**  \n      _${sl.text}_  \n      \`${sl.path}\`\n`;
    }
  }

  if (uniq.length) {
    md += `\n---\n\n## Art\n\n`;
    md += `Save your file at the exact path shown, then run \`node build.js\`.\n`;
    md += `Nothing else to change.\n`;
    for (const [place, items] of groups) {
      md += `\n### ${place}\n\n`;
      for (const m of items) md += `- [ ] \`${m.src}\` &mdash; ${m.width}&times;${m.height}\n`;
    }
  }

  if (pendingVideos.length) {
    const vg = new Map();
    for (const v of pendingVideos) {
      if (!vg.has(v.where)) vg.set(v.where, []);
      vg.get(v.where).push(v);
    }
    md += `\n---\n\n## Video links\n\n`;
    md += `Set that video's \`"id"\` — the part of a YouTube link after \`v=\`, or\n`;
    md += `the number on a Vimeo link — and \`"provider"\` to \`"youtube"\` or\n`;
    md += `\`"vimeo"\`. An unlisted Vimeo video also needs its \`"hash"\`.\n`;
    for (const [place, items] of vg) {
      md += `\n### ${place}\n\n`;
      for (const v of items) md += `- [ ] ${v.label} &mdash; ${v.aspect}\n`;
    }
  }

  written.push(write('TODO.md', md));

  console.log(
    `\n${total} to do — see TODO.md  (${slots.length} to write, ${uniq.length} image${
      uniq.length === 1 ? '' : 's'
    }${pendingVideos.length ? `, ${pendingVideos.length} video link${pendingVideos.length === 1 ? '' : 's'}` : ''})`
  );
  if (HIDE) console.log('  none of it shows on the site: site.hideUnfinished is on');

}

main();
