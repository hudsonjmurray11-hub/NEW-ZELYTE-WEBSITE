// Renders the two posters, assets/3d/poster-{mint,cherry}.webp: the hero
// frame of the 3D stage (00:00, closed, no sway), transparent, from the
// same scene, lights and tint the page uses. The page shows the poster
// first (it is the LCP image and the no-WebGL picture) and the live scene
// replaces it on the same pixels (styles.css 17h places both with
// --g3-fit / --g3-x / --g3-y).
//
// Needs the site served locally and Google Chrome installed:
//   python3 -m http.server 8090 --bind 127.0.0.1   (from the site root)
//   node posters.mjs [http://127.0.0.1:8090]
import {chromium} from 'playwright-core';
import sharp from 'sharp';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const ORIGIN = process.argv[2] || 'http://127.0.0.1:8090';
const OUT = fileURLToPath(new URL('../../assets/3d/', import.meta.url));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIDE = 1200;   // the poster's pixels; drawn at 2x and downsampled

const browser = await chromium.launch({executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist']});
try {
  for (const flavor of ['mint', 'cherry']) {
    const page = await browser.newPage({viewport: {width: SIDE, height: SIDE}, deviceScaleFactor: 2});
    page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
    await page.goto(ORIGIN + '/tools/3d/dev.html?poster=' + flavor + '&w=' + SIDE + '&h=' + SIDE, {waitUntil: 'load'});
    await page.waitForFunction(() => window.posterReady === true, null, {timeout: 30000});
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const png = await page.locator('#stage').screenshot({omitBackground: true});
    const webp = await sharp(png).resize(SIDE, SIDE, {kernel: 'lanczos3'}).webp({quality: 86, alphaQuality: 90, effort: 6, smartSubsample: true}).toBuffer();
    writeFileSync(OUT + 'poster-' + flavor + '.webp', webp);
    console.log('poster-' + flavor + '.webp', (webp.length / 1024).toFixed(1), 'KB');
    await page.close();
  }
} finally {
  await browser.close();
}
