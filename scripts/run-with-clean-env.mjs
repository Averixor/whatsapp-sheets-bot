#!/usr/bin/env node
/**
 * Запуск без автоматичного підключення відладчика Cursor / VS Code.
 *
 *   node scripts/run-with-clean-env.mjs <script.mjs> [args...]
 *   node scripts/run-with-clean-env.mjs -- <command> [args...]
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const excludedKeys = new Set([
  'node_options',
  'vscode_inspector_options',
  'vscode_node_options',
  'npm_config_script_shell',
  'npm_config_devdir',
]);

export function runWithCleanEnv(command, args) {
  // У Windows регістр назв змінних оточення може відрізнятися.
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (excludedKeys.has(key.toLowerCase())) delete env[key];
  }

  // Запускаємо npm і npx як скрипти Node без командних файлів Windows.
  if (process.platform === 'win32' && /^(npm|npx)(?:\.cmd)?$/i.test(command)) {
    const cli = command.slice(0, 3).toLowerCase() + '-cli.js';
    const bin = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin');
    args = [path.join(bin, cli), ...args];
    command = 'node';
  }

  const child = spawn(command === 'node' ? process.execPath : command, args, {
    stdio: 'inherit',
    env,
    shell: false,
  });

  child.on('error', (err) => {
    console.error(`[run-with-clean-env] ${err.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 1);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.length || (args[0] === '--' && !args[1])) {
    console.error(
      'Usage:\n' +
        '  node scripts/run-with-clean-env.mjs <script.mjs> [args...]\n' +
        '  node scripts/run-with-clean-env.mjs -- <command> [args...]',
    );
    process.exit(2);
  }
  if (args[0] === '--') runWithCleanEnv(args[1], args.slice(2));
  else runWithCleanEnv('node', args);
}
