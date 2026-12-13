// 患者データのTypeScript型定義

export type TriageColor = '赤' | '黄' | '緑' | '黒'
export type TreatmentAreaColor = '赤' | '黄' | '緑'
export type AreaZone = TreatmentAreaColor | 'フリー'
export type ArrivalSource = 'actor' | 'controller' | 'auto_scan'
export type PatientStatus = '初期状態' | 'アセスメント完了' | '処置中' | '安定化済' | '処置完了' | '悪化' | '急変'

// 診療エリア担当スタッフによる対応（搬入・移動）履歴
export interface AreaHistoryEntry {
    area: TreatmentAreaColor
    recorded_at_ms: number
}

export interface PatientFindings {
    head_and_neck: string
    chest: string
    abdomen_and_pelvis: string
    limbs: string
    fast: string
    ample: string // 後方互換用（一括テキスト）
    // AMPLE各項目（分割入力・CSV対応）
    ample_a?: string // A: アレルギー
    ample_m?: string // M: 内服薬
    ample_p?: string // P: 既往歴・妊娠
    ample_l?: string // L: 最終飲食
    ample_e?: string // E: 受傷機転
    background: string // 患者背景（生活歴・家族情報）
}

export interface RequiredTreatment {
    treatment_id: string
    treatment_name: string
    lock_timer_minutes: number
}

// 同時進行中の処置・診察アクション（診療エリアでの並行アクション対応）
export interface ActiveTreatment {
    action_id: string
    treatment_id: string
    started_at: number
    duration_ms: number
}

export interface VitalSignStruct {
    sbp: number;     // 収縮期血圧 (mmHg)
    dbp: number;     // 拡張期血圧 (mmHg)
    hr: number;      // 心拍数 (bpm)
    rr: number;      // 呼吸数 (/min)
    spo2: number;    // 動脈血酸素飽和度 (%)
    temp: number;    // 体温 (℃)
    gcs_e?: number;  // GCS Eye opening (1-4)
    gcs_v?: number;  // GCS Verbal response (1-5)
    gcs_m?: number;  // GCS Motor response (1-6)
}

export interface Patient {
    // ------------------------------------
    // マスター（CSV由来）データ
    // ------------------------------------
    id: number
    base_patient_id?: number // セッション内で複製された場合の大元のマスターID
    name: string
    age: number
    gender: 'M' | 'F'
    triage_color: TriageColor // 想定トリアージ区分
    scene_triage_color?: TriageColor // 災害現場トリアージ区分
    
    // フリーテキストでのV/S（下位互換用・新規作成時は不要）
    vitals_triage: string // 現場トリアージ時V/S（表示フォールバック用）
    vitals_initial: string // 各診療エリア到着時（初期）V/S（表示フォールバック用）
    vitals_post: string // 処置後V/S（表示フォールバック用）

    consciousness_level?: string // 意識レベル（JCS/GCS）

    // 構造化V/S（新UIで入力されたデータ）
    vitals_triage_struct?: VitalSignStruct  // トリアージ時
    vitals_initial_struct?: VitalSignStruct // 初期評価時（Primary Survey）
    vitals_post_struct?: VitalSignStruct    // 処置後V/S
    vitals_deterioration_struct?: VitalSignStruct // 悪化到達目標バイタル
    
    findings: PatientFindings
    diagnosis: string
    
    // システム上の旧必須処置リスト (ロックタイマー発動用)
    required_treatments: RequiredTreatment[]
    
    // 新規テキスト項目
    necessary_tests_and_treatments?: string // 必要検査・安定処置 (管理者・裏方用)
    policy?: string // 方針
    image_urls?: string[] // 画像テストのURLリスト
    blood_test_data?: string // 血液検査データの所見テキスト
    acting_instructions?: string // 演技内容 (模擬患者用)

    // 線形悪化・蘇生の設定
    deterioration_enabled?: boolean // 悪化するかどうか
    deterioration_time_minutes?: number // 悪化にかかる時間（分）
    rosc_possible?: boolean // CPRによるROSCが可能かどうか
    vitals_rosc_struct?: VitalSignStruct // ROSC成功した場合の目標バイタル

