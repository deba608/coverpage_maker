import puppeteer from 'puppeteer'

const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 360, deviceScaleFactor: 1 })
await page.goto('file://' + process.cwd() + '/docs/banner.svg')
const out = await page.evaluate(() => {
  const svg = document.querySelector('svg')
  const items = [...svg.querySelectorAll('text, image, path, rect')].map((el) => {
    const b = el.getBBox()
    return {
      tag: el.tagName,
      text: (el.textContent || '').trim().slice(0, 40),
      x: Math.round(b.x),
      y: Math.round(b.y),
      w: Math.round(b.width),
      h: Math.round(b.height),
      right: Math.round(b.x + b.width),
      bottom: Math.round(b.y + b.height),
    }
  })
  const img = svg.querySelector('image')
  return { items, imageLoaded: img?.href?.baseVal?.startsWith('data:image/png') }
})
console.log(JSON.stringify(out, null, 2))
await browser.close()
