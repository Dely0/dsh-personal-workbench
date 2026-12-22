import type { RefObject } from 'react'
import { QUICK_ATTACHMENT_ACCEPT, isQuickImageDraft, type QuickAttachmentDraft } from '../quickAttachments.js'
import { useI18n } from '../i18n.js'
import { Icon } from './Icon.js'

export type AttachmentPickerProps = {
  attachments: readonly QuickAttachmentDraft[]
  pending: number
  notice: string | null
  inputRef: RefObject<HTMLInputElement>
  disabled?: boolean
  onAdd: (files: readonly File[]) => void
  onRemove: (id: string) => void
}

export function AttachmentPicker({ attachments, pending, notice, inputRef, disabled = false, onAdd, onRemove }: AttachmentPickerProps): JSX.Element {
  const { t } = useI18n()
  return (
    <section className="wb-attachments" aria-label={t('附件')}
      onDragOver={(event) => { if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault() }}
      onDrop={(event) => { event.preventDefault(); if (!disabled) onAdd(Array.from(event.dataTransfer.files)) }}>
      <div className="wb-attachments-head">
        <button type="button" className="wb-btn" disabled={disabled} onClick={() => inputRef.current?.click()}>
          <Icon name="file" size={15} />{t('添加附件')}
        </button>
        <span className="wb-attachments-types">{t('图片、文档、表格')}</span>
        <details className="wb-attachment-help"><summary aria-label={t('支持的附件格式')}>i</summary>
          <div>{t('支持 PNG、JPEG、WebP、GIF、PDF、DOCX、Markdown、文本、CSV、XLSX、XLS。单个文件最大 5MB，最多 10 张图片和 4 份文档。')}</div>
        </details>
      </div>
      <input ref={inputRef} type="file" accept={QUICK_ATTACHMENT_ACCEPT} multiple hidden disabled={disabled}
        onChange={(event) => { if (event.currentTarget.files) onAdd(Array.from(event.currentTarget.files)); event.currentTarget.value = '' }} />
      {attachments.length > 0 && <div className="wb-quick-attach-rail" aria-label={t('已添加的附件')}>
        {attachments.map((item) => {
          const name = isQuickImageDraft(item) ? item.file.name || t('图片') : item.name
          return <div className="wb-quick-attach-item" key={item.id} title={name}>
            {isQuickImageDraft(item) ? <img src={item.previewUrl} alt={name} /> : <Icon name="file" size={18} />}
            <span className="wb-quick-attach-name">{name}{!isQuickImageDraft(item) && item.truncated ? t('（已截断）') : ''}</span>
            <button type="button" className="wb-quick-attach-remove" disabled={disabled} onClick={() => onRemove(item.id)} aria-label={t('移除附件 {name}', { name })}>×</button>
          </div>
        })}
      </div>}
      {pending > 0 && <div className="wb-attachment-status" role="status">{t('正在读取 {n} 个附件…', { n: pending })}</div>}
      {notice && <div className="wb-quick-attach-note" role="alert">{notice}</div>}
    </section>
  )
}
