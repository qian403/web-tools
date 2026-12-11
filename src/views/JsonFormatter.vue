<template>
    <div class="page-container">
        <BackToHome />

        <main class="tool-container">
            <h1 class="tool-title">JSON 格式化</h1>
            <p class="tool-description">驗證、格式化、壓縮 JSON，並可遞迴排序鍵名。</p>

            <div class="toolbar">
                <div class="segmented" role="radiogroup" aria-label="輸出模式">
                    <button
                        v-for="opt in modeOptions"
                        :key="opt.value"
                        type="button"
                        class="segment"
                        :class="{ active: mode === opt.value }"
                        role="radio"
                        :aria-checked="mode === opt.value"
                        @click="mode = opt.value"
                    >{{ opt.label }}</button>
                </div>

                <div
                    class="segmented"
                    :class="{ muted: mode !== 'format' }"
                    role="radiogroup"
                    aria-label="縮排"
                >
                    <button
                        v-for="opt in indentOptions"
                        :key="opt.value"
                        type="button"
                        class="segment"
                        :class="{ active: indent === opt.value }"
                        role="radio"
                        :aria-checked="indent === opt.value"
                        :disabled="mode !== 'format'"
                        @click="indent = opt.value"
                    >{{ opt.label }}</button>
                </div>

                <button
                    type="button"
                    class="segment toggle"
                    :class="{ active: sortKeys }"
                    :aria-pressed="sortKeys"
                    @click="sortKeys = !sortKeys"
                >鍵名排序 A→Z</button>
            </div>

            <div class="main-content">
                <section class="panel">
                    <div class="panel-header">
                        <label for="json-input" class="panel-title">輸入</label>
                        <Button variant="secondary" size="small" :disabled="!input" @click="clearInput">
                            清空
                        </Button>
                    </div>
                    <textarea
                        id="json-input"
                        ref="input"
                        v-model="input"
                        name="jsonInput"
                        class="json-input"
                        :class="{ invalid: parsed.error }"
                        placeholder='{"name": "web-tools"}'
                        spellcheck="false"
                        autocomplete="off"
                        autocapitalize="off"
                        :aria-invalid="!!parsed.error"
                        aria-describedby="json-status"
                    ></textarea>
                    <div id="json-status" class="status" :class="statusClass" aria-live="polite">
                        <template v-if="parsed.error">
                            <button
                                v-if="parsed.error.location"
                                type="button"
                                class="error-location"
                                title="跳到錯誤位置"
                                @click="focusError"
                            >第 {{ parsed.error.location.line }} 行，第 {{ parsed.error.location.column }} 列</button>
                            <span class="error-text">{{ parsed.error.message }}</span>
                        </template>
                        <span v-else-if="parsed.ok">JSON 格式正確</span>
                    </div>
                </section>

                <section class="panel">
                    <div class="panel-header">
                        <span class="panel-title">結果</span>
                        <Button variant="success" size="small" :disabled="!output" @click="copyToClipboard">
                            複製結果
                        </Button>
                    </div>
                    <pre
                        class="json-output"
                        :class="{ empty: !output }"
                        tabindex="0"
                        aria-label="格式化結果"
                    ><code v-if="highlighted" v-html="highlighted"></code><code v-else>{{ output }}</code></pre>
                </section>
            </div>
        </main>
    </div>
</template>

<script>
import BackToHome from '@/components/BackToHome.vue'
import Button from '@/components/Button.vue'
import { parseTree } from 'jsonc-parser'

const MODE_OPTIONS = [
    { value: 'format', label: '格式化' },
    { value: 'minify', label: '壓縮' }
]

const INDENT_OPTIONS = [
    { value: '2', label: '2 空格' },
    { value: '4', label: '4 空格' },
    { value: 'tab', label: 'Tab' }
]

// 超過此長度就不做語法上色，避免大檔案拖慢輸入
const HIGHLIGHT_LIMIT = 200000

const TOKEN_RE = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g

const escapeHtml = (str) => str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// 把字元索引換算成 1 起算的行列
const indexToLocation = (text, index) => {
    const before = text.slice(0, Math.max(0, Math.min(index, text.length)))
    const lines = before.split('\n')
    return { line: lines.length, column: lines[lines.length - 1].length + 1, index }
}

