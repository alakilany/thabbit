// ثبّت - on-device recitation worker. Runs Whisper (Quran fine-tune) via Transformers.js.
// Audio never leaves the device. Model is downloaded once (~146 MB) and cached by the browser.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6';
import { normalizeGain, findSpeechSegments } from './eval-core.js';

env.allowLocalModels = false;

const MODEL_ID = 'eventhorizon0/tarteel-ai-onnx-whisper-base-ar-quran';
let transcriberPromise = null;
let heavyConfirmResolve = null;

async function pickDevice() {
    try {
        if (typeof navigator !== 'undefined' && navigator.gpu) {
            const adapter = await navigator.gpu.requestAdapter();
            if (adapter) return 'webgpu';
        }
    } catch (e) { /* fall through to wasm */ }
    return 'wasm';
}

function makePipeline(device, dtype) {
    return pipeline('automatic-speech-recognition', MODEL_ID, {
        dtype,
        device,
        progress_callback: (p) => {
            if (p.status === 'progress' && p.file) {
                self.postMessage({ type: 'download', file: p.file, progress: p.progress || 0 });
            }
        },
    });
}

function getTranscriber() {
    if (!transcriberPromise) {
        transcriberPromise = (async () => {
            const device = await pickDevice();
            if (device === 'wasm') self.postMessage({ type: 'fallback-wasm' });
            // The int8 encoder uses ConvInteger, which neither the WebGPU nor the WASM
            // ONNX backend implements (verified in-browser), so the fp32 encoder is the
            // only working option; the q4 decoder works on WebGPU (same combo as the
            // follow-quran app), with full fp32 as last resort on WASM.
            const attempts = [
                { encoder_model: 'fp32', decoder_model_merged: 'q4' },
                { encoder_model: 'fp32', decoder_model_merged: 'fp32' },
            ];
            let lastErr = null;
            for (let i = 0; i < attempts.length; i++) {
                if (i === 1) {
                    // The full-fp32 fallback costs an extra ~198MB download: never silent.
                    self.postMessage({ type: 'confirm-heavy' });
                    const ok = await new Promise((res) => { heavyConfirmResolve = res; });
                    heavyConfirmResolve = null;
                    if (!ok) throw new Error('اتلغى التنزيل الإضافي. ممكن تعيد المحاولة في أي وقت.');
                }
                try {
                    return await makePipeline(device, attempts[i]);
                } catch (err) {
                    lastErr = err;
                }
            }
            throw lastErr;
        })();
    }
    return transcriberPromise;
}

// One throwaway inference right after load. The first real inference compiles
// the execution graph (measured at several minutes on WebGPU in testing), so
// it belongs to the download/prepare step, not the user's first recitation.
async function warmupInference(transcriber) {
    self.postMessage({ type: 'compiling' });
    try {
        await transcriber(new Float32Array(8000), { return_timestamps: false });
    } catch (e) {
        // A failed throwaway run does not block readiness; real analyses
        // surface their own errors.
    }
}

self.onmessage = async (e) => {
    const msg = e.data;
    if (msg.type === 'warmup') {
        try {
            const transcriber = await getTranscriber();
            await warmupInference(transcriber);
            self.postMessage({ type: 'ready' });
        } catch (err) {
            transcriberPromise = null;
            self.postMessage({ type: 'error', message: String(err && err.message || err) });
        }
        return;
    }
    if (msg.type === 'confirm-heavy-ok' || msg.type === 'confirm-heavy-no') {
        if (heavyConfirmResolve) heavyConfirmResolve(msg.type === 'confirm-heavy-ok');
        return;
    }
    if (msg.type === 'transcribe') {
        try {
            const transcriber = await getTranscriber();
            const audio = normalizeGain(msg.audio);
            const segments = findSpeechSegments(audio);
            if (segments.length === 0) {
                self.postMessage({ type: 'result', text: '' });
                return;
            }
            const parts = [];
            for (let i = 0; i < segments.length; i++) {
                if (segments.length > 1) {
                    self.postMessage({ type: 'analyzing', segment: i + 1, total: segments.length });
                }
                const [a, b] = segments[i];
                const slice = audio.slice(Math.floor(a * 16000), Math.floor(b * 16000));
                const out = await transcriber(slice, { return_timestamps: false });
                if (out.text && out.text.trim()) parts.push(out.text.trim());
            }
            self.postMessage({ type: 'result', text: parts.join(' ') });
        } catch (err) {
            self.postMessage({ type: 'error', message: String(err && err.message || err) });
        }
    }
};
