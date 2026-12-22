import { read, utils } from 'xlsx'
import { boundedSpreadsheetArchive } from './spreadsheet-archive.js'

export const MAX_SPREADSHEET_SHEETS = 20
export const MAX_SPREADSHEET_ROWS = 2000
export const MAX_SPREADSHEET_COLUMNS = 128
const TEXT_LIMIT = 24000

/** 在受限 worker 中读取单元格显示值。不会执行公式、宏或外部链接。 */
export function extractSpreadsheetText(buffer: Uint8Array): { content: string; truncated: boolean } {
  buffer = boundedSpreadsheetArchive(buffer)
  const options = { type: 'buffer' as const, cellHTML: false, cellFormula: false, cellStyles: false, bookVBA: false }
  const metadata = read(buffer, { ...options, bookSheets: true })
  const names = metadata.SheetNames.slice(0, MAX_SPREADSHEET_SHEETS)
  const workbook = read(buffer, { ...options, sheets: names, sheetRows: MAX_SPREADSHEET_ROWS, dense: true })
  const chunks: string[] = []
  let length = 0
  let limited = metadata.SheetNames.length > names.length
  for (const name of names) {
    const sheet = workbook.Sheets[name]
    if (!sheet?.['!ref']) continue
    const range = utils.decode_range(sheet['!ref'])
    const fullRange = utils.decode_range(sheet['!fullref'] ?? sheet['!ref'])
    limited ||= fullRange.e.r >= MAX_SPREADSHEET_ROWS || fullRange.e.c >= MAX_SPREADSHEET_COLUMNS
    const rows = utils.sheet_to_json<unknown[]>(sheet, {
      header: 1, raw: false, blankrows: false, defval: '',
      range: { s: range.s, e: { r: Math.min(range.e.r, MAX_SPREADSHEET_ROWS - 1), c: Math.min(range.e.c, MAX_SPREADSHEET_COLUMNS - 1) } },
    })
    const body = rows.map((row) => row.map((cell) => String(cell).replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')).join('\n')
    if (body.trim() === '') continue
    const text = `工作表 ${JSON.stringify(name)}\n${body}`
    chunks.push(text.slice(0, TEXT_LIMIT + 1))
    length += text.length
    if (length > TEXT_LIMIT) break
  }
  if (chunks.length === 0) throw new Error('Excel 文件中没有可提取的单元格内容')
  const result = chunks.join('\n\n')
  return { content: result.slice(0, TEXT_LIMIT), truncated: limited || result.length > TEXT_LIMIT }
}
