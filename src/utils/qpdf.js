// qpdf.worker.js 的呼叫介面
let worker = null
let nextId = 1
const pending = new Map()

function rejectAll(message) {
    pending.forEach(task => task.reject(Object.assign(new Error(message), { code: 'error' })))
    pending.clear()
}

function getWorker() {
    if (!worker) {
        worker = new Worker(new URL('./qpdf.worker.js', import.meta.url))
        worker.onmessage = ({ data }) => {
            const task = pending.get(data.id)
            if (!task) return
            pending.delete(data.id)
            if (data.ok) {
                task.resolve(data.output)
            } else {
                task.reject(Object.assign(new Error(data.message), { code: data.code }))
            }
        }
        // worker 崩潰（例如記憶體不足）時讓進行中的工作失敗，下次呼叫再重建
        worker.onerror = event => {
            event.preventDefault()
            const message = event.message || '處理程序發生錯誤'
            terminateQpdf()
            rejectAll(message)
        }
    }
    return worker
}

function call(type, payload = {}) {
    return new Promise((resolve, reject) => {
        const id = nextId++
        pending.set(id, { resolve, reject })
        getWorker().postMessage({ id, type, ...payload })
    })
}

export function preloadQpdf() {
    return call('preload')
}

/** 失敗時 err.code 為 not-encrypted / wrong-password / error */
export function removePassword(file, password) {
    return call('decrypt', { file, options: { password } })
}

/** 失敗時 err.code 為 already-encrypted / error */
export function addPassword(file, options) {
    return call('encrypt', { file, options })
}

export function terminateQpdf() {
    if (worker) {
        worker.terminate()
        worker = null
    }
    rejectAll('已取消')
}
