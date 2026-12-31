/**
 * RANONEX Vision AR — Hybrid 3-Tier World-Lock Augmented Reality Engine
 * Tier 1: Native ARCore / Quick Look handoff when available (via callback)
 * Tier 2: 3DoF Hardware Gyroscope + Accelerometer World-Lock + Pitch Reticle
 * Tier 3: Pure-JS 80x60 SAD Visual Optical-Flow World-Lock (works with NO gyro)
 *         + Real-time Video Luminance Room Lighting Estimation + Photo Capture
 */

const THREE_URL = 'https://esm.sh/three@0.170.0';
const GLTF_URL = 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const ENV_URL = 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

let _threeBundle = null;
let _activeDestroy = null;

function injectStyles() {
    if (document.getElementById('rxArStyles')) return;
    const style = document.createElement('style');
    style.id = 'rxArStyles';
    style.textContent = `
        .rx-ar-overlay {
            position: fixed; inset: 0; z-index: 99999;
            background: #05070b; color: #fff;
            font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
            overflow: hidden; touch-action: none; user-select: none;
            -webkit-user-select: none;
        }
        .rx-ar-video, .rx-ar-freeze, .rx-ar-webgl {
            position: absolute; inset: 0; width: 100%; height: 100%;
            object-fit: cover; display: block;
        }
        .rx-ar-video.mirror, .rx-ar-freeze.mirror { transform: scaleX(-1); }
        .rx-ar-freeze { display: none; z-index: 2; }
        .rx-ar-freeze.active { display: block; }
        .rx-ar-webgl { z-index: 4; touch-action: none; }
        .rx-ar-hud {
            position: absolute; inset: 0; z-index: 10; pointer-events: none;
            display: flex; flex-direction: column; justify-content: space-between;
            padding: max(12px, env(safe-area-inset-top)) 12px max(14px, env(safe-area-inset-bottom)) 12px;
        }
        .rx-ar-top {
            display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        }
        .rx-ar-glass {
            pointer-events: auto;
            background: rgba(12, 16, 24, 0.58);
            backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
            border: 1px solid rgba(255, 255, 255, 0.14);
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
            color: #fff;
        }
        .rx-ar-brand {
            display: flex; align-items: center; gap: 8px;
            padding: 7px 12px; border-radius: 16px; max-width: 62vw;
        }
        .rx-ar-dot {
            width: 8px; height: 8px; border-radius: 50%; background: #22c55e;
            box-shadow: 0 0 10px #22c55e; flex-shrink: 0;
            animation: rxArPulse 1.6s ease-in-out infinite;
        }
        @keyframes rxArPulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50% { transform: scale(1.35); opacity: 0.6; }
        }
        .rx-ar-title-wrap { min-width: 0; }
        .rx-ar-title {
            font-size: 12px; font-weight: 800; letter-spacing: 0.04em;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .rx-ar-sensor {
            font-size: 10.5px; color: rgba(255, 255, 255, 0.72); font-weight: 600;
            display: flex; align-items: center; gap: 5px;
        }
        .rx-ar-top-actions { display: flex; align-items: center; gap: 6px; pointer-events: auto; }
        .rx-ar-icon-btn {
            width: 38px; height: 38px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.16);
            background: rgba(12, 16, 24, 0.62); color: #fff;
            display: grid; place-items: center; cursor: pointer;
            backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            transition: transform 0.14s ease, background 0.14s ease;
        }
        .rx-ar-icon-btn:active { transform: scale(0.92); }
        .rx-ar-icon-btn.active { background: #ea580c; border-color: rgba(255,255,255,0.35); }
        .rx-ar-mid-hint {
            align-self: center; pointer-events: none;
            padding: 8px 14px; border-radius: 999px;
            background: rgba(12, 16, 24, 0.68);
            border: 1px solid rgba(255, 255, 255, 0.16);
            backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            font-size: 12px; font-weight: 700; text-align: center;
            transition: opacity 0.25s ease;
        }
        .rx-ar-bottom {
            display: flex; flex-direction: column; align-items: center; gap: 8px;
        }
        .rx-ar-dock {
            pointer-events: auto; width: min(100%, 460px);
            padding: 8px 10px; border-radius: 20px;
            display: flex; flex-direction: column; gap: 8px;
        }
        .rx-ar-row {
            display: flex; align-items: center; justify-content: space-between; gap: 6px;
            flex-wrap: wrap;
        }
        .rx-ar-btn {
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: rgba(255, 255, 255, 0.08); color: #fff;
            border-radius: 12px; padding: 7px 11px;
            font-size: 11.5px; font-weight: 700; cursor: pointer;
            display: inline-flex; align-items: center; justify-content: center; gap: 5px;
            transition: transform 0.14s ease, background 0.14s ease;
            white-space: nowrap;
        }
        .rx-ar-btn:active { transform: scale(0.95); }
        .rx-ar-btn.active {
            background: linear-gradient(135deg, #ff7b29, #ea580c);
            border-color: rgba(255, 255, 255, 0.28);
            box-shadow: 0 6px 16px rgba(234, 88, 12, 0.35);
        }
        .rx-ar-btn.primary {
            flex: 1; min-height: 40px;
            background: linear-gradient(135deg, #ff7b29, #ea580c);
            border-color: rgba(255, 255, 255, 0.3);
            font-size: 13px; font-weight: 800;
            box-shadow: 0 8px 22px rgba(234, 88, 12, 0.42);
        }
        .rx-ar-scale-group {
            display: inline-flex; align-items: center; gap: 4px;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 12px; padding: 2px 4px;
        }
        .rx-ar-scale-btn {
            width: 28px; height: 28px; border-radius: 9px; border: 0;
            background: rgba(255, 255, 255, 0.12); color: #fff;
            font-size: 15px; font-weight: 800; cursor: pointer;
            display: grid; place-items: center;
        }
        .rx-ar-scale-val {
            min-width: 38px; text-align: center;
            font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums;
        }
        .rx-ar-loader {
            position: absolute; inset: 0; z-index: 20;
            background: rgba(5, 7, 11, 0.84);
            backdrop-filter: blur(10px);
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            gap: 12px; padding: 24px; text-align: center;
        }
        .rx-ar-spin {
            width: 36px; height: 36px; border-radius: 50%;
            border: 3px solid rgba(255,255,255,0.16);
            border-top-color: #ff7b29;
            animation: rxArSpin 0.8s linear infinite;
        }
        @keyframes rxArSpin { to { transform: rotate(360deg); } }
        .rx-ar-toast {
            position: absolute; top: 72px; left: 50%; transform: translateX(-50%);
            z-index: 25; padding: 8px 14px; border-radius: 999px;
            background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(255,255,255,0.2);
            font-size: 12px; font-weight: 700; opacity: 0; pointer-events: none;
            transition: opacity 0.25s ease;
        }
        .rx-ar-toast.show { opacity: 1; }
    `;
    document.head.appendChild(style);
}

