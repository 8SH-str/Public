/* Local media library. No files are read into JS buffers during storage. */
;(() => {
  'use strict'

  let connection

  function openLibrary() {
    if (connection) return connection
    const opening = new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB，请换用 Chrome 或 Edge。'))
        return
      }
      const request = indexedDB.open('clipdeck', 1)
      let blocked = false
      request.onupgradeneeded = () => {
        const db = request.result
        db.createObjectStore('records', { keyPath: 'id' })
        db.createObjectStore('assets') // Composite keys [record ID, 'video' | 'cover'].
      }
      request.onblocked = () => {
        blocked = true
        reject(new Error('素材库正在升级，请关闭其他 ClipDeck 标签页后重试。'))
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        if (blocked) {
          db.close()
          return
        }
        db.onversionchange = db.onclose = () => {
          db.close()
          if (connection === opening) connection = undefined
        }
        resolve(db)
      }
    })
    connection = opening
    opening.catch(() => {
      if (connection === opening) connection = undefined
    })
    return opening
  }

  function storageError(error) {
    switch (error?.name) {
      case 'QuotaExceededError':
        return new Error('本地存储空间不足，请释放磁盘或浏览器存储空间后重试。', { cause: error })
      case 'SecurityError':
      case 'NotAllowedError':
        return new Error('浏览器已禁用本地存储，请检查站点权限。', { cause: error })
      case 'AbortError':
      case 'UnknownError':
      case 'InvalidStateError':
        return new Error('素材库操作中断，请检查磁盘空间、素材文件和浏览器权限后重试。', {
          cause: error,
        })
      default:
        return error
    }
  }

  // Enqueue all requests synchronously. A successful put alone does not mean
  // the transaction committed, especially when writing large video files.
  async function run(stores, mode, enqueue) {
    try {
      const db = await openLibrary()
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(stores, mode)
        tx.onabort = () => reject(tx.error || new DOMException('', 'AbortError'))
        try {
          const request = enqueue(tx)
          tx.oncomplete = () => resolve(request?.result)
        } catch (error) {
          tx.abort()
          reject(error)
        }
      })
    } catch (error) {
      throw storageError(error)
    }
  }

  function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('缺少有效的素材编号。')
  }

  function list() {
    return run('records', 'readonly', (tx) => tx.objectStore('records').getAll())
  }

  async function file(id, kind) {
    validateId(id)
    if (kind !== 'video' && kind !== 'cover') throw new TypeError('素材类型无效。')
    return (await run('assets', 'readonly', (tx) => tx.objectStore('assets').get([id, kind]))) ?? null
  }

  // Read and compare in the write transaction to avoid stale saves from another tab.
  async function write(id, expected, change) {
    let conflict = false
    try {
      await run(['records', 'assets'], 'readwrite', (tx) => {
        if (expected === undefined) return change(tx)
        const check = tx.objectStore('records').get(id)
        check.onsuccess = () => {
          if (check.result?.revision !== expected) {
            conflict = true
            tx.abort()
          } else {
            change(tx)
          }
        }
      })
    } catch (error) {
      if (conflict) throw new Error('其他窗口已修改或删除此作品。请先导出当前文案，再刷新页面。')
      throw error
    }
  }

  async function save(record, assets = {}, expected) {
    validateId(record?.id)
    const snapshot = structuredClone(record)
    const updates = Object.entries(assets)
    for (const [kind, value] of updates) {
      if (kind === 'cover' && value === null) continue
      if ((kind !== 'video' && kind !== 'cover') || !(value instanceof File)) {
        throw new TypeError('请选择有效的视频或封面文件。')
      }
    }
    await write(snapshot.id, expected, (tx) => {
      tx.objectStore('records').put(snapshot)
      const store = tx.objectStore('assets')
      for (const [kind, value] of updates) {
        const key = [snapshot.id, kind]
        if (value === null) store.delete(key)
        else store.put(value, key)
      }
    })
    return snapshot
  }

  async function remove(id, expected) {
    validateId(id)
    await write(id, expected, (tx) => {
      tx.objectStore('records').delete(id)
      const store = tx.objectStore('assets')
      store.delete([id, 'video'])
      store.delete([id, 'cover'])
    })
  }

  function drawPreview(source, width, height) {
    if (!width || !height) return ''
    const scale = Math.min(1, 480 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.8)
  }

  async function thumbnail(imageFile) {
    if (!(imageFile instanceof Blob) || !imageFile.size) return ''
    const url = URL.createObjectURL(imageFile)
    const image = new Image()
    let timer
    try {
      image.src = url
      await Promise.race([
        image.decode(),
        new Promise((_, reject) => {
          timer = setTimeout(reject, 10000)
        }),
      ])
      return drawPreview(image, image.naturalWidth, image.naturalHeight)
    } catch {
      return ''
    } finally {
      clearTimeout(timer)
      image.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }

  async function inspect(videoFile) {
    const data = { duration: 0, width: 0, height: 0, thumb: '' }
    if (!(videoFile instanceof Blob) || !videoFile.size) return data
    const video = document.createElement('video')
    const url = URL.createObjectURL(videoFile)
    let timer
    try {
      video.muted = true
      video.preload = 'auto'
      const ready = await new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), 15000)
        video.onerror = () => resolve(false)
        video.onloadedmetadata = () => {
          data.width = video.videoWidth
          data.height = video.videoHeight
          if (Number.isFinite(video.duration)) data.duration = video.duration
          if (!data.width || !data.height) return resolve(false)
          // Avoid black lead-ins when the source can seek.
          if (data.duration > 0.25 && video.seekable.length) {
            try {
              video.currentTime = Math.min(1, data.duration * 0.15)
            } catch {
              // Fall back to the first decodable frame.
            }
          }
        }
        video.onloadeddata = video.onseeked = () => {
          if (!video.seeking && video.readyState >= 2) resolve(true)
        }
        video.src = url
      })
      if (ready) data.thumb = drawPreview(video, data.width, data.height)
    } catch {
      // Keep any available metadata if decoding or drawing the frame fails.
    } finally {
      clearTimeout(timer)
      video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
    return data
  }

  globalThis.ClipLibrary = Object.freeze({ list, save, file, remove, inspect, thumbnail })
})()
