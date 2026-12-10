// ============================================================================
// 1. CANVAS SETUP, RESIZE HANDLER & PARTICLE HELPERS
// ============================================================================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let width = window.innerWidth;
let height = window.innerHeight;

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    if (typeof repositionGroundElements === 'function') {
        repositionGroundElements();
    }
}
window.addEventListener('resize', resizeCanvas);

function spawnParticles(x, y, color, count = 12, speedMult = 1) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (1 + Math.random() * 2.5) * speedMult;
        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.5,
            size: 2 + Math.random() * 3,
            color,
            life: 1.0,
            decay: 0.025 + Math.random() * 0.02
        });
    }
}

function addFloatingText(x, y, text, color = '#ffffff') {
    floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 1.0
    });
}

// ============================================================================
// 2. WEB AUDIO API SYNTHESIZER (NO EXTERNAL AUDIO FILES REQUIRED)
// ============================================================================
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.rotorOsc = null;
        this.rotorGain = null;
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.muted) {
            this.stopRotor();
        } else if (gameState === 'PLAYING') {
            this.startRotor();
        }
        return this.muted;
    }

    startRotor() {
        if (this.muted) return;
        this.init();
        if (!this.ctx || this.rotorOsc) return;
        try {
            this.rotorOsc = this.ctx.createOscillator();
            this.rotorGain = this.ctx.createGain();
            this.rotorOsc.type = 'sawtooth';
            this.rotorOsc.frequency.setValueAtTime(34, this.ctx.currentTime);
            this.rotorGain.gain.setValueAtTime(0.025, this.ctx.currentTime);
            this.rotorOsc.connect(this.rotorGain);
            this.rotorGain.connect(this.ctx.destination);
            this.rotorOsc.start();
        } catch (e) {}
    }

    updateRotorPitch(isThrusting) {
        if (!this.rotorOsc || !this.ctx || this.muted) return;
        try {
            const targetFreq = isThrusting ? 54 : 34;
            this.rotorOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
        } catch (e) {}
    }

    stopRotor() {
        if (this.rotorOsc) {
            try {
                this.rotorOsc.stop();
                this.rotorOsc.disconnect();
            } catch (e) {}
            this.rotorOsc = null;
            this.rotorGain = null;
        }
    }

    playPickup() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + 0.18);
        } catch (e) {}
    }

    playDropoff() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            notes.forEach((freq, i) => {
                const now = this.ctx.currentTime + i * 0.07;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now);
                gain.gain.setValueAtTime(0.12, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.22);
            });
        } catch (e) {}
    }

    playHit() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(42, now + 0.25);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + 0.26);
        } catch (e) {}
    }
}

const sound = new SoundEngine();

// ============================================================================
// 3. LEVEL DEFINITIONS (5 PROGRESSIVELY HARDER LEVELS)
// ============================================================================
const LEVELS = [
    {
        id: 1,
        name: 'Sunny Valley',
        shortName: 'Valley',
        difficulty: 'Easy-Med',
        diffClass: 'diff-easy',
        survivors: 4,
        capacity: 2,
        wind: 0.014,
        gusty: false,
        birds: 2,
        birdSpeed: 1.45,
        rocks: 0,
        fuelBurn: 0.015,
        safeLandingVy: 4.1,
        padScale: 0.96,
        flood: false,
        lava: false,
        night: false,
        outpost: false,
        skyColors: ['#0284c7', '#38bdf8', '#bae6fd'],
        mountainColor: '#0369a1',
        groundColor: '#15803d'
    },
    {
        id: 2,
        name: 'Windy Canyon',
        shortName: 'Canyon',
        difficulty: 'Medium',
        diffClass: 'diff-med',
        survivors: 5,
        capacity: 2,
        wind: 0.036,
        gusty: true,
        birds: 4,
        birdSpeed: 2.15,
        rocks: 0,
        fuelBurn: 0.022,
        safeLandingVy: 3.5,
        padScale: 0.85,
        flood: false,
        lava: false,
        night: false,
        outpost: false,
        skyColors: ['#9a3412', '#ea580c', '#fed7aa'],
        mountainColor: '#7c2d12',
        groundColor: '#b45309'
    },
    {
        id: 3,
        name: 'Flooded Town',
        shortName: 'Flood',
        difficulty: 'Hard',
        diffClass: 'diff-hard',
        survivors: 6,
        capacity: 2,
        wind: 0.048,
        gusty: true,
        birds: 5,
        birdSpeed: 2.65,
        rocks: 1,
        fuelBurn: 0.028,
        safeLandingVy: 3.1,
        padScale: 0.78,
        flood: true,
        lava: false,
        night: false,
        outpost: true,
        skyColors: ['#1e3a8a', '#3b82f6', '#93c5fd'],
        mountainColor: '#1e40af',
        groundColor: '#0284c7'
    },
    {
        id: 4,
        name: 'Stormy Night',
        shortName: 'Storm',
        difficulty: 'Very Hard',
        diffClass: 'diff-vhard',
        survivors: 7,
        capacity: 3,
        wind: -0.064,
        gusty: true,
        birds: 6,
        birdSpeed: 3.15,
        rocks: 3,
        fuelBurn: 0.034,
        safeLandingVy: 2.75,
        padScale: 0.72,
        flood: false,
        lava: false,
        night: true,
        outpost: true,
        skyColors: ['#020617', '#0f172a', '#1e293b'],
        mountainColor: '#090d16',
        groundColor: '#1e293b'
    },
    {
        id: 5,
        name: 'Volcano Peak',
        shortName: 'Extreme',
        difficulty: 'Extreme',
        diffClass: 'diff-vhard',
        survivors: 8,
        capacity: 3,
        wind: 0.082,
        gusty: true,
        birds: 7,
        birdSpeed: 3.65,
        rocks: 5,
        fuelBurn: 0.040,
        safeLandingVy: 2.45,
        padScale: 0.66,
        flood: false,
        lava: true,
        night: false,
        outpost: true,
        skyColors: ['#450a0a', '#991b1b', '#f97316'],
        mountainColor: '#290707',
        groundColor: '#44403c'
    }
];

