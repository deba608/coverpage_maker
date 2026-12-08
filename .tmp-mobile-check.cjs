const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  for (const width of [320, 375, 390, 768]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 800, isMobile: width < 500, hasTouch: width < 500, deviceScaleFactor: 1 });
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
    const result = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, guide: (() => { const x = document.querySelector('.editor-tour-card')?.getBoundingClientRect(); return x ? { left: x.left, right: x.right, bottom: x.bottom } : null })(), preview: !!document.querySelector('[data-editor-mode]') }));
    console.log(JSON.stringify(result));
    await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1) });
