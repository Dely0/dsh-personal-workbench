import { partitionQuickFiles, isQuickImageDraft, type QuickAttachmentDraft, type QuickDocumentDraft, type FileLike } from './quickAttachments.js'

export type AttachmentSnapshot = { attachments: QuickAttachmentDraft[]; pending: number; notice: string | null }
export interface AttachmentIO {
  id(): string
  createPreview(file: File): string
  revokePreview(url: string): void
  extract(file: FileLike, signal: AbortSignal): Promise<Omit<QuickDocumentDraft, 'id'>>
}

/** 共享附件状态机。预留文档名额，并使关闭前的异步结果失效。 */
export function createAttachmentManager(io: AttachmentIO) {
  let state: AttachmentSnapshot = { attachments: [], pending: 0, notice: null }
  let generation = 0
  const listeners = new Set<() => void>()
  const requests = new Set<AbortController>()
  const emit = (next: AttachmentSnapshot): void => { state = next; listeners.forEach((listener) => listener()) }
  const report = (message: string): void => emit({ ...state, notice: [state.notice, message].filter(Boolean).join('\n') })
  const clear = (): void => {
    generation += 1
    requests.forEach((request) => request.abort())
    requests.clear()
    state.attachments.forEach((item) => { if (isQuickImageDraft(item)) io.revokePreview(item.previewUrl) })
    emit({ attachments: [], pending: 0, notice: null })
  }
  return {
    getSnapshot: (): AttachmentSnapshot => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    clear,
    remove(id: string): void {
      const target = state.attachments.find((item) => item.id === id)
      if (target && isQuickImageDraft(target)) io.revokePreview(target.previewUrl)
      emit({ ...state, attachments: state.attachments.filter((item) => item.id !== id) })
    },
    async add(files: readonly File[]): Promise<void> {
      const epoch = generation
      const partition = partitionQuickFiles(files, state.attachments, state.pending)
      const images = partition.images.map((file) => ({ id: io.id(), file: file as File, previewUrl: io.createPreview(file as File) }))
      emit({
        attachments: [...state.attachments, ...images],
        pending: state.pending + partition.documents.length,
        notice: partition.rejected.map((item) => `${item.name}：${item.reason}`).join('\n') || null,
      })
      await Promise.all(partition.documents.map(async (file) => {
        const request = new AbortController()
        requests.add(request)
        try {
          const document = await io.extract(file, request.signal)
          if (epoch === generation) emit({ ...state, attachments: [...state.attachments, { ...document, id: io.id() }] })
        } catch (error) {
          if (epoch === generation) report(`${file.name}：${error instanceof Error ? error.message : String(error)}`)
        } finally {
          requests.delete(request)
          if (epoch === generation) emit({ ...state, pending: state.pending - 1 })
        }
      }))
    },
  }
}
