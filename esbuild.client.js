/* eslint-disable @typescript-eslint/no-var-requires */
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

async function main() {
  const excalidrawDir = path.join('node_modules', '@excalidraw', 'excalidraw');
  const { version } = JSON.parse(
    fs.readFileSync(path.join(excalidrawDir, 'package.json'), 'utf8'),
  );
  const excalidrawAssets = `vendor/excalidraw/${version}`;
  await esbuild.build({
    entryPoints: { 'js/excalidraw-bundle': 'client/excalidraw-entry.js' },
    bundle: true,
    // Keep lazy locales, export workers, and Mermaid as separate modules.
    format: 'esm',
    splitting: true,
    outdir: 'public',
    chunkNames: `${excalidrawAssets}/chunks/[name]-[hash]`,
    assetNames: `${excalidrawAssets}/assets/[name]-[hash]`,
    minify: true,
    sourcemap: false,
    conditions: ['production'],
    define: { 'process.env.NODE_ENV': '"production"' },
    banner: {
      js: `if (typeof window !== 'undefined') window.EXCALIDRAW_ASSET_PATH = '/public/${excalidrawAssets}/';`,
    },
    loader: {
      '.woff2': 'file',
      '.woff': 'file',
      '.ttf': 'file',
    },
    logLevel: 'info',
  });

  // Runtime font requests resolve beneath EXCALIDRAW_ASSET_PATH. Version
  // these paths because static files are served with immutable caching.
  fs.cpSync(
    path.join(excalidrawDir, 'dist', 'prod', 'fonts'),
    path.join('public', excalidrawAssets, 'fonts'),
    { recursive: true },
  );
  console.log('Excalidraw modules, stylesheet, and fonts ready.');

  // Copy Bootstrap Icons (CSS + fonts) for offline use.
  const biSrc = path.join('node_modules', 'bootstrap-icons', 'font');
  const biDest = path.join('public', 'vendor', 'bootstrap-icons');
  fs.rmSync(biDest, { recursive: true, force: true });
  fs.mkdirSync(biDest, { recursive: true });
  fs.copyFileSync(
    path.join(biSrc, 'bootstrap-icons.min.css'),
    path.join(biDest, 'bootstrap-icons.min.css'),
  );
  fs.cpSync(path.join(biSrc, 'fonts'), path.join(biDest, 'fonts'), {
    recursive: true,
  });
  console.log('Bootstrap Icons assets ready.');

  // Bundle the read-only office document viewer (Word/Excel/ODT).
  await esbuild.build({
    entryPoints: ['client/office-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/office-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('Office viewer bundle ready.');

  // Bundle the read-only EPUB e-book reader (epub.js). EPUBs are decrypted in
  // the browser and rendered client-side; the server only holds ciphertext.
  await esbuild.build({
    entryPoints: ['client/epub-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/epub-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('EPUB reader bundle ready.');

  // Bundle the PDF reader (pdf.js). PDFs are decrypted in the browser and
  // rendered client-side so we can track the reading page (the native browser
  // viewer cannot report it) and resume across devices. The pdf.js worker is
  // built as a separate classic script; its URL is handed to the viewer at
  // runtime (with cache-busting) via GlobalWorkerOptions.workerSrc.
  await esbuild.build({
    entryPoints: ['client/pdf-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/pdf-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  await esbuild.build({
    entryPoints: ['node_modules/pdfjs-dist/build/pdf.worker.mjs'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/pdf-worker.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('PDF reader bundle ready.');

  // Bundle the client-side markdown renderer (markdown-it + highlight.js).
  // With end-to-end encryption the server can't read note contents, so the
  // former server-side render/highlight endpoints now run in the browser.
  await esbuild.build({
    entryPoints: ['client/markdown-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/markdown-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('Markdown renderer bundle ready.');

  // Bundle the client-side zip helper (fflate). Import/export must pack and
  // unpack archives in the browser since the server only holds ciphertext.
  await esbuild.build({
    entryPoints: ['client/zip-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/zip-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('Zip helper bundle ready.');

  // Bundle the resumable folder uploader (Uppy + @uppy/tus). Folder uploads are
  // chunked to 50 MB per request to stay under Cloudflare's 100 MB body limit;
  // files are encrypted in the browser before upload. Exposes window.WOUpload.
  await esbuild.build({
    entryPoints: ['client/upload-entry.js'],
    bundle: true,
    format: 'iife',
    outfile: 'public/js/upload-bundle.js',
    minify: true,
    sourcemap: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'info',
  });
  console.log('Upload (tus) bundle ready.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
