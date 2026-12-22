import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '../api.js'
import { createAttachmentManager } from '../attachmentManager.js'
import { fileToBase64, newTaskId } from '../intakeHelpers.js'
import type { QuickDocumentDraft } from '../quickAttachments.js'

/** 录入与全部 AI 弹窗复用同一附件生命周期。 */
export function useAIAttachments() {
  const [manager] = useState(() => createAttachmentManager({
    id: newTaskId,
    createPreview: (file) => URL.createObjectURL(file),
    revokePreview: (url) => URL.revokeObjectURL(url),
    async extract(file, signal) {
      const data = await fileToBase64(file as File)
      if (signal.aborted) throw new Error('已取消')
      return api<Omit<QuickDocumentDraft, 'id'>>('/api/workbench/quick-attachments/extract-text', {
        method: 'POST', signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: file.name, mediaType: file.type, data }),
      })
    },
  }))
  const snapshot = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => manager.clear(), [manager])
  return { ...snapshot, inputRef, add: manager.add, remove: manager.remove, clear: manager.clear }
}
