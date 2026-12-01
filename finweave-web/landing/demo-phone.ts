// A7 & A8: Màn hình giả lập thao tác ghi "trưa ăn phở 45k" -> xác nhận -> đếm số lùi 2.859.116 ₫ → 2.814.116 ₫.

const START_VND = 2_859_116;
const END_VND = 2_814_116;
const PHRASE = 'trưa ăn phở 45k';
const fmt = new Intl.NumberFormat('vi-VN');

function formatVnd(n: number): string {
  return `${fmt.format(Math.round(n))}\u00a0₫`;
}

export function initDemoPhone(isLite: boolean): void {
  const phone = document.getElementById('demo-phone');
  const typedEl = document.getElementById('demo-typed');
  const cursorEl = phone?.querySelector<HTMLElement>('.fw-cursor') ?? null;
  const proposalEl = document.getElementById('demo-proposal');
  const confirmEl = document.getElementById('demo-confirm');
  const deltaEl = document.getElementById('demo-delta');
  const numEl = document.getElementById('demo-safe-num');
  const replayBtn = document.getElementById('demo-replay') as HTMLButtonElement | null;
  const stepEls = Array.from(document.querySelectorAll<HTMLElement>('#demo-steps .fw-step'));

  if (!phone || !typedEl || !proposalEl || !confirmEl || !deltaEl || !numEl) return;

  let timers: number[] = [];
  let rafId = 0;
  let hasPlayed = false;
  let liteStep = 3;

  const setActiveStep = (step: number) => {
    stepEls.forEach((el) => {
      el.classList.toggle('is-active', Number(el.dataset.step) === step);
    });
  };

  const clearJobs = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const showFinalState = () => {
    clearJobs();
    typedEl.textContent = PHRASE;
    cursorEl?.classList.remove('is-typing');
    proposalEl.classList.add('is-visible');
    confirmEl.classList.remove('is-pressed');
    confirmEl.classList.add('is-done');
    confirmEl.textContent = 'Đã ghi sổ ✓';
    deltaEl.classList.add('is-visible');
    numEl.textContent = formatVnd(END_VND);
    setActiveStep(3);
  };

  const resetToStart = () => {
    clearJobs();
    typedEl.textContent = '';
    cursorEl?.classList.add('is-typing');
    proposalEl.classList.remove('is-visible');
    confirmEl.classList.remove('is-pressed', 'is-done');
    confirmEl.textContent = 'Xác nhận ghi sổ';
    deltaEl.classList.remove('is-visible');
    numEl.textContent = formatVnd(START_VND);
    setActiveStep(1);
  };

  const animateCountdown = () => {
    const startTime = performance.now();
    const duration = 800;
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const current = START_VND - (START_VND - END_VND) * easeOutCubic(p);
      numEl.textContent = formatVnd(current);
      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        numEl.textContent = formatVnd(END_VND);
        rafId = 0;
      }
    };
    rafId = window.requestAnimationFrame(tick);
  };

  const playSequence = () => {
    resetToStart();
    let idx = 0;
    const typeNext = () => {
      idx += 1;
      typedEl.textContent = PHRASE.slice(0, idx);
      if (idx < PHRASE.length) {
        timers.push(window.setTimeout(typeNext, 40));
      } else {
        cursorEl?.classList.remove('is-typing');
        timers.push(
          window.setTimeout(() => {
            setActiveStep(2);
            proposalEl.classList.add('is-visible');
            timers.push(
              window.setTimeout(() => {
                confirmEl.classList.add('is-pressed');
                timers.push(
                  window.setTimeout(() => {
                    confirmEl.classList.remove('is-pressed');
                    confirmEl.classList.add('is-done');
                    confirmEl.textContent = 'Đã ghi sổ ✓';
                    deltaEl.classList.add('is-visible');
                    setActiveStep(3);
                    animateCountdown();
                  }, 220),
                );
              }, 550),
            );
          }, 250),
        );
      }
    };
    timers.push(window.setTimeout(typeNext, 120));
  };

  const applyLiteStep = (step: number) => {
    liteStep = step;
    if (step === 1) {
      typedEl.textContent = PHRASE;
      proposalEl.classList.remove('is-visible');
      confirmEl.classList.remove('is-done');
      confirmEl.textContent = 'Xác nhận ghi sổ';
      deltaEl.classList.remove('is-visible');
      numEl.textContent = formatVnd(START_VND);
    } else if (step === 2) {
      typedEl.textContent = PHRASE;
      proposalEl.classList.add('is-visible');
      confirmEl.classList.remove('is-done');
      confirmEl.textContent = 'Xác nhận ghi sổ';
      deltaEl.classList.remove('is-visible');
      numEl.textContent = formatVnd(START_VND);
    } else {
      showFinalState();
    }
    setActiveStep(step);
  };

  if (isLite) {
    showFinalState();
    if (replayBtn) {
      replayBtn.textContent = 'Xem từng bước';
      replayBtn.addEventListener('click', () => {
        const next = liteStep >= 3 ? 1 : liteStep + 1;
        applyLiteStep(next);
      });
    }
    return;
  }

  replayBtn?.addEventListener('click', () => {
    hasPlayed = true;
    playSequence();
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !hasPlayed) {
          hasPlayed = true;
          playSequence();
          io.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(phone);
  } else {
    showFinalState();
  }
}
