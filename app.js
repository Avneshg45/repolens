const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const S = { data: null, si: 0, mode: 'svg', zoom: 1, tab: 'arch', busy: false, selectedNode: null, selectedFile: null };
const LCOL = { client: '#0d9488', api: '#3b82f6', data: '#d97706' };
const LNAME = { client: 'Client / UI', api: 'API / Backend', data: 'Data / External' };

function stage(t, p) {
  $('#prog').classList.add('on');
  $('#plabel').textContent = t;
  $('#fill').style.width = p + '%';
}
function done() {
  setTimeout(() => {
    $('#prog').classList.remove('on');
    $('#fill').style.width = '0';
  }, 600);
}
function banner(t) {
  $('#banner').textContent = t;
  $('#banner').classList.toggle('on', !!t);
}

async function analyze(url, demo) {
  if (S.busy) return;
  S.busy = true;
  S.selectedNode = null;
  S.selectedFile = null;
  S.mode = 'svg';
  S.data = null;
  $('#detail').innerHTML = '';
  $('#detail').classList.remove('on');
  $('#tree').innerHTML = '<div class="empty">Loading analyzed files...</div>';
  $('#svghost').innerHTML = '<div class="empty">Map renders here. Click a module for its files.</div>';
  $('#svghost').hidden = false;
  $('#merwrap').hidden = true;
  $('#merout').textContent = '';
  $('#gbadge').textContent = '0 nodes / 0 edges';
  $('#go').disabled = true;
  banner('');
  stage('Resolving repository', 8);
  const tick = [
    ['Fetching tree (single recursive call)', 24],
    ['Filtering noise: vendored, binary, lockfiles', 42],
    ['Reading key files', 60],
    ['Detecting stack from manifests', 74],
    ['Extracting modules and relations', 86],
    ['Validating diagram syntax', 94]
  ];
  let i = 0;
  const timer = setInterval(() => {
    if (i < tick.length) { stage(tick[i][0], tick[i][1]); i++; }
  }, 420);
  try {
    const r = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(demo ? { demo: true } : { url })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'analyze_failed');
    S.data = data;
    S.si = 0;
    renderAll();
    if (data.degraded) {
      banner('GitHub rate limit or private repo. Bundled demo loaded instead. Add GITHUB_TOKEN to raise the limit to 5,000/hr.');
    }
  } catch (e) {
    banner('Could not analyze: ' + e.message + '. Try the demo repo.');
  } finally {
    clearInterval(timer);
    S.busy = false;
    $('#go').disabled = false;
    done();
  }
}

function renderAll() {
  const d = S.data;
  S.selectedNode = null;
  S.selectedFile = null;
  const detail = $('#detail');
  detail.innerHTML = '';
  detail.classList.remove('on');

 // Reset architecture view
 S.zoom = 1;
 S.si = 0;
 S.mode = 'svg';

 $('#merwrap').hidden = true;
 $('#svghost').hidden = false;

 // Reset previous file selection
 $('#tree').querySelectorAll('.f').forEach((item) => {
   item.classList.remove('sel');
 });
  $('#meta').innerHTML =
    '<b>' + esc(d.meta.full_name) + '</b><br>' + esc(d.meta.description || 'no description') +
    '<br>' + (d.meta.stars || 0) + ' stars · ' + (d.meta.language || 'n/a') + ' · ' + d.total + ' files';
  $('#fcount').textContent = d.files.length;
  const skipped = Object.values(d.skipped).reduce((a, b) => a + b, 0);
  $('#skip').innerHTML = skipped
    ? Object.entries(d.skipped).map(([k, v]) => v + ' ' + k).join(' · ') + '<br><span style="color:#0d9488">' + skipped + ' skipped, 0 tokens</span>'
    : 'none';
  const stack = [].concat(d.stack.client, d.stack.api, d.stack.data);
  $('#chips').innerHTML = stack.length ? stack.map((x) => '<span class="tag">' + esc(x) + '</span>').join(' ') : 'nothing detected';
  const chars = Object.values(d.snips).reduce((a, s) => a + s.length, 0);
  $('#mfill').style.width = Math.min(100, (chars / 4 / 12000) * 100) + '%';
  $('#mtext').textContent = Math.round(chars / 4) + ' / 12k';
  $('#gbadge').textContent = d.graph.nodes.length + ' nodes / ' + d.graph.edges.length + ' edges';

  $('#tree').innerHTML = d.files
    .map((f) => '<button class="f" data-p="' + esc(f.path) + '" style="padding-left:' + (6 + (f.path.split('/').length - 1) * 8) + 'px">' + esc(f.path) + '</button>')
    .join('');
  $('#tree').querySelectorAll('.f').forEach((b) =>
    b.addEventListener('click', () => {
      $('#tree').querySelectorAll('.f').forEach((x) => x.classList.remove('sel'));
      b.classList.add('sel');
      showFile(b.dataset.p);
    })
  );

  renderGraph();
  const m = $('#mstat');
  m.className = 'mstat ' + (d.mermaid.status === 'ok' ? 'ok' : d.mermaid.status === 'repaired' ? 'fix' : 'bad');
  m.textContent = 'validator: ' + (
    d.mermaid.status === 'ok' ? 'passed, balanced subgraphs, quoted labels only'
    : d.mermaid.status === 'repaired' ? 'repaired ' + d.mermaid.passes + ' pass(es), valid now'
    : d.mermaid.errors.length + ' issue(s), SVG renderer is source of truth'
  );
  $('#merout').textContent = d.mermaid.code;

  $('#md').innerHTML = mdToHtml(d.readme);
  $('#mdlen').textContent = d.readme.split('\n').length + ' lines';
  renderDeck();
  $('#chat').innerHTML = '<div class="msg a">Indexed ' + d.files.length + ' files from ' + esc(d.meta.full_name) + '. Ask about auth, schema, endpoints or deploy.</div>';
}