// ============================================================================
// 4. GAME STATE & SMOOTH HOVER PHYSICS CONSTANTS
// ============================================================================
let gameState = 'START';
let currentLevelIdx = 0;
let unlockedLevel = 1;
let levelProgress = {};
let score = 0;
let rescuedCount = 0;
let totalSurvivorsInLevel = 4;
let frameCount = 0;
let levelElapsedMs = 0;
let currentWind = 0;
let lightningAlpha = 0;
let lastFrameTime = performance.now();

try {
    const savedProgress = JSON.parse(localStorage.getItem('skyguard_progress') || '{}');
    if (savedProgress && typeof savedProgress === 'object') {
        levelProgress = savedProgress.records || {};
        unlockedLevel = Math.max(1, Math.min(LEVELS.length, savedProgress.unlockedLevel || 1));
    }
} catch (e) {}

function saveProgressData() {
    try {
        localStorage.setItem('skyguard_progress', JSON.stringify({
            unlockedLevel,
            records: levelProgress
        }));
    } catch (e) {}
}

// Hover physics constants
const GRAVITY = 0.085;
const THRUST = 0.24;
const DESCEND_THRUST = 0.12;
const HORIZONTAL_ACCEL = 0.24;
const AIR_DRAG_X = 0.935;
const AIR_DRAG_Y = 0.935;
const MAX_VX = 5.4;
const MAX_VY = 4.8;

const keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

let heli = {
    x: 100, y: 300, vx: 0, vy: 0, angle: 0, rotorAngle: 0,
    health: 100, fuel: 100, passengers: 0, maxPassengers: 2,
    invulnerableTimer: 0, landed: true
};
let helipad = { x: 40, y: 500, w: 135, h: 24 };
let outpostPad = null;
let platforms = [];
let survivors = [];
let hazards = [];
let particles = [];
let floatingTexts = [];
let clouds = [];
let mountains = [];

// ============================================================================
// 5. INPUT CONTROLS (KEYBOARD + MULTI-TOUCH POINTER EVENTS)
// ============================================================================
window.addEventListener('keydown', (e) => {
    const controlCodes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
    if (controlCodes.includes(e.code)) {
        e.preventDefault();
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') {
            togglePause();
        }
        return;
    }
    if (e.code === 'KeyR') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED' || gameState === 'GAMEOVER') {
            startLevel(currentLevelIdx);
        }
        return;
    }
    if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) keys.up = true;
    if (['ArrowDown', 'KeyS'].includes(e.code)) keys.down = true;
    if (['ArrowLeft', 'KeyA'].includes(e.code)) keys.left = true;
    if (['ArrowRight', 'KeyD'].includes(e.code)) keys.right = true;
}, { passive: false });

window.addEventListener('keyup', (e) => {
    if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) keys.up = false;
    if (['ArrowDown', 'KeyS'].includes(e.code)) keys.down = false;
    if (['ArrowLeft', 'KeyA'].includes(e.code)) keys.left = false;
    if (['ArrowRight', 'KeyD'].includes(e.code)) keys.right = false;
});

window.addEventListener('blur', () => {
    keys.up = false;
    keys.down = false;
    keys.left = false;
    keys.right = false;
});

function bindTouchButton(btnId, keyName) {
    const btn = document.getElementById(btnId);
    if (!btn) return;

    const startAction = (e) => {
        e.preventDefault();
        e.stopPropagation();
        sound.init();
        if (btn.setPointerCapture && e.pointerId !== undefined) {
            try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        }
        keys[keyName] = true;
        btn.classList.add('active');
    };

    const endAction = (e) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        keys[keyName] = false;
        btn.classList.remove('active');
    };

    btn.addEventListener('pointerdown', startAction);
    btn.addEventListener('pointerup', endAction);
    btn.addEventListener('pointercancel', endAction);
    btn.addEventListener('lostpointercapture', endAction);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

bindTouchButton('btn-left', 'left');
bindTouchButton('btn-right', 'right');
bindTouchButton('btn-down', 'down');
bindTouchButton('btn-thrust', 'up');

document.getElementById('sound-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    const isMuted = sound.toggleMute();
    document.getElementById('sound-btn').textContent = isMuted ? '🔇' : '🔊';
});

document.getElementById('pause-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    togglePause();
});

document.getElementById('restart-hud-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (gameState !== 'START') startLevel(currentLevelIdx);
});

document.getElementById('menu-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    returnToMenu();
});

