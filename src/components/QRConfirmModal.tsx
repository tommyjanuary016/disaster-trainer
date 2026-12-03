import React, { useEffect } from 'react'
import ReactDOM from 'react-dom'
import { ParsedQRCode } from '../types/qr'
import { getMedicalItemById } from '../data/items'
import { Patient } from '../types/patient'
import { soundEngine } from '../lib/soundEngine'
import { PROCEDURE_NAMES } from '../pages/TreatmentScanPage'

interface QRConfirmModalProps {
  /** パース済みQRコード情報 */
  parsed: ParsedQRCode
  /** 患者情報（患者QRの確認表示に使用） */
  patient?: Patient | null
  /** OK（確定）ボタン押下時のコールバック */
  onConfirm: () => void
  /** キャンセルボタン押下時のコールバック */
  /** 警告メッセージ（ロール不一致時など） */
  warningText?: string
  /** キャンセルボタン押下時のコールバック */
  onCancel: () => void
}

const QRConfirmModal: React.FC<QRConfirmModalProps> = ({
  parsed,
  patient,
  onConfirm,
  onCancel,
  warningText,
}) => {
  // モーダルが開いた瞬間にスキャン成功音「ピピッ！」＋バイブレーションを確実に鳴らす
  useEffect(() => {
    soundEngine.playScanSuccess()
  }, [])

  // QR種別に応じたラベルと詳細を生成
  const getLabel = (): { badge: string; badgeClass: string; title: string; detail: string } => {
    if (parsed.type === 'patient') {
      return {
        badge: '患者QR',
        badgeClass: 'qr-modal__badge--patient',
        title: patient
          ? `${Math.floor(patient.age / 10) * 10}代 ${patient.gender === 'M' ? '男性' : '女性'}`
          : `患者データ`,
        detail: '', // アセスメント防止のためトリアージやID情報を非表示
      }
    }

    if (parsed.type === 'procedure') {
      const name = PROCEDURE_NAMES[parsed.id] ?? parsed.id
      return {
        badge: '手技QR',
        badgeClass: 'qr-modal__badge--procedure',
        title: name,
        detail: '',
      }
    }

    // item
    const item = getMedicalItemById(parsed.id)
    const mappedTreatmentName = item
      ? (PROCEDURE_NAMES[item.maps_to_treatment_id] ?? item.maps_to_treatment_id)
      : ''
    return {
      badge: '物品QR',
      badgeClass: 'qr-modal__badge--item',
      title: item ? item.name : parsed.id,
      detail: item
        ? `対応処置: ${mappedTreatmentName}`
        : '',
    }
  }

  const { badge, badgeClass, title, detail } = getLabel()

  return ReactDOM.createPortal(
    <div className="qr-modal-overlay" onClick={onCancel}>
      <div className="qr-modal" onClick={e => e.stopPropagation()}>
        {/* ヘッダー */}
        <div className="qr-modal__header">
          <div className="qr-modal__icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z"
                stroke="var(--success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div>
            <p className="qr-modal__sub">QRコードを読み取りました</p>
            <span className={`qr-modal__badge ${badgeClass}`}>{badge}</span>
          </div>
        </div>

        {/* 内容 */}
        <div className="qr-modal__body">
          <p className="qr-modal__title">{title}</p>
          {detail && <p className="qr-modal__detail">{detail}</p>}
          {warningText && (
            <div style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: '8px', color: '#B91C1C', fontSize: '0.85rem', fontWeight: 'bold' }}>
              {warningText}
            </div>
          )}
        </div>

        {/* アクション */}
        <div className="qr-modal__actions">
          <button className="button button--secondary" onClick={onCancel}>
            キャンセル
          </button>
          <button
            className="button button--primary"
            onClick={() => {
              soundEngine.playClickBeep()
              onConfirm()
            }}
          >
            OK　→
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default QRConfirmModal
