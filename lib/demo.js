export const DEMO = {
  meta: {
    full_name: 'acme/taskflow',
    description: 'Kanban task manager: React dashboard on an Express + Prisma API',
    stargazers_count: 1842,
    language: 'TypeScript',
    default_branch: 'main'
  },
  files: [
    'README.md', 'package.json', 'tsconfig.json', 'Dockerfile', 'docker-compose.yml', '.env.example',
    '.github/workflows/ci.yml', 'prisma/schema.prisma', 'src/main.tsx', 'src/App.tsx',
    'src/components/Board.tsx', 'src/components/LoginForm.tsx', 'src/api/client.ts',
    'server/index.ts', 'server/app.ts', 'server/routes/auth.ts', 'server/routes/tasks.ts',
    'server/middleware/auth.ts', 'server/services/taskService.ts', 'server/lib/jwt.ts',
    'server/db/prisma.ts', 'server/db/migrations/001_init.sql', 'tests/auth.test.ts',
    'node_modules/react/index.js', 'package-lock.json', 'public/logo.png'
  ].map((p) => ({ path: p, type: 'blob' })),
  snips: {
    'package.json':
      '{\n  "name": "taskflow",\n  "dependencies": { "express": "^4.19.2", "react": "^18.3.1", "@prisma/client": "^5.19.0", "jsonwebtoken": "^9.0.2", "bcryptjs": "^2.4.3" }\n}',
    'server/middleware/auth.ts':
      'import jwt from "jsonwebtoken";\nimport { prisma } from "../db/prisma";\n\nexport async function requireAuth(req, res, next) {\n  const token = (req.headers.authorization || "").replace("Bearer ", "");\n  if (!token) return res.status(401).json({ error: "missing token" });\n  const payload = jwt.verify(token, process.env.JWT_SECRET);\n  req.user = await prisma.user.findUnique({ where: { id: payload.sub } });\n  next();\n}',
    'server/lib/jwt.ts':
      'import jwt from "jsonwebtoken";\nexport function signAccess(userId) {\n  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: "7d" });\n}',
    'server/routes/auth.ts':
      'router.post("/login", async (req, res) => {\n  const user = await prisma.user.findUnique({ where: { email: req.body.email } });\n  if (!user || !(await bcrypt.compare(req.body.password, user.hash))) return res.status(401).json({ error: "bad credentials" });\n  return res.json({ token: signAccess(user.id) });\n});',
    'server/routes/tasks.ts':
      'router.use(requireAuth);\nrouter.get("/", async (req, res) => res.json(await listTasks(req.user.id)));\nrouter.post("/", async (req, res) => res.status(201).json(await createTask(req.user.id, req.body)));',
    'prisma/schema.prisma':
      'datasource db { provider = "postgresql" url = env("DATABASE_URL") }\nmodel User { id String @id @default(cuid())\n  email String @unique\n  hash String\n  tasks Task[] }\nmodel Task { id String @id @default(cuid())\n  title String\n  column String @default("todo")\n  ownerId String }',
    'server/services/taskService.ts':
      'export const listTasks = (ownerId) => prisma.task.findMany({ where: { ownerId } });\nexport const createTask = (ownerId, d) => prisma.task.create({ data: { ...d, ownerId } });',
    'docker-compose.yml':
      'services:\n  db:\n    image: postgres:16-alpine\n  api:\n    build: .\n    env_file: .env',
    '.env.example':
      'DATABASE_URL=postgres://user:pass@localhost:5432/taskflow\nJWT_SECRET=change-me',
    '.github/workflows/ci.yml':
      'on: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm ci && npm test',
    'src/api/client.ts':
      'const BASE = import.meta.env.VITE_API_URL;\nexport async function api(path, init = {}) {\n  const token = localStorage.getItem("token");\n  return fetch(BASE + path, { ...init, headers: { authorization: "Bearer " + token } }).then((r) => r.json());\n}'
  }
};