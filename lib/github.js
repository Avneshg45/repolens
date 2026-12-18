const API = 'https://api.github.com';
const TTL = 10 * 60 * 1000;
const cache = new Map();

function headers() {
  const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'repolens' };
  if (process.env.GITHUB_TOKEN) h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  return h;
}

export function parseRepoUrl(input) {
  const m = String(input || '').trim().match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git|\/|$)/i);
  return m ? { owner: m[1], repo: m[2] } : null;
}

export async function ghJson(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const res = await fetch(API + path, { headers: headers() });
  if (res.status === 403 || res.status === 429) {
    const e = new Error(res.headers.get('x-ratelimit-remaining') === '0' ? 'rate_limited' : 'forbidden');
    e.code = e.message;
    throw e;
  }
  if (res.status === 404) {
    const e = new Error('not_found');
    e.code = 'not_found';
    throw e;
  }
  if (!res.ok) {
    const e = new Error('github_error');
    e.code = 'github_' + res.status;
    throw e;
  }
  const value = await res.json();
  cache.set(path, { at: Date.now(), value });
  return value;
}

export async function fetchRaw(owner, repo, ref, path) {
  const key = 'raw:' + owner + '/' + repo + '/' + ref + '/' + path;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const url =
    'https://raw.githubusercontent.com/' + owner + '/' + repo + '/' + ref + '/' +
    path.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(url, { headers: { 'User-Agent': 'repolens' } });
  const text = res.ok ? (await res.text()).slice(0, 3000) : '';
  cache.set(key, { at: Date.now(), value: text });
  return text;
}