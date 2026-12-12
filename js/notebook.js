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
  if (sound.getAttribute('aria-pressed') !== 'true') return;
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
const posts = [...document.querySelectorAll('.post-row h3 a')];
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
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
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
  if (!posts.length || !(target === document.body || target.closest('.post-row, .paging, .actions'))) return;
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

const stage = document.querySelector('.stage');
if (stage) {
  const portrait = stage.querySelector('.portrait');
  const motion = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
  stage.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType === 'touch') return;
    const rect = stage.getBoundingClientRect();
    portrait.style.setProperty('--look-x', `${((event.clientX - rect.left) / rect.width - .5) * 18}px`);
    portrait.style.setProperty('--look-y', `${((event.clientY - rect.top) / rect.height - .5) * 12}px`);
  });
  stage.addEventListener('pointerleave', () => {
    portrait.style.removeProperty('--look-x');
    portrait.style.removeProperty('--look-y');
  });
}

function loadIndex() {
  return index ||= fetch(modal.dataset.src).then(response => {
    if (!response.ok) throw new Error('Failed to load search');
    return response.text();
  }).then(text => {
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Invalid search index');
    return [...xml.querySelectorAll('entry')].flatMap(entry => {
      const title = entry.querySelector('title')?.textContent || '';
      const href = entry.querySelector('url')?.textContent || '';
      if (!href.startsWith('/') || href.startsWith('//')) return [];
      const template = document.createElement('template');
      template.innerHTML = entry.querySelector('content')?.textContent || '';
      const body = template.content.textContent.replace(/\s+/g, ' ').trim();
      return [{ title, href, body, searchable: `${title} ${body}`.toLocaleLowerCase() }];
    });
  }).catch(error => { index = undefined; throw error; });
}

field.addEventListener('input', async () => {
  const version = ++generation;
  const query = field.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  results.textContent = query.length ? '正在查找…' : '';
  if (!query.length) return;
  try {
    const posts = (await loadIndex()).filter(post => query.every(part => post.searchable.includes(part)));
    if (version !== generation) return;
    results.replaceChildren();
    if (!posts.length) results.textContent = '没有找到匹配的文章。';
    for (const post of posts.slice(0, 20)) {
      const link = document.createElement('a');
      link.href = post.href;
      link.textContent = post.title;
      const snippet = document.createElement('small');
      const offset = Math.max(0, post.body.toLocaleLowerCase().indexOf(query[0]) - 18);
      snippet.textContent = `${offset ? '…' : ''}${post.body.slice(offset, offset + 92)}${post.body.length > offset + 92 ? '…' : ''}`;
      link.append(snippet);
      results.append(link);
    }
  } catch {
    if (version === generation) results.textContent = '搜索索引加载失败，请稍后重试。';
  }
});
