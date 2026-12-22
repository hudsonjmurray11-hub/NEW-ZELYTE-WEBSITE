// The stage's own stills, in assets/3d/, each a transparent 1200 px square
// taken from the same scene, lights and film the page runs:
//
//   poster-{mint,cherry}.webp   00:00, the closed tin at rest, 88 mm across.
//                               The page shows it first (it is the LCP image)
//                               and the live scene takes over on the same
//                               pixels: styles.css 17g places both with
//                               --g3-fit / --g3-x / --g3-y.
//   open-{mint,cherry}.webp     05:00 and 10:00, for the photo strip that
//   pouch-{mint,cherry}.webp    stands in without JS, motion or WebGL.
//
// Needs Google Chrome:   node posters.mjs
// Run it after any change to the tin, the labels, the lights or the poses.
import {chromium} from 'playwright-core';
import sharp from 'sharp';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {serve} from './serve.mjs';

const OUT = fileURLToPath(new URL('../../assets/3d/', import.meta.url));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIDE = 1200;   // the still's pixels; drawn at 2x and brought down

const site = await serve();
const browser = await chromium.launch({executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist']});
try {
  for (const flavor of ['mint', 'cherry']) for (const [name, p] of [['poster', 0], ['open', .2], ['pouch', .4]]) {
    const page = await browser.newPage({viewport: {width: SIDE, height: SIDE}, deviceScaleFactor: 2});
    page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
    await page.goto(site.url + '/tools/3d/dev.html?poster=' + flavor + '&p=' + p + '&w=' + SIDE + '&h=' + SIDE, {waitUntil: 'load'});
    await page.waitForFunction(() => window.posterReady === true, null, {timeout: 30000});
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const png = await page.locator('#stage').screenshot({omitBackground: true});
    const webp = await sharp(png).resize(SIDE, SIDE, {kernel: 'lanczos3'}).webp({quality: 86, alphaQuality: 90, effort: 6, smartSubsample: true}).toBuffer();
    writeFileSync(OUT + name + '-' + flavor + '.webp', webp);
    console.log((name + '-' + flavor + '.webp').padEnd(20), (webp.length / 1024).toFixed(1).padStart(6), 'KB');
    await page.close();
  }
} finally {
  await browser.close(); site.close();
}
