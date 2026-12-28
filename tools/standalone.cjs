// Bundle a self-contained web edition for use without an extension or server.
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const base64 = (file) => fs.readFileSync(path.join(root, file), 'base64')
const image = (file, type) => 'data:image/' + type + ';base64,' + base64(file)
const videos = [0, 1, 2].map((i) => base64('samples/' + i + '.webm'))
const posters = [0, 1, 2].map((i) => image('samples/' + i + '.jpg', 'jpeg'))
const css = read('app.css').replaceAll('icons/stack.svg', image('icons/stack.svg', 'svg+xml'))
const scripts = []
const template = read('index.html')
  .replaceAll('icons/logo.svg', image('icons/logo.svg', 'svg+xml'))
  .replace(/<link rel="stylesheet" href="app.css"\s*\/?\s*>/, () => '<style>' + css + '</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g, (_, file) => {
    scripts.push('<script>' + read(file).replaceAll('</script', '<\\/script') + '</script>')
    return ''
  })
if (scripts.length !== 5 || !template.includes('<style>'))
  throw Error('Check script and stylesheet tags')
const output = template.replace(
  '</body>',
  () =>
    `<script>globalThis.sampleData=${JSON.stringify(videos)};globalThis.posters=${JSON.stringify(posters)}</script>\n${scripts.join('\n')}</body>`,
)
fs.writeFileSync(process.argv[2] || 'ClipDeck.html', output)
