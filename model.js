// Pure workflow rules shared by the UI and the regression tests.
;(() => {
  'use strict'
  const platforms = {
    bili: ['哔哩哔哩', 'https://member.bilibili.com/platform/upload/video/frame'],
    douyin: ['抖音', 'https://creator.douyin.com/creator-micro/content/upload'],
    red: ['小红书', 'https://creator.xiaohongshu.com/publish/publish?source=official&target=video'],
    ks: ['快手', 'https://cp.kuaishou.com/article/publish/video'],
  }
  const labels = { draft: '草稿', ready: '待发布', published: '已发布' }
  const tags = (s) => [...new Set(s.split(/[\s,，#＃、]+/u).filter(Boolean))]
  const hashtags = (p) => p.tags.map((t) => '#' + t).join(' ')
  const caption = (p) => [p.title, p.description, hashtags(p)].filter(Boolean).join('\n\n')
  const newPost = (title) => ({
    title,
    description: '',
    tags: [],
    schedule: '',
    status: 'draft',
    url: '',
  })
  function match(record, status, platform, search) {
    const q = search.trim().toLowerCase()
    return Object.entries(record.platforms).some(
      ([k, p]) =>
        (!status || p.status === status) &&
        (!platform || k === platform) &&
        [record.name, record.filename, platforms[k][0], caption(p)].some((s) =>
          s.toLowerCase().includes(q),
        ),
    )
  }
  function safeLink(s) {
    if (!s) return true
    try {
      const u = new URL(s)
      return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password
    } catch {
      return false
    }
  }
  function validate(record) {
    if (!record.name.trim()) throw Error('请填写作品名称')
    if (!Object.keys(record.platforms).length) throw Error('请至少选择一个投稿平台')
    for (const [key, p] of Object.entries(record.platforms)) {
      const name = platforms[key][0]
      if (!p.title.trim()) throw Error(name + '的标题不能为空')
      if (!safeLink(p.url)) throw Error(name + '的链接需使用 http 或 https，且不能含账号密码')
    }
  }
  function sync(record, from) {
    const { title, description, tags } = record.platforms[from]
    let n = 0
    for (const [key, p] of Object.entries(record.platforms)) {
      if (key === from || p.status !== 'draft') continue
      Object.assign(p, { title, description, tags: [...tags] })
      n++
    }
    return n
  }
  function tasks(records) {
    return records.flatMap((r) => Object.entries(r.platforms).map(([key, post]) => ({ r, key, post })))
  }
  const pad = (n) => String(n).padStart(2, '0')
  const dateKey = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
  globalThis.ClipModel = {
    platforms,
    labels,
    tags,
    hashtags,
    caption,
    newPost,
    match,
    safeLink,
    validate,
    sync,
    tasks,
    pad,
    dateKey,
  }
})()
