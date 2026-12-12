'use strict';

const modal = document.getElementById('site-search');
const field = document.getElementById('search-query');
const results = document.getElementById('search-results');
let index;
let generation = 0;

function openSearch() {
  if (!modal.open) modal.showModal();
  field.focus();
}

document.getElementById('search-open').addEventListener('click', openSearch);
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing &&
    !event.target.closest?.('input,textarea,[contenteditable]')) {
    event.preventDefault();
    openSearch();
  }
});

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
