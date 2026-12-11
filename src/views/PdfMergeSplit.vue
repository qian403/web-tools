<template>
    <div class="page-container">
        <BackToHome />

        <main class="tool-container">
            <h1 class="tool-title">PDF 合併 / 分割</h1>
            <p class="tool-description">
                合併多個 PDF，或從 PDF 擷取指定頁面。檔案只在瀏覽器本機處理，不會上傳到任何伺服器。
            </p>

            <div class="mode-tabs" role="tablist" aria-label="處理模式">
                <button
                    v-for="m in modes"
                    :key="m.value"
                    type="button"
                    role="tab"
                    :aria-selected="mode === m.value"
                    :class="['mode-tab', { active: mode === m.value }]"
                    :disabled="processing"
                    @click="mode = m.value"
                >
                    {{ m.label }}
                </button>
            </div>

            <label
                v-if="mode === 'merge' || !splitItem"
                :class="['drop-zone', { dragging }]"
                @dragover.prevent="dragging = true"
                @dragleave.prevent="handleDragLeave"
                @drop.prevent="handleDrop"
            >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <path d="M12 18v-6" />
                    <path d="M9 15l3-3 3 3" />
                </svg>
                <p>{{ mode === 'merge' ? '點擊或拖曳 PDF 到這裡（可多選）' : '點擊或拖曳一個 PDF 到這裡' }}</p>
                <input
                    :key="mode"
                    type="file"
                    accept="application/pdf,.pdf"
                    :multiple="mode === 'merge'"
                    class="sr-only"
                    :aria-label="mode === 'merge' ? '選擇要合併的 PDF 檔案' : '選擇要分割的 PDF 檔案'"
                    :disabled="processing"
                    @change="handleFileChange"
                />
            </label>

            <!-- 合併 -->
            <section v-if="mode === 'merge' && mergeItems.length" class="file-section">
                <div class="file-summary">
                    <span>{{ mergeItems.length }} 個檔案 · 共 {{ mergeTotalPages }} 頁</span>
                    <button type="button" class="link-button" :disabled="processing" @click="mergeItems = []">清除全部</button>
                </div>

                <ol class="file-list">
                    <li v-for="(item, index) in mergeItems" :key="item.id" class="file-item">
                        <span class="file-index">{{ index + 1 }}</span>
                        <div class="file-info">
                            <span class="file-name" :title="item.file.name">{{ item.file.name }}</span>
                            <span class="file-meta">
                                {{ formatSize(item.file.size) }}
                                <template v-if="item.status === 'ready'"> · {{ item.pageCount }} 頁</template>
                                <template v-else-if="item.status === 'loading'"> · 讀取中…</template>
                            </span>
                            <span v-if="item.status === 'encrypted'" class="item-error">
                                有密碼保護，請先<router-link to="/pdf-password">移除密碼</router-link>
                            </span>
                            <span v-else-if="item.status === 'error'" class="item-error">無法讀取，檔案可能已損毀</span>
                        </div>
                        <div class="file-actions">
                            <button
                                type="button"
                                class="icon-button"
                                :disabled="processing || index === 0"
                                :aria-label="`將 ${item.file.name} 上移`"
                                @click="moveItem(index, -1)"
                            >
                                ↑
                            </button>
                            <button
                                type="button"
                                class="icon-button"
                                :disabled="processing || index === mergeItems.length - 1"
                                :aria-label="`將 ${item.file.name} 下移`"
                                @click="moveItem(index, 1)"
                            >
                                ↓
                            </button>
                            <button
                                type="button"
                                class="icon-button remove"
                                :disabled="processing"
                                :aria-label="`移除 ${item.file.name}`"
                                @click="removeItem(item)"
                            >
                                ✕
                            </button>
                        </div>
                    </li>
                </ol>

                <Button variant="primary" class="full-btn" :disabled="!canMerge" @click="merge">
                    {{ processing ? '合併中…' : mergeButtonText }}
                </Button>
            </section>

            <!-- 分割 -->
            <template v-if="mode === 'split' && splitItem">
                <div class="file-card">
                    <div class="file-info">
                        <span class="file-name" :title="splitItem.file.name">{{ splitItem.file.name }}</span>
                        <span class="file-meta">
                            {{ formatSize(splitItem.file.size) }}
                            <template v-if="splitItem.status === 'ready'"> · 共 {{ splitItem.pageCount }} 頁</template>
                            <template v-else-if="splitItem.status === 'loading'"> · 讀取中…</template>
                        </span>
                        <span v-if="splitItem.status === 'encrypted'" class="item-error">
                            有密碼保護，請先<router-link to="/pdf-password">移除密碼</router-link>
                        </span>
                        <span v-else-if="splitItem.status === 'error'" class="item-error">無法讀取，檔案可能已損毀</span>
                    </div>
                    <button
                        type="button"
                        class="icon-button remove"
                        :disabled="processing"
                        aria-label="移除檔案"
                        @click="splitItem = null"
                    >
                        ✕
                    </button>
                </div>

                <section v-if="splitItem.status === 'ready'" class="settings-section">
                    <div class="split-options" role="radiogroup" aria-label="分割方式">
                        <button
                            v-for="opt in splitOptions"
                            :key="opt.value"
                            type="button"
                            role="radio"
                            :aria-checked="splitMode === opt.value"
                            :class="['split-option', { active: splitMode === opt.value }]"
                            :disabled="processing"
                            @click="splitMode = opt.value"
                        >
                            {{ opt.label }}
                        </button>
                    </div>

                    <div v-if="splitMode === 'range'" class="range-field">
                        <label for="page-range" class="setting-label">頁碼範圍（1–{{ splitItem.pageCount }}）</label>
                        <input
                            id="page-range"
                            v-model="rangeInput"
                            type="text"
                            inputmode="numeric"
                            :class="['text-input', { invalid: rangeError }]"
                            placeholder="例如 1-3, 5, 8-10"
                            autocomplete="off"
                            :aria-invalid="!!rangeError"
                            aria-describedby="range-feedback"
                            :disabled="processing"
                            @keydown.enter="split"
                        />
                        <p id="range-feedback" :class="['range-feedback', { error: rangeError }]" aria-live="polite">
                            {{ rangeError || rangeSummary }}
                        </p>
                    </div>
                    <p v-else class="range-feedback">
                        {{ splitItem.pageCount }} 個 PDF，打包成 ZIP
                    </p>
                </section>

                <Button
                    v-if="splitItem.status === 'ready'"
                    variant="primary"
                    class="full-btn"
                    :disabled="!canSplit"
                    @click="split"
                >
                    {{ processing ? `處理中…${progressText}` : (splitMode === 'range' ? '擷取並下載' : '拆分並下載 ZIP') }}
                </Button>
            </template>
        </main>
    </div>
