#!/usr/bin/env node
/**
 * Surum yayinlama araci.
 *
 *   npm run release -- [--dry-run] [--skip-tests] [--skip-build]
 *                       [--no-push] [--no-desktop] [--notes <dosya>]
 *
 * Neden var: electron-updater'in calismasi icin GitHub release'ine yalnizca
 * installer degil, latest.yml (ve varsa .blockmap) da yuklenmelidir. Eksik
 * latest.yml yuzunden uygulama "Guncelleme kontrol edilemedi (cevrimdisi
 * olabilir)" hatasi verir. Bu script latest.yml'in surumunu, installer adini
 * ve SHA-512'sini dogrulamadan yayin yapmaz; yukleme sonrasi release
 * dosyalarini tekrar kontrol eder.
 *
 * Onkosullar:
 *   - Temiz calisma agaci (once commit)
 *   - package.json surumu = changelog'un en ust girdisi
 *   - main dali
 *   - gh ile giris (gh auth login)
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHANGELOG } from '../src/shared/changelog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PRODUCT = 'FreeTiktokTTS';

const log = (message) => console.log(`[release] ${message}`);

/* ------------------------------ yardimcilar ------------------------------ */

function run(file, args, { capture = false, allowFail = false } = {}) {
  const result = spawnSync(file, args, {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    stdio: capture ? 'pipe' : 'inherit'
  });
  if (result.error) throw result.error;
  if (!allowFail && result.status !== 0) {
    const detail = capture ? `\n${(result.stderr || '').trim()}` : '';
    throw new Error(`${file} ${args.join(' ')} basarisiz (cikis ${result.status})${detail}`);
  }
  return result;
}

function runShell(command) {
  const result = spawnSync(command, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
    windowsHide: true
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`"${command}" basarisiz (cikis ${result.status})`);
}

const git = (args, opts) => run('git', args, opts);
const gh = (args, opts) => run('gh', args, opts);
const capture = (file, args) => run(file, args, { capture: true, allowFail: true });

function ensureCleanTree() {
  const status = capture('git', ['status', '--porcelain']).stdout.trim();
  if (status) {
    throw new Error(`Calisma agaci temiz degil; once degisiklikleri commit edin:\n${status}`);
  }
}

function currentBranch() {
  const branch = capture('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
  if (branch !== 'main') throw new Error(`Yayin main dalindan yapilmali (su an: ${branch}).`);
  return branch;
}

function ensureGh() {
  const result = capture('gh', ['auth', 'status']);
  if (result.status !== 0) {
    throw new Error(`gh girisli degil; once "gh auth login" calistirin.\n${(result.stderr || '').trim()}`);
  }
}

function headHash() {
  return capture('git', ['rev-parse', 'HEAD']).stdout.trim();
}

function localTagCommit(tag) {
  const result = capture('git', ['rev-list', '-n', '1', `refs/tags/${tag}`]);
  return result.status === 0 ? result.stdout.trim() : null;
}

function remoteTagCommit(tag) {
  // Annotated tag: peeled ref commit'i verir; lightweight tag icin duz ref.
  for (const ref of [`refs/tags/${tag}^{}`, `refs/tags/${tag}`]) {
    const result = capture('git', ['ls-remote', '--tags', 'origin', ref]);
    if (result.status !== 0) {
      throw new Error(`git ls-remote basarisiz: ${(result.stderr || '').trim()}`);
    }
    const line = result.stdout.split(/\r?\n/).find(Boolean);
    if (line) return line.split(/\s+/)[0];
  }
  return null;
}

function ensureTagSafe(tag, head) {
  const local = localTagCommit(tag);
  if (local && local !== head) {
    throw new Error(`${tag} etiketi HEAD ile ayni commit'te degil; once surumu artirin veya etiketi duzeltin.`);
  }
  const remote = remoteTagCommit(tag);
  if (remote && remote !== head) {
    throw new Error(`${tag} etiketi GitHub'da HEAD ile ayni commit'te degil; yayin durduruldu.`);
  }
  return { local: Boolean(local), remote: Boolean(remote) };
}

function releaseExists(tag) {
  const result = capture('gh', ['release', 'view', tag, '--json', 'tagName']);
  if (result.status === 0) return true;
  const message = `${result.stderr}\n${result.stdout}`;
  if (/release not found|not found/i.test(message)) return false;
  throw new Error(`gh release view basarisiz: ${message.trim()}`);
}

function verifyReleaseAssets(tag, expected) {
  const result = capture('gh', ['release', 'view', tag, '--json', 'assets']);
  if (result.status !== 0) {
    throw new Error(`Release dogrulanamadi: ${(result.stderr || '').trim()}`);
  }
  let assets = [];
  try {
    assets = JSON.parse(result.stdout).assets ?? [];
  } catch {
    throw new Error('gh release view ciktisi okunamadi.');
  }
  const uploaded = new Set(assets.map((asset) => asset.name));
  const missing = expected.filter((name) => !uploaded.has(name));
  if (missing.length) {
    throw new Error(`Release'te eksik dosya(lar): ${missing.join(', ')}`);
  }
  log(`Release dosyalari dogrulandi: ${expected.join(', ')}`);
}

function copyToDesktop(exePath) {
  const desktop = path.join(os.homedir(), 'Desktop');
  if (!existsSync(desktop)) {
    log('Masaustu klasoru bulunamadi; kopyalama atlandi.');
    return;
  }
  const target = path.join(desktop, path.basename(exePath));
  copyFileSync(exePath, target);
  log(`Installer masaustune kopyalandi: ${target}`);
}

/* ------------------------------ dogrulama ------------------------------- */

/** electron-builder'in latest.yml ciktisini basitce ayristirir. */
export function parseLatestYml(text) {
  const version = text.match(/^version:\s*['"]?([^'"\r\n]+)['"]?\s*$/m)?.[1]?.trim() ?? '';
  const url = text.match(/^\s*-\s*url:\s*['"]?([^'"\r\n]+)['"]?\s*$/m)?.[1]?.trim() ?? '';
  const sha512 = text.match(/^sha512:\s*['"]?([^'"\r\n]+)['"]?\s*$/m)?.[1]?.trim()
    ?? text.match(/^\s+sha512:\s*['"]?([^'"\r\n]+)['"]?\s*$/m)?.[1]?.trim()
    ?? '';
  const size = Number(text.match(/^\s+size:\s*(\d+)\s*$/m)?.[1] ?? 0);
  return { version, url, sha512, size };
}

export function sha512Base64(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha512');
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('base64')))
      .on('error', reject);
  });
}

