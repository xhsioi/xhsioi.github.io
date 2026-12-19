'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const companion = byId('companion');
  const pet = byId('pet');
  const menu = byId('pet-menu');
  const music = byId('music');
  const box = byId('jukebox');
  const audio = byId('music-source');
  const play = byId('playback');
  const volume = byId('volume');
  const status = byId('music-status');
  function read(key) { try { return localStorage.getItem(`notebook.${key}`); } catch { return null; } }
  function save(key, value) { try { localStorage.setItem(`notebook.${key}`, value); } catch {} }
  function showMenu(open) {
    pet.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
  }
  function setSide(side) {
    companion.dataset.side = side;
    save('side', side);
  }
  if (read('side') === 'left') companion.dataset.side = 'left';
  companion.classList.toggle('folded', read('folded') === 'true');
  byId('pet-move').onclick = () => setSide(companion.dataset.side === 'left' ? 'right' : 'left');
  byId('pet-hide').onclick = () => {
    showMenu(false);
    companion.classList.add('folded');
    save('folded', true);
    pet.focus();
  };
  // Adapted from DeskSprite's grab/dragMove/dragEnd. See /desksprite-license.txt.
  let grab, dragged = false;
  pet.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = companion.getBoundingClientRect();
    grab = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top,
      x: event.clientX, y: event.clientY };
    dragged = false;
    pet.setPointerCapture(grab.id);
  };
  pet.onpointermove = event => {
    if (event.pointerId !== grab?.id) return;
    if (!dragged && Math.hypot(event.clientX - grab.x, event.clientY - grab.y) < 6) return;
    dragged = true;
    showMenu(false);
    companion.classList.add('dragging');
    const clamp = (v, max) => Math.max(0, Math.min(v, max));
    companion.style.left = `${clamp(event.clientX - grab.dx, document.documentElement.clientWidth - companion.offsetWidth)}px`;
    companion.style.top = `${clamp(event.clientY - grab.dy, innerHeight - companion.offsetHeight)}px`;
  };
  pet.onpointerup = pet.onpointercancel = pet.onlostpointercapture = event => {
    if (event.pointerId !== grab?.id) return;
    grab = null;
    if (dragged && event.type === 'pointerup') setSide(event.clientX < innerWidth / 2 ? 'left' : 'right');
    companion.classList.remove('dragging');
    companion.style.left = companion.style.top = '';
  };
  pet.onclick = event => {
    if (dragged && event.detail) return;
    if (companion.classList.contains('folded')) {
      companion.classList.remove('folded');
      save('folded', false);
    } else showMenu(menu.hidden);
  };
  document.addEventListener('click', event => {
    if (!companion.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (!menu.hidden) { showMenu(false); pet.focus(); }
    else if (!box.hidden) { closeMusic(); music.focus(); }
  });

  // Keep progress per tab: a new page can continue the track without a global playhead.
  const positionKey = `notebook.position:${audio.getAttribute('src')}`;
  let enabled = read('bgmPaused') !== 'true';
  let focused = read('focus-mode') === 'true';
  document.addEventListener('notebook:focus', () => {
    focused = document.documentElement.classList.contains('focus-mode');
    if (focused) { audio.pause(); closeMusic(); showMenu(false); }
    else start();
  });
  let needsGesture = false;
  volume.value = read('bgmVolume') ?? volume.defaultValue;
  function setVolume() {
    box.querySelector('output').value = `${volume.value}%`;
    audio.volume = volume.valueAsNumber / 100;
    audio.muted = volume.valueAsNumber === 0;
  }
  setVolume();
  volume.oninput = () => { setVolume(); save('bgmVolume', volume.value); };

  function update(playing, message = '') {
    companion.classList.toggle('listening', playing);
    music.classList.toggle('playing', playing && !audio.muted);
    play.textContent = playing ? '暂停' : '播放';
    status.textContent = message;
  }
  audio.onplaying = () => { needsGesture = false; update(true); };
  audio.onpause = () => update(false);
  audio.onvolumechange = () => music.classList.toggle('playing', !audio.paused && !audio.muted);
  function start() {
    if (!enabled || focused) return;
    needsGesture = false;
    if (audio.error) audio.load();
    audio.play().catch(error => {
      if (!enabled || error.name === 'AbortError' || !audio.paused) return;
      needsGesture = error.name === 'NotAllowedError';
      update(false, needsGesture ? '轻触页面或按键即可播放。' : '音乐加载失败，点击播放重试。');
    });
  }
  function unlock(event) {
    if (!needsGesture || !event.isTrusted || event.target.closest?.('#playback, #pet-play')) return;
    if (event.type === 'keydown' && (event.key === 'Escape' || event.ctrlKey || event.metaKey || event.altKey)) return;
    start();
  }
  document.addEventListener('click', unlock, true);
  document.addEventListener('keydown', unlock, true);
  function resume() {
    enabled = read('bgmPaused') !== 'true';
    try {
      const position = Number(sessionStorage.getItem(positionKey));
      if (position > 0) audio.currentTime = position;
    } catch {}
    start();
  }
  window.addEventListener('pagehide', () => {
    if (audio.readyState > 0) {
      try { sessionStorage.setItem(positionKey, audio.currentTime); } catch {}
    }
    audio.pause();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
  resume();

  function closeMusic() {
    music.setAttribute('aria-expanded','false');
    box.hidden = true;
  }
  function openMusic() {
    showMenu(false);
    music.setAttribute('aria-expanded','true');
    box.hidden = false;
  }
  function togglePlayback() {
    enabled = audio.paused;
    save('bgmPaused', !enabled);
    if (enabled) start();
    else audio.pause();
  }
  play.onclick = togglePlayback;
  music.onclick = () => box.hidden ? openMusic() : closeMusic();
  byId('music-close').onclick = () => { closeMusic(); music.focus(); };
  byId('pet-play').onclick = () => {
    openMusic();
    if (audio.paused) togglePlayback();
    play.focus();
  };
})();
