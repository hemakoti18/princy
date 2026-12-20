/* =========================================================
   TE AMO — Interactive Intro, Music, Gallery & Wish Engine
   ========================================================= */

(() => {
  'use strict';

  // ---------------- DOM ----------------
  const body = document.body;
  const introOverlay = document.getElementById('intro-overlay');
  const introVideo = document.getElementById('intro-video');
  const introCinema = document.getElementById('intro-cinema');
  const introScenes = Array.from(document.querySelectorAll('.intro-scene'));
  const progressBar = document.getElementById('intro-progress-bar');
  const skipBtn = document.getElementById('skip-intro-btn');
  const replayBtn = document.getElementById('replay-intro-btn');
  const introSoundBtn = document.getElementById('intro-sound-btn');
  const introSoundLabel = document.getElementById('intro-sound-label');
  const musicToggle = document.getElementById('music-toggle');
  const musicLabel = document.getElementById('music-label');
  const bgAudio = document.getElementById('bg-audio');
  const openSurpriseBtn = document.getElementById('open-surprise-btn');

  // ---------------- Ambient Soft Music (MP3 or Built-in Music Box) ----------------
  let isMusicOn = false;
  let useFileAudio = false;
  let audioCtx = null;
  let melodyTimer = null;
  let noteStep = 0;

  // Check if user dropped in assets/song.mp3
  fetch('assets/song.mp3', { method: 'HEAD' })
    .then((res) => { if (res.ok) useFileAudio = true; })
    .catch(() => { useFileAudio = false; });

  // Gentle romantic music-box arpeggio in C major / A minor / F / G
  const melody = [
    523.25, 659.25, 783.99, 659.25, 1046.5, 987.77, 783.99, 659.25,
    440.00, 523.25, 659.25, 523.25, 880.00, 783.99, 659.25, 523.25,
    349.23, 440.00, 523.25, 659.25, 698.46, 659.25, 523.25, 440.00,
    392.00, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 392.00
  ];

  function playMusicBoxNote(freq) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const oscHarm = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(freq * 2, now);

    const harmGain = audioCtx.createGain();
    harmGain.gain.setValueAtTime(0.08, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    osc.connect(gain);
    oscHarm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + 1.9);
    oscHarm.stop(now + 1.9);
  }

  function startMusic() {
    if (useFileAudio) {
      bgAudio.volume = 0.45;
      bgAudio.play().catch(() => {});
    } else {
      if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (melodyTimer) clearInterval(melodyTimer);
      playMusicBoxNote(melody[noteStep % melody.length]);
      noteStep++;
      melodyTimer = setInterval(() => {
        playMusicBoxNote(melody[noteStep % melody.length]);
        noteStep++;
      }, 620);
    }
    isMusicOn = true;
    syncMusicUI();
  }

  function stopMusic() {
    bgAudio.pause();
    if (melodyTimer) {
      clearInterval(melodyTimer);
      melodyTimer = null;
    }
    isMusicOn = false;
    syncMusicUI();
  }

  function toggleMusic() {
    if (isMusicOn) stopMusic();
    else startMusic();
  }

  function syncMusicUI() {
    musicToggle.classList.toggle('is-playing', isMusicOn);
    musicToggle.setAttribute('aria-pressed', String(isMusicOn));
    musicLabel.textContent = isMusicOn ? 'Pause Song' : 'Play Our Song';
    introSoundLabel.textContent = isMusicOn ? 'Mute Music' : 'Play Music';
  }

  introSoundBtn.addEventListener('click', toggleMusic);
  musicToggle.addEventListener('click', toggleMusic);

  // ---------------- Cinematic Intro Controller ----------------
  let sceneTimer = null;
  let progressInterval = null;
  let introFinished = false;
  const totalDuration = introScenes.reduce(
    (sum, el) => sum + Number(el.dataset.duration || 3200),
    0
  );

  function finishIntro() {
    if (introFinished) return;
    introFinished = true;
    clearTimeout(sceneTimer);
    clearInterval(progressInterval);
    introVideo.pause();
    progressBar.style.width = '100%';
    introOverlay.classList.add('is-leaving');
    body.classList.remove('intro-active');
    revealVisibleElements();
    setTimeout(() => launchConfetti(42), 500);
  }

  function runCinemaSequence() {
    introFinished = false;
    introVideo.classList.remove('is-active');
    introCinema.style.display = 'block';
    introOverlay.classList.remove('is-leaving');
    body.classList.add('intro-active');
    progressBar.style.width = '0%';

    introScenes.forEach((s) => s.classList.remove('is-active', 'is-exiting'));

    const startTime = performance.now();
    progressInterval = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, (elapsed / totalDuration) * 100);
      progressBar.style.width = pct.toFixed(1) + '%';
    }, 100);

    let index = 0;

    function showScene(i) {
      if (introFinished) return;
      if (i >= introScenes.length) {
        finishIntro();
        return;
      }

      if (i > 0) {
        introScenes[i - 1].classList.remove('is-active');
        introScenes[i - 1].classList.add('is-exiting');
      }

      const current = introScenes[i];
      void current.offsetWidth; // reset animations cleanly on replay
      current.classList.remove('is-exiting');
      current.classList.add('is-active');

      const dur = Number(current.dataset.duration || 3200);
      sceneTimer = setTimeout(() => {
        index += 1;
        showScene(index);
      }, dur);
    }

    showScene(0);
  }

  function startIntro() {
    introFinished = false;
    introCinema.style.display = 'none';
    introVideo.classList.add('is-active');
    introOverlay.classList.remove('is-leaving');
    body.classList.add('intro-active');
    progressBar.style.width = '0%';

    introVideo.currentTime = 0;
    introVideo.play().catch(usePhotoFallback);
  }

  function usePhotoFallback() {
    if (!introFinished && introVideo.classList.contains('is-active')) {
      introVideo.pause();
      runCinemaSequence();
    }
  }

  introVideo.addEventListener('timeupdate', () => {
    if (introVideo.duration) {
      progressBar.style.width = ((introVideo.currentTime / introVideo.duration) * 100).toFixed(1) + '%';
    }
  });
  introVideo.addEventListener('ended', finishIntro);
  introVideo.addEventListener('error', usePhotoFallback);
  startIntro();

  skipBtn.addEventListener('click', finishIntro);
  replayBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    startIntro();
  });

  openSurpriseBtn.addEventListener('click', () => {
    setTimeout(() => launchConfetti(55), 350);
  });

  // ---------------- Scroll Reveal ----------------
  const revealEls = Array.from(document.querySelectorAll('.reveal-on-scroll'));
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.14 }
  );
  revealEls.forEach((el) => observer.observe(el));

  function revealVisibleElements() {
    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) el.classList.add('is-visible');
    });
  }

  // ---------------- Polaroid Lightbox ----------------
  const polaroids = Array.from(document.querySelectorAll('.polaroid'));
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');
  const lightboxPrev = document.getElementById('lightbox-prev');
  const lightboxNext = document.getElementById('lightbox-next');
  let activePhotoIdx = 0;

  function openLightbox(idx) {
    activePhotoIdx = (idx + polaroids.length) % polaroids.length;
    const card = polaroids[activePhotoIdx];
    const img = card.querySelector('img');
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightboxCaption.textContent = card.dataset.caption || '';
    lightbox.hidden = false;
  }

  function closeLightbox() {
    lightbox.hidden = true;
  }

  polaroids.forEach((card, i) => {
    card.addEventListener('click', () => openLightbox(i));
  });
  lightboxClose.addEventListener('click', closeLightbox);
  lightboxPrev.addEventListener('click', () => openLightbox(activePhotoIdx - 1));
  lightboxNext.addEventListener('click', () => openLightbox(activePhotoIdx + 1));
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') openLightbox(activePhotoIdx - 1);
    if (e.key === 'ArrowRight') openLightbox(activePhotoIdx + 1);
  });

  // ---------------- Flip Cards ----------------
  document.querySelectorAll('.flip-card').forEach((card) => {
    card.addEventListener('click', () => {
      card.classList.toggle('is-flipped');
    });
  });

  // ---------------- Make a Wish Birthday Cake ----------------
  const cakeStage = document.getElementById('cake-stage');
  const blowBtn = document.getElementById('blow-candles-btn');
  const wishPrompt = document.getElementById('wish-prompt');
  const wishRevealed = document.getElementById('wish-revealed');
  const relightBtn = document.getElementById('relight-btn');

  blowBtn.addEventListener('click', () => {
    cakeStage.classList.add('is-blown');
    blowBtn.hidden = true;
    wishPrompt.hidden = true;
    wishRevealed.hidden = false;
    launchConfetti(140);
  });

  relightBtn.addEventListener('click', () => {
    cakeStage.classList.remove('is-blown');
    blowBtn.hidden = false;
    wishPrompt.hidden = false;
    wishRevealed.hidden = true;
  });

  // ---------------- Ambient Floating Gold Sparkles ----------------
  const sparkleCanvas = document.getElementById('sparkle-canvas');
  const sCtx = sparkleCanvas.getContext('2d');
  const confettiCanvas = document.getElementById('confetti-canvas');
  const cCtx = confettiCanvas.getContext('2d');
  let sParticles = [];

  function resizeCanvases() {
    sparkleCanvas.width = window.innerWidth;
    sparkleCanvas.height = window.innerHeight;
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }

  function initSparkles() {
    sParticles = Array.from({ length: 28 }, () => ({
      x: Math.random() * sparkleCanvas.width,
      y: Math.random() * sparkleCanvas.height,
      r: Math.random() * 2.2 + 0.8,
      vy: -(Math.random() * 0.28 + 0.08),
      vx: (Math.random() - 0.5) * 0.2,
      alpha: Math.random() * 0.4 + 0.12,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function tickSparkles() {
    sCtx.clearRect(0, 0, sparkleCanvas.width, sparkleCanvas.height);
    for (const p of sParticles) {
      p.y += p.vy;
      p.x += p.vx;
      p.phase += 0.02;
      if (p.y < -10) {
        p.y = sparkleCanvas.height + 10;
        p.x = Math.random() * sparkleCanvas.width;
      }
      const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
      sCtx.fillStyle = `rgba(212, 175, 122, ${a.toFixed(3)})`;
      sCtx.beginPath();
      sCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      sCtx.fill();
    }
    requestAnimationFrame(tickSparkles);
  }

  // ---------------- Confetti Engine ----------------
  const confettiColors = ['#C87A88', '#D4AF7A', '#F4C2C2', '#FFF2E6', '#E9B4B8', '#E5C58A'];
  let cPieces = [];
  let cRunning = false;

  function launchConfetti(count = 90) {
    for (let i = 0; i < count; i++) {
      cPieces.push({
        x: Math.random() * confettiCanvas.width,
        y: -20 - Math.random() * 140,
        w: Math.random() * 9 + 5,
        h: Math.random() * 5 + 4,
        color: confettiColors[i % confettiColors.length],
        vy: Math.random() * 3.4 + 2.2,
        vx: (Math.random() - 0.5) * 2.6,
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 8,
        alpha: 1
      });
    }
    if (!cRunning) {
      cRunning = true;
      tickConfetti();
    }
  }

  function tickConfetti() {
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    cPieces = cPieces.filter((p) => p.y < confettiCanvas.height + 40 && p.alpha > 0.04);
    for (const p of cPieces) {
      p.y += p.vy;
      p.x += p.vx + Math.sin(p.y * 0.025) * 0.6;
      p.rot += p.vrot;
      if (p.y > confettiCanvas.height * 0.78) p.alpha -= 0.018;

      cCtx.save();
      cCtx.globalAlpha = Math.max(0, p.alpha);
      cCtx.translate(p.x, p.y);
      cCtx.rotate((p.rot * Math.PI) / 180);
      cCtx.fillStyle = p.color;
      cCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cCtx.restore();
    }
    if (cPieces.length > 0) requestAnimationFrame(tickConfetti);
    else cRunning = false;
  }

  resizeCanvases();
  initSparkles();
  tickSparkles();
  window.addEventListener('resize', resizeCanvases);
})();
