#!/usr/bin/env node

/**
 * Writes the Writing and Speaking lists from content/*.json into the HTML pages,
 * between <!-- list:NAME --> and <!-- /list --> markers, so the pages are complete
 * without JavaScript. Run after editing content/*.json. No dependencies.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const decode = (s) => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const esc = (s) => decode(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Dates are plain YYYY-MM-DD; format in UTC so they never slip a month.
const fmtDate = (d, lang = 'en', month = 'long') =>
  new Date(d).toLocaleDateString(lang === 'es' ? 'es-419' : 'en-US', { year: 'numeric', month, timeZone: 'UTC' });
const byDate = (a, b) => new Date(b.date) - new Date(a.date);
const ext = (url) => (/^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener"' : '');
const hasTag = (tag) => (p) => (p.tags || []).some((t) => t.toLowerCase() === tag);

const writing = readJson('content/writing.json');
const posts = [...(writing.local_posts || []), ...(writing.medium_posts || [])].sort(byDate);
const talks = [...readJson('content/speaking.json').talks].sort(byDate);

const TYPES = {
  en: { interview: 'Interview', talk: 'Talk', panel: 'Panel', essay: 'Essay', creative: 'Creative' },
  es: { interview: 'Entrevista', talk: 'Charla', panel: 'Panel', essay: 'Ensayo', creative: 'Creativo' },
};
// Medium's feed carries no language, so Spanish pieces are recognized by URL.
const isSpanishPost = (p) => /la-brecha-pol/.test(p.url);

const postItem = (p) => `
          <li class="post-item">
            ${p.image ? `<img src="${esc(p.image)}" alt="" class="post-image" loading="lazy">` : '<div class="post-thumb-placeholder"></div>'}
            <div class="post-content">
              <h3><a href="${esc(p.url)}"${ext(p.url)}>${esc(p.title)}</a></h3>
              <p class="post-date">${fmtDate(p.date)}</p>
              ${p.excerpt ? `<p class="post-excerpt">${esc(p.excerpt)}</p>` : ''}
            </div>
          </li>`;

const homePost = (lang) => (p) => {
  const type = TYPES[lang][hasTag('creative')(p) ? 'creative' : 'essay'];
  const note = lang === 'es' && !isSpanishPost(p) ? ' · en inglés' : '';
  const es = isSpanishPost(p) ? ' lang="es"' : ' lang="en"';
  return `
          <li>
            <h3${es}><a href="${esc(p.url)}"${ext(p.url)}>${esc(p.title)}</a></h3>
            <p class="meta">${type} · ${fmtDate(p.date, lang, 'short')}${note}</p>
          </li>`;
};

const talkItem = (t) => {
  const url = t.links?.[0]?.url || '#';
  const links = (t.links || [])
    .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.platform)}</a>`)
    .join('<span class="sep">·</span>');
  return `
          <li class="post-item">
            ${t.thumbnail ? `<img src="${esc(t.thumbnail)}" alt="" class="post-image" loading="lazy">` : '<div class="post-thumb-placeholder"></div>'}
            <div class="post-content">
              <h3><a href="${esc(url)}" target="_blank" rel="noopener">${esc(t.title)}</a></h3>
              <p class="post-date">${TYPES.en[t.type] || 'Talk'} · ${fmtDate(t.date)}${t.venue ? ` · ${esc(t.venue)}` : ''}</p>
              ${t.description ? `<p class="post-excerpt">${esc(t.description)}</p>` : ''}
              ${links ? `<p class="platform-links">${links}</p>` : ''}
            </div>
          </li>`;
};

const homeTalk = (lang) => (t) => `
          <li>
            <a class="talk" href="${esc(t.links[0].url)}" target="_blank" rel="noopener">
              <img src="${esc(t.thumbnail)}" alt="" loading="lazy">
              <h3 lang="${t.lang || 'en'}">${esc(t.title)}</h3>
            </a>
            <p class="meta">${TYPES[lang][t.type]} · ${fmtDate(t.date, lang, 'short')} · ${esc(t.venue)}</p>
          </li>`;

const spanishFirst = [...posts.filter(isSpanishPost), ...posts.filter((p) => !isSpanishPost(p))];

const LISTS = {
  'index.html': {
    writing: posts.slice(0, 3).map(homePost('en')),
    speaking: talks.filter((t) => t.featured).slice(0, 3).map(homeTalk('en')),
  },
  'es/index.html': {
    writing: spanishFirst.slice(0, 3).map(homePost('es')),
    speaking: talks.filter((t) => t.lang === 'es').slice(0, 3).map(homeTalk('es')),
  },
  'writing/index.html': {
    essays: posts.filter(hasTag('essay')).map(postItem),
    creative: posts.filter(hasTag('creative')).map(postItem),
  },
  'speaking/index.html': { talks: talks.map(talkItem) },
};

for (const [file, lists] of Object.entries(LISTS)) {
  const full = path.join(ROOT, file);
  let html = fs.readFileSync(full, 'utf8');
  for (const [name, items] of Object.entries(lists)) {
    const re = new RegExp(`(<!-- list:${name} -->)[\\s\\S]*?([ \\t]*<!-- /list -->)`);
    if (!re.test(html)) throw new Error(`${file}: no <!-- list:${name} --> markers`);
    if (!items.length) throw new Error(`${file}: "${name}" would be empty; leaving the page as it was`);
    const body = items.join('').replace(/^\s*\n/gm, '');
    html = html.replace(re, (_, open, close) => `${open}\n${body}\n${close}`);
  }
  fs.writeFileSync(full, html);
  console.log(`Updated ${file}`);
}
