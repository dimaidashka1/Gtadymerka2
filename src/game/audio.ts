import { RadioStation, SurfaceType, TrainType } from './types';

export interface AudioSpatialParams {
  dt: number;
  trainDist: number;
  trainSpeed: number;
  trainType: TrainType;
  trainState: 'cruising' | 'stopping' | 'station' | 'departing';
  ridingTrain: boolean;
  crossingActive: boolean;
  crossingDist: number;
  inVehicle: boolean;
  vehicleSpeed: number;
  crowdNearness: number;
  inCemetery: boolean;
  policeActive: boolean;
  policeDist: number;
}

export interface RadioStatusUpdate {
  station: RadioStation | null;
  playing: boolean;
  loading: boolean;
  error: string | null;
  stations: RadioStation[];
}

const CURATED_UKRAINIAN_STATIONS: RadioStation[] = [
  {
    id: 'hitfm',
    name: 'Хіт FM Україна',
    genre: 'Поп · Топ Хіти',
    url: 'https://online.hitfm.ua/HitFM_HD',
    bitrate: 320,
  },
  {
    id: 'luxfm',
    name: 'Люкс FM',
    genre: 'Поп · Денс',
    url: 'https://icecast.luxnet.ua/lux',
    bitrate: 128,
  },
  {
    id: 'radioroks',
    name: 'Radio ROKS',
    genre: 'Рок · Класика',
    url: 'https://online.radioroks.ua/RadioROKS_HD',
    bitrate: 320,
  },
  {
    id: 'kissfm',
    name: 'Kiss FM Україна',
    genre: 'Електроніка · Клуб',
    url: 'https://online.kissfm.ua/KissFM_HD',
    bitrate: 320,
  },
  {
    id: 'bayraktar',
    name: 'Радіо Байрактар',
    genre: 'Українські хіти',
    url: 'https://online.radiobayraktar.ua/RadioBayraktar_HD',
    bitrate: 320,
  },
  {
    id: 'ur1',
    name: 'Українське Радіо',
    genre: 'Новини · Суспільне',
    url: 'https://radio.ukr.radio/ur1-mp3',
    bitrate: 192,
  },
  {
    id: 'promin',
    name: 'Радіо Промінь',
    genre: 'Українська музика',
    url: 'https://radio.ukr.radio/ur2-mp3',
    bitrate: 192,
  },
];

