'use strict'
const $ = (id) => document.getElementById(id)
const { platforms, labels, newPost, tasks, match, dateKey, pad } = ClipModel
const keys = Object.keys(platforms)
const icons = {
  video: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M10 9l5 3-5 3Z',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1M7 17h2m3 0h1',
  rows: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 9h16M4 14h16M10 9v11',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.3 1-2 1-2 2.8m0 3v.1',
  arrow: 'M6 18 18 6M6 6h12v12',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  plus: 'M12 4v16M4 12h16',
  lock: 'M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
  grid: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z',
  x: 'M6 6l12 12M18 6 6 18',
  copy: 'M9 9h11v12H9zM15 5V3H4v12h2',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  disk: 'M3 13l3-9h12l3 9v7H3ZM3 13h18m-14 3.5h.5m3 0h.5',
  play: 'M6 3.8v16.4L20 12Z',
}
const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('[data-i]').forEach((i) => (i.outerHTML = icon(i.dataset.i)))

const marks = {
  bili: '<rect x="2.5" y="6.5" width="19" height="14" rx="4"/><path d="M8 12v3m8-3v3M7 3l4 4m6-4-4 4"/>',
  douyin: '<path stroke-width="3.4" d="M14 3v13a4.5 4.5 0 1 1-4-4.5M14 3q1 6 7 6"/>',
  ks: '<circle cx="7" cy="5" r="3"/><circle cx="17" cy="5" r="3"/><rect x="3" y="10" width="18" height="11" rx="3"/><path d="m11 14 3 1.5-3 1.5z"/>',
}
const badge = (k) =>
  `<span class="badge ${k}" title="${platforms[k][0]}">${k === 'red' ? '小红书' : `<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${marks[k]}</svg>`}</span>`
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const size = (n) =>
  n >= 2 ** 30
    ? (n / 2 ** 30).toFixed(2) + ' GB'
    : n >= 2 ** 20
      ? (n / 2 ** 20).toFixed(1) + ' MB'
      : Math.ceil(n / 1024) + ' KB'
const time = (seconds) => {
  const n = Math.round(seconds)
  return n
    ? [n >= 3600 ? Math.floor(n / 3600) : null, Math.floor(n / 60) % 60, Math.floor(n) % 60]
        .filter((t) => t !== null)
        .map(pad)
        .join(':')
    : '--:--'
}
const now = () => new Date().toISOString()
const dimensions = (r) => (r.width ? r.width + ' × ' + r.height : '无法预览，已保留原片')
let page = 'library',
  records = [],
  statusFilter = '',
  listMode = false,
  month = new Date(),
  importing = false,
  editing = null
