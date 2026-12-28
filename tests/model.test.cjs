const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../model.js')
const { newPost, match, sync, validate, tags, caption, dateKey, safeLink } = ClipModel
const work = () => ({
  name: '湖光',
  filename: 'Lake.mp4',
  platforms: {
    bili: { ...newPost('风景'), tags: ['影像', '湖面'] },
    douyin: newPost('旅行'),
    ks: { ...newPost('不动'), status: 'ready' },
    red: { ...newPost('游记'), status: 'published' },
  },
})
test('filter status and search within the same platform', () => {
  const r = work()
  assert.ok(match(r, 'ready', '', 'lake'))
  assert.ok(match(r, 'draft', 'bili', '湖面'))
  assert.ok(!match(r, 'published', 'ks', ''))
  assert.ok(!match(r, 'draft', 'douyin', '湖面'))
})
test('copy text only to drafts, keeping each schedule and independent arrays', () => {
  const r = work()
  r.platforms.douyin.schedule = '2027-01-01T16:00'
  assert.equal(sync(r, 'bili'), 1)
  r.platforms.bili.tags.push('later')
  assert.deepEqual(r.platforms.douyin.tags, ['影像', '湖面'])
  assert.equal(r.platforms.douyin.schedule, '2027-01-01T16:00')
  assert.equal(r.platforms.ks.title, '不动')
  assert.equal(r.platforms.red.title, '游记')
})
test('normalize hashtags and keep line breaks', () => {
  const p = { ...newPost('湖上'), description: 'a\nb', tags: tags('湖泊，湖泊  #秋天、＃云') }
  assert.equal(caption(p), '湖上\n\na\nb\n\n#湖泊 #秋天 #云')
})
test('reject unsafe or ambiguous post links and incomplete drafts', () => {
  assert.ok(safeLink('https://example.org/video?id=123'))
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,hi',
    '//example.org',
    'https://a:b@example.org',
  ])
    assert.ok(!safeLink(url))
  const r = work()
  validate(r)
  r.platforms.red.title = ' '
  assert.throws(() => validate(r), /小红书/)
  assert.throws(() => validate({ ...r, platforms: {} }), /至少/)
})
test('calendar dates use local time at midnight', () => {
  assert.equal(dateKey(new Date(2026, 0, 2, 0, 1)), '2026-01-02')
})
