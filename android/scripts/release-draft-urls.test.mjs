import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = await readFile(new URL('../../.github/workflows/android-release.yml', import.meta.url), 'utf8');
const env = {
  TAG: 'android-v1.0.0',
  RELEASE_TITLE: 'IP Info for Android 1.0.0',
  APK_NAME: 'ip-info-android-v1.0.0.apk',
  CHECKSUM_NAME: 'ip-info-android-v1.0.0.apk.sha256',
  REPOSITORY: 'example/ip-info',
  ASSET_DIR: '/fixture/assets',
  RUNNER_TEMP: '/fixture/temp',
  RELEASE_JSON: '/fixture/release.json',
};
const names = [env.APK_NAME, env.CHECKSUM_NAME, 'android-update.json'];
const sizes = [211, 93, 708];
const url = (name, ref = env.TAG) => 'https://github.com/' + env.REPOSITORY + '/releases/download/' + ref + '/' + name;

function verifier(marker) {
  const blocks = [...workflow.matchAll(/<<'NODE'(?: \|\| return 1)?\n([\s\S]*?)\n +NODE/g)];
  const matching = blocks.filter((block) => block[1].includes(marker));
  assert.equal(matching.length, 1, 'Expected exactly one ' + marker + ' verifier');
  return matching[0][1].replace(/^ +import .+;\n/gm, '');
}
const draftCode = verifier('Draft release tag, title, or state');
const publicCode = verifier('Published Android release is not public');
const shell = workflow.slice(workflow.indexOf('- name: Verify public unauthenticated asset downloads; redraft on failure'));
assert.match(shell, /sha256sum --check/);
assert.match(shell, /cmp -s "\$ASSET_DIR\/\$APK_NAME"/);
assert.match(shell, /gh release edit "\$TAG".*--draft/);

function release(draft) {
  return {
    tag_name: env.TAG,
    name: env.RELEASE_TITLE,
    draft,
    prerelease: false,
    assets: names.map((name, i) => ({
      name,
      size: sizes[i],
      state: 'uploaded',
      browser_download_url: url(name, draft ? 'untagged-fixture' : env.TAG),
    })),
  };
}

async function run(code, metadata) {
  let written = null;
  await runInNewContext('(async () => {\n' + code + '\n})()', {
    process: { env },
    path,
    readFile: async (name) => {
      assert.equal(name, env.RELEASE_JSON);
      return JSON.stringify(metadata);
    },
    stat: async (name) => {
      assert.equal(path.dirname(name), env.ASSET_DIR);
      assert.ok(names.includes(path.basename(name)));
      return { size: sizes[names.indexOf(path.basename(name))] };
    },
    writeFile: async (name, value) => {
      assert.equal(name, path.join(env.RUNNER_TEMP, 'android-public-asset-urls.json'));
      written = JSON.parse(value);
    },
  });
  return written;
}

test('draft accepts opaque GitHub draft URLs but records canonical public URLs', async () => {
  assert.deepEqual(await run(draftCode, release(true)), Object.fromEntries(names.map((name) => [name, url(name)])));
});
test('published release accepts all three canonical uploaded URLs', async () => {
  await run(publicCode, release(false));
});

const malformedDrafts = [
  ['wrong tag', (r) => { r.tag_name = 'android-v1.0.1'; }, /tag, title, or state/],
  ['wrong title', (r) => { r.name = 'Other'; }, /tag, title, or state/],
  ['not a draft', (r) => { r.draft = false; }, /tag, title, or state/],
  ['wrong size', (r) => { r.assets[0].size++; }, /wrong size/],
  ['wrong name', (r) => { r.assets[0].name = 'other.apk'; }, /wrong size/],
  ['not uploaded', (r) => { r.assets[0].state = 'starter'; }, /not uploaded/],
  ['extra asset', (r) => { r.assets.push(r.assets[0]); }, /exactly the three/],
];
const malformedPublic = [
  ['opaque URL', (r) => { r.assets[0].browser_download_url = url(names[0], 'untagged-fixture'); }, /unexpected public download URL/],
  ['wrong origin', (r) => { r.assets[0].browser_download_url = url(names[0]).replace('github.com', 'example.invalid'); }, /unexpected public download URL/],
  ['wrong tag', (r) => { r.tag_name = 'android-v1.0.1'; }, /not public, stable, or tagged/],
  ['missing asset', (r) => { r.assets.pop(); }, /exactly the three/],
  ['duplicate asset', (r) => { r.assets[1] = r.assets[0]; }, /missing, not uploaded/],
  ['not uploaded', (r) => { r.assets[0].state = 'starter'; }, /not uploaded/],
];
for (const [phase, code, cases] of [['draft', draftCode, malformedDrafts], ['published', publicCode, malformedPublic]]) {
  for (const [label, mutate, reason] of cases) {
    test(phase + ' rejects ' + label, async () => {
      const fixture = release(phase === 'draft');
      mutate(fixture);
      await assert.rejects(run(code, fixture), reason);
    });
  }
}
