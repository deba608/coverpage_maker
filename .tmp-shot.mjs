import puppeteer from 'puppeteer'
import path from 'node:path'

const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 360, deviceScaleFactor: 2 })
await page.goto('file://' + path.resolve('docs/banner.svg'))
await page.screenshot({ path: process.env.TEMP + '\\coverpage-banner.png' })
await browser.close()
console.log('ok')