function togglePause() {
    if (gameState === 'PLAYING') {
        gameState = 'PAUSED';
        sound.stopRotor();
        keys.up = keys.down = keys.left = keys.right = false;
        document.getElementById('pause-btn').textContent = '▶️';
        document.getElementById('pause-screen').classList.remove('hidden');
    } else if (gameState === 'PAUSED') {
        gameState = 'PLAYING';
        sound.startRotor();
        lastFrameTime = performance.now();
        document.getElementById('pause-btn').textContent = '⏸️';
        document.getElementById('pause-screen').classList.add('hidden');
        canvas.focus();
    }
}

document.getElementById('resume-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (gameState === 'PAUSED') togglePause();
});

document.getElementById('restart-from-pause-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    startLevel(currentLevelIdx);
});

document.getElementById('menu-from-pause-btn').addEventListener('click', returnToMenu);

function renderLevelGrid() {
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
        const isLocked = lvl.id > unlockedLevel;
        const rec = levelProgress[lvl.id];
        const starsText = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '';
        const btn = document.createElement('button');
        btn.className = 'lvl-btn' + (idx === currentLevelIdx ? ' selected' : '') + (isLocked ? ' locked' : '');
        btn.innerHTML = `
            ${isLocked ? '🔒' : lvl.id}
            <span>${lvl.shortName}</span>
            <div class="lvl-diff ${lvl.diffClass}">${lvl.difficulty}</div>
            <div class="lvl-stars">${starsText}</div>
        `;
        btn.addEventListener('click', () => {
            if (isLocked) return;
            currentLevelIdx = idx;
            renderLevelGrid();
            document.getElementById('start-btn').textContent = `LAUNCH LEVEL ${lvl.id}: ${lvl.name.toUpperCase()}`;
            canvas.focus();
        });
        grid.appendChild(btn);
    });
    const activeLvl = LEVELS[currentLevelIdx];
    document.getElementById('start-btn').textContent = `LAUNCH LEVEL ${activeLvl.id}: ${activeLvl.name.toUpperCase()}`;
}

document.getElementById('unlock-all-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    unlockedLevel = LEVELS.length;
    saveProgressData();
    renderLevelGrid();
    canvas.focus();
});

document.getElementById('start-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    sound.init();
    score = 0;
    startLevel(currentLevelIdx);
    canvas.focus();
});

document.getElementById('next-level-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (currentLevelIdx < LEVELS.length - 1) {
        currentLevelIdx++;
    } else {
        currentLevelIdx = 0;
    }
    startLevel(currentLevelIdx);
    canvas.focus();
});

document.getElementById('retry-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    startLevel(currentLevelIdx);
    canvas.focus();
});

function returnToMenu() {
    gameState = 'START';
    sound.stopRotor();
    keys.up = keys.down = keys.left = keys.right = false;
    document.getElementById('pause-btn').textContent = '⏸️';
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('level-screen').classList.add('hidden');
    document.getElementById('gameover-screen').classList.add('hidden');
    document.getElementById('start-screen').classList.remove('hidden');
    renderLevelGrid();
}

document.getElementById('menu-from-clear-btn').addEventListener('click', returnToMenu);
document.getElementById('menu-from-over-btn').addEventListener('click', returnToMenu);

// ============================================================================
// 6. LEVEL INITIALIZATION & SCENERY GENERATION
// ============================================================================
function initBackground() {
    clouds = [];
    for (let i = 0; i < 7; i++) {
        clouds.push({
            x: Math.random() * width,
            y: 65 + Math.random() * (height * 0.3),
            speed: 0.22 + Math.random() * 0.3,
            scale: 0.65 + Math.random() * 0.65
        });
    }

    mountains = [];
    const peaks = 7;
    const step = width / (peaks - 1);
    for (let i = 0; i < peaks; i++) {
        mountains.push({
            x: i * step,
            height: 130 + Math.sin(i * 1.6) * 70 + Math.random() * 35
        });
    }
}

