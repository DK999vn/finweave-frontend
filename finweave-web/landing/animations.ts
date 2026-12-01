// FR-LAND-03: hiệu ứng cuộn GSAP + ScrollTrigger; bản nhẹ cho giảm chuyển động, máy yếu, tiết kiệm dữ liệu, mạng chậm.
// Cảnh đầu trang theo storyboard "Chuyển cảnh giữa Section 1 và Section 2" (finweave/Tải nguyên ảnh UXUI/Landing page):
// cảnh được ghim, trời trôi lên hết khỏi khung (máy quay hạ xuống mặt đất), Thần tài cưỡi heo đất rơi qua mây
// (khung 1–9), tiếp đất choáng (10), đứng dậy (11), rồi nhìn quanh và cười (ảnh động Section 2) kèm các thẻ nổi quanh.
// Tiêu đề chính ghim bên trái suốt cảnh và luôn hiện ngay từ HTML (không làm muộn LCP).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const FRAME_PATHS = Array.from({ length: 11 }, (_, i) => `/landing/frames/f${String(i + 1).padStart(2, '0')}.webp`);

// Mốc trên dòng thời gian của cảnh (0 → 1 theo quãng cuộn khi ghim).
const FALL_END = 0.68; // hết khung 9: chạm đất
const DIZZY_END = 0.8; // khung 10: choáng
const IDLE_AT = 0.88; // chuyển sang ảnh động Section 2
const CHIPS_AT = 0.9;

export function detectLiteMode(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 3) return true;
  if (nav.connection?.saveData) return true;
  if (nav.connection?.effectiveType && /^(slow-2g|2g|3g)$/i.test(nav.connection.effectiveType)) return true;
  return false;
}

function preload(srcs: string[]): void {
  srcs.forEach((src) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  });
}

/** Gọi `onChange(visible)` khi phần tử vào/ra màn hình hoặc tab bị ẩn (hiệu ứng lặp phải dừng khi không ai xem). */
function watchVisibility(el: Element, onChange: (visible: boolean) => void, threshold = 0.05): void {
  let inView = false;
  const sync = () => onChange(inView && !document.hidden);
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = Boolean(entries[0]?.isIntersecting);
      sync();
    }, { threshold }).observe(el);
  } else {
    inView = true;
    sync();
  }
}

function initChrome(isLite: boolean): void {
  const nav = document.getElementById('fw-nav');
  const hint = document.getElementById('scroll-hint');
  const bar = document.getElementById('mobile-cta-bar');
  const after = document.getElementById('van-de');
  const footer = document.querySelector('.fw-footer');
  const sync = () => {
    const y = window.scrollY || 0;
    nav?.classList.toggle('is-scrolled', y > 40);
    hint?.classList.toggle('is-hidden', y > 40);
    if (bar && after) {
      const pastHero = after.getBoundingClientRect().top < window.innerHeight * 0.6;
      const atFooter = footer ? footer.getBoundingClientRect().top < window.innerHeight - 40 : false;
      bar.classList.toggle('is-visible', (isLite && y > 40) || (pastHero && !atFooter));
    }
  };
  sync();
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync, { passive: true });
}

function initIdleMascot(isLite: boolean): { setActive: (active: boolean) => void } {
  const idle = document.getElementById('s2-mascot') as HTMLImageElement | null;
  const anim = idle?.dataset.anim;
  const still = idle?.dataset.still;
  if (!idle || !anim || !still || isLite) return { setActive: () => {} };
  let active = false;
  let visible = true;
  const sync = () => {
    const target = active && visible ? anim : still;
    if (!idle.src.endsWith(target)) idle.src = target;
  };
  watchVisibility(idle, (v) => { visible = v; sync(); });
  return { setActive: (a) => { if (a !== active) { active = a; sync(); } } };
}

