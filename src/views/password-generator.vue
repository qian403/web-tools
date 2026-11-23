<template>
    <div class="page-container">
        <!-- 回到首頁按鈕 -->
        <BackToHome />

        <div class="tool-container">
            <h2 class="tool-title">隨機密碼產生器</h2>
            <p class="tool-description">自訂長度、大小寫、數字及特殊符號，產生安全的隨機密碼。</p>

            <!-- 密碼長度滑桿 -->
            <div class="form-group">
                <label for="length" class="form-label">密碼長度：{{ passwordLength }}</label>
                <input 
                    type="range" 
                    id="length" 
                    name="passwordLength"
                    v-model="passwordLength" 
                    min="1" 
                    max="64" 
                    aria-label="密碼長度滑桿"
                    aria-valuemin="1"
                    aria-valuemax="64"
                    :aria-valuenow="passwordLength"
                />
            </div>

            <!-- iOS 風格開關 -->
            <div class="switch-container">
                <div class="switch-item">
                    <label for="include-uppercase">包含大寫字母</label>
                    <label class="switch">
                        <input 
                            type="checkbox" 
                            id="include-uppercase" 
                            name="includeUppercase" 
                            v-model="includeUppercase"
                            aria-describedby="uppercase-desc"
                        />
                        <span class="slider round"></span>
                    </label>
                </div>

                <div class="switch-item">
                    <label for="include-numbers">包含數字</label>
                    <label class="switch">
                        <input 
                            type="checkbox" 
                            id="include-numbers" 
                            name="includeNumbers" 
                            v-model="includeNumbers"
                            aria-describedby="numbers-desc"
                        />
                        <span class="slider round"></span>
                    </label>
                </div>

                <div class="switch-item">
                    <label for="include-symbols">包含特殊符號</label>
                    <label class="switch">
                        <input 
                            type="checkbox" 
                            id="include-symbols" 
                            name="includeSymbols" 
                            v-model="includeSymbols"
                            aria-describedby="symbols-desc"
                        />
                        <span class="slider round"></span>
                    </label>
                </div>
            </div>

            <!-- 產生密碼 & 顯示結果 -->
            <div class="button-container">
                <Button variant="primary" @click="generatePassword" aria-label="產生隨機密碼">
                    {{ generatedPassword ? '重新產生' : '產生密碼' }}
                </Button>
            </div>
            <div class="result" :class="{ empty: !generatedPassword }">
                <template v-if="generatedPassword">
                    <button
                        type="button"
                        class="password-display"
                        :class="{ long: generatedPassword.length > 24 }"
                        title="點擊複製"
                        @click="copyToClipboard"
                    >{{ generatedPassword }}</button>
                    <Button variant="success" size="small" @click="copyToClipboard" aria-label="複製密碼到剪貼簿">複製密碼</Button>
                </template>
                <span v-else class="result-placeholder">點擊上方按鈕產生密碼</span>
            </div>
        </div>
    </div>
</template>

<script>
import BackToHome from '@/components/BackToHome.vue'
import Button from '@/components/Button.vue'

export default {
    name: 'RandomPasswordGenerator',
    components: {
        BackToHome,
        Button
    },
    data() {
        return {
            passwordLength: 12,
            includeUppercase: true,
            includeNumbers: true,
            includeSymbols: true,
            generatedPassword: ''
        }
    },
    methods: {
        generatePassword() {
            let chars = 'abcdefghijklmnopqrstuvwxyz'

            if (this.includeUppercase) {
                chars += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
            }
            if (this.includeNumbers) {
                chars += '0123456789'
            }
            if (this.includeSymbols) {
                chars += '!@#$%^&*()_+-=[]{}|;:,.<>/?'
            }

            // 使用 crypto.getRandomValues 取代 Math.random，並以拒絕取樣避免取模偏差
            const limit = Math.floor(0x100000000 / chars.length) * chars.length
            const buf = new Uint32Array(1)
            let password = ''
            while (password.length < this.passwordLength) {
                crypto.getRandomValues(buf)
                if (buf[0] < limit) password += chars[buf[0] % chars.length]
            }
            this.generatedPassword = password
        },
        async copyToClipboard() {
            if (!this.generatedPassword) return
            try {
                // navigator.clipboard 只在 HTTPS / localhost 可用
                if (navigator.clipboard) {
                    await navigator.clipboard.writeText(this.generatedPassword)
                } else {
                    this.fallbackCopy(this.generatedPassword)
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
.tool-description {
    color: #a0aec0;
    font-size: 0.9rem;
    text-align: center;
    margin-bottom: 1.25rem;
    line-height: 1.5;
}

input[type="range"] {
    width: 200px;
    margin-top: var(--spacing-sm);
}

/* iOS 風格開關容器 */
.switch-container {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-bottom: 1rem;
    align-items: flex-start;
}

.switch-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 200px;
}

/* iOS 風格開關本體 */
.switch {
    position: relative;
    display: inline-block;
    width: 40px;
    height: 24px;
}

.switch input {
    opacity: 0;
    width: 0;
    height: 0;
}

/* 滑動條 */
.slider {
    position: absolute;
    cursor: pointer;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: #ccc;
    transition: .4s;
    border-radius: 34px;
}

.slider:before {
    position: absolute;
    content: "";
    height: 18px;
    width: 18px;
    left: 3px;
    bottom: 3px;
    background-color: white;
    transition: .4s;
    border-radius: 50%;
}

/* 開關選中時的樣式 */
.switch input:checked+.slider {
    background-color: #4299e1;
}

.switch input:checked+.slider:before {
    transform: translateX(16px);
}

.button-container {
    margin-bottom: 2rem;
}

/* 密碼結果顯示區 */
.result {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-md);
    min-height: 160px;
    text-align: center;
    background-color: var(--secondary-bg);
    padding: var(--spacing-lg);
    border-radius: var(--border-radius);
    margin-top: var(--spacing-lg);
}

.result.empty {
    background-color: transparent;
    border: 1px dashed var(--border-gray);
}

.result-placeholder {
    color: var(--text-gray-dark);
    font-size: 0.95rem;
}

.password-display {
    width: 100%;
    padding: var(--spacing-md);
    border: 1px solid var(--border-gray);
    border-radius: var(--border-radius);
    background-color: var(--primary-bg);
    color: var(--primary-blue);
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: var(--font-2xl);
    font-weight: 600;
    letter-spacing: 0.05em;
    line-height: 1.4;
    overflow-wrap: anywhere;
    word-break: break-all;
    user-select: all;
    cursor: pointer;
    transition: border-color var(--transition-fast);
}

.password-display.long {
    font-size: var(--font-lg);
}

.password-display:hover {
    border-color: var(--primary-blue);
}
</style>