function startLevel(lvlIdx) {
    resizeCanvas();
    const cfg = LEVELS[lvlIdx];
    gameState = 'PLAYING';
    rescuedCount = 0;
    totalSurvivorsInLevel = cfg.survivors;
    levelElapsedMs = 0;
    currentWind = cfg.wind;
    particles = [];
    floatingTexts = [];
    hazards = [];
    outpostPad = null;
    keys.up = keys.down = keys.left = keys.right = false;

    document.getElementById('pause-btn').textContent = '⏸️';
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('level-screen').classList.add('hidden');
    document.getElementById('gameover-screen').classList.add('hidden');

    initBackground();

    const isMobile = width < 680;
    const groundY = height - (isMobile ? 92 : 55);
    const baseW = Math.round((isMobile ? 84 : 132) * cfg.padScale);
    helipad = {
        x: Math.max(12, width * 0.025),
        y: groundY - 22,
        w: baseW,
        h: 22
    };

    heli = {
        x: helipad.x + helipad.w / 2,
        y: helipad.y - 18,
        vx: 0,
        vy: 0,
        angle: 0,
        rotorAngle: 0,
        health: 100,
        fuel: 100,
        passengers: 0,
        maxPassengers: cfg.capacity,
        invulnerableTimer: 0,
        landed: true
    };

    platforms = [];
    survivors = [];

    const startZoneX = helipad.x + helipad.w + (isMobile ? 32 : 70);
    const availableWidth = Math.max(180, width - startZoneX - (isMobile ? 16 : 36));
    const maxPlats = isMobile ? 3 : (cfg.id >= 4 ? 5 : 4);
    const numPlatforms = Math.min(totalSurvivorsInLevel, maxPlats);
    const segmentW = availableWidth / numPlatforms;

    for (let i = 0; i < numPlatforms; i++) {
        const rawW = isMobile
            ? Math.min(82, Math.max(54, segmentW * 0.78))
            : Math.min(130, Math.max(76, segmentW * 0.72));
        const pW = Math.round(rawW * cfg.padScale);
        const pX = startZoneX + i * segmentW + (segmentW - pW) * 0.5;
        const heightStep = cfg.id === 1 ? 30 : (cfg.id <= 3 ? 55 : 80);
        const pH = 52 + (i % 2 === 0 ? 22 : heightStep) + (cfg.id === 5 && i === numPlatforms - 1 ? 28 : 0);
        const pY = groundY - pH;

        platforms.push({
            x: pX,
            y: pY,
            w: pW,
            h: pH,
            color: i % 2 === 0 ? '#334155' : '#475569'
        });

        if (cfg.outpost && i === Math.floor(numPlatforms / 2)) {
            outpostPad = {
                platIndex: i,
                x: pX + 6,
                y: pY - 7,
                w: pW - 12,
                h: 7
            };
        }
    }

    for (let i = 0; i < totalSurvivorsInLevel; i++) {
        const plat = platforms[i % platforms.length];
        const countOnPlat = Math.ceil(totalSurvivorsInLevel / platforms.length);
        const slotIdx = Math.floor(i / platforms.length);
        const offset = ((slotIdx + 1) / (countOnPlat + 1)) * plat.w;
        survivors.push({
            x: plat.x + offset,
            y: plat.y,
            rescued: false,
            waveOffset: Math.random() * Math.PI * 2
        });
    }

    for (let i = 0; i < cfg.birds; i++) {
        const laneY = 82 + (i % 4) * 58;
        const speedJitter = 0.85 + (i % 3) * 0.15;
        hazards.push({
            type: 'bird',
            x: startZoneX + (i + 0.5) * (availableWidth / cfg.birds),
            y: laneY,
            vx: (i % 2 === 0 ? 1 : -1) * cfg.birdSpeed * speedJitter,
            radius: 13,
            wingPhase: i * 1.5
        });
    }

    for (let i = 0; i < cfg.rocks; i++) {
        const rx = startZoneX + (i + 0.5) * (availableWidth / cfg.rocks);
        hazards.push({
            type: 'rock',
            x: rx,
            y: -60 - i * 140,
            vy: 2.4 + cfg.id * 0.25 + (i % 3) * 0.3,
            radius: 14
        });
    }

    updatePassengerSlotsUI();
    updateHUD();
    sound.startRotor();
    window.focus();
}

function repositionGroundElements() {
    const isMobile = width < 680;
    const groundY = height - (isMobile ? 92 : 55);
    helipad.y = groundY - 22;
    platforms.forEach((p, idx) => {
        p.y = groundY - p.h;
        if (outpostPad && outpostPad.platIndex === idx) {
            outpostPad.y = p.y - 7;
        }
    });
    survivors.forEach((s, idx) => {
        if (platforms.length > 0) {
            const plat = platforms[idx % platforms.length];
            s.y = plat.y;
        }
    });
}