</template>

<script>
import { PDFDocument, EncryptedPDFError } from 'pdf-lib'
import { zipSync } from 'fflate'
import BackToHome from '@/components/BackToHome.vue'
import Button from '@/components/Button.vue'

let nextId = 1

function isPdfFile(f) {
    return f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
}

// 解析「1-3, 5, 8-10」這類頁碼字串，回傳 0-based 頁碼陣列；格式錯誤時丟出含說明的 Error
function parsePageRanges(input, total) {
    const text = input
        .replace(/[，、;；]/g, ',')
        .replace(/[－–—~～]/g, '-')
        .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/\s+/g, '')
    if (!text) throw new Error('請輸入頁碼')

    const pages = []
    for (const part of text.split(',')) {
        if (!part) continue
        const match = part.match(/^(\d+)(?:-(\d*))?$/)
        if (!match) throw new Error(`「${part}」格式不正確`)
        const start = Number(match[1])
        // 「5-」表示第 5 頁到最後一頁
        const end = match[2] === undefined ? start : (match[2] === '' ? total : Number(match[2]))
        if (start < 1 || end < 1) throw new Error('頁碼從 1 開始')
        if (start > total || end > total) throw new Error(`「${part}」超出範圍，這份 PDF 只有 ${total} 頁`)
        if (start > end) throw new Error(`「${part}」起始頁大於結束頁`)
        for (let p = start; p <= end; p++) pages.push(p - 1)
    }
    if (!pages.length) throw new Error('請輸入頁碼')
    return pages
}

