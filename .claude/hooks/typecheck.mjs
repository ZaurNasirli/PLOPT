// After an edit of a .ts/.tsx file: run the type check and show only the errors (silent when all is fine).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
let raw = '';
for await (const c of process.stdin) raw += c;
let file = '';
try { file = JSON.parse(raw)?.tool_input?.file_path ?? ''; } catch { process.exit(0); }
if (!/\.(ts|tsx)$/.test(file) || /node_modules|\.oil-ui|graphify-out/.test(file)) process.exit(0);
if (!existsSync('node_modules/typescript')) process.exit(0); // dependencies not installed: nothing to check
try {
  execSync('npx tsc --noEmit --incremental --tsBuildInfoFile node_modules/.cache/claude-typecheck.tsbuildinfo -p .', { stdio: 'pipe', timeout: 90000 });
} catch (e) {
  const out = String(e.stdout || e.stderr || e.message).split('\n').filter(Boolean).slice(0, 15).join('\n');
  process.stderr.write(`Ошибки типов после правки ${file}:\n${out}\n`);
  process.exit(2); // shown to Claude so it fixes them
}
