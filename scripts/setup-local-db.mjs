import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const server = fileURLToPath(new URL('../server/', import.meta.url));
const requireServer = createRequire(new URL('../server/package.json', import.meta.url));
const { parse } = requireServer('dotenv');
const envPath = new URL('../server/.env', import.meta.url);
let source;
try { source = readFileSync(envPath, 'utf8'); }
catch { console.error('Create server/.env from server/.env.example first.'); process.exit(1); }
const env = parse(source);
if (env.DATABASE_URL && (!env.DATABASE_URL.startsWith('postgresql://handyman:') || !env.DATABASE_URL.includes('@localhost:5433/handyman'))) {
  console.error('DATABASE_URL is already configured. This helper will not replace an existing database connection.');
  process.exit(1);
}
const docker = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { cwd: root, stdio: 'ignore', windowsHide: true });
if (docker.status !== 0) {
  console.error('Start Docker Desktop and wait until its engine is running, then retry npm run db:local.');
  process.exit(1);
}
const password = env.POSTGRES_PASSWORD || randomBytes(32).toString('hex');
const databaseUrl = `postgresql://handyman:${encodeURIComponent(password)}@localhost:5433/handyman?schema=public`;
for (const [key, value] of Object.entries({ POSTGRES_PASSWORD: password, DATABASE_URL: databaseUrl })) {
  const line = `${key}=${JSON.stringify(value)}`;
  const pattern = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  source = pattern.test(source) ? source.replace(pattern, () => line) : `${source.trimEnd()}\n${line}\n`;
}
writeFileSync(envPath, source, 'utf8');
console.log('Local database settings saved privately to server/.env.');
const compose = spawnSync('docker', ['compose', '--env-file', 'server/.env', 'up', '-d', '--wait', 'postgres'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (compose.status !== 0) process.exit(1);
const prismaCli = requireServer.resolve('prisma/build/index.js');
for (const args of [['generate'], ['migrate', 'deploy']]) {
  const result = spawnSync(process.execPath, [prismaCli, ...args], { cwd: server, stdio: 'inherit', windowsHide: true });
  if (result.status !== 0) process.exit(1);
}
console.log('Local PostgreSQL is ready. Run npm run dev to start the app.');
