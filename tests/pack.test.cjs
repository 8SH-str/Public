'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { build, csv } = require('../pack.js')

const record = {
  id: '01',
  name: '清晨',
  filename: '清晨.mp4',
  size: 9,
  thumb: 'hidden',
  platforms: {
    bili: {
      title: '最早的车',
      description: '第一行\n第二行',
      tags: ['早班车', '#城市'],
      status: 'ready',
      schedule: '2026-03-02T08:10',
      internal: 'hidden',
    },
    red: { title: '早安', status: 'published', url: 'https://example.org/post/1' },
    unknown: { title: 'hidden' },
  },
}

// Follow the ZIP central directory, checking offsets against local file headers.
async function unpack(blob) {
  assert.equal(blob.type, 'application/zip')
  const bytes = Buffer.from(await blob.arrayBuffer())
  const end = bytes.length - 22
  assert.equal(bytes.readUInt32LE(end), 0x06054b50)
  let pos = bytes.readUInt32LE(end + 16)
  const count = bytes.readUInt16LE(end + 10)
  assert.equal(pos + bytes.readUInt32LE(end + 12), end)
  const files = new Map()
  for (let i = 0; i < count; i++) {
    assert.equal(bytes.readUInt32LE(pos), 0x02014b50)
    assert.equal(bytes.readUInt16LE(pos + 8), 0x800)
    assert.equal(bytes.readUInt16LE(pos + 10), 0)
    const start = bytes.readUInt32LE(pos + 42)
    assert.equal(bytes.readUInt32LE(start), 0x04034b50)
    const length = bytes.readUInt16LE(pos + 28)
    const name = bytes.toString('utf8', pos + 46, pos + 46 + length)
    const dataStart = start + 30 + length
    assert.equal(bytes.toString('utf8', start + 30, dataStart), name)
    const size = bytes.readUInt32LE(pos + 24)
    assert.equal(bytes.readUInt32LE(start + 18), size)
    const crc = bytes.readUInt32LE(pos + 16)
    assert.equal(bytes.readUInt32LE(start + 14), crc)
    files.set(name, { crc, data: bytes.subarray(dataStart, dataStart + size) })
    pos += 46 + length
  }
  assert.equal(pos, end)
  return files
}

test('ZIP keeps source bytes intact, uses UTF-8 paths and excludes private fields', async () => {
  const video = new Blob(['123456789'])
  const cover = Object.assign(new Blob([Uint8Array.of(0, 255)]), { name: '../前缀.JPG' })
  const progress = []
  const zip = await build(record, { video, cover, onProgress: (p) => progress.push(p) })
  const files = await unpack(zip)
  assert.equal(files.size, 6)
  assert.equal(files.get('素材/视频.mp4').crc, 0xcbf43926)
  assert.equal(files.get('素材/视频.mp4').data.toString(), '123456789')
  assert.deepEqual(files.get('素材/封面.jpg').data, Buffer.from([0, 255]))
  const caption = files.get('文案/哔哩哔哩.txt').data.toString()
  assert.match(caption, /第一行\r\n第二行/)
  assert.match(caption, /#早班车 #城市/)
  assert.match(caption, /2026-03-02 08:10/)
  assert.match(files.get('文案/小红书.txt').data.toString(), /早安/)
  const manifest = files.get('清单.json').data.toString()
  assert.doesNotMatch(manifest, /hidden/)
  assert.equal(JSON.parse(manifest).platforms.red.status, 'published')
  assert.equal(files.get('发布台账.csv').data.toString(), csv([record]))
  assert.equal(progress[0], 0)
  assert.equal(progress.at(-1), 100)
  assert.ok(progress.every((p, i) => i === 0 || p > progress[i - 1]))
})

test('metadata-only export and optional media with untrusted filenames', async () => {
  const files = await unpack(await build(record))
  assert.equal(files.size, 4)
  assert.ok([...files.keys()].every((path) => !path.startsWith('素材/')))
  const video = Object.assign(new Blob(['abc']), { name: '../../x.exe' })
  assert.ok((await unpack(await build(record, { video }))).has('素材/视频.bin'))
})

test('large media read in chunks and ZIP32 overflow rejected before reading bytes', async () => {
  class Chunked extends Blob {
    arrayBuffer() {
      throw Error('Do not read the whole file')
    }
    slice(start, end) {
      assert.ok(end - start <= 2 * 1024 * 1024)
      return super.slice(start, end)
    }
  }
  const video = new Chunked([new Uint8Array(3 * 1024 * 1024)])
  const files = await unpack(await build(record, { video }))
  assert.equal(files.get('素材/视频.mp4').data.length, video.size)
  await assert.rejects(build(record, { video: { size: 0xffffffff - 1 } }), /ZIP32/)
})

test('CSV writes selected platforms only, quotes values and neutralizes formulas', () => {
  const text = csv([record])
  assert.ok(text.startsWith('\uFEFF'))
  assert.equal(text.split('\r\n').length, 4)
  assert.match(text, /"哔哩哔哩","待发布"/)
  assert.match(text, /"小红书","已发布"/)
  assert.doesNotMatch(text, /hidden/)
  assert.ok(csv([{ ...record, name: 'a,"b"' }]).includes('"a,""b"""'))
  for (const name of ['=1', '  +2', '\t-3', '@SUM', '\u200B＝4', '\r5', '\n6']) {
    assert.ok(csv([{ ...record, name }]).includes('"' + "'" + name + '"'))
  }
})
