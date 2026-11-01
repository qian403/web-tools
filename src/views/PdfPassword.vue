<template>
    <div class="page-container">
        <BackToHome />

        <main class="tool-container">
            <h1 class="tool-title">PDF 密碼移除 / 加密</h1>
            <p class="tool-description">
                移除 PDF 密碼或為 PDF 加上密碼，可一次處理多個檔案。檔案只在瀏覽器本機處理，不會上傳到任何伺服器。
            </p>

            <!-- 模式切換 -->
            <div class="mode-tabs" role="tablist" aria-label="處理模式">
                <button
                    v-for="m in modes"
                    :key="m.value"
                    type="button"
                    role="tab"
                    :aria-selected="mode === m.value"
                    :class="['mode-tab', { active: mode === m.value }]"
                    :disabled="processing"
                    @click="switchMode(m.value)"
                >
                    {{ m.label }}
                </button>
            </div>

            <!-- 密碼設定 -->
            <section class="settings-section">
                <template v-if="mode === 'decrypt'">
                    <label for="decrypt-password" class="setting-label">PDF 密碼（所有檔案共用）</label>
                    <div class="password-field">
                        <input
                            id="decrypt-password"
                            v-model="decryptPassword"
                            :type="showPassword ? 'text' : 'password'"
                            class="text-input"
                            placeholder="輸入密碼；只有權限限制的 PDF 可留空"
                            autocomplete="off"
                            @keydown.enter="processAll"
                        />
                        <button type="button" class="toggle-visibility" @click="showPassword = !showPassword">
                            {{ showPassword ? '隱藏' : '顯示' }}
                        </button>
                    </div>
                    <p class="hint">若某些檔案的密碼不同，處理後可在該檔案旁個別輸入密碼重試。</p>
                </template>

                <template v-else>
                    <div class="field-grid">
                        <div>
                            <label for="user-password" class="setting-label">開啟密碼 *</label>
                            <div class="password-field">
                                <input
                                    id="user-password"
                                    v-model="userPassword"
                                    :type="showPassword ? 'text' : 'password'"
                                    class="text-input"
                                    placeholder="開啟 PDF 時需要輸入"
                                    autocomplete="new-password"
                                />
                                <button type="button" class="toggle-visibility" @click="showPassword = !showPassword">
                                    {{ showPassword ? '隱藏' : '顯示' }}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label for="confirm-password" class="setting-label">確認開啟密碼 *</label>
                            <input
                                id="confirm-password"
                                v-model="confirmPassword"
                                :type="showPassword ? 'text' : 'password'"
                                :class="['text-input', { invalid: confirmMismatch }]"
                                placeholder="再輸入一次"
                                autocomplete="new-password"
                            />
                        </div>
                    </div>

                    <label for="owner-password" class="setting-label">擁有者密碼（選填）</label>
                    <input
                        id="owner-password"
                        v-model="ownerPassword"
                        :type="showPassword ? 'text' : 'password'"
                        class="text-input"
                        placeholder="留空則自動產生隨機密碼"
                        autocomplete="new-password"
                    />
                    <p class="hint">擁有者密碼用來解除下方的權限限制，必須和開啟密碼不同，權限限制才有效。</p>

                    <div class="permissions">
                        <label class="checkbox"><input v-model="allowPrint" type="checkbox" /> 允許列印</label>
                        <label class="checkbox"><input v-model="allowCopy" type="checkbox" /> 允許複製內容</label>
                        <label class="checkbox"><input v-model="allowModify" type="checkbox" /> 允許編輯</label>
                    </div>
                    <p class="hint">使用 AES-256 加密。</p>
                </template>
            </section>

            <!-- 上傳區 -->
            <div
                :class="['drop-zone', { dragging }]"
                role="button"
                tabindex="0"
                aria-label="選擇或拖曳 PDF 檔案"
                @click="$refs.fileInput.click()"
                @keydown.enter.prevent="$refs.fileInput.click()"
                @keydown.space.prevent="$refs.fileInput.click()"
                @dragover.prevent="dragging = true"
                @dragleave.prevent="dragging = false"
                @drop.prevent="onDrop"
            >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="12" y1="18" x2="12" y2="12" />
                    <polyline points="9 15 12 12 15 15" />
                </svg>
                <p>點擊或拖曳 PDF 到這裡（可多選）</p>
                <input
                    ref="fileInput"
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    hidden
                    @change="onFileSelect"
                />
            </div>

            <!-- 檔案列表 -->
            <section v-if="files.length" class="file-section">
                <div class="file-summary">
                    <span>共 {{ files.length }} 個檔案，完成 {{ doneCount }} 個</span>
                    <button type="button" class="link-button" :disabled="processing" @click="clearFiles">清除全部</button>
                </div>

                <ul class="file-list">
                    <li v-for="item in files" :key="item.id" class="file-item">
                        <div class="file-main">
                            <div class="file-info">
                                <span class="file-name" :title="item.file.name">{{ item.file.name }}</span>
                                <span class="file-size">{{ formatSize(item.file.size) }}</span>
                            </div>
                            <span :class="['status', item.status]">{{ statusText(item) }}</span>
                            <div class="file-actions">
                                <button
                                    v-if="item.status === 'done'"
                                    type="button"
                                    class="small-button primary"
                                    @click="downloadOne(item)"
                                >
                                    下載
                                </button>
                                <button
                                    type="button"
                                    class="small-button"
                                    :disabled="processing && item.status === 'processing'"
                                    :aria-label="`移除 ${item.file.name}`"
                                    @click="removeFile(item)"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        <div v-if="mode === 'decrypt' && item.status === 'wrong-password'" class="retry-row">
                            <input
                                v-model="item.password"
                                :type="showPassword ? 'text' : 'password'"
                                class="text-input small"
                                placeholder="輸入這個檔案的密碼"
                                autocomplete="off"
                                :aria-label="`${item.file.name} 的密碼`"
                                @keydown.enter="retry(item)"
                            />
                            <button
                                type="button"
                                class="small-button primary"
                                :disabled="processing || !item.password"
                                @click="retry(item)"
                            >
                                重試
                            </button>
                        </div>
                    </li>
                </ul>

                <div class="action-buttons">
                    <Button variant="primary" :disabled="!canProcess" @click="processAll">
                        {{ processing ? `處理中…（${progress}/${progressTotal}）` : (mode === 'decrypt' ? '移除密碼' : '加密') }}
                    </Button>
                    <Button variant="success" :disabled="processing || doneCount === 0" @click="downloadAll">
                        {{ doneCount > 1 ? `全部下載（ZIP，${doneCount} 個）` : '下載' }}
                    </Button>
                </div>
            </section>
        </main>
    </div>