function initLoops(isLite: boolean): void {
  const marquee = document.getElementById('prompt-marquee');
  if (marquee && !isLite) {
    let touch = false;
    let visible = false;
    const sync = () => marquee.classList.toggle('is-paused', touch || !visible);
    marquee.addEventListener('pointerdown', () => { touch = true; sync(); });
    marquee.addEventListener('pointerup', () => { touch = false; sync(); });
    marquee.addEventListener('pointercancel', () => { touch = false; sync(); });
    watchVisibility(marquee, (v) => { visible = v; sync(); });
  }
  const band = document.querySelector('.fw-art-band');
  if (band && !isLite) watchVisibility(band, (v) => band.classList.toggle('is-paused', !v));
}

function initHeroScene(idle: { setActive: (active: boolean) => void }): void {
  const scene = document.getElementById('hero-scene');
  const sky = document.getElementById('sky-img');
  const ground = document.getElementById('hero-ground');
  const wrap = document.getElementById('fall-wrap');
  const sprite = document.getElementById('fall-sprite') as HTMLImageElement | null;
  const idleImg = document.getElementById('s2-mascot');
  const chips = gsap.utils.toArray<HTMLElement>('#hero-chips .fw-chip');
  if (!scene || !sky || !wrap || !sprite || !idleImg) return;

  gsap.set(chips, { autoAlpha: 0, scale: 0.7, y: 16 });
  let frame = 0;
  const setFrame = (p: number) => {
    const next = p < FALL_END ? Math.min(8, Math.floor((p / FALL_END) * 9)) : p < DIZZY_END ? 9 : 10;
    if (next !== frame) {
      frame = next;
      sprite.src = FRAME_PATHS[next]!;
    }
    sprite.classList.toggle('is-bobbing', p < 0.02);
    idle.setActive(p >= IDLE_AT);
  };
  sprite.classList.add('is-bobbing');

  const mm = gsap.matchMedia();
  mm.add({ desktop: '(min-width: 900px)', mobile: '(max-width: 899px)' }, (ctx) => {
    const desktop = Boolean(ctx.conditions?.desktop);
    // Đường rơi theo storyboard: lệch phải và xuống dưới, nhỏ dần khi tới gần mặt đất.
    const fallY = () => window.innerHeight * (desktop ? 0.06 : 0.04);
    const fallX = () => window.innerWidth * (desktop ? 0.03 : 0);
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: scene,
        start: 'top top',
        end: desktop ? '+=230%' : '+=170%',
        scrub: 0.6,
        pin: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => setFrame(self.progress),
      },
    });
    tl.to(sky, { yPercent: -100, duration: 0.74 }, 0)
      .to(ground, { opacity: 1, duration: 0.2 }, 0.56)
      .to(wrap, { y: fallY, x: fallX, scale: 0.86, duration: FALL_END }, 0)
      // Tiếp đất: hạ thêm một nhịp rồi nảy nhẹ.
      .to(wrap, { y: () => fallY() + window.innerHeight * 0.025, scale: 0.9, duration: 0.05, ease: 'power2.in' }, FALL_END)
      .to(wrap, { y: () => fallY() - window.innerHeight * 0.01, duration: 0.05, ease: 'power2.out' }, FALL_END + 0.05)
      .to(wrap, { y: fallY, duration: 0.04 }, FALL_END + 0.1)
      .to(sprite, { opacity: 0, duration: 0.04 }, IDLE_AT)
      .to(idleImg, { opacity: 1, duration: 0.04 }, IDLE_AT)
      .to(chips, { autoAlpha: 1, scale: 1, y: 0, stagger: 0.02, duration: 0.05, ease: 'back.out(1.6)' }, CHIPS_AT)
      .to({}, { duration: 0.04 }, 0.98);
    return () => { gsap.set([sprite, idleImg, wrap, sky, ground], { clearProps: 'all' }); };
  });
}

