'use strict';

// Windows x64, Node 18+, .NET Framework's bundled compiler. No npm packages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const { parseArgs } = require('node:util');
const icon = require('./icon.cjs');

const { values } = parseArgs({
  options: { html: { type: 'string' }, sdk: { type: 'string' }, out: { type: 'string' } }
});
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const html = path.resolve(values.html || path.join(dist, 'CivilPlan.html'));
const sdk = path.resolve(values.sdk || path.join(root, 'webview2.nupkg'));
// https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2365.46
const expected = 'JTguDuhy2e2m/J+U0taLWyoqtCmkuXZr8GFhlzsVKO45BSqCilojiydeIVDQBWfXD3A+iGwrxb/MqhABfhQyuw==';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const run = (exe, args, cwd) => cp.execFileSync(exe, args, {
  cwd, windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 90000
});
function write(file, bytes) {
  fs.writeFileSync(file, bytes, { flag: 'wx' });
  assert(fs.readFileSync(file).equals(Buffer.from(bytes)), '写入校验失败 ' + file);
}
assert(process.platform === 'win32' && process.arch === 'x64', '请在 Windows 上使用 64 位 Node.js');
assert.equal(crypto.createHash('sha512').update(fs.readFileSync(sdk)).digest('base64'),
  expected, 'WebView2 SDK 校验失败，请使用 Microsoft.Web.WebView2 1.0.2365.46');
const page = fs.readFileSync(html);
assert(/<html\b/i.test(new TextDecoder('utf-8', { fatal: true }).decode(page)), '需要完整的 UTF-8 HTML 文件');
const tar = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
if (!values.out) fs.mkdirSync(dist, { recursive: true });
const out = values.out ? path.resolve(values.out) : fs.mkdtempSync(path.join(dist, 'CivilPlan-win-x64-'));
fs.mkdirSync(out, { recursive: true });
assert.equal(fs.readdirSync(out).length, 0, '请指定全新或空的输出目录');
const work = fs.mkdtempSync(path.join(out, 'build-'));
const generated = [];
function stage(name, bytes) {
  const file = path.join(work, name);
  write(file, bytes);
  generated.push(file);
}

try {
  const hashes = [digest(page)];
  const libs = ['lib/net45/Microsoft.Web.WebView2.Core.dll',
    'lib/net45/Microsoft.Web.WebView2.WinForms.dll', 'build/native/x64/WebView2Loader.dll'];
  for (const entry of libs) {
    const bytes = run(tar, ['-xOf', sdk, entry], out);
    assert.equal(bytes.subarray(0, 2).toString(), 'MZ');
    write(path.join(out, path.basename(entry)), bytes);
    hashes.push(digest(bytes));
  }
  for (const file of ['LICENSE.txt', 'NOTICE.txt']) {
    const bytes = run(tar, ['-xOf', sdk, file], out);
    assert(bytes.length > 100);
    write(path.join(out, 'WebView2-' + file), bytes);
  }
  stage('app.ico', icon());
  stage('app.html', page);
  stage('sha256.txt', hashes.join('\n'));
  const exe = path.join(out, 'CivilPlan.exe');
  const result = run(csc, ['/nologo', '/platform:x64', '/target:winexe', '/optimize+', '/codepage:65001',
    '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:../Microsoft.Web.WebView2.Core.dll',
    '/r:../Microsoft.Web.WebView2.WinForms.dll', '/win32icon:app.ico',
    '/win32manifest:' + path.join(__dirname, 'app.manifest'), '/resource:app.html,page',
    '/resource:sha256.txt,checks', '/out:CivilPlan.exe', path.join(__dirname, 'Host.cs')], work);
  if (result.length) console.log(result.toString().trim());
  const binary = fs.readFileSync(path.join(work, 'CivilPlan.exe'));
  generated.push(path.join(work, 'CivilPlan.exe'));
  assert(binary.includes(page) && binary.subarray(0, 2).toString() === 'MZ', '内嵌页面不完整');
  write(exe, binary);
  try { run(exe, ['--self-test'], out); }
  catch (error) {
    throw Error('CivilPlan 自检失败，返回值 ' + error.status + '。请检查本地运行时和依赖文件。', { cause: error });
  }
  console.log('CivilPlan.exe --self-test OK\nHTML SHA-256 ' + hashes[0] + '\n' + out);
} finally {
  for (const file of generated) fs.unlinkSync(file);
  if (!fs.readdirSync(work).length) fs.rmdirSync(work);
}
