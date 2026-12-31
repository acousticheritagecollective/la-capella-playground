import { build } from 'esbuild'; import fs from 'node:fs';
const b = f => fs.readFileSync('assets/' + f).toString('base64'), j = f => JSON.parse(fs.readFileSync('assets/' + f));
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
const A = { audio: j('audio.json'), eq: j('eq.json'), geo: b('geo.bin.gz'), ir: b('ir.flac'), steps: b('steps.flac') }; for (const t of ['face', 'infill', 'ends', 'floor', 'plaster', 'detail']) A[t] = b(t + '.webp');
const font = fs.readFileSync('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2').toString('base64');
const css = `@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}\n` + fs.readFileSync('src/style.css', 'utf8').replaceAll('/*LOGO*/', 'data:image/png;base64,' + b('ahc-logo.png'));
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*ICO*/', () => 'data:image/x-icon;base64,' + b('ahc.ico')).replace('/*CSS*/', () => css).replace('/*ASSETS*/', () => JSON.stringify(A)).replace('/*JS*/', () => js);
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html); console.log('dist/index.html', (html.length / 1e6).toFixed(1) + ' MB, js', (js.length / 1e3 | 0) + ' kB');
