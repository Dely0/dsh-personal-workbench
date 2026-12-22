import { parentPort, workerData } from 'node:worker_threads'
import { extractSpreadsheetText } from './spreadsheet-text.js'

try {
  parentPort?.postMessage(extractSpreadsheetText(workerData as Uint8Array))
} catch (error) {
  parentPort?.postMessage({ error: `Excel 解析失败：${error instanceof Error ? error.message : String(error)}` })
}