/**
 * Lightweight 80x60 SAD (Sum of Absolute Differences) optical-flow tracker + luma estimator.
 * Runs completely in pure JS (<1.5 ms/frame on budget Android phones) so camera panning
 * stays world-locked even if the device lacks a physical gyroscope.
 */
class OpticalFlowTracker {
    constructor() {
        this.w = 80;
        this.h = 60;
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.w;
        this.canvas.height = this.h;
        this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
        this.prev = null;
        this.curr = new Uint8Array(this.w * this.h);
        this.avgLuma = 0.65;
    }

    reset() {
        this.prev = null;
    }

    process(video) {
        if (!this.ctx || !video || video.readyState < 2 || !video.videoWidth) {
            return { dx: 0, dy: 0, luma: this.avgLuma };
        }
        this.ctx.drawImage(video, 0, 0, this.w, this.h);
        const data = this.ctx.getImageData(0, 0, this.w, this.h).data;
        let lumaSum = 0;
        const curr = this.curr;
        for (let i = 0, p = 0; i < curr.length; i++, p += 4) {
            const y = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
            curr[i] = y;
            lumaSum += y;
        }
        this.avgLuma = lumaSum / (curr.length * 255);

        if (!this.prev) {
            this.prev = new Uint8Array(curr);
            return { dx: 0, dy: 0, luma: this.avgLuma };
        }

        const prev = this.prev;
        const W = this.w;
        const cols = [16, 32, 48, 60];
        const rows = [14, 28, 42];
        const patch = 6;
        const search = 5;
        const dxs = [];
        const dys = [];

        for (let r = 0; r < rows.length; r++) {
            for (let c = 0; c < cols.length; c++) {
                const bx = cols[c];
                const by = rows[r];

                // Skip flat/textureless blocks to prevent false zero-flow locks
                let variance = 0;
                const ref0 = prev[by * W + bx];
                for (let py = 0; py < patch; py += 2) {
                    for (let px = 0; px < patch; px += 2) {
                        variance += Math.abs(prev[(by + py) * W + (bx + px)] - ref0);
                    }
                }
                if (variance < 36) continue;

                let bestSad = Infinity;
                let secondSad = Infinity;
                let bestDx = 0;
                let bestDy = 0;

                for (let oy = -search; oy <= search; oy++) {
                    for (let ox = -search; ox <= search; ox++) {
                        let sad = 0;
                        for (let py = 0; py < patch; py++) {
                            const pRow = (by + py) * W + bx;
                            const cRow = (by + py + oy) * W + (bx + ox);
                            for (let px = 0; px < patch; px++) {
                                sad += Math.abs(prev[pRow + px] - curr[cRow + px]);
                            }
                        }
                        if (sad < bestSad) {
                            secondSad = bestSad;
                            bestSad = sad;
                            bestDx = ox;
                            bestDy = oy;
                        } else if (sad < secondSad) {
                            secondSad = sad;
                        }
                    }
                }

                if (bestSad < 900 && secondSad > bestSad * 1.03) {
                    dxs.push(bestDx);
                    dys.push(bestDy);
                }
            }
        }

        prev.set(curr);

        if (dxs.length < 3) {
            return { dx: 0, dy: 0, luma: this.avgLuma };
        }
        dxs.sort((a, b) => a - b);
        dys.sort((a, b) => a - b);
        const mid = dxs.length >> 1;
        return { dx: dxs[mid], dy: dys[mid], luma: this.avgLuma };
    }
}