</template>

<script>
import { zipSync } from 'fflate'
import BackToHome from '@/components/BackToHome.vue'
import Button from '@/components/Button.vue'
import { preloadQpdf, removePassword, addPassword, terminateQpdf } from '@/utils/qpdf'

let nextId = 1

function randomPassword(length = 32) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    const values = crypto.getRandomValues(new Uint32Array(length))
    return Array.from(values, v => chars[v % chars.length]).join('')
}

export default {
    name: 'PdfPassword',
    components: {
        BackToHome,
        Button
    },
    data() {
        return {
            mode: 'decrypt',
            modes: [
                { value: 'decrypt', label: '移除密碼' },
                { value: 'encrypt', label: '加密' }
            ],
            decryptPassword: '',
            userPassword: '',
            confirmPassword: '',
            ownerPassword: '',
            allowPrint: true,
            allowCopy: true,
            allowModify: true,
            showPassword: false,
            files: [],
            dragging: false,
            processing: false,
            progress: 0,
            progressTotal: 0
        }
    },
    computed: {
        doneCount() {
            return this.files.filter(f => f.status === 'done').length
        },
        confirmMismatch() {
            return this.confirmPassword !== '' && this.confirmPassword !== this.userPassword
        },
        canProcess() {
            if (this.processing || !this.files.some(f => f.status !== 'done')) return false
            if (this.mode === 'encrypt') {
                return this.userPassword !== '' && this.userPassword === this.confirmPassword
            }
            return true
        }
    },
    mounted() {
        // 先在背景下載 wasm，按下處理時就不用等
        preloadQpdf().catch(() => {})
    },
    beforeUnmount() {
        // 離開頁面時釋放 worker 與處理結果佔用的記憶體
        terminateQpdf()
        this.files = []
    },
    methods: {
        switchMode(mode) {
            if (this.mode === mode) return
            this.mode = mode
            // 換模式後之前的結果已不適用
            this.files.forEach(f => this.resetItem(f))
        },
        resetItem(item) {
            item.status = 'pending'
            item.result = null
            item.error = ''
            item.password = ''
        },
        addFiles(fileList) {
            const pdfs = Array.from(fileList).filter(
                f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
            )
            if (pdfs.length < fileList.length) {
                this.showToast('已略過非 PDF 檔案', 'info')
            }
            pdfs.forEach(file => {
                this.files.push({ id: nextId++, file, status: 'pending', result: null, error: '', password: '' })
            })
        },
        onFileSelect(event) {
            this.addFiles(event.target.files)
            event.target.value = ''
        },
        onDrop(event) {
            this.dragging = false
            this.addFiles(event.dataTransfer.files)
        },
        removeFile(item) {
            this.files = this.files.filter(f => f !== item)
        },
        clearFiles() {
            this.files = []
        },
        async processItem(item, password) {
            item.status = 'processing'
            item.error = ''
            try {
                item.result = this.mode === 'decrypt'
                    ? await removePassword(item.file, password)
                    : await addPassword(item.file, {
                        userPassword: this.userPassword,
                        ownerPassword: this.ownerPassword || randomPassword(),
                        allowPrint: this.allowPrint,
                        allowCopy: this.allowCopy,
                        allowModify: this.allowModify
                    })
                item.status = 'done'
            } catch (err) {
                item.status = err.code || 'error'
                item.error = err.message
            }
        },
        async processAll() {
            if (!this.canProcess) return
            const targets = this.files.filter(f => f.status !== 'done')

            this.processing = true
            this.progress = 0
            this.progressTotal = targets.length
            for (const item of targets) {
                const password = this.mode === 'decrypt' ? (item.password || this.decryptPassword) : ''
                await this.processItem(item, password)
                this.progress++
            }
            this.processing = false

            const failed = targets.filter(f => f.status !== 'done').length
            if (failed === 0) {
                this.showToast(`已完成 ${targets.length} 個檔案`, 'success')
            } else {
                this.showToast(`${targets.length - failed} 個成功，${failed} 個未完成`, 'error')
            }
        },
        async retry(item) {
            if (this.processing || !item.password) return
            this.processing = true
            this.progress = 0
            this.progressTotal = 1
            await this.processItem(item, item.password)
            this.progress = 1
            this.processing = false
            if (item.status === 'done') this.showToast('已移除密碼', 'success')
        },
        outputName(item) {
            const base = item.file.name.replace(/\.pdf$/i, '')
            return `${base}${this.mode === 'decrypt' ? '_unlocked' : '_encrypted'}.pdf`
        },
        saveBlob(blob, filename) {
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = filename
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
        },
        downloadOne(item) {
            this.saveBlob(new Blob([item.result], { type: 'application/pdf' }), this.outputName(item))
        },
        downloadAll() {
            const done = this.files.filter(f => f.status === 'done')
            if (done.length === 0) return
            if (done.length === 1) {
                this.downloadOne(done[0])
                return
            }

            const entries = {}
            done.forEach(item => {
                let name = this.outputName(item)
                // 避免同名檔案在 ZIP 內互相覆蓋
                for (let i = 2; entries[name]; i++) {
                    name = this.outputName(item).replace(/\.pdf$/, ` (${i}).pdf`)
                }
                // PDF 本身已壓縮，不再壓縮以加快打包
                entries[name] = [item.result, { level: 0 }]
            })
            const zip = zipSync(entries)
            const suffix = this.mode === 'decrypt' ? 'unlocked' : 'encrypted'
            this.saveBlob(new Blob([zip], { type: 'application/zip' }), `pdf-${suffix}-${Date.now()}.zip`)
        },
        statusText(item) {
            switch (item.status) {
                case 'pending': return '待處理'
                case 'processing': return '處理中…'
                case 'done': return this.mode === 'decrypt' ? '已移除密碼' : '已加密'
                case 'wrong-password': return '密碼錯誤'
                case 'not-encrypted': return '此檔案沒有密碼'
                case 'already-encrypted': return '已有密碼，請先移除'
                case 'error': return item.error || '處理失敗'
                default: return ''
            }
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
    max-width: 760px;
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
    color: #a0aec0;
    font-size: 0.9rem;
    text-align: center;
    margin: 0;
    line-height: 1.5;
}

/* 模式切換 */
.mode-tabs {
    display: flex;
    gap: 0.5rem;
    background-color: #1a202c;
    padding: 4px;
    border-radius: 10px;
}

.mode-tab {
    flex: 1;
    padding: 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: #a0aec0;
    font-size: 0.95rem;
    font-weight: bold;
    cursor: pointer;
    transition: all 0.2s;
}

.mode-tab:hover:not(:disabled) {
    color: #e2e8f0;
}

.mode-tab.active {
    background-color: #4299e1;
    color: white;
}

.mode-tab:disabled {
    cursor: not-allowed;
}

/* 設定 */
.settings-section {
    background-color: #1a202c;
    border-radius: 12px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
}

.field-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
}

.setting-label {
    display: block;
    margin-bottom: 0.4rem;
    font-size: 0.85rem;
    color: #cbd5e0;
}

.password-field {
    display: flex;
    gap: 0.5rem;
}

.text-input {
    width: 100%;
    padding: 10px 12px;
    border: 2px solid #4a5568;
    border-radius: 8px;
    background-color: #2d3748;
    color: white;
    font-size: 0.95rem;
    box-sizing: border-box;
    font-family: inherit;
    transition: border-color 0.3s;
}

.text-input:focus {
    outline: none;
    border-color: #4299e1;
}

.text-input.invalid {
    border-color: #e53e3e;
}

.text-input::placeholder {
    color: #718096;
}

.text-input.small {
    padding: 6px 10px;
    font-size: 0.85rem;
}

.toggle-visibility {
    flex-shrink: 0;
    padding: 0 12px;
    border: 2px solid #4a5568;
    border-radius: 8px;
    background-color: #2d3748;
    color: #a0aec0;
    font-size: 0.85rem;
    cursor: pointer;
}

.toggle-visibility:hover {
    color: #e2e8f0;
}

.hint {
    margin: 0.4rem 0 0.75rem;
    font-size: 0.8rem;
    color: #718096;
    line-height: 1.4;
}

.hint:last-child {
    margin-bottom: 0;
}

.permissions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
}

