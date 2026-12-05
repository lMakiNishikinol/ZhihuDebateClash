/**
 * 产物体积闸门。
 *
 * `npm run build` 之后跑，按 chunk 设上限：
 * - 单个 JS chunk 的 gzip 体积超过预算就失败，逼着拆包或瘦身；
 * - 看山素材从 GIF 换成 WebP 后总量约 1MB，超过 1.4MB 也失败。
 *
 * 预算不是拍脑袋：房间页是最大的一块，给它 180KB gzip；
 * 入口 chunk 含 react + router + store，给 160KB。
 * 阈值可用 `BUNDLE_ROOM_KB`、`BUNDLE_ENTRY_KB`、`BUNDLE_IMAGES_KB` 覆盖。
 */
import { gzipSync } from 'node:zlib'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const IMAGES = path.join(ROOT, 'public', 'static', 'images', 'kanshan')

const BUDGET = {
  entry: Number(process.env.BUNDLE_ENTRY_KB || 160),
  room: Number(process.env.BUNDLE_ROOM_KB || 180),
  images: Number(process.env.BUNDLE_IMAGES_KB || 1400),
}

function kb(bytes) {
  return Math.round(bytes / 1024)
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }
  return files
}

const failures = []

const assetsDir = path.join(DIST, 'assets')
const jsFiles = (await walk(assetsDir)).filter((file) => file.endsWith('.js'))
if (jsFiles.length === 0) {
  console.error('没有找到 dist/assets/*.js，先跑 npm run build')
  process.exit(1)
}

const rows = []
for (const file of jsFiles) {
  const buffer = await readFile(file)
  const gzipped = gzipSync(buffer).length
  rows.push({ name: path.basename(file), raw: buffer.length, gzip: gzipped })
}

// 入口是名字里不带 hash 后缀的那类最小文件？不可靠。改用「主入口 = 体积最小、名字含 index 的」
const entry = rows.find((row) => row.name.startsWith('index-')) ?? rows[0]
if (kb(entry.gzip) > BUDGET.entry) {
  failures.push(`入口 chunk ${entry.name} gzip ${kb(entry.gzip)}KB 超过 ${BUDGET.entry}KB`)
}

// 房间页是懒加载出来的 chunk，名字带 RoomPage，Vite 会给成 RoomPage-xxx.js
const room = rows.find((row) => /RoomPage/i.test(row.name))
if (room && kb(room.gzip) > BUDGET.room) {
  failures.push(`房间 chunk ${room.name} gzip ${kb(room.gzip)}KB 超过 ${BUDGET.room}KB`)
}

const imageFiles = (await walk(IMAGES)).filter((file) => /\.(webp|gif|png|jpg)$/i.test(file))
let imageBytes = 0
for (const file of imageFiles) imageBytes += (await stat(file)).size
if (kb(imageBytes) > BUDGET.images) {
  failures.push(`看山素材合计 ${kb(imageBytes)}KB 超过 ${BUDGET.images}KB`)
}

console.log('产物体积')
for (const row of rows.sort((a, b) => b.gzip - a.gzip).slice(0, 8)) {
  console.log(`  ${row.name.padEnd(34)} gzip ${String(kb(row.gzip)).padStart(4)}KB`)
}
console.log(`  看山素材 ${imageFiles.length} 个文件合计 ${kb(imageBytes)}KB`)
console.log('')

if (failures.length > 0) {
  console.log(`FAIL（${failures.length} 项）`)
  for (const failure of failures) console.log(`  - ${failure}`)
  process.exitCode = 1
} else {
  console.log('PASS')
}
