// Zwei leise Töne, die gegeneinander schweben. Je näher die Hälften, desto langsamer die Schwebung.
// Im Einklang verschmelzen sie und eine Quinte kommt dazu. Startet nur auf Klick.
const tone = { base: 174.6, ctx: null, gain: null, o2: null, fifthGain: null, on: false, sep: 1 };

function toggleTone() {
  if (!tone.ctx) {
    const ctx = (tone.ctx = new AudioContext());
    tone.gain = ctx.createGain();
    tone.gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(tone.gain).connect(ctx.destination);
    const osc = (f, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    osc(tone.base).connect(filter);
    tone.o2 = osc(tone.base * (1 + 0.035 * tone.sep), 'triangle');
    tone.o2.connect(filter);
    tone.fifthGain = ctx.createGain();
    tone.fifthGain.gain.value = 0;
    osc(tone.base * 1.5).connect(tone.fifthGain).connect(filter);
  }
  tone.on = !tone.on;
  if (tone.on) tone.ctx.resume();
  tone.gain.gain.setTargetAtTime(tone.on ? 0.06 : 0, tone.ctx.currentTime, 0.5);
  tune(tone.sep);
  return tone.on;
}

function tune(sep) {
  tone.sep = sep;
  if (!tone.ctx) return;
  tone.o2.frequency.setTargetAtTime(tone.base * (1 + 0.035 * sep), tone.ctx.currentTime, 1.5);
  tone.fifthGain.gain.setTargetAtTime(sep < 0.02 ? 0.35 : 0, tone.ctx.currentTime, 1.2);
}
