#!/usr/bin/env node
// Construit l'extension VS Code (clawdtrust-<version>.vsix) sans aucun outil externe :
// copie le moteur (lib, mémoire, cli) dans l'extension puis écrit l'archive VSIX (un ZIP).
//   node tools/build-vsix.js   →   vscode-extension/clawdtrust-1.0.0.vsix
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const ext = path.join(root, 'vscode-extension');
const pkg = JSON.parse(fs.readFileSync(path.join(ext, 'package.json'), 'utf8'));

/* ---------- Fichiers de l'extension ---------- */
const files = []; // { name, data }
const add = (name, data) => files.push({ name: 'extension/' + name, data: Buffer.isBuffer(data) ? data : Buffer.from(data) });
for (const f of ['package.json', 'extension.js', 'README.md', 'icon.png']) add(f, fs.readFileSync(path.join(ext, f)));
add('LICENSE.txt', fs.existsSync(path.join(root, 'LICENSE')) ? fs.readFileSync(path.join(root, 'LICENSE')) : 'Copyright (c) ClawdTrust. All rights reserved.\n');
add('engine/package.json', JSON.stringify({ name: 'clawdtrust-engine', private: true, type: 'module' }, null, 2));
add('engine/cli.js', fs.readFileSync(path.join(root, 'cli.js')));
add('engine/i18n/en.json', fs.readFileSync(path.join(root, 'i18n', 'en.json')));
for (const dir of ['lib', 'memory']) for (const f of fs.readdirSync(path.join(root, dir))) {
  const p = path.join(root, dir, f);
  if (fs.statSync(p).isFile() && /\.(js|json)$/.test(f) && !/^(samples|ai-memory)/.test(f) && !/^(accounts|store|billing|sso|soltx|walletsig|handler|cache)\.js$/.test(f)) add(`engine/${dir}/${f}`, fs.readFileSync(p));
}

/* ---------- Manifestes VSIX ---------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const manifest = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${esc(pkg.name)}" Version="${esc(pkg.version)}" Publisher="${esc(pkg.publisher)}" />
    <DisplayName>${esc(pkg.displayName)}</DisplayName>
    <Description xml:space="preserve">${esc(pkg.description)}</Description>
    <Tags>${esc(pkg.keywords.join(','))}</Tags>
    <Categories>${esc(pkg.categories.join(','))}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${esc(pkg.engines.vscode)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
      <Property Id="Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown" Value="true" />
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true" />
  </Assets>
</PackageManifest>
`;
const types = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json" /><Default Extension=".js" ContentType="application/javascript" /><Default Extension=".md" ContentType="text/markdown" /><Default Extension=".png" ContentType="image/png" /><Default Extension=".txt" ContentType="text/plain" /><Default Extension=".vsixmanifest" ContentType="text/xml" /></Types>
`;
files.unshift({ name: 'extension.vsixmanifest', data: Buffer.from(manifest) }, { name: '[Content_Types].xml', data: Buffer.from(types) });

/* ---------- Écriture ZIP (deflate) ---------- */
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const local = [], central = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(f.name), comp = zlib.deflateRawSync(f.data, { level: 9 }), crc = crc32(f.data);
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(f.data.length, 22); h.writeUInt16LE(name.length, 26);
  local.push(h, name, comp);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(f.data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
  central.push(c, name);
  offset += 30 + name.length + comp.length;
}
const cd = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const out = path.join(ext, `${pkg.name}-${pkg.version}.vsix`);
fs.mkdirSync(path.join(root, 'public', 'downloads'), { recursive: true });
fs.writeFileSync(out, Buffer.concat([...local, cd, end]));
fs.copyFileSync(out, path.join(root, 'public', 'downloads', 'clawdtrust.vsix'));
console.log(`${path.relative(root, out)} — ${files.length} fichiers, ${(fs.statSync(out).size / 1e6).toFixed(1)} Mo`);
