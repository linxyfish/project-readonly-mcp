import { execFile } from 'node:child_process';
import { mkdir, open, readFile, writeFile, rename, unlink, realpath, mkdtemp, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkVersion, UPDATE_URL } from './version.mjs';

const exec = promisify(execFile);
const defaultRoot = fileURLToPath(new URL('..', import.meta.url));
const validSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
export class UpdateError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

export class ProjectUpdater {
  constructor({ stateDir, reload, exclusive = operation => operation(), root = defaultRoot, repositoryUrl = UPDATE_URL + '.git', checkLatest, install } = {}) {
    this.root = path.resolve(root); this.stateDir = path.resolve(stateDir); this.reload = reload; this.exclusive = exclusive;
    this.repositoryUrl = repositoryUrl; this.checkLatest = checkLatest ?? (current => checkVersion(fetch, current));
    this.install = install ?? (cwd => this.command('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], cwd, 180000));
    this.statusPath = path.join(this.stateDir, 'update-status.json'); this.running = null;
  }
  async command(command, args, cwd = this.root, timeout = 60000) {
    const result = await exec(command, args, { cwd, timeout, maxBuffer: 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_MERGE_AUTOEDIT: 'no' } });
    return result.stdout.trim();
  }
  git(args, cwd = this.root) { return this.command('git', ['-c', 'core.hooksPath=/dev/null', ...args], cwd); }
  async status() {
    try {
      const value = JSON.parse(await readFile(this.statusPath, 'utf8'));
      if (['checking', 'downloading', 'installing', 'applying'].includes(value.phase) && value.hostname === os.hostname() && Number.isSafeInteger(value.pid) && value.pid > 0) {
        try { process.kill(value.pid, 0); }
        catch (error) { if (error.code === 'ESRCH') return { ...value, phase: 'failed', error: '上次更新因服务中断而停止，请检查插件状态后重试。' }; }
      }
      return value;
    }
    catch (error) { if (error.code === 'ENOENT') return { phase: 'idle' }; throw error; }
  }
  async save(phase, extra = {}) {
    this.progress = { ...this.progress, ...extra, phase, updatedAt: new Date().toISOString() };
    const temp = this.statusPath + '.' + process.pid + '.tmp';
    await writeFile(temp, JSON.stringify(this.progress) + '\n', { mode: 0o600 });
    await rename(temp, this.statusPath);
    return this.progress;
  }
  async current() {
    try {
      if (await realpath(await this.git(['rev-parse', '--show-toplevel'])) !== await realpath(this.root)) throw new UpdateError('当前安装不是独立 Git 仓库，无法在线更新。');
      const current = await this.git(['rev-parse', '--verify', 'HEAD^{commit}']);
      if (!validSha(current)) throw new UpdateError('无法读取当前安装版本。');
      return current;
    } catch (error) {
      if (error instanceof UpdateError) throw error;
      throw new UpdateError('无法读取插件 Git 仓库。请确认已安装 Git，并使用包含 .git 的克隆安装。');
    }
  }
  async clean() {
    if (await this.git(['status', '--porcelain', '--untracked-files=all'])) throw new UpdateError('本地有未提交的修改或未跟踪文件，请先保存并提交后再更新。', 409);
  }
  async start() {
    if (typeof this.reload !== 'function') throw new UpdateError('当前宿主不支持插件即时重载，无法在线应用更新。', 503);
    if (this.running) throw new UpdateError('更新正在进行，请稍候。', 409);
    await this.current();
    await mkdir(this.stateDir, { recursive: true, mode: 0o700 });
    const gitDir = await this.git(['rev-parse', '--absolute-git-dir']);
    const lockPath = path.join(gitDir, 'project-readonly-update.lock');
    let lock;
    try { lock = await open(lockPath, 'wx', 0o600); }
    catch (error) {
      if (error.code !== 'EEXIST') throw new UpdateError('无法写入插件目录，请检查安装目录权限。', 500);
      let owner; try { owner = JSON.parse(await readFile(lockPath, 'utf8')); } catch {}
      if (owner?.hostname === os.hostname() && Number.isSafeInteger(owner.pid) && owner.pid > 0) {
        try { process.kill(owner.pid, 0); }
        catch (e) { if (e.code === 'ESRCH') { await unlink(lockPath); return this.start(); } }
      }
      throw new UpdateError('另一个更新正在进行；如上次更新意外中断，请重启 DSH 后重试。', 409);
    }
    try {
      await lock.writeFile(JSON.stringify({ pid: process.pid, hostname: os.hostname() }));
      await lock.close(); lock = null;
      this.progress = {};
      const initial = await this.save('checking', { startedAt: new Date().toISOString(), pid: process.pid, hostname: os.hostname(), error: null, targetCommit: null });
      this.running = this.perform().catch(async error => {
        await this.save('failed', { error: error instanceof UpdateError ? error.message : '更新失败，请检查网络连接、磁盘空间和安装目录权限后重试。' });
      }).finally(async () => { await unlink(lockPath).catch(() => {}); this.running = null; });
      this.running.catch(() => {});
      return initial;
    } catch (error) { await lock?.close(); await unlink(lockPath).catch(() => {}); throw error; }
  }
  async checkSource(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (['.git', 'node_modules'].includes(entry.name)) continue;
      const target = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new UpdateError('新版代码包含符号链接，已停止更新。');
      if (entry.isDirectory()) await this.checkSource(target);
      else if (/\.(mjs|js)$/.test(entry.name)) await this.command(process.execPath, ['--check', target], directory);
    }
  }
  async perform() {
    let stage, backup, original, target;
    let phase = 'checking';
    try {
      original = await this.current(); await this.clean();
      const info = await this.checkLatest(original);
      if (info.status !== 'ok') throw new UpdateError('无法检查最新版本，请检查 GitHub 网络连接后重试。', 502);
      if (!info.updateAvailable) { await this.save('succeeded', { targetCommit: original, currentVersion: original.slice(0, 12), changed: false }); return; }
      target = info.latestCommit;
      if (!validSha(target)) throw new UpdateError('最新版本信息不完整，请重新检查更新。', 502);
      phase = 'downloading'; await this.save(phase, { targetCommit: target });
      await this.git(['fetch', '--no-tags', '--no-recurse-submodules', this.repositoryUrl, target]);
      if (await this.git(['rev-parse', 'FETCH_HEAD^{commit}']) !== target) throw new UpdateError('下载的版本与检查结果不一致，已停止更新。');
      try { await this.git(['merge-base', '--is-ancestor', original, target]); }
      catch { throw new UpdateError('本地与远程提交历史存在分叉，无法自动更新。', 409); }
      stage = await mkdtemp(path.join(path.dirname(this.root), '.project-readonly-update-'));
      await this.git(['worktree', 'add', '--detach', stage, target]);
      const pkg = JSON.parse(await readFile(path.join(stage, 'package.json'), 'utf8'));
      const previous = JSON.parse(await readFile(path.join(this.root, 'package.json'), 'utf8'));
      if (pkg.name !== '@local/project-readonly-mcp') throw new UpdateError('下载的内容不是项目只读共享插件。');
      if (JSON.stringify(pkg.exports) !== JSON.stringify(previous.exports) || JSON.stringify(pkg.dsh) !== JSON.stringify(previous.dsh) || pkg.type !== previous.type) throw new UpdateError('新版变更了插件入口，需要通过插件管理器升级并重启 DSH。');
      await this.checkSource(stage);
      phase = 'installing'; await this.save(phase);
      await this.install(stage);
      await mkdir(path.join(stage, 'node_modules'), { recursive: true });
      await this.checkSource(stage);
      phase = 'applying'; await this.save(phase);
      // Keep file changes, reload, and rollback in one host transaction.
      await this.exclusive(async () => {
        if (await this.current() !== original) throw new UpdateError('下载期间本地版本发生变化，请重新检查更新。', 409);
        await this.clean();
        let applied = false, movedOld = false, movedNew = false;
        try {
          await this.git(['merge', '--ff-only', '--no-edit', target]); applied = true;
          backup = path.join(stage, 'previous-node_modules');
          try { await rename(path.join(this.root, 'node_modules'), backup); movedOld = true; }
          catch (error) { if (error.code !== 'ENOENT') throw error; }
          await rename(path.join(stage, 'node_modules'), path.join(this.root, 'node_modules')); movedNew = true;
          await this.reload();
        } catch (error) {
          if (!applied) throw error;
          try {
            if (await this.current() !== target) throw new Error('HEAD_CHANGED');
            await this.clean();
            await this.git(['reset', '--hard', original]);
            if (movedNew) await rename(path.join(this.root, 'node_modules'), path.join(stage, 'failed-node_modules'));
            if (movedOld) await rename(backup, path.join(this.root, 'node_modules'));
            await this.reload();
          } catch {
            stage = null; // Retain the backup for manual recovery.
            throw new UpdateError('新版应用失败，自动恢复未完成。请检查插件目录并重新启用插件；旧依赖保留在安装目录旁的更新暂存目录中。', 500);
          }
          throw new UpdateError('新版应用失败，已恢复原版本。请稍后重试。', 500);
        }
      });
      await this.save('succeeded', { currentVersion: target.slice(0, 12), changed: true });
    } catch (error) {
      if (error instanceof UpdateError) throw error;
      throw new UpdateError(phase === 'installing' ? '依赖下载或安装失败，原版本继续运行。请检查 npm 网络连接和磁盘空间。' : phase === 'downloading' ? '新版下载或代码校验失败，原版本继续运行。请检查 GitHub 网络连接。' : '无法准备更新，请检查 Git 安装、目录权限和磁盘空间。', 500);
    } finally {
      if (stage && path.dirname(stage) === path.dirname(this.root) && path.basename(stage).startsWith('.project-readonly-update-')) {
        await this.git(['worktree', 'remove', '--force', stage]).catch(() => {});
        await rm(stage, { recursive: true, force: true }).catch(() => {});
        await this.git(['worktree', 'prune']).catch(() => {});
      }
    }
  }
}
