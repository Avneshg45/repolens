// =====================================
// FILE FILTERING RULES
// =====================================

export const IGNORE_DIR =
  /(^|\/)(node_modules|dist|build|out|\.git|vendor|__pycache__|\.next|\.nuxt|coverage|\.venv|venv|target|Pods|\.idea|\.vscode|fixtures|mocks|assets|images|img|fonts|third_party)(\/|$)/i;

export const IGNORE_FILE =
  /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock|bun\.lockb|\.min\.(js|css)|\.map$|\.(png|jpe?g|gif|svg|webp|avif|ico|bmp|woff2?|ttf|otf|eot|mp4|webm|mp3|pdf|zip|tar|gz|exe|so|dll|class|pyc)$|\.d\.ts$|LICENSE|CHANGELOG|CODE_OF_CONDUCT|\.gitignore$|\.prettierrc|\.eslintrc)/i;

export const ENTRY =
  /(^|\/)(main|index|app|server|cli|bootstrap|page|layout)\.(html|js|jsx|ts|tsx|py|go|rs|java|rb|php)$|^cmd\/[^/]+\/main\.go$/i;

export const CONF =
  /(^|\/)(package\.json|requirements\.txt|pyproject\.toml|setup\.py|go\.mod|Cargo\.toml|pom\.xml|build\.gradle|composer\.json|Gemfile|Dockerfile|docker-compose\.ya?ml|tsconfig\.json|next\.config\.\w+|vite\.config\.\w+|\.env\.example|\.env\.sample|schema\.prisma|Makefile|vercel\.json)$/i;

export const HOT =
  /(^|\/)(routes?|controllers?|handlers?|api|services?|middleware|models?|db|database|schema|migrations?|lib|core|auth|store|hooks?|components?|pages|app)\//i;

export const TEST =
  /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.\w+$/i;

export const SOURCE_CODE =
  /\.(html?|css|scss|sass|less|js|mjs|cjs|jsx|ts|tsx|vue|svelte|py|go|rs|java|rb|php)$/i;


// =====================================
// FILE ROLE DETECTION
// =====================================

export function roleOf(path) {
  if (TEST.test(path)) return 'test';
  if (ENTRY.test(path)) return 'entry point';
  if (CONF.test(path)) return 'config';
  if (/schema|migration/i.test(path)) return 'schema';
  if (HOT.test(path)) return 'core module';
  if (SOURCE_CODE.test(path)) return 'source file';
  return 'supporting';
}


// =====================================
// LAYER DETECTION
// =====================================

export function layerOf(path) {
  const p = path.toLowerCase();

  if (
    /(^|\/)(db|database|prisma|migrations|models)\//.test(p) ||
    /\.sql$/.test(p)
  ) {
    return 'data';
  }

  if (
    /(^|\/)(components|pages|client|public|styles?)\//.test(p) ||
    /(^|\/)app\/(page|layout)\.[jt]sx?$/.test(p) ||
    /\.(html?|jsx|tsx|vue|svelte|css|scss|sass|less)$/.test(p)
  ) {
    return 'client';
  }

  if (
    /(^|\/)(api|server|backend|routes|controllers|lib)\//.test(p)
  ) {
    return 'api';
  }

  return 'api';
}


// =====================================
// FILE CATEGORY
// =====================================

function categoryOf(path) {
  const p = path.toLowerCase();

  if (/(^|\/)examples?\//.test(p)) return 'examples';
  if (TEST.test(p)) return 'tests';

  if (
    /^(index|main|server|app)\.(html?|js|jsx|ts|tsx|py|go|rs)$/i.test(p)
  ) {
    return 'entry';
  }

  if (
    /(^|\/)(package\.json|pyproject\.toml|requirements\.txt|go\.mod|cargo\.toml)$/i.test(p)
  ) {
    return 'manifest';
  }

  if (
    /(^|\/)(lib|src|server|backend|api|app|components|controllers|services|routes|core|pages|styles?|js)\//.test(p)
  ) {
    return 'core';
  }

  if (/(^|\/)(readme\.md|readme\.txt)$/i.test(p)) return 'docs';

  // Static HTML/CSS/JS files at root or subfolders
  if (SOURCE_CODE.test(p)) return 'core';

  return 'other';
}


// =====================================
// IMPORTANT FILE SCORING
// =====================================

function scoreFile(path, category) {
  let score = 0;
  const depth = path.split('/').length;

  if (category === 'entry') score += 250;
  if (category === 'manifest') score += 220;
  if (category === 'core') score += 160;
  if (category === 'docs') score += 80;
  if (category === 'tests') score += 25;
  if (category === 'examples') score -= 100;

  if (/^(index|main|app|server)\.(html?|js|jsx|ts|tsx|py)$/i.test(path)) {
    score += 150;
  }

  if (/(^|\/)lib\/(express|application|request|response|router|middleware|utils|view)\.[jt]s$/i.test(path)) {
    score += 130;
  }

  if (CONF.test(path)) score += 70;
  if (ENTRY.test(path) && category !== 'examples') score += 70;
  if (/(^|\/)(routes?|controllers?|services?|middleware)\//i.test(path)) score += 60;
  if (/schema\.prisma|(^|\/)(db|database|models)\//i.test(path)) score += 60;
  if (SOURCE_CODE.test(path) && category !== 'examples') score += 40;

  score -= depth * 3;
  return score;
}


// =====================================
// SELECT IMPORTANT FILES
// =====================================

export function selectFiles(tree, cap = 28) {
  const skipped = {};
  const candidates = [];

  const addSkip = (reason) => {
    skipped[reason] = (skipped[reason] || 0) + 1;
  };

  for (const item of tree || []) {
    if (!item || item.type !== 'blob') continue;
    const path = item.path;
    if (typeof path !== 'string') continue;

    const depth = path.split('/').length;
    if (depth > 7) { addSkip('too_deep'); continue; }
    if (IGNORE_DIR.test(path)) { addSkip('vendored'); continue; }
    if (IGNORE_FILE.test(path)) { addSkip('binary_or_lock'); continue; }

    const category = categoryOf(path);
    const score = scoreFile(path, category);

    if (score <= 0 && category === 'other') {
      addSkip('low_signal');
      continue;
    }

    candidates.push({ path, score, category });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.path.localeCompare(b.path);
  });

  const limits = {
    entry: 5,
    manifest: 4,
    core: 20,
    docs: 2,
    tests: 3,
    examples: 2,
    other: 4
  };

  const counts = {};
  const files = [];

  for (const file of candidates) {
    if (files.length >= cap) break;
    const category = file.category;
    if ((counts[category] || 0) >= limits[category]) continue;
    counts[category] = (counts[category] || 0) + 1;
    files.push({ path: file.path, score: file.score });
  }

  const notSelected = candidates.length - files.length;
  if (notSelected > 0) skipped.cap_limit = notSelected;

  return { files, skipped };
}