// ============================================================================
// 7. MAIN UPDATE STEP (PHYSICS, COLLISIONS & PROGRESSIVE HAZARDS)
// ============================================================================
function update(dt) {
    frameCount++;
    const cfg = LEVELS[currentLevelIdx];

    if (gameState === 'PAUSED') return;

    if (cfg.gusty && gameState === 'PLAYING') {
        currentWind = cfg.wind * (0.7 + 0.6 * Math.sin(frameCount * 0.032));
    } else {
        currentWind = cfg.wind;
    }

    clouds.forEach(c => {
        c.x += (c.speed + currentWind * 10) * dt;
        if (c.x > width + 100) c.x = -100;
        if (c.x < -100) c.x = width + 100;
    });

    if (gameState !== 'PLAYING') return;

    levelElapsedMs += dt * (1000 / 60);

    if (cfg.night) {
        if (Math.random() < 0.005 * dt) lightningAlpha = 0.55;
        if (lightningAlpha > 0) lightningAlpha = Math.max(0, lightningAlpha - 0.03 * dt);
    } else {
        lightningAlpha = 0;
    }

    if (heli.invulnerableTimer > 0) {
        heli.invulnerableTimer = Math.max(0, heli.invulnerableTimer - dt);
    }

    let isThrusting = false;
    if (keys.up && heli.fuel > 0) {
        heli.vy -= THRUST * dt;
        heli.fuel = Math.max(0, heli.fuel - cfg.fuelBurn * dt);
        heli.landed = false;
        isThrusting = true;
    } else if (!heli.landed && heli.fuel > 0) {
        heli.fuel = Math.max(0, heli.fuel - (cfg.fuelBurn * 0.25) * dt);
    }

    if (keys.down && !heli.landed) {
        heli.vy += DESCEND_THRUST * dt;
    }
    if (keys.left) heli.vx -= HORIZONTAL_ACCEL * dt;
    if (keys.right) heli.vx += HORIZONTAL_ACCEL * dt;

    sound.updateRotorPitch(isThrusting);

    heli.vy += GRAVITY * dt;
    if (!heli.landed) {
        heli.vx += currentWind * dt;
    }
    heli.vx *= Math.pow(AIR_DRAG_X, dt);
    heli.vy *= Math.pow(AIR_DRAG_Y, dt);

    heli.vx = Math.max(-MAX_VX, Math.min(MAX_VX, heli.vx));
    heli.vy = Math.max(-MAX_VY, Math.min(MAX_VY, heli.vy));

    heli.x += heli.vx * dt;
    heli.y += heli.vy * dt;

    const targetAngle = (heli.vx / MAX_VX) * 0.26;
    heli.angle += (targetAngle - heli.angle) * 0.16 * dt;
    heli.rotorAngle += (isThrusting ? 0.65 : 0.35) * dt;

    if (heli.x < 35) { heli.x = 35; heli.vx = 0; }
    if (heli.x > width - 35) { heli.x = width - 35; heli.vx = 0; }
    if (heli.y < 52) { heli.y = 52; heli.vy = 0; }

    // 1. Base Helipad Landing, Refuel, Repair & Survivor Drop-off
    const heliBottom = heli.y + 18;
    if (
        heli.x > helipad.x - 8 &&
        heli.x < helipad.x + helipad.w + 8 &&
        heliBottom >= helipad.y &&
        heliBottom <= helipad.y + 22 &&
        heli.vy >= 0
    ) {
        if (heli.vy > cfg.safeLandingVy) {
            damageHeli(10 + cfg.id * 2, 'Hard Landing!');
            heli.vy = -1.8;
        } else {
            heli.y = helipad.y - 18;
            heli.vy = 0;
            heli.vx *= 0.72;
            heli.angle = 0;
            heli.landed = true;

            if (heli.fuel < 100) heli.fuel = Math.min(100, heli.fuel + 0.9 * dt);
            if (heli.health < 100) heli.health = Math.min(100, heli.health + 0.4 * dt);

            if (heli.passengers > 0) {
                const dropped = heli.passengers;
                rescuedCount += dropped;
                const bonus = dropped * 150 * cfg.id;
                score += bonus;
                heli.passengers = 0;
                sound.playDropoff();
                spawnParticles(heli.x, heli.y, '#10b981', 22, 1.3);
                addFloatingText(heli.x, heli.y - 30, `+${bonus} SAFE AT BASE!`, '#34d399');
                updatePassengerSlotsUI();

                if (rescuedCount >= totalSurvivorsInLevel) {
                    completeLevel();
                    return;
                }
            }
        }
    }

    // 2. Platform Landings & Collisions
    platforms.forEach((plat, idx) => {
        const withinX = heli.x + 20 > plat.x && heli.x - 20 < plat.x + plat.w;
        const withinY = heli.y + 18 > plat.y && heli.y - 12 < plat.y + plat.h;

        if (withinX && withinY) {
            if (heli.y + 8 <= plat.y + 18 && heli.vy >= 0) {
                if (heli.vy > cfg.safeLandingVy) {
                    damageHeli(10 + cfg.id * 2, 'Rough Touchdown!');
                    heli.vy = -1.8;
                } else {
                    heli.y = plat.y - 18;
                    heli.vy = 0;
                    heli.vx *= 0.75;
                    heli.angle = 0;
                    heli.landed = true;

                    if (outpostPad && outpostPad.platIndex === idx) {
                        if (heli.fuel < 100) heli.fuel = Math.min(100, heli.fuel + 0.75 * dt);
                        if (heli.health < 100) heli.health = Math.min(100, heli.health + 0.35 * dt);
                    }
                }
            } else {
                damageHeli(10 + cfg.id, 'Wall Scrape!');
                heli.vx = (heli.x < plat.x + plat.w / 2) ? -2.6 : 2.6;
            }
        }
    });

    // 3. Ground / Rising Flood Water / Rising Lava Collision
    const isMobile = width < 680;
    const groundY = height - (isMobile ? 92 : 55);
    let hazardSurfaceOffset = 0;
    if (cfg.flood) {
        const tideRise = Math.min(34, (levelElapsedMs / 1000) * 0.45);
        hazardSurfaceOffset = -8 - tideRise + Math.sin(frameCount * 0.045) * 7;
    } else if (cfg.lava) {
        hazardSurfaceOffset = -12 + Math.sin(frameCount * 0.06) * 5;
    }
    const effectiveGroundY = groundY + hazardSurfaceOffset;

    if (heliBottom >= effectiveGroundY) {
        if (cfg.flood) {
            damageHeli(14, 'Flood Water!');
            heli.vy = -3.6;
        } else if (cfg.lava) {
            damageHeli(20, 'Molten Lava!');
            heli.vy = -4.0;
        } else if (heli.vy > cfg.safeLandingVy) {
            damageHeli(12, 'Hard Ground Hit!');
            heli.vy = -2.2;
        } else {
            heli.y = effectiveGroundY - 18;
            heli.vy = 0;
            heli.vx *= 0.75;
            heli.angle = 0;
            heli.landed = true;
        }
    }

    // 4. Survivor Pickup Zone
    survivors.forEach(s => {
        if (s.rescued) return;
        const dx = Math.abs(heli.x - s.x);
        const dy = Math.abs((heli.y + 18) - s.y);

        if (dx < 46 && dy < 34) {
            if (heli.passengers < heli.maxPassengers) {
                s.rescued = true;
                heli.passengers++;
                score += 50;
                sound.playPickup();
                spawnParticles(s.x, s.y - 10, '#fbbf24', 14);
                addFloatingText(s.x, s.y - 28, 'RESCUED! RETURN TO H', '#fbbf24');
                updatePassengerSlotsUI();
            } else if (frameCount % 55 === 0) {
                addFloatingText(heli.x, heli.y - 32, 'FULL! FLY TO H BASE', '#f87171');
            }
        }
    });

    // 5. Hazards Update
    hazards.forEach(h => {
        if (h.type === 'bird') {
            h.x += h.vx * dt;
            h.wingPhase += 0.18 * dt;
            if (h.x < helipad.x + helipad.w + 35 || h.x > width - 35) {
                h.vx *= -1;
            }
        } else if (h.type === 'rock') {
            h.y += h.vy * dt;
            if (h.y > groundY) {
                h.y = -40;
                h.x = helipad.x + helipad.w + 80 + Math.random() * Math.max(80, width - helipad.x - 150);
            }
        }

        const dist = Math.hypot(heli.x - h.x, heli.y - h.y);
        if (dist < h.radius + 17) {
            const dmg = h.type === 'bird' ? (16 + cfg.id * 3) : (26 + cfg.id * 2);
            damageHeli(dmg, h.type === 'bird' ? 'Bird Strike!' : (cfg.lava ? 'Volcanic Ember!' : 'Storm Debris!'));
        }
    });

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y -= 0.85 * dt;
        ft.life -= 0.018 * dt;
        if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    updateHUD();
}

