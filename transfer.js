/* One user-initiated handoff per call. No account APIs, background watchers or form submission. */
;(() => {
  'use strict'

  const routes = {
    bili: ['https://member.bilibili.com', '/platform/upload/video/frame'],
    douyin: [
      'https://creator.douyin.com',
      '/creator-micro/content/upload',
      '/creator-micro/content/post/video',
    ],
    red: ['https://creator.xiaohongshu.com', '/publish/publish'],
    ks: ['https://cp.kuaishou.com', '/article/publish/video'],
  }
  const available =
    location.protocol === 'chrome-extension:' && Boolean(globalThis.chrome?.scripting?.executeScript)
  const chunkBytes = 2 * 1024 * 1024

  // Serialized by Chrome. Only the isolated extension world can see the session.
  function begin(id, url, name, type) {
    if (location.href !== url) return '投稿页地址已变，请重新核对目标。'
    if (globalThis.clipDeckSession) return '这个页面正在接收素材，请稍后再试。'

    // Some uploaders embed their form in a same-origin frame.
    const docs = [document]
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.contentDocument) docs.push(frame.contentDocument)
    }
    const inputs = docs
      .flatMap((doc) => [...doc.querySelectorAll('input[type="file"]')])
      .filter((input) => {
        if (input.disabled || input.webkitdirectory) return false
        const accept = input.accept.toLowerCase()
        if (!accept || accept === '*/*')
          return /视频|video/i.test(input.getAttribute('aria-label') || input.name)
        return accept.split(',').some((raw) => {
          const item = raw.trim()
          if (/^\.(mp4|mov|m4v|webm|avi|mkv|flv|wmv)$/.test(item))
            return name.toLowerCase().endsWith(item)
          return item === 'video/*' || (item.startsWith('video/') && item === type)
        })
      })
    if (!inputs.length) return '未找到兼容的视频选择框，请登录并切到视频投稿页，或手动选择视频。'
    if (inputs.length !== 1 || inputs[0].files.length)
      return '选择框不唯一或已有视频，请在空白投稿页操作。'

    const session = {
      id,
      url,
      input: inputs[0],
      parts: [],
      size: 0,
      resetTimer() {
        clearTimeout(this.timer)
        this.timer = setTimeout(() => this.close(), 120000)
      },
      close() {
        clearTimeout(this.timer)
        this.parts.length = 0
        if (globalThis.clipDeckSession === this) delete globalThis.clipDeckSession
      },
    }
    globalThis.clipDeckSession = session
    session.resetTimer()
    return ''
  }

  function append(id, offset, base64) {
    const session = globalThis.clipDeckSession
    if (!session || session.id !== id || session.size !== offset || location.href !== session.url)
      return false
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    // Store Blob parts so JS does not need one contiguous buffer for the entire video.
    session.parts.push(new Blob([bytes]))
    session.size += bytes.length
    session.resetTimer()
    return true
  }

  function release(id) {
    if (globalThis.clipDeckSession?.id === id) globalThis.clipDeckSession.close()
    return true
  }

  function deliver(id, name, type, size, lastModified) {
    const session = globalThis.clipDeckSession
    if (!session || session.id !== id || session.size !== size || location.href !== session.url)
      return false
    const input = session.input
    if (!input.isConnected || input.disabled || !input.ownerDocument.defaultView || input.files.length)
      return false
    const data = new DataTransfer()
    data.items.add(new File(session.parts, name, { type, lastModified }))
    session.close()
    input.files = data.files
    if (input.files[0]?.size !== size) return false
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }

  // Only write empty, visible and clearly labelled fields. Never replace an existing draft.
  async function fillText(url, title, description) {
    const done = { title: false, description: false }
    const fields = [
      ['title', title, /标题|\btitle\b/i],
      ['description', description, /简介|描述|正文|作品介绍|相关信息|\bdescription\b/i],
    ].filter(([, value]) => value)
    for (let attempt = 0; attempt < 6 && location.href === url; attempt++) {
      const docs = [
        document,
        ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument).filter(Boolean),
      ]
      const selector = 'input[type="text"],input:not([type]),textarea,[contenteditable="true"]'
      const controls = docs
        .flatMap((doc) => [...doc.querySelectorAll(selector)])
        .filter(
          (el) =>
            !el.disabled &&
            !el.readOnly &&
            el.getClientRects().length &&
            !el.closest('[aria-hidden="true"]'),
        )
      for (const [key, value, pattern] of fields) {
        if (done[key] || location.href !== url) continue
        const matches = controls.filter((el) => {
          const hint = ['placeholder', 'aria-label', 'name', 'data-placeholder'].map((attr) =>
            el.getAttribute(attr),
          )
          hint.push(el.querySelector('[data-placeholder]')?.getAttribute('data-placeholder'))
          return pattern.test(hint.join(' '))
        })
        if (matches.length !== 1) continue
        const el = matches[0]
        if (el.isContentEditable) {
          if (el.textContent.trim() || el.querySelector('img,video,a,[contenteditable="false"]'))
            continue
          const p = el.querySelector('p') || el
          p.textContent = value
        } else {
          if (el.value || (el.maxLength >= 0 && value.length > el.maxLength)) continue
          const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set
          if (!setter) continue
          setter.call(el, value)
        }
        el.dispatchEvent(
          new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }),
        )
        el.dispatchEvent(new Event('change', { bubbles: true }))
        done[key] = (el.isContentEditable ? el.textContent : el.value) === value
      }
      if (fields.every(([key]) => done[key]) || attempt === 5) break
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return done
  }

  async function encode(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    if (bytes.toBase64) return bytes.toBase64()
    let binary = ''
    for (let i = 0; i < bytes.length; i += 16384) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
    }
    return btoa(binary)
  }

  async function send({ platform, video, cover, title, description, tags = [], onProgress = () => {} }) {
    if (!available) throw new Error('请安装并从工具栏打开 ClipDeck 扩展，或手动上传并粘贴文案。')
    if (!Object.hasOwn(routes, platform)) throw new Error('不支持此平台。')
    if (
      !video?.size ||
      !video.name ||
      !(video.type?.startsWith('video/') || /\.(mp4|mov|m4v|webm|avi|mkv|flv|wmv)$/i.test(video.name))
    ) {
      throw new Error('请先选择有效的视频文件。')
    }

    const [origin, ...paths] = routes[platform]
    const pattern = origin + '/*'
    const granted = await chrome.permissions.request({ origins: [pattern] }).catch(() => false)
    if (!granted) throw new Error('请点击发送并允许访问所选投稿网站，或改用手动上传。')
    const tabs = (await chrome.tabs.query({ url: pattern })).filter((tab) => {
      if (!tab.url) return false
      const url = new URL(tab.url)
      if (
        platform === 'red' &&
        url.searchParams.has('target') &&
        url.searchParams.get('target') !== 'video'
      )
        return false
      return url.origin === origin && paths.includes(url.pathname.replace(/\/$/, ''))
    })
    if (!tabs.length) throw new Error('请先打开该平台的视频投稿页，登录并核对账号。')
    if (tabs.length !== 1) throw new Error('检测到多个投稿页，请只保留一个目标页面。')
    const [tab] = tabs
    if (tab.pendingUrl || tab.discarded || tab.frozen)
      throw new Error('请打开投稿页，等待加载完成后重试。')

    const id = crypto.randomUUID()
    const target = { tabId: tab.id }
    const execute = async (func, ...args) => {
      const [output] = await chrome.scripting.executeScript({ target, func, args })
      if (!output?.documentId || output.result === undefined) throw new Error('页面不可用')
      target.documentIds = [output.documentId]
      return output.result
    }
    const issue = await execute(begin, id, tab.url, video.name, video.type).catch(
      () => '无法访问投稿页，请刷新页面或手动上传。',
    )
    if (issue) throw new Error(issue)

    let dispatching = false
    try {
      for (let offset = 0; offset < video.size; offset += chunkBytes) {
        const part = video.slice(offset, offset + chunkBytes)
        if (!(await execute(append, id, offset, await encode(part)))) throw new Error()
        onProgress('传送至投稿页 ' + Math.floor(((offset + part.size) / video.size) * 100) + '%')
      }
      dispatching = true
      if (!(await execute(deliver, id, video.name, video.type, video.size, video.lastModified)))
        throw new Error()
    } catch {
      await execute(release, id).catch(() => {})
      throw new Error(
        dispatching
          ? '无法确认视频是否已送达，请先检查投稿页，避免重复上传。'
          : '传送中断，请核对文件和投稿页后重试，或手动上传。',
      )
    }

    onProgress('已送入视频，正在查找文案字段…')
    const filled = await execute(fillText, tab.url, title, description).catch(() => ({}))
    const sent = ['视频'],
      manual = []
    if (title) (filled.title ? sent : manual).push('标题')
    if (description) (filled.description ? sent : manual).push('简介')
    if (tags.length) manual.push('标签')
    if (cover) manual.push('封面')
    return (
      '已填入' +
      sent.join('、') +
      '。' +
      (manual.length ? '请手动设置' + manual.join('、') + '。' : '') +
      '请在投稿页核对账号、上传结果和文案后自行发布。'
    )
  }

  globalThis.ClipTransfer = Object.freeze({ available, send })
})()
