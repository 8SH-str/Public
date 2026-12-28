// Local, dependency-free export. Store media unchanged and reuse its Blob in the ZIP.
;(function () {
  'use strict'

  const platforms = { bili: '哔哩哔哩', douyin: '抖音', red: '小红书', ks: '快手' }
  const statuses = { draft: '草稿', ready: '待发布', published: '已发布' }
  const encoder = new TextEncoder()
  const bom = '\uFEFF'
  const crlf = '\r\n'

  // Never serialize the entire library record, which can contain thumbnails and local state.
  function metadata(record) {
    const result = { platforms: {} }
    for (const key of [
      'id',
      'name',
      'filename',
      'size',
      'width',
      'height',
      'duration',
      'createdAt',
      'updatedAt',
    ]) {
      const value = record[key]
      if (typeof value === 'string' || Number.isFinite(value)) result[key] = value
    }
    for (const key of Object.keys(platforms)) {
      const entry = record.platforms?.[key]
      if (!entry) continue
      const copy = {}
      for (const field of ['title', 'description', 'url', 'schedule']) {
        copy[field] = typeof entry[field] === 'string' ? entry[field] : ''
      }
      copy.tags = Array.isArray(entry.tags) ? entry.tags.filter((tag) => typeof tag === 'string') : []
      copy.status = Object.hasOwn(statuses, entry.status) ? entry.status : 'draft'
      result.platforms[key] = copy
    }
    return result
  }

  function hashtags(tags) {
    return tags
      .map((tag) => tag.trim().replace(/^[#＃]+/u, ''))
      .filter(Boolean)
      .map((tag) => '#' + tag)
      .join(' ')
  }

  function cell(value) {
    let text = String(value ?? '').replaceAll('\0', '')
    // Quoting alone doesn't prevent spreadsheets from evaluating a formula.
    if (/^[\s\p{Cf}\p{Cc}]*[=+@\-＝＋＠－\t\n\r]/u.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }

  function csv(records) {
    const rows = [
      [
        '作品',
        '平台',
        '状态',
        '计划时间（本地）',
        '作品链接',
        '标题',
        '简介',
        '标签',
        '视频文件',
        '字节数',
        '宽度',
        '高度',
        '时长（秒）',
        '创建时间',
        '更新时间',
        '作品 ID',
      ],
    ]
    for (const source of records) {
      const item = metadata(source)
      for (const [key, p] of Object.entries(item.platforms)) {
        rows.push([
          item.name,
          platforms[key],
          statuses[p.status],
          p.schedule,
          p.url,
          p.title,
          p.description,
          hashtags(p.tags),
          item.filename,
          item.size,
          item.width,
          item.height,
          item.duration,
          item.createdAt,
          item.updatedAt,
          item.id,
        ])
      }
    }
    return bom + rows.map((row) => row.map(cell).join(',')).join(crlf) + crlf
  }

  function caption(p) {
    return (
      bom +
      [
        '【标题】',
        p.title,
        '',
        '【简介】',
        p.description,
        '',
        '【标签】',
        hashtags(p.tags),
        '',
        '【发布记录】',
        '状态：' + statuses[p.status],
        '计划时间（本地）：' + (p.schedule.replace('T', ' ') || '未设置'),
        '作品链接：' + (p.url || '未填写'),
        '',
      ]
        .join('\n')
        .replace(/\r\n?|\n/g, crlf)
    )
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
    return value
  })

  async function crc32(blob, advance) {
    const chunk = 2 * 1024 * 1024
    let crc = -1
    for (let start = 0; start < blob.size; start += chunk) {
      const bytes = new Uint8Array(await blob.slice(start, start + chunk).arrayBuffer())
      for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255]
      advance(bytes.length)
    }
    return (crc ^ -1) >>> 0
  }

  // ZIP32 headers, little-endian. Bit 11 marks UTF-8 names, method 0 means stored.
  function headers(entry, checksum, offset, now) {
    const { name, data } = entry
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true)
    local.setUint16(10, (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), true)
    local.setUint16(
      12,
      ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(),
      true,
    )
    local.setUint32(14, checksum, true)
    local.setUint32(18, data.size, true)
    local.setUint32(22, data.size, true)
    local.setUint16(26, name.length, true)

    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(4, 20, true)
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4), 6)
    central.setUint32(42, offset, true)
    return { local, central }
  }

  async function zip(entries, onProgress) {
    const total = entries.reduce((sum, { data }) => sum + data.size, 0)
    const overhead = entries.reduce((sum, { name }) => sum + 30 + 46 + name.length * 2, 22)
    if (total + overhead >= 0xffffffff) {
      throw new RangeError('投稿包超过 ZIP32 上限（约 4 GiB），请单独导出文案并另存原视频。')
    }
    let done = 0
    let progress = 0
    onProgress?.(0)
    function advance(count) {
      done += count
      const percent = Math.floor((done * 99) / total)
      if (progress !== percent) onProgress?.((progress = percent))
    }

    const now = new Date()
    const files = []
    const directory = []
    let offset = 0
    let dirSize = 0
    for (const entry of entries) {
      const checksum = await crc32(entry.data, advance)
      const { local, central } = headers(entry, checksum, offset, now)
      files.push(local, entry.name, entry.data)
      directory.push(central, entry.name)
      offset += local.byteLength + entry.name.length + entry.data.size
      dirSize += central.byteLength + entry.name.length
    }
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0, 0x06054b50, true)
    end.setUint16(8, entries.length, true)
    end.setUint16(10, entries.length, true)
    end.setUint32(12, dirSize, true)
    end.setUint32(16, offset, true)
    const archive = new Blob([...files, ...directory, end], { type: 'application/zip' })
    onProgress?.(100)
    return archive
  }

  // Do not turn an arbitrary local filename into an archive path or executable extension.
  function extension(name, kind) {
    const ext = name?.split('.').pop().toLowerCase()
    const allowed =
      kind === 'video'
        ? ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', 'flv', 'mpeg', 'mpg', 'wmv', 'ts', '3gp']
        : ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp', 'heic']
    return allowed.includes(ext) ? ext : 'bin'
  }

  async function build(record, { video, cover, onProgress } = {}) {
    const item = metadata(record)
    const entries = []
    function add(path, data) {
      entries.push({
        name: encoder.encode(path),
        data: typeof data === 'string' ? new Blob([data]) : data,
      })
    }
    if (video) add('素材/视频.' + extension(video.name || item.filename, 'video'), video)
    if (cover) add('素材/封面.' + extension(cover.name, 'cover'), cover)
    for (const [key, p] of Object.entries(item.platforms))
      add('文案/' + platforms[key] + '.txt', caption(p))
    add('清单.json', JSON.stringify(item, null, 2) + crlf)
    add('发布台账.csv', csv([item]))
    return zip(entries, onProgress)
  }

  const api = { build, csv }
  if (typeof window !== 'undefined') window.ClipPack = api
  if (typeof module !== 'undefined') module.exports = api
})()
