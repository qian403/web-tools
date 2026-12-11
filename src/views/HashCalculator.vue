<template>
    <div class="page-container">
        <BackToHome />

        <main class="tool-container">
            <h1 class="tool-title">雜湊計算</h1>
            <p class="tool-description">計算文字或檔案的 MD5 / SHA-1 / SHA-256 / SHA-512，全程於瀏覽器本機處理，檔案不會上傳。</p>

            <div class="main-content">
                <div class="toolbar">
                    <div class="segmented" role="radiogroup" aria-label="輸入類型">
                        <button
                            v-for="m in modes"
                            :key="m.value"
                            type="button"
                            role="radio"
                            :aria-checked="mode === m.value"
                            :class="{ active: mode === m.value }"
                            @click="setMode(m.value)"
                        >{{ m.label }}</button>
                    </div>
                    <div class="segmented" role="radiogroup" aria-label="輸出大小寫">
                        <button
                            type="button"
                            role="radio"
                            :aria-checked="!uppercase"
                            :class="{ active: !uppercase }"
                            @click="uppercase = false"
                        >abc</button>
                        <button
                            type="button"
                            role="radio"
                            :aria-checked="uppercase"
                            :class="{ active: uppercase }"
                            @click="uppercase = true"
                        >ABC</button>
                    </div>
                </div>

                <textarea
                    v-if="mode === 'text'"
                    v-model="text"
                    class="text-input"
                    rows="5"
                    placeholder="輸入文字"
                    aria-label="要計算雜湊的文字"
                    spellcheck="false"
                ></textarea>

                <label
                    v-else
                    class="dropzone"
                    :class="{ dragover: isDragging, compact: file }"
                    @dragover.prevent="isDragging = true"
                    @dragleave.prevent="handleDragLeave"
                    @drop.prevent="handleDrop"
                >
                    <template v-if="!file">
                        <svg class="dropzone-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                            <path d="M12 18v-6"/>
                            <path d="M9 15l3-3 3 3"/>
                        </svg>
                        <span class="dropzone-title">點擊選擇，或將檔案拖曳到此處</span>
                    </template>
                    <template v-else>
                        <span class="file-meta">
                            <span class="file-name" :title="file.name">{{ file.name }}</span>
                            <span class="file-size">{{ formatSize(file.size) }}<template v-if="isHashing"> · {{ progress }}%</template></span>
                            <span v-if="isHashing" class="progress-bar" aria-hidden="true">
                                <span class="progress-fill" :style="{ width: progress + '%' }"></span>
                            </span>
                        </span>
                        <button type="button" class="file-remove" aria-label="移除檔案" @click.prevent.stop="clearFile">✕</button>
                    </template>
                    <input
                        type="file"
                        class="sr-only"
                        aria-label="選擇或拖曳檔案"
                        @change="handleFileChange"
                    />
                </label>

                <ul class="results" :aria-busy="isHashing">
                    <li v-for="algo in algorithms" :key="algo.key">
                        <button
                            type="button"
                            class="hash-row"
                            :class="{ matched: matchedKey === algo.key }"
                            :disabled="!results"
                            :title="results ? '點擊複製' : ''"
                            @click="copy(algo)"
                        >
                            <span class="hash-label">
                                {{ algo.label }}
                                <span v-if="matchedKey === algo.key" class="match-tag">相符</span>
                            </span>
                            <span class="hash-value">{{ results ? format(results[algo.key]) : '—' }}</span>
                        </button>
                    </li>
                </ul>

                <div class="compare">
                    <input
                        v-model="expected"
                        type="text"
                        class="compare-input"
                        :class="compareState"
                        placeholder="貼上預期的雜湊值比對"
                        aria-label="預期的雜湊值"
                        spellcheck="false"
                        autocomplete="off"
                    />
                    <p v-if="compareState" class="compare-status" :class="compareState" role="status">
                        {{ compareState === 'match' ? `✓ 與 ${matchedLabel} 相符` : '✕ 都不相符' }}
                    </p>
                </div>
            </div>
        </main>
    </div>
</template>

<script>
import { createMD5, createSHA1, createSHA256, createSHA512 } from 'hash-wasm'
import BackToHome from '@/components/BackToHome.vue'

const CHUNK_SIZE = 4 * 1024 * 1024

const ALGORITHMS = [
    { key: 'md5', label: 'MD5', create: createMD5 },
    { key: 'sha1', label: 'SHA-1', create: createSHA1 },
    { key: 'sha256', label: 'SHA-256', create: createSHA256 },
    { key: 'sha512', label: 'SHA-512', create: createSHA512 }
]

