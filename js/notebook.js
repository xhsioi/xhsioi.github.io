'use strict';

const modal = document.getElementById('site-search');
const field = document.getElementById('search-query');
const results = document.getElementById('search-results');
let index;
let generation = 0;

const sound = document.getElementById('sound');
let audio;
let lastTick = -Infinity;
function setSound(enabled) {
  sound.setAttribute('aria-pressed', String(enabled));
  sound.title = enabled ? '关闭交互音效' : '开启交互音效';
}
try { setSound(localStorage.getItem('notebook.sound') === 'on'); } catch { setSound(false); }

function cue(kind) {
  if (document.documentElement.classList.contains('focus-mode') || sound.getAttribute('aria-pressed') !== 'true') return;
  if (kind === 'move') {
    if (!audio || performance.now() - lastTick < 85) return;
    lastTick = performance.now();
  }
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const now = audio.currentTime;
    const [start, end, duration] = kind === 'move' ? [640, 860, .045] :
      kind === 'back' ? [510, 240, .11] : [340, 950, .105];
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(start, now);
    tone.frequency.exponentialRampToValueAtTime(end, now + duration);
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(.055, now + .005);
    volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(volume).connect(audio.destination);
    tone.start(now);
    tone.stop(now + duration);
  } catch { /* Audio is optional. */ }
}
sound.addEventListener('click', () => {
  const enabled = sound.getAttribute('aria-pressed') !== 'true';
  setSound(enabled);
  try { localStorage.setItem('notebook.sound', enabled ? 'on' : 'off'); } catch {}
  if (enabled) cue('confirm');
});
document.addEventListener('pointerover', event => {
  const link = event.target.closest('a, #search-open');
  if (event.pointerType === 'mouse' && link && !link.contains(event.relatedTarget)) cue('move');
});
document.addEventListener('click', event => {
  if (event.target.closest('a')) cue('confirm');
});

function openSearch() {
  if (!modal.open) modal.showModal();
  field.focus();
  field.select();
  cue('confirm');
}

document.getElementById('search-open').addEventListener('click', openSearch);
modal.addEventListener('close', () => cue('back'));
function moveSelection(links, direction) {
  if (!links.length) return;
  const current = links.indexOf(document.activeElement);
  const next = current === -1 ? (direction > 0 ? 0 : links.length - 1) :
    (current + direction + links.length) % links.length;
  const link = links[next];
  document.body.classList.add('keyboard');
  link.focus({ preventScroll: true });
  (link.closest('.post-row') || link).scrollIntoView({ block: 'nearest', behavior: 'instant' });
  cue('move');
}

document.addEventListener('pointermove', () => {
  if (!document.body.classList.contains('keyboard')) return;
  document.body.classList.remove('keyboard');
  if (document.activeElement.matches('.post-row h3 a')) document.activeElement.blur();
  if (document.activeElement.matches('#search-results a')) field.focus({ preventScroll: true });
});

