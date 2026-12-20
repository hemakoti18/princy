/* =========================================================
   TE AMO — Interactive Intro, Music, Gallery & Wish Engine
   ========================================================= */

(() => {
  'use strict';

  // ---------------- DOM ----------------
  const body = document.body;
  const introOverlay = document.getElementById('intro-overlay');
  const introVideo = document.getElementById('intro-video');
  const entranceAudio = document.getElementById('garden-entrance-audio');
  const portraitReveal = document.getElementById('intro-portrait');
  const introGarden = document.getElementById('intro-garden');
  const gardenCamera = introGarden.querySelector('.garden-camera');
  const gardenCharacter = introGarden.querySelector('.garden-character');
  const gardenCheeks = Array.from(introGarden.querySelectorAll('.garden-cheek'));
  const gardenArtwork = document.getElementById('garden-artwork');
  const gardenMotion = window.createGardenMotion?.(document.getElementById('garden-motion'), gardenArtwork, introGarden);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const site = document.getElementById('site');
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
  }

  musicToggle.addEventListener('click', toggleMusic);
  introSoundBtn.addEventListener('click', () => {
    if (entranceAudioBlocked) {
      setIntroMuted(false);
      if (introGarden.classList.contains('is-waiting')) {
        enterGarden();
      } else {
        playEntranceMusic();
      }
      return;
    }
    setIntroMuted(!introVideo.muted);
    if (!introVideo.muted) playEntranceMusic();
  });

  function setIntroMuted(muted) {
    introVideo.muted = muted;
    if (muted) entranceAudio.pause();
    introSoundBtn.setAttribute('aria-pressed', String(muted));
    const label = entranceAudioBlocked ? 'Play Walk Music' : muted ? 'Unmute Intro' : 'Mute Intro';
    introSoundBtn.setAttribute('aria-label', label);
    introSoundLabel.textContent = label;
  }

  // ---------------- Cinematic Intro Controller ----------------
  let sceneTimer = null;
  let progressInterval = null;
  let introFinished = false;
  let gardenTimer;
  let gardenZoom;
  let portraitFrame;
  let introRun = 0;
  let entranceStartedAt = 0;
  let entranceAudioBlocked = false;
  const entranceDuration = 4200;
  // The scored MP4 holds the original first frame until this media time.
  const irisCueSeconds = 1.25;
  const totalDuration = introScenes.reduce(
    (sum, el) => sum + Number(el.dataset.duration || 3200),
    0
  );

  function finishIntro() {
    if (introFinished) return;
    introFinished = true;
    introRun += 1;
    clearTimeout(sceneTimer);
    clearTimeout(gardenTimer);
    clearInterval(progressInterval);
    cancelAnimationFrame(portraitFrame);
    gardenMotion?.stop();
    gardenCheeks.forEach((cheek) => { cheek.disabled = true; });
    entranceAudio.pause();
    introVideo.pause();
    progressBar.style.width = '100%';
    introOverlay.classList.add('is-leaving');
    body.classList.remove('intro-active');
    site.inert = false;
    revealVisibleElements();
    setTimeout(() => launchConfetti(42), 500);
  }

  function runCinemaSequence() {
    introFinished = false;
    cancelAnimationFrame(portraitFrame);
    introVideo.classList.remove('is-active');
    portraitReveal.classList.remove('is-revealing');
    portraitReveal.hidden = true;
    introGarden.hidden = true;
    gardenMotion?.stop();
    introCinema.hidden = false;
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
    introRun += 1;
    introFinished = false;
    clearTimeout(gardenTimer);
    clearTimeout(sceneTimer);
    clearInterval(progressInterval);
    cancelAnimationFrame(portraitFrame);
    gardenZoom?.cancel();
    gardenZoom = null;
    if (isMusicOn) stopMusic();
    introCinema.hidden = true;
    entranceAudio.pause();
    entranceAudioBlocked = false;
    setIntroMuted(introVideo.muted);
    introVideo.pause();
    introVideo.currentTime = 0;
    introVideo.classList.remove('is-active');
    portraitReveal.classList.remove('is-revealing');
    portraitReveal.hidden = true;
    introOverlay.classList.remove('is-leaving');
    body.classList.add('intro-active');
    site.inert = true;
    progressBar.style.width = '0%';

    introGarden.hidden = false;
    introGarden.classList.remove('is-entering', 'is-waiting', 'is-tapped');
    introGarden.classList.add('is-staged');
    gardenCheeks.forEach((cheek) => { cheek.disabled = true; });

    const run = introRun;
    const enterWhenReady = () => {
      if (run === introRun) enterGarden();
    };
    gardenArtwork.decode().then(enterWhenReady, enterWhenReady);
  }

  function playEntranceMusic() {
    if (!introGarden.classList.contains('is-entering') || introVideo.muted || reducedMotion.matches) return;
    const run = introRun;
    entranceAudio.currentTime = (performance.now() - entranceStartedAt) / 1000;
    entranceAudio.play().then(() => {
      if (run !== introRun || !introGarden.classList.contains('is-entering') || introVideo.muted) return;
      const elapsed = (performance.now() - entranceStartedAt) / 1000;
      if (elapsed < entranceDuration / 1000 && Math.abs(entranceAudio.currentTime - elapsed) > .12) {
        entranceAudio.currentTime = elapsed;
      }
      entranceAudioBlocked = false;
      setIntroMuted(false);
    }).catch((error) => {
      if (run !== introRun || introVideo.muted || error.name !== 'NotAllowedError') return;
      if (!introGarden.classList.contains('is-entering') && !introGarden.classList.contains('is-waiting')) return;
      entranceAudioBlocked = true;
      setIntroMuted(false);
    });
  }

  function enterGarden() {
    introGarden.classList.remove('is-staged', 'is-waiting');
    introGarden.classList.add('is-entering');
    gardenCheeks.forEach((cheek) => { cheek.disabled = true; });
    entranceStartedAt = performance.now();
    gardenMotion?.reset();
    playEntranceMusic();
    gardenTimer = setTimeout(() => {
      entranceAudio.pause();
      introGarden.classList.replace('is-entering', 'is-waiting');
      gardenCheeks.forEach((cheek) => { cheek.disabled = false; });
    }, reducedMotion.matches ? 0 : entranceDuration);
  }

  function tapGardenCheek() {
    if (!introGarden.classList.contains('is-waiting')) return;
    introGarden.classList.replace('is-waiting', 'is-tapped');
    gardenCheeks.forEach((cheek) => { cheek.disabled = true; });
    entranceAudio.pause();
    entranceAudioBlocked = false;
    setIntroMuted(introVideo.muted);
    const run = introRun;
    const stage = introGarden.getBoundingClientRect();
    const character = gardenCharacter.getBoundingClientRect();
    // Match the screen-right child pupil to the adult eye in the video's opening frame.
    const pupilX = character.x - stage.x + character.width * .563;
    const pupilY = character.y - stage.y + character.height * .154;
    const ratio = introVideo.videoWidth && introVideo.videoHeight
      ? introVideo.videoWidth / introVideo.videoHeight : 16 / 9;
    const videoWidth = Math.min(stage.width, stage.height * ratio);
    const videoHeight = videoWidth / ratio;
    const eyeX = (stage.width - videoWidth) / 2 + videoWidth * .365;
    const eyeY = (stage.height - videoHeight) / 2 + videoHeight * .583;
    portraitReveal.style.setProperty('--iris-x', `${eyeX}px`);
    portraitReveal.style.setProperty('--iris-y', `${eyeY}px`);
    if (!reducedMotion.matches && gardenCamera.animate) {
      const scale = Math.max(stage.width, stage.height) / (character.width * .105);
      gardenZoom = gardenCamera.animate([
        { transform: 'none', transformOrigin: `${pupilX}px ${pupilY}px`, offset: 0 },
        { transform: 'scale(1.06)', transformOrigin: `${pupilX}px ${pupilY}px`, offset: .33, easing: 'cubic-bezier(.45, 0, .42, 1)' },
        { transform: `translate(${eyeX - pupilX}px, ${eyeY - pupilY}px) scale(${scale})`, transformOrigin: `${pupilX}px ${pupilY}px`, offset: 1 }
      ], { duration: 1700, fill: 'forwards' });
      gardenZoom.pause();
      gardenZoom.currentTime = 0;
    }

    function syncPortrait() {
      if (run !== introRun || !introVideo.classList.contains('is-active') || introGarden.hidden) return;
      const time = introVideo.currentTime;
      if (gardenZoom) gardenZoom.currentTime = Math.min(time * 1000, 1700);
      if (time >= irisCueSeconds && portraitReveal.hidden) {
        portraitReveal.hidden = false;
        // Render the closed iris once before transitioning its radius.
        void portraitReveal.offsetWidth;
        portraitReveal.classList.add('is-revealing');
        gardenTimer = setTimeout(() => {
          introGarden.hidden = true;
          gardenZoom?.cancel();
          gardenMotion?.stop();
        }, reducedMotion.matches ? 330 : 950);
      }
      portraitFrame = requestAnimationFrame(syncPortrait);
    }

    // Start in the tap handler for mobile audio permission. The opening of the
    // media file is silent until the push-in, and the iris follows its clock.
    introVideo.classList.add('is-active');
    introVideo.play().catch((error) => {
      if (run !== introRun) return;
      if (error.name !== 'NotAllowedError') throw error;
      setIntroMuted(true);
      return introVideo.play();
    }).then(syncPortrait).catch(() => {
      if (run === introRun) usePhotoFallback();
    });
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
  gardenCheeks.forEach((cheek) => cheek.addEventListener('click', tapGardenCheek));
  startIntro();

  skipBtn.addEventListener('click', finishIntro);
  replayBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    startIntro();
  });

  // ---------------- Surprise Sudoku ----------------
  const surpriseSection = document.getElementById('surprise');
  const sudokuDialog = document.getElementById('surprise-dialog');
  const sudoku = document.getElementById('surprise-puzzle');
  const sudokuBoard = document.getElementById('sudoku-board');
  const sudokuKeypad = document.getElementById('sudoku-keypad');
  const sudokuFeedback = document.getElementById('sudoku-feedback');
  const letter = document.getElementById('letter');
  const memories = document.getElementById('memories');
  const memoriesLinks = [openSurpriseBtn, document.getElementById('open-memories-btn')];
  const solution = [
    5, 3, 4, 6, 7, 8, 9, 1, 2,
    6, 7, 8, 9, 1, 2, 5, 3, 4,
    9, 1, 2, 5, 3, 4, 6, 7, 8,
    3, 4, 6, 7, 8, 9, 1, 2, 5,
    7, 8, 9, 1, 2, 5, 3, 4, 6,
    1, 2, 5, 3, 4, 6, 7, 8, 9,
    4, 6, 7, 8, 9, 1, 2, 5, 3,
    8, 9, 1, 2, 5, 3, 4, 6, 7,
    2, 5, 3, 4, 6, 7, 8, 9, 1
  ];
  const blanks = new Set([0, 12, 24, 28, 40, 52, 56, 68, 80]);
  const answers = [];
  let selectedCell;

  memoriesLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (!memories.hidden) return;
      event.preventDefault();
      sudokuDialog.showModal();
    });
  });

  document.getElementById('close-sudoku').addEventListener('click', () => sudokuDialog.close());

  solution.forEach((digit, index) => {
    const row = Math.floor(index / 9) + 1;
    const column = index % 9 + 1;
    const editable = blanks.has(index);
    const cell = document.createElement(editable ? 'input' : 'span');
    cell.className = 'sudoku-cell';
    if (editable) {
      cell.inputMode = 'none';
      cell.autocomplete = 'off';
      cell.maxLength = 1;
      cell.setAttribute('aria-label', `Row ${row}, column ${column}`);
      cell.addEventListener('focus', () => {
        selectedCell?.classList.remove('is-selected');
        selectedCell = cell;
        cell.classList.add('is-selected');
      });
      answers.push({ cell, digit });
    } else {
      cell.textContent = digit;
    }
    sudokuBoard.append(cell);
  });

  for (let digit = 1; digit <= 9; digit += 1) {
    const key = document.createElement('button');
    key.type = 'button';
    key.textContent = digit;
    key.addEventListener('click', () => {
      const cell = selectedCell ?? answers[0].cell;
      cell.value = digit;
      cell.dispatchEvent(new Event('input', { bubbles: true }));
      if (sudokuDialog.open) {
        const nextBlank = answers.find(({ cell }) => !cell.value);
        (nextBlank?.cell ?? cell).focus();
      }
    });
    sudokuKeypad.append(key);
  }

  function unlockMemories() {
    surpriseSection.hidden = false;
    letter.hidden = false;
    memories.hidden = false;
    sudokuDialog.close();
    memoriesLinks.forEach((link) => link.removeAttribute('aria-haspopup'));
    history.replaceState(history.state, '', '#memories');
    document.getElementById('memories-title').focus({ preventScroll: true });
    memories.scrollIntoView({ block: 'start' });
    launchConfetti(55);
  }

  sudoku.addEventListener('input', (event) => {
    const cell = event.target;
    cell.value = cell.value.replace(/[^1-9]/g, '').slice(0, 1);
    cell.removeAttribute('aria-invalid');
    sudokuFeedback.textContent = '';
    if (answers.every(({ cell, digit }) => cell.value === String(digit))) unlockMemories();
  });

  sudoku.addEventListener('submit', (event) => {
    event.preventDefault();
    const wrongAnswers = answers.filter(({ cell, digit }) => cell.value !== String(digit));
    if (!wrongAnswers.length) {
      unlockMemories();
      return;
    }
    wrongAnswers.forEach(({ cell }) => cell.setAttribute('aria-invalid', 'true'));
    sudokuFeedback.textContent = 'Check the highlighted squares. Each row needs one of every number from 1 to 9.';
    wrongAnswers[0].cell.focus();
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
