import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const procs = [
  {
    label: '[API]',
    args: ['--workspace=@lms/api', 'run', 'start:dev'],
  },
  {
    label: '[WEB]',
    args: ['--workspace=@lms/web', 'run', 'dev'],
    extraEnv: {
      NEXT_PUBLIC_API_URL:
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
    },
  },
];

const children = [];
let shuttingDown = false;

function prefixStream(stream, label, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${label} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${label} ${buffer}\n`);
    }
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed && child.pid != null) {
      if (process.platform === 'win32') {
        spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        });
      } else {
        child.kill('SIGTERM');
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 300).unref();
}

for (const proc of procs) {
  const child = spawn(npmBin, proc.args, {
    cwd: rootDir,
    env: { ...process.env, ...(proc.extraEnv ?? {}) },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });
  children.push(child);
  prefixStream(child.stdout, proc.label, process.stdout);
  prefixStream(child.stderr, proc.label, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${proc.label} exited with code ${code ?? 1}`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
