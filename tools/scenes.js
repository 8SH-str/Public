// Original generative scenery for the three bundled examples. No external assets.
const canvas = document.querySelector('canvas'),
  c = canvas.getContext('2d')
const W = 960,
  H = 540,
  tau = 2 * Math.PI
const { sin, cos } = Math
let seed
function rand() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647
}
function rect(x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}
function oval(x, y, a, b, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, a, b, 0, 0, tau)
  c.fill()
}
function poly(color, ...points) {
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.closePath()
  c.fill()
}
function gradient(y, end, ...colors) {
  const g = c.createLinearGradient(0, y, 0, end)
  colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s))
  return g
}
function ridge(color, base, a, phase) {
  let h = 0
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0, H)
  for (let x = 0; x <= W; x += 3) {
    h = h * 0.84 + rand() * 8 - 4
    c.lineTo(
      x,
      base + a * (0.67 * sin(x * 0.008 + phase) + 0.22 * cos(x * 0.019) + 0.11 * sin(x * 0.055)) + h,
    )
  }
  c.lineTo(W, H)
  c.fill()
}
function pine(x, y, h, color) {
  rect(x - h * 0.013, y - h, h * 0.026, h, color)
  for (let j = 0; j < 11; j++) {
    const w = h * (0.026 + j * 0.011),
      b = y - h * (0.97 - j * 0.09)
    poly(
      color,
      x,
      b - 0.16 * h,
      x - w * (0.8 + rand() * 0.5),
      b + 0.08 * h,
      x,
      b + 0.045 * h,
      x + w * (0.8 + rand() * 0.5),
      b + 0.08 * h,
    )
  }
}
function hill(left, color, base, height, trees) {
  c.save()
  if (!left) {
    c.translate(W, 0)
    c.scale(-1, 1)
  }
  for (let x = 0; x <= 490; x += 2) {
    const y = base - height * (1 - x / 490) ** 2 + sin(x / 23) * 5 + rand() * 5
    rect(x, y, 3, H - y, color)
    if (trees && rand() < 0.44) pine(x, y + 9, (0.45 + rand()) * (1 - x / 490) * trees, color)
  }
  c.restore()
}
function scene(i, t) {
  seed = 2345
  const sky = [
    ['#4858a2', '#ff8974', '#ffdf97'],
    ['#007bd5', '#63cdfd', '#fffbdc'],
    ['#10164c', '#6345b4', '#ffa8bb'],
  ][i]
  rect(0, 0, W, H, gradient(0, 340, ...sky))
  const [sx, sy, r] = [
    [638, 181 - 20 * sin(t), 64],
    [245, 121, 48],
    [596, 133 + 9 * cos(t), 68],
  ][i]
  const halo = c.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 3)
  halo.addColorStop(0, '#fffdaa99')
  halo.addColorStop(1, '#ffd7a900')
  rect(0, 0, W, 360, halo)
  oval(sx, sy, r, r, i === 2 ? '#fff4ed' : '#fff7c8')
  if (i === 2) {
    for (let k = 0; k < 210; k++) {
      c.globalAlpha = 0.55 + 0.4 * cos(k + t * 2)
      oval(rand() * W, rand() * 240, rand() * 1.8, 1.2, 'white')
    }
    c.globalAlpha = 1
  }
  for (let k = 0; k < 24; k++) {
    const x = rand() * 1160 - 100 + 25 * sin(t + k),
      y = 35 + rand() * 198
    if (i === 1) {
      for (let j = 0; j < 22; j++) {
        const u = rand() - 0.5
        oval(x + u * 156, y, 12 + rand() * 27, 3 + rand() * 70 * (0.5 - Math.abs(u)), '#ffffff66')
      }
    } else oval(x, y, rand() * 141, rand() * 4, '#ffdec538')
  }
  ridge(i === 1 ? '#5aafc2' : i === 2 ? '#785aa2' : '#ce6a71', 263, 66, 2.1)
  if (i === 0) {
    poly('#a14d63', 12, 340, 296, 95, 555, 340)
    poly('#713e61', 296, 95, 555, 340, 284, 302, 318, 245, 290, 223, 304, 195, 275, 186)
    poly('#ffc19a', 166, 208, 296, 95, 277, 155, 234, 183, 254, 156)
    poly('#ffdfb9', 296, 95, 381, 176, 335, 149, 341, 168, 315, 142, 305, 174, 293, 124, 275, 146)
  }
  ridge(['#713e60', '#308b9f', '#433474'][i], 299, 41, 3.5)
  hill(true, ['#452c52', '#126075', '#292055'][i], 352, 124, i === 1 ? 0 : 63)
  hill(false, ['#492648', '#116375', '#211951'][i], 354, 91, i === 1 ? 0 : 53)
  const water = [
    ['#ffae7b', '#b7506a', '#442d57'],
    ['#0488b6', '#08c4cb', '#88f0d7'],
    ['#d396ce', '#6b57a9', '#292659'],
  ][i]
  rect(0, 342, W, H, gradient(342, 540, ...water))
  for (let j = 0; j < 900; j++) {
    let x = rand() * W,
      y = rand() ** 1.6 * 198
    if (j < 250) x = sx + (rand() - 0.5) * (r * 2 + y * 0.6)
    const light = Math.abs(x - sx) < r * (0.9 + rand() * 0.5)
    rect(
      x + sin(y * 0.09 + t * 2 + j) * 12,
      y + 342,
      rand() * (10 + y * 0.24),
      1 + rand() * y * 0.012,
      light ? '#fff9cda0' : '#ffffff42',
    )
  }
  if (i === 1) {
    // Coastal headland, lighthouse and wind-driven sails.
    poly('#165866', 625, 368, 690, 306, 810, 285, 960, 231, 960, 381)
    poly('#3d9564', 628, 364, 675, 302, 725, 301, 795, 275, 855, 288, 960, 219, 960, 277, 777, 315)
    poly('#fff7db', 711, 305, 724, 171, 756, 171, 768, 305)
    poly('#e2b9a2', 744, 171, 756, 171, 768, 305, 747, 305)
    poly('#ed513e', 719, 211, 760, 211, 763, 245, 716, 245)
    rect(726, 142, 28, 26, '#324357')
    rect(732, 145, 16, 16, '#ffdd83')
    rect(715, 165, 50, 9, '#264860')
    poly('#f24a30', 717, 142, 740, 121, 763, 142)
    rect(734, 267, 12, 38, '#284556')
    for (let k = 0; k < 2; k++) {
      c.save()
      c.translate(330 + 180 * k + 30 * sin(t + k), 432 - 45 * k + 3 * sin(t * 3))
      c.scale(1 - k * 0.54, 1 - k * 0.54)
      poly('#fffdf3', 0, -126, 0, -13, -69, -13)
      poly('#ffb153', 6, -105, 6, -13, 51, -13)
      poly('#194461', -78, -8, 61, -8, 44, 5, -63, 5)
      c.restore()
    }
  } else {
    hill(false, i === 2 ? '#100e36' : '#201835', 579, 135, 129)
    hill(true, i === 2 ? '#141337' : '#251938', 571, 159, 194)
  }
  if (i === 2) {
    for (let k = 0; k < 48; k++) {
      const x = rand() * W,
        y = rand() * 540
      oval(x + 7 * cos(k + t), y + 13 * sin(k + t), 2.5, 2.5, '#fff7c9')
      oval(x + 7 * cos(k + t), y + 13 * sin(k + t), 7, 7, '#ffbf6a33')
    }
  } else {
    for (let k = 0; k < 7; k++) {
      const x = 460 + rand() * 180 + 43 * sin(t),
        y = 98 + rand() * 93 + 9 * cos(t + k)
      const a = 5 * sin(t * 4 + k)
      poly(
        '#372749',
        x - 13,
        y + a,
        x - 6,
        y - 3,
        x,
        y,
        x + 6,
        y - 3,
        x + 13,
        y + a,
        x + 6,
        y - 1,
        x,
        y + 3,
        x - 6,
        y - 1,
      )
    }
  }
}
const dataURL = (blob) =>
  new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(blob)
  })
async function render(i) {
  scene(i, 0)
  const poster = canvas.toDataURL('image/jpeg', 0.92).split(',')[1]
  const stream = canvas.captureStream(24)
  const recorder = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp9',
    videoBitsPerSecond: 1800000,
  })
  const chunks = []
  recorder.ondataavailable = (e) => chunks.push(e.data)
  const done = new Promise((resolve) => (recorder.onstop = resolve))
  recorder.start()
  const start = performance.now()
  do {
    scene(i, (tau * (performance.now() - start)) / 6000)
    await new Promise(requestAnimationFrame)
  } while (performance.now() - start < 6000)
  recorder.stop()
  await done
  stream.getTracks().forEach((track) => track.stop())
  return [poster, await dataURL(new Blob(chunks))]
}
document.querySelectorAll('button').forEach(
  (button, i) =>
    (button.onclick = async () => {
      for (const [j, format] of (await render(i)).entries()) {
        const a = document.createElement('a')
        a.download = i + (j ? '.webm' : '.jpg')
        a.href = 'data:application/octet-stream;base64,' + format
        a.click()
      }
    }),
)
scene(0, 0)