/**
 * Installer + latest.yml tutarliligini kontrol eder. Herhangi bir uyusmazlik
 * yayin baslamadan once hata olarak firlatilir.
 */
export async function validateArtifacts({ distDir = DIST, version, product = PRODUCT } = {}) {
  const exeName = `${product}-Setup-${version}.exe`;
  const exePath = path.join(distDir, exeName);
  const latestPath = path.join(distDir, 'latest.yml');
  const blockmapPath = `${exePath}.blockmap`;
  const problems = [];

  if (!existsSync(exePath)) problems.push(`installer yok: ${exePath}`);
  if (!existsSync(latestPath)) problems.push(`latest.yml yok: ${latestPath}`);
  if (!existsSync(blockmapPath)) problems.push(`blockmap yok: ${blockmapPath}`);
  if (problems.length) throw new Error(problems.join('\n'));

  const meta = parseLatestYml(readFileSync(latestPath, 'utf8'));
  if (meta.version !== version) {
    problems.push(`latest.yml surumu "${meta.version}", beklenen "${version}"`);
  }
  if (meta.url !== exeName) {
    problems.push(`latest.yml installer adi "${meta.url}", beklenen "${exeName}"`);
  }
  const size = statSync(exePath).size;
  if (meta.size && meta.size !== size) {
    problems.push(`latest.yml boyutu ${meta.size}, dosya ${size}`);
  }
  const hash = await sha512Base64(exePath);
  if (meta.sha512 !== hash) {
    problems.push('latest.yml sha512 installer ile uyusmuyor');
  }
  if (problems.length) throw new Error(problems.join('\n'));

  return {
    exePath,
    latestPath,
    blockmapPath,
    meta
  };
}

export function buildReleaseNotes(version, entry) {
  const lines = [`# v${version}`, ''];
  if (entry?.tr?.length) lines.push('## Türkçe', ...entry.tr.map((item) => `- ${item}`), '');
  if (entry?.en?.length) lines.push('## English', ...entry.en.map((item) => `- ${item}`), '');
  return `${lines.join('\n').trim()}\n`;
}

/* --------------------------------- CLI ---------------------------------- */

