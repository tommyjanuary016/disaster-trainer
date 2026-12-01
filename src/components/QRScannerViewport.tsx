import React from 'react'

export interface QRScannerErrorAction {
    label: string
    onClick: () => void
}

interface QRScannerViewportProps {
    /** html5-qrcode がマウントするDOM要素のID（内部にReact子要素を置かない） */
    readerId: string
    /** カメラ起動中（映像描画完了前） */
    isStarting: boolean
    /** QRデコード後の非同期照合中 */
    isProcessingScan?: boolean
    /** カメラ視界内の上端に表示するエラーメッセージ */
    error?: string | null
    /** エラーを閉じるハンドラ */
    onDismissError?: () => void
    /** エラーバナー内に表示する任意のアクション（例: セッション切替ボタン） */
    errorAction?: QRScannerErrorAction | null
}

/**
 * QRスキャナーのカメラ映像コンテナに、起動中スピナー・照合中バッジ・視界内エラーバナー・ピント案内を
 * html5-qrcode 管理DOMの兄弟オーバーレイとして安全に重ねる共通コンポーネント
 */
export const QRScannerViewport: React.FC<QRScannerViewportProps> = ({
    readerId,
    isStarting,
    isProcessingScan = false,
    error,
    onDismissError,
    errorAction,
}) => {
    return (
        <div className="qr-reader-wrapper qr-viewport">
            {/* html5-qrcode 専用コンテナ（React子要素を一切入れない） */}
            <div
                id={readerId}
                className="qr-reader custom-qr-scanner"
                style={{ minHeight: isStarting ? '240px' : undefined }}
            />

            {/* カメラ起動中ローディングオーバーレイ */}
            {isStarting && (
                <div className="qr-viewport__loading" aria-live="polite">
                    <div className="qr-viewport__spinner" />
                    <div className="qr-viewport__loading-title">カメラを起動しています...</div>
                    <div className="qr-viewport__loading-sub">
                        許可ダイアログが表示された場合は「許可」をタップしてください
                    </div>
                </div>
            )}

            {/* QR検出・照合中フィードバックオーバーレイ */}
            {isProcessingScan && (
                <div className="qr-viewport__processing" aria-live="polite">
                    <span className="qr-viewport__processing-badge">
                        ✓ QRを検出しました・確認中...
                    </span>
                </div>
            )}

            {/* 視界内エラーバナー（カメラ上端にフローティング表示・レイアウトシフト無し） */}
            {error && (
                <div className="qr-viewport__error-banner" role="alert">
                    <div className="qr-viewport__error-row">
                        <span className="qr-viewport__error-icon">⚠️</span>
                        <span className="qr-viewport__error-text">{error}</span>
                        {onDismissError && (
                            <button
                                type="button"
                                className="qr-viewport__error-close"
                                onClick={onDismissError}
                                aria-label="エラーを閉じる"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                    {errorAction && (
                        <button
                            type="button"
                            className="qr-viewport__error-action"
                            onClick={errorAction.onClick}
                        >
                            {errorAction.label}
                        </button>
                    )}
                </div>
            )}

            {/* ピンボケ防止の簡潔な操作ヒント（映像表示後） */}
            {!isStarting && (
                <div className="qr-viewport__hint">
                    💡 15〜20cmほど離してピントを合わせるとスムーズに読めます
                </div>
            )}
        </div>
    )
}