// 解析 V8 / Firefox 的 JSON.parse 錯誤訊息，取不到位置則回傳 null
const getErrorLocation = (text, message) => {
    const lineCol = /line (\d+) column (\d+)/.exec(message)
    const pos = /position (\d+)/.exec(message)
    if (pos) return indexToLocation(text, Number(pos[1]))
    if (lineCol) {
        const line = Number(lineCol[1])
        const column = Number(lineCol[2])
        const lines = text.split('\n')
        let index = 0
        for (let i = 0; i < line - 1 && i < lines.length; i++) index += lines[i].length + 1
        return { line, column, index: index + column - 1 }
    }
    // Chrome 常見的「Unexpected token ... is not valid JSON」不附位置，改由 jsonc-parser 定位
    const errors = []
    parseTree(text, errors, { disallowComments: true, allowTrailingComma: false })
    if (errors.length) return indexToLocation(text, errors[0].offset)
    if (/end of (JSON )?(input|data)/i.test(message)) return indexToLocation(text, text.length)
    return null
}

const sortKeysDeep = (value) => {
    if (Array.isArray(value)) return value.map(sortKeysDeep)
    if (value && typeof value === 'object') {
        return Object.keys(value).sort().reduce((acc, key) => {
            acc[key] = sortKeysDeep(value[key])
            return acc
        }, {})
    }
    return value
}

const highlightJson = (json) => {
    let html = ''
    let last = 0
    json.replace(TOKEN_RE, (match, str, colon, keyword, offset) => {
        html += escapeHtml(json.slice(last, offset))
        if (str) {
            html += colon
                ? `<span class="tk-key">${escapeHtml(str)}</span>${escapeHtml(colon)}`
                : `<span class="tk-string">${escapeHtml(str)}</span>`
        } else if (keyword) {
            html += `<span class="tk-${keyword === 'null' ? 'null' : 'bool'}">${keyword}</span>`
        } else {
            html += `<span class="tk-number">${escapeHtml(match)}</span>`
        }
        last = offset + match.length
        return match
    })
    return html + escapeHtml(json.slice(last))
}

