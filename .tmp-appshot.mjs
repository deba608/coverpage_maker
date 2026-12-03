import puppeteer from 'puppeteer'

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
})
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1.5 })
await page.goto('http://localhost:3001', { waitUntil: 'networkidle0' })
await page.evaluate(() => {
  localStorage.setItem('coverpage:template', JSON.stringify('sambalpur-lab'))
  localStorage.setItem(
    'coverpage:values',
    JSON.stringify({
      labName: 'PP LAB',
      semester: '5th Semester',
      name: 'Debashish Pradhan',
      rollNo: '24BTCSE04',
      section: 'B',
      branch: 'CSE',
    }),
  )
})
await page.reload({ waitUntil: 'networkidle0' })
await page.waitForSelector('#field-name')
await new Promise((r) => setTimeout(r, 800))
await page.screenshot({ path: 'docs/app.png' })
await browser.close()
console.log('shot written')
