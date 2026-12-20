'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const library = $('library');
  const key = 'notebook.reader.v2';
  let records = {};
  try { records = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  window.addEventListener('storage',event=>{
    if (event.key!==key) return;
    try {
      const synced=JSON.parse(event.newValue) || {};
      const current=synced[location.pathname];
      if (active && current) {
        Object.assign(active,current);
        synced[location.pathname]=active;
      } else if (active) {
        active.saved=false;
        delete active.position;
        $('resume-note').hidden=true;
      }
      records=synced;
      if (active) $('save-note').textContent=active.saved ? '★ 已收藏' : '☆ 收藏';
    } catch {}
  });
  let active;
  let update;
  let timer;
  function save() {
    clearTimeout(timer);
    try { localStorage.setItem(key, JSON.stringify(records)); }
    catch { $('visit-count').textContent = '此浏览器无法持久保存记录。'; }
  }
  function modes() {
    document.querySelectorAll('[data-mode]').forEach(button=>{
      button.setAttribute('aria-pressed', root.classList.contains(button.dataset.mode));
    });
  }
  function toggle(name, on) {
    root.classList.toggle(name,on);
    try { localStorage.setItem('notebook.' + name, String(on)); } catch {}
    modes();
    if (name === 'focus-mode') document.dispatchEvent(new Event('notebook:focus'));
  }
  for (const name of ['night-mode','focus-mode']) {
    try { if (localStorage.getItem('notebook.' + name)==='true') toggle(name,true); } catch {}
  }
  function showLibrary() {
    const all = Object.entries(records).filter(([path])=>/^\/[0-9]/.test(path)).sort((a,b)=>b[1].time-a[1].time);
    $('visit-count').textContent = `仅此设备 · 阅读 ${all.length} 篇 / ${all.reduce((n,[,r])=>n+r.count,0)} 次`;
    for (const [id,items] of [['saved-notes',all.filter(([,r])=>r.saved)],['seen-notes',all.slice(0,8)]]) {
      const list = $(id);
      list.textContent = items.length ? '' : '暂无记录';
      for (const [path,r] of items) {
        const a = document.createElement('a');
        a.href = path;
        a.textContent = r.title;
        a.onclick = () => library.close();
        list.append(a);
      }
    }
    library.showModal();
  }
  $('shelf').onclick = showLibrary;
  $('erase-notes').onclick = () => {
    if (!confirm('清除本设备的阅读进度、历史和收藏？')) return;
    records = {};
    if (active) {
      active.saved = false;
      delete active.position;
      $('save-note').textContent = '☆ 收藏';
      $('resume-note').hidden = true;
    }
    save(); showLibrary();
  };
  async function copy(button,text) {
    const label = button.textContent;
    button.disabled = true;
    try { await navigator.clipboard.writeText(text); button.textContent = '已复制 ✓'; }
    catch { button.textContent = '请手动复制'; window.prompt('请选中并复制',text); }
    setTimeout(()=>{button.textContent=label;button.disabled=false;},1600);
  }
  document.addEventListener('click', e=>{
    const button=e.target.closest('button');
    if (!button) return;
    const {mode,email}=button.dataset;
    if (mode) toggle(mode,!root.classList.contains(mode));
    if (email) copy(button,email);
    if (button.hasAttribute('data-copy-url')) copy(button,location.href);
  });
  function mount(event) {
    if (library.open) library.close();
    if (active) save();
    active = update = null;
    modes();
    const body = $('articleContent');
    if (!body || !$('save-note')) return;
    const path = location.pathname.replace(/index\.html$/, '');
    const entry = active = records[path] ||= {count:0};
    entry.title = document.querySelector('.post-header h1').textContent;
    entry.time = Date.now();
    entry.count++;
    const bookmark = $('save-note');
    const paint = ()=>{bookmark.textContent = entry.saved ? '★ 已收藏' : '☆ 收藏';};
    paint(); save();
    bookmark.onclick = ()=>{entry.saved=!entry.saved;records[path]=entry;paint();save();};
    // Keep controls outside the horizontal scroller, and copy the original TeX, not its visual spans.
    for (const eq of body.querySelectorAll('eqn')) {
      const source = eq.querySelector('annotation[encoding="application/x-tex"]')?.textContent.trim();
      if (!source) continue;
      const block = document.createElement('div');
      block.className = 'formula-block';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'copy-math';
      button.textContent = '复制 LaTeX';
      button.setAttribute('aria-live', 'polite');
      button.onclick = () => copy(button, source);
      eq.before(block);
      block.append(button,eq);
    }
    body.querySelectorAll('pre').forEach(pre=>{
      const button=document.createElement('button');
      button.className='copy-code';
      button.textContent='复制代码';
      button.onclick=()=>copy(button,(pre.querySelector('code')||pre).textContent);
      pre.before(button);
    });
    for (const img of body.querySelectorAll('img')) {
      const failed=()=>{img.alt=img.alt || '图片加载失败，请查看原文或反馈缺图';};
      img.addEventListener('error',failed);
      if (img.complete && !img.naturalWidth) failed();
    }
    const meter=document.querySelector('.page-meter');
    const quick=document.querySelector('.quick-read');
    const toc=[...document.querySelectorAll('#toc-content a')].map(link=>{
      try { return [link,$(decodeURIComponent(link.hash.slice(1)))]; } catch { return []; }
    }).filter(([,h])=>h);
    const resume=$('resume-note');
    const previous=entry.position;
    if (previous && !location.hash && !event?.detail?.back) {
      resume.hidden=false;
      resume.onclick=()=>{
        const section=$(previous.id);
        resume.hidden=true;
        scrollTo({top:section ? section.getBoundingClientRect().top+scrollY+previous.delta : previous.y,behavior:'instant'});
      };
    }
    $('jump-top').onclick=()=>scrollTo({top:0});
    const nav = $('toc-content');
    const sheet = $('toc-sheet');
    const details = nav?.closest('details');
    const compact = matchMedia('(max-width:760px)');
    let current;
    function revealSection() {
      if (!current || !nav.clientHeight) return;
      const item = current[0].getBoundingClientRect();
      const box = nav.getBoundingClientRect();
      // Only scroll the index; scrollIntoView would also move the article.
      if (item.top < box.top + 4 || item.bottom > box.bottom - 4) {
        nav.scrollTop += item.top - box.top - (box.height - item.height) / 2;
      }
    }
    if (sheet) {
      if (compact.matches) details.open = false;
      details.ontoggle = () => { if (details.open) revealSection(); };
      $('jump-toc').onclick = () => {
        // Preserve document height when the inline mobile index was expanded.
        if (compact.matches && details.open) details.style.height = `${details.offsetHeight}px`;
        sheet.append(nav);
        sheet.showModal();
        revealSection();
      };
      sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
      sheet.onclose = () => {
        details.append(nav);
        details.style.height = '';
        revealSection();
      };
      nav.onclick = e => {
        if (!e.target.closest('a') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (sheet.open) sheet.close();
        else if (compact.matches) details.open = false;
      };
    }
    update = (track=false)=>{
      const rect=body.getBoundingClientRect();
      const ratio=Math.min(1, Math.max(0, (105-rect.top)/Math.max(1,rect.height-innerHeight+105)));
      meter.style.transform=`scaleX(${ratio})`;
      quick.hidden=scrollY<350;
      let match;
      for (let i=toc.length-1;i>=0;i--) {
        if (toc[i][1].getBoundingClientRect().top<135) { match=toc[i]; break; }
      }
      if (match!==current) {
        current?.[0].removeAttribute('aria-current');
        current=match;
        current?.[0].setAttribute('aria-current','location');
        if (!nav.matches(':hover, :focus-within')) revealSection();
      }
      if (!track || rect.top>0 || !records[path]) return;
      const heading=current?.[1];
      entry.position = ratio>.985 ? null : {y:scrollY,id:heading?.id,delta:heading ? -heading.getBoundingClientRect().top : 0};
      clearTimeout(timer);timer=setTimeout(save,350);
    };
    update();
  }
  window.addEventListener('scroll',()=>update?.(true),{passive:true});
  window.addEventListener('resize',()=>update?.());
  window.addEventListener('pagehide',save);
  document.addEventListener('notebook:page',mount);
  mount();
})();
