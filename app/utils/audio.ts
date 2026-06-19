// Client-side Web Audio API synthesizer for billiard sounds

let audioCtx: AudioContext | null = null;
let isMuted = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    // @ts-ignore
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  return audioCtx;
}

export const billiardAudio = {
  toggleMute() {
    isMuted = !isMuted;
    return isMuted;
  },

  getMuted() {
    return isMuted;
  },

  resume() {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
  },

  playCollision(volume: number) {
    if (isMuted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    this.resume();

    // Volume scaling (cap at 1.0)
    const val = Math.min(Math.max(volume, 0.05), 1.0);

    // Billiard balls are hard. Their collision is a high-frequency, very rapid decay "click"
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(1000, now);
    osc1.frequency.exponentialRampToValueAtTime(600, now + 0.04);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1600, now);
    osc2.frequency.exponentialRampToValueAtTime(1100, now + 0.03);

    gainNode.gain.setValueAtTime(val * 0.4, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.05);
    osc2.stop(now + 0.05);
  },

  playCushion(volume: number) {
    if (isMuted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    this.resume();

    const val = Math.min(Math.max(volume, 0.05), 1.0);

    // Cushion is rubbery. A lower, slightly damp thud.
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gainNode = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(80, now + 0.12);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, now);

    gainNode.gain.setValueAtTime(val * 0.5, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.13);
  },

  playPocket() {
    if (isMuted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    this.resume();

    const now = ctx.currentTime;
    // Pocket drop is a hollow rolling sound followed by a low damp hit
    // First, the rolling swoosh
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);

    gainNode.gain.setValueAtTime(0.2, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);

    // Second, the pocket bottom thud (slightly delayed)
    setTimeout(() => {
      if (isMuted) return;
      const ctxDelayed = getAudioContext();
      if (!ctxDelayed) return;
      const tNow = ctxDelayed.currentTime;
      const oscThud = ctxDelayed.createOscillator();
      const gainThud = ctxDelayed.createGain();

      oscThud.type = 'triangle';
      oscThud.frequency.setValueAtTime(90, tNow);
      oscThud.frequency.linearRampToValueAtTime(50, tNow + 0.15);

      gainThud.gain.setValueAtTime(0.3, tNow);
      gainThud.gain.exponentialRampToValueAtTime(0.001, tNow + 0.15);

      oscThud.connect(gainThud);
      gainThud.connect(ctxDelayed.destination);
      oscThud.start(tNow);
      oscThud.stop(tNow + 0.2);
    }, 180);
  },

  playCueHit(power: number) {
    if (isMuted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    this.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    // A quick swoosh/crack
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

    // Add noise-like high frequency click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(1200, now);
    clickOsc.frequency.linearRampToValueAtTime(600, now + 0.02);
    
    const val = Math.min(Math.max(power, 0.1), 1.0);
    gainNode.gain.setValueAtTime(val * 0.3, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    clickGain.gain.setValueAtTime(val * 0.1, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);

    osc.start(now);
    clickOsc.start(now);
    osc.stop(now + 0.1);
    clickOsc.stop(now + 0.03);
  }
};
