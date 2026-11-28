// ثبّت - evaluation core, shared between the page and the offline tests.
// Word-level comparison of a Whisper transcript against Al-Fatiha (Hafs, Uthmani rasm).

export const VERSES = [
    'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ',
    'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'مَٰلِكِ يَوْمِ ٱلدِّينِ',
    'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
    'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ',
    'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ',
];

// Superscript alef becomes a real letter BEFORE stripping harakat, so
// "مَٰلِكِ" vs "مَلِكِ" stays a visible difference. Maddah/hamza marks
// (U+0653-0655) are stripped too: the model never writes them.
const HARAKAT = /[ً-ٰٕٖ-٭ـ]/g;
export const normalize = (s) => s
    .replace(/ٰ/g, 'ا')
    .replace(HARAKAT, '')
    .replace(/[ٱأإآ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    // The model always writes الرحمن without the long alif; that is its
    // spelling convention, not a recitation mistake. Align both sides.
    .replace(/الرحمان/g, 'الرحمن')
    .replace(/\s+/g, ' ').trim();

export function alignRefHyp(refWords, hypWords) {
    const n = refWords.length, m = hypWords.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
        dp[i][j] = refWords[i] === hypWords[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < n && j < m) {
        if (refWords[i] === hypWords[j]) { ops.push({ t: 'ok', w: refWords[i] }); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ t: 'missing', w: refWords[i] }); i++; }
        else { ops.push({ t: 'extra', w: hypWords[j] }); j++; }
    }
    while (i < n) ops.push({ t: 'missing', w: refWords[i++] });
    while (j < m) ops.push({ t: 'extra', w: hypWords[j++] });
    return ops;
}

// 100 ms windows. Real recitations peak around 0.2-0.3 RMS with many windows
// above 0.006 even at low volume; digital silence is exactly 0 and a mic noise
// floor stays well under 0.01 peak.
export function speechStats(f32) {
    const w = 1600;
    const n = Math.floor(f32.length / w);
    let peak = 0, active = 0;
    for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = 0; j < w; j++) { const v = f32[i * w + j]; s += v * v; }
        const r = Math.sqrt(s / w);
        if (r > peak) peak = r;
        if (r >= 0.006) active++;
    }
    return { peak, active, windows: n };
}

export function hasSpeech(f32) {
    const st = speechStats(f32);
    return st.peak >= 0.01 && st.active >= 5;
}

const okCount = (ops) => ops.filter((o) => o.t === 'ok').length;

// transcript: raw model text. selectedIdx: verse the user was asked to recite.
// speechSeconds: speech-active duration of the recording (optional guard).
// Returns { status, ops, bestIdx, ... }:
//   'empty'      - model heard nothing usable
//   'different'  - transcript matches another verse clearly better
//   'uncertain'  - transcript matches no verse well enough
//   'errors'     - compared against selected verse, with mismatching words
//   'correct'    - full word-level match with the selected verse
//   'overlong'   - words match, but the recording holds far more speech than
//                  the matched verse allows: extra recitation may be unjudged.
//                  (The model silently drops a leading basmala in continuous
//                  no-pause recitation - verified; this guard catches that.)
export function evaluate(transcript, selectedIdx, speechSeconds) {
    const hyp = normalize(transcript).split(' ').filter(Boolean);
    if (hyp.length === 0) return { status: 'empty' };

    const refWords = VERSES.map((v) => normalize(v).split(' ').filter(Boolean));
    const allOps = refWords.map((rw) => alignRefHyp(rw, hyp));
    const oks = allOps.map(okCount);
    let bestIdx = 0;
    for (let i = 1; i < oks.length; i++) if (oks[i] > oks[bestIdx]) bestIdx = i;

    const ops = allOps[selectedIdx];
    const wrong = ops.filter((o) => o.t !== 'ok');
    const ratio = ops.length ? oks[selectedIdx] / ops.length : 0;

    if (bestIdx !== selectedIdx && oks[bestIdx] > oks[selectedIdx] && oks[bestIdx] >= 2) {
        return { status: 'different', bestIdx, ops, wrong, ratio };
    }
    if (ratio < 0.5) return { status: 'uncertain', ops, wrong, ratio };
    if (wrong.length > 0) return { status: 'errors', ops, wrong, ratio };
    // Duration sanity: a correct match whose recording carries much more
    // speech than the verse allows probably contains unjudged recitation.
    // ~2 s/word covers slow tarteel with margin; measured recitations run
    // 1.3-1.6 s/word. Only downgrades, never upgrades.
    if (typeof speechSeconds === 'number') {
        const maxSeconds = refWords[selectedIdx].length * 2.0 + 1.0;
        if (speechSeconds > maxSeconds) return { status: 'overlong', ops, wrong, ratio, speechSeconds, maxSeconds };
    }
    return { status: 'correct', ops, wrong, ratio };
}

// ---- audio pre-processing (shared by page gate and worker) ----

// Boost quiet recordings to a standard peak before analysis, mirroring what
// phone AGC does for live mic input. Gain is capped so silence is not
// amplified into fake speech; the page gates on the ORIGINAL signal first.
export function normalizeGain(f32, target = 0.3) {
    let peak = 0;
    for (let i = 0; i < f32.length; i++) { const v = Math.abs(f32[i]); if (v > peak) peak = v; }
    if (peak < 1e-6) return f32;
    const g = Math.min(target / peak, 20);
    if (g <= 1) return f32;
    const out = new Float32Array(f32.length);
    for (let i = 0; i < f32.length; i++) out[i] = f32[i] * g;
    return out;
}

// Split the recording into speech segments on pauses (100 ms windows,
// adaptive threshold, gaps < 0.5 s merged, segments < 0.3 s dropped, 0.15 s
// padding). Each segment is transcribed on its own so the model cannot drop a
// leading verse (verified: single-shot transcription of verse1+verse2 audio
// silently returned only verse 2).
export function findSpeechSegments(f32, sr = 16000) {
    const w = Math.floor(sr * 0.1);
    const n = Math.floor(f32.length / w);
    if (n === 0) return [];
    const rms = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = 0; j < w; j++) { const v = f32[i * w + j]; s += v * v; }
        rms[i] = Math.sqrt(s / w);
        if (rms[i] > peak) peak = rms[i];
    }
    const thr = Math.max(0.006, Math.min(0.012, 0.1 * peak));
    const segs = [];
    let i = 0;
    while (i < n) {
        if (rms[i] >= thr) {
            let j = i;
            while (j < n && rms[j] >= thr) j++;
            segs.push([i * 0.1, j * 0.1]);
            i = j;
        } else i++;
    }
    const merged = [];
    for (const s of segs) {
        if (merged.length && s[0] - merged[merged.length - 1][1] < 0.5) merged[merged.length - 1][1] = s[1];
        else merged.push([s[0], s[1]]);
    }
    const pad = 0.15, dur = f32.length / sr;
    return merged
        .filter((s) => s[1] - s[0] >= 0.3)
        .map((s) => [Math.max(0, s[0] - pad), Math.min(dur, s[1] + pad)]);
}
