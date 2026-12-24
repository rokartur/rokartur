const SAMPLES = ["press", "paw", "note"] as const;
type Sample = (typeof SAMPLES)[number];

// Semitones of the five notes in an octave that sound good in any order and on top of each other.
const SCALE = [0, 2, 5, 7, 9];

// This kind of context decodes without a sound device.
const decoder = new OfflineAudioContext(1, 1, 48_000);
const buffers = new Map<Sample, AudioBuffer>();
for (const name of SAMPLES) {
  void fetch(`/sounds/${name}.mp3`)
    .then((response) => response.arrayBuffer())
    .then((data) => decoder.decodeAudioData(data))
    .then((buffer) => buffers.set(name, buffer));
}

// Chrome plays sound in a process of its own, and new AudioContext() blocks the page for 0.3 s while
// that starts. An audio element starts it in the background, long before the first click.
new Audio("/sounds/press.mp3").load();

// Browsers keep audio suspended until the first click, tap or key press. For a finger that is pointerup.
// Captured, so the context is there before the handler of the pressed thing plays its sound.
let context: AudioContext | undefined;
for (const gesture of ["pointerdown", "pointerup", "keydown"]) {
  addEventListener(gesture, wake, true);
}

function wake() {
  context ??= new AudioContext();
  void context.resume();
}

function play(sample: Sample, volume: number, semitones = 0) {
  const buffer = buffers.get(sample);
  if (!context || !buffer) return;
  const rate = 2 ** (semitones / 12);
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  // Higher notes sound louder at the same gain, this keeps the whole scale within 1 dB.
  gain.gain.value = volume / Math.sqrt(rate);
  source.connect(gain).connect(context.destination);
  source.start();
}

export function playPress() {
  play("press", 0.8);
}

// The second paw plays a fourth higher, like the smaller of two bongos.
export function playPaw(paw: number) {
  play("paw", 0.55, paw * 5);
}

// Step 0 is the lowest note, every step is the next note up the scale.
export function playNote(step: number) {
  // Notes started while audio is suspended would all sound at once on resume.
  if (context?.state !== "running") return;
  play("note", 0.2, SCALE[step % 5] + 12 * Math.floor(step / 5));
}