month.setDate(1)
let hideSamples = false
try {
  hideSamples = localStorage.getItem('hideSamples') === 'yes'
} catch {}
const samples = [
  ['日落山湖', '夕阳从雪峰旁滑落，湖上的光也跟着慢下来。', '日落 风景 自然'],
  ['海岸灯塔', '一座灯塔，两艘白帆，和一个有海风的下午。', '海边 灯塔 夏天'],
  ['月下松林', '松林静下来的时候，萤火虫亮了起来。', '月夜 森林 插画'],
]
function report(message = '', bad = false) {
  const el = $(editing ? 'feedback' : 'notice')
  el.textContent = message
  el.classList.toggle('error', bad)
  el.hidden = !message
}
function handle(fn) {
  return async (e) => {
    try {
      await fn(e)
    } catch (err) {
      report(err.message || '操作失败，请重试', true)
    }
  }
}
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[<>:"/\\|?*]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
for (const k of keys) {
  const [name, url] = platforms[k]
  $('centers').insertAdjacentHTML(
    'beforeend',
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${badge(k)}${name}${icon('arrow')}</a>`,
  )
  $('platformFilter').add(new Option(name, k))
}

async function refresh() {
  records = (await ClipLibrary.list()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  render()
}
function render() {
  for (const btn of document.querySelectorAll('nav button')) {
    const active = btn.dataset.page === page
    btn.classList.toggle('active', active)
    $(btn.dataset.page).hidden = !active
    if (active) $('heading').textContent = btn.textContent
  }
  $('usage').innerHTML =
    `<div>${icon('disk')}本地素材</div><small>${records.length} 个视频 · ${size(records.reduce((n, r) => n + r.size + (r.coverSize || 0), 0))}</small>`
  if (page === 'library') library()
  if (page === 'calendar') calendar()
  if (page === 'ledger') ledger()
}
function navigate(next) {
  page = next
  report()
  render()
}
document.querySelector('nav').onclick = (e) => {
  const b = e.target.closest('button')
  if (b) navigate(b.dataset.page)
}
$('guide').onclick = () => $('help').showModal()
$('csv').onclick = handle(() => {
  if (!records.length) return report('导入视频后即可导出台账。')
  download(
    new Blob([ClipPack.csv(records)], { type: 'text/csv;charset=utf-8' }),
    'ClipDeck-' + dateKey(new Date()) + '.csv',
  )
})
function poster(src, duration) {
  return `<div class="poster">${src ? `<img src="${esc(src)}" alt="">` : ''}<span class="play">${icon('play')}</span><small>${time(duration)}</small></div>`
}
function card(r) {
  const ps = Object.values(r.platforms),
    published = ps.filter((p) => p.status === 'published').length
  const progress = published
    ? `已发布 ${published}/${ps.length}`
    : ps.some((p) => p.status === 'ready')
      ? '待发布'
      : '草稿'
  return `<button class="card" data-id="${esc(r.id)}">${poster(r.coverThumb || r.thumb, r.duration)}
    <div class="meta"><strong>${esc(r.name)}</strong><small>${dimensions(r)} · ${size(r.size)}</small>
    <div class="row">${Object.keys(r.platforms).map(badge).join('')}<span class="auto">${progress}</span></div></div></button>`
}
function empty(title, hint, action = '', text = '') {
  return `<div class="empty"><h2>${title}</h2>${hint}<br>${action ? `<button class="secondary" data-action="${action}">${text}</button>` : ''}</div>`
}
function library() {
  const k = $('platformFilter').value,
    q = $('query').value
  const filtered = (s) => records.filter((r) => match(r, s, k, q))
  $('filters').innerHTML = Object.entries({ '': '全部', ...labels })
    .map(
      ([s, label]) =>
        `<button data-filter="${s}" class="${statusFilter === s ? 'active' : ''}">${label}<span>${filtered(s).length}</span></button>`,
    )
    .join('')
  $('layout').innerHTML = icon(listMode ? 'grid' : 'list')
  $('layout').title = listMode ? '切换网格视图' : '切换列表视图'
  const items = filtered(statusFilter)
  let html = ''
  if (items.length) html = `<div class="${listMode ? 'list' : 'grid'}">${items.map(card).join('')}</div>`
  else if (q || k || statusFilter)
    html = empty('没有匹配的作品', '换一个搜索词或筛选条件试试。', 'reset', '清空筛选')
  else if (hideSamples)
    html = empty('视频库还是空的', '拖入自己的视频，或从示例开始。', 'show', '查看示例')
  else
    html = `<div class="row samplesTitle"><h2>示例素材</h2><small>选择一段短片，体验投稿流程</small>
    <button data-action="hide" class="auto">隐藏 ${icon('x')}</button></div>
    <div class="${listMode ? 'list' : 'grid'} samples">${samples
      .map(
        ([name, , tags], i) => `
      <button class="card" data-sample="${i}">${poster(globalThis.posters?.[i] || 'samples/' + i + '.jpg', 6)}
      <div class="meta"><strong>${name}</strong><small>${tags
        .split(' ')
        .map((t) => '#' + t)
        .join('　')}</small></div></button>`,
      )
      .join('')}</div>`
  $('results').innerHTML = html
}
function reset() {
  statusFilter = $('platformFilter').value = $('query').value = ''
  library()
}
$('query').oninput = $('platformFilter').onchange = library
$('filters').onclick = (e) => {
  const b = e.target.closest('button')
  if (b) {
    statusFilter = b.dataset.filter
    library()
  }
}
$('layout').onclick = () => {
  listMode = !listMode
  library()
}

function ledger() {
  const rows = tasks(records)
  if (!rows.length) {
    $('ledger').innerHTML = empty(
      '还没有投稿记录',
      '导入视频后，每个平台都会有一条独立记录。',
      'library',
      '前往视频库',
    )
    return
  }
  $('ledger').innerHTML =
    `<div class="subhead row">${rows.length} 条平台记录 · 已发布 ${rows.filter((t) => t.post.status === 'published').length} 条<small class="auto">点击标题更新状态与链接</small></div>
  <div class="scroll"><table><thead><tr>${['平台', '投稿标题', '状态', '计划时间', '作品链接', '操作'].map((t) => '<th>' + t + '</th>').join('')}</tr></thead><tbody>
  ${rows
    .map(
      ({ r, key, post: p }) => `<tr><td>${badge(key)}${platforms[key][0]}</td>
    <td><button data-id="${esc(r.id)}" data-key="${key}" class="ellipsis">${esc(p.title)}</button></td>
    <td><span class="state ${p.status}">${labels[p.status]}</span></td><td>${esc(p.schedule.replace('T', ' ') || '—')}</td>
    <td>${p.url && ClipModel.safeLink(p.url) ? `<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">查看作品 ${icon('arrow')}</a>` : '—'}</td>
    <td><button class="link" data-id="${esc(r.id)}" data-key="${key}">编辑</button></td></tr>`,
    )
    .join('')}
  </tbody></table></div>`
}
function calendar() {
  const rows = tasks(records)
    .filter((t) => t.post.schedule)
    .sort((a, b) => a.post.schedule.localeCompare(b.post.schedule))
  const day = new Date(month),
    today = dateKey(new Date())
  day.setDate(1 - ((month.getDay() + 6) % 7))
  let grid = Array.from('一二三四五六日', (x) => `<div class="weekday">周${x}</div>`).join('')
  for (let i = 0; i < 42; i++, day.setDate(day.getDate() + 1)) {
    const key = dateKey(day)
    grid += `<div class="${key === today ? 'today' : day.getMonth() === month.getMonth() ? '' : 'muted'}">${day.getDate()}
      ${rows
        .filter((t) => t.post.schedule.startsWith(key))
        .map(
          ({ r, key: k, post: p }) => `
      <button class="ellipsis state ${p.status}" data-id="${esc(r.id)}" data-key="${k}" title="${esc(p.title)} · ${labels[p.status]}">
      ${p.schedule.slice(11, 16)} ${platforms[k][0]} · ${esc(p.title)}</button>`,
        )
        .join('')}</div>`
  }
  $('calendar').innerHTML =
    `<div class="row subhead"><h2>${month.getFullYear()} 年 ${month.getMonth() + 1} 月</h2>
    <button class="secondary auto" data-month="-1">上月</button><button class="secondary" data-month="0">本月</button><button class="secondary" data-month="1">下月</button></div>
    <div class="scroll"><div class="month">${grid}</div></div>
    <div class="row wrap subhead">${Object.entries(labels)
      .map(([s, l]) => `<span class="state ${s}">${l}</span>`)
      .join('')}<small>在编辑作品时设置计划时间，仅供本地排期，不会自动发布。</small></div>`
}
document.querySelector('main').addEventListener(
  'click',
  handle(async (e) => {
    const b = e.target.closest('button')
    if (!b || importing || editing) return
    const d = b.dataset
    if (d.action === 'library') navigate('library')
    if (d.action === 'reset') reset()
    if (d.action === 'hide' || d.action === 'show') {
      hideSamples = d.action === 'hide'
      library()
      try {
        localStorage.setItem('hideSamples', hideSamples ? 'yes' : 'no')
      } catch {}
    }
    if (d.month !== undefined) {
      if (+d.month) month.setMonth(month.getMonth() + Number(d.month))
      else {
        month = new Date()
        month.setDate(1)
      }
      calendar()
    }
    if (d.sample !== undefined) await demo(Number(d.sample))
    if (d.id)
      await editor(
        records.find((r) => r.id === d.id),
        d.key,
      )
  }),
)

function makeRecord(file, meta) {
  const name =
    file.name
      .replace(/\.[^.]+$/, '')
      .slice(0, 160)
      .trim() || '未命名视频'
  return {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    name,
    filename: file.name,
    size: file.size,
    createdAt: now(),
    updatedAt: now(),
    ...meta,
    platforms: Object.fromEntries(keys.map((k) => [k, newPost(name)])),
  }
}
async function demo(i) {
  const [name, description, tags] = samples[i]
  const path = 'samples/' + i + '.webm'
  let blob
  if (globalThis.sampleData) {
    const data = atob(sampleData[i])
    blob = Uint8Array.from(data, (c) => c.charCodeAt(0))
  } else if (location.protocol === 'file:') {
    const link = document.createElement('a')
    link.download = name + '.webm'
    link.href = path
    link.click()
    report('本地源码版请将下载的示例视频拖入视频库。安装扩展或使用单文件版可直接编辑示例。')
    return
  } else {
    const response = await fetch(path)
    if (!response.ok) throw Error('没有找到示例素材。')
    blob = await response.blob()
  }
  const file = new File([blob], name + '.webm', { type: 'video/webm' })
  const record = makeRecord(file, await ClipLibrary.inspect(file))
  for (const p of Object.values(record.platforms))
    Object.assign(p, { description, tags: ClipModel.tags(tags) })
  await editor(record, 'bili', file)
}
async function importFiles(files) {
  if (importing || editing || !files.length) return
  importing = true
  $('add').disabled = $('drop').disabled = true
  navigate('library')
  reset()
  let ok = 0
  const failed = []
  try {
    for (const [i, file] of files.entries()) {
      report(`正在导入 ${i + 1} / ${files.length}　${file.name}`)
      try {
        if (
          !file.size ||
          !(/^video\//.test(file.type) || /\.(mp4|mov|m4v|webm|avi|mkv|flv|wmv)$/i.test(file.name))
        )
          throw Error('请选择非空视频文件')
        const record = makeRecord(file, await ClipLibrary.inspect(file))
        await ClipLibrary.save(record, { video: file })
        ok++
      } catch (err) {
        failed.push(file.name + ' · ' + err.message)
      }
    }
    await refresh()
    report(
      ['成功导入 ' + ok + ' 个视频。' + (ok ? '点击作品编辑文案与发布计划。' : ''), ...failed].join(
        '\n',
      ),
      !!failed.length,
    )
  } finally {
    importing = false
    $('add').disabled = $('drop').disabled = false
  }
}
$('add').onclick = $('drop').onclick = () => $('files').click()
$('files').onchange = handle((e) => {
  const files = Array.from(e.target.files)
  e.target.value = ''
  return importFiles(files)
})
window.ondragover = (e) => {
  e.preventDefault()
  if (!editing) $('drop').classList.add('over')
}
window.ondragleave = (e) => {
  if (!e.relatedTarget) $('drop').classList.remove('over')
}
window.ondrop = handle((e) => {
  e.preventDefault()
  $('drop').classList.remove('over')
  return importFiles([...e.dataTransfer.files])
})

// An editor holds an isolated draft. Save commits changed files together with metadata.
const fields = ['title', 'description', 'tags', 'status', 'url', 'schedule']
function current() {
  return editing.record.platforms[editing.key]
}
function showCover() {
  const thumb = editing.record.coverThumb
  $('coverImage').hidden = $('resetCover').hidden = $('getCover').hidden = !thumb
  if (thumb) $('coverImage').src = thumb
  else $('coverImage').removeAttribute('src')
}
function platformButtons() {
  const { record, key, choosing } = editing
  $('choose').textContent = choosing ? '完成选择' : '管理平台'
  $('platforms').innerHTML = keys
    .filter((k) => choosing || record.platforms[k])
    .map((k) => {
      const selected = choosing ? !!record.platforms[k] : k === key
      return `<button data-platform="${k}" class="${selected ? 'active' : ''}" aria-pressed="${selected}">${badge(k)}${platforms[k][0]}${choosing ? (selected ? ' ✓' : ' +') : ''}</button>`
    })
    .join('')
}
function hints() {
  $('count').textContent = Array.from($('title').value).length + ' 字'
  $('urlLabel').hidden = $('status').value !== 'published' && !$('url').value
}
function switchPost(key) {
  editing.key = key
  platformButtons()
  const post = current()
  for (const f of fields) $(f).value = f === 'tags' ? post.tags.join(' ') : post[f]
  hints()
  $('openPage').href = platforms[key][1]
  $('openPage').innerHTML = '打开' + platforms[key][0] + '投稿页' + icon('arrow')
  report()
}
async function editor(record, key, sample) {
  if (!record) throw Error('找不到此作品，请刷新后重试。')
  const [video, cover] = sample
    ? [sample, null]
    : await Promise.all(['video', 'cover'].map((kind) => ClipLibrary.file(record.id, kind)))
  if (!video) throw Error('源视频不可用，请检查本地存储。')
  if (editing) return
  editing = {
    record: structuredClone(record),
    video,
    cover,
    changed: false,
    isNew: !!sample,
    removed: {},
    choosing: false,
  }
  $('editTitle').textContent = sample ? '体验示例 · 保存后加入视频库' : '编辑作品'
  $('remove').hidden = !!sample
  $('workName').value = record.name
  $('player').src = URL.createObjectURL(video)
  $('info').textContent =
    record.filename +
    ' · ' +
    dimensions(record) +
    ' · ' +
    time(record.duration) +
    ' · ' +
    size(record.size)
  $('send').hidden = !ClipTransfer.available
  $('sendHint').textContent = ClipTransfer.available
    ? '先打开投稿页核对账号，再返回发送。平台可能立即上传视频。请在平台补充封面、标签并自行确认发布。'
    : '网页版请手动上传视频并粘贴文案。使用扩展版可尝试将视频和文案直接送到投稿页。'
  showCover()
  switchPost(key || Object.keys(record.platforms)[0])
  $('edit').showModal()
  $('edit').scrollTop = 0
}
function closeEditor() {
  if (!editing || editing.busy) return
  if (editing.changed && !confirm('放弃尚未保存的修改？')) return
  $('player').pause()
  URL.revokeObjectURL($('player').src)
  $('player').removeAttribute('src')
  $('player').load()
  $('edit').close()
  editing = null
}
$('close').onclick = closeEditor
$('edit').oncancel = (e) => {
  e.preventDefault()
  closeEditor()
}
window.addEventListener('beforeunload', (e) => {
  if (editing?.changed || editing?.busy || importing) {
    e.preventDefault()
    e.returnValue = true
  }
})
function changed() {
  editing.changed = true
  report()
}
$('workName').oninput = () => {
  editing.record.name = $('workName').value
  changed()
}
for (const f of fields) {
  $(f).oninput = () => {
    const v = $(f).value
    current()[f] = f === 'tags' ? ClipModel.tags(v) : f === 'url' ? v.trim() : v
    changed()
    hints()
  }
}
$('choose').onclick = () => {
  editing.choosing = !editing.choosing
  platformButtons()
}
$('platforms').onclick = (e) => {
  const k = e.target.closest('button')?.dataset.platform
  if (!k) return
  if (!editing.choosing) return switchPost(k)
  const ps = editing.record.platforms
  if (ps[k]) {
    if (Object.keys(ps).length === 1) return report('至少选择一个平台。', true)
    if (!confirm('保存后将移除' + platforms[k][0] + '的文案和记录，是否继续？')) return
    editing.removed[k] = ps[k]
    delete ps[k]
    if (k === editing.key) switchPost(Object.keys(ps)[0])
  } else {
    ps[k] = editing.removed[k] || newPost(editing.record.name)
    switchPost(k)
  }
  changed()
  platformButtons()
}
$('sync').onclick = () => {
  if (
    !Object.entries(editing.record.platforms).some(([k, p]) => k !== editing.key && p.status === 'draft')
  )
    return report('没有可同步的其他草稿。')
  if (
    !confirm('用当前标题、简介和标签覆盖其他平台的草稿文案？不会更改状态、排期、待发布或已发布的内容。')
  )
    return
  const n = ClipModel.sync(editing.record, editing.key)
  changed()
  report('已同步到 ' + n + ' 份草稿，请保存。')
}
function action(fn) {
  return handle(async (e) => {
    if (!editing || editing.busy) return
    const draft = editing
    draft.busy = true
    $('edit')
      .querySelectorAll('button,input,textarea,select')
      .forEach((b) => (b.disabled = true))
    try {
      await fn(e, draft)
    } finally {
      draft.busy = false
      $('edit')
        .querySelectorAll('button,input,textarea,select')
        .forEach((b) => (b.disabled = false))
      if (draft.exit) closeEditor()
    }
  })
}
function save(exit) {
  return action(async (e, d) => {
    ClipModel.validate(d.record)
    const assets = {}
    if (d.isNew) assets.video = d.video
    if (d.coverChanged) assets.cover = d.cover
    report('正在保存…')
    d.record = await ClipLibrary.save(
      { ...d.record, revision: crypto.randomUUID(), updatedAt: now() },
      assets,
      d.isNew ? undefined : d.record.revision,
    )
    d.isNew = d.coverChanged = d.changed = false
    $('remove').hidden = false
    $('editTitle').textContent = '编辑作品'
    await refresh()
    $('notice').hidden = true
    report('已保存到本地')
    d.exit = exit
  })
}
$('save').onclick = save(false)
$('finish').onclick = save(true)
$('remove').onclick = action(async (e, d) => {
  if (!confirm('删除本地作品、素材副本和全部平台记录？无法恢复。原始文件和平台内容不受影响。')) return
  await ClipLibrary.remove(d.record.id, d.record.revision)
  d.changed = false
  d.exit = true
  await refresh()
})
async function setCover(file) {
  if (file && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error('请选择 JPG、PNG 或 WebP 图片。')
  const thumb = file ? await ClipLibrary.thumbnail(file) : ''
  if (file && !thumb) throw Error('无法读取封面，请换一张图片。')
  editing.record.coverThumb = thumb
  editing.record.coverSize = file?.size || 0
  editing.cover = file
  editing.coverChanged = true
  changed()
  showCover()
}
$('pickCover').onclick = () => $('coverFile').click()
$('coverFile').onchange = action(async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (file) await setCover(file)
})
$('capture').onclick = action(async () => {
  const v = $('player')
  if (v.readyState < 2 || v.seeking) throw Error('请先播放视频或等待画面加载。')
  v.pause()
  const c = document.createElement('canvas')
  c.width = v.videoWidth
  c.height = v.videoHeight
  c.getContext('2d').drawImage(v, 0, 0)
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.94))
  if (!blob) throw Error('无法截取当前帧。')
  await setCover(new File([blob], 'cover.jpg', { type: blob.type }))
})
$('resetCover').onclick = action(() => setCover(null))
$('getCover').onclick = handle(() => download(editing.cover, editing.cover.name))
for (const b of document.querySelectorAll('[data-copy]')) {
  b.onclick = handle(async () => {
    const p = current(),
      f = b.dataset.copy
    const text = f === 'all' ? ClipModel.caption(p) : f === 'tags' ? ClipModel.hashtags(p) : p[f]
    if (!text) return report('请先填写文案。')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      throw Error('无法访问剪贴板，请选中内容手动复制。')
    }
    report('已复制到剪贴板')
  })
}
function pack(full) {
  return action(async (e, d) => {
    ClipModel.validate(d.record)
    const options = full ? { video: d.video, cover: d.cover } : {}
    options.onProgress = (n) => report('正在整理投稿包 ' + Math.round(n) + '%')
    const blob = await ClipPack.build(d.record, options)
    download(blob, d.record.name.slice(0, 60) + (full ? '-投稿包' : '-文案') + '.zip')
    report('已生成 ' + size(blob) + ' 的 ZIP 文件')
  })
}
$('zip').onclick = pack(true)
$('textZip').onclick = pack(false)
$('send').onclick = action(async (e, d) => {
  const name = platforms[d.key][0],
    p = current()
  if (!p.title.trim()) throw Error('请填写当前平台标题。')
  if (
    !confirm(
      `确认已在${name}核对投稿账号？\n\n将发送「${d.video.name}」和当前标题、简介。平台可能立即开始上传视频。请在页面检查并自行发布。`,
    )
  )
    return
  report('正在连接投稿页…')
  report(
    await ClipTransfer.send({
      platform: d.key,
      video: d.video,
      cover: d.cover,
      ...p,
      onProgress: (s) => report(s),
    }),
  )
})
handle(refresh)()
