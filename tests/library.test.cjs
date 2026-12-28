const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../library.js')
const { list, save, file, remove, inspect, thumbnail } = globalThis.ClipLibrary

test('invalid IDs and asset types fail before any disk operation', async () => {
  await assert.rejects(save({ id: 2 }), TypeError)
  await assert.rejects(remove(' '), TypeError)
  await assert.rejects(file('', 'video'), TypeError)
  await assert.rejects(file('a', 'metadata'), TypeError)
  await assert.rejects(save({ id: 'a' }, { video: null }), TypeError)
  await assert.rejects(save({ id: 'a' }, { cover: 'image.png' }), TypeError)
  await assert.rejects(save({ id: 'a' }, { extra: new File([], 'a') }), TypeError)
})

test('empty media needs no decoder', async () => {
  assert.deepEqual(await inspect(new File([], 'empty.mp4')), {
    duration: 0,
    width: 0,
    height: 0,
    thumb: '',
  })
  assert.equal(await thumbnail(new File([], 'empty.jpg')), '')
})

test('retry after blocked storage, wait for commit, handle late quota failure', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous)
    else delete globalThis.indexedDB
  })
  const writes = []
  const tx = { objectStore: (name) => ({ put: (...args) => writes.push([name, ...args]) }) }
  const db = { transaction: () => tx }
  let denied = true
  const open = () => {
    if (denied) throw new DOMException('Denied', 'SecurityError')
    const request = { result: db }
    queueMicrotask(() => request.onsuccess())
    return request
  }
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open } })
  await assert.rejects(list(), /权限/)
  denied = false
  const record = { id: 'a', title: 'draft' }
  const video = new File(['bytes'], 'clip.mp4')
  let committed = false
  const pending = save(record, { video }).then((result) => {
    committed = true
    return result
  })
  record.title = 'later edit'
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(committed, false)
  assert.deepEqual(writes[0], ['records', { id: 'a', title: 'draft' }])
  assert.equal(writes[1][1], video)
  assert.deepEqual(writes[1][2], ['a', 'video'])
  tx.oncomplete()
  assert.deepEqual(await pending, { id: 'a', title: 'draft' })

  const failure = assert.rejects(save(record), /空间不足/)
  await new Promise((resolve) => setImmediate(resolve))
  tx.error = new DOMException('Quota', 'QuotaExceededError')
  tx.onabort()
  await failure
})
