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
    /** 読み取るQR種別に応じたテーマカラー（患者=green / 処置=blue） */
    themeColor?: 'green' | 'blue'
    /** カメラ上部に常時表示する色マッチング案内テキスト */
    guideBannerText?: string
}

const THEME_STYLES = {
    green: {
        border: '#16a34a',
        badgeBg: '#16a34a',
        corner: '#22c55e',
    },
    blue: {
        border: '#2563eb',
        badgeBg: '#2563eb',
        corner: '#3b82f6',
    },
} as const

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
    themeColor,
    guideBannerText,
}) => {
    const theme = themeColor ? THEME_STYLES[themeColor] : null

    return (
        <div
            className="qr-reader-wrapper qr-viewport"
            style={theme ? { border: `3px solid ${theme.border}`, borderRadius: '14px', overflow: 'hidden' } : undefined}
        >
            {/* html5-qrcode 専用コンテナ（React子要素を一切入れない） */}
            <div
                id={readerId}
                className="qr-reader custom-qr-scanner"
                style={{ minHeight: isStarting ? '240px' : undefined }}
            />

            {/* 色マッチング案内バナー（エラー非表示時に上端へ表示） */}
            {guideBannerText && !error && (
                <div
                    style={{
                        position: 'absolute',
                        top: '0.6rem',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 15,
                        backgroundColor: theme ? theme.badgeBg : '#1e293b',
                        color: '#ffffff',
                        padding: '0.35rem 0.85rem',
                        borderRadius: '9999px',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        maxWidth: '92%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
                        pointerEvents: 'none',
                    }}
                >
                    {guideBannerText}
                </div>
            )}

            {/* テーマカラー連動の四隅スキャンガイド枠 */}
            {theme && !isStarting && (
                <div
                    aria-hidden="true"
                    style={{
                        position: 'absolute',
                        inset: '2.6rem 1.4rem 2.4rem',
                        pointerEvents: 'none',
                        zIndex: 10,
                    }}
                >
                    <span style={{ position: 'absolute', top: 0, left: 0, width: '24px', height: '24px', borderTop: `4px solid ${theme.corner}`, borderLeft: `4px solid ${theme.corner}`, borderTopLeftRadius: '6px' }} />
                    <span style={{ position: 'absolute', top: 0, right: 0, width: '24px', height: '24px', borderTop: `4px solid ${theme.corner}`, borderRight: `4px solid ${theme.corner}`, borderTopRightRadius: '6px' }} />
                    <span style={{ position: 'absolute', bottom: 0, left: 0, width: '24px', height: '24px', borderBottom: `4px solid ${theme.corner}`, borderLeft: `4px solid ${theme.corner}`, borderBottomLeftRadius: '6px' }} />
                    <span style={{ position: 'absolute', bottom: 0, right: 0, width: '24px', height: '24px', borderBottom: `4px solid ${theme.corner}`, borderRight: `4px solid ${theme.corner}`, borderBottomRightRadius: '6px' }} />
                </div>
            )}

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
