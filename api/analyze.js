import { parseRepoUrl, ghJson, fetchRaw } from '../lib/github.js';
import { selectFiles, roleOf, layerOf } from '../lib/filter.js';
import { buildGraph } from '../lib/graph.js';

import {
  generateMermaid,
  validateMermaid,
  repairMermaid
} from '../lib/mermaid.js';

import {
  buildReadme,
  buildSlides,
  buildScript
} from '../lib/artifacts.js';

import { DEMO } from '../lib/demo.js';


// Technology detection
const DEPS = [
  ['react', 'React', 'client'],
  ['next', 'Next.js', 'client'],
  ['vue', 'Vue', 'client'],
  ['svelte', 'Svelte', 'client'],
  ['tailwind', 'Tailwind', 'client'],
  ['typescript', 'TypeScript', 'client'],

  ['express', 'Express', 'api'],
  ['fastify', 'Fastify', 'api'],
  ['nestjs', 'NestJS', 'api'],
  ['django', 'Django', 'api'],
  ['flask', 'Flask', 'api'],
  ['fastapi', 'FastAPI', 'api'],
  ['rails', 'Rails', 'api'],
  ['zod', 'Zod', 'api'],

  ['prisma', 'Prisma', 'data'],
  ['mongoose', 'MongoDB', 'data'],
  ['sequelize', 'Sequelize', 'data'],
  ['pg', 'Postgres', 'data'],
  ['redis', 'Redis', 'data'],
  ['stripe', 'Stripe', 'data'],
  ['openai', 'OpenAI', 'data'],
  ['drizzle', 'Drizzle ORM', 'data'],
  ['supabase', 'Supabase', 'data'],
  ['firebase', 'Firebase', 'data']
];


// Detect technology stack
function buildStack(files, snips) {
  const st = {
    client: [],
    api: [],
    data: [],
    languages: {},
    evidence: {}
  };

  for (const f of files) {
    if (/(^|\/)examples?\//i.test(f.path)) continue;
    const ext = (f.path.match(/\.([a-z0-9]+)$/i) || [])[1];

    if (ext) {
      st.languages[ext] =
        (st.languages[ext] || 0) + 1;
    }

    const s = (snips[f.path] || '').toLowerCase();

    for (const [key, label, layer] of DEPS) {
      if (
        s.includes('"' + key) ||
        s.includes("'" + key) ||
        s.includes(key + '=')
      ) {
        if (!st[layer].includes(label)) {
          st[layer].push(label);
          st.evidence[label] = f.path;
        }
      }
    }
  }
// Static HTML / Vercel / CSS fallback detection
  const htmlFile = files.find((f) => /\.html?$/i.test(f.path));
  if (htmlFile && !st.client.includes('HTML')) {
    st.client.push('HTML');
    st.evidence['HTML'] = htmlFile.path;
  }

  const cssFile = files.find((f) => /\.(css|scss|sass)$/i.test(f.path));
  if (cssFile && !st.client.includes('CSS')) {
    st.client.push('CSS');
    st.evidence['CSS'] = cssFile.path;
  }

  const vercelFile = files.find((f) => /(^|\/)vercel\.json$/i.test(f.path));
  if (vercelFile && !st.data.includes('Vercel')) {
    st.data.push('Vercel');
    st.evidence['Vercel'] = vercelFile.path;
  }
  return st;
}


// Main API handler
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'method_not_allowed'
    });
  }

  const { url, demo } = req.body || {};

  try {
    let meta;
    let tree;
    let snips = {};
    let degraded = false;

    // Demo mode
    if (demo) {
      meta = DEMO.meta;
      tree = DEMO.files;
      snips = DEMO.snips;

    } else {
      const p = parseRepoUrl(url);

      if (!p) {
        return res.status(400).json({
          error: 'invalid_url'
        });
      }

      // Fetch GitHub repository
      try {
        meta = await ghJson(
          '/repos/' + p.owner + '/' + p.repo
        );

        const t = await ghJson(
          '/repos/' +
          p.owner + '/' +
          p.repo +
          '/git/trees/' +
          encodeURIComponent(meta.default_branch) +
          '?recursive=1'
        );

        tree = t.tree || [];

      } catch (e) {

        // Invalid or inaccessible repository
        if (e.code === 'not_found') {
          return res.status(404).json({
            error: 'Repository not found or inaccessible. Check URL and permissions.'
          });
        }

        // GitHub API rate limit
        if (e.code === 'rate_limited') {
          meta = DEMO.meta;
          tree = DEMO.files;
          snips = DEMO.snips;
          degraded = true;
        } else {
          throw e;
        }
      }

      // Read important source files
      if (!degraded) {
        const picked = selectFiles(tree, 28);

        for (let i = 0; i < picked.files.length; i += 5) {
          await Promise.all(
            picked.files.slice(i, i + 5).map(async (f) => {
              snips[f.path] = await fetchRaw(
                p.owner,
                p.repo,
                meta.default_branch,
                f.path
              );
            })
          );
        }
      }
    }

    // Filter files
    const { files, skipped } = selectFiles(tree);

    if (!files.length) {
      return res.status(422).json({
        error: 'no_analyzable_files'
      });
    }

    // Build architecture
    const graph = buildGraph(files, snips);

    // Generate Mermaid
    let code = generateMermaid(graph);
    let errors = validateMermaid(code);
    let passes = 0;

    while (errors.length && passes < 3) {
      code = repairMermaid(code);
      errors = validateMermaid(code);
      passes++;
    }

    const status = errors.length
      ? 'fallback'
      : passes > 0
        ? 'repaired'
        : 'ok';

    // File roles and layers
    const layers = {};
    const roles = {};

    for (const f of files) {
      layers[f.path] = layerOf(f.path);
      roles[f.path] = roleOf(f.path);
    }

    // Analysis context
    const ctx = {
      meta,
      files,
      skipped,
      snips,
      graph,
      stack: buildStack(files, snips),
      total: tree.length
    };

    // Return complete analysis
    return res.status(200).json({
      meta: {
        full_name: meta.full_name,
        description: meta.description,
        stars: meta.stargazers_count,
        language: meta.language,
        branch: meta.default_branch
      },

      total: tree.length,

      files: files.map((f) => ({
        path: f.path,
        score: f.score
      })),

      skipped,
      snips,
      graph,
      layers,
      roles,
      stack: ctx.stack,

      mermaid: {
        code,
        status,
        errors,
        passes
      },

      readme: buildReadme(ctx),
      slides: buildSlides(ctx),
      script: buildScript(ctx),

      degraded
    });

  } catch (e) {
    console.error('RepoLens Analyze Error:', e);

    return res.status(500).json({
      error: e.code || e.message || 'analyze_failed'
    });
  }
}