function showFile(p) {
  const d = S.data;
  S.selectedNode = null;
  S.selectedFile = p;
  const det = $('#detail');
  det.classList.add('on');
  const snip = d.snips[p];
  det.innerHTML =
    '<b>' + esc(p) + '</b><div class="ev">' + esc(d.roles[p] || 'supporting') + ' · layer: ' + LNAME[d.layers[p]] + '</div>' +
    (snip ? '<pre class="code preview"><code>' + esc(snip) + '</code></pre>' : '<div style="margin-top:4px">Content is unavailable for this file.</div>');
}

function layout(g) {
  const W = 560;
  const H = Math.max(300, g.nodes.length * 46 + 90);
  const cols = { client: 26, api: 214, data: 402 };
  const pos = {};
  for (const l of ['client', 'api', 'data']) {
    const ns = g.nodes.filter((n) => n.layer === l);
    ns.forEach((n, i) => {
      pos[n.id] = { x: cols[l], y: ns.length === 1 ? H / 2 - 24 : 60 + i * ((H - 110) / Math.max(1, ns.length - 1)) };
    });
  }
  return { W, H, pos };
}

function renderGraph() {
  const g = S.data.graph;
  const { W, H, pos } = layout(g);
  const out = [];
  out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg"><defs><marker id="ar" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 z" fill="#8695a3"/></marker></defs><g id="zg">');
  for (const l of ['client', 'api', 'data']) {
    const ns = g.nodes.filter((n) => n.layer === l);
    if (!ns.length) continue;
    out.push('<text x="' + pos[ns[0].id].x + '" y="26" font-size="9.5" fill="' + LCOL[l] + '" font-family="ui-monospace,monospace">' + LNAME[l].toUpperCase() + '</text>');
  }
  for (const e of g.edges) {
    const a = pos[e[0]];
    const b = pos[e[1]];
    if (!a || !b) continue;
    const x1 = a.x + 134, y1 = a.y + 24, x2 = b.x, y2 = b.y + 24, mx = (x1 + x2) / 2;
    out.push('<path d="M' + x1 + ',' + y1 + ' C' + mx + ',' + y1 + ' ' + mx + ',' + y2 + ' ' + x2 + ',' + y2 + '" fill="none" stroke="#8695a3" stroke-width="1" opacity=".45" marker-end="url(#ar)"/>');
  }
  for (const n of g.nodes) {
    const p = pos[n.id];
    out.push('<g class="node" data-id="' + n.id + '"><rect x="' + p.x + '" y="' + p.y + '" width="134" height="48" rx="7" fill="#0b0f14" stroke="' + LCOL[n.layer] + '" stroke-width="1.2"/><rect x="' + p.x + '" y="' + p.y + '" width="3" height="48" rx="1.5" fill="' + LCOL[n.layer] + '"/>');
    out.push('<text x="' + (p.x + 11) + '" y="' + (p.y + 20) + '" font-size="10.5" fill="#e6edf3">' + esc(n.label.slice(0, 19)) + '</text>');
    out.push('<text x="' + (p.x + 11) + '" y="' + (p.y + 34) + '" font-size="9" fill="#8695a3" font-family="ui-monospace,monospace">' + esc(n.sub) + '</text>');
    out.push('<text x="' + (p.x + 11) + '" y="' + (p.y + 44) + '" font-size="8" fill="' + LCOL[n.layer] + '" font-family="ui-monospace,monospace">click for files</text></g>');
  }
  out.push('</g></svg>');
  $('#svghost').innerHTML = out.join('');
  $('#svghost').querySelectorAll('.node').forEach((n) => n.addEventListener('click', () => showNode(n.dataset.id)));
  applyZoom();
}

