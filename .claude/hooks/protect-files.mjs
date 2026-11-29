// Before an edit: ask for confirmation when the file holds secrets or generated lock data.
let raw = '';
for await (const c of process.stdin) raw += c;
let file = '';
try { file = JSON.parse(raw)?.tool_input?.file_path ?? ''; } catch { process.exit(0); }
const base = file.split('/').pop() ?? '';
const secret = /^\.env/.test(base) && base !== '.env.example';
const lock = ['package-lock.json', 'bun.lock'].includes(base);
const source = /(^|\/)_rota_import\//.test(file);
if (secret || lock || source) {
  const why = secret ? 'в файле лежат ключи и секреты, их нельзя менять и коммитить'
    : lock ? 'это файл версий пакетов, он меняется только установкой пакетов'
    : 'это исходные данные Ritm, они хранятся вне репозитория';
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `${base}: ${why}. Подтвердить правку?` } }));
}
