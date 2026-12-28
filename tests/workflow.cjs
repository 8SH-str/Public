// Optional smoke test. Run with playwright-core and a compatible Chromium:
// CHROME_PATH=/path/to/chromium node tests/workflow.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const http = require('node:http')
const path = require('node:path')
const { once } = require('node:events')
const { chromium } = require('playwright-core')

const root = path.join(__dirname, '..')
const video = path.join(root, 'samples', '0.webm')
const cover = path.join(root, 'samples', '0.jpg')
const assets = new Map([
  ['index.html', 'text/html'],
  ['app.css', 'text/css'],
  ['icons/logo.svg', 'image/svg+xml'],
  ['icons/stack.svg', 'image/svg+xml'],
  ...[0, 1, 2].map((i) => ['samples/' + i + '.jpg', 'image/jpeg']),
  ...['model', 'library', 'pack', 'transfer', 'app'].map((name) => [name + '.js', 'text/javascript']),
])

async function serve(req, res) {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (req.method !== 'GET' || !assets.has(name)) {
    res.writeHead(404).end()
    return
  }
  try {
    const data = await fs.readFile(path.join(root, name))
    res.writeHead(200, { 'Content-Type': assets.get(name) + '; charset=utf-8' }).end(data)
  } catch {
    res.writeHead(500).end()
  }
}

async function download(page, selector, extension) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.click(selector)])
  assert.equal(path.extname(item.suggestedFilename()).toLowerCase(), extension)
  return fs.readFile(await item.path())
}

async function confirmClick(page, selector) {
  const [type] = await Promise.all([
    page.waitForEvent('dialog').then(async (dialog) => {
      await dialog.accept()
      return dialog.type()
    }),
    page.click(selector),
  ])
  assert.equal(type, 'confirm', selector)
}

async function workflow(page, origin) {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const card = page.locator('#results .card[data-id]')
  const title = 'ClipTest 城市日落'
  const description = '一段本地样片，测试保存与导出。'
  await page.goto(origin)
  await page.setInputFiles('#files', video)
  await card.click()
  await page.fill('#workName', 'ClipTest 分发测试')
  await page.setInputFiles('#coverFile', cover)
  await page.locator('#coverImage').waitFor({ state: 'visible' })
  await page.fill('#title', title)
  await page.fill('#description', description)
  await page.fill('#tags', '城市，日落 #城市')
  await confirmClick(page, '#sync')
  await page.selectOption('#status', 'ready')
  const schedule = await page.evaluate(() => {
    const now = new Date()
    const pad = (number) => String(number).padStart(2, '0')
    return [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-') + 'T13:27'
  })
  await page.fill('#schedule', schedule)
  await page.click('#finish')
  await page.locator('#edit').waitFor({ state: 'hidden' })
  await page.reload()
  await card.click()
  await page.locator('#title').waitFor()
  assert.equal(await page.inputValue('#workName'), 'ClipTest 分发测试')
  assert.equal(await page.inputValue('#title'), title)
  assert.equal(await page.inputValue('#description'), description)
  assert.equal(await page.inputValue('#status'), 'ready')
  assert.equal(await page.inputValue('#schedule'), schedule)
  assert.match(await page.inputValue('#tags'), /城市.*日落/)
  const platforms = page.locator('#platforms button')
  assert.equal(await platforms.count(), 4)
  await platforms.nth(1).click()
  assert.equal(await page.inputValue('#title'), title)
  assert.equal(await page.inputValue('#description'), description)
  assert.equal(await page.inputValue('#status'), 'draft')
  assert.equal(await page.inputValue('#schedule'), '')

  const zip = await download(page, '#zip', '.zip')
  assert.equal(zip.readUInt32LE(0), 0x04034b50)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50)
  assert.ok(zip.includes(await fs.readFile(video)), 'ZIP must preserve the video bytes')
  assert.ok(zip.includes(await fs.readFile(cover)), 'ZIP must preserve the cover bytes')
  for (const platform of ['哔哩哔哩', '抖音', '小红书', '快手']) {
    assert.ok(zip.includes('文案/' + platform + '.txt'), platform)
  }
  assert.ok(zip.includes(description) && zip.includes('#城市 #日落'))
  await page.click('#close')
  await page.click('nav [data-page="calendar"]')
  await page.locator('#calendar').waitFor()
  assert.match(await page.innerText('#calendar'), /ClipTest|13:27/)
  await page.click('nav [data-page="ledger"]')
  await page.locator('#ledger').waitFor()
  assert.match(await page.innerText('#ledger'), /ClipTest/)
  const csv = (await download(page, '#csv', '.csv')).toString('utf8')
  assert.equal(csv.split(title).length - 1, 4)
  assert.ok(csv.includes(schedule) && csv.includes('待发布'))
  await page.click('nav [data-page="library"]')
  await card.click()
  await confirmClick(page, '#remove')
  await card.waitFor({ state: 'detached' })
  await page.reload()
  assert.equal(await page.evaluate(async () => (await ClipLibrary.list()).length), 0)
  assert.deepEqual(errors, [])
}

async function main() {
  const server = http.createServer(serve)
  let browser
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true })
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      return url.origin === origin || ['blob:', 'data:'].includes(url.protocol)
        ? route.continue()
        : route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    await workflow(page, origin)
    console.log('PASS  Import → edit → sync → reload → ZIP → calendar → ledger → CSV → delete')
  } finally {
    server.close()
    await browser?.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