export default {
    name: 'PdfMergeSplit',
    components: {
        BackToHome,
        Button
    },
    data() {
        return {
            mode: 'merge',
            modes: [
                { value: 'merge', label: '合併' },
                { value: 'split', label: '分割' }
            ],
            splitOptions: [
                { value: 'range', label: '擷取頁面' },
                { value: 'each', label: '每頁拆成獨立檔案' }
            ],
            mergeItems: [],
            splitItem: null,
            splitMode: 'range',
            rangeInput: '',
            dragging: false,
            processing: false,
            progress: 0,
            progressTotal: 0
        }
    },
    computed: {
        mergeTotalPages() {
            return this.mergeItems.reduce((sum, item) => sum + (item.pageCount || 0), 0)
        },
        canMerge() {
            return !this.processing
                && this.mergeItems.length >= 2
                && this.mergeItems.every(item => item.status === 'ready')
        },
        mergeButtonText() {
            if (this.mergeItems.some(item => item.status === 'loading')) return '讀取中…'
            if (this.mergeItems.some(item => item.status !== 'ready')) return '請先移除無法處理的檔案'
            if (this.mergeItems.length < 2) return '至少需要 2 個 PDF'
            return `合併 ${this.mergeItems.length} 個檔案`
        },
        parsedRange() {
            if (!this.splitItem || this.splitItem.status !== 'ready' || !this.rangeInput.trim()) {
                return { pages: null, error: '' }
            }
            try {
                return { pages: parsePageRanges(this.rangeInput, this.splitItem.pageCount), error: '' }
            } catch (err) {
                return { pages: null, error: err.message }
            }
        },
        rangeError() {
            return this.parsedRange.error
        },
        rangeSummary() {
            const pages = this.parsedRange.pages
            return pages ? `將擷取 ${pages.length} 頁` : ''
        },
        canSplit() {
            if (this.processing || !this.splitItem || this.splitItem.status !== 'ready') return false
            return this.splitMode === 'each' || !!this.parsedRange.pages
        },
        progressText() {
            return this.progressTotal > 1 ? `（${this.progress}/${this.progressTotal}）` : ''
        }
    },
    beforeUnmount() {
        this.mergeItems = []
        this.splitItem = null
    },
    methods: {
        handleFileChange(e) {
            this.addFiles(e.target.files)
            e.target.value = ''
        },
        handleDragLeave(e) {
            if (!e.currentTarget.contains(e.relatedTarget)) this.dragging = false
        },
        handleDrop(e) {
            this.dragging = false
            if (this.processing) return
            this.addFiles(e.dataTransfer.files)
        },
        addFiles(fileList) {
            const all = Array.from(fileList || [])
            const pdfs = all.filter(isPdfFile)
            if (!all.length) return
            if (!pdfs.length) {
                this.showToast('請選擇 PDF 檔案', 'error')
                return
            }
            if (pdfs.length < all.length) this.showToast('已略過非 PDF 檔案', 'info')

            if (this.mode === 'merge') {
                pdfs.forEach(file => {
                    const item = this.createItem(file)
                    this.mergeItems.push(item)
                    this.loadItem(this.mergeItems[this.mergeItems.length - 1])
                })
            } else {
                if (pdfs.length > 1) this.showToast('分割一次只能處理一個檔案，已使用第一個', 'info')
                this.rangeInput = ''
                this.splitItem = this.createItem(pdfs[0])
                this.loadItem(this.splitItem)
            }
        },
        createItem(file) {
            return { id: nextId++, file, status: 'loading', pageCount: 0 }
        },
        async loadItem(item) {
            try {
                const doc = await PDFDocument.load(await item.file.arrayBuffer(), { updateMetadata: false })
                item.pageCount = doc.getPageCount()
                item.status = 'ready'
            } catch (err) {
                item.status = this.isEncryptedError(err) ? 'encrypted' : 'error'
                if (item.status === 'encrypted') {
                    this.showToast(`「${item.file.name}」有密碼保護，請先移除密碼`, 'error')
                }
            }
        },
        isEncryptedError(err) {
            return err instanceof EncryptedPDFError || /encrypt/i.test((err && err.message) || '')
        },
        moveItem(index, delta) {
            const target = index + delta
            if (target < 0 || target >= this.mergeItems.length) return
            const items = this.mergeItems.slice()
            const [moved] = items.splice(index, 1)
            items.splice(target, 0, moved)
            this.mergeItems = items
        },
        removeItem(item) {
            this.mergeItems = this.mergeItems.filter(i => i !== item)
        },
        async merge() {
            if (!this.canMerge) return
            this.processing = true
            try {
                const out = await PDFDocument.create()
                for (const item of this.mergeItems) {
                    const src = await PDFDocument.load(await item.file.arrayBuffer(), { updateMetadata: false })
                    const pages = await out.copyPages(src, src.getPageIndices())
                    pages.forEach(page => out.addPage(page))
                }
                const bytes = await out.save({ useObjectStreams: true })
                this.saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'merged.pdf')
                this.showToast(`已合併 ${this.mergeItems.length} 個檔案，共 ${out.getPageCount()} 頁`, 'success')
            } catch (err) {
                console.error('PDF merge error:', err)
                this.showToast(this.isEncryptedError(err) ? '有檔案受密碼保護，請先移除密碼' : '合併失敗，檔案可能已損毀', 'error')
            } finally {
                this.processing = false
            }
        },
        async split() {
            if (!this.canSplit) return
            this.processing = true
            this.progress = 0
            this.progressTotal = 0
            const baseName = this.splitItem.file.name.replace(/\.pdf$/i, '')
            try {
                const src = await PDFDocument.load(await this.splitItem.file.arrayBuffer(), { updateMetadata: false })
                if (this.splitMode === 'range') {
                    const bytes = await this.extractPages(src, this.parsedRange.pages)
                    this.saveBlob(new Blob([bytes], { type: 'application/pdf' }), `${baseName}_pages.pdf`)
                    this.showToast(`已擷取 ${this.parsedRange.pages.length} 頁`, 'success')
                } else {
                    const total = src.getPageCount()
                    const digits = String(total).length
                    const entries = {}
                    this.progressTotal = total
                    for (let i = 0; i < total; i++) {
                        const name = `${baseName}_p${String(i + 1).padStart(digits, '0')}.pdf`
                        // PDF 本身已壓縮，ZIP 不再壓縮以加快打包
                        entries[name] = [await this.extractPages(src, [i]), { level: 0 }]
                        this.progress = i + 1
                        await new Promise(r => setTimeout(r, 0))
                    }
                    const zip = zipSync(entries)
                    this.saveBlob(new Blob([zip], { type: 'application/zip' }), `${baseName}_split.zip`)
                    this.showToast(`已拆成 ${total} 個檔案`, 'success')
                }
            } catch (err) {
                console.error('PDF split error:', err)
                this.showToast(this.isEncryptedError(err) ? '此 PDF 受密碼保護，請先移除密碼' : '分割失敗，檔案可能已損毀', 'error')
            } finally {
                this.processing = false
            }
        },
        async extractPages(src, indices) {
            const out = await PDFDocument.create()
            const pages = await out.copyPages(src, indices)
            pages.forEach(page => out.addPage(page))
            return out.save({ useObjectStreams: true })
        },
        saveBlob(blob, filename) {
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = filename
            document.body.appendChild(link)
            link.click()
            link.remove()
            setTimeout(() => URL.revokeObjectURL(url), 2000)
        },
        formatSize(bytes) {
            if (bytes < 1024) return `${bytes} B`
            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
            return `${(bytes / 1024 / 1024).toFixed(1)} MB`
        },
        showToast(message, type = 'info') {
            const toast = document.createElement('div')
            toast.textContent = message

            Object.assign(toast.style, {
                position: 'fixed',
                top: '20px',
                right: '20px',
                padding: '12px 20px',
                borderRadius: '8px',
                color: 'white',
                fontWeight: 'bold',
                zIndex: '9999',
                opacity: '0',
                transform: 'translateX(100%)',
                transition: 'all 0.3s ease',
                backgroundColor: type === 'success' ? '#4caf50' : type === 'error' ? '#e53e3e' : '#4299e1'
            })

            document.body.appendChild(toast)

            setTimeout(() => {
                toast.style.opacity = '1'
                toast.style.transform = 'translateX(0)'
            }, 100)

            setTimeout(() => {
                toast.style.opacity = '0'
                toast.style.transform = 'translateX(100%)'
                setTimeout(() => {
                    if (toast.parentNode) {
                        toast.parentNode.removeChild(toast)
                    }
                }, 300)
            }, 3000)
        }
    }
}
</script>

