// Pastel theme mascot: a brown-and-black tabby riding a hammerhead shark.
// He meows when a planet in the spending orbit is tapped.

(() => {
  // Vector artwork
  const ART = `<svg viewBox="0 -36 120 146" aria-hidden="true">
<path d="M60 78c-3 12-14 22-27 27 10-1 20-1 27-8 7 7 17 7 27 8-13-5-24-15-27-27z" fill="#a58ee6"/><path d="M40 54L13 76c11 1 22-2 31-6zM80 54l27 22c-11 1-22-2-31-6z" fill="#a58ee6"/><path d="M38 34h44c0 22-8 43-22 55-14-12-22-33-22-55z" fill="#b9a4ee"/><rect x="5" y="14" width="110" height="33" rx="16.5" fill="#b9a4ee"/><path d="M46 47h28c-1 14-6 26-14 34-8-8-13-20-14-34z" fill="#eee7ff"/>
<circle cx="20" cy="30" r="6" fill="#4b3f72"/><circle cx="100" cy="30" r="6" fill="#4b3f72"/><circle cx="22" cy="28" r="2" fill="#fff"/><circle cx="102" cy="28" r="2" fill="#fff"/><ellipse cx="34" cy="39" rx="6" ry="3.5" fill="#ff9fc4"/><ellipse cx="86" cy="39" rx="6" ry="3.5" fill="#ff9fc4"/><path d="M50 50q10 9 20 0" fill="none" stroke="#4b3f72" stroke-width="3" stroke-linecap="round"/>
<g class="cat"><path d="M73 14c13 2 15-12 8-16" fill="none" stroke="#9a6a43" stroke-width="6" stroke-linecap="round"/><path d="M83 10l5 3M86 3l6 0M83-3l5-3" stroke="#1f1712" stroke-width="2.5"/>
<ellipse cx="60" cy="9" rx="17" ry="11" fill="#9a6a43"/><path d="M45 4q7 2 8 8M44 11q5 0 7 5M75 4q-7 2-8 8M76 11q-5 0-7 5" fill="none" stroke="#1f1712" stroke-width="2.6" stroke-linecap="round"/>
<path d="M43-13l2-20 14 10zM77-13l-2-20-14 10z" fill="#9a6a43" stroke="#1f1712" stroke-width="1.5" stroke-linejoin="round"/><path d="M47-18v-9l7 5zM73-18v-9l-7 5z" fill="#e9a3a0"/><ellipse cx="60" cy="-11" rx="19" ry="16" fill="#9a6a43"/>
<path d="M52-19l2-7 6 6 6-6 2 7M60-27v4M42-13l8 2M43-7l7 0M78-13l-8 2M77-7l-7 0" fill="none" stroke="#1f1712" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="60" cy="-3" rx="9" ry="6.5" fill="#e8d3b8"/><circle cx="52" cy="-12" r="3.6" fill="#b5d86a"/><circle cx="68" cy="-12" r="3.6" fill="#b5d86a"/><ellipse cx="52" cy="-12" rx="1.4" ry="3" fill="#1f1712"/><ellipse cx="68" cy="-12" rx="1.4" ry="3" fill="#1f1712"/><path d="M57.5-6h5l-2.500 2.500z" fill="#d9777f"/>
<path class="mouth" d="M54-2q3 4 6-1q3 5 6 1" fill="none" stroke="#1f1712" stroke-width="1.3" stroke-linecap="round"/><ellipse class="open" cx="60" cy="0" rx="3.5" ry="4" fill="#7a2f3a"/>
<path d="M47-4l-15-3M47 0l-14 2M73-4l15-3M73 0l14 2" stroke="#4b3f72" stroke-width="1.1" stroke-linecap="round"/><ellipse cx="52" cy="17" rx="6" ry="4" fill="#e8d3b8"/><ellipse cx="68" cy="17" rx="6" ry="4" fill="#e8d3b8"/></g></svg>`;

  document.querySelectorAll('.buddy').forEach((mascot) => {
    mascot.innerHTML = ART + '<span class="bubble" aria-live="polite"></span>';
  });

  let audio;
  let timer;

  // The meow is synthesized, so there is no sound file to download
  function playMeow() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audio = audio || new AudioContext();
    audio.resume();

    const t = audio.currentTime;
    const voice = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const volume = audio.createGain();
    const variation = 1 + (Math.random() - 0.5) * 0.16; // each meow differs slightly

    // Pitch rises then falls
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(520 * variation, t);
    voice.frequency.linearRampToValueAtTime(780 * variation, t + 0.16);
    voice.frequency.exponentialRampToValueAtTime(430 * variation, t + 0.55);

    // A moving band-pass filter gives the "me-ow" vowel
    filter.type = 'bandpass';
    filter.Q.value = 3.5;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(2300, t + 0.17);
    filter.frequency.exponentialRampToValueAtTime(800, t + 0.55);

    // Fade in, hold, fade out
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(0.35, t + 0.08);
    volume.gain.setValueAtTime(0.35, t + 0.28);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);

    voice.connect(filter).connect(volume).connect(audio.destination);
    voice.start(t);
    voice.stop(t + 0.6);
  }

  window.meow = () => {
    if (document.documentElement.dataset.theme !== 'pastel') return;

    const mascot = document.querySelector('#graph .buddy');
    const bubble = mascot.querySelector('.bubble');
    mascot.classList.remove('meowing');
    void mascot.offsetWidth; // forces a reflow so the hop animation restarts
    mascot.classList.add('meowing');
    bubble.textContent = 'Meow!';

    clearTimeout(timer);
    timer = setTimeout(() => {
      mascot.classList.remove('meowing');
      bubble.textContent = '';
    }, 900);

    try {
      playMeow();
    } catch {}
  };
})();
