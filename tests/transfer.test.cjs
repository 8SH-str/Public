const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { randomUUID } = require('node:crypto')
const vm = require('node:vm')
const manifest = require('../manifest.json')
const source = readFileSync(require.resolve('../transfer.js'), 'utf8')
const targets = {
  bili: 'https://member.bilibili.com/platform/upload/video/frame/',
  red: 'https://creator.xiaohongshu.com/publish/publish?source=official&target=video',
  douyin: 'https://creator.douyin.com/creator-micro/content/upload',
  ks: 'https://cp.kuaishou.com/article/publish/video',
}
const video = new File(['hello'], 'sample.mp4', { type: 'video/mp4' })

// Simulate a separate, isolated target world. Serialized functions must be self-contained.
function setup({
  platform = 'bili',
  urls = [targets[platform]],
  granted = true,
  extension = true,
} = {}) {
  const events = [],
    grants = [],
    calls = []
  const input = {
    accept: '.mp4',
    files: [],
    ownerDocument: { defaultView: {} },
    isConnected: true,
    dispatchEvent(event) {
      events.push(event.type)
    },
  }
  const document = { querySelectorAll: (query) => (query === 'input[type="file"]' ? [input] : []) }
  const target = vm.createContext({
    location: { href: urls[0] },
    document,
    atob,
    Blob,
    File,
    Event,
    clearTimeout,
    setTimeout: (fn, delay) => (delay === 500 ? fn() : setTimeout(fn, delay).unref()),
    DataTransfer: class {
      files = []
      items = { add: (file) => this.files.push(file) }
    },
  })
  const chrome = {
    tabs: { query: async () => urls.map((url, id) => ({ url, id })) },
    permissions: {
      request: async ({ origins }) => {
        grants.push(...origins)
        return granted
      },
    },
    scripting: {
      executeScript: async ({ target: destination, func, args }) => {
        if (func.name !== 'begin') assert.equal(destination.documentIds[0], 'same-document')
        calls.push(func.name)
        const result = await vm.runInContext('(' + func.toString() + ')', target)(...args)
        return [{ result, documentId: 'same-document' }]
      },
    },
  }
  const workspace = {
    location: { protocol: extension ? 'chrome-extension:' : 'file:' },
    chrome,
    URL,
    btoa,
    crypto: { randomUUID },
  }
  vm.runInNewContext(source, workspace)
  const send = (options) => workspace.ClipTransfer.send({ platform, video, ...options })
  return { send, calls, target, grants, events, input }
}

test('only requests the chosen origin, no ambient access', async () => {
  assert.deepEqual(manifest.permissions, ['scripting'])
  assert.equal(manifest.host_permissions, undefined)
  assert.equal(manifest.content_scripts, undefined)
  const origins = Object.values(targets).map((url) => new URL(url).origin + '/*')
  assert.deepEqual([...manifest.optional_host_permissions].sort(), origins.sort())
  for (const [platform, url] of Object.entries(targets)) {
    const { send, grants, events, input, target } = setup({ platform })
    assert.match(
      await send({ title: 'title', description: 'desc', tags: ['test'], cover: {} }),
      /手动设置标题、简介、标签、封面/,
    )
    assert.deepEqual(grants, [new URL(url).origin + '/*'])
    assert.deepEqual(events, ['input', 'change'])
    assert.equal(await input.files[0].text(), 'hello')
    assert.equal(target.clipDeckSession, undefined)
  }
})

test('reject unavailable contexts, malformed payloads and denied permissions', async () => {
  await assert.rejects(setup({ extension: false }).send(), /扩展/)
  await assert.rejects(setup({ granted: false }).send(), /允许/)
  const { send, grants } = setup()
  await assert.rejects(send({ platform: '__proto__' }), /平台/)
  await assert.rejects(send({ video: new File(['x'], 'data.txt') }), /视频文件/)
  await assert.rejects(send({ video: new File([], 'empty.mp4') }), /视频文件/)
  assert.deepEqual(grants, [])
})

test('never injects into ambiguous tabs, look-alike origins or unrelated paths', async () => {
  const url = targets.bili
  for (const urls of [
    [],
    [url, url],
    [url + 'extra'],
    [url.replace('https:', 'http:')],
    [url.replace('.com/', '.com.invalid/')],
    [targets.red],
  ]) {
    const { send, calls } = setup({ urls })
    await assert.rejects(send(), /投稿页/)
    assert.deepEqual(calls, [])
  }
})

test('sends multiple parts with byte-for-byte integrity, no duplicate handoff', async () => {
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 20, 255)
  bytes[0] = 0
  bytes[bytes.length - 1] = 77
  const { send, calls, input } = setup()
  const source = new File([bytes], '片段.mp4', { type: 'video/mp4', lastModified: 729 })
  await send({ video: source })
  assert.equal(calls.filter((name) => name === 'append').length, 2)
  assert.equal(input.files[0].name, source.name)
  assert.equal(input.files[0].lastModified, source.lastModified)
  assert.deepEqual(Buffer.from(await input.files[0].arrayBuffer()), bytes)
  await assert.rejects(send(), /已有视频/)
})

test('abort on navigation or field replacement, release staged parts', async () => {
  for (const change of [
    ({ target }) => {
      target.location.href += '?draft=other'
    },
    ({ input }) => {
      input.isConnected = false
    },
  ]) {
    const context = setup()
    await assert.rejects(context.send({ onProgress: () => change(context) }), /无法确认/)
    assert.deepEqual(context.events, [])
    assert.equal(context.target.clipDeckSession, undefined)
  }
})

test('skip image-only inputs and unknown forms', async () => {
  const { send, input, calls } = setup()
  input.accept = 'image/png,image/jpeg'
  await assert.rejects(send(), /未找到/)
  input.accept = 'video/quicktime,.mov'
  await assert.rejects(send(), /未找到/)
  assert.deepEqual(calls, ['begin', 'begin'])
  await assert.rejects(
    setup({ platform: 'red', urls: [targets.red.replace('target=video', 'target=image')] }).send(),
    /投稿页/,
  )
})

test('fill a single empty text field, preserve any existing copy', async () => {
  const { send, target } = setup()
  class Field {
    constructor(hint, value = '') {
      this.hint = hint
      this.value = value
      this.events = []
    }
    get value() {
      return this._value
    }
    set value(v) {
      this._value = v
    }
    getAttribute(attr) {
      return attr === 'placeholder' ? this.hint : null
    }
    getClientRects() {
      return [1]
    }
    closest() {
      return null
    }
    querySelector() {
      return null
    }
    dispatchEvent(event) {
      this.events.push(event.type)
    }
  }
  const title = new Field('填写标题'),
    description = new Field('作品简介', '草稿')
  const query = target.document.querySelectorAll
  target.document.querySelectorAll = (selector) =>
    selector.includes('textarea') ? [title, description] : query(selector)
  target.InputEvent = Event
  assert.match(
    await send({ title: '示例标题', description: '新简介' }),
    /已填入视频、标题。请手动设置简介/,
  )
  assert.equal(title.value, '示例标题')
  assert.deepEqual(title.events, ['input', 'change'])
  assert.equal(description.value, '草稿')
  assert.deepEqual(description.events, [])
})