function showNode(id) {
  const n = S.data.graph.nodes.find((x) => x.id === id);
  if (!n) return;
  S.selectedNode = id;
  S.selectedFile = n.files[0] || null;
  const det = $('#detail');
  det.classList.add('on');
  det.innerHTML =
    '<b>' + esc(n.label) + '</b> <span class="tag">' + LNAME[n.layer] + '</span>' +
    '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">' +
    n.files.map((f, i) => '<button class="chip' + (i === 0 ? ' on' : '') + '" data-nf="' + esc(f) + '">' + esc(f) + '</button>').join('') +
    '</div>' +
    '<div id="npreview">' +
    (S.data.snips[n.files[0]] ? '<pre class="code preview"><code>' + esc(S.data.snips[n.files[0]]) + '</code></pre>' : '<div class="empty">Content unavailable for this file.</div>') +
    '</div>';
  det.querySelectorAll('[data-nf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fp = btn.dataset.nf;
      S.selectedFile = fp;
      const snip = S.data.snips[fp];
      $('#npreview').innerHTML = snip
        ? '<pre class="code preview"><code>' + esc(snip) + '</code></pre>'
        : '<div class="empty">Content unavailable for this file.</div>';
    });
  });
}
function applyZoom() {
  const z = $('#zg');
  if (z) z.setAttribute('transform', 'scale(' + S.zoom + ')');
}

function mdToHtml(md) {
  const out = [];
  let code = false;
  let list = false;
  let codeLanguage = '';
  const closeList = () => {
    if (list) { out.push('</ul>'); list = false; }
  };
  const inline = (text) => text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part) => {
    if (/^`[^`]+`$/.test(part)) return '<code>' + esc(part.slice(1, -1)) + '</code>';
    if (/^\*\*[^*]+\*\*$/.test(part)) return '<strong>' + esc(part.slice(2, -2)) + '</strong>';
    return esc(part);
  }).join('');
  const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      closeList();
      if (code) out.push('</code></pre>');
      else {
        codeLanguage = line.slice(3).trim();
        out.push('<pre><code' + (codeLanguage ? ' class="language-' + esc(codeLanguage) + '"' : '') + '>');
      }
      code = !code;
      continue;
    }
    if (code) {
      out.push(esc(line) + '\n');
      continue;
    }
    if (/^\|/.test(line) && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1])) {
      closeList();
      const headers = cells(line);
      i++;
      out.push('<table><thead><tr>' + headers.map((cell) => '<th>' + inline(cell) + '</th>').join('') + '</tr></thead><tbody>');
      while (i + 1 < lines.length && /^\|/.test(lines[i + 1])) {
        const row = cells(lines[++i]);
        out.push('<tr>' + headers.map((_, index) => '<td>' + inline(row[index] || '') + '</td>').join('') + '</tr>');
      }
      out.push('</tbody></table>');
      continue;
    }
    if (/^#\s/.test(line)) { closeList(); out.push('<h1>' + inline(line.slice(2)) + '</h1>'); continue; }
    if (/^##\s/.test(line)) { closeList(); out.push('<h2>' + inline(line.slice(3)) + '</h2>'); continue; }
    if (/^###\s/.test(line)) { closeList(); out.push('<h3>' + inline(line.slice(4)) + '</h3>'); continue; }
    if (/^>\s/.test(line)) { closeList(); out.push('<blockquote>' + inline(line.slice(2)) + '</blockquote>'); continue; }
    if (/^-\s/.test(line)) {
      if (!list) { out.push('<ul>'); list = true; }
      out.push('<li>' + inline(line.slice(2)) + '</li>');
      continue;
    }
    closeList();
    if (line.trim()) out.push('<p>' + inline(line) + '</p>');
  }
  closeList();
  if (code) out.push('</code></pre>');
  return out.join('');
}

function renderDeck() {
  const sl = S.data.slides;
  S.si = Math.max(0, Math.min(S.si, sl.length - 1));
  const s = sl[S.si];
  $('#slcount').textContent = sl.length + ' slides';
  $('#stage').innerHTML =
    '<div class="slide"><div class="kick">' + esc(s.k) + ' · ' + (S.si + 1) + '/' + sl.length + '</div>' +
    '<div class="stitle">' + esc(s.t) + '</div><ul class="sbul">' + s.b.map((b) => '<li>' + b + '</li>').join('') + '</ul></div>';
  $('#dots').innerHTML = sl.map((_, i) => '<span class="dot' + (i === S.si ? ' on' : '') + '"></span>').join('');
}

function push(cls, text) {
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  d.innerHTML = esc(text).replace(/`([^`]+)`/g, '<span class="p">$1</span>');
  $('#chat').appendChild(d);
  $('#chat').scrollTop = $('#chat').scrollHeight;
}

async function ask(q) {
  if (!q.trim() || !S.data) return;
  push('u', q);
  $('#q').value = '';
  const r = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
  question: q,
  files: S.data.files,
  snips: S.data.snips,
  layers: S.data.layers,
  stack: S.data.stack
})
  });
  const d = await r.json();
  push('a', d.answer || 'no answer');
}

