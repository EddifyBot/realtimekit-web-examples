// Fails if the production bundle embeds the RealtimeKit REST API (it must stay server-side).
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(import.meta.dirname, '../dist');
const forbidden = [/api\.cloudflare\.com/, /\/realtime\/kit\//, /RTK_TOKEN_PATH/];
const files = fs.readdirSync(dist, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
if (files.length === 0) throw new Error(`no build output in ${dist}; run pnpm build first`);

const hits = files.flatMap((e) => {
  const file = path.join(e.parentPath, e.name);
  const text = fs.readFileSync(file, 'utf8');
  return forbidden.filter((re) => re.test(text)).map((re) => `${path.relative(dist, file)}: ${re}`);
});
if (hits.length) {
  console.error(`RealtimeKit API reference found in dist:\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`check-bundle: ${files.length} files scanned, no RealtimeKit API URL`);
