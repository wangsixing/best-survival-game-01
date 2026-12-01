// Synthesised sound for Emberwood — no audio files, everything is WebAudio.
// One clear job: every chop, pickup, growl and crackle, generated in code.

export function createAudio() {
  const audio = {
    context: null,
    master: null,
    muted: false,
    crackleGain: null,
    crackleSource: null,
  };

  /** Must be called from a user gesture at least once. Safe to call often. */
  audio.ensure = () => {
    if (audio.context) {
      if (audio.context.state === 'suspended') audio.context.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.context = new Ctx();
      audio.master = audio.context.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.context.destination);
      audio.startCrackle();
    } catch {
      audio.context = null;
    }
  };

  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  };

  function tone(freq, duration, type, volume, slideTo) {
    if (!audio.context || audio.muted) return;
    const t = audio.context.currentTime;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function noiseBurst(duration, volume, filterFreq) {
    if (!audio.context || audio.muted) return;
    const t = audio.context.currentTime;
    const length = Math.max(1, Math.floor(audio.context.sampleRate * duration));
    const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = audio.context.createBufferSource();
    source.buffer = buffer;
    const filter = audio.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = audio.context.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    source.start(t);
  }

  /** Looping fire crackle; volume follows distance to the nearest fire. */
  audio.startCrackle = () => {
    if (!audio.context) return;
    const length = audio.context.sampleRate * 2;
    const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2 * (Math.random() < 0.002 ? 6 : 1);
    }
    const source = audio.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = audio.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = audio.context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    source.start();
    audio.crackleSource = source;
    audio.crackleGain = gain;
  };

  audio.setFireDistance = (distancePx) => {
    if (!audio.crackleGain || audio.muted) return;
    const near = Math.max(0, 1 - distancePx / 520);
    audio.crackleGain.gain.setTargetAtTime(near * near * 0.16, audio.context.currentTime, 0.2);
  };

  audio.play = (name) => {
    if (!audio.context || audio.muted) return;
    switch (name) {
      case 'chop':
        noiseBurst(0.09, 0.5, 900);
        tone(140, 0.1, 'triangle', 0.35, 70);
        break;
      case 'treeFall':
        noiseBurst(0.5, 0.4, 500);
        tone(90, 0.4, 'sine', 0.4, 40);
        break;
      case 'rock':
        noiseBurst(0.07, 0.4, 2400);
        tone(220, 0.08, 'square', 0.12, 160);
        break;
      case 'pickup':
        tone(660, 0.09, 'sine', 0.3, 990);
        break;
      case 'eat':
        tone(420, 0.08, 'sine', 0.3, 520);
        setTimeout(() => tone(520, 0.08, 'sine', 0.25, 640), 90);
        break;
      case 'build':
        tone(180, 0.07, 'square', 0.22, 180);
        setTimeout(() => tone(240, 0.07, 'square', 0.22, 240), 110);
        setTimeout(() => tone(320, 0.1, 'square', 0.22, 320), 220);
        break;
      case 'craft':
        tone(520, 0.08, 'triangle', 0.25, 780);
        setTimeout(() => tone(780, 0.12, 'triangle', 0.25, 1040), 100);
        break;
      case 'hurt':
        tone(300, 0.25, 'sawtooth', 0.3, 90);
        break;
      case 'wolfDie':
        tone(220, 0.4, 'sawtooth', 0.28, 50);
        break;
      case 'growl': {
        if (!audio.context) break;
        const t = audio.context.currentTime;
        const osc = audio.context.createOscillator();
        const gain = audio.context.createGain();
        const lfo = audio.context.createOscillator();
        const lfoGain = audio.context.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 68;
        lfo.frequency.value = 9;
        lfoGain.gain.value = 22;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.22, t + 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(gain);
        gain.connect(audio.master);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + 1);
        lfo.stop(t + 1);
        break;
      }
      case 'dawn':
        tone(392, 0.5, 'sine', 0.22, 392);
        setTimeout(() => tone(523, 0.6, 'sine', 0.2, 523), 180);
        setTimeout(() => tone(659, 0.8, 'sine', 0.18, 659), 360);
        break;
      case 'night':
        tone(220, 0.6, 'sine', 0.2, 165);
        setTimeout(() => tone(165, 0.8, 'sine', 0.18, 110), 250);
        break;
      case 'gameover':
        tone(330, 0.4, 'triangle', 0.25, 330);
        setTimeout(() => tone(262, 0.5, 'triangle', 0.25, 262), 350);
        setTimeout(() => tone(196, 0.9, 'triangle', 0.25, 131), 750);
        break;
      case 'denied':
        tone(160, 0.15, 'square', 0.18, 120);
        break;
      default:
        break;
    }
  };

  return audio;
}
