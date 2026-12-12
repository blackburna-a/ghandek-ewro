import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const indexHtml = path.join(distDir, 'index.html');
const cnameFile = path.join(distDir, 'CNAME');

if (!fs.existsSync(indexHtml)) {
  throw new Error(`Missing built entry file: ${indexHtml}. Run "npm run build" first.`);
}
if (!fs.existsSync(cnameFile)) {
  throw new Error(`Missing built CNAME file: ${cnameFile}. Check public/CNAME.`);
}

const remoteUrl = execSync('git remote get-url origin', { cwd: rootDir, encoding: 'utf8' }).trim();
if (!remoteUrl) {
  throw new Error('Could not determine git remote "origin" URL.');
}

const tmpDir = path.join(os.tmpdir(), `ghandek-ewro-pages-${Date.now()}`);
const bundledGitSsh = 'C:/Program Files/Git/usr/bin/ssh.exe';
const gitEnv = {
  ...process.env,
  ...(process.platform === 'win32' && !process.env.GIT_SSH_COMMAND && fs.existsSync(bundledGitSsh)
    ? { GIT_SSH_COMMAND: `"${bundledGitSsh}"` }
    : {}),
};

try {
  fs.mkdirSync(tmpDir, { recursive: true });

  const runGit = (cmd, cwd = tmpDir) => execSync(cmd, { cwd, env: gitEnv, stdio: 'inherit' });
  const gitFlags = '-c pack.threads=1 -c core.compression=0 -c pack.compression=0';

  runGit('git init');
  runGit('git checkout -B gh-pages');
  runGit(`git remote add origin "${remoteUrl}"`);

  fs.cpSync(distDir, tmpDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, '.nojekyll'), '');

  runGit('git add -A');
  runGit(`git ${gitFlags} commit -m "Deploy dist to gh-pages"`);
  runGit(`git ${gitFlags} push -f origin gh-pages`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
