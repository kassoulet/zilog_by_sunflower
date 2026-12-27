// AudioWorklet processor: runs the ported USM player (bit-exact SB16 mixer of the original) and streams it out.
// It plays whenever the audio context runs, so the music and the context's clock cannot come apart; pause = the context is suspended.
import { UsmPlayer } from './usm.js';
class UsmProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.p = null; this.l = new Float32Array(128); this.r = new Float32Array(128); this.jump = null; this.on = false;
    this.port.onmessage = ({ data }) => {
      if (data.bytes) { this.p = new UsmPlayer(data.bytes, sampleRate); this.p.prepare(); }
      if (data.seek) this.jump = data.seek;
    };
  }
  process(_, outputs) {
    const o = outputs[0]; if (!this.p) return true;
    if (this.jump) {                                 // { t, at }: be at second t when the audio clock is at `at`; the message took some time
      this.p.seekSample(this.jump.t + currentTime - this.jump.at); this.jump = null; this.on = true;
    }
    if (!this.on) return true;
    this.p.renderInto(this.l, this.r, 128); o[0].set(this.l); if (o[1]) o[1].set(this.r);
    return true;
  }
}
registerProcessor('usm', UsmProcessor);
