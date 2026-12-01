// Test: pola daty za szerokie + przycisk "Wyczyść" nie działa.
import { chromium, webkit } from 'playwright'
import fs from 'fs'

const URL = 'http://localhost:5175/datetest.html'
const OUT = './datetest-shots'
fs.mkdirSync(OUT, { recursive: true })

const mobileCtx = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'pl-PL',
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
}

const log = []
const check = (name, cond, extra = '') => {
  const mark = cond ? '✓' : '✗'
  log.push(`${mark} ${name}${extra ? ' — ' + extra : ''}`)
}

async function run(label, browserType) {
  console.log(`\n========== ${label} ==========`)
  const browser = await browserType.launch()
  const ctx = await browser.newContext(mobileCtx)
  const page = await ctx.newPage()
  const msgs = []
  page.on('console', (m) => msgs.push(`${m.type()}: ${m.text()}`))
  page.on('pageerror', (e) => msgs.push(`pageerror: ${e.message}`))

  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)

  const dialog = page.getByRole('dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    console.log('  MODAL NIE WIDOCZNY — pomijam')
    await browser.close()
    return
  }

  // Przewiń do pól daty
  await page.getByText('Termin rozpoczęcia').scrollIntoViewIfNeeded().catch(() => {})
  await page.waitForTimeout(300)

  const startInput = page.locator('input[type="date"]').first()
  const endInput = page.locator('input[type="date"]').nth(1)
  const vw = 390

  const sw = await startInput.evaluate((el) => el.getBoundingClientRect().width)
  const ew = await endInput.evaluate((el) => el.getBoundingClientRect().width)
  const startBox = await startInput.boundingBox()
  const endBox = await endInput.boundingBox()
  const dialogBox = await dialog.boundingBox()

  check('start input width <= viewport', sw <= vw, `${sw.toFixed(0)}px / ${vw}px`)
  check('start input right edge <= viewport', startBox.x + startBox.width <= vw, `right=${(startBox.x + startBox.width).toFixed(0)}`)
  check('end input width <= viewport', ew <= vw, `${ew.toFixed(0)}px / ${vw}px`)
  check('end input right edge <= viewport', endBox.x + endBox.width <= vw, `right=${(endBox.x + endBox.width).toFixed(0)}`)
  check('start within dialog', startBox.x >= dialogBox.x && startBox.x + startBox.width <= dialogBox.x + dialogBox.width, `dlgRight=${(dialogBox.x + dialogBox.width).toFixed(0)} startRight=${(startBox.x + startBox.width).toFixed(0)}`)
  check('end within dialog', endBox.x >= dialogBox.x && endBox.x + endBox.width <= dialogBox.x + dialogBox.width, `dlgRight=${(dialogBox.x + dialogBox.width).toFixed(0)} endRight=${(endBox.x + endBox.width).toFixed(0)}`)

  // Szerokość pola vs reszta (np. pole tekstu) — czy date input jest nienaturalnie szerokie?
  const titleInput = page.locator('input').first()
  const tw = await titleInput.evaluate((el) => el.getBoundingClientRect().width)
  console.log(`  dialog: ${dialogBox.width.toFixed(0)}x${dialogBox.height.toFixed(0)} | start=${sw.toFixed(0)} end=${ew.toFixed(0)} title=${tw.toFixed(0)} (px)`)

  await page.screenshot({ path: `${OUT}/d4-${label}-fields.png` })

  // --- TEST PRZYCISKU "WYCZYŚĆ" ---
  // Ustaw datę rozpoczęcia (wymagane) i zakończenia, by przycisk Wyczyść się pojawił.
  await startInput.fill('2026-08-21')
  await page.waitForTimeout(150)
  // Ustaw datę zakończenia klikając quick button "+7 dni"
  const plus7End = page.getByRole('button', { name: /^\+7 dni$/ }).nth(1)
  const plus7Visible = await plus7End.isVisible().catch(() => false)
  if (plus7Visible) {
    await plus7End.click()
    await page.waitForTimeout(200)
  } else {
    await endInput.fill('2026-08-28')
    await page.waitForTimeout(150)
  }

  const endValBefore = await endInput.evaluate((el) => el.value)
  check('end date set before clear', !!endValBefore, `value="${endValBefore}"`)

  // Czy przycisk "Wyczyść" istnieje i jest widoczny?
  const clearBtn = page.getByRole('button', { name: /^Wyczyść$/ })
  const clearExists = (await clearBtn.count()) > 0
  check('Wyczyść button exists', clearExists, `count=${await clearBtn.count()}`)
  if (clearExists) {
    const clearVisible = await clearBtn.isVisible()
    const clearBox = await clearBtn.boundingBox()
    check('Wyczyść visible', clearVisible, `x=${clearBox?.x.toFixed(0)} w=${clearBox?.width.toFixed(0)}`)
    check('Wyczyść within viewport', clearBox && clearBox.x + clearBox.width <= vw, `right=${(clearBox.x + clearBox.width).toFixed(0)}`)

    await page.screenshot({ path: `${OUT}/d4-${label}-before-clear.png` })

    // Kliknij przycisk Wyczyść
    await clearBtn.click()
    await page.waitForTimeout(300)

    const endValAfter = await endInput.evaluate((el) => el.value)
    check('Wyczyść clears end date', endValAfter === '', `value after="${endValAfter}"`)

    await page.screenshot({ path: `${OUT}/d4-${label}-after-clear.png` })
  }

  // Poziomy scroll
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
  const clientW = await page.evaluate(() => document.documentElement.clientWidth)
  check('no horizontal scroll', scrollW <= clientW, `scroll=${scrollW} client=${clientW}`)

  if (msgs.length) console.log('  console/errors:\n    ' + msgs.join('\n    '))
  log.forEach((l) => console.log('  ' + l))
  log.length = 0
  await browser.close()
}

try {
  await run('webkit', webkit)
} catch (e) {
  console.log('webkit niedostępny:', e.message)
}
try {
  await run('chromium', chromium)
} catch (e) {
  console.log('chromium niedostępny:', e.message)
}
console.log('\nDone.')