document.addEventListener('keydown', event => {
  if (document.querySelector('#library[open]') || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
    event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const { key, target } = event;
  const direction = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
  if (modal.open) {
    if (key === 'Escape') {
      event.preventDefault();
      modal.close();
    } else if (direction && (target === field || results.contains(target))) {
      event.preventDefault();
      moveSelection([...results.querySelectorAll('a')], direction);
    } else if (key === 'Enter' && target === field) {
      event.preventDefault();
      results.querySelector('a')?.click();
    }
    return;
  }
  if (target.isContentEditable || target.closest('input, textarea, select, audio, video, [role="textbox"]')) return;
  if (key === '/') {
    event.preventDefault();
    openSearch();
    return;
  }
  if (!(target === document.body || target.matches('#main') || target.closest('.post-row, .paging, .actions'))) return;
  const posts = [...document.querySelectorAll('.post-row h3 a')];
  if (!posts.length) return;
  if (direction) {
    event.preventDefault();
    moveSelection(posts, direction);
  } else if (key === 'Escape' && posts.includes(target)) {
    target.blur();
    document.body.classList.remove('keyboard');
    cue('back');
  } else if ((key === 'ArrowLeft' || key === 'ArrowRight') && !event.repeat) {
    const rel = key === 'ArrowLeft' ? 'prev' : 'next';
    document.querySelector(`.paging a[rel="${rel}"]`)?.click();
  }
});

const motion = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
function bindCover() {
  const stage = document.querySelector('.stage, .section-banner, .post-header');
  const layer = stage?.querySelector('.portrait, .panel-art');
  if (!layer) return;
  const picker = stage.querySelector('.panel-picker');
  if (picker) {
    const select = picker.querySelector('select');
    const button = picker.querySelector('button');
    const image = layer.querySelector('img');
    const storageKey = 'notebook.panel:' + location.pathname;
    function show(id) {
      if (![...select.options].some(o => o.value === id)) return;
      select.value = id;
      image.src = new URL(id + '.webp', image.src).href;
      layer.className = 'panel-art panel-' + id;
    }
    try { show(localStorage.getItem(storageKey)); } catch {}
    select.onchange = () => {
      show(select.value);
      try { localStorage.setItem(storageKey, select.value); } catch {}
    };
    button.onclick = () => {
      const n = select.options.length;
      select.selectedIndex = (select.selectedIndex + 1 + Math.floor(Math.random() * (n - 1))) % n;
      select.onchange();
    };
    picker.hidden = false;
  }
  stage.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType === 'touch') return;
    const rect = stage.getBoundingClientRect();
    layer.style.setProperty('--look-x', `${((event.clientX - rect.left) / rect.width - .5) * 18}px`);
    layer.style.setProperty('--look-y', `${((event.clientY - rect.top) / rect.height - .5) * 12}px`);
  });
  stage.addEventListener('pointerleave', () => {
    layer.style.removeProperty('--look-x');
    layer.style.removeProperty('--look-y');
  });
}
bindCover();

function loadIndex() {
  return index ||= fetch(modal.dataset.src).then(response => {
    if (!response.ok) throw new Error('Failed to load search');
    return response.text();
  }).then(text => {
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Invalid search index');
    return [...xml.querySelectorAll('entry')].map(entry => {
      const get = name => entry.querySelector(name)?.textContent || '';
      const body = get('content');
      return { title:get('title'), href:get('url'), keywords:get('keywords').toLowerCase(), body, lower:body.toLowerCase() };
    }).filter(post => /^\/[^/]/.test(post.href));
  }).catch(error => { index = undefined; throw error; });
}

function rank(post, query) {
  const title = post.title.toLowerCase();
  let total = 0;
  for (const word of query) {
    if (title.startsWith(word)) total += 12;
    else if (title.includes(word)) total += 8;
    else if (post.keywords.includes(word)) total += 4;
    else if (post.lower.includes(word)) total++;
    else return 0;
  }
  return total;
}
field.addEventListener('input', async () => {
  const version = ++generation;
  const query = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  results.textContent = query.length ? '正在查找…' : '';
  if (!query.length) return;
  try {
    const items = await loadIndex();
    if (version !== generation) return;
    const matches = items.map(post=>({post, score:rank(post,query)})).filter(m=>m.score).sort((a,b)=>b.score-a.score);
    results.textContent = `找到 ${matches.length} 篇笔记`;
    if (!matches.length) {
      const other = document.createElement('a');
      other.href = '/categories/';
      other.textContent = '浏览技术专栏 ↗';
      results.append(other);
      return;
    }
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'ink-btn';
    more.textContent = '显示更多 ↓';
    let offset = 0;
    function appendBatch() {
      more.remove();
      for (const {post} of matches.slice(offset, offset+20)) {
        const link = document.createElement('a');
        link.href = post.href;
        link.textContent = post.title;
        const snippet = document.createElement('small');
        const start = Math.max(0,post.lower.indexOf(query[0])-18);
        snippet.textContent = `${start?'…':''}${post.body.slice(start,start+92)}…`;
        link.append(snippet);
        results.append(link);
      }
      offset += 20;
      if (matches.length > offset) results.append(more);
    }
    more.onclick = appendBatch;
    appendBatch();
  } catch {
    if (version === generation) results.textContent = '搜索索引加载失败，请稍后重试。';
  }
});