.checkbox {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.9rem;
    color: #cbd5e0;
    cursor: pointer;
}

.checkbox input {
    width: 16px;
    height: 16px;
    accent-color: #4299e1;
}

/* 上傳區 */
.drop-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1.75rem 1rem;
    border: 2px dashed #4a5568;
    border-radius: 12px;
    color: #a0aec0;
    cursor: pointer;
    transition: all 0.2s;
}

.drop-zone p {
    margin: 0;
    font-size: 0.9rem;
}

.drop-zone:hover,
.drop-zone:focus-visible,
.drop-zone.dragging {
    border-color: #4299e1;
    color: #e2e8f0;
    background-color: rgba(66, 153, 225, 0.08);
    outline: none;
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
    color: #a0aec0;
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
    color: #4a5568;
    cursor: not-allowed;
}

.file-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-height: 360px;
    overflow-y: auto;
}

.file-item {
    background-color: #1a202c;
    border-radius: 8px;
    padding: 10px 12px;
}

.file-main {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.file-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
}

.file-name {
    font-size: 0.9rem;
    color: #e2e8f0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.file-size {
    font-size: 0.75rem;
    color: #718096;
}

.status {
    flex-shrink: 0;
    font-size: 0.8rem;
    padding: 3px 8px;
    border-radius: 999px;
    background-color: #2d3748;
    color: #a0aec0;
    max-width: 40%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.status.processing {
    color: #63b3ed;
}

.status.done {
    background-color: rgba(76, 175, 80, 0.15);
    color: #68d391;
}

.status.wrong-password,
.status.error {
    background-color: rgba(229, 62, 62, 0.15);
    color: #fc8181;
}

.status.not-encrypted,
.status.already-encrypted {
    background-color: rgba(236, 201, 75, 0.15);
    color: #f6e05e;
}

.file-actions {
    display: flex;
    gap: 0.4rem;
    flex-shrink: 0;
}

.small-button {
    padding: 5px 10px;
    border: none;
    border-radius: 6px;
    background-color: #2d3748;
    color: #a0aec0;
    font-size: 0.8rem;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background-color 0.2s;
}

.small-button:hover:not(:disabled) {
    background-color: #4a5568;
    color: #e2e8f0;
}

.small-button.primary {
    background-color: #4299e1;
    color: white;
}

.small-button.primary:hover:not(:disabled) {
    background-color: #3182ce;
}

.small-button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.retry-row {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;
}

.action-buttons {
    display: flex;
    gap: 0.5rem;
}

.action-buttons button {
    flex: 1;
}

/* RWD */
@media (max-width: 768px) {
    .tool-container {
        padding: 70px 15px 30px;
    }

    .tool-title {
        font-size: 1.5rem;
    }

    .field-grid {
        grid-template-columns: 1fr;
    }

    .action-buttons {
        flex-direction: column;
    }

    .action-buttons button {
        width: 100%;
    }
}
</style>