<style scoped>
.tool-container {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-height: 100vh;
    padding: 60px 20px 40px;
    max-width: 680px;
    margin: 0 auto;
    box-sizing: border-box;
    gap: 1rem;
    text-align: left;
}

.tool-title {
    font-size: 1.75rem;
    margin: 0;
    text-align: center;
}

.tool-description {
    color: var(--text-gray);
    font-size: 0.9rem;
    text-align: center;
    margin: 0;
    line-height: 1.5;
}

/* 模式切換 */
.mode-tabs {
    display: flex;
    gap: 0.5rem;
    background-color: var(--secondary-bg);
    padding: 4px;
    border-radius: 10px;
}

.mode-tab {
    flex: 1;
    padding: 10px;
    border: none;
    border-radius: var(--border-radius);
    background: transparent;
    color: var(--text-gray);
    font-size: 0.95rem;
    font-weight: bold;
    cursor: pointer;
    transition: all 0.2s;
}

.mode-tab:hover:not(:disabled) {
    color: var(--text-gray-light);
}

.mode-tab.active {
    background-color: var(--primary-blue);
    color: white;
}

.mode-tab:disabled {
    cursor: not-allowed;
}

/* 上傳區 */
.drop-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1.75rem 1rem;
    border: 2px dashed var(--border-gray);
    border-radius: var(--border-radius-lg);
    color: var(--text-gray);
    cursor: pointer;
    text-align: center;
    transition: all 0.2s;
}