function damageHeli(amount, reasonText) {
    if (heli.invulnerableTimer > 0) return;
    heli.health = Math.max(0, heli.health - amount);
    heli.invulnerableTimer = 48;
    sound.playHit();
    spawnParticles(heli.x, heli.y, '#ef4444', 14, 1.2);
    addFloatingText(heli.x, heli.y - 25, `-${amount} ${reasonText}`, '#ef4444');

    if (heli.health <= 0) {
        triggerGameOver('Your helicopter armor reached 0%.');
    }
}

function completeLevel() {
    gameState = 'LEVEL_COMPLETE';
    sound.stopRotor();
    keys.up = keys.down = keys.left = keys.right = false;

    const cfg = LEVELS[currentLevelIdx];
    if (cfg.id >= unlockedLevel && unlockedLevel < LEVELS.length) {
        unlockedLevel = cfg.id + 1;
    }

    const elapsedSec = Math.max(1, Math.round(levelElapsedMs / 1000));
    const armorLeft = Math.round(heli.health);
    const stars = armorLeft >= 80 ? 3 : (armorLeft >= 45 ? 2 : 1);

    const prev = levelProgress[cfg.id];
    levelProgress[cfg.id] = {
        stars: prev ? Math.max(prev.stars, stars) : stars,
        bestTime: prev ? Math.min(prev.bestTime, elapsedSec) : elapsedSec
    };
    saveProgressData();

    const bonus = armorLeft * 5;
    score += bonus;
    updateHUD();

    document.getElementById('level-clear-title').textContent = `LEVEL ${cfg.id} CLEARED! (${'★'.repeat(stars)})`;
    document.getElementById('level-summary').innerHTML =
        `<strong>${cfg.name}</strong> (${cfg.difficulty}) complete! Armor Bonus: <strong>+${bonus} pts</strong>`;
    document.getElementById('stat-time').textContent = `${elapsedSec}s`;
    document.getElementById('stat-rescued').textContent = `${rescuedCount}/${totalSurvivorsInLevel}`;
    document.getElementById('stat-armor').textContent = `${armorLeft}%`;

    const nextBtn = document.getElementById('next-level-btn');
    nextBtn.textContent = (currentLevelIdx < LEVELS.length - 1)
        ? `PLAY LEVEL ${cfg.id + 1}: ${LEVELS[currentLevelIdx + 1].name.toUpperCase()} ➔`
        : 'PLAY AGAIN FROM LEVEL 1 ↻';

    document.getElementById('level-screen').classList.remove('hidden');
}

function triggerGameOver(reason) {
    gameState = 'GAMEOVER';
    sound.stopRotor();
    keys.up = keys.down = keys.left = keys.right = false;
    spawnParticles(heli.x, heli.y, '#f97316', 30, 1.8);
    document.getElementById('gameover-reason').textContent = reason;
    document.getElementById('final-score').textContent = score;
    document.getElementById('gameover-screen').classList.remove('hidden');
}

// ============================================================================
// 8. HUD UI UPDATES
// ============================================================================
function updatePassengerSlotsUI() {
    const container = document.getElementById('passenger-slots');
    container.innerHTML = '';
    for (let i = 0; i < heli.maxPassengers; i++) {
        const slot = document.createElement('div');
        slot.className = 'slot' + (i < heli.passengers ? ' filled' : '');
        container.appendChild(slot);
    }
}

function updateHUD() {
    const cfg = LEVELS[currentLevelIdx];
    document.getElementById('hud-level').textContent = `${cfg.id}: ${cfg.shortName}`;
    const badge = document.getElementById('hud-diff-badge');
    badge.textContent = cfg.difficulty;
    badge.className = `diff-pill ${cfg.diffClass}`;

    document.getElementById('hud-rescued').textContent = `${rescuedCount} / ${totalSurvivorsInLevel}`;
    document.getElementById('hud-time').textContent = `${Math.floor(levelElapsedMs / 1000)}s`;
    document.getElementById('hud-score').textContent = score;

    const healthBar = document.getElementById('health-bar');
    healthBar.style.width = `${heli.health}%`;
    healthBar.style.backgroundColor = heli.health > 50 ? '#10b981' : (heli.health > 25 ? '#f59e0b' : '#ef4444');

    const fuelBar = document.getElementById('fuel-bar');
    fuelBar.style.width = `${heli.fuel}%`;
    fuelBar.style.backgroundColor = heli.fuel > 30 ? '#f59e0b' : '#ef4444';
}

