import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { formatDateTimeJP, formatMsToMinSec } from '../lib/debriefExport'

export interface EndSessionModalProps {
    isOpen: boolean
    mode?: 'end' | 'edit'
    sessionTitle?: string
    sessionStartMs?: number | null
    currentEndedAtMs?: number | null
    totalPausedDurationMs?: number
    lastActivityMs?: number | null
    onConfirm: (endedAtMs: number) => void | Promise<void>
    onClose: () => void
}

function toDatetimeLocalValue(ms: number): string {
    const d = new Date(ms)
    const y = d.getFullYear()
    const mo = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const h = String(d.getHours()).padStart(2, '0')
    const mi = String(d.getMinutes()).padStart(2, '0')
    return `${y}-${mo}-${day}T${h}:${mi}`
}

export const EndSessionModal: React.FC<EndSessionModalProps> = ({
    isOpen,
    mode = 'end',
    sessionTitle,
    sessionStartMs,
    currentEndedAtMs,
    totalPausedDurationMs = 0,
    lastActivityMs,
    onConfirm,
    onClose,
}) => {
    const [nowMs, setNowMs] = useState<number>(() => Date.now())
    const [choice, setChoice] = useState<'now' | 'lastActivity' | 'custom'>('now')
    const [customDateTime, setCustomDateTime] = useState<string>('')
    const [isSubmitting, setIsSubmitting] = useState(false)

    useEffect(() => {
        if (!isOpen) return
        const current = Date.now()
        setNowMs(current)

        // 初期選択とカスタム日時のデフォルト値を決定
        if (mode === 'edit') {
            setChoice('custom')
            const baseDefault = currentEndedAtMs || lastActivityMs || current
            setCustomDateTime(toDatetimeLocalValue(baseDefault))
        } else {
            const isStale = Boolean(lastActivityMs && (current - lastActivityMs) > 30 * 60 * 1000)
            if (isStale && lastActivityMs) {
                setChoice('custom')
                setCustomDateTime(toDatetimeLocalValue(lastActivityMs))
            } else {
                setChoice('now')
                setCustomDateTime(toDatetimeLocalValue(lastActivityMs || current))
            }
        }
    }, [isOpen, mode, currentEndedAtMs, lastActivityMs])

    // モーダル表示中は背景のスクロールを固定（スマホでの画面ズレ防止）
    useEffect(() => {
        if (!isOpen) return
        const prevOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => {
            document.body.style.overflow = prevOverflow
        }
    }, [isOpen])

    if (!isOpen) return null

    const parsedCustomMs = customDateTime ? new Date(customDateTime).getTime() : NaN
    const selectedEndMs: number | null =
        choice === 'now'
            ? nowMs
            : choice === 'lastActivity'
                ? (lastActivityMs || nowMs)
                : (!Number.isNaN(parsedCustomMs) ? parsedCustomMs : null)

    const isBeforeStart = Boolean(sessionStartMs && selectedEndMs && selectedEndMs < sessionStartMs)
    const previewDurationMs =
        sessionStartMs && selectedEndMs && selectedEndMs >= sessionStartMs
            ? Math.max(0, selectedEndMs - sessionStartMs - totalPausedDurationMs)
            : null

    const handleSubmit = async () => {
        if (!selectedEndMs || isBeforeStart || isSubmitting) return
        setIsSubmitting(true)
        try {
            await onConfirm(selectedEndMs)
        } finally {
            setIsSubmitting(false)
        }
    }

    return createPortal(
        <div
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100vw',
                height: '100dvh',
                backgroundColor: 'rgba(15, 23, 42, 0.78)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 10000,
                padding: '1rem',
                boxSizing: 'border-box',
                overscrollBehavior: 'contain',
            }}
            onClick={onClose}
        >
            <div
                style={{
                    width: '100%',
                    maxWidth: '500px',
                    maxHeight: '90dvh',
                    overflowY: 'auto',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
                    padding: '1.35rem',
                    boxSizing: 'border-box',
                }}
                onClick={e => e.stopPropagation()}
            >
                <h3 style={{ margin: '0 0 0.35rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#f8fafc' }}>
                    {mode === 'edit' ? '🕒 訓練終了時刻を修正' : '🏁 訓練を終了する（終了時刻の選択）'}
                </h3>
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.5 }}>
                    {sessionTitle ? `対象: ${sessionTitle} ／ ` : ''}
                    {sessionStartMs ? `開始時刻: ${formatDateTimeJP(sessionStartMs)}` : '開始時刻: 未記録'}
                    {mode === 'end' && (
                        <>
                            <br />
                            ※終了してもデータは消えず、管理画面下部の「過去の訓練セッション」からいつでも見直せます。
                        </>
                    )}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
                    {/* 選択肢1: 現在時刻 */}
                    {mode === 'end' && (
                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.6rem',
                                padding: '0.7rem 0.85rem',
                                borderRadius: '8px',
                                border: `1px solid ${choice === 'now' ? '#38bdf8' : '#334155'}`,
                                backgroundColor: choice === 'now' ? 'rgba(56, 189, 248, 0.12)' : '#1e293b',
                                cursor: 'pointer',
                            }}
                        >
                            <input
                                type="radio"
                                name="endTimeChoice"
                                checked={choice === 'now'}
                                onChange={() => setChoice('now')}
                                style={{ marginTop: '0.2rem' }}
                            />
                            <div style={{ fontSize: '0.85rem' }}>
                                <div style={{ fontWeight: 600, color: '#f8fafc' }}>現在時刻を終了時刻として記録</div>
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{formatDateTimeJP(nowMs)}</div>
                            </div>
                        </label>
                    )}

                    {/* 選択肢2: 最終患者操作時刻 */}
                    {lastActivityMs && (
                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.6rem',
                                padding: '0.7rem 0.85rem',
                                borderRadius: '8px',
                                border: `1px solid ${choice === 'lastActivity' ? '#38bdf8' : '#334155'}`,
                                backgroundColor: choice === 'lastActivity' ? 'rgba(56, 189, 248, 0.12)' : '#1e293b',
                                cursor: 'pointer',
                            }}
                        >
                            <input
                                type="radio"
                                name="endTimeChoice"
                                checked={choice === 'lastActivity'}
                                onChange={() => setChoice('lastActivity')}
                                style={{ marginTop: '0.2rem' }}
                            />
                            <div style={{ fontSize: '0.85rem' }}>
                                <div style={{ fontWeight: 600, color: '#f8fafc' }}>最後の患者操作時刻を終了時刻として記録</div>
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{formatDateTimeJP(lastActivityMs)}</div>
                            </div>
                        </label>
                    )}

                    {/* 選択肢3: 任意の時刻を指定 */}
                    <label
                        style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.6rem',
                            padding: '0.7rem 0.85rem',
                            borderRadius: '8px',
                            border: `1px solid ${choice === 'custom' ? '#38bdf8' : '#334155'}`,
                            backgroundColor: choice === 'custom' ? 'rgba(56, 189, 248, 0.12)' : '#1e293b',
                            cursor: 'pointer',
                        }}
                    >
                        <input
                            type="radio"
                            name="endTimeChoice"
                            checked={choice === 'custom'}
                            onChange={() => setChoice('custom')}
                            style={{ marginTop: '0.2rem' }}
                        />
                        <div style={{ flex: 1, fontSize: '0.85rem' }}>
                            <div style={{ fontWeight: 600, color: '#f8fafc', marginBottom: '0.4rem' }}>
                                任意の時刻を指定して記録
                            </div>
                            <input
                                type="datetime-local"
                                value={customDateTime}
                                onFocus={() => setChoice('custom')}
                                onChange={e => {
                                    setChoice('custom')
                                    setCustomDateTime(e.target.value)
                                }}
                                style={{
                                    width: '100%',
                                    padding: '0.45rem 0.6rem',
                                    borderRadius: '6px',
                                    border: '1px solid #475569',
                                    backgroundColor: '#0f172a',
                                    color: '#f8fafc',
                                    fontSize: '0.85rem',
                                    boxSizing: 'border-box',
                                }}
                            />
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.3rem' }}>
                                訓練終了後にテスト操作をしてしまった場合など、実際の終了日時を直接指定できます。
                            </div>
                        </div>
                    </label>
                </div>

                {/* 記録される総訓練時間のプレビュー */}
                <div
                    style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        backgroundColor: isBeforeStart ? 'rgba(239, 68, 68, 0.16)' : '#1e293b',
                        border: `1px solid ${isBeforeStart ? '#ef4444' : '#334155'}`,
                        fontSize: '0.82rem',
                        marginBottom: '1.1rem',
                    }}
                >
                    {isBeforeStart ? (
                        <span style={{ color: '#fca5a5', fontWeight: 600 }}>
                            ⚠️ 開始時刻（{formatDateTimeJP(sessionStartMs)}）より前の時刻は指定できません。
                        </span>
                    ) : previewDurationMs !== null ? (
                        <span style={{ color: '#cbd5e1' }}>
                            記録される総訓練時間: <strong style={{ color: '#38bdf8', fontSize: '0.92rem' }}>{formatMsToMinSec(previewDurationMs)}</strong>
                        </span>
                    ) : (
                        <span style={{ color: '#94a3b8' }}>
                            選択中の終了時刻: {selectedEndMs ? formatDateTimeJP(selectedEndMs) : '未指定'}
                        </span>
                    )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        style={{
                            padding: '0.5rem 0.95rem',
                            borderRadius: '6px',
                            border: '1px solid #475569',
                            backgroundColor: 'transparent',
                            color: '#cbd5e1',
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                        }}
                    >
                        キャンセル
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={!selectedEndMs || isBeforeStart || isSubmitting}
                        style={{
                            padding: '0.5rem 1.1rem',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: (!selectedEndMs || isBeforeStart) ? '#475569' : mode === 'edit' ? '#2563eb' : '#ef4444',
                            color: '#ffffff',
                            fontSize: '0.84rem',
                            fontWeight: 700,
                            cursor: (!selectedEndMs || isBeforeStart || isSubmitting) ? 'not-allowed' : 'pointer',
                        }}
                    >
                        {isSubmitting ? '保存中...' : mode === 'edit' ? 'この時刻に更新する' : 'この時刻で訓練を終了する'}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )
}