.drop-zone p {
    margin: 0;
    font-size: 0.9rem;
}

.drop-zone:hover,
.drop-zone:focus-within,
.drop-zone.dragging {
    border-color: var(--primary-blue);
    color: var(--text-gray-light);
    background-color: rgba(66, 153, 225, 0.08);
}

/* 檔案列表 */
.file-section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
}

.file-summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.85rem;
    color: var(--text-gray);
}

.link-button {
    border: none;
    background: none;
    color: #63b3ed;
    font-size: 0.85rem;
    cursor: pointer;
    padding: 0;
}

.link-button:disabled {
    color: var(--border-gray);
    cursor: not-allowed;
}

.file-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-height: 420px;
    overflow-y: auto;
}

.file-item,
.file-card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    background-color: var(--secondary-bg);
    border-radius: var(--border-radius);
    padding: 10px 12px;
}

.file-card {
    border-radius: var(--border-radius-lg);
    padding: 0.85rem 1rem;
}

.file-index {
    flex-shrink: 0;
    width: 1.75rem;
    text-align: center;
    font-size: 0.85rem;
    font-weight: bold;
    color: var(--text-gray-dark);
    font-variant-numeric: tabular-nums;
}

.file-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
}

.file-name {
    font-size: 0.9rem;
    color: var(--text-gray-light);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.file-meta {
    font-size: 0.75rem;
    color: var(--text-gray-dark);
}

.item-error {
    font-size: 0.8rem;
    color: #fc8181;
}

.item-error a {
    color: #63b3ed;
    margin-left: 0.25rem;
}

.file-actions {
    display: flex;
    gap: 0.25rem;
    flex-shrink: 0;
}

.icon-button {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    border: none;
    border-radius: 6px;
    background-color: var(--primary-bg);
    color: var(--text-gray);
    font-size: 0.9rem;
    cursor: pointer;
    transition: background-color 0.2s, color 0.2s;
}

.icon-button:hover:not(:disabled) {
    background-color: var(--accent-bg);
    color: var(--text-gray-light);
}

.icon-button.remove:hover:not(:disabled) {
    color: var(--danger-red);
}

.icon-button:disabled {
    opacity: 0.35;
    cursor: not-allowed;
}

/* 分割設定 */
.settings-section {
    background-color: var(--secondary-bg);
    border-radius: var(--border-radius-lg);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

.split-options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
}

.split-option {
    padding: 0.65rem 0.5rem;
    border: 2px solid transparent;
    border-radius: var(--border-radius);
    background-color: var(--primary-bg);
    color: var(--text-gray);
    font-size: 0.9rem;
    font-weight: bold;
    cursor: pointer;
    transition: all 0.2s;
}

.split-option:hover:not(:disabled) {
    background-color: var(--accent-bg);
}

.split-option.active {
    background-color: var(--primary-blue);
    border-color: #63b3ed;
    color: white;
}

.split-option:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.setting-label {
    display: block;
    margin-bottom: 0.4rem;
    font-size: 0.85rem;
    color: #cbd5e0;
}

.text-input {
    width: 100%;
    padding: 10px 12px;
    border: 2px solid var(--border-gray);
    border-radius: var(--border-radius);
    background-color: var(--primary-bg);
    color: white;
    font-size: 1rem;
    box-sizing: border-box;
    font-family: inherit;
    transition: border-color 0.3s;
}

.text-input:focus {
    outline: none;
    border-color: var(--primary-blue);
}

.text-input.invalid {
    border-color: var(--danger-red);
}

.text-input::placeholder {
    color: var(--text-gray-dark);
}

.range-feedback {
    margin: 0.4rem 0 0;
    min-height: 1.2em;
    font-size: 0.8rem;
    color: var(--text-gray-dark);
}

.settings-section > .range-feedback {
    margin: 0;
}

.range-feedback.error {
    color: #fc8181;
}

.full-btn {
    width: 100%;
}

/* RWD */
@media (max-width: 768px) {
    .tool-container {
        padding: 70px 15px 30px;
    }

    .tool-title {
        font-size: 1.5rem;
    }
}

@media (max-width: 480px) {
    .file-item {
        gap: 0.5rem;
        padding: 8px 10px;
    }

    .file-index {
        width: 1.25rem;
    }

    .icon-button {
        width: 30px;
        height: 30px;
    }

    .split-option {
        font-size: 0.82rem;
    }
}
</style>
