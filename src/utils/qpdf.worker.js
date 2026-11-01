// 在 Web Worker 內執行 qpdf，避免處理大型 PDF 時卡住畫面
import createQpdf from '@neslinesli93/qpdf-wasm'
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm'

const INPUT = '/input.pdf'
const OUTPUT = '/output.pdf'
const INVALID_PASSWORD = /invalid password/i

let wasmBlobUrlPromise = null

// wasm 只下載一次並轉成 blob URL，之後每次執行都建立新的 instance（qpdf 的 main 不適合重複呼叫）
function getWasmBlobUrl() {
    if (!wasmBlobUrlPromise) {
        wasmBlobUrlPromise = fetch(wasmUrl)
            .then(res => {
                if (!res.ok) throw new Error(`下載 qpdf.wasm 失敗（${res.status}）`)
                return res.blob()
            })
            .then(blob => URL.createObjectURL(new Blob([blob], { type: 'application/wasm' })))
            .catch(err => {
                wasmBlobUrlPromise = null
                throw err
            })
    }
    return wasmBlobUrlPromise
}

/**
 * 執行一次 qpdf 指令
 * @returns {{ code: number, stderr: string, output: Uint8Array | null }}
 */
async function runQpdf(args, input, { readOutput = false } = {}) {
    const blobUrl = await getWasmBlobUrl()
    const stderrBytes = []
    const qpdf = await createQpdf({
        noInitialRun: true,
        locateFile: () => blobUrl,
        // 這個 build 不支援 print/printErr，改用 FS.init 接管 stdout/stderr
        preRun: [
            mod => mod.FS.init(() => null, () => {}, byte => {
                if (byte !== null) stderrBytes.push(byte)
            })
        ]
    })

    qpdf.FS.writeFile(INPUT, input)

    let code
    try {
        code = qpdf.callMain(args)
    } catch (err) {
        // Emscripten 以 ExitStatus 例外回傳非零結束碼
        if (typeof err?.status === 'number') code = err.status
        else throw err
    }

    let output = null
    if (readOutput) {
        try {
            output = qpdf.FS.readFile(OUTPUT)
        } catch {
            output = null
        }
    }

    const stderr = new TextDecoder().decode(new Uint8Array(stderrBytes)).trim()
    return { code, stderr, output }
}

// qpdf 結束碼：0 成功、2 錯誤、3 有警告但成功
const isSuccess = code => code === 0 || code === 3

// qpdf 錯誤格式為「程式名: 檔名: 訊息」，只取訊息部分
const lastLine = text => text.split('\n').pop().split(': ').pop()

class QpdfError extends Error {
    constructor(code, message) {
        super(message)
        this.code = code
    }
}

async function isEncrypted(bytes) {
    const { code, stderr } = await runQpdf(['--is-encrypted', INPUT], bytes)
    // 有開啟密碼的檔案在沒給密碼時會直接回報 invalid password
    return code === 0 || INVALID_PASSWORD.test(stderr)
}

async function decrypt(bytes, password) {
    const args = []
    if (password) args.push(`--password=${password}`)
    args.push('--decrypt', INPUT, OUTPUT)
    return runQpdf(args, bytes, { readOutput: true })
}

async function removePassword(bytes, password) {
    if (!(await isEncrypted(bytes))) throw new QpdfError('not-encrypted', '此檔案沒有密碼')

    let result = await decrypt(bytes, password)
    // 只有擁有者密碼（權限限制）的檔案不需要密碼，輸入的密碼不對時改用空密碼再試
    if (password && INVALID_PASSWORD.test(result.stderr)) {
        const fallback = await decrypt(bytes, '')
        if (isSuccess(fallback.code) && fallback.output) result = fallback
    }

    const { code, stderr, output } = result
    if (isSuccess(code) && output) return output
    if (INVALID_PASSWORD.test(stderr)) throw new QpdfError('wrong-password', '密碼錯誤')
    throw new QpdfError('error', lastLine(stderr) || '無法處理此 PDF')
}

async function addPassword(bytes, { userPassword, ownerPassword, allowPrint, allowCopy, allowModify }) {
    if (await isEncrypted(bytes)) throw new QpdfError('already-encrypted', '已有密碼，請先移除')

    const args = [
        INPUT,
        '--encrypt',
        `--user-password=${userPassword}`,
        `--owner-password=${ownerPassword}`,
        '--bits=256'
    ]
    if (!allowPrint) args.push('--print=none')
    if (!allowCopy) args.push('--extract=n')
    if (!allowModify) args.push('--modify=none')
    args.push('--', OUTPUT)

    const { code, stderr, output } = await runQpdf(args, bytes, { readOutput: true })
    if (isSuccess(code) && output) return output
    throw new QpdfError('error', lastLine(stderr) || '加密失敗')
}

self.onmessage = async ({ data }) => {
    const { id, type, file, options } = data
    try {
        if (type === 'preload') {
            await getWasmBlobUrl()
            self.postMessage({ id, ok: true })
            return
        }

        const bytes = new Uint8Array(await file.arrayBuffer())
        const output = type === 'decrypt'
            ? await removePassword(bytes, options.password)
            : await addPassword(bytes, options)
        self.postMessage({ id, ok: true, output }, [output.buffer])
    } catch (err) {
        self.postMessage({ id, ok: false, code: err.code || 'error', message: err.message || String(err) })
    }
}
