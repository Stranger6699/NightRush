// A streaming ZIP32 writer for this distribution. Store normalized UTF-8
// paths, raw DEFLATE streams and a constant DOS date. No absolute paths,
// last-modified times, extra fields or host-specific permissions enter the zip.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { crc32, createDeflateRaw, createInflateRaw } from 'node:zlib'

const marker = Buffer.from('NightRush release archive v1')
const trailerLength = 22 + marker.length

export async function fileHash(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  return hash.digest('hex')
}

function uint(value, length = 4) {
  const buf = Buffer.alloc(length)
  buf.writeUIntLE(value, 0, length)
  return buf
}
const short = value => uint(value, 2)

function headers(name, offset, crc, packed, original) {
  const meta = Buffer.concat([
    short(20),
    short(0x0800),
    short(8),
    short(0),
    short(0x21), // 1980-01-01
    uint(crc),
    uint(packed),
    uint(original),
    short(name.length),
    short(0),
  ])
  return {
    local: Buffer.concat([uint(0x04034b50), meta, name]),
    directory: Buffer.concat([uint(0x02014b50), short(20), meta, Buffer.alloc(10), uint(offset), name]),
  }
}

function trailer(count, size, offset) {
  return Buffer.concat([
    uint(0x06054b50),
    uint(0),
    short(count),
    short(count),
    uint(size),
    uint(offset),
    short(marker.length),
    marker,
  ])
}

export async function isReleaseZip(path) {
  const archive = await open(path, 'r')
  try {
    const end = (await archive.stat()).size - trailerLength
    if (end < 0) return false
    const { buffer } = await archive.read(Buffer.alloc(trailerLength), 0, trailerLength, end)
    const count = buffer.readUInt16LE(10)
    const offset = buffer.readUInt32LE(16)
    return count > 0 && offset < end && buffer.equals(trailer(count, end - offset, offset))
  } finally {
    await archive.close()
  }
}

function entries(files) {
  if (!files.size || files.size >= 0xffff) throw new Error('文件数量超出 ZIP32 限制。')
  return [...files.keys()].sort().map(key => {
    if (key.split('/').some(part => !part || /[\\:\0]|[. ]$/.test(part))) {
      throw new Error('无效的 ZIP 文件名 ' + key)
    }
    return { name: Buffer.from(key), file: files.get(key) }
  })
}

export async function writeZip(path, files) {
  const archive = await open(path, 'wx')
  const directory = []
  let cursor = 0
  async function write(bytes, at = cursor) {
    const { bytesWritten } = await archive.write(bytes, 0, bytes.length, at)
    if (bytesWritten !== bytes.length) throw new Error('ZIP 写入不完整。')
    if (at === cursor) cursor += bytes.length
  }
  try {
    for (const { name, file } of entries(files)) {
      // Fill the local header after compression, once sizes and CRC are known.
      const start = cursor
      cursor += 30 + name.length
      const dataStart = cursor
      let crc = 0,
        original = 0
      await pipeline(
        createReadStream(file, { highWaterMark: 256 * 1024 }),
        async function* (chunks) {
          for await (const chunk of chunks) {
            crc = crc32(chunk, crc)
            original += chunk.length
            yield chunk
          }
        },
        createDeflateRaw({ level: 6, chunkSize: 128 * 1024 }),
        async chunks => {
          for await (const chunk of chunks) await write(chunk)
        }
      )
      const record = headers(name, start, crc, cursor - dataStart, original)
      await write(record.local, start)
      directory.push(record.directory)
    }
    const index = cursor
    await write(Buffer.concat(directory))
    await write(trailer(directory.length, cursor - index, index))
  } finally {
    await archive.close()
  }
}

// Reopen the archive. Compare both headers, CRC-32 and every decompressed
// file's SHA-256 with the original. Read only, including in --verify mode.
export async function verifyZip(path, files) {
  const archive = await open(path, 'r')
  function check(ok) {
    if (!ok) throw new Error('ZIP 目录或内容校验失败 ' + path)
  }
  async function read(at, length) {
    const { buffer, bytesRead } = await archive.read(Buffer.alloc(length), 0, length, at)
    check(bytesRead === length)
    return buffer
  }
  try {
    const end = (await archive.stat()).size - trailerLength
    check(end > 0)
    const footer = await read(end, trailerLength)
    const index = footer.readUInt32LE(16)
    check(index < end && footer.equals(trailer(files.size, end - index, index)))
    let pos = index,
      start = 0
    for (const { name, file } of entries(files)) {
      const row = await read(pos, 46 + name.length)
      const packed = row.readUInt32LE(20)
      const dataStart = start + 30 + name.length
      const next = dataStart + packed
      check(packed > 0 && next <= index)
      let crc = 0,
        size = 0
      const hash = createHash('sha256')
      await pipeline(
        createReadStream(path, { start: dataStart, end: next - 1 }),
        createInflateRaw({ chunkSize: 128 * 1024 }),
        async chunks => {
          for await (const chunk of chunks) {
            crc = crc32(chunk, crc)
            size += chunk.length
            hash.update(chunk)
          }
        }
      )
      const record = headers(name, start, crc, packed, size)
      check(row.equals(record.directory))
      check((await read(start, record.local.length)).equals(record.local))
      if (hash.digest('hex') !== (await fileHash(file))) throw new Error('ZIP 与文件内容不同 ' + file)
      pos += row.length
      start = next
    }
    check(pos === end && start === index)
  } finally {
    await archive.close()
  }
}
