import { layerOf } from './filter.js';

function classify(path) {
  const p = path.toLowerCase();

  if (/(^|\/)(tests?|__tests__)\//.test(p) || /\.(test|spec)\./.test(p)) {
    return { layer: 'api', key: 'Tests' };
  }
  if (/(^|\/)(docs?|documentation)\//.test(p) || /\.(md|rst|txt)$/i.test(p)) {
    return { layer: 'client', key: 'Docs' };
  }
  if (/(^|\/)examples?\//.test(p)) {
    return { layer: 'client', key: 'Examples' };
  }
  if (/(^|\/)(pyproject\.toml|setup\.py|requirements\.txt|package\.json|tsconfig\.json|makefile|dockerfile|docker-compose\.ya?ml|py\.typed)$/i.test(p)) {
    return { layer: 'api', key: 'Config / Helpers' };
  }
  if (/(^|\/)(pyproject\.toml|setup\.py|requirements\.txt|package\.json|tsconfig\.json|vercel\.json|makefile|dockerfile|docker-compose\.ya?ml|py\.typed)$/i.test(p)) {
    return { layer: 'api', key: 'Config / Helpers' };
  }
  if (/(^|\/)(config|settings|helpers?|utils?)\//.test(p) ||
      /(^|\/)(config|settings|helpers?|utils?)[._-]/.test(p)) {
    return { layer: 'api', key: 'Config / Helpers' };
  }
  if (/(^|\/)(templates?|views?|jinja2?)\//.test(p) ||
      /(^|\/)(templates?|templating|views?|jinja2?)[._-]/.test(p)) {
    return { layer: 'client', key: 'Templating / Views' };
  }
  if (/(^|\/)(__init__|app|main|core|index)\.(py|jsx?|tsx?)$/i.test(p)) {
    return { layer: 'api', key: 'Core / App' };
  }
  if (/(^|\/)(db|database|prisma|models?|migrations?)\//.test(p)) {
    return { layer: 'data', key: 'Data / Models' };
  }
  if (/(^|\/)(components?|pages?|ui)\//.test(p)) {
    return { layer: 'client', key: 'UI / Pages' };
  }

  const dirs = path.split('/');
  const parent = dirs.length > 1 ? dirs[dirs.length - 2] : '';
  if (dirs.length === 3 && dirs[0].toLowerCase() === 'src') {
    return { layer: layerOf(path), key: 'Core / App' };
  }
  const label = parent && !/^(src|lib|app|server|client|backend)$/i.test(parent)
    ? parent.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) + ' modules'
    : 'Core / App';
  return { layer: layerOf(path), key: label };
}

function importedPaths(source, filePath) {
  const imports = new Set();
  const text = source || '';

  if (/\.(?:js|jsx|ts|tsx|mjs|cjs)$/i.test(filePath)) {
    const regex = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)(['"])([^'"]+)\1/g;
    let match;
    while ((match = regex.exec(text)) !== null) imports.add(match[2]);
  } else if (/\.py$/i.test(filePath)) {
    const fromImport = /^\s*from\s+([.\w]+)\s+import\s+([^\n#]+)/gm;
    let match;
    while ((match = fromImport.exec(text)) !== null) {
      const base = match[1];
      imports.add(base);
      const names = match[2].replace(/^\(|\)$/g, '').split(',');
      for (const name of names) {
        const part = name.trim().split(/\s+as\s+/i)[0];
        if (/^\w+$/.test(part)) imports.add(base.replace(/\.$/, '') + '.' + part);
      }
    }

    const directImport = /^\s*import\s+([^\n#]+)/gm;
    while ((match = directImport.exec(text)) !== null) {
      for (const item of match[1].split(',')) {
        const moduleName = item.trim().split(/\s+as\s+/i)[0];
        if (/^[\w.]+$/.test(moduleName)) imports.add(moduleName);
      }
    }
  }

  return [...imports];
}

function normalize(path) {
  const parts = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

function modulePaths(base) {
  const clean = normalize(base);
  return [
    clean, clean + '.py', clean + '.js', clean + '.jsx', clean + '.ts',
    clean + '.tsx', clean + '/__init__.py', clean + '/index.js',
    clean + '/index.jsx', clean + '/index.ts', clean + '/index.tsx'
  ];
}

function resolvesImport(fromFile, targetFile, imported) {
  if (!imported) return false;
  const normalizedTarget = normalize(targetFile).toLowerCase();
  const candidates = [];

  if (imported.startsWith('.')) {
    const baseParts = fromFile.split('/').slice(0, -1);
    if (/\.py$/i.test(fromFile)) {
      let levels = 0;
      while (imported[levels] === '.') levels++;
      const rootParts = baseParts.slice(0, Math.max(0, baseParts.length - levels + 1));
      const suffix = imported.slice(levels).replace(/\./g, '/');
      candidates.push(...modulePaths(rootParts.concat(suffix ? [suffix] : []).join('/')));
    } else {
      candidates.push(...modulePaths(normalize(baseParts.concat(imported).join('/'))));
    }
  } else {
    const module = imported.replace(/\./g, '/');
    candidates.push(...modulePaths(module));
    const parts = module.split('/');
    for (let i = 1; i < parts.length; i++) {
      candidates.push(...modulePaths(parts.slice(i).join('/')));
    }
  }

  return candidates.some((candidate) => {
    const normalized = normalize(candidate).toLowerCase();
    return normalizedTarget === normalized || normalizedTarget.endsWith('/' + normalized);
  });
}

export function buildGraph(files, snips = {}) {
  const modules = new Map();

  for (const file of files) {
    const info = classify(file.path);
    const id = info.layer + ':' + info.key;

    if (!modules.has(id)) {
      modules.set(id, { key: info.key, layer: info.layer, files: [], score: 0 });
    }
    const module = modules.get(id);
    module.files.push(file.path);
    module.score += file.score || 0;
  }

  const caps = { client: 4, api: 5, data: 3 };
  const selected = [];
  for (const layer of ['client', 'api', 'data']) {
    const group = [...modules.values()]
      .filter((module) => module.layer === layer)
      .sort((a, b) => b.score - a.score)
      .slice(0, caps[layer]);
    selected.push(...group);
  }

  const nodes = selected.slice(0, 12).map((module, index) => ({
    id: 'n' + index,
    key: module.key,
    layer: module.layer,
    label: module.key,
    sub: module.files.length + ' files',
    files: module.files
  }));
  const edges = [];
  const seen = new Set();
  const fileToNode = new Map();

  for (const node of nodes) {
    for (const path of node.files) fileToNode.set(path, node.id);
  }

  for (const file of files) {
    const sourceId = fileToNode.get(file.path);
    if (!sourceId) continue;

    for (const imported of importedPaths(snips[file.path], file.path)) {
      for (const target of files) {
        const targetId = fileToNode.get(target.path);
        if (!targetId || targetId === sourceId) continue;
        if (!resolvesImport(file.path, target.path, imported)) continue;

        const key = sourceId + ':' + targetId;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([sourceId, targetId]);
        }
      }
    }
  }

  return { nodes, edges: edges.slice(0, 26) };
}
