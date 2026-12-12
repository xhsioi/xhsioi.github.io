'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const companion = byId('companion');
  const pet = byId('pet');
  const menu = byId('pet-menu');
  const music = byId('music');
  const box = byId('jukebox');
  const source = byId('music-source');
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

  let player, audio, timer, request = 0, playing = false;
  volume.value = read('volume') ?? '12';
  function setVolume() {
    box.querySelector('output').value = `${volume.value}%`;
    if (audio) audio.volume = volume.valueAsNumber / 100;
    player?.setVolume?.(volume.valueAsNumber);
  }
  setVolume();
  volume.oninput = () => { setVolume(); save('volume', volume.value); };
  function update(isPlaying, message = '') {
    clearTimeout(timer);
    playing = isPlaying;
    companion.classList.toggle('listening', playing);
    play.textContent = playing ? '暂停' : '播放';
    status.textContent = message;
  }
  function closeMusic() {
    request++;
    audio?.pause();
    audio = null;
    player?.destroy?.();
    player = null;
    source.replaceChildren();
    update(false);
    music.setAttribute('aria-expanded','false');
    box.hidden = true;
  }
  function openMusic() {
    showMenu(false);
    if (!box.hidden) return;
    music.setAttribute('aria-expanded','true');
    box.hidden = false;
    const version = ++request;
    const active = () => version === request;
    const failed = () => {
      if (!active()) return;
      update(false, '无法播放，请重试或在 YouTube 打开。');
      play.textContent = '重试';
    };
    update(false, '正在加载…');
    timer = setTimeout(failed, 12000);
    if (box.dataset.local) {
      audio = new Audio(box.dataset.local);
      audio.loop = true;
      setVolume();
      audio.onplaying = () => active() && update(true);
      audio.onpause = () => active() && update(false);
      audio.onerror = failed;
      audio.play().catch(failed);
      return;
    }
    function ready() {
      if (!active()) return;
      const slot = document.createElement('div');
      source.replaceChildren(slot);
      player = new YT.Player(slot, {
        videoId: box.dataset.track, width: '100%', height: 202,
        playerVars: { playsinline: 1, loop: 1, playlist: box.dataset.track, origin: location.origin },
        events: {
          onReady: e => {
            if (!active()) return;
            setVolume();
            update(false, '若未自动播放，请点击播放。');
            e.target.playVideo();
          },
          onStateChange: e => {
            if (!active()) return;
            if (e.data === 1) update(true);
            if (e.data === 2 || e.data === 0) update(false);
          },
          onError: failed
        }
      });
    }
    if (window.YT?.Player) ready();
    else {
      window.onYouTubeIframeAPIReady = ready;
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = failed;
      document.head.append(tag);
    }
  }
  play.onclick = () => {
    if (play.textContent === '重试') { closeMusic(); openMusic(); return; }
    if (audio) {
      if (playing) audio.pause();
      else audio.play().catch(() => update(false, '音频暂时无法播放。'));
    } else if (playing) player?.pauseVideo?.();
    else { setVolume(); player?.playVideo?.(); }
  };
  music.onclick = () => box.hidden ? openMusic() : closeMusic();
  byId('music-close').onclick = () => { closeMusic(); music.focus(); };
  byId('pet-play').onclick = () => { openMusic(); play.focus(); };
})();