export default {
    name: 'JsonFormatter',
    components: {
        BackToHome,
        Button
    },
    data() {
        return {
            modeOptions: MODE_OPTIONS,
            indentOptions: INDENT_OPTIONS,
            input: '',
            mode: 'format',
            indent: '2',
            sortKeys: false
        }
    },
    computed: {
        parsed() {
            if (!this.input.trim()) return { ok: false, error: null, value: undefined }
            try {
                return { ok: true, error: null, value: JSON.parse(this.input) }
            } catch (e) {
                return {
                    ok: false,
                    error: { message: e.message, location: getErrorLocation(this.input, e.message) },
                    value: undefined
                }
            }
        },
        output() {
            if (!this.parsed.ok) return ''
            const value = this.sortKeys ? sortKeysDeep(this.parsed.value) : this.parsed.value
            if (this.mode === 'minify') return JSON.stringify(value)
            return JSON.stringify(value, null, this.indent === 'tab' ? '\t' : Number(this.indent))
        },
        highlighted() {
            if (!this.output || this.output.length > HIGHLIGHT_LIMIT) return ''
            return highlightJson(this.output)
        },
        statusClass() {
            if (this.parsed.error) return 'is-error'
            if (this.parsed.ok) return 'is-ok'
            return ''
        }
    },
    methods: {
        clearInput() {
            this.input = ''
            this.$refs.input.focus()
        },
        focusError() {
            const loc = this.parsed.error && this.parsed.error.location
            if (!loc) return
            const el = this.$refs.input
            el.focus()
            el.setSelectionRange(loc.index, Math.min(loc.index + 1, this.input.length))
        },
        async copyToClipboard() {
            if (!this.output) return
            try {
                // navigator.clipboard 只在 HTTPS / localhost 可用，區網 IP 用 http 開時為 undefined
                if (navigator.clipboard) {
                    await navigator.clipboard.writeText(this.output)
                } else {
                    this.fallbackCopy(this.output)
                }
                this.showToast('已複製到剪貼簿！', 'success')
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
        showToast(message, type = 'info') {
            const toast = document.createElement('div')
            toast.className = `toast toast-${type}`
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
    min-height: 100vh;
    padding: 60px 20px 20px;
    max-width: 1100px;
    margin: 0 auto;
    box-sizing: border-box;
}

.tool-title {
    font-size: 1.75rem;
    margin-bottom: 0.5rem;
    text-align: center;
}

.tool-description {
    color: var(--text-gray);
    font-size: 0.9rem;
    text-align: center;
    margin-bottom: 1.5rem;
}

.toolbar {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
}

.segmented {
    display: inline-flex;
    padding: 3px;
    gap: 2px;
    background-color: var(--secondary-bg);
    border: 1px solid var(--border-gray);
    border-radius: var(--border-radius);
    transition: opacity var(--transition-fast);
}

.segmented.muted {
    opacity: 0.4;
}

.segment {
    padding: 6px 14px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text-gray);
    font-size: 0.875rem;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color var(--transition-fast), color var(--transition-fast);
}

.segment:hover:not(:disabled):not(.active) {
    color: var(--text-gray-light);
}

.segment:disabled {
    cursor: not-allowed;
}

.segment.active {
    background-color: var(--primary-blue);
    color: var(--text-white);
}

.segment.toggle {
    background-color: var(--secondary-bg);
    border: 1px solid var(--border-gray);
    padding: 9px 14px;
    border-radius: var(--border-radius);
}

.segment.toggle.active {
    background-color: rgba(66, 153, 225, 0.2);
    border-color: var(--primary-blue);
    color: var(--text-gray-light);
}

.main-content {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 1.5rem;
    flex: 1;
}

.panel {
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
    min-height: 44px;
}

.panel-title {
    font-size: 0.9rem;
    color: var(--text-gray-light);
}

.panel-header :deep(.base-button.small) {
    padding: 6px 14px;
    font-size: 0.875rem;
}

.json-input,
.json-output {
    width: 100%;
    height: 60vh;
    min-height: 280px;
    margin: 0;
    padding: 12px;
    border: 2px solid var(--border-gray);
    border-radius: var(--border-radius);
    background-color: var(--secondary-bg);
    color: var(--text-gray-light);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace;
    font-size: 0.875rem;
    line-height: 1.6;
    tab-size: 4;
    box-sizing: border-box;
}

.json-input {
    resize: vertical;
    white-space: pre;
    overflow: auto;
    transition: border-color var(--transition);
}

.json-input:focus {
    outline: none;
    border-color: var(--primary-blue);
}

.json-input.invalid {
    border-color: var(--danger-red);
}

.json-output {
    text-align: left;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.json-output.empty {
    border-style: dashed;
    background-color: transparent;
}

.json-output:focus-visible {
    outline: none;
    border-color: var(--primary-blue);
}

.json-output :deep(.tk-key) { color: #63b3ed; }
.json-output :deep(.tk-string) { color: #68d391; }
.json-output :deep(.tk-number) { color: #f6ad55; }
.json-output :deep(.tk-bool) { color: #d6bcfa; }
.json-output :deep(.tk-null) { color: var(--text-gray-dark); font-style: italic; }

.status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.75rem;
    min-height: 1.5rem;
    margin-top: 0.5rem;
    font-size: 0.85rem;
}

.status.is-ok {
    color: var(--success-green);
}

.status.is-ok::before {
    content: '✓';
    font-weight: bold;
}

.status.is-error {
    color: #feb2b2;
}

.error-location {
    padding: 2px 8px;
    border: none;
    border-radius: var(--border-radius-sm);
    background-color: var(--danger-red);
    color: var(--text-white);
    font-size: 0.8rem;
    font-weight: bold;
    cursor: pointer;
}

.error-text {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    overflow-wrap: anywhere;
    min-width: 0;
}

@media (max-width: 768px) {
    .tool-container {
        padding: 70px 15px 30px;
    }

    .main-content {
        grid-template-columns: minmax(0, 1fr);
        gap: 1rem;
    }

    .json-input,
    .json-output {
        height: 40vh;
        min-height: 200px;
        font-size: 16px;
    }

    .json-output {
        font-size: 0.85rem;
    }
}
</style>