// Only the main content changes. Keep the audio element and global controls mounted.
(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  const pageKey = url => url.pathname + url.search;
  let rendered = pageKey(location);
  let pending;
  const offsets = new Map();
  let entry = 0;
  let current = entry;
  history.scrollRestoration = 'manual';
  history.replaceState({ ...history.state, notebook: entry }, '');
  window.addEventListener('scroll', () => {
    if (current === history.state?.notebook) offsets.set(current, scrollY);
  }, { passive: true });

  function position(url, saved) {
    if (saved == null && url.hash) {
      let id = url.hash.slice(1);
      try { id = decodeURIComponent(id); } catch {}
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'instant' });
        return;
      }
    }
    window.scrollTo({ top: saved ?? 0, behavior: 'instant' });
  }

  async function visit(url, back = false) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    if (modal.open) modal.close();
    const main = document.getElementById('main');
    main.setAttribute('aria-busy', 'true');
    try {
      if (pageKey(url) !== rendered || pageKey(location) !== rendered) {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok || new URL(response.url).origin !== location.origin ||
            !response.headers.get('content-type')?.includes('text/html')) throw new Error('Not a blog page');
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        if (request.signal.aborted) return;
        const next = doc.querySelector('main#main');
        if (!next || !doc.getElementById('music-source')) throw new Error('Missing layout');
        if (!back) {
          offsets.set(current, scrollY);
          history.pushState({ notebook: ++entry }, '', url);
        }
        main.replaceWith(next);
        document.title = doc.title;
        const metadata = 'meta[name="description"],meta[property^="og:"],link[rel="canonical"],meta[name="robots"]';
        document.head.querySelectorAll(metadata).forEach(node=>node.remove());
        document.head.append(...doc.head.querySelectorAll(metadata));
        const active = doc.querySelector('.site-header nav [aria-current]')?.getAttribute('href');
        for (const link of document.querySelectorAll('.site-header nav a')) {
          if (link.getAttribute('href') === active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        }
        rendered = pageKey(url);
        bindCover();
        document.body.classList.remove('keyboard');
        next.tabIndex = -1;
        next.focus({ preventScroll: true });
      }
      current = history.state.notebook;
      position(url, back ? offsets.get(current) : null);
      if (!main.isConnected) document.dispatchEvent(new CustomEvent('notebook:page',{detail:{back}}));
    } catch {
      if (!request.signal.aborted) {
        if (back) location.reload();
        else location.assign(url);
      }
    } finally {
      if (pending === request) {
        pending = null;
        main.removeAttribute('aria-busy');
      }
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || !(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !/(\/|\.html?)$/i.test(url.pathname)) return;
    if (pageKey(url) === rendered && pageKey(location) === rendered) {
      pending?.abort();
      if (modal.open) modal.close();
      if (!url.hash) {
        event.preventDefault();
        if (location.hash) {
          offsets.set(current, scrollY);
          history.pushState({ notebook: ++entry }, '', url);
          current = entry;
        }
        position(url);
      }
      return; // Let the browser follow article TOC links.
    }
    event.preventDefault();
    visit(url, pageKey(url) === pageKey(location));
  });
  window.addEventListener('popstate', event => {
    if (event.state?.notebook == null) {
      // Native anchor navigation creates a history entry without our state.
      history.replaceState({ ...event.state, notebook: ++entry }, '');
      current = entry;
      if (pageKey(location) === rendered) return;
    }
    visit(new URL(location.href), true);
  });
})();
