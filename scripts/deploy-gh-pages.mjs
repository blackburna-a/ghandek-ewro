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

try {
  fs.mkdirSync(tmpDir, { recursive: true });

  const runGit = (cmd, cwd = tmpDir) => execSync(cmd, { cwd, stdio: 'inherit' });
  const gitFlags = '-c pack.threads=1 -c core.compression=0 -c pack.compression=0';

  let clonedExisting = false;
  try {
    runGit(`git clone --depth 1 --branch gh-pages --single-branch "${remoteUrl}" "${tmpDir}"`, rootDir);
    clonedExisting = true;
  } catch {
    clonedExisting = false;
  }

  if (clonedExisting) {
    for (const entry of fs.readdirSync(tmpDir)) {
      if (entry === '.git') continue;
      fs.rmSync(path.join(tmpDir, entry), { recursive: true, force: true });
    }
  } else {
    runGit('git init');
    runGit('git checkout -B gh-pages');
    runGit(`git remote add origin "${remoteUrl}"`);
  }

  fs.cpSync(distDir, tmpDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, '.nojekyll'), '');

  runGit('git add -A');
  const dirty = execSync('git status --porcelain', { cwd: tmpDir, encoding: 'utf8' }).trim();
  if (!dirty) {
    console.log('gh-pages is already up to date.');
  } else {
    runGit(`git ${gitFlags} commit -m "Deploy dist to gh-pages"`);
    runGit(`git ${gitFlags} push ${clonedExisting ? 'origin gh-pages' : '-f origin gh-pages'}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
