const LABEL = { client: 'Client / Frontend', api: 'API / Backend', data: 'Data / Storage' };

function clean(t) {
  return String(t).replace(/[()\[\]{}"'`<>|#;:]/g, ' ').replace(/\s+/g, ' ').trim() || 'module';
}

export function generateMermaid(graph) {
  const lines = ['flowchart LR'];
  for (const l of ['client', 'api', 'data']) {
    const ns = graph.nodes.filter((n) => n.layer === l);
    if (!ns.length) continue;
    lines.push('  subgraph ' + l.toUpperCase() + '["' + LABEL[l] + '"]');
    for (const n of ns) lines.push('    ' + n.id + '["' + clean(n.label) + '<br/>' + clean(n.sub) + '"]');
    lines.push('  end');
  }
  for (const [a, b] of graph.edges) lines.push('  ' + a + ' --> ' + b);
  return lines.join('\n');
}

export function validateMermaid(src) {
  const errors = [];
  let open = 0;
  if (!/^flowchart\s+(LR|TD|TB|RL|BT)/.test(src)) errors.push('missing flowchart header');
  for (const raw of src.split('\n')) {
    const t = raw.trim();
    if (!t || /^flowchart/.test(t)) continue;
    if (t.startsWith('subgraph')) {
      open++;
      if (!/^subgraph\s+\w+\[".*"\]$/.test(t)) errors.push('malformed subgraph: ' + t);
    } else if (t === 'end') {
      open--;
      if (open < 0) errors.push('stray end');
    } else if (
      !/^\w+\s*-->\s*\w+$/.test(t) &&
      !/^\w+\[".*"\]$/.test(t)
    ) {
      errors.push('invalid line: ' + t);
    }
    if (/[()]/.test(t.replace(/\["[^"]*"\]/g, ''))) errors.push('bare parens: ' + t);
    if ((t.match(/"/g) || []).length % 2 !== 0) errors.push('unbalanced quotes: ' + t);
  }
  if (open !== 0) errors.push('unclosed subgraph: ' + open);
  return [...new Set(errors)];
}

export function repairMermaid(src) {
  return src
    .split('\n')
    .map((line) => {
      if (/^\s*subgraph/.test(line)) {
        const id = (line.match(/subgraph\s+(\w+)/) || [])[1] || 'g';
        return '  subgraph ' + id + '["' + clean(line.replace(/.*?\[/, '').replace(/\]$/, '')) + '"]';
      }
      if (/-->/.test(line)) return '  ' + line.trim().replace(/\s*-->\s*/, ' --> ').replace(/[^\w\s>-]/g, '');
      return line;
    })
    .join('\n');
}