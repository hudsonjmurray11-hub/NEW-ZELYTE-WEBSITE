// The stills the live tins take over from, each from the same scene, lights
// and film the page runs, with a clear background.
//
// The product page's stage, in assets/3d/, 1200 px squares:
//
//   poster-{mint,cherry}.webp   00:00, the closed tin at rest, 88 mm across.
//                               The page shows it first (it is the LCP image)
//                               and the live scene takes over on the same
//                               pixels: styles.css 17g places both with
//                               --g3-fit / --g3-x / --g3-y.
//   open-{mint,cherry}.webp     05:00 and 10:00, for the photo strip that
//   pouch-{mint,cherry}.webp    stands in without JS, motion or WebGL.
//
// The homepage's three tins, in assets/img/, 990 x 1012 and, for phones
// (-s), 405 x 414. Which ones, their flavor and the color each is lit on
// are read from index.html itself ([data-tin]), so they always match it:
//
//   tin-hero.webp, tin-crispy-mint.webp, tin-black-cherry.webp
//
// Needs Google Chrome:   node posters.mjs
// Run it after any change to the tin, the labels, the lights or the poses.
import {chromium} from 'playwright-core';
import sharp from 'sharp';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {serve} from './serve.mjs';

const OUT = fileURLToPath(new URL('../../assets/3d/', import.meta.url)), IMG = fileURLToPath(new URL('../../assets/img/', import.meta.url));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIDE = 1200;   // the still's pixels; drawn at 2x and brought down

const save = async (png, file, w, h) => {
  const webp = await sharp(png).resize(w, h, {kernel: 'lanczos3'}).webp({quality: 86, alphaQuality: 90, effort: 6, smartSubsample: true}).toBuffer();
  writeFileSync(file, webp);
  console.log(file.split('/').pop().padEnd(24), (webp.length / 1024).toFixed(1).padStart(6), 'KB');
};

const site = await serve();
const browser = await chromium.launch({executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist']});
try {
  for (const flavor of ['mint', 'cherry']) for (const [name, p] of [['poster', 0], ['open', .2], ['pouch', .4]]) {
    const page = await browser.newPage({viewport: {width: SIDE, height: SIDE}, deviceScaleFactor: 2});
    page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
    await page.goto(site.url + '/tools/3d/dev.html?poster=' + flavor + '&p=' + p + '&w=' + SIDE + '&h=' + SIDE, {waitUntil: 'load'});
    await page.waitForFunction(() => window.posterReady === true, null, {timeout: 30000});
    // Read from the canvas in the same breath as it is finished: a
    // screenshot comes later, when the page has begun the frame again.
    const png = await page.evaluate(() => window.view.snapshot().toDataURL('image/png').split(',')[1]);
    await save(Buffer.from(png, 'base64'), OUT + name + '-' + flavor + '.webp', SIDE, SIDE);
    await page.close();
  }

  const home = await browser.newPage();
  await home.goto(site.url + '/index.html?no3d', {waitUntil: 'load'});
  const tins = await home.evaluate(() => [...document.querySelectorAll('[data-tin]')].map(i => ({
    name: i.getAttribute('src').split('/').pop().replace('.webp', ''), flavor: i.dataset.tin,
    paper: i.dataset.paper || getComputedStyle(i.closest('.sku')).backgroundColor
  })));
  await home.close();
  for (const {name, flavor, paper} of tins) {
    const page = await browser.newPage({viewport: {width: 1300, height: 1300}, deviceScaleFactor: 2});
    page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
    await page.goto(site.url + '/tools/3d/dev.html?still&float=' + flavor + '&paper=' + encodeURIComponent(paper) + '&w=990&h=1012&m=120', {waitUntil: 'load'});
    await page.waitForFunction(() => window.floatReady === true, null, {timeout: 30000});
    // The canvas is larger than the picture; take the picture's part of it.
    const png = await page.evaluate(() => {
      const c = document.querySelector('.tin3d'), i = document.querySelector('img'), d = devicePixelRatio, o = document.createElement('canvas');
      o.width = i.offsetWidth * d; o.height = i.offsetHeight * d;
      o.getContext('2d').drawImage(c, (c.offsetLeft - i.offsetLeft) * d, (c.offsetTop - i.offsetTop) * d);
      return o.toDataURL('image/png').split(',')[1];
    });
    for (const [s, w, h] of [['', 990, 1012], ['-s', 405, 414]]) await save(Buffer.from(png, 'base64'), IMG + name + s + '.webp', w, h);
    await page.close();
  }
} finally {
  await Promise.race([browser.close(), new Promise(r => setTimeout(r, 3000))]);      // Chrome now and then does not answer
  site.close();
}
process.exit(0);