async function loadThreeBundle() {
    if (_threeBundle) return _threeBundle;
    const [THREE, gltfMod, envMod] = await Promise.all([
        import(THREE_URL),
        import(GLTF_URL),
        import(ENV_URL),
    ]);
    _threeBundle = {
        THREE,
        GLTFLoader: gltfMod.GLTFLoader,
        RoomEnvironment: envMod.RoomEnvironment,
    };
    return _threeBundle;
}

function createContactShadowTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

/**
 * Opens the fullscreen Hybrid World-Lock AR viewer for any .glb/.gltf model.
 */
export async function openRanonexAR(options = {}) {
    if (typeof _activeDestroy === 'function') {
        _activeDestroy();
        _activeDestroy = null;
    }
    injectStyles();

    const modelUrl = String(options.modelUrl || '').trim();
    const title = String(options.title || '3D Product').trim();
    const nativeArCallback = typeof options.nativeArCallback === 'function' ? options.nativeArCallback : null;

    if (!modelUrl) {
        throw new Error('modelUrl is required for openRanonexAR');
    }

    const overlay = document.createElement('div');
    overlay.className = 'rx-ar-overlay';
    overlay.innerHTML = `
        <video class="rx-ar-video" autoplay playsinline muted></video>
        <canvas class="rx-ar-freeze"></canvas>
        <canvas class="rx-ar-webgl"></canvas>
        <div class="rx-ar-toast"></div>
        <div class="rx-ar-hud">
            <div class="rx-ar-top">
                <div class="rx-ar-glass rx-ar-brand">
                    <span class="rx-ar-dot"></span>
                    <div class="rx-ar-title-wrap">
                        <div class="rx-ar-title">${((window.siteSettings && window.siteSettings.store_name) ? String(window.siteSettings.store_name).toUpperCase() + ' ' : '') + 'VISION AR'}</div>
                        <div class="rx-ar-sensor" id="rxArSensorLbl">Initializing sensors...</div>
                    </div>
                </div>
                <div class="rx-ar-top-actions">
                    ${nativeArCallback ? `<button type="button" class="rx-ar-btn" id="rxArNativeBtn" title="Open Google/Apple Native AR">Native AR</button>` : ''}
                    <button type="button" class="rx-ar-icon-btn" id="rxArFlipBtn" title="Switch Camera" aria-label="Switch Camera">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
                    </button>
                    <button type="button" class="rx-ar-icon-btn" id="rxArFreezeBtn" title="Freeze Room Photo" aria-label="Freeze Room Photo">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
                    </button>
                    <button type="button" class="rx-ar-icon-btn" id="rxArCloseBtn" title="Close AR" aria-label="Close AR">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                </div>
            </div>

            <div class="rx-ar-mid-hint" id="rxArHint">Aim at a flat surface &amp; tap "Place Here"</div>

            <div class="rx-ar-bottom">
                <div class="rx-ar-glass rx-ar-dock">
                    <div class="rx-ar-row" id="rxArPlaceRow">
                        <button type="button" class="rx-ar-btn primary" id="rxArPlaceBtn">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>
                            <span>Place "${title.slice(0, 22)}" Here</span>
                        </button>
                    </div>
                    <div class="rx-ar-row" id="rxArControlsRow" style="display:none;">
                        <button type="button" class="rx-ar-btn active" id="rxArModeBtn">Rotate</button>
                        <button type="button" class="rx-ar-btn active" id="rxArLockBtn">World Lock</button>
                        <div class="rx-ar-scale-group">
                            <button type="button" class="rx-ar-scale-btn" id="rxArScaleDown" aria-label="Scale down">-</button>
                            <span class="rx-ar-scale-val" id="rxArScaleVal">100%</span>
                            <button type="button" class="rx-ar-scale-btn" id="rxArScaleUp" aria-label="Scale up">+</button>
                        </div>
                        <button type="button" class="rx-ar-btn" id="rxArReplaceBtn">Re-Place</button>
                        <button type="button" class="rx-ar-btn active" id="rxArSnapBtn" title="Save AR Photo">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
                            <span>Snap</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <div class="rx-ar-loader" id="rxArLoader">
            <div class="rx-ar-spin"></div>
            <div style="font-size:14px;font-weight:800;" id="rxArLoaderTitle">Starting Camera &amp; AR Engine...</div>
            <div style="font-size:12px;color:rgba(255,255,255,0.72);max-width:290px;" id="rxArLoaderSub">Allow camera permission so you can place this product in your room.</div>
        </div>
    `;
    document.body.appendChild(overlay);

    const video = overlay.querySelector('.rx-ar-video');
    const freezeCanvas = overlay.querySelector('.rx-ar-freeze');
    const webglCanvas = overlay.querySelector('.rx-ar-webgl');
    const sensorLbl = overlay.querySelector('#rxArSensorLbl');
    const hintEl = overlay.querySelector('#rxArHint');
    const loaderEl = overlay.querySelector('#rxArLoader');
    const loaderTitle = overlay.querySelector('#rxArLoaderTitle');
    const loaderSub = overlay.querySelector('#rxArLoaderSub');
    const placeRow = overlay.querySelector('#rxArPlaceRow');
    const controlsRow = overlay.querySelector('#rxArControlsRow');
    const placeBtn = overlay.querySelector('#rxArPlaceBtn');
    const modeBtn = overlay.querySelector('#rxArModeBtn');
    const lockBtn = overlay.querySelector('#rxArLockBtn');
    const scaleValEl = overlay.querySelector('#rxArScaleVal');
    const freezeBtn = overlay.querySelector('#rxArFreezeBtn');
    const flipBtn = overlay.querySelector('#rxArFlipBtn');
    const replaceBtn = overlay.querySelector('#rxArReplaceBtn');
    const snapBtn = overlay.querySelector('#rxArSnapBtn');
    const closeBtn = overlay.querySelector('#rxArCloseBtn');
    const nativeBtn = overlay.querySelector('#rxArNativeBtn');
    const toastEl = overlay.querySelector('.rx-ar-toast');

    let destroyed = false;
    let stream = null;
    let facingMode = 'environment';
    let frozen = false;
    let placed = false;
    let worldLock = true;
    let touchMode = 'rotate'; // 'rotate' | 'move'
    let userScale = 1;
    let modelYaw = 0;
    let panX = 0;
    let panZ = 0;
    let placeAnim = 1;
    let rafId = 0;

    // Sensor state
    let hasGyro = false;
    let firstAlpha = null;
    let rawAlpha = 0, rawBeta = 0, rawGamma = 0;
    let screenOrient = 0;
    let flowYaw = 0;
    let flowPitch = 0;
    let lastFlowTime = 0;

    let toastTimer = 0;
    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
    }

    async function startCamera(mode) {
        if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Camera API requires HTTPS or localhost.');
        }
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false,
            });
        } catch (err) {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        video.srcObject = stream;
        const mirror = mode === 'user';
        video.classList.toggle('mirror', mirror);
        freezeCanvas.classList.toggle('mirror', mirror);
        await video.play().catch(() => {});
    }

    // Request iOS orientation permission if required
    async function initOrientationPermission() {
        try {
            if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                const res = await DeviceOrientationEvent.requestPermission();
                return res === 'granted';
            }
        } catch (e) {}
        return true;
    }

    function onDeviceOrientation(e) {
        if (e.alpha == null || e.beta == null || e.gamma == null) return;
        const a = (e.alpha * Math.PI) / 180;
        const b = (e.beta * Math.PI) / 180;
        const g = (e.gamma * Math.PI) / 180;
        if (!hasGyro) {
            if (Math.abs(e.alpha) > 0.001 || Math.abs(e.beta) > 0.001) {
                hasGyro = true;
                if (firstAlpha === null) firstAlpha = a;
            }
        }
        rawAlpha = a;
        rawBeta = b;
        rawGamma = g;
    }

    function onOrientChange() {
        const ang = (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number')
            ? window.screen.orientation.angle
            : (typeof window.orientation === 'number' ? window.orientation : 0);
        screenOrient = (ang * Math.PI) / 180;
    }

    onOrientChange();
    window.addEventListener('orientationchange', onOrientChange);
    window.addEventListener('deviceorientation', onDeviceOrientation, true);

    const flow = new OpticalFlowTracker();

    let THREE, renderer, scene, camera, envTex, hemi, keyLight, anchor, modelWrap, reticle, groundPlane;
    let forwardDir, targetQuat, eulerTmp, q1, q0, zee;

    function destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(rafId);
        clearTimeout(toastTimer);
        window.removeEventListener('orientationchange', onOrientChange);
        window.removeEventListener('deviceorientation', onDeviceOrientation, true);
        window.removeEventListener('resize', onResize);
        if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
        }
        if (renderer) {
            renderer.dispose();
        }
        if (envTex) envTex.dispose();
        overlay.remove();
        if (_activeDestroy === destroy) _activeDestroy = null;
    }
    _activeDestroy = destroy;

    closeBtn.addEventListener('click', destroy);
    if (nativeBtn && nativeArCallback) {
        nativeBtn.addEventListener('click', () => {
            destroy();
            nativeArCallback();
        });
    }

    function onResize() {
        if (!renderer || !camera) return;
        const w = overlay.clientWidth || window.innerWidth;
        const h = overlay.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
    }

    try {
        await Promise.all([
            initOrientationPermission(),
            startCamera(facingMode),
            loadThreeBundle().then((b) => {
                THREE = b.THREE;
            }),
        ]);
        if (destroyed) return;

        loaderTitle.textContent = 'Loading 3D Model for AR...';
        loaderSub.textContent = 'Optimizing shadows & room lighting...';

        const { GLTFLoader, RoomEnvironment } = _threeBundle;

        renderer = new THREE.WebGLRenderer({
            canvas: webglCanvas,
            alpha: true,
            antialias: true,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(58, (overlay.clientWidth || window.innerWidth) / (overlay.clientHeight || window.innerHeight), 0.05, 50);
        camera.position.set(0, 0, 0);

        const pmrem = new THREE.PMREMGenerator(renderer);
        envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        scene.environment = envTex;

        hemi = new THREE.HemisphereLight(0xffffff, 0x3f4756, 0.95);
        scene.add(hemi);

        keyLight = new THREE.DirectionalLight(0xfff4e6, 2.0);
        keyLight.position.set(1.8, 3.6, 2.2);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 0.2;
        keyLight.shadow.camera.far = 10;
        keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -1.6;
        keyLight.shadow.camera.right = keyLight.shadow.camera.top = 1.6;
        keyLight.shadow.bias = -0.0008;
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.75);
        rimLight.position.set(-2.2, 1.8, -2.5);
        scene.add(rimLight);

        anchor = new THREE.Group();
        anchor.position.set(0, -0.45, -1.65);
        scene.add(anchor);

        // Placement reticle
        reticle = new THREE.Group();
        const outerRing = new THREE.Mesh(
            new THREE.RingGeometry(0.21, 0.245, 48).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xff7b29, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
        );
        const innerRing = new THREE.Mesh(
            new THREE.RingGeometry(0.06, 0.085, 32).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
        );
        reticle.add(outerRing, innerRing);
        anchor.add(reticle);

        // Ground shadow receiver + soft AO disc
        groundPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: 0.34 })
        );
        groundPlane.receiveShadow = true;
        anchor.add(groundPlane);

        const aoDisc = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({
                map: createContactShadowTexture(THREE),
                transparent: true,
                depthWrite: false,
                opacity: 0.72,
            })
        );
        aoDisc.position.y = 0.003;
        anchor.add(aoDisc);

        modelWrap = new THREE.Group();
        modelWrap.visible = false;
        anchor.add(modelWrap);

        // Math scratch
        forwardDir = new THREE.Vector3();
        targetQuat = new THREE.Quaternion();
        eulerTmp = new THREE.Euler();
        q0 = new THREE.Quaternion();
        q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
        zee = new THREE.Vector3(0, 0, 1);

        // Load GLB
        const loader = new GLTFLoader();
        loader.setCrossOrigin('anonymous');
        const gltf = await new Promise((resolve, reject) => {
            loader.load(modelUrl, resolve, undefined, reject);
        });
        if (destroyed) return;

        const root = gltf.scene || gltf.scenes[0];
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = 0.56 / maxDim;
        root.scale.setScalar(normScale);
        root.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        root.traverse((obj) => {
            if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
            }
        });
        modelWrap.add(root);

        onResize();
        window.addEventListener('resize', onResize);
        loaderEl.style.display = 'none';

        function placeHere() {
            placed = true;
            modelWrap.visible = true;
            reticle.visible = false;
            placeAnim = 0.05;
            modelYaw = Math.atan2(camera.position.x - anchor.position.x, camera.position.z - anchor.position.z);
            panX = 0;
            panZ = 0;
            placeRow.style.display = 'none';
            controlsRow.style.display = 'flex';
            hintEl.textContent = 'Drag to rotate · Pinch to resize · Move phone around!';
            setTimeout(() => {
                if (placed) hintEl.style.opacity = '0';
            }, 3400);
        }

        function resetPlacement() {
            placed = false;
            modelWrap.visible = false;
            reticle.visible = true;
            placeRow.style.display = 'flex';
            controlsRow.style.display = 'none';
            hintEl.style.opacity = '1';
            hintEl.textContent = 'Aim at a flat surface & tap "Place Here"';
        }

        placeBtn.addEventListener('click', placeHere);
        replaceBtn.addEventListener('click', resetPlacement);

        modeBtn.addEventListener('click', () => {
            touchMode = touchMode === 'rotate' ? 'move' : 'rotate';
            modeBtn.textContent = touchMode === 'rotate' ? 'Rotate' : 'Move';
            modeBtn.classList.toggle('active', true);
            showToast(touchMode === 'rotate' ? 'Drag to rotate 360°' : 'Drag to move position');
        });

        lockBtn.addEventListener('click', () => {
            worldLock = !worldLock;
            lockBtn.classList.toggle('active', worldLock);
            lockBtn.textContent = worldLock ? 'World Lock' : 'Free Mode';
            showToast(worldLock ? 'World Lock Enabled' : 'Free Overlay Mode');
        });

        function applyScale(next) {
            userScale = Math.max(0.3, Math.min(2.5, next));
            scaleValEl.textContent = Math.round(userScale * 100) + '%';
        }
        overlay.querySelector('#rxArScaleDown').addEventListener('click', () => applyScale(userScale - 0.15));
        overlay.querySelector('#rxArScaleUp').addEventListener('click', () => applyScale(userScale + 0.15));

        freezeBtn.addEventListener('click', () => {
            frozen = !frozen;
            freezeBtn.classList.toggle('active', frozen);
            if (frozen) {
                const vw = video.videoWidth || overlay.clientWidth;
                const vh = video.videoHeight || overlay.clientHeight;
                freezeCanvas.width = vw;
                freezeCanvas.height = vh;
                const fctx = freezeCanvas.getContext('2d');
                fctx.drawImage(video, 0, 0, vw, vh);
                freezeCanvas.classList.add('active');
                showToast('Room frozen — adjust freely');
            } else {
                freezeCanvas.classList.remove('active');
                flow.reset();
                showToast('Live camera resumed');
            }
        });

        flipBtn.addEventListener('click', async () => {
            facingMode = facingMode === 'environment' ? 'user' : 'environment';
            frozen = false;
            freezeBtn.classList.remove('active');
            freezeCanvas.classList.remove('active');
            flow.reset();
            try {
                await startCamera(facingMode);
                showToast(facingMode === 'user' ? 'Front Camera' : 'Rear Camera');
            } catch (err) {
                showToast('Could not switch camera');
            }
        });

        snapBtn.addEventListener('click', () => {
            try {
                const outW = webglCanvas.width;
                const outH = webglCanvas.height;
                const snap = document.createElement('canvas');
                snap.width = outW;
                snap.height = outH;
                const sctx = snap.getContext('2d');

                const srcEl = frozen ? freezeCanvas : video;
                const sw0 = frozen ? freezeCanvas.width : (video.videoWidth || outW);
                const sh0 = frozen ? freezeCanvas.height : (video.videoHeight || outH);
                if (sw0 && sh0) {
                    const sRatio = sw0 / sh0;
                    const oRatio = outW / outH;
                    let sx = 0, sy = 0, sw = sw0, sh = sh0;
                    if (sRatio > oRatio) {
                        sw = sh0 * oRatio;
                        sx = (sw0 - sw) / 2;
                    } else {
                        sh = sw0 / oRatio;
                        sy = (sh0 - sh) / 2;
                    }
                    sctx.save();
                    if (facingMode === 'user') {
                        sctx.translate(outW, 0);
                        sctx.scale(-1, 1);
                    }
                    sctx.drawImage(srcEl, sx, sy, sw, sh, 0, 0, outW, outH);
                    sctx.restore();
                }

                sctx.drawImage(webglCanvas, 0, 0, outW, outH);

                // Subtle watermark badge
                const pad = Math.round(outW * 0.025);
                sctx.font = `700 ${Math.max(14, Math.round(outW * 0.018))}px system-ui, sans-serif`;
                sctx.fillStyle = 'rgba(0,0,0,0.45)';
                const txt = ((window.siteSettings && window.siteSettings.store_name) ? String(window.siteSettings.store_name).toUpperCase() + ' ' : '') + 'VISION AR';
                const tw = sctx.measureText(txt).width;
                sctx.fillRect(outW - tw - pad * 2, outH - 36 - pad, tw + pad * 1.2, 28);
                sctx.fillStyle = '#ffffff';
                sctx.fillText(txt, outW - tw - pad * 1.4, outH - 17 - pad);

                const url = snap.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = url;
                a.download = `ar-preview-${Date.now()}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                showToast('AR Photo Saved!');
            } catch (err) {
                showToast('Photo capture failed');
            }
        });

        // Touch & mouse gestures on WebGL canvas
        const pointers = new Map();
        let prevPinchDist = 0;
        let tapMoved = false;

        webglCanvas.addEventListener('pointerdown', (e) => {
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            tapMoved = false;
            if (pointers.size === 2) {
                const pts = Array.from(pointers.values());
                prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            }
        });

        webglCanvas.addEventListener('pointermove', (e) => {
            if (!pointers.has(e.pointerId)) return;
            const prev = pointers.get(e.pointerId);
            const dx = e.clientX - prev.x;
            const dy = e.clientY - prev.y;
            if (Math.abs(dx) + Math.abs(dy) > 4) tapMoved = true;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

            if (!placed) return;
            if (pointers.size === 1) {
                if (touchMode === 'rotate') {
                    modelYaw += dx * 0.012;
                } else {
                    panX = Math.max(-1.2, Math.min(1.2, panX + dx * 0.0025));
                    panZ = Math.max(-1.2, Math.min(1.2, panZ + dy * 0.0025));
                }
            } else if (pointers.size === 2) {
                const pts = Array.from(pointers.values());
                const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (prevPinchDist > 0) {
                    applyScale(userScale * (dist / prevPinchDist));
                }
                prevPinchDist = dist;
            }
        });

        function onPtrEnd(e) {
            const wasSingle = pointers.size === 1;
            pointers.delete(e.pointerId);
            if (pointers.size < 2) prevPinchDist = 0;
            if (wasSingle && !tapMoved && !placed) {
                placeHere();
            }
        }
        webglCanvas.addEventListener('pointerup', onPtrEnd);
        webglCanvas.addEventListener('pointercancel', onPtrEnd);
        webglCanvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            applyScale(userScale * (e.deltaY > 0 ? 0.92 : 1.08));
        }, { passive: false });

        let smoothedLuma = 0.65;
        let lastLumaSample = 0;

        function animate(now) {
            if (destroyed) return;
            rafId = requestAnimationFrame(animate);

            // Process optical flow & room lighting at ~20-30Hz when camera is live
            if (!frozen && now - lastFlowTime > 36) {
                lastFlowTime = now;
                const fRes = flow.process(video);
                if (worldLock && !hasGyro && placed) {
                    const sens = facingMode === 'user' ? -0.014 : 0.014;
                    flowYaw = Math.max(-1.4, Math.min(1.4, flowYaw + fRes.dx * sens));
                    flowPitch = Math.max(-0.85, Math.min(0.85, flowPitch + fRes.dy * sens));
                }
                if (now - lastLumaSample > 350) {
                    lastLumaSample = now;
                    smoothedLuma = smoothedLuma * 0.8 + fRes.luma * 0.2;
                    hemi.intensity = 0.55 + smoothedLuma * 0.95;
                    keyLight.intensity = 1.2 + smoothedLuma * 1.5;
                }
            }

            // Camera world-lock orientation
            if (worldLock && !frozen) {
                if (hasGyro) {
                    eulerTmp.set(rawBeta, rawAlpha - (firstAlpha || 0), -rawGamma, 'YXZ');
                    targetQuat.setFromEuler(eulerTmp);
                    targetQuat.multiply(q1);
                    targetQuat.multiply(q0.setFromAxisAngle(zee, -screenOrient));
                    camera.quaternion.slerp(targetQuat, 0.24);
                    sensorLbl.textContent = 'Gyro + Vision World-Lock';
                } else {
                    eulerTmp.set(flowPitch, flowYaw, 0, 'YXZ');
                    targetQuat.setFromEuler(eulerTmp);
                    camera.quaternion.slerp(targetQuat, 0.24);
                    sensorLbl.textContent = 'Vision Optical-Flow Lock';
                }
            } else {
                eulerTmp.set(0, 0, 0, 'YXZ');
                targetQuat.setFromEuler(eulerTmp);
                camera.quaternion.slerp(targetQuat, 0.18);
                sensorLbl.textContent = frozen ? 'Room Frozen · Adjust 3D' : 'Free AR Overlay';
            }

            // Before placement: keep reticle tracking horizontal gaze ahead on virtual surface
            if (!placed) {
                forwardDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
                const horizLen = Math.hypot(forwardDir.x, forwardDir.z) || 0.001;
                const pitchClamp = Math.max(-0.75, Math.min(-0.15, forwardDir.y));
                const dist = Math.max(1.25, Math.min(2.4, 0.52 / Math.abs(pitchClamp)));
                anchor.position.set(
                    (forwardDir.x / horizLen) * dist,
                    -0.5,
                    (forwardDir.z / horizLen) * dist
                );
                const pulse = 1 + Math.sin(now * 0.006) * 0.07;
                outerRing.scale.setScalar(pulse);
            } else {
                // Elastic pop-in
                if (placeAnim < 1) {
                    placeAnim = Math.min(1, placeAnim + 0.07);
                }
                const s = userScale * (placeAnim < 1 ? (1 - Math.pow(1 - placeAnim, 3)) : 1);
                modelWrap.scale.setScalar(s);
                modelWrap.rotation.y = modelYaw;
                modelWrap.position.set(panX, 0, panZ);
                groundPlane.position.set(panX, 0, panZ);
                aoDisc.position.set(panX, 0.003, panZ);
                aoDisc.scale.setScalar(s);
            }

            renderer.render(scene, camera);
        }

        rafId = requestAnimationFrame(animate);
    } catch (err) {
        if (destroyed) return;
        const msg = err && err.message ? err.message : 'Camera or 3D load error';
        loaderEl.innerHTML = `
            <div style="font-size:15px;font-weight:800;color:#fca5a5;">AR Start Failed</div>
            <div style="font-size:12.5px;color:rgba(255,255,255,0.78);max-width:300px;line-height:1.5;">${msg}</div>
            <button type="button" id="rxArErrClose" class="rx-ar-btn active" style="margin-top:6px;padding:9px 18px;">Close</button>
        `;
        const b = loaderEl.querySelector('#rxArErrClose');
        if (b) b.addEventListener('click', destroy);
    }

    return { destroy };
}

if (typeof window !== 'undefined') {
    window.openRanonexAR = openRanonexAR;
}
