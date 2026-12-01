import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

export interface RobustQRScannerOptions {
    /** 映像フレーム描画および読み取り準備が完了したときに1回呼ばれる */
    onReady?: () => void
    /** スリープ復帰・OSカメラ奪取等でカメラストリームが途切れたときに呼ばれる */
    onStreamLost?: (reason: string) => void
}

// 前カメラの停止完了のみを直列化するPromise（権限プロンプト放置中のstartで永久デッドロックしない設計）
let lastCleanupPromise: Promise<void> = Promise.resolve()
let globalGeneration = 0

function enqueueCleanup(task: () => Promise<void>): Promise<void> {
    const next = lastCleanupPromise.then(task, task)
    lastCleanupPromise = next.catch(() => {})
    return next
}

/** タイムアウト付きでPromiseを待機する（RenderedCameraImpl.closeの永遠未解決バグ対策） */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | 'TIMEOUT'> {
    return new Promise((resolve, reject) => {
        let settled = false
        const timer = window.setTimeout(() => {
            if (!settled) {
                settled = true
                resolve('TIMEOUT')
            }
        }, timeoutMs)
        promise.then(
            (val) => {
                if (!settled) {
                    settled = true
                    window.clearTimeout(timer)
                    resolve(val)
                }
            },
            (err) => {
                if (!settled) {
                    settled = true
                    window.clearTimeout(timer)
                    reject(err)
                }
            }
        )
    })
}

/** ストリーム内の全トラックを強制停止 */
function stopMediaStream(stream: MediaStream | null | undefined) {
    if (!stream || typeof stream.getTracks !== 'function') return
    stream.getTracks().forEach((track) => {
        try {
            track.stop()
        } catch (_) {}
    })
}

