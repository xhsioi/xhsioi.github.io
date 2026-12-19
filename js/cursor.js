'use strict';
(() => {
  const enabled = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const layer = document.createElement('div');
  layer.className = 'ink-trail';
  layer.setAttribute('aria-hidden', 'true');
  let last;
  let step = 0;

  function draw(e) {
    const click = e.type === 'pointerdown';
    if (e.pointerType !== 'mouse' || (click ? e.button !== 0 : e.buttons) ||
        e.target.closest('input,textarea,select,[contenteditable],dialog,#pet,pre')) {
      last = null;
      return;
    }
    const {clientX:x, clientY:y, timeStamp:t} = e;
    const dx = x - (last?.x ?? x), dy = y - (last?.y ?? y);
    if (!click && last && (t-last.t < 28 || Math.hypot(dx,dy) < 18)) return;
    const start = !last || t-last.t > 180;
    last = {x,y,t};
    if (!click && start) return;
    const mark = document.createElement('i');
    mark.className = click ? 'burst' : (++step % 4 ? 'slash' : 'spark');
    mark.style.left = `${x}px`;
    mark.style.top = `${y}px`;
    if (!click) mark.style.rotate = `${Math.atan2(dy,dx)}rad`;
    if (layer.childElementCount >= 10) layer.firstChild.remove();
    layer.append(mark);
    setTimeout(() => mark.remove(), 370);
  }
  function sync() {
    const active = enabled.matches && !document.documentElement.classList.contains('focus-mode');
    if (active === layer.isConnected) return;
    if (active) document.body.append(layer);
    else { layer.remove(); layer.replaceChildren(); last = null; }
    for (const name of ['pointermove','pointerdown']) {
      if (active) document.addEventListener(name, draw, {passive:true});
      else document.removeEventListener(name, draw);
    }
  }
  enabled.addEventListener('change', sync);
  document.addEventListener('notebook:focus', sync);
  sync();
})();
