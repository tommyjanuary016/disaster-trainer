import React, { useEffect, useState, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { subscribeToPatient, startTreatmentTimer, updatePatientFlags, activeSessionId, subscribeToTrainingSession, recordPatientAreaVisit, recordPatientArrival } from '../lib/firestore'
import { Patient } from '../types/patient'
import { parseQRCode, ParsedQRCode } from '../types/qr'
import { getMedicalItemById } from '../data/items'
import QRConfirmModal from '../components/QRConfirmModal'
import { AreaZoneBadge } from '../components/AreaZoneBadge'
import { useRole } from '../hooks/useRole'
import { getIsExperienceMode } from '../hooks/useExperienceMode'
import { startRobustQRScanner } from '../lib/qrScannerHelper'
import { CameraFallbackUI } from '../components/CameraFallbackUI'
import { QRScannerViewport } from '../components/QRScannerViewport'
import { soundEngine } from '../lib/soundEngine'

// 診察手技のIDリスト
const EXAM_IDS = ['head_and_neck', 'chest', 'abdomen_and_pelvis', 'limbs', 'fast', 'ample', 'background']

// 医師1名を含む2名以上が必須となる処置のIDリスト（一律5分）
export const TEAM_REQUIRED_PROCEDURES = [
    'needle_decompression',
    'pelvic_binder',
    'intubation',
    'ventilator',
    'surgical_airway',
    'chest_tube',
    'traction',
    'cv_access',
    'quinton_catheter',
    'pericardiocentesis',
    'fasciotomy',
    'cpr',
    'iabo',
    'iabp',
    'pcps',
    'open_cardiac_massage',
    'aortic_cross_clamping',
    'exploratory_laparotomy',
    'emergency_c_section',
]

// 処置実行後のプレイヤー拘束（画面ロック）が不要な処置（バックグラウンドで時間経過により完了）
export const NON_LOCKING_PROCEDURES = [
    'iv_fluid',          // 大量補液：5分後に完了
    'blood_transfusion', // 緊急輸血：到着まで10分＋到着後完了まで5分（計15分）
]

// 1分で完了する処置（酸素・ハイフロー・心電図・末梢静脈路・薬剤投与）
const ONE_MINUTE_PROCEDURES = [
    'oxygen',
    'hfnc',
    'ecg',
    'iv_access',
    'iv_access_2',
    'vasopressor',
    'antihypertensive',
    'antibiotics',
    'sedation',
]

// 3分で完了する処置（骨盤固定・ガーゼタオル固定・三辺テーピング・シーネ固定・緊急脱気）
const THREE_MINUTE_PROCEDURES = [
    'pelvic_binder',
    'gauze_towel_fixation',
    'three_sided_taping',
    'splint',
    'needle_decompression',
]

// 治療処置・検査のデフォルト拘束時間（分）を返す
export const getDefaultTreatmentMinutes = (treatmentId: string, fallbackMinutes = 2): number => {
    if (treatmentId === 'iv_fluid') return 5
    if (treatmentId === 'blood_transfusion') return 15
    if (ONE_MINUTE_PROCEDURES.includes(treatmentId)) return 1
    if (THREE_MINUTE_PROCEDURES.includes(treatmentId)) return 3
    if (treatmentId === 'ct' || treatmentId === 'contrast_ct' || treatmentId === 'mri') return 5
    if (TEAM_REQUIRED_PROCEDURES.includes(treatmentId)) return 5
    return fallbackMinutes
}

// 医師専用処置のリスト（看護師などが選択した際に警告を出す用）
const DOCTOR_ONLY_PROCEDURES = [
    'intubation',
    'surgical_airway',
    'needle_decompression',
    'chest_tube',
    'vasopressor',
    'antihypertensive',
    'fasciotomy',
    'open_cardiac_massage',
    'aortic_cross_clamping',
    'exploratory_laparotomy',
    'emergency_c_section',
    'iabo',
    'iabp',
    'pcps',
    'pericardiocentesis',
]

// 手技IDと表示名のマッピング（全臨床リスト・日本語・カタカナ統一）
export const PROCEDURE_NAMES: Record<string, string> = {
    vitals:             '診療エリアバイタル測定',
    triage:             'トリアージ迅速V/S測定',
    head_and_neck:      '頭頸部診察',
    chest:              '胸部診察',
    abdomen_and_pelvis: '腹部・骨盤診察',
    limbs:              '四肢診察',
    fast:               '超音波検査 (FAST)',
    ample:              '問診 (AMPLE聴取)',
    background:         '受傷機転・背景聴取',
    // 気道・呼吸
    oxygen: '酸素マスク投与',
    hfnc: 'ハイフロー酸素吸入 (HFNC)',
    intubation: '気管挿管',
    surgical_airway: '外科的気道確保',
    ventilator: '人工呼吸器管理',
    needle_decompression: '胸腔穿刺 (緊急脱気)',
    chest_tube: '胸腔ドレーン挿入',
    gauze_towel_fixation: 'ガーゼ固定・タオル固定',
    three_sided_taping: '三辺テーピング',
    // 循環・輸液・輸血
    iv_access: '末梢静脈路確保 (1本目)',
    iv_access_2: '末梢静脈路確保 (2本目)',
    cv_access: '中心静脈路確保 (CV)',
    quinton_catheter: '血管アクセスカテーテル挿入 (クイントン)',
    iv_fluid: '外液急速輸液 (加圧投与)',
    blood_transfusion: '緊急輸血 (RBC/FFP/PC)',
    tourniquet: '止血帯装着 (ターニケット)',
    // 薬剤投与
    vasopressor: '昇圧剤投与 (ノルアドレナリン等)',
    antihypertensive: '降圧剤投与 (ニカルジピン等)',
    antibiotics: '抗菌薬投与',
    sedation: '鎮静・鎮痛薬投与',
    // 蘇生・外科的介入・高度医療
    pelvic_binder: '骨盤固定具装着 (サムスリング)',
    cpr: '胸骨圧迫 / ACLS',
    fasciotomy: '減張切開',
    open_cardiac_massage: '開胸心臓マッサージ',
    aortic_cross_clamping: '開胸大動脈クランプ',
    exploratory_laparotomy: '緊急開腹手術 (ダメージコントロール)',
    emergency_c_section: '死戦期帝王切開 (PMCA)',
    iabo: '大動脈バルーン遮断 (IABO/REBOA)',
    iabp: '大動脈バルーンパンピング (IABP)',
    pcps: '体外式膜型人工肺 (PCPS/VA-ECMO)',
    // 整形・その他
    pericardiocentesis: '心嚢穿刺ドレナージ',
    splint: 'シーネ固定 (副子固定)',
    traction: '直達牽引',
    suture: '創傷処置 (洗浄縫合)',
    // 放射線科検査
    xray: 'レントゲン検査',
    ct: 'CT検査',
    contrast_ct: '造影CT検査',
    mri: 'MRI検査',
    // 検査科検査
    blood_test: '血液検査',
    blood_gas: '血液ガス分析',
    ecg: '心電図検査',
    echocardiography: '心エコー検査',
    other_echo: 'その他エコー検査',
}

const isTreatmentOption = (id: string) => {
    return id !== 'vitals' && id !== 'triage' && id !== 'diagnosis' && !EXAM_IDS.includes(id)
}

interface ResolvedProcedure {
    treatment_id: string
    treatment_name: string
    defaultMinutes: number
    isCorrect: boolean
    /** QRの種別（手技QR / 物品QR） */
    qrType: 'procedure' | 'item'
    /** 物品QR の場合の物品名 */
    itemName?: string
}

const TreatmentScanPage: React.FC = () => {
    const { patientId } = useParams<{ patientId: string }>()
    const navigate = useNavigate()
    const { role, areaZone, setAreaZone } = useRole()
    const [activeTab, setActiveTab] = useState<'qr' | 'list'>('qr')
    const [manualTreatmentId, setManualTreatmentId] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [patient, setPatient] = useState<Patient | null>(null)
    const [hasVitalsOrExams, setHasVitalsOrExams] = useState(false)
    const [isTestMode, setIsTestMode] = useState(false)
    const TEST_LOCK_MIN = 5 / 60 // 5秒

    const [sessionMeta, setSessionMeta] = useState<any>(null)

    useEffect(() => {
        // セッションのメタデータおよび isTestMode / 一時停止状態をリアルタイム購読
        if (activeSessionId) {
            const unsub = subscribeToTrainingSession(activeSessionId, session => {
                if (session) {
                    setSessionMeta(session)
                    if (session.isTestMode) setIsTestMode(true)
                }
            })
            return () => unsub()
        }
    }, [])


    // 確認モーダル用の状態
    const [pendingProcedure, setPendingProcedure] = useState<ResolvedProcedure | null>(null)
    const [pendingParsed, setPendingParsed] = useState<ParsedQRCode | null>(null)
    const [timerMinutes, setTimerMinutes] = useState<number>(0)
    const [roleWarning, setRoleWarning] = useState<string | undefined>(undefined)
    const [showModal, setShowModal] = useState(false)

    // 同時診療で他スタッフがバイタルや静脈路を完了した際も即時反映するためリアルタイム購読
    useEffect(() => {
        if (!patientId) return
        const unsub = subscribeToPatient(parseInt(patientId), (p) => {
            if (p) {
                setPatient(p)
                // 診療エリアでの処置開始ゲート：診療エリアV/S測定（vitals）または系統的身体診察が必要（トリアージのみでは不可）
                const done = p.completed_treatments?.some(
                    id => id === 'vitals' || EXAM_IDS.includes(id)
                ) || false
                setHasVitalsOrExams(done)
            }
        })
        return () => unsub()
    }, [patientId])

    const [isCameraActive, setIsCameraActive] = useState(false)
    const [isCameraStarting, setIsCameraStarting] = useState(false)
    const [cameraError, setCameraError] = useState<any>(null)
    const [streamLostMessage, setStreamLostMessage] = useState<string | null>(null)
    const handleScanRef = useRef<(text: string) => void>(() => {})

    useEffect(() => {
        if (showModal || activeTab !== 'qr' || !isCameraActive) {
            setIsCameraStarting(false)
            return
        }

        setCameraError(null)
        setStreamLostMessage(null)
        setIsCameraStarting(true)
        const stopScanner = startRobustQRScanner(
            'treatment-reader',
            (decodedText) => {
                handleScanRef.current(decodedText)
            },
            (err) => {
                console.error('Treatment scanner error:', err)
                setIsCameraStarting(false)
                setCameraError(err)
            },
            {
                onReady: () => {
                    setIsCameraStarting(false)
                },
                onStreamLost: (reason) => {
                    setIsCameraStarting(false)
                    setIsCameraActive(false)
                    setStreamLostMessage(reason)
                },
            }
        )

        return () => {
            stopScanner()
        }
    }, [patientId, showModal, activeTab, isCameraActive])

    /** 意識障害・気管挿管・鎮静により問診（AMPLE/背景聴取）が不能かチェック */
    const isAnamnesisBlocked = (p: Patient | null): { blocked: boolean; reason?: string } => {
        if (!p) return { blocked: false }
        const completed = p.completed_treatments || []
        const hasIntubation = completed.includes('intubation') || completed.includes('surgical_airway')
        const hasSedation = completed.includes('sedation')

        // 意識障害の数値判定 (JCS 20以上/3桁、または GCS 8以下)
        let isUnconscious = false
        if (p.consciousness_level) {
            const level = String(p.consciousness_level).toLowerCase()
            if (level.includes('3桁') || level.includes('200') || level.includes('300') || level.includes('100') || level.includes('20') || level.includes('30')) {
                isUnconscious = true
            }
        }

        if (hasIntubation) {
            return { blocked: true, reason: '気管挿管・人工呼吸器管理中のため、問診（AMPLE/背景聴取）は行えません。' }
        }
        if (hasSedation) {
            return { blocked: true, reason: '鎮静薬投与中のため、問診（AMPLE/背景聴取）は行えません。' }
        }
        if (isUnconscious) {
            return { blocked: true, reason: '意識障害（JCS 20以上/3桁等）のため、問診（AMPLE/背景聴取）は行えません。' }
        }
        return { blocked: false }
    }

    /** QR文字列をパースして手技として解決する */
    const resolveQR = (text: string): { resolved: ResolvedProcedure; parsed: ParsedQRCode } | null => {
        const parsed = parseQRCode(text)
        if (!parsed) return null

        let treatmentId: string
        let qrType: 'procedure' | 'item' = 'procedure'
        let itemName: string | undefined

        if (parsed.type === 'procedure') {
            treatmentId = parsed.id
        } else if (parsed.type === 'item') {
            const item = getMedicalItemById(parsed.id)
            if (!item) return null
            treatmentId = item.maps_to_treatment_id
            qrType = 'item'
            itemName = item.name
        } else {
            return null // 患者QRは処置スキャン画面では無効
        }

        // 手技名を決定
        let treatmentName = PROCEDURE_NAMES[treatmentId] ?? '各種処置'
        
        // 拘束時間の計算（セッション個別設定 > 項目種別デフォルト > 全体デフォルト）
        let initialMinutes = isTestMode ? TEST_LOCK_MIN : 5
        const customLockTimes = sessionMeta?.config?.customProcedureLockTimes
        if (customLockTimes && customLockTimes[treatmentId] !== undefined) {
            initialMinutes = isTestMode ? TEST_LOCK_MIN : customLockTimes[treatmentId]
        } else if (EXAM_IDS.includes(treatmentId)) {
            initialMinutes = isTestMode ? TEST_LOCK_MIN : (sessionMeta?.examLockTimeMinutes ?? 1)
        } else if (isTreatmentOption(treatmentId)) {
            initialMinutes = isTestMode ? TEST_LOCK_MIN : getDefaultTreatmentMinutes(treatmentId, sessionMeta?.treatmentLockTimeMinutes ?? 2)
        }

        if (patient) {
            const matched = patient.required_treatments?.find(rt => rt.treatment_id === treatmentId)
            const hasFixedDefault =
                ONE_MINUTE_PROCEDURES.includes(treatmentId) ||
                THREE_MINUTE_PROCEDURES.includes(treatmentId) ||
                NON_LOCKING_PROCEDURES.includes(treatmentId)
            if (matched) {
                treatmentName = matched.treatment_name
                if (
                    matched.lock_timer_minutes !== undefined &&
                    matched.lock_timer_minutes > 0 &&
                    !hasFixedDefault &&
                    !(customLockTimes && customLockTimes[treatmentId] !== undefined)
                ) {
                    initialMinutes = isTestMode ? TEST_LOCK_MIN : matched.lock_timer_minutes
                }
            } else {
                treatmentName = PROCEDURE_NAMES[treatmentId] ?? '各種処置'
                if (!isTestMode && (treatmentId === 'triage' || treatmentId === 'vitals')) {
                    initialMinutes = 0.5
                }
            }
        }

        return {
            parsed,
            resolved: {
                treatment_id: treatmentId,
                treatment_name: treatmentName,
                defaultMinutes: initialMinutes,
                isCorrect: !!patient?.required_treatments?.find(rt => rt.treatment_id === treatmentId),
                qrType,
                itemName,
            },
        }
    }

    const reportScanError = (message: string) => {
        setError(message)
        soundEngine.playScanError()
    }

    const handleScan = (text: string) => {
        if (!patient) return
        const parsedRaw = parseQRCode(text)
        if (parsedRaw && parsedRaw.type === 'patient') {
            reportScanError('❌ これは【緑の患者QR】です。ここでは【青色の処置QR】を読み取ってください。')
            return
        }

        const result = resolveQR(text)

        if (!result) {
            reportScanError('無効なQRコードです。手技QRまたは物品QRを読み取ってください。')
            return
        }

        const { resolved, parsed } = result

        // AMPLE/背景聴取の可能判定
        if (resolved.treatment_id === 'ample' || resolved.treatment_id === 'background') {
            const anamnesisCheck = isAnamnesisBlocked(patient)
            if (anamnesisCheck.blocked) {
                reportScanError(`※ ${anamnesisCheck.reason}`)
                return
            }
        }

        // 治療処置の場合、診療エリアでのバイタル・診察未実施ならブロック
        if (isTreatmentOption(resolved.treatment_id) && !hasVitalsOrExams) {
            reportScanError('※ 治療処置を実施する前に、初療室・診療エリアでのバイタルサイン測定または身体診察を行ってください。')
            return
        }

        // セッション一時停止中の操作ブロック
        if (sessionMeta?.status === 'paused') {
            reportScanError('⏸️ 現在訓練が一時停止中のため、新しい診察・処置を開始できません。管理者の再開をお待ちください。')
            return
        }

        // 治療処置（点滴・挿管・手術等）が既に完了している場合、または他スタッフが実施中の場合は重複実施不可
        const completed = patient.completed_treatments || []
        if (isTreatmentOption(resolved.treatment_id) && completed.includes(resolved.treatment_id)) {
            reportScanError('※ この治療処置は既に完了しています。同じ治療処置を重複して行うことはできません。')
            return
        }
        const nowMs = Date.now()
        const isAlreadyInProgressByOther = (patient.active_treatments || []).some(
            at => at.treatment_id === resolved.treatment_id && nowMs < at.started_at + at.duration_ms
        )
        if (isTreatmentOption(resolved.treatment_id) && isAlreadyInProgressByOther) {
            reportScanError('※ この治療処置は現在他のスタッフが実施中です。重複して実施することはできません。')
            return
        }
        if (resolved.treatment_id === 'blood_transfusion' && patient.blood_transfusion_requested_at) {
            reportScanError('※ 緊急輸血はすでに検査科へ依頼済み（承認・出庫待ち）です。')
            return
        }

        // 必須IVルートの有無判定
        const hasAnyIvAccess = completed.includes('iv_access') || completed.includes('cv_access') || completed.includes('quinton_catheter') || completed.includes('iv_access_2')

        const requireIvMeds = ['vasopressor', 'antihypertensive', 'antibiotics', 'sedation', 'iv_fluid', 'blood_transfusion']
        if (requireIvMeds.includes(resolved.treatment_id) && !hasAnyIvAccess) {
            reportScanError('※ 薬剤や輸液の投与には、事前に静脈路(末梢/中心)またはカテーテルの確保が必要です。')
            return
        }

        if (resolved.treatment_id === 'iv_access_2' && !completed.includes('iv_access')) {
            reportScanError('※ 静脈路確保(2本目)は、静脈路確保(末梢)が既に完了している場合のみ実施可能です。')
            return
        }

        // ロール（役割）による警告
        if (role !== '医師' && DOCTOR_ONLY_PROCEDURES.includes(resolved.treatment_id)) {
            setRoleWarning(`⚠️ 現在の役割は「${role}」です。この処置は通常、医師が行います。医師の指示があるか確認してください。`)
        } else {
            setRoleWarning(undefined)
        }

        setError(null)
        setPendingProcedure(resolved)
        setPendingParsed(parsed)
        setTimerMinutes(resolved.defaultMinutes)
        setShowModal(true)
    }
    handleScanRef.current = handleScan

    // 依存関係チェックヘルパー（手動入力画面用）
    const completedList = patient?.completed_treatments || []
    const hasAnyIvAccess = completedList.includes('iv_access') || completedList.includes('cv_access') || completedList.includes('quinton_catheter') || completedList.includes('iv_access_2')


    const handleManualSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (manualTreatmentId) {
            handleScan(`procedure:${manualTreatmentId}`)
        }
    }

    const handleConfirm = async () => {
        if (!patientId || !pendingProcedure) return
        const pid = parseInt(patientId)
        const treatId = pendingProcedure.treatment_id
        const now = Date.now()

        // 確定時にも再度ルート確保と問診制限を検証
        const requireIvMeds = ['vasopressor', 'antihypertensive', 'antibiotics', 'sedation', 'iv_fluid', 'blood_transfusion']
        if (requireIvMeds.includes(treatId) && !hasAnyIvAccess) {
            setError('※ 薬剤や輸液の投与には、事前に静脈路の確保が必要です。')
            setShowModal(false)
            setPendingProcedure(null)
            return
        }

        try {
            let latest: Patient | null = null
            if (treatId === 'blood_transfusion' && !getIsExperienceMode()) {
                // 緊急輸血：本番・通常セッションでは検査科の承認・出庫後にタイマー開始
                soundEngine.playScanSuccess()
                const updates: Partial<Patient> = { blood_transfusion_requested_at: now }
                await updatePatientFlags(pid, updates)
                latest = patient ? { ...patient, ...updates } : null
            } else if (timerMinutes === 0 || treatId === 'vitals' || treatId === 'triage') {
                // 即時完了手技：バイタル測定等のみタイマーを作らず直接 completed_treatments に追加して即時反映する
                soundEngine.playVitalMonitorBeep()
                const currentCompleted = patient?.completed_treatments || []
                const newCompleted = (treatId === 'vitals')
                    ? [...currentCompleted, treatId]
                    : (currentCompleted.includes(treatId) ? currentCompleted : [...currentCompleted, treatId])
                const updates: Partial<Patient> = { completed_treatments: newCompleted }
                if (treatId === 'triage' && !patient?.triage_time_ms) updates.triage_time_ms = now
                if (treatId === 'vitals' && !patient?.initial_vs_time_ms) updates.initial_vs_time_ms = now
                if (patient?.status === '初期状態') updates.status = 'アセスメント完了'
                await updatePatientFlags(pid, updates)
                latest = patient ? { ...patient, ...updates } : null
            } else {
                const shouldLockDevice = !NON_LOCKING_PROCEDURES.includes(treatId)
                const newAction = await startTreatmentTimer(pid, treatId, timerMinutes, shouldLockDevice)
                const existingActives = (patient?.active_treatments || []).filter(
                    at => now < at.started_at + at.duration_ms
                )
                latest = patient ? {
                    ...patient,
                    status: '処置中',
                    timer_started_at: now,
                    timer_duration_ms: timerMinutes * 60 * 1000,
                    applied_treatment_id: treatId,
                    active_treatments: [...existingActives, newAction],
                } : null
            }

            // 未搬入時の自動搬入＋診療エリア担当のエリア自動記録（直接遷移等のフォールバック）
            if (!patient?.arrived_at_ms) {
                recordPatientArrival(pid, 'auto_scan').catch((e) => {
                    console.error('[TreatmentScanPage] Failed to auto-record arrival:', e)
                })
            }
            if (role !== 'トリアージ担当' && areaZone && areaZone !== 'フリー') {
                recordPatientAreaVisit(pid, areaZone).catch((e) => {
                    console.error('[TreatmentScanPage] Failed to record patient area visit:', e)
                })
            }

            // 処置完了/タイマー開始後、遷移演出900ms中の裏カメラ再起動を防いでから患者詳細画面へ遷移
            setIsCameraActive(false)
            setShowModal(false)
            setPendingProcedure(null)
            setPendingParsed(null)
            navigate(`/training/patient/${patientId}`, { state: { updatedPatient: latest } })
        } catch (err: any) {
            if (err.message === 'ALREADY_LOCKED') {
                setError('⚠️ 他のプレイヤーが既に処置を開始しています。画面をリロードしてください。')
            } else {
                setError('エラーが発生しました: ' + err.message)
            }
            setShowModal(false)
            setPendingProcedure(null)
            setPendingParsed(null)
        }
    }

            const handleCancel = () => {
        setShowModal(false)
        setPendingProcedure(null)
        setPendingParsed(null)
        setRoleWarning(undefined)
        setManualTreatmentId('')
        setError(null)
    }

    return (
        <div className="page treatment-scan-page">
            {/* QR確認モーダル */}
            {showModal && pendingParsed && pendingProcedure && (
                <QRConfirmModal
                    parsed={pendingParsed}
                    onConfirm={handleConfirm}
                    onCancel={handleCancel}
                    warningText={[
                        roleWarning,
                        pendingProcedure.treatment_id === 'blood_transfusion'
                            ? '🩸 検査科へ緊急輸血を依頼します。\n検査科が承認・出庫を開始するとタイマー（到着10分 → 投与完了5分・計15分）が動き始めます（プレイヤーの拘束はありません）。'
                            : pendingProcedure.treatment_id === 'iv_fluid'
                                ? '⏱️ プレイヤーの拘束はありません。\n開始後5分で自動的に投与完了となります。'
                                : undefined,
                        TEAM_REQUIRED_PROCEDURES.includes(pendingProcedure.treatment_id)
                            ? `👥 必要人数: 最低医師1名を含む2名以上が揃っているか確認してください。\n⏱️ 2名とも所定の時間（${pendingProcedure.defaultMinutes}分）この場に拘束されます。`
                            : undefined,
                        timerMinutes > 0 &&
                        pendingProcedure.treatment_id !== 'vitals' &&
                        pendingProcedure.treatment_id !== 'triage' &&
                        !NON_LOCKING_PROCEDURES.includes(pendingProcedure.treatment_id)
                            ? '🚨 開始後はタイマー完了まで患者のそばを離れないでください。'
                            : undefined
                    ].filter(Boolean).join('\n\n') || undefined}
                />
            )}

            <header className="treatment-header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '0.5rem' }}>
                    <button onClick={() => navigate(`/training/patient/${patientId}`)} className="button button--secondary" style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                        患者ステータス
                    </button>
                    <AreaZoneBadge areaZone={areaZone} onChangeAreaZone={setAreaZone} />
                </div>
                <div>
                    <div className="treatment-header__label">TREATMENT FOR</div>
                    <h1 className="treatment-header__name">
                        {patient ? `${Math.floor(patient.age / 10) * 10}代 ${patient.gender === 'M' ? '男性' : '女性'}` : '読み込み中...'}
                    </h1>
                </div>
            </header>

            <main className="page__content">
                {sessionMeta?.status === 'paused' && (
                    <div style={{
                        marginBottom: '1rem',
                        padding: '0.85rem 1rem',
                        backgroundColor: '#fef3c7',
                        border: '2px solid #f59e0b',
                        borderRadius: '10px',
                        color: '#92400e',
                        fontWeight: 'bold',
                        fontSize: '0.9rem',
                        textAlign: 'center',
                    }}>
                        ⏸️ 訓練が一時停止中です（管理画面から再開されるまで新しい処置は開始できません）
                    </div>
                )}
                {/* タイマー時間調整（モーダルは上に出るが、念のため確認後の調整UIも残す） */}
                {showModal && pendingProcedure && (
                    <div className="card card--elevated" style={{ marginBottom: '1rem' }}>
                        <div className="timer-input-wrapper">
                            <label className="timer-input-label">拘束時間（分）を変更できます</label>
                            <input
                                type="number"
                                value={timerMinutes}
                                onChange={(e) => setTimerMinutes(parseInt(e.target.value) || 0)}
                                className="timer-input"
                                min="0"
                            />
                        </div>
                    </div>
                )}

                <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                    {activeTab === 'qr' ? (
                        <button
                            type="button"
                            onClick={() => {
                                soundEngine.playClickBeep()
                                setActiveTab('list')
                            }}
                            style={{ 
                                background: 'none', border: 'none', color: 'var(--gray-500)', fontSize: '0.85rem', 
                                textDecoration: 'underline', cursor: 'pointer', padding: '0.5rem' 
                            }}
                        >
                            QRコードが読み取れない場合はこちら（手技一覧から選択）
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                soundEngine.playClickBeep()
                                setActiveTab('qr')
                            }}
                            style={{ 
                                background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.85rem', 
                                textDecoration: 'underline', cursor: 'pointer', padding: '0.5rem', fontWeight: 'bold' 
                            }}
                        >
                            ← QRスキャン画面に戻る
                        </button>
                    )}
                </div>

                {activeTab === 'qr' ? (
                    <>
                        <div data-tour="treatment-scanner-view">
                            <p className="instruction-text">
                                <span style={{ display: 'inline-block', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #93c5fd', borderRadius: '9999px', padding: '0.2rem 0.7rem', fontWeight: 800, fontSize: '0.82rem', marginBottom: '0.35rem' }}>
                                    🔵 青色の『処置QR』を読み取ってください
                                </span>
                                <br />
                                カメラ起動ボタンを押して手技QRまたは物品QRコードをスキャンしてください。
                            </p>

                            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                                {!isCameraActive ? (
                                    <button
                                        type="button"
                                        disabled={!patient}
                                        onClick={() => {
                                            soundEngine.playClickBeep()
                                            setError(null)
                                            setStreamLostMessage(null)
                                            setIsCameraActive(true)
                                        }}
                                        className="button button--primary"
                                        style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: !patient ? 0.6 : 1 }}
                                    >
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                        {patient ? '📷 カメラを起動する' : '患者データ読み込み中...'}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsCameraActive(false)
                                            setCameraError(null)
                                        }}
                                        className="button button--secondary"
                                        style={{ width: '100%', padding: '0.6rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                                    >
                                        ⏹️ カメラを停止する
                                    </button>
                                )}
                            </div>
                        </div>

                        {streamLostMessage && !isCameraActive && (
                            <div style={{
                                marginBottom: '1rem',
                                padding: '0.75rem 1rem',
                                backgroundColor: '#fef3c7',
                                border: '1px solid #f59e0b',
                                borderRadius: '10px',
                                color: '#92400e',
                                fontSize: '0.84rem',
                                fontWeight: 600,
                            }}>
                                ℹ️ {streamLostMessage}
                            </div>
                        )}

                        {isCameraActive && !cameraError && (
                            <QRScannerViewport
                                readerId="treatment-reader"
                                isStarting={isCameraStarting}
                                error={error}
                                themeColor="blue"
                                guideBannerText="🔵 青色の『処置QR』を読み取ってください"
                                onDismissError={() => setError(null)}
                            />
                        )}

                        {cameraError && (
                            <div style={{ marginBottom: '1rem' }}>
                                <CameraFallbackUI
                                    error={cameraError}
                                    onScanSuccess={(text) => handleScan(text)}
                                    onRetry={() => {
                                        setCameraError(null)
                                        setIsCameraActive(false)
                                        setTimeout(() => setIsCameraActive(true), 100)
                                    }}
                                />
                            </div>
                        )}

                        {error && (!isCameraActive || !!cameraError) && (
                            <div className="error-message" style={{ color: 'var(--danger)', fontWeight: 'bold', marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>
                                {error}
                            </div>
                        )}
                    </>
                ) : (
                    <div className="manual-entry">
                        <div style={{ marginBottom: '1rem' }}>
                            <h3 style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--gray-800)', marginBottom: '0.3rem' }}>手技・処置の選択</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--gray-500)' }}>実施する手技または処置をリストから選択してください。</p>
                        </div>

                        {error && (
                            <div className="error-message" style={{ color: 'var(--danger)', fontWeight: 'bold', marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleManualSubmit} className="manual-entry__form">
                            <div className="form-group">
                                <label>手技・処置選択</label>
                                <select
                                    className="input"
                                    value={manualTreatmentId}
                                    onChange={(e) => {
                                        const val = e.target.value
                                        setManualTreatmentId(val)
                                        if (val && isTreatmentOption(val) && !hasVitalsOrExams) {
                                            setError('※ 治療処置を実施する前に、初療室・診療エリアでのバイタルサイン測定または身体診察を行ってください。')
                                            setManualTreatmentId('')
                                        } else {
                                            setError(null)
                                        }
                                    }}
                                >
                                    <option value="">-- 手技を選択 --</option>

                                    <optgroup label="診療エリア評価">
                                        <option value="vitals">{PROCEDURE_NAMES.vitals}</option>
                                    </optgroup>

                                    <optgroup label="診察・評価">
                                        <option value="head_and_neck">頭頸部診察</option>
                                        <option value="chest">胸部診察</option>
                                        <option value="abdomen_and_pelvis">腹部・骨盤診察</option>
                                        <option value="limbs">四肢診察</option>
                                        <option value="fast">超音波検査 (FAST)</option>
                                        <option value="ample">問診 (AMPLE聴取)</option>
                                        <option value="background">受傷機転・背景聴取</option>
                                    </optgroup>

                                    <optgroup label="治療処置: 気道・呼吸" disabled={!hasVitalsOrExams}>
                                        <option value="oxygen" disabled={completedList.includes('oxygen')}>{PROCEDURE_NAMES.oxygen}{completedList.includes('oxygen') ? ' (✅完了済み)' : ''}</option>
                                        <option value="hfnc" disabled={completedList.includes('hfnc')}>{PROCEDURE_NAMES.hfnc}{completedList.includes('hfnc') ? ' (✅完了済み)' : ''}</option>
                                        <option value="intubation" disabled={completedList.includes('intubation')}>{PROCEDURE_NAMES.intubation}{completedList.includes('intubation') ? ' (✅完了済み)' : ''}</option>
                                        <option value="surgical_airway" disabled={completedList.includes('surgical_airway')}>{PROCEDURE_NAMES.surgical_airway}{completedList.includes('surgical_airway') ? ' (✅完了済み)' : ''}</option>
                                        <option value="ventilator" disabled={completedList.includes('ventilator')}>{PROCEDURE_NAMES.ventilator}{completedList.includes('ventilator') ? ' (✅完了済み)' : ''}</option>
                                        <option value="needle_decompression" disabled={completedList.includes('needle_decompression')}>{PROCEDURE_NAMES.needle_decompression}{completedList.includes('needle_decompression') ? ' (✅完了済み)' : ''}</option>
                                        <option value="chest_tube" disabled={completedList.includes('chest_tube')}>{PROCEDURE_NAMES.chest_tube}{completedList.includes('chest_tube') ? ' (✅完了済み)' : ''}</option>
                                        <option value="gauze_towel_fixation" disabled={completedList.includes('gauze_towel_fixation')}>{PROCEDURE_NAMES.gauze_towel_fixation}{completedList.includes('gauze_towel_fixation') ? ' (✅完了済み)' : ''}</option>
                                        <option value="three_sided_taping" disabled={completedList.includes('three_sided_taping')}>{PROCEDURE_NAMES.three_sided_taping}{completedList.includes('three_sided_taping') ? ' (✅完了済み)' : ''}</option>
                                    </optgroup>

                                    <optgroup label="治療処置: 循環・輸液・輸血" disabled={!hasVitalsOrExams}>
                                        <option value="iv_access" disabled={completedList.includes('iv_access')}>{PROCEDURE_NAMES.iv_access}{completedList.includes('iv_access') ? ' (✅完了済み)' : ''}</option>
                                        {completedList.includes('iv_access') && <option value="iv_access_2" disabled={completedList.includes('iv_access_2')}>{PROCEDURE_NAMES.iv_access_2}{completedList.includes('iv_access_2') ? ' (✅完了済み)' : ''}</option>}
                                        <option value="cv_access" disabled={completedList.includes('cv_access')}>{PROCEDURE_NAMES.cv_access}{completedList.includes('cv_access') ? ' (✅完了済み)' : ''}</option>
                                        <option value="quinton_catheter" disabled={completedList.includes('quinton_catheter')}>{PROCEDURE_NAMES.quinton_catheter}{completedList.includes('quinton_catheter') ? ' (✅完了済み)' : ''}</option>
                                        
                                        <option value="iv_fluid" disabled={!hasAnyIvAccess || completedList.includes('iv_fluid')}>{PROCEDURE_NAMES.iv_fluid}{completedList.includes('iv_fluid') ? ' (✅完了済み)' : ''}</option>
                                        <option value="blood_transfusion" disabled={!hasAnyIvAccess || completedList.includes('blood_transfusion')}>{PROCEDURE_NAMES.blood_transfusion}{completedList.includes('blood_transfusion') ? ' (✅完了済み)' : ''}</option>
                                        <option value="tourniquet" disabled={completedList.includes('tourniquet')}>{PROCEDURE_NAMES.tourniquet}{completedList.includes('tourniquet') ? ' (✅完了済み)' : ''}</option>
                                    </optgroup>

                                    <optgroup label="治療処置: 薬剤投与 (※ルート確保必須)" disabled={!hasVitalsOrExams || !hasAnyIvAccess}>
                                        <option value="vasopressor" disabled={completedList.includes('vasopressor')}>{PROCEDURE_NAMES.vasopressor}{completedList.includes('vasopressor') ? ' (✅完了済み)' : ''}</option>
                                        <option value="antihypertensive" disabled={completedList.includes('antihypertensive')}>{PROCEDURE_NAMES.antihypertensive}{completedList.includes('antihypertensive') ? ' (✅完了済み)' : ''}</option>
                                        <option value="antibiotics" disabled={completedList.includes('antibiotics')}>{PROCEDURE_NAMES.antibiotics}{completedList.includes('antibiotics') ? ' (✅完了済み)' : ''}</option>
                                        <option value="sedation" disabled={completedList.includes('sedation')}>{PROCEDURE_NAMES.sedation}{completedList.includes('sedation') ? ' (✅完了済み)' : ''}</option>
                                    </optgroup>

                                    <optgroup label="治療処置: 蘇生・外科的介入・高度医療" disabled={!hasVitalsOrExams}>
                                        <option value="pelvic_binder" disabled={completedList.includes('pelvic_binder')}>{PROCEDURE_NAMES.pelvic_binder}{completedList.includes('pelvic_binder') ? ' (✅完了済み)' : ''}</option>
                                        <option value="cpr" disabled={completedList.includes('cpr')}>{PROCEDURE_NAMES.cpr}{completedList.includes('cpr') ? ' (✅完了済み)' : ''}</option>
                                        <option value="fasciotomy" disabled={completedList.includes('fasciotomy')}>{PROCEDURE_NAMES.fasciotomy}{completedList.includes('fasciotomy') ? ' (✅完了済み)' : ''}</option>
                                        <option value="open_cardiac_massage" disabled={completedList.includes('open_cardiac_massage')}>{PROCEDURE_NAMES.open_cardiac_massage}{completedList.includes('open_cardiac_massage') ? ' (✅完了済み)' : ''}</option>
                                        <option value="aortic_cross_clamping" disabled={completedList.includes('aortic_cross_clamping')}>{PROCEDURE_NAMES.aortic_cross_clamping}{completedList.includes('aortic_cross_clamping') ? ' (✅完了済み)' : ''}</option>
                                        <option value="exploratory_laparotomy" disabled={completedList.includes('exploratory_laparotomy')}>{PROCEDURE_NAMES.exploratory_laparotomy}{completedList.includes('exploratory_laparotomy') ? ' (✅完了済み)' : ''}</option>
                                        <option value="emergency_c_section" disabled={completedList.includes('emergency_c_section')}>{PROCEDURE_NAMES.emergency_c_section}{completedList.includes('emergency_c_section') ? ' (✅完了済み)' : ''}</option>
                                        <option value="iabo" disabled={completedList.includes('iabo')}>{PROCEDURE_NAMES.iabo}{completedList.includes('iabo') ? ' (✅完了済み)' : ''}</option>
                                        <option value="iabp" disabled={completedList.includes('iabp')}>{PROCEDURE_NAMES.iabp}{completedList.includes('iabp') ? ' (✅完了済み)' : ''}</option>
                                        <option value="pcps" disabled={completedList.includes('pcps')}>{PROCEDURE_NAMES.pcps}{completedList.includes('pcps') ? ' (✅完了済み)' : ''}</option>
                                    </optgroup>

                                    <optgroup label="治療処置: 整形・その他" disabled={!hasVitalsOrExams}>
                                        <option value="pericardiocentesis" disabled={completedList.includes('pericardiocentesis')}>{PROCEDURE_NAMES.pericardiocentesis}{completedList.includes('pericardiocentesis') ? ' (✅完了済み)' : ''}</option>
                                        <option value="splint" disabled={completedList.includes('splint')}>{PROCEDURE_NAMES.splint}{completedList.includes('splint') ? ' (✅完了済み)' : ''}</option>
                                        <option value="traction" disabled={completedList.includes('traction')}>{PROCEDURE_NAMES.traction}{completedList.includes('traction') ? ' (✅完了済み)' : ''}</option>
                                        <option value="suture" disabled={completedList.includes('suture')}>{PROCEDURE_NAMES.suture}{completedList.includes('suture') ? ' (✅完了済み)' : ''}</option>
                                    </optgroup>
                                </select>
                                {!hasVitalsOrExams && (
                                    <p style={{ fontSize: '0.8rem', color: 'var(--gray-500)', marginTop: '0.5rem' }}>
                                        ※ 治療処置はバイタルまたは診察を実施後に選択可能になります。
                                    </p>
                                )}
                                {hasVitalsOrExams && !hasAnyIvAccess && (
                                    <p style={{ fontSize: '0.8rem', color: 'var(--amber-600)', marginTop: '0.5rem' }}>
                                        ※ 薬剤や輸液の投与には、事前に静脈路またはカテーテルの確保が必要です。
                                    </p>
                                )}
                            </div>
                            <button
                                type="submit"
                                className="button button--primary"
                                disabled={!manualTreatmentId}
                            >
                                確認
                            </button>
                        </form>
                    </div>
                )}

                    <div className="actions">
                        <button
                            className="button button--secondary"
                            onClick={() => navigate(`/training/patient/${patientId}`)}
                        >
                            キャンセル
                        </button>
                    </div>
            </main>
        </div>
    )
}

export default TreatmentScanPage