    // ------------------------------------
    // トランザクション（動的）データ
    // ------------------------------------
    session_id?: string // セッションID（全体共有プールの場合は未定義）
    scenario_tag?: string // シナリオタグ（データセット管理用）
    status: PatientStatus
    assessment_completed: boolean // アセスメント完了フラグ
    reception_time_ms?: number // 診療開始・受付時間 (タイマー・悪化の起点)
    triage_time_ms?: number // トリアージ開始時刻
    initial_vs_time_ms?: number // 診療初期V/S測定時刻
    post_vs_time_ms?: number // 処置完了時刻
    timer_started_at: number | null // ロックタイマー開始Unixタイムスタンプ（ms）
    timer_duration_ms: number | null // ロックタイマー合計時間（ms）
    applied_treatment_id: string | null // 実施された処置ID
    completed_treatments?: string[] // 完了した処置IDのリスト
    active_treatments?: ActiveTreatment[] // 同時進行中の診察・処置リスト
    
    // 新しいフラグ
    tests_completed?: boolean // 放射線・検査科での検査が完了したか
    stabilization_completed?: boolean // 安定化処置がすべて完了し、悪化が停止したか
    blood_transfusion_requested_at?: number | null // 診療エリアからの緊急輸血依頼時刻（検査科の承認・出庫待ち）

    // 搬出・転帰（Disposition / 終了ポイント）
    disposition?: PatientDisposition

    // 病院搬入（開始ポイント）記録
    arrived_at_ms?: number | null
    arrived_by?: ArrivalSource

    // 診療エリア担当の役割選択から自動記録された搬入・移動履歴
    area_history?: AreaHistoryEntry[]
}

// 搬出先（行き先）の定義
export type PatientDispositionDestination =
    | 'ward'        // 一般病棟
    | 'icu_hcu'     // 集中治療室 (ICU/HCU)
    | 'or'          // 手術室
    | 'angio'       // 血管造影室（カテ室）
    | 'transfer'    // 他院転送
    | 'discharge'   // 帰宅
    | 'morgue'      // 霊安室（不処置・死亡）

export interface PatientDisposition {
    destination: PatientDispositionDestination
    destination_label: string              // 表示名（例: "手術室搬入", "帰宅"）
    completed_at_ms: number                // 搬出・終了確定時刻（UNIXタイムスタンプ ms）
    final_vitals?: VitalSignStruct         // 確定時バイタル
    final_vitals_text?: string             // 確定時バイタルテキスト
    is_cpa_at_disposition: boolean         // 確定時点でCPAに至っていたか
    is_stabilized: boolean                 // 安定化処置が完了していたか
    disposition_by: 'staff' | 'actor'     // 医療スタッフ入力か、模擬患者本人入力か
}

// セッションの進行状態
export type SessionStatus = 'preparing' | 'active' | 'paused' | 'ended'

// 訓練セッションの型定義
export interface TrainingSession {
    id: string;
    title: string;
    date: string;
    createdAt?: string;
    isActive: boolean;
    status?: SessionStatus;        // 準備中 / 訓練中 / 一時停止 / 終了（未定義時は isActive で判定）
    pausedAtMs?: number | null;    // 一時停止した時刻（UNIX ms）
    totalPausedDurationMs?: number; // 累計の一時停止時間（ms）
    totalPatients: number;
    examLockTimeMinutes?: number;
    treatmentLockTimeMinutes?: number;
    isTestMode?: boolean;         // 動作確認モード（全拘束時間5秒）
    actorAssistEnabled?: boolean; // 模擬患者アシスト（搬入ボタン＆状況アラート：検証モード時は自動OFF）
    sessionStartMs?: number;      // セッション開始時のUNIXタイムスタンプ（ms）
    endedAtMs?: number | null;    // セッション終了時のUNIXタイムスタンプ（ms）
    controllerNotes?: string;     // コントローラーの振り返り・気づきメモ
    config?: any;                 // セッションの設定全体
}
