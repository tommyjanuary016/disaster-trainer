import { Patient } from '../types/patient'

/** カタカナ・ひらがな1文字からローマ字頭文字（大文字1文字）へ変換 */
const KANA_INITIAL_MAP: Record<string, string> = {
    // ア行
    ア: 'A', イ: 'I', ウ: 'U', エ: 'E', オ: 'O',
    ァ: 'A', ィ: 'I', ゥ: 'U', ェ: 'E', ォ: 'O', ヴ: 'V',
    // カ行・ガ行
    カ: 'K', キ: 'K', ク: 'K', ケ: 'K', コ: 'K',
    ガ: 'G', ギ: 'G', グ: 'G', ゲ: 'G', ゴ: 'G',
    // サ行・ザ行
    サ: 'S', シ: 'S', ス: 'S', セ: 'S', ソ: 'S',
    ザ: 'Z', ジ: 'J', ズ: 'Z', ゼ: 'Z', ゾ: 'Z',
    // タ行・ダ行
    タ: 'T', チ: 'C', ツ: 'T', テ: 'T', ト: 'T',
    ダ: 'D', ヂ: 'J', ヅ: 'Z', デ: 'D', ド: 'D',
    // ナ行
    ナ: 'N', ニ: 'N', ヌ: 'N', ネ: 'N', ノ: 'N',
    // ハ行・バ行・パ行
    ハ: 'H', ヒ: 'H', フ: 'F', ヘ: 'H', ホ: 'H',
    バ: 'B', ビ: 'B', ブ: 'B', ベ: 'B', ボ: 'B',
    パ: 'P', ピ: 'P', プ: 'P', ペ: 'P', ポ: 'P',
    // マ行
    マ: 'M', ミ: 'M', ム: 'M', メ: 'M', モ: 'M',
    // ヤ行
    ヤ: 'Y', ユ: 'Y', ヨ: 'Y',
    // ラ行
    ラ: 'R', リ: 'R', ル: 'R', レ: 'R', ロ: 'R',
    // ワ行
    ワ: 'W', ヲ: 'O', ン: 'N',
}

/** ひらがなをカタカナに正規化 */
function toKatakana(char: string): string {
    const code = char.charCodeAt(0)
    if (code >= 0x3041 && code <= 0x3096) {
        return String.fromCharCode(code + 0x60)
    }
    return char
}

/**
 * 患者氏名（カタカナ・ひらがな・英字・漢字）からイニシャルを生成する
 * 例: "アカシ シンイチ" -> "A.S."
 */
export function getPatientInitials(name?: string | null): string {
    if (!name) return '-'
    // 「(複製)」などの括弧内サフィックスを除去してスペース分割
    const cleaned = name.replace(/[（(][^）)]*[）)]/g, '').trim()
    if (!cleaned) return '-'

    const parts = cleaned.split(/[\s\u3000・.．]+/).filter(Boolean)
    if (parts.length === 0) return '-'

    const initials = parts.slice(0, 2).map(part => {
        const first = part[0]
        if (!first) return ''
        if (/[A-Za-z]/.test(first)) {
            return first.toUpperCase()
        }
        const kata = toKatakana(first)
        return KANA_INITIAL_MAP[kata] ?? first
    }).filter(Boolean)

    if (initials.length === 0) return '-'
    return `${initials.join('.')}.`
}

/** ゼッケン・QRカードと一致する表示用患者IDを返す */
export function getPatientDisplayId(patient: Pick<Patient, 'id' | 'base_patient_id'>): number {
    return patient.base_patient_id || patient.id
}

/** 年代・性別の表示文字列を返す（例: "20代 女性"） */
export function getPatientAgeGender(patient: Pick<Patient, 'age' | 'gender'>): string {
    return `${Math.floor(patient.age / 10) * 10}代 ${patient.gender === 'M' ? '男性' : '女性'}`
}
