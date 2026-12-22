import { Worker } from 'node:worker_threads'

let active = 0
const waiting: (() => void)[] = []
/** 二进制表格解析隔离在 worker 内，限制并发、内存与运行时间。 */
export async function extractSpreadsheetIsolated(buffer: Uint8Array): Promise<{ content: string; truncated: boolean }> {
  if (active >= 2) {
    if (waiting.length >= 8) throw new Error('等待解析的 Excel 文件过多，请稍后重试')
    await new Promise<void>((resolve) => waiting.push(resolve))
  } else active += 1
  try {
    return await new Promise<{ content: string; truncated: boolean }>((resolve, reject) => {
      const worker = new Worker(new URL('./spreadsheet-worker.js', import.meta.url), {
        workerData: buffer, execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
      })
      const timer = setTimeout(() => { void worker.terminate(); reject(new Error('Excel 解析超时，请缩小表格后重试')) }, 10000)
      worker.once('message', (result: { content?: string; truncated?: boolean; error?: string }) => {
        clearTimeout(timer)
        void worker.terminate()
        if (typeof result.content === 'string') resolve({ content: result.content, truncated: result.truncated === true })
        else reject(new Error(result.error ?? 'Excel 解析失败'))
      })
      worker.once('error', (error) => { clearTimeout(timer); reject(new Error(`Excel 解析失败：${error.message}`)) })
      worker.once('exit', () => { clearTimeout(timer); reject(new Error('Excel 解析超出资源限制或已中断')) })
    })
  } finally {
    const next = waiting.shift()
    if (next) next()
    else active -= 1
  }
}
