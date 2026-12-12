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

const gitDir = execSync('git rev-parse --absolute-git-dir', {
  cwd: rootDir,
  encoding: 'utf8',
}).trim();
const tmpDir = path.join(os.tmpdir(), `ghandek-ewro-pages-${Date.now()}`);
const stageDir = path.join(tmpDir, 'site');
const tmpIndex = path.join(tmpDir, 'index');
const bundledGitSsh = 'C:/Program Files/Git/usr/bin/ssh.exe';
const gitEnv = {
  ...process.env,
  GIT_DIR: gitDir,
  GIT_WORK_TREE: stageDir,
  GIT_INDEX_FILE: tmpIndex,
  ...(process.platform === 'win32' && !process.env.GIT_SSH_COMMAND && fs.existsSync(bundledGitSsh)
    ? { GIT_SSH_COMMAND: `"${bundledGitSsh}"` }
    : {}),
};

try {
  fs.mkdirSync(stageDir, { recursive: true });
  fs.cpSync(distDir, stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, '.nojekyll'), '');

  const gitFlags = '-c pack.threads=1 -c core.compression=0 -c pack.compression=0';

  execSync(`git ${gitFlags} -c core.autocrlf=false add -f -A`, {
    cwd: stageDir,
    env: gitEnv,
    stdio: 'inherit',
  });
  const treeSha = execSync(`git ${gitFlags} write-tree`, {
    cwd: stageDir,
    env: gitEnv,
    encoding: 'utf8',
  }).trim();
  const commitSha = execSync(`git ${gitFlags} commit-tree ${treeSha} -m "Deploy dist to gh-pages"`, {
    cwd: stageDir,
    env: gitEnv,
    encoding: 'utf8',
  }).trim();
  execSync(`git ${gitFlags} push -f origin ${commitSha}:refs/heads/gh-pages`, {
    cwd: stageDir,
    env: gitEnv,
    stdio: 'inherit',
  });
  console.log(`Deployed ${commitSha} to gh-pages.`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
