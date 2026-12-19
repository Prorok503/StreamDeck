'use strict';
const fs = require('node:fs');
const path = require('node:path');

const PRIVATE = /token|secret|authorization|cookie|password|code_verifier|refresh_token|access_token|client_secret/i;
function redact(value, key = '') {
  if (PRIVATE.test(key)) return '[redacted]';
  if (value instanceof Error) return { name: value.name, message: redact(value.message), status: value.status };
  if (Array.isArray(value)) return value.map(item => redact(item));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redact(v, k);
    return out;
  }
  if (typeof value === 'string') return value.replace(/(Bearer|OAuth)\s+[^\s]+/gi, '$1 [redacted]');
  return value;
}

function createLogger({ getDir, notify } = {}) {
  const memory = [];
  const directory = () => path.resolve(String(getDir?.() || path.join(process.cwd(), 'logs')));
  const file = () => path.join(directory(), 'technical.log.jsonl');
  function write(level, message, data) {
    const entry = { at: new Date().toISOString(), level, message: String(message || ''), data: redact(data || {}) };
    memory.push(entry);
    if (memory.length > 500) memory.shift();
    try {
      fs.mkdirSync(directory(), { recursive: true });
      fs.appendFileSync(file(), JSON.stringify(entry) + '\n', 'utf8');
    } catch (error) {
      if (level !== 'error') memory.push({ at: new Date().toISOString(), level: 'error', message: 'Не удалось записать технический лог', data: redact({ error }) });
    }
    try { notify?.(entry); } catch {}
    return entry;
  }
  function tail(limit = 200) {
    try {
      const rows = fs.readFileSync(file(), 'utf8').split(/\r?\n/).filter(Boolean).slice(-Math.max(1, Math.min(Number(limit) || 200, 500)));
      return rows.map(row => { try { return JSON.parse(row); } catch { return { at: '', level: 'error', message: row, data: {} }; } });
    } catch { return memory.slice(-Math.max(1, Math.min(Number(limit) || 200, 500))); }
  }
  function clear() { try { fs.rmSync(file(), { force: true }); } catch {} memory.length = 0; }
  return { debug: (m, d) => write('debug', m, d), info: (m, d) => write('info', m, d), warn: (m, d) => write('warn', m, d), error: (m, d) => write('error', m, d), tail, clear, directory, file, redact };
}
module.exports = { createLogger, redact };