export default {
    name: 'HashCalculator',
    components: {
        BackToHome
    },
    data() {
        return {
            modes: [
                { value: 'text', label: '文字' },
                { value: 'file', label: '檔案' }
            ],
            algorithms: ALGORITHMS,
            mode: 'text',
            text: '',
            file: null,
            isDragging: false,
            isHashing: false,
            progress: 0,
            results: null,
            uppercase: false,
            expected: ''
        }
    },
    computed: {
        normalizedExpected() {
            return this.expected.trim().toLowerCase()
        },
        matchedKey() {
            if (!this.results || !this.normalizedExpected) return null
            const hit = ALGORITHMS.find(a => this.results[a.key] === this.normalizedExpected)
            return hit ? hit.key : null
        },
        matchedLabel() {
            const hit = ALGORITHMS.find(a => a.key === this.matchedKey)
            return hit ? hit.label : ''
        },
        compareState() {
            if (!this.normalizedExpected || !this.results) return ''
            return this.matchedKey ? 'match' : 'mismatch'
        }
    },
    watch: {
        text() {
            if (this.mode === 'text') this.hashText()
        }
    },
    created() {
        // 非響應式的工作序號，用來作廢進行中的計算
        this.jobId = 0
        this.textHashers = null
    },
    beforeUnmount() {
        this.jobId++
    },
    methods: {
        startJob() {
            this.jobId++
            this.results = null
            this.progress = 0
            this.isHashing = false
            return this.jobId
        },
        setMode(mode) {
            if (this.mode === mode) return
            this.mode = mode
            this.file = null
            this.isDragging = false
            this.startJob()
            if (mode === 'text') this.hashText()
        },
        createHashers() {
            return Promise.all(ALGORITHMS.map(a => a.create()))
        },
        async hashText() {
            const job = this.startJob()
            if (!this.text) return
            // 文字雜湊為同步計算，可重複使用同一組 hasher
            if (!this.textHashers) this.textHashers = this.createHashers()
            const hashers = await this.textHashers
            if (job !== this.jobId) return
            const out = {}
            ALGORITHMS.forEach((a, i) => {
                hashers[i].init()
                hashers[i].update(this.text)
                out[a.key] = hashers[i].digest('hex')
            })
            this.results = out
        },
        async hashFile(file) {
            const job = this.startJob()
            this.isHashing = true
            try {
                const hashers = await this.createHashers()
                if (job !== this.jobId) return
                hashers.forEach(h => h.init())

                for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
                    const buf = await file.slice(offset, offset + CHUNK_SIZE).arrayBuffer()
                    if (job !== this.jobId) return
                    const chunk = new Uint8Array(buf)
                    hashers.forEach(h => h.update(chunk))
                    this.progress = Math.round((Math.min(offset + CHUNK_SIZE, file.size) / file.size) * 100)
                }

                const out = {}
                ALGORITHMS.forEach((a, i) => {
                    out[a.key] = hashers[i].digest('hex')
                })
                this.progress = 100
                this.results = out
            } catch (err) {
                if (job !== this.jobId) return
                console.error('Hash error:', err)
                this.showToast('讀取檔案失敗', 'error')
            } finally {
                if (job === this.jobId) this.isHashing = false
            }
        },
        setFile(f) {
            this.file = f
            this.hashFile(f)
        },
        clearFile() {
            this.file = null
            this.startJob()
        },
        handleFileChange(e) {
            const f = e.target.files && e.target.files[0]
            if (f) this.setFile(f)
            e.target.value = ''
        },
        handleDragLeave(e) {
            if (!e.currentTarget.contains(e.relatedTarget)) this.isDragging = false
        },
        handleDrop(e) {
            this.isDragging = false
            const f = e.dataTransfer.files && e.dataTransfer.files[0]
            if (f) this.setFile(f)
        },
        format(hex) {
            return this.uppercase ? hex.toUpperCase() : hex
        },
        async copy(algo) {
            if (!this.results) return
            const value = this.format(this.results[algo.key])
            try {
                // navigator.clipboard 只在 HTTPS / localhost 可用
                if (navigator.clipboard) {
                    await navigator.clipboard.writeText(value)
                } else {
                    this.fallbackCopy(value)
                }
                this.showToast(`已複製 ${algo.label}`, 'success')
            } catch {
                this.showToast('複製失敗，請手動複製', 'error')
            }
        },
        fallbackCopy(text) {
            const el = document.createElement('textarea')
            el.value = text
            el.style.position = 'fixed'
            el.style.opacity = '0'
            document.body.appendChild(el)
            el.select()
            const ok = document.execCommand('copy')
            document.body.removeChild(el)
            if (!ok) throw new Error('execCommand failed')
        },
        formatSize(bytes) {
            if (bytes === 0) return '0 B'
            const k = 1024
            const units = ['B', 'KB', 'MB', 'GB', 'TB']
            const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1)
            return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2)} ${units[i]}`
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
    max-width: 720px;
    box-sizing: border-box;
}

.tool-title {
    font-size: 1.75rem;
    margin-bottom: 0.5rem;
    color: var(--text-white);
}

.tool-description {
    color: var(--text-gray);
    font-size: 0.9rem;
    text-align: center;
    margin-bottom: 1.25rem;
    line-height: 1.5;
}

.main-content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    width: 100%;
}

.toolbar {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
}

.segmented {
    display: inline-flex;
    padding: 3px;
    gap: 2px;
    background-color: var(--secondary-bg);
    border-radius: var(--border-radius);
}

.segmented button {
    min-width: 64px;
    padding: 0.45rem 0.9rem;
    border: none;
    border-radius: 6px;
    background: none;
    color: var(--text-gray);
    font-weight: bold;
    font-size: 0.9rem;
    cursor: pointer;
    transition: background-color var(--transition-fast), color var(--transition-fast);
}

.segmented button:hover {
    color: var(--text-gray-light);
}

.segmented button.active {
    background-color: var(--primary-blue);
    color: var(--text-white);
}

.text-input,
.compare-input {
    width: 100%;
    padding: 0.75rem 1rem;
    border: 2px solid var(--border-gray);
    border-radius: var(--border-radius);
    background-color: var(--secondary-bg);
    color: var(--text-white);
    font-size: 1rem;
    box-sizing: border-box;
    transition: border-color var(--transition-fast);
}

.text-input {
    resize: vertical;
    min-height: 120px;
    line-height: 1.5;
}

.text-input:focus,
.compare-input:focus {
    outline: none;
    border-color: var(--primary-blue);
}

.text-input::placeholder,
.compare-input::placeholder {
    color: var(--text-gray-dark);
}

/* 拖放區 */
.dropzone {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-height: 120px;
    padding: 1.5rem;
    background-color: var(--secondary-bg);
    border: 2px dashed var(--border-gray);
    border-radius: var(--border-radius-lg);
    color: var(--text-gray);
    cursor: pointer;
    text-align: center;
    transition: border-color 0.25s, background-color 0.25s;
}

.dropzone.compact {
    flex-direction: row;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 1rem;
    text-align: left;
}

.dropzone:hover,
.dropzone:focus-within,
.dropzone.dragover {
    border-color: var(--primary-blue);
    background-color: #202838;
}

.dropzone-icon {
    color: var(--primary-blue);
}

.dropzone-title {
    font-weight: bold;
    color: var(--text-gray-light);
}

.file-meta {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    flex: 1;
    min-width: 0;
}

.file-name {
    color: var(--text-gray-light);
    font-weight: bold;
    overflow-wrap: anywhere;
}

.file-size {
    color: var(--text-gray-dark);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
}

.progress-bar {
    display: block;
    width: 100%;
    height: 6px;
    margin-top: 0.25rem;
    background-color: var(--primary-bg);
    border-radius: 3px;
    overflow: hidden;
}

.progress-fill {
    display: block;
    height: 100%;
    background-color: var(--primary-blue);
    transition: width 0.2s ease;
}

.file-remove {
    flex-shrink: 0;
    padding: 4px 8px;
    border: none;
    border-radius: 6px;
    background: none;
    color: var(--text-gray-dark);
    font-size: 1.1rem;
    cursor: pointer;
    transition: background-color var(--transition-fast), color var(--transition-fast);
}

.file-remove:hover {
    background-color: var(--primary-bg);
    color: var(--danger-red);
}

/* 結果 */
.results {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.hash-row {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    width: 100%;
    padding: 0.75rem 1rem;
    border: 2px solid transparent;
    border-radius: var(--border-radius);
    background-color: var(--secondary-bg);
    color: var(--text-gray-light);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.hash-row:hover:not(:disabled) {
    border-color: var(--border-gray);
}

.hash-row:disabled {
    cursor: default;
}

.hash-row.matched {
    border-color: var(--success-green);
    background-color: rgba(72, 187, 120, 0.1);
}

.hash-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8rem;
    font-weight: bold;
    color: var(--text-gray);
}

.match-tag {
    padding: 1px 8px;
    border-radius: 999px;
    background-color: var(--success-green);
    color: var(--text-white);
    font-size: 0.72rem;
}

.hash-value {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace;
    font-size: 0.9rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
}

.hash-row:disabled .hash-value {
    color: var(--text-gray-dark);
}

/* 比對 */
.compare {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

.compare-input {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace;
    font-size: 0.9rem;
}

.compare-input.match {
    border-color: var(--success-green);
}

.compare-input.mismatch {
    border-color: var(--danger-red);
}

.compare-status {
    margin: 0;
    font-size: 0.85rem;
    font-weight: bold;
}

.compare-status.match {
    color: #68d391;
}

.compare-status.mismatch {
    color: #fc8181;
}

@media (max-width: 768px) {
    .tool-container {
        padding: 70px 15px 30px;
        justify-content: flex-start;
    }

    .tool-title {
        font-size: 1.5rem;
    }
}

@media (max-width: 480px) {
    .hash-value {
        font-size: 0.8rem;
    }

    .text-input,
    .compare-input {
        font-size: 16px;
    }
}
</style>
