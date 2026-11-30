import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

// カメラ起動・停止をアプリ全体で直列化するキュー（前カメラ解放完了前に次が起動する競合を防止）
let scannerLifecycleQueue: Promise<void> = Promise.resolve()
let globalGeneration = 0

function enqueueLifecycle(task: () => Promise<void>): Promise<void> {
    const next = scannerLifecycleQueue.then(task, task)
    scannerLifecycleQueue = next.catch(() => {})
    return next
}

/** コンテナ内の全 video 要素の MediaStreamTrack を強制停止してハードウェアカメラを確実に解放 */
function releaseVideoTracks(container: HTMLElement | null) {
    if (!container) return
    const videos = container.querySelectorAll('video')
    videos.forEach((video) => {
        try {
            const stream = video.srcObject as MediaStream | null
            if (stream && typeof stream.getTracks === 'function') {
                stream.getTracks().forEach((track) => {
                    try {
                        track.stop()
                    } catch (_) {}
                })
            }
            video.pause()
            video.srcObject = null
        } catch (_) {}
    })
}

/**
 * iPhone SE / iPad mini / Android等の端末差分に強く、1回で確実にQRコードをスキャンする高耐久スキャナーヘルパー
 */
export function startRobustQRScanner(
    elementId: string,
    onSuccess: (decodedText: string) => void,
    onError?: (error: any) => void
): () => void {
    const myGen = ++globalGeneration
    let isStopped = false
    let html5Qrcode: Html5Qrcode | null = null
    let videoObserver: MutationObserver | null = null
    let lastDecodedText = ''
    let lastDecodedAt = 0

    // セキュアコンテキスト（HTTPS）および getUserMedia 対応チェック
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const envError = new Error(
            'カメラAPIが利用できません。HTTPS環境でアクセスしているか、ブラウザのカメラ権限をご確認ください。'
        )
        console.error('[QRScanner] mediaDevices.getUserMedia is unavailable')
        if (onError) onError(envError)
        return () => {
            isStopped = true
        }
    }

    const qrboxFunction = (viewfinderWidth: number, viewfinderHeight: number) => {
        const minEdge = Math.min(viewfinderWidth, viewfinderHeight)
        if (minEdge <= 0) {
            return { width: 160, height: 160 }
        }
        // viewfinder を超えない安全なサイズにクランプ（iPadOS / 小画面端末でのサイズエラー防止）
        const target = Math.floor(minEdge * 0.75)
        const safeSize = Math.min(minEdge - 8, Math.max(target, Math.min(160, minEdge - 8)))
        const finalSize = Math.max(50, safeSize)
        return {
            width: finalSize,
            height: finalSize,
        }
    }

    // aspectRatio を固定すると iPadOS や一部 Android で制約エラー・映像非表示になるため指定しない
    const config = {
        fps: 15,
        qrbox: qrboxFunction,
    }

    const handleSuccess = (decodedText: string) => {
        if (isStopped || myGen !== globalGeneration) return
        // 15fps による同一QRの連続多重発火を抑制（1.5秒クールダウン）
        const now = Date.now()
        if (decodedText === lastDecodedText && now - lastDecodedAt < 1500) {
            return
        }
        lastDecodedText = decodedText
        lastDecodedAt = now
        onSuccess(decodedText)
    }

    const handleFailure = () => {
        // フレームエラーは無視
    }

    // iPadOS / iOS Safari / Android 対策: video要素生成直後に playsinline と muted を確実に付与
    const applyVideoAttributes = (videoElem: HTMLVideoElement) => {
        videoElem.setAttribute('playsinline', 'true')
        videoElem.setAttribute('webkit-playsinline', 'true')
        videoElem.setAttribute('muted', 'true')
        videoElem.setAttribute('autoplay', 'true')
        videoElem.muted = true
        videoElem.playsInline = true
        videoElem.play().catch(() => {})
    }

    const stopAndClear = async () => {
        if (videoObserver) {
            videoObserver.disconnect()
            videoObserver = null
        }
        const container = document.getElementById(elementId)
        if (html5Qrcode) {
            const instance = html5Qrcode
            html5Qrcode = null
            try {
                if (instance.isScanning) {
                    await instance.stop()
                }
            } catch (e) {
                console.warn('[QRScanner] Error during stop:', e)
            } finally {
                try {
                    instance.clear()
                } catch (_) {}
            }
        }
        // 次世代のスキャナーがまだ動いていない場合のみ DOM とトラックを清掃
        if (myGen === globalGeneration) {
            releaseVideoTracks(container)
            if (container) container.innerHTML = ''
        }
    }

    const tryStart = async (cameraIdOrConfig: string | MediaTrackConstraints, container: HTMLElement) => {
        if (!html5Qrcode || isStopped || myGen !== globalGeneration) return false
        await html5Qrcode.start(cameraIdOrConfig, config, handleSuccess, handleFailure)
        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return true
        }
        const videoElem = container.querySelector('video')
        if (videoElem) {
            applyVideoAttributes(videoElem)
        }
        return true
    }

    // キュー経由で前のカメラ停止完了を確実に待ってから起動する
    enqueueLifecycle(async () => {
        if (isStopped || myGen !== globalGeneration) return

        const container = document.getElementById(elementId)
        if (!container) return

        // 以前の残骸・残留トラックを完全にクリーンアップ
        releaseVideoTracks(container)
        container.innerHTML = ''

        try {
            html5Qrcode = new Html5Qrcode(elementId, {
                formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
                verbose: false,
            })
        } catch (e) {
            console.error('[QRScanner] Failed to create Html5Qrcode instance:', e)
            if (!isStopped && myGen === globalGeneration && onError) onError(e)
            return
        }

        videoObserver = new MutationObserver(() => {
            const videoElem = container.querySelector('video')
            if (videoElem) {
                applyVideoAttributes(videoElem)
            }
        })
        videoObserver.observe(container, { childList: true, subtree: true })

        let firstError: any = null

        // 第1優先: { facingMode: "environment" } (iOS Safari / iPadOS / Android 共通標準背面カメラ)
        try {
            if (await tryStart({ facingMode: 'environment' }, container)) return
        } catch (e1) {
            firstError = e1
            console.warn('[QRScanner] Standard facingMode environment failed:', e1)
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return
        }

        // 第2優先: { facingMode: { exact: "environment" } } (一部Android)
        try {
            if (await tryStart({ facingMode: { exact: 'environment' } }, container)) return
        } catch (e2) {
            console.warn('[QRScanner] Exact environment facingMode failed:', e2)
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return
        }

        // 第3優先: getCameras() によるデバイス特定（カメラ一覧取得）
        try {
            const cameras = await Html5Qrcode.getCameras()
            if (isStopped || myGen !== globalGeneration) {
                await stopAndClear()
                return
            }
            if (cameras && cameras.length > 0) {
                const rearCam =
                    cameras.find((c) => {
                        const label = c.label.toLowerCase()
                        return (
                            label.includes('back') ||
                            label.includes('rear') ||
                            label.includes('環境') ||
                            label.includes('背面') ||
                            label.includes('アウト') ||
                            label.includes('広角')
                        )
                    }) || cameras[cameras.length - 1]

                if (await tryStart(rearCam.id, container)) return
            }
        } catch (e3) {
            console.warn('[QRScanner] getCameras fallback failed:', e3)
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return
        }

        // 第4優先: 空制約 {} （端末デフォルトカメラ）
        try {
            if (await tryStart({} as any, container)) return
        } catch (e4) {
            console.warn('[QRScanner] Empty constraints fallback failed:', e4)
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return
        }

        // 第5優先: フォールバック（標準フロント/任意カメラ）
        try {
            if (await tryStart({ facingMode: 'user' }, container)) return
        } catch (e5) {
            console.error('[QRScanner] All camera start attempts failed:', e5)
            await stopAndClear()
            if (!isStopped && myGen === globalGeneration && onError) {
                onError(firstError || e5)
            }
        }
    })

    // クリーンアップ関数（停止もキューに乗せて次の起動と直列化）
    return () => {
        isStopped = true
        void enqueueLifecycle(async () => {
            await stopAndClear()
        })
    }
}