export function parseArgs(argv) {
  const flags = {
    dryRun: false,
    skipTests: false,
    skipBuild: false,
    push: true,
    desktop: true,
    notes: null,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--skip-tests') flags.skipTests = true;
    else if (arg === '--skip-build') flags.skipBuild = true;
    else if (arg === '--no-push') flags.push = false;
    else if (arg === '--no-desktop') flags.desktop = false;
    else if (arg === '--notes') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--notes icin dosya yolu gerekli');
      flags.notes = value;
      i += 1;
    } else if (arg === '--help' || arg === '-h') flags.help = true;
    else throw new Error(`Bilinmeyen arguman: ${arg}`);
  }
  return flags;
}

function printHelp() {
  console.log(`Kullanim: npm run release -- [secenekler]

  --dry-run       Test + build + dogrulama yapar; etiket/yayin/kopyalama yapmaz
  --skip-tests    npm test adimini atlar
  --skip-build    npm run dist adimini atlar (dist hazir olmali)
  --no-push       git push yapmaz (etiket GitHub'da varsa kullanilabilir)
  --no-desktop    Installer'i masaustune kopyalamaz
  --notes <file>  Changelog yerine ozel release notu dosyasi kullanir
  --help, -h      Bu yardimi gosterir`);
}

/* --------------------------------- main --------------------------------- */

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }

  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = String(pkg.version);
  const tag = `v${version}`;
  const entry = CHANGELOG[0];
  if (!entry || entry.version !== version) {
    throw new Error(`Changelog'un en ust surumu package.json (${version}) ile eslesmiyor.`);
  }

  log(`Surum ${version} (${tag})`);

  ensureCleanTree();
  const branch = currentBranch();
  ensureGh();
  const head = headHash();

  if (flags.skipTests) log('npm test atlandi (--skip-tests).');
  else runShell('npm test');

  if (flags.skipBuild) log('npm run dist atlandi (--skip-build).');
  else runShell('npm run dist');

  const artifacts = await validateArtifacts({ version });
  log('Installer, latest.yml ve SHA-512 dogrulandi.');

  const tagState = ensureTagSafe(tag, head);
  const customNotes = flags.notes ? path.resolve(ROOT, flags.notes) : null;
  if (customNotes && !existsSync(customNotes)) {
    throw new Error(`Not dosyasi bulunamadi: ${customNotes}`);
  }

  const assets = [artifacts.exePath, artifacts.latestPath];
  if (artifacts.blockmapPath) assets.push(artifacts.blockmapPath);
  const expected = assets.map((asset) => path.basename(asset));

  if (flags.dryRun) {
    log('DRY RUN: etiket, push, GitHub release ve masaustu kopyalama atlandi.');
    log(`Yayinlanacak dosyalar: ${expected.join(', ')}`);
    return;
  }

  if (!flags.push && !tagState.remote) {
    throw new Error('Etiket henuz GitHub\'da yok; --no-push ile yayin yapilamaz.');
  }

  if (!tagState.local) {
    git(['tag', '-a', tag, '-m', `${PRODUCT} ${tag}`]);
    log(`Etiket olusturuldu: ${tag}`);
  }
  if (flags.push) {
    git(['push', 'origin', branch]);
    if (!tagState.remote) git(['push', 'origin', tag]);
  }

  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'freetiktoktts-release-'));
  const notesPath = customNotes ?? path.join(tempDir, 'notes.md');
  if (!customNotes) writeFileSync(notesPath, buildReleaseNotes(version, entry), 'utf8');

  try {
    if (releaseExists(tag)) {
      log(`Release ${tag} zaten var; dosyalar guncelleniyor.`);
      gh(['release', 'upload', tag, ...assets, '--clobber']);
      gh(['release', 'edit', tag, '--notes-file', notesPath]);
    } else {
      gh([
        'release', 'create', tag, ...assets,
        '--title', `${PRODUCT} ${tag}`,
        '--notes-file', notesPath,
        '--latest'
      ]);
      log(`Release olusturuldu: ${tag}`);
    }
    verifyReleaseAssets(tag, expected);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  if (flags.desktop) copyToDesktop(artifacts.exePath);

  const slug = String(pkg.repository?.url ?? pkg.homepage ?? '')
    .replace(/^https:\/\/github\.com\//, '')
    .replace(/\.git$/, '');
  log(`Tamam${slug ? `: https://github.com/${slug}/releases/tag/${tag}` : `: ${tag}`}`);
}

const isMain = process.argv[1]
  && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  main().catch((error) => {
    console.error(`\n[release] HATA: ${error.message}`);
    process.exitCode = 1;
  });
}
