import { chromium } from 'playwright'

const iPhone = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }

const browser = await chromium.launch()
const context = await browser.newContext({ ...iPhone })
const page = await context.newPage()
await page.goto('http://127.0.0.1:5173/datetest.html', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

const data = await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input[type="date"]')]
  const datetimeInputs = [...document.querySelectorAll('input[type="datetime-local"]')]
  const card = document.querySelector('[role="dialog"]')
  const doc = document.documentElement
  const vw = window.innerWidth
  const vh = window.innerHeight
  const dateInfo = inputs.map((el, i) => {
    const r = el.getBoundingClientRect()
    const parent = el.closest('.relative')
    const pr = parent ? parent.getBoundingClientRect() : null
    const field = parent ? parent.parentElement : null
    const fr = field ? field.getBoundingClientRect() : null
    return {
      index: i,
      label: inputs[i].ariaLabel || '',
      width: Math.round(r.width),
      parentWidth: pr ? Math.round(pr.width) : null,
      fieldWidth: fr ? Math.round(fr.width) : null,
      left: Math.round(r.left),
      right: Math.round(r.right),
      overflowRight: Math.round(r.right - vw),
    }
  })
  const dtInfo = datetimeInputs.map((el, i) => {
    const r = el.getBoundingClientRect()
    return { index: i, width: Math.round(r.width), right: Math.round(r.right), overflowRight: Math.round(r.right - vw) }
  })
  const cardRect = card ? card.getBoundingClientRect() : null
  return {
    viewportW: vw,
    viewportH: vh,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    cardWidth: cardRect ? Math.round(cardRect.width) : null,
    cardRight: cardRect ? Math.round(cardRect.right) : null,
    cardLeft: cardRect ? Math.round(cardRect.left) : null,
    dateInputs: dateInfo,
    datetimeInputs: dtInfo,
  }
})

console.log(JSON.stringify(data, null, 2))
await browser.close()
