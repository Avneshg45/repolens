# RepoLens

Paste a public GitHub URL, get four artifacts in about 15 seconds:

- layered, clickable architecture map (12 modules max, never a hairball)
- README with a real file path on every stack claim
- six-slide deck, one visual per slide
- two-minute demo script plus judge Q&A prep

Plus "ask the repo" factual Q&A that cites file and symbol, or says plainly that it has no evidence.

## Why it is not a ChatGPT wrapper

| Failure mode | What this does |
| --- | --- |
| Broken Mermaid | graph is JSON first, rendered second; validator + 3 repair passes, SVG renderer as fallback |
| Hallucinated features | every claim carries a path; no dependency in the manifest, no claim in the output |
| Crash on big repos | single tree call, noise stripped, 28 files, hard caps, staged progress |
| Spaghetti diagram | 12 node cap, three fixed layers, click for detail |
| GitHub rate limit | server-side PAT (5,000/hr), 10 minute cache, bundled demo fallback |

## Stack

Node 20 serverless functions, no runtime dependencies, plain DOM frontend.

## Local

    npm install
    cp .env.example .env   # add GITHUB_TOKEN
    npx vercel dev

## Deploy

1. Push to GitHub.
2. vercel.com, Add New, Project, import.
3. Settings, Environment Variables, add GITHUB_TOKEN (scope: public_repo).
4. Deploy.

Without the token it still runs, but 60/hr unauthenticated will bite mid-demo. The app detects that and falls back to the bundled demo instead of dying.

## Endpoints

- POST /api/analyze  { url } or { demo: true }
- POST /api/ask      { question, files, snips, layers }

## Limits

Snippet reads cover the selected files (up to 28) so the graph, file preview, and repo Q&A use the same analyzed window.

MIT.