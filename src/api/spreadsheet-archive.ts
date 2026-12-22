import { inflateRawSync } from 'node:zlib'

export const MAX_SPREADSHEET_EXPANDED_BYTES = 32 * 1024 * 1024
const MAX_ENTRIES = 1024

/** 校验并重建 XLSX 的 ZIP，确保解析器只能读取已受解压上限约束的条目。 */
export function boundedSpreadsheetArchive(input: Uint8Array): Buffer {
  const source = Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  if (source.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex'))) return source
  const invalid = (): never => { throw new Error('Excel 文件损坏、加密或格式不受支持，请使用 XLSX 或 XLS') }
  if (source.length < 22 || source.readUInt32LE(0) !== 0x04034b50) return invalid()
  let end = -1
  for (let i = source.length - 22; i >= Math.max(0, source.length - 65557); i -= 1) {
    if (source.readUInt32LE(i) === 0x06054b50 && i + 22 + source.readUInt16LE(i + 20) === source.length) { end = i; break }
  }
  if (end < 0 || source.readUInt16LE(end + 4) !== 0 || source.readUInt16LE(end + 6) !== 0) return invalid()
  const count = source.readUInt16LE(end + 10)
  if (count < 1 || count > MAX_ENTRIES || count !== source.readUInt16LE(end + 8)) return invalid()
  const size = source.readUInt32LE(end + 12)
  const centralStart = source.readUInt32LE(end + 16)
  let cursor = centralStart
  const centralEnd = cursor + size
  if (centralEnd !== end) return invalid()
  let total = 0
  let offset = 0
  const locals: Buffer[] = []
  const entries: Buffer[] = []
  const names = new Set<string>()
  for (let n = 0; n < count; n += 1) {
    if (cursor + 46 > centralEnd || source.readUInt32LE(cursor) !== 0x02014b50) return invalid()
    const flags = source.readUInt16LE(cursor + 8)
    const method = source.readUInt16LE(cursor + 10)
    const compressed = source.readUInt32LE(cursor + 20)
    const expanded = source.readUInt32LE(cursor + 24)
    const nameLength = source.readUInt16LE(cursor + 28)
    const next = cursor + 46 + nameLength + source.readUInt16LE(cursor + 30) + source.readUInt16LE(cursor + 32)
    const local = source.readUInt32LE(cursor + 42)
    if (next > centralEnd || (flags & 1) || ![0, 8].includes(method) || local + 30 > source.length) return invalid()
    if (source.readUInt32LE(local) !== 0x04034b50 || source.readUInt16LE(local + 8) !== method || (source.readUInt16LE(local + 6) & 1)) return invalid()
    const name = source.subarray(cursor + 46, cursor + 46 + nameLength)
    const key = name.toString('utf8')
    if (!key || names.has(key)) return invalid()
    names.add(key)
    const dataStart = local + 30 + source.readUInt16LE(local + 26) + source.readUInt16LE(local + 28)
    if (dataStart + compressed > centralStart || !source.subarray(local + 30, local + 30 + source.readUInt16LE(local + 26)).equals(name)) return invalid()
    const budget = MAX_SPREADSHEET_EXPANDED_BYTES - total
    if (expanded > budget || budget <= 0) throw new Error('Excel 解压后过大，请拆分表格后重试')
    const packed = source.subarray(dataStart, dataStart + compressed)
    let data: Buffer
    try { data = method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: budget }) }
    catch { throw new Error('Excel 解压失败或解压后过大，请拆分表格后重试') }
    if (data.length !== expanded) return invalid()
    total += data.length
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50)
    head.writeUInt16LE(20, 4)
    head.writeUInt16LE(flags & 0x800, 6)
    head.writeUInt32LE(source.readUInt32LE(cursor + 16), 14)
    head.writeUInt32LE(data.length, 18)
    head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(name.length, 26)
    locals.push(head, name, data)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50)
    entry.writeUInt16LE(20, 4)
    head.copy(entry, 6, 4, 30)
    entry.writeUInt32LE(offset, 42)
    entries.push(entry, name)
    offset += head.length + name.length + data.length
    cursor = next
  }
  if (cursor !== centralEnd || !names.has('[Content_Types].xml') || !names.has('xl/workbook.xml')) return invalid()
  const directory = Buffer.concat(entries)
  const footer = Buffer.alloc(22)
  footer.writeUInt32LE(0x06054b50)
  footer.writeUInt16LE(count, 8)
  footer.writeUInt16LE(count, 10)
  footer.writeUInt32LE(directory.length, 12)
  footer.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, footer])
}
