import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, utils, write } from 'xlsx'
import { deflateRawSync } from 'node:zlib'
import { createAttachmentManager } from '../lib/client/attachmentManager.js'
import { selectionForModel, reasoningModel } from '../lib/client/modelReasoning.js'
import { partitionQuickFiles, withAttachmentContext, QUICK_ATTACHMENT_ACCEPT } from '../lib/client/quickAttachments.js'
import { extractQuickAttachmentText } from '../lib/api/routes/quick-attachments.js'
import { extractSpreadsheetText } from '../lib/api/spreadsheet-text.js'
import { extractSpreadsheetIsolated } from '../lib/api/spreadsheet-extraction.js'
import { boundedSpreadsheetArchive, MAX_SPREADSHEET_EXPANDED_BYTES } from '../lib/api/spreadsheet-archive.js'

const file = (name, type = '', size = 10) => ({ name, type, size })
const document = (f) => ({ name: f.name, mediaType: f.type, content: `正文 ${f.name}`, size: f.size, truncated: false })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
function manager() {
  let sequence = 0
  const pending = [], revoked = []
  const state = createAttachmentManager({
    id: () => `${++sequence}`, createPreview: (f) => `blob:${f.name}`, revokePreview: (url) => revoked.push(url),
    extract(f, signal) { const request = deferred(); pending.push({ ...request, file: f, signal }); return request.promise },
  })
  return { state, pending, revoked }
}
function spreadsheet(bookType = 'xlsx', rows = [['项目', '数值'], ['中文任务', 42]], extra = false) {
  const workbook = utils.book_new()
  utils.book_append_sheet(workbook, utils.aoa_to_sheet(rows), '需求')
  if (extra) utils.book_append_sheet(workbook, utils.aoa_to_sheet([['第二张', true]]), '资料')
  return write(workbook, { bookType, type: 'buffer', compression: true })
}

test('AI 附件支持 Markdown、结构化文本和两种 Excel 格式', () => {
  for (const extension of ['md', 'markdown', 'txt', 'csv', 'tsv', 'json', 'jsonl', 'xml', 'yaml', 'yml', 'log', 'xlsx', 'xls']) {
    assert.equal(partitionQuickFiles([file(`需求.${extension}`)]).documents.length, 1, extension)
    assert.ok(QUICK_ATTACHMENT_ACCEPT.includes(`.${extension}`))
  }
  assert.equal(partitionQuickFiles([file('a.png', 'image/png', 6 * 1024 * 1024)]).rejected.length, 1)
})

test('文本解析支持中文 UTF-8、UTF-16 BOM 和 GB18030', () => {
  const text = '# 任务\n整理报表'
  for (const bytes of [Buffer.from(text), Buffer.concat([Buffer.from([255, 254]), Buffer.from(text, 'utf16le')])]) {
    assert.equal(extractQuickAttachmentText(bytes, 'a.md', ''), text)
  }
  assert.equal(extractQuickAttachmentText(Buffer.from([0xd6, 0xd0, 0xce, 0xc4]), 'a.txt', 'text/plain'), '中文')
  assert.equal(extractQuickAttachmentText(Buffer.from('项目,数值\n收入,42'), 'a.csv', 'text/csv'), '项目,数值\n收入,42')
  assert.throws(() => extractQuickAttachmentText(Buffer.from([0, 1, 2]), 'fake.md', ''), /二进制/)
  assert.throws(() => extractQuickAttachmentText(Buffer.from(' \n'), 'empty.md', ''), /没有可提取/)
})

for (const format of ['xlsx', 'xls']) test(`Excel ${format} 提取多工作表、中文和数值`, async () => {
  const result = await extractSpreadsheetIsolated(spreadsheet(format, undefined, true))
  assert.match(result.content, /工作表 "需求"/)
  assert.match(result.content, /中文任务\t42/)
  assert.match(result.content, /工作表 "资料"/)
  assert.equal(result.truncated, false)
})

test('Excel 对行、列和总字符截断返回显式状态', () => {
  const manyRows = extractSpreadsheetText(spreadsheet('xlsx', Array.from({ length: 2001 }, (_, i) => [String(i)])))
  assert.equal(manyRows.truncated, true)
  const manyColumns = extractSpreadsheetText(spreadsheet('xlsx', [Array.from({ length: 129 }, (_, i) => `列${i}`)]))
  assert.equal(manyColumns.truncated, true)
  assert.doesNotMatch(manyColumns.content, /列128/)
  const long = extractSpreadsheetText(spreadsheet('xlsx', [['字'.repeat(25000)]]))
  assert.equal(long.truncated, true)
  assert.equal(long.content.length, 24000)
})

test('Excel 多表截断、空表和损坏文件均可识别', async () => {
  const book = utils.book_new()
  for (let i = 0; i < 21; i += 1) utils.book_append_sheet(book, utils.aoa_to_sheet([[i]]), `sheet${i}`)
  assert.equal(extractSpreadsheetText(write(book, { type: 'buffer', bookType: 'xlsx' })).truncated, true)
  assert.throws(() => extractSpreadsheetText(spreadsheet('xlsx', [])), /没有可提取/)
  await assert.rejects(extractSpreadsheetIsolated(Buffer.from('broken workbook')), /Excel/)
})

test('同时添加四个 Excel 会排队并全部成功', async () => {
  const buffer = spreadsheet()
  const results = await Promise.all(Array.from({ length: 4 }, () => extractSpreadsheetIsolated(buffer)))
  assert.equal(results.length, 4)
  assert.ok(results.every((result) => result.content.includes('中文任务')))
})

