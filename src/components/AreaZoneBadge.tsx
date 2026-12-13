import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { AreaZone } from '../types/patient'
import { useRole } from '../hooks/useRole'
import { soundEngine } from '../lib/soundEngine'

export const AREA_ZONE_OPTIONS: Array<{
    zone: AreaZone
    label: string
    shortLabel: string
    sublabel: string
    accent: string
    bg: string
    border: string
}> = [
    {
        zone: '赤',
        label: '赤エリア（ER・最優先治療群）',
        shortLabel: '担当: 赤エリア',
        sublabel: '通常救急（ER）直入・重症初療の担当',
        accent: '#b91c1c',
        bg: '#fee2e2',
        border: '#fca5a5',
    },
    {
        zone: '黄',
        label: '黄エリア（待機的治療群）',
        shortLabel: '担当: 黄エリア',
        sublabel: '中等症エリアの担当',
        accent: '#b45309',
        bg: '#fef3c7',
        border: '#fcd34d',
    },
    {
        zone: '緑',
        label: '緑エリア（軽症群）',
        shortLabel: '担当: 緑エリア',
        sublabel: '軽症・歩行可能エリアの担当',
        accent: '#047857',
        bg: '#d1fae5',
        border: '#6ee7b7',
    },
    {
        zone: 'フリー',
        label: 'フリー（応援・複数エリア移動）',
        shortLabel: '担当: フリー',
        sublabel: '特定エリアに固定されない応援スタッフ',
        accent: '#475569',
        bg: '#f1f5f9',
        border: '#cbd5e1',
    },
]

interface AreaZoneBadgeProps {
    /** 親画面の useRole と即時同期するための現在エリア（省略時は内部 useRole を使用） */
    areaZone?: AreaZone | null
    /** 親画面の useRole の setAreaZone（省略時は内部 useRole を使用） */
    onChangeAreaZone?: (zone: AreaZone) => void
}

/**
 * 診療エリア担当ロール専用の「現在担当エリア」常時表示バッジ＆切替モーダル。
 * - 患者の想定トリアージ色（ネタバレ）と誤認されないよう「担当: ◯エリア」と明示する。
 * - 切替時は自分の端末設定のみを変更し、既存患者のエリア移送履歴には一切触れない。
 */
export const AreaZoneBadge: React.FC<AreaZoneBadgeProps> = ({
    areaZone: propAreaZone,
    onChangeAreaZone,
}) => {
    const { role, areaZone: hookAreaZone, setAreaZone: hookSetAreaZone } = useRole()
    const [showModal, setShowModal] = useState(false)

    const currentZone = propAreaZone !== undefined ? propAreaZone : hookAreaZone
    const updateZone = onChangeAreaZone || hookSetAreaZone

    // 診療エリア担当（トリアージ担当・検査科・放射線科・未設定以外）でエリアが選択されているときのみ表示
    if (
        !currentZone ||
        role === 'トリアージ担当' ||
        role === '放射線技師' ||
        role === '臨床検査技師'
    ) {
        return null
    }

    const currentOpt = AREA_ZONE_OPTIONS.find(o => o.zone === currentZone) || AREA_ZONE_OPTIONS[3]

    const handleSelect = (zone: AreaZone) => {
        soundEngine.playClickBeep()
        updateZone(zone)
        setShowModal(false)
    }

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    soundEngine.playClickBeep()
                    setShowModal(true)
                }}
                title="タップして自分の担当エリアを切り替え"
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    padding: '0.26rem 0.62rem',
                    borderRadius: '999px',
                    backgroundColor: currentOpt.bg,
                    color: currentOpt.accent,
                    border: `1.5px solid ${currentOpt.border}`,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    lineHeight: 1.2,
                }}
            >
                <span>{currentOpt.shortLabel}</span>
                <span style={{ fontSize: '0.68rem', opacity: 0.85 }}>▾</span>
            </button>

            {showModal && createPortal(
                <div
                    className="role-modal-overlay"
                    style={{ zIndex: 10050 }}
                    onClick={() => setShowModal(false)}
                >
                    <div
                        className="role-modal"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '440px', width: '100%' }}
                    >
                        <h3 className="role-modal__title">担当エリアを切り替え</h3>
                        <p className="role-modal__sub" style={{ marginBottom: '1rem' }}>
                            この端末の担当エリア設定を変更します（今後の患者スキャン・処置から反映されます）。
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1.1rem' }}>
                            {AREA_ZONE_OPTIONS.map((opt) => {
                                const isSelected = opt.zone === currentZone
                                return (
                                    <button
                                        key={opt.zone}
                                        type="button"
                                        onClick={() => handleSelect(opt.zone)}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '0.8rem 0.95rem',
                                            borderRadius: '10px',
                                            border: isSelected ? `2.5px solid ${opt.accent}` : `1.5px solid ${opt.border}`,
                                            backgroundColor: opt.bg,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '0.75rem',
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: opt.accent }}>
                                                {opt.label}
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.15rem' }}>
                                                {opt.sublabel}
                                            </div>
                                        </div>
                                        <span style={{ fontWeight: 800, color: opt.accent, fontSize: '1.05rem', flexShrink: 0 }}>
                                            {isSelected ? '✓' : '→'}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                        <div className="role-modal__actions">
                            <button
                                type="button"
                                className="button button--secondary"
                                onClick={() => setShowModal(false)}
                            >
                                閉じる
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    )
}
