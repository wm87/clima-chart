/** Moll-Pentatonik: Jede Folge dieser Töne klingt harmonisch, auch bei großen Sprüngen. */
const SCALE = [0, 3, 5, 7, 10];
const SEMITONES_PER_OCTAVE = 12;
const LOWEST_NOTE_HZ = 110;
/** Abweichung in °C, die dem tiefsten und dem höchsten Ton entspricht. */
const COLDEST = -1.6;
const WARMEST = 2.6;
const NOTES = 15;
const VOLUME = 0.32;
const REVERB_SECONDS = 2.6;
const DRONE_LEVEL = 0.1;
const FADE_OUT_MS = 4000;

/** Tonhöhe einer Abweichung: je wärmer das Jahr, desto höher. */
export function noteFrequency(anomaly: number): number {
  const position = Math.max(0, Math.min(1, (anomaly - COLDEST) / (WARMEST - COLDEST)));
  const note = Math.round(position * (NOTES - 1));
  const octave = Math.floor(note / SCALE.length);
  const semitones = octave * SEMITONES_PER_OCTAVE + (SCALE[note % SCALE.length] ?? 0);
  return LOWEST_NOTE_HZ * 2 ** (semitones / SEMITONES_PER_OCTAVE);
}

function reverbImpulse(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * REVERB_SECONDS;
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel);
    for (let index = 0; index < length; index++) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
    }
  }
  return impulse;
}

/** Macht die Zeitreise hörbar: ein Ton je Jahr über einem leisen Grundton. */
export class ClimateSound {
  #context: AudioContext | null = null;
  #output: GainNode | null = null;
  #warmth: BiquadFilterNode | null = null;
  #drone: GainNode | null = null;
  #enabled = false;
  #playing = false;
  #rest: ReturnType<typeof setTimeout> | undefined;

  get enabled(): boolean {
    return this.#enabled;
  }

  /** Muss aus einem Klick heraus aufgerufen werden, sonst bleibt der Browser stumm. */
  setEnabled(enabled: boolean): void {
    if (enabled && !this.#context) this.#setUp();
    this.#enabled = enabled;
    this.accompany(this.#playing);
  }

  /** Blendet den Grundton während der Zeitreise ein und danach wieder aus. */
  accompany(playing: boolean): void {
    this.#playing = playing;
    const context = this.#context;
    if (!context) return;
    const audible = playing && this.#enabled;
    this.#wake(context, audible);
    this.#drone?.gain.setTargetAtTime(audible ? DRONE_LEVEL : 0, context.currentTime, 0.4);
  }

  /** Spielt ein Jahr; `position` von 0 bis 1 wandert im Stereobild von links nach rechts. */
  play(anomaly: number, position: number): void {
    const context = this.#context;
    if (!this.#enabled || !context || !this.#output) return;
    this.#wake(context, this.#playing);
    const now = context.currentTime;
    const frequency = noteFrequency(anomaly);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.5, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    const panner = context.createStereoPanner();
    panner.pan.value = (position * 2 - 1) * 0.6;
    envelope.connect(panner).connect(this.#output);
    for (const [type, ratio, level] of [
      ["triangle", 1, 0.8],
      ["sine", 2.002, 0.3],
    ] as const) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency * ratio;
      gain.gain.value = level;
      oscillator.connect(gain).connect(envelope);
      oscillator.start(now);
      oscillator.stop(now + 1.2);
    }
    // Der Grundton wird mit der Wärme heller
    this.#warmth?.frequency.setTargetAtTime(180 + Math.max(0, anomaly + 1) * 260, now, 0.8);
  }

  /** Weckt die Tonausgabe; ohne Zeitreise ruht sie nach dem Ausklingen und spart Strom. */
  #wake(context: AudioContext, lasting: boolean): void {
    clearTimeout(this.#rest);
    if (this.#enabled) void context.resume();
    if (!lasting) this.#rest = setTimeout(() => void context.suspend(), FADE_OUT_MS);
  }

  #setUp(): void {
    const context = new AudioContext();
    const output = context.createGain();
    output.gain.value = VOLUME;
    const reverb = context.createConvolver();
    reverb.buffer = reverbImpulse(context);
    const wet = context.createGain();
    wet.gain.value = 0.35;
    const limiter = context.createDynamicsCompressor();
    output.connect(limiter);
    output.connect(reverb).connect(wet).connect(limiter);
    limiter.connect(context.destination);

    const warmth = context.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.value = 180;
    const drone = context.createGain();
    drone.gain.value = 0;
    warmth.connect(drone).connect(output);
    for (const detune of [-6, 6]) {
      const oscillator = context.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.frequency.value = LOWEST_NOTE_HZ / 2;
      oscillator.detune.value = detune;
      oscillator.connect(warmth);
      oscillator.start();
    }
    this.#context = context;
    this.#output = output;
    this.#drone = drone;
    this.#warmth = warmth;
  }
}