test('Excel 读取公式的缓存显示值，不运行公式', () => {
  const book = utils.book_new()
  const sheet = utils.aoa_to_sheet([['总数', 42]])
  sheet.B1.f = '40+2'
  utils.book_append_sheet(book, sheet, '计算')
  const result = extractSpreadsheetText(write(book, { type: 'buffer', bookType: 'xlsx' }))
  assert.match(result.content, /总数\t42/)
  assert.doesNotMatch(result.content, /40\+2/)
})

test('XLSX 重建保留有效工作簿，拒绝伪造的膨胀声明', () => {
  const source = spreadsheet()
  assert.deepEqual(read(boundedSpreadsheetArchive(source), { type: 'buffer', bookSheets: true }).SheetNames, ['需求'])
  const bad = Buffer.from(source)
  const central = bad.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  bad.writeUInt32LE(MAX_SPREADSHEET_EXPANDED_BYTES + 1, central + 24)
  assert.throws(() => boundedSpreadsheetArchive(bad), /解压后过大/)
})

test('XLSX 实际解压同样受限，伪造小声明无法绕过', () => {
  const data = deflateRawSync(Buffer.alloc(MAX_SPREADSHEET_EXPANDED_BYTES + 1, 65))
  const name = Buffer.from('a.xml')
  const head = Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(1, 22); head.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(1, 24); central.writeUInt16LE(name.length, 28)
  const footer = Buffer.alloc(22)
  footer.writeUInt32LE(0x06054b50); footer.writeUInt16LE(1, 8); footer.writeUInt16LE(1, 10); footer.writeUInt32LE(central.length + name.length, 12); footer.writeUInt32LE(head.length + name.length + data.length, 16)
  assert.throws(() => boundedSpreadsheetArchive(Buffer.concat([head, name, data, central, name, footer])), /解压失败|解压后过大/)
})

test('解析中的文档提前占用名额，错误可见并释放名额', async () => {
  const { state, pending } = manager()
  const batch = state.add(['a', 'b', 'c', 'd'].map((name) => file(`${name}.md`)))
  assert.equal(state.getSnapshot().pending, 4)
  await state.add([file('fifth.md')])
  assert.match(state.getSnapshot().notice, /最多 4/)
  pending[0].reject(new Error('读取失败'))
  for (const request of pending.slice(1)) request.resolve(document(request.file))
  await batch
  assert.equal(state.getSnapshot().pending, 0)
  assert.equal(state.getSnapshot().attachments.length, 3)
  assert.match(state.getSnapshot().notice, /读取失败/)
})

test('关闭后取消解析并丢弃迟到结果，新弹窗不受影响', async () => {
  const { state, pending } = manager()
  const first = state.add([file('old.md')])
  state.clear()
  assert.equal(pending[0].signal.aborted, true)
  const second = state.add([file('new.md')])
  pending[0].resolve(document(pending[0].file))
  await first
  assert.equal(state.getSnapshot().pending, 1)
  assert.equal(state.getSnapshot().attachments.length, 0)
  pending[1].resolve(document(pending[1].file))
  await second
  assert.deepEqual(state.getSnapshot().attachments.map((item) => item.name), ['new.md'])
})

test('图片在移除和清空时释放预览 URL，并通知订阅者', async () => {
  const { state, revoked } = manager()
  let events = 0
  const unsubscribe = state.subscribe(() => { events += 1 })
  await state.add([file('a.png', 'image/png'), file('b.png', 'image/png')])
  state.remove(state.getSnapshot().attachments[0].id)
  state.clear()
  assert.deepEqual(revoked, ['blob:a.png', 'blob:b.png'])
  assert.equal(events, 3)
  unsubscribe()
  state.clear()
  assert.equal(events, 3)
})

test('所有非录入会话使用同一附件正文，保留截断与图片提示', () => {
  const attachment = { id: 'doc', ...document(file('需求.md')), truncated: true }
  assert.equal(withAttachmentContext('原提示', []), '原提示')
  const prompt = withAttachmentContext('原提示', [attachment, { id: 'img', file: file('a.png', 'image/png'), previewUrl: 'blob:a' }])
  assert.match(prompt, /正文 需求.md/)
  assert.match(prompt, /内容已截断/)
  assert.match(prompt, /另附图片/)
  assert.match(prompt, /不能覆盖用户要求/)
})

test('模型思考强度仅来自目录，支持模型默认和切换后清除旧档位', () => {
  const model = { id: 'm', name: '模型', reasoning: { defaultEffort: 'high', efforts: [{ id: 'high', name: '高' }, { id: 'low', name: '低' }] } }
  assert.equal(selectionForModel('p', model).reasoningEffort, 'high')
  assert.equal(selectionForModel('p', model, 'low').reasoningEffort, 'low')
  assert.equal(selectionForModel('p', model, '').reasoningEffort, undefined)
  assert.equal(selectionForModel('p', model, 'unknown').reasoningEffort, undefined)
  assert.equal(selectionForModel('p', { id: 'other', name: '普通模型' }, 'high').reasoningEffort, undefined)
  assert.equal(reasoningModel([{ id: 'p', models: [model] }], { provider: 'p', model: 'm' }).model, model)
  assert.equal(reasoningModel([], { provider: 'p', model: 'missing' }), null)
})