async function safeCopyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
async function copy(text, label) {
  if (!text) return;
  toast(await safeCopyText(text) ? label + ' copied' : 'copy blocked');
}
function toast(t) {
  const d = document.createElement('div');
  d.textContent = t;
  d.style.cssText = 'position:fixed;right:12px;bottom:12px;background:#0d9488;color:#fff;font-size:11px;padding:5px 10px;border-radius:6px;z-index:99';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 1400);
}
function dl(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

$('#go').addEventListener('click', () => analyze($('#url').value, false));
$('#url').addEventListener('keydown', (e) => { if (e.key === 'Enter') analyze($('#url').value, false); });
document.querySelectorAll('[data-repo]').forEach((b) =>
  b.addEventListener('click', () => {
    $('#url').value = 'https://github.com/' + b.dataset.repo;
    analyze($('#url').value, false);
  })
);
document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => analyze('', true)));
document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.remove('on'));
    document.querySelectorAll('.panel').forEach((x) => x.classList.remove('on'));
    t.classList.add('on');
    $('#p-' + t.dataset.tab).classList.add('on');
    S.tab = t.dataset.tab;
  })
);
document.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.q)));
$('#askgo').addEventListener('click', () => ask($('#q').value));
$('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') ask($('#q').value); });
$('#v-svg').addEventListener('click', () => { S.mode = 'svg'; $('#merwrap').hidden = true; $('#svghost').hidden = false; if (S.data) renderGraph(); });
$('#v-mer').addEventListener('click', () => { S.mode = 'mermaid'; $('#merwrap').hidden = false; $('#svghost').hidden = true; });
$('#copy-mer').addEventListener('click', () => S.data && copy(S.data.mermaid.code, 'mermaid'));
$('#zin').addEventListener('click', () => { S.zoom = Math.min(2.2, S.zoom + 0.18); applyZoom(); });
$('#zout').addEventListener('click', () => { S.zoom = Math.max(0.6, S.zoom - 0.18); applyZoom(); });
$('#zrst').addEventListener('click', () => { S.zoom = 1; applyZoom(); });
$('#copy-md').addEventListener('click', () => S.data && copy(S.data.readme, 'README'));
$('#dl-md').addEventListener('click', () => S.data && dl('README.md', S.data.readme, 'text/markdown'));
$('#dl-html').addEventListener('click', () => {
  if (!S.data) return;
  const body = S.data.slides
    .map((s, i) => '<section><div class="k">' + esc(s.k) + '</div><h2>' + esc(s.t) + '</h2><ul>' + s.b.map((b) => '<li>' + b + '</li>').join('') + '</ul><div class="n">' + (i + 1) + '</div></section>')
    .join('');
  dl('deck.html', '<!doctype html><meta charset=utf-8><title>Deck</title><style>body{margin:0;background:#0b0f14;color:#e6edf3;font-family:system-ui}.k{color:#3b82f6;letter-spacing:2px;font-size:12px;text-transform:uppercase}h2{font-size:42px;font-weight:500;max-width:20ch}section{min-height:100vh;padding:8vh 10vw;border-bottom:1px solid #1e2a36;box-sizing:border-box}ul{font-size:19px;color:#9aa8b6;line-height:1.7;max-width:60ch}</style>' + body, 'text/html');
});
$('#prev').addEventListener('click', () => { S.si--; renderDeck(); });
$('#next').addEventListener('click', () => { S.si++; renderDeck(); });
document.addEventListener('keydown', (e) => {
  if (S.tab !== 'deck') return;
  if (e.key === 'ArrowLeft') { S.si--; renderDeck(); }
  if (e.key === 'ArrowRight') { S.si++; renderDeck(); }
});