/**
 * Romantic procedural Web Audio soundtrack:
 *  - Soft felt piano arpeggios & chords
 *  - Warm orchestral string pad swells
 *  - Subtle fairy/sparkle celesta chimes
 * Synchronized to the 4-scene timeline with smooth fade-in and discreet volume control.
 */
export class RomanticAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;
    this.isStarted = false;
    this.isMuted = false;
    this.volume = 0.55;
    this.nextNoteTime = 0;
    this.stepIndex = 0;
    this.lastSparkleTime = 0;

    // Romantic progression: Fmaj7 -> G6 -> Em7 -> Am9 (in Hz)
    this.chords = [
      { bass: 174.61, pad: [261.63, 329.63, 349.23, 440.0], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
      { bass: 196.0, pad: [293.66, 329.63, 392.0, 493.88], arp: [392.0, 493.88, 587.33, 659.25, 587.33, 493.88] },
      { bass: 164.81, pad: [246.94, 293.66, 329.63, 392.0], arp: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0] },
      { bass: 220.0, pad: [261.63, 329.63, 392.0, 493.88], arp: [440.0, 523.25, 659.25, 783.99, 659.25, 523.25] },
    ];
  }

  async tryStart() {
    if (this.isStarted && this.ctx && this.ctx.state === 'running') return true;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this._setupGraph();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (this.ctx.state === 'running') {
        if (!this.isStarted) {
          this.isStarted = true;
          this.nextNoteTime = this.ctx.currentTime + 0.08;
          this.masterGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
          this.masterGain.gain.linearRampToValueAtTime(
            this.isMuted ? 0 : this.volume,
            this.ctx.currentTime + 1.4
          );
        }
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  _setupGraph() {
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;

    // Gentle stereo delay-based ambient hall reverb
    const delayL = this.ctx.createDelay(1.0);
    const delayR = this.ctx.createDelay(1.0);
    delayL.delayTime.value = 0.28;
    delayR.delayTime.value = 0.37;

    const fbL = this.ctx.createGain();
    const fbR = this.ctx.createGain();
    fbL.gain.value = 0.38;
    fbR.gain.value = 0.36;

    const wetFilter = this.ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 1800;

    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.value = 0.78;
    this.wetBus = this.ctx.createGain();
    this.wetBus.gain.value = 0.42;

    this.dryBus.connect(this.masterGain);
    this.wetBus.connect(delayL);
    this.wetBus.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayL.connect(wetFilter);
    delayR.connect(wetFilter);
    wetFilter.connect(this.masterGain);

    this.masterGain.connect(this.ctx.destination);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : this.volume,
        this.ctx.currentTime,
        0.1
      );
    }
    return this.isMuted;
  }

  _playPianoNote(freq, time, duration = 2.2, gainAmt = 0.14) {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + duration);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainAmt, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, time + duration);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.18;

    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(g);
    g.connect(this.dryBus);
    g.connect(this.wetBus);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + duration + 0.05);
    osc2.stop(time + duration + 0.05);
  }

  _playStringPad(freqs, time, duration = 3.4, gainAmt = 0.045) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 920;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainAmt, time + 1.1);
    g.gain.linearRampToValueAtTime(gainAmt * 0.85, time + duration - 0.9);
    g.gain.exponentialRampToValueAtTime(0.0005, time + duration);

    filter.connect(g);
    g.connect(this.dryBus);
    g.connect(this.wetBus);

    for (const f of freqs) {
      for (const detune of [-5, 5]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, time);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + duration + 0.05);
      }
    }
  }

  _playSparkleChime(freq, time) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.045, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 1.35);
    osc.connect(g);
    g.connect(this.wetBus);
    osc.start(time);
    osc.stop(time + 1.4);
  }

  update(sceneTime) {
    if (!this.isStarted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    // Emotional intensity curve: gentle in garden, swells in greeting & portrait
    const intensity =
      sceneTime < 7.8
        ? 0.72
        : sceneTime < 14.0
        ? 0.92
        : sceneTime < 22.0
        ? 1.12
        : 0.88;

    while (this.nextNoteTime < now + 0.25) {
      const chordIdx = Math.floor(this.stepIndex / 6) % this.chords.length;
      const noteInChord = this.stepIndex % 6;
      const chord = this.chords[chordIdx];

      if (noteInChord === 0) {
        this._playPianoNote(chord.bass, this.nextNoteTime, 3.2, 0.14 * intensity);
        this._playStringPad(chord.pad, this.nextNoteTime, 3.3, 0.038 * intensity);
      }

      this._playPianoNote(
        chord.arp[noteInChord],
        this.nextNoteTime,
        2.1,
        0.105 * intensity
      );

      // Subtle fairy chimes during butterfly greeting & portrait
      if (
        ((sceneTime >= 8.5 && sceneTime <= 14.2) || sceneTime >= 17.5) &&
        (noteInChord === 2 || noteInChord === 4) &&
        this.nextNoteTime - this.lastSparkleTime > 0.8
      ) {
        const chimeFreq = chord.arp[noteInChord] * 2;
        this._playSparkleChime(chimeFreq, this.nextNoteTime + 0.05);
        this.lastSparkleTime = this.nextNoteTime;
      }

      this.nextNoteTime += 0.54;
      this.stepIndex++;
    }
  }
}
