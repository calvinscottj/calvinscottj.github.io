/*
 * main.mjs — progressive enhancement only.
 * Every page works with JavaScript off: videos fall back to a real link to
 * YouTube/Vimeo, carousels fall back to a native horizontal scroller.
 */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ----------------------------------------- click-to-load video embeds */

function initVideos() {
  for (const link of document.querySelectorAll('a[data-video]')) {
    link.addEventListener('click', (ev) => {
      const src = link.dataset.embed;
      if (!src) return; /* no embed url: let the link do its job */
      ev.preventDefault();

      const frame = document.createElement('iframe');
      frame.src = src;
      frame.title = link.querySelector('.video-title')?.textContent?.trim() || 'Video';
      frame.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      frame.allowFullscreen = true;
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');

      link.replaceChildren(frame);
      link.removeAttribute('href');
      link.classList.add('is-playing');
      frame.focus();
    });
  }
}

/* ------------------------------------------------------------ carousel */

function initCarousels() {
  for (const car of document.querySelectorAll('[data-carousel]')) {
    const track = car.querySelector('.car-track');
    if (!track) continue;

    /* make the scroller reachable and scrollable by keyboard */
    track.tabIndex = 0;
    track.setAttribute('role', 'group');
    track.setAttribute(
      'aria-label',
      `${car.dataset.label || 'Images'} — use the arrow keys or swipe`
    );

    const step = () => {
      const cell = track.querySelector('.car-cell');
      return cell ? cell.getBoundingClientRect().width + 16 : track.clientWidth * 0.8;
    };

    const nav = document.createElement('div');
    nav.className = 'car-nav';
    const mk = (label, dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'car-btn';
      b.innerHTML = dir < 0 ? '&#8592;' : '&#8594;';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => {
        track.scrollBy({
          left: dir * step(),
          behavior: reduceMotion.matches ? 'auto' : 'smooth',
        });
      });
      return b;
    };
    const prev = mk('Previous image', -1);
    const next = mk('Next image', 1);
    nav.append(prev, next);
    car.append(nav);

    const sync = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    };
    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();

    track.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      ev.preventDefault();
      track.scrollBy({
        left: (ev.key === 'ArrowRight' ? 1 : -1) * step(),
        behavior: reduceMotion.matches ? 'auto' : 'smooth',
      });
    });
  }
}

/* --------------------------------------------- muted loops, on demand */

function initLoops() {
  const loops = [...document.querySelectorAll('video.loop')];
  if (!loops.length) return;

  /* Someone who asked for less motion gets a still frame, not a loop. */
  if (reduceMotion.matches) {
    loops.forEach((v) => {
      v.autoplay = false;
      v.loop = false;
      v.controls = true;
      v.preload = 'metadata';
    });
    return;
  }

  if (!('IntersectionObserver' in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target;
        if (e.isIntersecting) {
          v.preload = 'auto';
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      }
    },
    { rootMargin: '200px 0px' }
  );
  loops.forEach((v) => io.observe(v));
}

initVideos();
initCarousels();
initLoops();
