import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildReleaseNotes,
  parseArgs,
  parseLatestYml,
  sha512Base64,
  validateArtifacts
} from '../scripts/release.mjs';

const PRODUCT = 'FreeTiktokTTS';
const VERSION = '1.4.1';

function tempDist() {
  return mkdtempSync(path.join(os.tmpdir(), 'freetiktoktts-release-test-'));
}

function sha512(buffer) {
  return createHash('sha512').update(buffer).digest('base64');
}

function writeLatest(dir, { version = VERSION, url, hash, size }) {
  writeFileSync(path.join(dir, 'latest.yml'), [
    `version: ${version}`,
    'files:',
    `  - url: ${url}`,
    `    sha512: ${hash}`,
    `    size: ${size}`,
    `path: ${url}`,
    `sha512: ${hash}`,
    "releaseDate: '2026-12-01T00:00:00.000Z'",
    ''
  ].join('\n'), 'utf8');
}

function writeArtifacts(dir, { version = VERSION, blockmap = true } = {}) {
  const exeName = `${PRODUCT}-Setup-${version}.exe`;
  const exePath = path.join(dir, exeName);
  const bytes = Buffer.from(`installer-${version}`);
  writeFileSync(exePath, bytes);
  if (blockmap) writeFileSync(`${exePath}.blockmap`, 'blockmap-bytes');
  writeLatest(dir, {
    version,
    url: exeName,
    hash: sha512(bytes),
    size: statSync(exePath).size
  });
  return { exeName, exePath, bytes };
}

test('parseLatestYml: surum, dosya adi, sha512 ve boyut okunur', () => {
  const text = [
    'version: 1.4.1',
    'files:',
    '  - url: FreeTiktokTTS-Setup-1.4.1.exe',
    '    sha512: abc123',
    '    size: 232525496',
    'path: FreeTiktokTTS-Setup-1.4.1.exe',
    'sha512: abc123',
    "releaseDate: '2026-12-01T00:00:00.000Z'",
    ''
  ].join('\n');
  assert.deepEqual(parseLatestYml(text), {
    version: '1.4.1',
    url: 'FreeTiktokTTS-Setup-1.4.1.exe',
    sha512: 'abc123',
    size: 232525496
  });
});

test('buildReleaseNotes: TR ve EN basliklari altinda maddeleri yazar', () => {
  const notes = buildReleaseNotes('1.4.1', {
    tr: ['Etiketler okunmuyor'],
    en: ['Mentions are not read']
  });
  assert.match(notes, /^# v1\.4\.1/m);
  assert.match(notes, /## Türkçe\n- Etiketler okunmuyor/);
  assert.match(notes, /## English\n- Mentions are not read/);
});

test('parseArgs: varsayilanlar ve secenekler', () => {
  assert.deepEqual(parseArgs([]), {
    dryRun: false,
    skipTests: false,
    skipBuild: false,
    push: true,
    desktop: true,
    notes: null,
    help: false
  });
  const flags = parseArgs(['--dry-run', '--skip-tests', '--skip-build', '--no-push', '--no-desktop', '--notes', 'notes.md']);
  assert.equal(flags.dryRun, true);
  assert.equal(flags.skipTests, true);
  assert.equal(flags.skipBuild, true);
  assert.equal(flags.push, false);
  assert.equal(flags.desktop, false);
  assert.equal(flags.notes, 'notes.md');
  assert.equal(parseArgs(['--help']).help, true);
  assert.throws(() => parseArgs(['--bilinmeyen']), /Bilinmeyen arguman/);
  assert.throws(() => parseArgs(['--notes']), /dosya yolu gerekli/);
});

test('sha512Base64: dosyanin base64 SHA-512 ozetini verir', async () => {
  const dir = tempDist();
  try {
    const file = path.join(dir, 'ornek.bin');
    const bytes = Buffer.from('merhaba dunya');
    writeFileSync(file, bytes);
    assert.equal(await sha512Base64(file), sha512(bytes));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: installer, latest.yml ve blockmap tutarliysa gecer', async () => {
  const dir = tempDist();
  try {
    const { exePath } = writeArtifacts(dir);
    const result = await validateArtifacts({ distDir: dir, version: VERSION });
    assert.equal(result.exePath, exePath);
    assert.equal(result.blockmapPath, `${exePath}.blockmap`);
    assert.equal(result.meta.version, VERSION);
    assert.equal(result.meta.url, `${PRODUCT}-Setup-${VERSION}.exe`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: latest.yml yoksa yayina izin vermez', async () => {
  const dir = tempDist();
  try {
    const { exePath } = writeArtifacts(dir);
    rmSync(path.join(dir, 'latest.yml'));
    await assert.rejects(
      validateArtifacts({ distDir: dir, version: VERSION }),
      /latest\.yml yok/
    );
    assert.ok(exePath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: blockmap yoksa yayina izin vermez', async () => {
  const dir = tempDist();
  try {
    const { exePath } = writeArtifacts(dir, { blockmap: false });
    await assert.rejects(
      validateArtifacts({ distDir: dir, version: VERSION }),
      /blockmap yok/
    );
    assert.ok(exePath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: surum uyusmazsa yayina izin vermez', async () => {
  const dir = tempDist();
  try {
    const { bytes } = writeArtifacts(dir);
    const exeName = `${PRODUCT}-Setup-${VERSION}.exe`;
    writeLatest(dir, {
      version: '1.4.0',
      url: exeName,
      hash: sha512(bytes),
      size: bytes.length
    });
    await assert.rejects(
      validateArtifacts({ distDir: dir, version: VERSION }),
      /latest\.yml surumu "1\.4\.0", beklenen "1\.4\.1"/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: SHA-512 uyusmazsa yayina izin vermez', async () => {
  const dir = tempDist();
  try {
    const { bytes, exeName } = writeArtifacts(dir);
    writeLatest(dir, {
      url: exeName,
      hash: sha512(Buffer.concat([bytes, Buffer.from('bozuk')])),
      size: bytes.length
    });
    await assert.rejects(
      validateArtifacts({ distDir: dir, version: VERSION }),
      /sha512 installer ile uyusmuyor/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateArtifacts: installer yoksa yayina izin vermez', async () => {
  const dir = tempDist();
  try {
    const exeName = `${PRODUCT}-Setup-${VERSION}.exe`;
    writeLatest(dir, { url: exeName, hash: 'abc', size: 1 });
    await assert.rejects(
      validateArtifacts({ distDir: dir, version: VERSION }),
      /installer yok/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