function initSections(): void {
  // A5: thẻ cách gỡ chuyển từ xám sang màu và nhích 8 px khi vào 30% màn hình, so le 150 ms.
  gsap.utils.toArray<HTMLElement>('[data-pain-pair]').forEach((pair, idx) => {
    ScrollTrigger.create({
      trigger: pair,
      start: 'top 70%',
      once: true,
      onEnter: () => window.setTimeout(() => pair.querySelector('[data-solution]')?.classList.add('is-lit'), idx * 150),
    });
  });

  // A6: thẻ năng lực trượt lên 32 px + hiện dần khi vào 20% màn hình, trễ so le, cuộn ngược thì đảo lại.
  gsap.utils.toArray<HTMLElement>('[data-feat-card]').forEach((card) => {
    gsap.fromTo(card, { opacity: 0.08, y: 32 }, {
      opacity: 1,
      y: 0,
      duration: 0.5,
      delay: Number(card.dataset.delay ?? 0),
      ease: 'power3.out',
      scrollTrigger: { trigger: card, start: 'top 80%', toggleActions: 'play none none reverse' },
    });
  });

  // A9: biểu tượng an toàn được "vẽ" bằng nét SVG, 900 ms, so le 120 ms.
  const shapes = gsap.utils.toArray<SVGGeometryElement>('.fw-draw-svg path, .fw-draw-svg rect, .fw-draw-svg circle');
  const safe = document.getElementById('an-toan');
  if (shapes.length && safe) {
    shapes.forEach((s) => {
      const len = typeof s.getTotalLength === 'function' ? s.getTotalLength() : 64;
      s.style.strokeDasharray = String(len);
      s.style.strokeDashoffset = String(len);
    });
    ScrollTrigger.create({
      trigger: safe,
      start: 'top 70%',
      once: true,
      onEnter: () => gsap.to(shapes, { strokeDashoffset: 0, duration: 0.9, stagger: 0.12, ease: 'power2.out' }),
    });
  }

  // A10: tiêu đề phần kết hiện dần từng từ, 40 ms một từ.
  const endTitle = document.getElementById('end-title');
  const words = (endTitle?.textContent ?? '').trim().split(/\s+/);
  if (endTitle && words.length > 1) {
    endTitle.textContent = '';
    const spans = words.map((w) => {
      const span = document.createElement('span');
      span.className = 'fw-word';
      span.textContent = w;
      endTitle.appendChild(span);
      return span;
    });
    gsap.fromTo(spans, { opacity: 0.15, y: 10 }, {
      opacity: 1,
      y: 0,
      duration: 0.35,
      stagger: 0.04,
      ease: 'power3.out',
      scrollTrigger: { trigger: endTitle, start: 'top 85%', once: true },
    });
  }
}

export function initLandingAnimations(): boolean {
  const root = document.documentElement;
  root.classList.add('fw-js');
  const isLite = detectLiteMode();
  if (isLite) root.classList.add('fw-lite');

  initChrome(isLite);
  initLoops(isLite);
  const idle = initIdleMascot(isLite);

  if (isLite) {
    // Bản nhẹ: không ghim, không đổi khung; giữ cảnh đầu (khung 1) và hiện sẵn mọi thứ.
    document.getElementById('hero-hl')?.classList.add('is-active');
    document.querySelectorAll('[data-solution]').forEach((el) => el.classList.add('is-lit'));
    return true;
  }

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  // A2 + A3: tiêu đề chính hiện sẵn; tiêu đề phụ và nút trượt lên 16 px, so le 80 ms, sau khung vẽ đầu tiên.
  window.requestAnimationFrame(() => {
    preload([...FRAME_PATHS.slice(1), '/landing/than-tai-s2.webp']);
    const enter = document.querySelectorAll<HTMLElement>('[data-hero-enter]');
    gsap.fromTo(enter, { opacity: 0.01, y: 16 }, {
      opacity: 1,
      y: 0,
      duration: 0.5,
      stagger: 0.08,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      onComplete: () => document.getElementById('hero-hl')?.classList.add('is-active'),
    });
  });

  initHeroScene(idle);
  initSections();

  // FR-LAND-03 mục 4: tính lại vị trí sau khi font và ảnh tải xong.
  void document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  return false;
}