export class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  // Procedural instrumental winter lobby soundtrack (zero words/vocals)
  private lobbyAudio: HTMLAudioElement | null = null;
  private lobbyPlaying = false;
  private lobbyFadeTimer: number | null = null;
  private winterLobbyTimer: number | null = null;
  private winterLobbyStep = 0;
  private winterLobbyGain: GainNode | null = null;

  // Real Ukrainian Internet Radio player
  private radioAudio: HTMLAudioElement | null = null;
  private radioStations: RadioStation[] = [...CURATED_UKRAINIAN_STATIONS];
  private radioIndex = 0;
  private radioPlaying = false;
  private radioLoading = false;
  private radioError: string | null = null;
  private radioFetched = false;
  private onRadioChange?: (update: RadioStatusUpdate) => void;

  // Continuous nodes
  private trainRumbleOsc: OscillatorNode | null = null;
  private trainRumbleGain: GainNode | null = null;
  private trainNoiseGain: GainNode | null = null;
  private emuMotorOsc: OscillatorNode | null = null;
  private emuMotorOsc2: OscillatorNode | null = null;
  private emuMotorGain: GainNode | null = null;
  private emuFilter: BiquadFilterNode | null = null;

  private carOsc: OscillatorNode | null = null;
  private carOsc2: OscillatorNode | null = null;
  private carGain: GainNode | null = null;
  private carFilter: BiquadFilterNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  private crowdGain: GainNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  // Timers
  private clackTimer = 0;
  private clackPhase = 0;
  private bellTimer = 0;
  private ambientVoiceTimer = 5;
  private lastSpokenAt = 0;
  private voices: SpeechSynthesisVoice[] = [];

  private onSubtitle?: (speaker: string, text: string) => void;

  constructor(
    onSubtitle?: (speaker: string, text: string) => void,
    onRadioChange?: (update: RadioStatusUpdate) => void,
  ) {
    this.onSubtitle = onSubtitle;
    this.onRadioChange = onRadioChange;
    if (typeof window !== 'undefined') {
      try {
        const audioEl = new Audio('/assets/audio/lobby_theme.mp3');
        audioEl.loop = true;
        audioEl.preload = 'auto';
        audioEl.volume = 0.65;
        this.lobbyAudio = audioEl;

        const rEl = new Audio();
        rEl.preload = 'none';
        rEl.volume = 0.72;
        rEl.addEventListener('playing', () => {
          this.radioLoading = false;
          this.radioPlaying = true;
          this.radioError = null;
          this.emitRadioStatus();
        });
        rEl.addEventListener('waiting', () => {
          if (this.radioPlaying) {
            this.radioLoading = true;
            this.emitRadioStatus();
          }
        });
        rEl.addEventListener('pause', () => {
          this.radioLoading = false;
          this.radioPlaying = false;
          this.emitRadioStatus();
        });
        rEl.addEventListener('error', () => {
          this.radioLoading = false;
          this.radioPlaying = false;
          this.radioError = 'Немає зв’язку з хвилею — перемикаю...';
          this.emitRadioStatus();
        });
        this.radioAudio = rEl;
      } catch {
        // ignore
      }

      if ('speechSynthesis' in window) {
        try {
          this.voices = window.speechSynthesis.getVoices();
          window.speechSynthesis.onvoiceschanged = () => {
            try {
              this.voices = window.speechSynthesis.getVoices();
            } catch {
              // ignore
            }
          };
        } catch {
          // ignore
        }
      }
    }
  }

  private emitRadioStatus(): void {
    this.onRadioChange?.({
      station: this.radioStations[this.radioIndex] ?? null,
      playing: this.radioPlaying,
      loading: this.radioLoading,
      error: this.radioError,
      stations: this.radioStations,
    });
  }

  public getRadioStations(): RadioStation[] {
    return this.radioStations;
  }

  /**
   * Fetches live HTTPS Ukrainian radio streams from Radio Browser API
   * and merges them with verified curated Ukrainian stations.
   */
  public async fetchLiveUkrainianStations(): Promise<void> {
    if (this.radioFetched || typeof fetch === 'undefined') return;
    this.radioFetched = true;
    try {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 5500);
      const res = await fetch(
        'https://de1.api.radio-browser.info/json/stations/search?countrycode=UA&codec=MP3&hidebroken=true&order=clickcount&reverse=true&limit=24',
        { signal: controller.signal },
      );
      window.clearTimeout(t);
      if (!res.ok) return;
      const rows = (await res.json()) as Array<{
        stationuuid?: string;
        name?: string;
        tags?: string;
        url_resolved?: string;
        bitrate?: number;
        ssl_error?: number;
      }>;
      const existingUrls = new Set(this.radioStations.map((s) => s.url));
      const discovered: RadioStation[] = [];
      for (const row of rows) {
        const u = row.url_resolved?.trim() || '';
        const name = row.name?.trim() || '';
        if (
          u.startsWith('https://') &&
          name.length > 1 &&
          (row.ssl_error ?? 0) === 0 &&
          !existingUrls.has(u)
        ) {
          existingUrls.add(u);
          discovered.push({
            id: row.stationuuid || `ua_${discovered.length}`,
            name: name.slice(0, 32),
            genre: row.tags ? row.tags.split(',')[0].trim() || 'UA Live' : 'UA Live',
            url: u,
            bitrate: row.bitrate || 128,
          });
        }
        if (discovered.length >= 10) break;
      }
      if (discovered.length > 0) {
        this.radioStations = [...CURATED_UKRAINIAN_STATIONS, ...discovered];
        this.emitRadioStatus();
      }
    } catch {
      // Offline or API blocked — curated stations remain ready
    }
  }

  public startRadio(index?: number): void {
    if (typeof index === 'number') {
      this.radioIndex =
        ((index % this.radioStations.length) + this.radioStations.length) %
        this.radioStations.length;
    }
    const station = this.radioStations[this.radioIndex];
    if (!this.radioAudio || !station) return;

    void this.fetchLiveUkrainianStations();
    this.radioError = null;
    this.radioLoading = true;
    this.emitRadioStatus();

    try {
      this.radioAudio.pause();
      this.radioAudio.src = station.url;
      this.radioAudio.muted = this.muted;
      this.radioAudio.volume = 0.72;
      this.radioAudio.load();
      const p = this.radioAudio.play();
      if (p && typeof p.then === 'function') {
        p.catch(() => {
          this.radioLoading = false;
          this.radioPlaying = false;
          this.radioError = 'Натисніть ще раз або перевірте інтернет';
          this.emitRadioStatus();
        });
      }
    } catch {
      this.radioLoading = false;
      this.radioError = 'Помилка підключення до ефіру';
      this.emitRadioStatus();
    }
  }

  public stopRadio(): void {
    if (!this.radioAudio) return;
    this.radioPlaying = false;
    this.radioLoading = false;
    this.radioError = null;
    try {
      this.radioAudio.pause();
      this.radioAudio.removeAttribute('src');
      this.radioAudio.load();
    } catch {
      // ignore
    }
    this.emitRadioStatus();
  }

  public toggleRadio(): void {
    if (this.radioPlaying || this.radioLoading) {
      this.stopRadio();
    } else {
      this.startRadio(this.radioIndex);
    }
  }

  public nextRadioStation(): void {
    this.startRadio(this.radioIndex + 1);
  }

  public prevRadioStation(): void {
    this.startRadio(this.radioIndex - 1);
  }

  public isRadioPlaying(): boolean {
    return this.radioPlaying;
  }

  public getCurrentStation(): RadioStation | null {
    return this.radioStations[this.radioIndex] ?? null;
  }

  public startLobbyMusic(): void {
    if (this.muted || this.lobbyPlaying) return;
    if (!this.ctx || !this.masterGain) {
      return;
    }
    if (this.lobbyFadeTimer !== null) {
      window.clearInterval(this.lobbyFadeTimer);
      this.lobbyFadeTimer = null;
    }
    this.lobbyPlaying = true;
    if (!this.winterLobbyGain) {
      this.winterLobbyGain = this.ctx.createGain();
      this.winterLobbyGain.connect(this.masterGain);
    }
    const now = this.ctx.currentTime;
    this.winterLobbyGain.gain.cancelScheduledValues(now);
    this.winterLobbyGain.gain.setValueAtTime(0.01, now);
    this.winterLobbyGain.gain.linearRampToValueAtTime(0.42, now + 0.8);

    if (this.winterLobbyTimer !== null) {
      window.clearInterval(this.winterLobbyTimer);
    }

    // Cozy Ukrainian-style winter waltz in A minor / C major (pure instrumental, zero lyrics)
    const melody = [
      659.25, 0, 587.33, 523.25, 493.88, 0, 440.0, 523.25,
      587.33, 0, 659.25, 783.99, 659.25, 0, 587.33, 0,
      698.46, 0, 659.25, 587.33, 523.25, 0, 493.88, 523.25,
      440.0, 0, 523.25, 659.25, 440.0, 0, 0, 0,
    ];
    const chords: number[][] = [
      [220.0, 261.63, 329.63], // Am
      [196.0, 246.94, 293.66], // G
      [174.61, 220.0, 261.63], // F
      [164.81, 246.94, 329.63], // Em
    ];

    const playStep = () => {
      if (!this.ctx || !this.winterLobbyGain || this.muted || !this.lobbyPlaying) {
        return;
      }
      const t = this.ctx.currentTime;
      const step = this.winterLobbyStep % melody.length;

      // Soft music-box / celesta note
      const note = melody[step];
      if (note > 0) {
        const osc = this.ctx.createOscillator();
        const over = this.ctx.createOscillator();
        const ng = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note, t);
        over.type = 'triangle';
        over.frequency.setValueAtTime(note * 2, t);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.14, t);
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(0.19, t + 0.015);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
        osc.connect(ng);
        over.connect(og);
        og.connect(ng);
        ng.connect(this.winterLobbyGain);
        osc.start(t);
        over.start(t);
        osc.stop(t + 0.76);
        over.stop(t + 0.76);
      }

      // Warm winter pad chord every 8 steps
      if (step % 8 === 0) {
        const chord = chords[Math.floor(step / 8) % chords.length];
        for (const freq of chord) {
          const pad = this.ctx.createOscillator();
          const pf = this.ctx.createBiquadFilter();
          const pg = this.ctx.createGain();
          pad.type = 'sawtooth';
          pad.frequency.setValueAtTime(freq * 0.5, t);
          pf.type = 'lowpass';
          pf.frequency.setValueAtTime(520, t);
          pg.gain.setValueAtTime(0.001, t);
          pg.gain.linearRampToValueAtTime(0.048, t + 0.45);
          pg.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
          pad.connect(pf);
          pf.connect(pg);
          pg.connect(this.winterLobbyGain);
          pad.start(t);
          pad.stop(t + 2.85);
        }
      }

      // Delicate sleigh-bell sparkle shimmer on offbeats
      if (this.noiseBuffer && step % 2 === 0) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6200, t);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(step % 4 === 0 ? 0.032 : 0.018, t);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
        src.connect(hp);
        hp.connect(sg);
        sg.connect(this.winterLobbyGain);
        src.start(t);
        src.stop(t + 0.16);
      }

      this.winterLobbyStep = (this.winterLobbyStep + 1) % melody.length;
    };

    playStep();
    this.winterLobbyTimer = window.setInterval(playStep, 340);
  }

  public stopLobbyMusic(fadeMs = 900): void {
    this.lobbyPlaying = false;
    if (this.winterLobbyTimer !== null) {
      window.clearInterval(this.winterLobbyTimer);
      this.winterLobbyTimer = null;
    }
    if (this.ctx && this.winterLobbyGain) {
      const now = this.ctx.currentTime;
      this.winterLobbyGain.gain.cancelScheduledValues(now);
      this.winterLobbyGain.gain.setValueAtTime(
        Math.max(0.001, this.winterLobbyGain.gain.value),
        now,
      );
      this.winterLobbyGain.gain.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
    }
    if (this.lobbyFadeTimer !== null) {
      window.clearInterval(this.lobbyFadeTimer);
      this.lobbyFadeTimer = null;
    }
    if (this.lobbyAudio && !this.lobbyAudio.paused) {
      this.lobbyAudio.pause();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.lobbyAudio) {
      this.lobbyAudio.muted = muted;
    }
    if (this.radioAudio) {
      this.radioAudio.muted = muted;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.72,
        this.ctx.currentTime,
        0.04,
      );
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        this.setupContinuousLoops();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
    } catch {
      // Safe fallback
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 3.0;
    }
    return buffer;
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const trainFilter = this.ctx.createBiquadFilter();
    trainFilter.type = 'lowpass';
    trainFilter.frequency.value = 140;
    this.trainRumbleGain = this.ctx.createGain();
    this.trainRumbleGain.gain.value = 0;
    this.trainRumbleOsc = this.ctx.createOscillator();
    this.trainRumbleOsc.type = 'sawtooth';
    this.trainRumbleOsc.frequency.value = 46;
    this.trainRumbleOsc.connect(trainFilter);
    trainFilter.connect(this.trainRumbleGain);
    this.trainRumbleGain.connect(this.masterGain);
    this.trainRumbleOsc.start();

    const trainNoiseSrc = this.ctx.createBufferSource();
    trainNoiseSrc.buffer = this.noiseBuffer;
    trainNoiseSrc.loop = true;
    const trainBand = this.ctx.createBiquadFilter();
    trainBand.type = 'bandpass';
    trainBand.frequency.value = 260;
    trainBand.Q.value = 0.8;
    this.trainNoiseGain = this.ctx.createGain();
    this.trainNoiseGain.gain.value = 0;
    trainNoiseSrc.connect(trainBand);
    trainBand.connect(this.trainNoiseGain);
    this.trainNoiseGain.connect(this.masterGain);
    trainNoiseSrc.start();

    // Elektrychka (ER9M / EPL9T) electric traction motor / inverter whine
    this.emuFilter = this.ctx.createBiquadFilter();
    this.emuFilter.type = 'bandpass';
    this.emuFilter.frequency.value = 320;
    this.emuFilter.Q.value = 2.6;
    this.emuMotorGain = this.ctx.createGain();
    this.emuMotorGain.gain.value = 0;

    this.emuMotorOsc = this.ctx.createOscillator();
    this.emuMotorOsc.type = 'sawtooth';
    this.emuMotorOsc.frequency.value = 110;
    this.emuMotorOsc2 = this.ctx.createOscillator();
    this.emuMotorOsc2.type = 'triangle';
    this.emuMotorOsc2.frequency.value = 220;

    this.emuMotorOsc.connect(this.emuFilter);
    this.emuMotorOsc2.connect(this.emuFilter);
    this.emuFilter.connect(this.emuMotorGain);
    this.emuMotorGain.connect(this.masterGain);
    this.emuMotorOsc.start();
    this.emuMotorOsc2.start();

    this.carFilter = this.ctx.createBiquadFilter();
    this.carFilter.type = 'lowpass';
    this.carFilter.frequency.value = 240;
    this.carGain = this.ctx.createGain();
    this.carGain.gain.value = 0;

    this.carOsc = this.ctx.createOscillator();
    this.carOsc.type = 'sawtooth';
    this.carOsc.frequency.value = 62;
    this.carOsc2 = this.ctx.createOscillator();
    this.carOsc2.type = 'triangle';
    this.carOsc2.frequency.value = 93;

    this.carOsc.connect(this.carFilter);
    this.carOsc2.connect(this.carFilter);
    this.carFilter.connect(this.carGain);
    this.carGain.connect(this.masterGain);
    this.carOsc.start();
    this.carOsc2.start();

    // Two-tone Police Siren oscillator
    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 950;
    sirenFilter.Q.value = 1.6;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    this.sirenOsc.frequency.value = 660;
    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    const crowdFilter = this.ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 520;
    crowdFilter.Q.value = 1.4;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowdSrc.connect(crowdFilter);
    crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    crowdSrc.start();

    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.025;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();
  }

  public updateSpatialLoops(p: AudioSpatialParams): void {
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const trainAtten = p.ridingTrain
      ? 0.92
      : Math.max(0, 1 - p.trainDist / 165);
    const speedFactor = Math.min(1, p.trainSpeed / 26);
    const isElectric = p.trainType === 'elektrychka' || p.trainType === 'passenger';
    const rumbleVol =
      trainAtten *
      trainAtten *
      (isElectric ? 0.055 + speedFactor * 0.16 : 0.095 + speedFactor * 0.25);
    const noiseVol =
      trainAtten *
      trainAtten *
      speedFactor *
      (p.ridingTrain ? 0.11 : 0.15);

    if (this.trainRumbleGain && this.trainRumbleOsc && this.trainNoiseGain) {
      this.trainRumbleGain.gain.setTargetAtTime(rumbleVol, now, 0.08);
      this.trainRumbleOsc.frequency.setTargetAtTime(
        (isElectric ? 52 : 38) + speedFactor * (isElectric ? 28 : 18),
        now,
        0.1,
      );
      this.trainNoiseGain.gain.setTargetAtTime(noiseVol, now, 0.08);
    }

    // Authentic Elektrychka / EMU traction inverter pitch curve
    if (
      this.emuMotorGain &&
      this.emuMotorOsc &&
      this.emuMotorOsc2 &&
      this.emuFilter
    ) {
      if (isElectric && (p.trainSpeed > 0.3 || p.trainState === 'station') && trainAtten > 0.04) {
        // Subtle 50 Hz transformer hum at station, rising whine while accelerating
        const humOnly = p.trainSpeed <= 0.6;
        const basePitch = humOnly
          ? 100
          : 130 + speedFactor * 520 + (p.trainState === 'departing' ? 75 : 0);
        const motorVol = humOnly
          ? trainAtten * 0.018
          : trainAtten * trainAtten * (0.032 + speedFactor * 0.072);
        this.emuMotorOsc.frequency.setTargetAtTime(basePitch, now, 0.09);
        this.emuMotorOsc2.frequency.setTargetAtTime(basePitch * 1.98, now, 0.09);
        this.emuFilter.frequency.setTargetAtTime(
          humOnly ? 160 : 280 + speedFactor * 1150,
          now,
          0.09,
        );
        this.emuMotorGain.gain.setTargetAtTime(motorVol, now, 0.09);
      } else {
        this.emuMotorGain.gain.setTargetAtTime(0, now, 0.1);
      }
    }

    if (p.trainSpeed > 1.2 && trainAtten > 0.05) {
      const interval = Math.max(0.11, 2.2 / Math.max(2, p.trainSpeed));
      this.clackTimer -= p.dt;
      if (this.clackTimer <= 0) {
        this.playRailClack(
          trainAtten * (p.ridingTrain ? 0.22 : 0.27),
          this.clackPhase % 2 === 0 ? 1 : 0.84,
        );
        this.clackPhase++;
        this.clackTimer = this.clackPhase % 2 === 1 ? 0.095 : interval;
      }
    }

    if (p.crossingActive && p.crossingDist < 58) {
      const bellVol = Math.max(0, 1 - p.crossingDist / 58) * 0.15;
      this.bellTimer -= p.dt;
      if (this.bellTimer <= 0) {
        this.playCrossingBell(bellVol);
        this.bellTimer = 0.58;
      }
    } else {
      this.bellTimer = 0;
    }

    if (this.carGain && this.carOsc && this.carOsc2 && this.carFilter) {
      if (p.inVehicle) {
        const rpm = Math.min(1, Math.abs(p.vehicleSpeed) / 28);
        const engineBase = this.radioPlaying ? 0.035 : 0.078;
        this.carGain.gain.setTargetAtTime(engineBase + rpm * 0.07, now, 0.06);
        this.carOsc.frequency.setTargetAtTime(54 + rpm * 95, now, 0.06);
        this.carOsc2.frequency.setTargetAtTime(81 + rpm * 142, now, 0.06);
        this.carFilter.frequency.setTargetAtTime(220 + rpm * 520, now, 0.06);
      } else {
        this.carGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.sirenGain && this.sirenOsc) {
      if (p.policeActive && p.policeDist < 120) {
        this.sirenPhase += p.dt * 2.2;
        const hi = Math.floor(this.sirenPhase) % 2 === 0;
        const atten = Math.max(0.06, 1 - p.policeDist / 120);
        this.sirenOsc.frequency.setTargetAtTime(hi ? 880 : 650, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.085 * atten, now, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.crowdGain && this.windGain) {
      this.crowdGain.gain.setTargetAtTime(
        p.inCemetery ? 0 : p.crowdNearness * 0.045,
        now,
        0.2,
      );
      this.windGain.gain.setTargetAtTime(p.inCemetery ? 0.045 : 0.02, now, 0.2);
    }

    this.ambientVoiceTimer -= p.dt;
    if (this.ambientVoiceTimer <= 0) {
      this.ambientVoiceTimer = 8 + Math.random() * 8;
      if (p.inCemetery) {
        this.playBirdChirp(0.05);
      }
    }
  }

  public playCarStealSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq =
      surface === 'grass' ? 75 : surface === 'gravel' ? 125 : 105;
    osc.frequency.setValueAtTime(
      baseFreq * (0.9 + Math.random() * 0.2),
      now,
    );
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.065);

    const vol = (sprinting ? 0.14 : 0.085) * (surface === 'grass' ? 0.65 : 1);
    oscGain.gain.setValueAtTime(vol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value =
      surface === 'gravel' ? 1850 : surface === 'grass' ? 950 : 1200;
    filter.Q.value = surface === 'gravel' ? 1.5 : 0.9;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.65, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.065);
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.12);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playRailClack(volume: number, pitchScale: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  private playCrossingBell(volume: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1396, 2093].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume * (idx === 0 ? 1 : 0.45), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  public playTrainHorn(distance: number, type: TrainType = 'passenger'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const atten = Math.max(0.12, Math.min(1, 1 - distance / 210));
    const now = this.ctx.currentTime;
    // Authentic dual/triple tones for ER9M elektrychka vs freight/diesel
    const freqs =
      type === 'elektrychka'
        ? [293.66, 369.99, 440]
        : type === 'work'
        ? [246.94, 329.63]
        : [185, 233.08, 311.13];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = type === 'elektrychka' ? 1450 : 920;
    const hornGain = this.ctx.createGain();
    hornGain.gain.setValueAtTime(0.001, now);
    hornGain.gain.linearRampToValueAtTime(0.19 * atten, now + 0.07);
    hornGain.gain.setValueAtTime(0.17 * atten, now + (type === 'elektrychka' ? 0.56 : 0.78));
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    filter.connect(hornGain);
    hornGain.connect(this.masterGain);

    freqs.forEach((f) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 1.28);
    });
  }

  public playAirBrakeHiss(distance: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const atten = Math.max(0.1, Math.min(1, 1 - distance / 130));
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + 0.9);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.15 * atten, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 1.0);
  }

  public playTrainDoorChime(distance: number, closing = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const atten = Math.max(0.12, Math.min(1, 1 - distance / 90));
    const now = this.ctx.currentTime;
    const tones = closing ? [880, 659.25, 440] : [659.25, 880];
    tones.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09 * atten, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
    // Followed by pneumatic door slide hiss
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.6;
      const g = this.ctx.createGain();
      const t0 = now + tones.length * 0.14;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.08 * atten, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(t0, Math.random() * 0.8, 0.58);
    }
  }

  public playShopBuyChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.065;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playKickOutSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.22);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playCarHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1350;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.setValueAtTime(0.15, now + 0.24);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    filter.connect(g);
    g.connect(this.masterGain);

    [415, 523].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  public playMemorialChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.22;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.45);
    });
  }

  private playBirdChirp(volume: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200 + Math.random() * 600, t);
      osc.frequency.exponentialRampToValueAtTime(3200, t + 0.06);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(volume, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  public speak(
    speaker: string,
    text: string,
    pitch = 1.05,
    rate = 1.02,
  ): void {
    const nowMs = performance.now();
    if (nowMs - this.lastSpokenAt < 650) return;
    this.lastSpokenAt = nowMs;

    this.onSubtitle?.(speaker, text);

    if (this.muted) return;

    if (this.ctx && this.ctx.state === 'running') {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(660 * pitch, t + 0.07);
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.09);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'uk-UA';
        utter.pitch = pitch;
        utter.rate = rate;
        utter.volume = 0.92;
        if (this.voices.length === 0) {
          this.voices = window.speechSynthesis.getVoices();
        }
        const ukVoice =
          this.voices.find((v) => v.lang.toLowerCase().startsWith('uk')) ||
          this.voices.find((v) => v.lang.toLowerCase().startsWith('ru'));
        if (ukVoice) {
          utter.voice = ukVoice;
        }
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore safely on Android WebView
      }
    }
  }

  public playCatMeow(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.value = 2.4;

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(890, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.38);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.04);
    g.gain.setValueAtTime(0.11, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playCatPurr(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(28, now);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  public playChargeSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.08;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playGoalSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(2600, now);
    whistle.frequency.setValueAtTime(3200, now + 0.14);
    wGain.gain.setValueAtTime(0.14, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    whistle.connect(wGain);
    wGain.connect(this.masterGain);
    whistle.start(now);
    whistle.stop(now + 0.4);

    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + 0.15 + idx * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  public playHitSound(kind: 'fists' | 'club' | 'bat' | 'blade' | 'pistol'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (kind === 'pistol') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else if (kind === 'bat' || kind === 'club') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'bat' ? 280 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (kind === 'blade') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playCashPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playBikeBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.13].forEach((off) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now + off);
      g.gain.setValueAtTime(0.14, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + 0.38);
    });
  }

  public playStuntChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playDoorLatch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.09);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playAmbulancePulse(dist: number): void {
    if (!this.ctx || !this.masterGain || this.muted || dist > 110) return;
    const vol = Math.max(0.01, (1 - dist / 110) * 0.12);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.24);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public dispose(): void {
    if (this.winterLobbyTimer !== null) {
      window.clearInterval(this.winterLobbyTimer);
      this.winterLobbyTimer = null;
    }
    if (this.lobbyFadeTimer !== null) {
      window.clearInterval(this.lobbyFadeTimer);
      this.lobbyFadeTimer = null;
    }
    try {
      if (this.lobbyAudio) {
        this.lobbyAudio.pause();
        this.lobbyAudio.src = '';
        this.lobbyAudio = null;
      }
      if (this.radioAudio) {
        this.radioAudio.pause();
        this.radioAudio.src = '';
        this.radioAudio = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (this.ctx) {
        void this.ctx.close();
        this.ctx = null;
      }
    } catch {
      // ignore
    }
  }
}