/** コンテナ内の全 video 要素の MediaStreamTrack を強制停止してハードウェアカメラを確実に解放 */
function releaseVideoTracks(container: HTMLElement | null) {
    if (!container) return
    const videos = container.querySelectorAll('video')
    videos.forEach((video) => {
        try {
            stopMediaStream(video.srcObject as MediaStream | null)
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
    onError?: (error: any) => void,
    options?: RobustQRScannerOptions
): () => void {
    const myGen = ++globalGeneration
    let isStopped = false
    let html5Qrcode: Html5Qrcode | null = null
    let videoObserver: MutationObserver | null = null
    let healthCheckInterval: number | null = null
    let visibilityTimer: number | null = null
    let readyNotified = false
    let streamLostNotified = false
    let lastDecodedText = ''
    let lastDecodedAt = 0

    // Reactアンマウント後にDOM参照が消えても確実にハードウェア解放するための強参照キャッシュ
    let trackedContainer: HTMLElement | null = null
    const trackedVideos = new Set<HTMLVideoElement>()
    const trackedStreams = new Set<MediaStream>()
    const trackEndedCleanups: Array<() => void> = []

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

    // 複数QRが並ぶシートでの隣QR誤爆を防ぎつつ、窮屈さを緩和した短辺80%枠（安全クランプ付き）
    const qrboxFunction = (viewfinderWidth: number, viewfinderHeight: number) => {
        const minEdge = Math.min(viewfinderWidth, viewfinderHeight)
        if (minEdge <= 0) {
            return { width: 160, height: 160 }
        }
        const target = Math.floor(minEdge * 0.8)
        const safeSize = Math.min(minEdge - 8, Math.max(target, Math.min(180, minEdge - 8)))
        const finalSize = Math.max(50, safeSize)
        return {
            width: finalSize,
            height: finalSize,
        }
    }

    // aspectRatio を固定すると iPadOS や一部 Android で制約エラー・映像非表示になるため指定しない
    // 背面カメラ時は html5-qrcode の「1フレームおき鏡像描画＆2重デコード」バグを防ぐため disableFlip: true を明示
    const buildConfig = (isFrontCamera: boolean) => ({
        fps: 15,
        qrbox: qrboxFunction,
        disableFlip: !isFrontCamera,
    })

    const clearTimers = () => {
        if (healthCheckInterval !== null) {
            window.clearInterval(healthCheckInterval)
            healthCheckInterval = null
        }
        if (visibilityTimer !== null) {
            window.clearTimeout(visibilityTimer)
            visibilityTimer = null
        }
    }

    const detachTrackListeners = () => {
        while (trackEndedCleanups.length > 0) {
            const fn = trackEndedCleanups.pop()
            try {
                fn?.()
            } catch (_) {}
        }
    }

    const releaseTrackedResources = () => {
        detachTrackListeners()
        trackedStreams.forEach((stream) => stopMediaStream(stream))
        trackedStreams.clear()
        trackedVideos.forEach((video) => {
            try {
                stopMediaStream(video.srcObject as MediaStream | null)
                video.pause()
                video.srcObject = null
            } catch (_) {}
        })
        trackedVideos.clear()
        releaseVideoTracks(trackedContainer)
        const currentDom = document.getElementById(elementId)
        if (currentDom && myGen === globalGeneration) {
            releaseVideoTracks(currentDom)
        }
    }

    const notifyStreamLost = (reason: string) => {
        if (isStopped || myGen !== globalGeneration || streamLostNotified) return
        streamLostNotified = true
        isStopped = true
        void enqueueCleanup(async () => {
            await stopAndClear()
        })
        if (options?.onStreamLost) {
            options.onStreamLost(reason)
        } else if (onError) {
            onError(new Error(reason))
        }
    }

    const registerVideoAndTracks = (videoElem: HTMLVideoElement) => {
        trackedVideos.add(videoElem)
        const stream = videoElem.srcObject as MediaStream | null
        if (stream && !trackedStreams.has(stream)) {
            trackedStreams.add(stream)
            stream.getVideoTracks().forEach((track) => {
                const onTrackEnded = () => {
                    if (isStopped || myGen !== globalGeneration) return
                    notifyStreamLost('カメラの接続が一時停止されました。もう一度「カメラを起動する」を押して再開してください。')
                }
                track.addEventListener('ended', onTrackEnded)
                trackEndedCleanups.push(() => track.removeEventListener('ended', onTrackEnded))
            })
        }
    }

    const handleVisibilityChange = () => {
        if (isStopped || myGen !== globalGeneration) return
        if (document.visibilityState !== 'visible') return

        // バックグラウンド・スリープ復帰直後にトラック生死を確認（iOSの自動起動制約を避け、死んでいれば安全停止＋案内）
        if (visibilityTimer !== null) {
            window.clearTimeout(visibilityTimer)
        }
        visibilityTimer = window.setTimeout(() => {
            visibilityTimer = null
            if (isStopped || myGen !== globalGeneration || !readyNotified) return

            const container = trackedContainer || document.getElementById(elementId)
            const video = container?.querySelector('video') || Array.from(trackedVideos)[0] || null
            const stream = (video?.srcObject as MediaStream | null) || Array.from(trackedStreams)[0] || null
            const tracks = stream ? stream.getVideoTracks() : []
            const hasLiveTrack = tracks.some((t) => t.readyState === 'live')

            if (!video || !hasLiveTrack) {
                notifyStreamLost('スリープや別アプリから復帰したため、カメラを一時停止しました。「カメラを起動する」をタップして再開してください。')
                return
            }

            // トラックは生きているが一時停止されている場合は再生再開を試行
            if (video.paused) {
                video.play().catch(() => {
                    notifyStreamLost('復帰後にカメラ映像を再開できませんでした。「カメラを起動する」をタップして再開してください。')
                })
            }
        }, 350)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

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
        registerVideoAndTracks(videoElem)
        if (videoElem.paused) {
            videoElem.play().catch(() => {})
        }
    }

    /** 起動成功・映像再生開始後の best-effort 連続オートフォーカス適用（未対応端末では完全無視） */
    const applyBestEffortAutoFocus = (videoElem: HTMLVideoElement) => {
        try {
            const stream = videoElem.srcObject as MediaStream | null
            const track = stream?.getVideoTracks()?.[0]
            if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
                return
            }
            const caps = track.getCapabilities() as any
            if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
                track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }).catch(() => {})
            }
        } catch (_) {
            // 未対応端末は無視
        }
    }

    const stopAndClear = async () => {
        clearTimers()
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        if (videoObserver) {
            videoObserver.disconnect()
            videoObserver = null
        }
        const instance = html5Qrcode
        html5Qrcode = null

        if (instance) {
            try {
                // isScanning が false でも RenderedCamera が生存している窓があるため状態も確認し、2秒タイムアウトで保護
                const state = typeof instance.getState === 'function' ? instance.getState() : 0
                if (instance.isScanning || state === 2 || state === 3) {
                    const res = await withTimeout(instance.stop(), 2000)
                    if (res === 'TIMEOUT') {
                        console.warn('[QRScanner] instance.stop() timed out; forcing track release')
                    }
                }
            } catch (e) {
                console.warn('[QRScanner] Error during stop:', e)
            } finally {
                try {
                    instance.clear()
                } catch (_) {}
            }
        }

        // DOMアンマウント後でも強参照キャッシュから確実に全トラックを停止
        releaseTrackedResources()

        // 次世代のスキャナーがまだ動いていない場合のみ DOM を清掃
        if (myGen === globalGeneration) {
            const container = document.getElementById(elementId)
            if (container) container.innerHTML = ''
        }
    }

    /** カメラ許可・start()解決後の映像立ち上がりヘルスチェック（高さ0キャンバスやサイレント停止を検知） */
    const startHealthCheck = (container: HTMLElement) => {
        const startedAt = Date.now()
        const check = () => {
            if (isStopped || myGen !== globalGeneration) {
                clearTimers()
                return
            }
            const videoElem = container.querySelector('video')
            if (videoElem) {
                registerVideoAndTracks(videoElem)
                const canvasElem = container.querySelector('canvas') as HTMLCanvasElement | null
                const videoReady = videoElem.readyState >= 2 && videoElem.videoWidth > 0 && videoElem.clientHeight > 0
                const canvasReady = !canvasElem || (canvasElem.width > 0 && canvasElem.height > 0)
                if (videoReady && canvasReady && html5Qrcode?.isScanning) {
                    clearTimers()
                    applyBestEffortAutoFocus(videoElem)
                    if (!readyNotified) {
                        readyNotified = true
                        options?.onReady?.()
                    }
                    return
                }
            }

            // 権限許可済みにも関わらず4.5秒以上映像またはスキャン領域が立ち上がらない場合はサイレント放置せず通知
            if (Date.now() - startedAt > 4500) {
                clearTimers()
                console.error('[QRScanner] Camera stream started but video/canvas surface failed to become ready')
                const surfaceError = new Error(
                    'カメラ映像の描画を開始できませんでした。省電力モードや他アプリでカメラが使用中でないか確認し、再試行してください。'
                )
                isStopped = true
                void enqueueCleanup(async () => {
                    await stopAndClear()
                })
                if (myGen === globalGeneration && onError) {
                    onError(surfaceError)
                }
            }
        }

        check()
        if (!readyNotified && !isStopped) {
            healthCheckInterval = window.setInterval(check, 150)
        }
    }

    const createFreshInstance = (): Html5Qrcode => {
        return new Html5Qrcode(elementId, {
            formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
            verbose: false,
        })
    }

    const tryStart = async (
        cameraIdOrConfig: string | MediaTrackConstraints,
        container: HTMLElement,
        isFrontCamera: boolean
    ) => {
        if (isStopped || myGen !== globalGeneration) return false
        if (!html5Qrcode) {
            html5Qrcode = createFreshInstance()
        }
        try {
            await html5Qrcode.start(cameraIdOrConfig, buildConfig(isFrontCamera), handleSuccess, handleFailure)
        } catch (err) {
            // 失敗時に内部状態遷移が不整合にならないようインスタンスを破棄して次候補へ安全に渡す
            try {
                html5Qrcode.clear()
            } catch (_) {}
            html5Qrcode = null
            throw err
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return true
        }
        const videoElem = container.querySelector('video')
        if (videoElem) {
            applyVideoAttributes(videoElem)
        }
        startHealthCheck(container)
        return true
    }

    // 前のカメラ停止完了だけを待ってから起動開始（権限ダイアログ待ちで後続クリーンアップが詰まらない）
    void (async () => {
        await lastCleanupPromise
        if (isStopped || myGen !== globalGeneration) return

        const container = document.getElementById(elementId)
        if (!container) return
        trackedContainer = container

        // 以前の残骸・残留トラックを完全にクリーンアップ
        releaseVideoTracks(container)
        container.innerHTML = ''

        try {
            html5Qrcode = createFreshInstance()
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
            if (await tryStart({ facingMode: 'environment' }, container, false)) return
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
            if (await tryStart({ facingMode: { exact: 'environment' } }, container, false)) return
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

                if (await tryStart(rearCam.id, container, false)) return
            }
        } catch (e3) {
            console.warn('[QRScanner] getCameras fallback failed:', e3)
        }

        if (isStopped || myGen !== globalGeneration) {
            await stopAndClear()
            return
        }

        // 第4優先: フォールバック（標準フロント/任意カメラ・鏡像反転許可）
        try {
            if (await tryStart({ facingMode: 'user' }, container, true)) return
        } catch (e4) {
            console.error('[QRScanner] All camera start attempts failed:', e4)
            await stopAndClear()
            if (!isStopped && myGen === globalGeneration && onError) {
                onError(firstError || e4)
            }
        }
    })()

    // クリーンアップ関数（停止処理のみ直列化キューへ積む）
    return () => {
        isStopped = true
        clearTimers()
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        void enqueueCleanup(async () => {
            await stopAndClear()
        })
    }
}
