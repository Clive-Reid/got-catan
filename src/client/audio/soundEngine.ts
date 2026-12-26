/**
 * Procedural Web Audio API Sound Engine for Realm of Westeros: Catan
 * Pure zero-asset physical/subtractive synthesis — tactile walnut dice, chiseled stone,
 * vellum parchment, Braavosi gold coins, icy Night King war-horn, and regal cello/brass chords.
 */

const MUTE_STORAGE_KEY = 'westeros_catan_muted_v1';

type MuteListener = (muted: boolean) => void;

class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private lastBezelTickMs: number = 0;
  private listeners = new Set<MuteListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in private mode
      }
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.72, now, 0.02);
    }
    this.listeners.forEach((fn) => fn(this.muted));
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playUiTap();
    }
    return this.muted;
  }

  public subscribe(fn: MuteListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;

      // Soft dynamics compressor so layered chords never clip
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 16;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx, 1.5);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Warm pink-tinted noise
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 0.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.25;
    }
    return buffer;
  }

  private out(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    return this.masterGain;
  }

  /** Always yields a finite, strictly positive AudioContext timestamp (prevents RangeError when currentTime === 0). */
  private safeTime(ctx: AudioContext, offset = 0): number {
    const base = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    const raw = base + (Number.isFinite(offset) ? offset : 0);
    return Math.max(0.001, raw);
  }

  private safeRun(
    fn: (ctx: AudioContext, dest: AudioNode) => void,
    requireNoise = false
  ): void {
    try {
      const ctx = this.ensureContext();
      const dest = this.out();
      if (!ctx || !dest) return;
      if (requireNoise && !this.noiseBuffer) return;
      fn(ctx, dest);
    } catch {
      // Audio synthesis must never throw uncaught errors into UI interaction handlers
    }
  }

  /** Subtle Apple-like glass/taptic tap */
  public playUiTap(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.032);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.042);
    });
  }

  /** Whisper-crisp Swiss mechanical watch-bezel micro-detent tick when rotating the Astrolabe (#119) */
  public playBezelTick(): void {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastBezelTickMs < 24) return;
    this.lastBezelTickMs = perfNow;

    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);

      // High-Q metallic escapement detent impulse (~2450 Hz)
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2420 + Math.random() * 140, now);
      bp.Q.setValueAtTime(7.2, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0005, now);
      nGain.gain.linearRampToValueAtTime(0.042, now + 0.0018);
      nGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.015);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      noise.start(now, Math.random() * 0.4, 0.018);

      // Subtle machined-brass body resonance ping
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.014);

      oGain.gain.setValueAtTime(0.0005, now);
      oGain.gain.linearRampToValueAtTime(0.022, now + 0.0015);
      oGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.016);

      osc.connect(oGain);
      oGain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.019);
    }, true);
  }

  /** Gentle muted wood double-knock for disabled/invalid click */
  public playError(): void {
    this.safeRun((ctx, dest) => {
      [0, 0.075].forEach((offset, idx) => {
        const t = this.safeTime(ctx, offset);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 195 : 155, t);
        osc.frequency.exponentialRampToValueAtTime(95, t + 0.055);

        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.065);
      });
    });
  }

  /** Tasteful low muted wooden thud when clicking a Distance-Rule / blocked build spot (#214) */
  public playInvalidTap(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      [
        { offset: 0, startFreq: 168, endFreq: 82, dur: 0.068, amp: 0.15 },
        { offset: 0.048, startFreq: 122, endFreq: 72, dur: 0.052, amp: 0.08 },
      ].forEach((n) => {
        const t = now + n.offset;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(n.endFreq, t + n.dur);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(420, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(n.amp, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + n.dur);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + n.dur + 0.01);
      });
    });
  }

  /** Multi-bounce hardwood 2d6 dice tumble across walnut tabletop */
  public playDiceRoll(): void {
    this.safeRun((ctx, dest) => {
      const hitTimes = [0, 0.055, 0.115, 0.185, 0.265, 0.355, 0.44];

      hitTimes.forEach((dt, i) => {
        const jitter = Math.random() * 0.012 - 0.006;
        const t = this.safeTime(ctx, dt + jitter);
        const decay = 0.045 + i * 0.004;
        const vel = Math.max(0.18, 0.88 - i * 0.105);

        // Resonant wooden body knock
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        const pitch = 360 + ((i * 83) % 210) + Math.random() * 45;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(pitch * 1.25, t);
        osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, t + decay);

        oscGain.gain.setValueAtTime(0.22 * vel, t);
        oscGain.gain.exponentialRampToValueAtTime(0.001, t + decay);

        osc.connect(oscGain);
        oscGain.connect(dest);
        osc.start(t);
        osc.stop(t + decay + 0.01);

        // Crisp bone/ivory corner transient
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1450 + i * 130, t);
        bp.Q.setValueAtTime(3.6, t);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.26 * vel, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(dest);
        noise.start(t, Math.random() * 0.5, 0.035);
      });
    }, true);
  }

  /** Ominous Northern bronze bell + sub-chill when a 7 is rolled */
  public playDiceSeven(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx, 0.12);
      const partials = [
        { freq: 146.83, amp: 0.24, dur: 1.1 }, // D3
        { freq: 220.0, amp: 0.14, dur: 0.85 },
        { freq: 311.13, amp: 0.12, dur: 0.72 }, // Eb4 minor tension
        { freq: 440.0, amp: 0.06, dur: 0.55 },
      ];

      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, now);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.992, now + p.dur);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(p.amp, now + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + p.dur);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + p.dur + 0.03);
      });
    });
  }

  /** Crisp chiseled stone causeway placement */
  public playBuildRoad(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      // Low stone thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.095);

      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.12);

      // Chisel masonry click
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer!;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, now);
      filter.Q.value = 2.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(now, 0.1, 0.065);
    }, true);
  }

  /** Heavy stone-and-timber stronghold thud + warm fifth resonance */
  public playBuildSettlement(): void {
    this.playBuildRoad();
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx, 0.035);

      [293.66, 440.0].forEach((freq, idx) => {
        const t = now + idx * 0.045;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    });
  }

  /** Monumental citadel drop + regal brass triad */
  public playBuildCity(): void {
    this.playBuildRoad();
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);

      // Deep sub marble anchor
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.22);
      subGain.gain.setValueAtTime(0.36, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      sub.connect(subGain);
      subGain.connect(dest);
      sub.start(now);
      sub.stop(now + 0.25);

      // Warm D-major / horn arpeggio
      const notes = [293.66, 369.99, 440.0, 587.33];
      notes.forEach((freq, i) => {
        const t = now + 0.03 + i * 0.048;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1650, t);
        lp.frequency.exponentialRampToValueAtTime(680, t + 0.48);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    });
  }

  /** Vellum parchment card draw / play snap */
  public playCardDraw(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer!;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.exponentialRampToValueAtTime(2900, now + 0.09);
      bp.Q.value = 1.9;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      noise.start(now, 0.25, 0.12);
    }, true);
  }

  /** Spine-chilling deep Night King winter war-horn + crystalline frost shimmer */
  public playNightKingHorn(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      const dur = 1.05;

      // Dual detuned low brass/war-horn oscillators
      [-4, 4].forEach((detuneCents) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(82.41, now); // E2
        osc.frequency.exponentialRampToValueAtTime(73.42, now + dur); // glide down to D2
        osc.detune.value = detuneCents;

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(220, now);
        lp.frequency.linearRampToValueAtTime(460, now + 0.28);
        lp.frequency.exponentialRampToValueAtTime(160, now + dur);
        lp.Q.value = 2.6;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.16);
        gain.gain.setValueAtTime(0.14, now + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      });

      // High icy wind breath
      const wind = ctx.createBufferSource();
      wind.buffer = this.noiseBuffer!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2600, now);
      hp.Q.value = 4.5;

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.075, now + 0.2);
      wGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);

      wind.connect(hp);
      hp.connect(wGain);
      wGain.connect(dest);
      wind.start(now, 0, 0.9);
    }, true);
  }

  /** Maritime brass ship's bell + Braavosi gold dragon coin cascade for 3D Harbor Trade */
  public playHarborTrade(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      // Crisp maritime bronze ship's bell (dual bell strike: ding-ding!)
      [0, 0.14].forEach((offset, idx) => {
        const t = now + offset;
        const base = idx === 0 ? 1174.66 : 1318.51; // D6 -> E6 maritime chime
        [1, 2.02, 2.76].forEach((ratio, pIdx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base * ratio, t);

          const amp = 0.11 / (pIdx + 1);
          const decay = 0.42 / (pIdx * 0.75 + 1);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp, t + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0006, t + decay);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + decay + 0.02);
        });
      });

      // Follow with warm Braavosi gold coin cascade
      window.setTimeout(() => {
        this.playTradeCoin();
      }, 110);
    });
  }

  /** Braavosi gold dragon coin clink for Maritime & Domestic Trades */
  public playTradeCoin(): void {
    this.safeRun((ctx, dest) => {
      [0, 0.085].forEach((offset, idx) => {
        const t = this.safeTime(ctx, offset);
        const base = idx === 0 ? 2280 : 2740;
        [1, 1.52, 2.13].forEach((ratio, pIdx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base * ratio, t);

          const amp = (0.12 / (pIdx + 1)) * (idx === 1 ? 1.1 : 0.9);
          const decay = 0.24 / (pIdx * 0.6 + 1);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp, t + 0.003);
          gain.gain.exponentialRampToValueAtTime(0.0006, t + decay);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + decay + 0.02);
        });
      });
    });
  }

  /** Gentle warm celesta wakeup when turn passes to local human player */
  public playTurnChime(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const t = now + i * 0.075;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0007, t + 0.36);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    });
  }

  /** Heraldic brass motif for Longest Road / Largest Army */
  public playBadgeClaim(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      const motif = [
        { f: 392.0, t: 0, d: 0.14 }, // G4
        { f: 523.25, t: 0.12, d: 0.16 }, // C5
        { f: 659.25, t: 0.25, d: 0.45 }, // E5
      ];
      motif.forEach((n) => {
        const start = now + n.t;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(n.f, start);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1900, start);
        lp.frequency.exponentialRampToValueAtTime(900, start + n.d);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + n.d);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + n.d + 0.03);
      });
    });
  }

  /** Regal Game of Thrones inspired Cello & Brass 10-VP Coronation Chord */
  public playVictoryTheme(): void {
    this.safeRun((ctx, dest) => {
      const now = this.safeTime(ctx);
      // Iconic GoT minor-fifth interval motif (C3 -> G3 -> Eb4 -> D4 -> C4 Picardy C-major swell!)
      const melody = [
        { f: 130.81, t: 0.0, d: 0.42 }, // C3
        { f: 196.0, t: 0.36, d: 0.42 }, // G3
        { f: 311.13, t: 0.72, d: 0.18 }, // Eb4
        { f: 293.66, t: 0.9, d: 0.22 }, // D4
        { f: 261.63, t: 1.12, d: 1.35 }, // C4
      ];

      melody.forEach((m) => {
        const start = now + m.t;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(m.f, start);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1450, start);
        lp.frequency.exponentialRampToValueAtTime(720, start + m.d);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + m.d);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + m.d + 0.05);
      });

      // Warm crowning brass chord at t + 1.12s (C3, G3, E4, G4, C5)
      [130.81, 196.0, 329.63, 392.0, 523.25].forEach((freq) => {
        const start = now + 1.12;
        const dur = 1.65;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2100, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.05);
      });
    });
  }
}

export const soundEngine = new ProceduralSoundEngine();