// ============================================================================
// 9. RENDERING PIPELINE
// ============================================================================
function draw() {
    const cfg = LEVELS[currentLevelIdx];

    // Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, cfg.skyColors[0]);
    skyGrad.addColorStop(0.5, cfg.skyColors[1]);
    skyGrad.addColorStop(1, cfg.skyColors[2]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Sun or Moon
    ctx.fillStyle = cfg.night ? 'rgba(248, 250, 252, 0.15)' : 'rgba(253, 224, 71, 0.2)';
    ctx.beginPath();
    ctx.arc(width * 0.84, height * 0.18, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cfg.night ? '#f8fafc' : '#fef08a';
    ctx.beginPath();
    ctx.arc(width * 0.84, height * 0.18, 35, 0, Math.PI * 2);
    ctx.fill();

    // Parallax Mountains
    const isMobile = width < 680;
    const groundY = height - (isMobile ? 92 : 55);
    ctx.fillStyle = cfg.mountainColor;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    mountains.forEach(m => {
        ctx.lineTo(m.x, groundY - m.height);
    });
    ctx.lineTo(width, groundY);
    ctx.closePath();
    ctx.fill();

    // Clouds
    clouds.forEach(c => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.fillStyle = cfg.night ? 'rgba(148, 163, 184, 0.25)' : 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.arc(24, -6, 32, 0, Math.PI * 2);
        ctx.arc(52, 0, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // Buildings / Rescue Platforms
    platforms.forEach((plat, idx) => {
        ctx.fillStyle = plat.color;
        ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(plat.x - 3, plat.y, plat.w + 6, 7);

        if (outpostPad && outpostPad.platIndex === idx) {
            ctx.fillStyle = '#10b981';
            ctx.fillRect(outpostPad.x, outpostPad.y, outpostPad.w, outpostPad.h);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('⛽ REPAIR / FUEL', outpostPad.x + outpostPad.w / 2, outpostPad.y - 4);
        }

        ctx.fillStyle = cfg.night ? '#fde047' : '#fef08a';
        const cols = 3;
        const rows = Math.floor((plat.h - 20) / 22);
        const padX = (plat.w - cols * 14) / (cols + 1);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if ((r + c) % 2 === 0) {
                    ctx.fillRect(
                        plat.x + padX + c * (14 + padX),
                        plat.y + 16 + r * 22,
                        14, 12
                    );
                }
            }
        }
    });

    // Base "H" Helipad
    if (gameState === 'PLAYING' && heli.passengers > 0) {
        const pulse = 0.25 + Math.sin(frameCount * 0.12) * 0.15;
        const beamGrad = ctx.createLinearGradient(0, helipad.y - 110, 0, helipad.y);
        beamGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        beamGrad.addColorStop(1, `rgba(16, 185, 129, ${pulse})`);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(helipad.x, helipad.y - 110, helipad.w, 110);
    }

    ctx.fillStyle = '#334155';
    ctx.fillRect(helipad.x, helipad.y, helipad.w, helipad.h);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(helipad.x, helipad.y, helipad.w, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('H', helipad.x + helipad.w / 2, helipad.y + 18);

    // Ground / Rising Flood / Lava
    if (cfg.flood) {
        const tideRise = Math.min(34, (levelElapsedMs / 1000) * 0.45);
        const waveY = groundY - 8 - tideRise + Math.sin(frameCount * 0.045) * 7;
        ctx.fillStyle = 'rgba(14, 165, 233, 0.86)';
        ctx.fillRect(0, waveY, width, height - waveY);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, waveY);
        ctx.lineTo(width, waveY);
        ctx.stroke();
    } else if (cfg.lava) {
        const lavaY = groundY - 12 + Math.sin(frameCount * 0.06) * 5;
        const lavaGrad = ctx.createLinearGradient(0, lavaY, 0, height);
        lavaGrad.addColorStop(0, '#f97316');
        lavaGrad.addColorStop(0.4, '#dc2626');
        lavaGrad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = lavaGrad;
        ctx.fillRect(0, lavaY, width, height - lavaY);
    } else {
        ctx.fillStyle = cfg.groundColor;
        ctx.fillRect(0, groundY, width, 14);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, groundY + 14, width, height - (groundY + 14));
    }

    // Portrait Phone Orientation Tip Banner
    if (width < 520 && height > width && gameState === 'PLAYING') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(width / 2 - 125, height - 122, 250, 22);
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('📱 Tip: Rotate phone sideways for wider view!', width / 2, height - 107);
    }

    // Stranded Survivors
    survivors.forEach(s => {
        if (s.rescued) return;
        const wave = Math.sin(frameCount * 0.18 + s.waveOffset) * 6;

        const ringRadius = 26 + Math.sin(frameCount * 0.1) * 4;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.beginPath();
        ctx.arc(s.x, s.y - 12, ringRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 14);
        ctx.lineTo(s.x, s.y - 5);
        ctx.moveTo(s.x, s.y - 5);
        ctx.lineTo(s.x - 4, s.y);
        ctx.moveTo(s.x, s.y - 5);
        ctx.lineTo(s.x + 4, s.y);
        ctx.moveTo(s.x, s.y - 11);
        ctx.lineTo(s.x - 7, s.y - 16 + wave * 0.5);
        ctx.moveTo(s.x, s.y - 11);
        ctx.lineTo(s.x + 7, s.y - 18 - wave * 0.5);
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(s.x, s.y - 18, 4, 0, Math.PI * 2);
        ctx.fill();
    });

    // Hazards
    hazards.forEach(h => {
        if (h.type === 'bird') {
            const wingY = Math.sin(h.wingPhase) * 7;
            ctx.strokeStyle = cfg.night ? '#e2e8f0' : '#0f172a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(h.x - 12, h.y + wingY);
            ctx.quadraticCurveTo(h.x - 5, h.y - 6, h.x, h.y);
            ctx.quadraticCurveTo(h.x + 5, h.y - 6, h.x + 12, h.y + wingY);
            ctx.stroke();
        } else {
            if (h.y < 60) {
                ctx.fillStyle = '#ef4444';
                ctx.font = 'bold 14px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('⚠️ EMBER', h.x, 72);
            }
            ctx.fillStyle = '#78350f';
            ctx.beginPath();
            ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }
    });

    // Night Searchlight
    if (cfg.night && gameState === 'PLAYING') {
        ctx.save();
        const grad = ctx.createRadialGradient(heli.x, heli.y + 40, 20, heli.x, heli.y + 40, 240);
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.25)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0.65)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
    }

    if (lightningAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${lightningAlpha})`;
        ctx.fillRect(0, 0, width, height);
    }

    // Player Helicopter & Navigation Indicator
    if (gameState !== 'GAMEOVER') {
        drawHelicopter();
        if (gameState === 'PLAYING') drawNavigationIndicator();
    }

    // Particles & Floating Texts
    particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    floatingTexts.forEach(ft => {
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = ft.color;
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
    });
    ctx.globalAlpha = 1.0;
}

function drawNavigationIndicator() {
    let targetX = null;
    let targetY = null;
    let color = '#fbbf24';

    if (heli.passengers >= heli.maxPassengers || (heli.passengers > 0 && rescuedCount + heli.passengers >= totalSurvivorsInLevel)) {
        targetX = helipad.x + helipad.w / 2;
        targetY = helipad.y;
        color = '#34d399';
    } else {
        let minDist = Infinity;
        survivors.forEach(s => {
            if (!s.rescued) {
                const d = Math.hypot(s.x - heli.x, s.y - heli.y);
                if (d < minDist) {
                    minDist = d;
                    targetX = s.x;
                    targetY = s.y;
                }
            }
        });
    }

    if (targetX !== null) {
        const angle = Math.atan2(targetY - heli.y, targetX - heli.x);
        const dist = Math.hypot(targetX - heli.x, targetY - heli.y);
        if (dist > 85) {
            ctx.save();
            ctx.translate(heli.x + Math.cos(angle) * 44, heli.y + Math.sin(angle) * 44);
            ctx.rotate(angle);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.lineTo(-6, -5);
            ctx.lineTo(-6, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }
}

function drawHelicopter() {
    ctx.save();
    ctx.translate(heli.x, heli.y);
    ctx.rotate(heli.angle);

    if (heli.invulnerableTimer > 0 && Math.floor(frameCount / 4) % 2 === 0) {
        ctx.globalAlpha = 0.45;
    }

    // Landing Skids
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, 12);
    ctx.lineTo(-14, 17);
    ctx.moveTo(12, 12);
    ctx.lineTo(12, 17);
    ctx.moveTo(-20, 17);
    ctx.lineTo(20, 17);
    ctx.stroke();

    // Tail Boom
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.lineTo(-34, -2);
    ctx.lineTo(-34, 3);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();

    // Tail Fin & Tail Rotor
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-30, -2);
    ctx.lineTo(-36, -11);
    ctx.lineTo(-32, -11);
    ctx.lineTo(-27, -2);
    ctx.closePath();
    ctx.fill();

    const tailRotorLen = 8 * Math.cos(heli.rotorAngle * 1.5);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, -6 - tailRotorLen);
    ctx.lineTo(-34, -6 + tailRotorLen);
    ctx.stroke();

    // Main Fuselage Body
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(0, 2, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rescue Stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-14, 2, 24, 3);

    // Cockpit Glass Canopy
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(8, 0, 9, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.fill();

    // Cockpit Glare
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(10, -3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Main Rotor Mast & Spinning Blades
    ctx.fillStyle = '#475569';
    ctx.fillRect(-2, -15, 4, 6);

    const bladeWidth = 42 * Math.abs(Math.cos(heli.rotorAngle));
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-bladeWidth, -15);
    ctx.lineTo(bladeWidth, -15);
    ctx.stroke();

    ctx.restore();
}

// ============================================================================
// 10. MAIN ANIMATION LOOP
// ============================================================================
function gameLoop(now) {
    if (!now) now = performance.now();
    const rawDt = (now - lastFrameTime) / (1000 / 60);
    lastFrameTime = now;
    const dt = Math.max(0.2, Math.min(2.5, rawDt || 1));

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}

window.onload = function () {
    resizeCanvas();
    initBackground();
    renderLevelGrid();
    lastFrameTime = performance.now();
    requestAnimationFrame(gameLoop);
};