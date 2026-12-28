/**
 * Buzz Signal Eyes — shared web renderer.
 * Geometry and expressions follow Naya's Signal Eyes reference (128x64 grid).
 * The desktop overlay embeds a copy of this file so it works offline and
 * from its separately mounted desktop directory.
 */
(function () {
  'use strict';

  const OPEN = [24, 16, 20, 24, 24, 16];
  const ARCH = [22, 8, 18, 8, 22, 8];

  function eye(x, values) {
    return [0, 1, 2].map((i) => ({
      x: x + i * 6,
      y: values[i * 2],
      w: 4,
      h: values[i * 2 + 1],
    }));
  }

  function face(left, right, color, leftX = 32, rightX = 80) {
    return { color, bars: eye(leftX, left).concat(eye(rightX, right)) };
  }

  const FACES = {
    idle: face(OPEN, OPEN, '#2E6BF0'),
    happy: face(ARCH, ARCH, '#FFD166'),
    listening: face([28, 10, 18, 26, 24, 16], [20, 22, 27, 12, 22, 20], '#2E6BF0'),
    thinking: face([16, 12, 12, 20, 16, 12], [16, 12, 12, 20, 16, 12], '#2E6BF0', 28, 76),
    curious: face([26, 12, 22, 20, 26, 12], [20, 22, 16, 30, 20, 22], '#2E6BF0'),
  };

  function normalize(mood) {
    return Object.prototype.hasOwnProperty.call(FACES, mood) ? mood : 'idle';
  }

  function markup(mood = 'idle') {
    const name = normalize(mood);
    const bars = FACES[name].bars.map((b, i) =>
      '<rect class="bse-bar" style="--bse-i:' + i + '" x="' + b.x + '" y="' + b.y +
      '" width="' + b.w + '" height="' + b.h + '" rx="1"/>'
    ).join('');
    const dots = [100, 106, 112].map((x, i) =>
      '<rect style="--bse-i:' + i + '" x="' + x + '" y="52" width="3" height="3"/>'
    ).join('');
    return '<svg class="buzz-signal-eyes" xmlns="http://www.w3.org/2000/svg" viewBox="' +
      (name === 'thinking' ? '20 6 98 50' : '28 13 72 38') +
      '" aria-hidden="true" focusable="false" data-mood="' + name + '">' +
      '<g class="bse-look"><g class="bse-blink">' + bars + '</g></g>' +
      '<g class="bse-dots">' + dots + '</g></svg>';
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { FACES, markup };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.DenizenBuzzSignalEyes) return;

  const SCREEN = '.landing-buzz-screen, .dzp-fab-buzz-screen, .onb-buzz-screen, .vis-lobby-screen, .desktop-buzz-screen';
  const HOST = '.hero-buzz, .landing-buzz-phone, #denizen-phone-fab, .onb-buzz, .vis-mascot, #orb';
  const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = !!(media && media.matches);
  let hovered = null;
  let tapped = null;
  let tapTimer = null;
  let blinkTimer = null;
  let blinkPhase = '';
  let blinkTimers = [];
  let recording = false;
  let desktopMood = '';
  let previewMood = '';
  let previewScreen = null;
  let scheduled = false;

  const css = [
    '.buzz-signal-eyes{display:block;width:100%;height:100%;flex:none;overflow:hidden;pointer-events:none;fill:#0B0E13;}',
    '.bse-look{animation:bse-look 8s ease-in-out infinite;}',
    '.bse-blink{transform-box:view-box;transform-origin:64px 32px;}',
    '.buzz-signal-eyes[data-blink="half"] .bse-blink{transform:scaleY(.5);}',
    '.buzz-signal-eyes[data-blink="closed"] .bse-blink{transform:scaleY(.125);}',
    '.buzz-signal-eyes:not([data-mood="idle"]) .bse-look{animation:none;}',
    '.bse-dots{display:none;}',
    '.buzz-signal-eyes[data-mood="thinking"] .bse-dots{display:inline;}',
    '.buzz-signal-eyes[data-mood="thinking"] .bse-dots rect{animation:bse-dot 1.2s steps(1,end) infinite;animation-delay:calc(var(--bse-i) * .2s);}',
    '.buzz-signal-eyes[data-mood="listening"] .bse-bar{transform-box:fill-box;transform-origin:center;animation:bse-eq .7s ease-in-out infinite alternate;animation-delay:calc(var(--bse-i) * -.13s);}',
    '@keyframes bse-look{0%,18%,100%{transform:translateX(0)}24%,38%{transform:translateX(-3px)}44%,64%{transform:translateX(0)}70%,82%{transform:translateX(3px)}88%{transform:translateX(0)}}',
    '@keyframes bse-eq{from{transform:scaleY(.65)}to{transform:scaleY(1.12)}}',
    '@keyframes bse-dot{0%,100%{opacity:.25}40%,80%{opacity:1}}',
    '@media(prefers-reduced-motion:reduce){.buzz-signal-eyes,.buzz-signal-eyes *{animation:none!important;transition:none!important;transform:none!important;}}'
  ].join('\n');

  function injectStyles() {
    if (document.getElementById('denizen-buzz-signal-eyes-style')) return;
    const style = document.createElement('style');
    style.id = 'denizen-buzz-signal-eyes-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function hostFor(target) {
    if (!target || !target.closest) return null;
    const host = target.closest(HOST);
    if (!host) return null;
    // Treat the whole hero link as one mascot.
    return host.closest('.hero-buzz') || host;
  }

  function moodFor(screen) {
    if (desktopMood) return desktopMood;
    if (recording && screen.classList.contains('dzp-fab-buzz-screen')) return 'listening';
    if (previewScreen === screen && previewMood) return previewMood;
    const host = hostFor(screen);
    if (host && (host === tapped || host === hovered)) return 'happy';
    return normalize(screen.getAttribute('data-buzz-mood') || 'idle');
  }

  function render() {
    scheduled = false;
    const note = document.getElementById('denizen-buzz-note');
    recording = !!(note && note.classList.contains('recording'));
    document.querySelectorAll(SCREEN).forEach((screen) => {
      let svg = screen.querySelector('svg.buzz-signal-eyes');
      if (!svg) {
        screen.innerHTML = markup('idle');
        svg = screen.querySelector('svg.buzz-signal-eyes');
      }
      const mood = moodFor(screen);
      if (svg.getAttribute('data-mood') !== mood) {
        const f = FACES[mood];
        svg.setAttribute('data-mood', mood);
        svg.setAttribute('viewBox', mood === 'thinking' ? '20 6 98 50' : '28 13 72 38');
        svg.querySelectorAll('.bse-bar').forEach((rect, i) => {
          const b = f.bars[i];
          rect.setAttribute('x', String(b.x));
          rect.setAttribute('y', String(b.y));
          rect.setAttribute('height', String(b.h));
        });
      }
      const color = FACES[mood].color;
      if (screen.style.backgroundColor !== color) {
        // Compare against the normalized browser value to avoid mutation loops.
        if (screen.getAttribute('data-buzz-color') !== color) {
          screen.style.backgroundColor = color;
          screen.setAttribute('data-buzz-color', color);
        }
      }
      const blink = !reduced && (mood === 'idle' || mood === 'curious') ? blinkPhase : '';
      if (blink) {
        if (svg.getAttribute('data-blink') !== blink) svg.setAttribute('data-blink', blink);
      } else if (svg.hasAttribute('data-blink')) {
        svg.removeAttribute('data-blink');
      }
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    Promise.resolve().then(render);
  }

  function clearBlink() {
    clearTimeout(blinkTimer);
    blinkTimers.forEach(clearTimeout);
    blinkTimers = [];
    blinkPhase = '';
  }

  function nextBlink() {
    clearTimeout(blinkTimer);
    if (reduced) return;
    blinkTimer = setTimeout(() => {
      if (!document.hidden) {
        blinkPhase = 'half';
        render();
        blinkTimers = [
          setTimeout(() => { blinkPhase = 'closed'; render(); }, 40),
          setTimeout(() => { blinkPhase = 'half'; render(); }, 100),
          setTimeout(() => { blinkPhase = ''; render(); }, 140),
        ];
      }
      nextBlink();
    }, 3000 + Math.random() * 2000);
  }

  function setMood(screen, mood) {
    if (!screen) return;
    screen.setAttribute('data-buzz-mood', normalize(mood));
    render();
  }

  function setDesktopMood(mood) {
    desktopMood = mood ? normalize(mood) : '';
    render();
  }

  window.DenizenBuzzSignalEyes = { markup, render, setMood, setDesktopMood };
  injectStyles();

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const host = hostFor(e.target);
    if (host !== hovered) {
      hovered = host;
      schedule();
    }
    const action = e.target && e.target.closest ? e.target.closest('#meet-ring .mb-act') : null;
    if (action) {
      previewScreen = document.querySelector('#meet-ring .landing-buzz-screen');
      const act = action.getAttribute('data-act');
      previewMood = ['rec', 'say', 'meet'].includes(act) ? 'listening' : act === 'close' ? '' : 'curious';
      schedule();
    }
  });
  document.addEventListener('pointerout', (e) => {
    const next = hostFor(e.relatedTarget);
    if (hovered && next !== hovered) {
      hovered = next;
      schedule();
    }
    const action = e.target && e.target.closest ? e.target.closest('#meet-ring .mb-act') : null;
    if (action && !(e.relatedTarget && action.contains(e.relatedTarget))) {
      previewMood = '';
      previewScreen = null;
      schedule();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    const host = hostFor(e.target);
    if (!host) return;
    tapped = host;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { tapped = null; schedule(); }, 1200);
    schedule();
  }, true);
  document.addEventListener('focusin', (e) => {
    const host = hostFor(e.target);
    if (host) { hovered = host; schedule(); }
  });
  document.addEventListener('focusout', (e) => {
    if (hovered && hostFor(e.target) === hovered) {
      hovered = null;
      schedule();
    }
  });
  document.addEventListener('denizen-buzz-recording', schedule);

  function onMotionChange() {
    reduced = !!(media && media.matches);
    clearBlink();
    render();
    nextBlink();
  }
  if (media) {
    if (media.addEventListener) media.addEventListener('change', onMotionChange);
    else if (media.addListener) media.addListener(onMotionChange);
  }

  function start() {
    render();
    nextBlink();
    let watchedNote = null;
    const noteObserver = new MutationObserver(schedule);
    function watchNote() {
      const note = document.getElementById('denizen-buzz-note');
      if (note === watchedNote) return;
      noteObserver.disconnect();
      watchedNote = note;
      if (note) noteObserver.observe(note, { attributes: true, attributeFilter: ['class'] });
      schedule();
    }
    watchNote();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.id === 'denizen-buzz-note' || (node.firstElementChild && node.querySelector('#denizen-buzz-note'))) watchNote();
          if (node.matches(SCREEN) || (node.firstElementChild && node.querySelector(SCREEN))) schedule();
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
