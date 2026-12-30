/* ==========================================================================
   С Новым, 2027 годом, любимая
   Canvas-сцена: звёзды, снег, две половинки сердца и салют по кнопке.
   ========================================================================== */

(() => {
  "use strict";

  const TAU = Math.PI * 2;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  /* Детерминированный генератор: сцена не «прыгает» при каждом resize */
  const seeded = (seed) => {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  };

  const canvas = document.getElementById("scene");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const hasScene = Boolean(canvas && ctx);

  const progressFill = document.getElementById("progressFill");
  const finalSection = document.getElementById("final");

  const postcard = document.getElementById("postcard");
  const postcardCover = document.getElementById("postcardCover");
  const postcardBody = document.getElementById("postcardBody");
  const postcardKey = document.getElementById("postcardKey");
  const postcardKeyLabel = document.getElementById("postcardKeyLabel");
  const postcardLock = document.getElementById("postcardLock");
  const postcardAgain = document.getElementById("postcardAgain");
  const postcardStatus = document.getElementById("postcardStatus");

  /* Искры по случаю открытия открытки запускает canvas-сцена, если она доступна */
  let celebrateAt = null;

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduceMotion = motionQuery.matches;
  const handleMotionChange = (event) => {
    reduceMotion = event.matches;
  };
  if (typeof motionQuery.addEventListener === "function") {
    motionQuery.addEventListener("change", handleMotionChange);
  } else if (typeof motionQuery.addListener === "function") {
    motionQuery.addListener(handleMotionChange);
  }

  /* ------------------------------------------------------------------------
     Появление блоков при прокрутке
     ------------------------------------------------------------------------ */

  const revealElements = Array.from(document.querySelectorAll(".reveal"));

  if (revealElements.length) {
    document.documentElement.classList.add("js");

    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealElements.forEach((element) => element.classList.add("is-visible"));
    } else {
      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.14, rootMargin: "0px 0px -7% 0px" }
      );
      revealElements.forEach((element) => revealObserver.observe(element));
    }
  }

  /* ------------------------------------------------------------------------
     Прогресс прокрутки и прогресс сердца
     ------------------------------------------------------------------------ */

  let targetP = 0;
  let currentP = 0;

  function updateScroll() {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const viewportHeight = window.innerHeight;
    const doc = document.documentElement;

    if (finalSection) {
      const finalTop = finalSection.getBoundingClientRect().top + scrollY;
      const heartFinishLine = Math.max(1, finalTop - viewportHeight * 0.08);
      targetP = clamp(scrollY / heartFinishLine, 0, 1);
    }

    if (progressFill) {
      const maxScroll = Math.max(1, doc.scrollHeight - viewportHeight);
      progressFill.style.transform = `scaleX(${clamp(scrollY / maxScroll, 0, 1)})`;
    }

    if (reduceMotion && hasScene) {
      currentP = targetP;
    }
  }

  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("resize", updateScroll);
  window.addEventListener("load", updateScroll);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateScroll).catch(() => {});
  }

  /* ------------------------------------------------------------------------
     Canvas: сердце, звёзды, снег и салют
     ------------------------------------------------------------------------ */

  if (hasScene) {
    let W = 0;
    let H = 0;
    let DPR = 1;

    let stars = [];
    let snow = [];
    let bursts = [];
    let shockwaves = [];
    let burstBoost = 0;
    let joinFlash = 0;
    let joinedLatch = false;

    const heart = {
      cx: 0,
      cy: 0,
      k: 20,
      halfW: 320,
      sep: 90,
      tilt: 0.2,
      drop: 12,
      depth: 30,
      focal: 1400,
      segments: 72,
      fillGrad: null,
      sheenGrad: null,
      glowGrad: null,
      coreGrad: null,
      particles: { left: [] , right: [] },
      bridge: [],
    };

    const PIVOT = 2.5;

    /* Точка на параметрической кривой сердца в локальных координатах (центр — в начале координат) */
    function heartLocal(t, k) {
      const x = 16 * Math.pow(Math.sin(t), 3);
      const yUp =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);
      return { x: x * k, y: (-yUp - PIVOT) * k };
    }

    /* Перспективная проекция точки, повёрнутой вокруг осей Y и X */
    function projectPoint(x, y, z, rotY, rotX, cx, cy, sMul) {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y1 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const persp = heart.focal / (heart.focal + z2);

      return {
        x: cx + x1 * persp * sMul,
        y: cy + y1 * persp * sMul,
        z: z2,
      };
    }

    /* t от 0 до π — правая половина, от π до 2π — левая */
    const SIDES = {
      left: [Math.PI, Math.PI * 2],
      right: [0, Math.PI],
      full: [0, Math.PI * 2],
    };

    /* Контур части сердца, спроецированный на экран (строится в текущем пути ctx) */
    function traceShape(key, rotY, rotX, z, cx, cy, sMul) {
      const range = SIDES[key];
      const k = heart.k;
      const n = key === "full" ? heart.segments * 2 : heart.segments;

      for (let i = 0; i <= n; i += 1) {
        const t = lerp(range[0], range[1], i / n);
        const point = heartLocal(t, k);
        const p = projectPoint(point.x, point.y, z, rotY, rotX, cx, cy, sMul);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }

      ctx.closePath();
    }

    function computeHeart() {
      const compact = W < 1100;
      let cx;
      let cy;
      let halfW;

      if (compact) {
        cx = W * 0.5;
        cy = H * (W < 640 ? 0.69 : 0.58);
        halfW = Math.max(96, Math.min(W * 0.32, H * 0.235));
      } else {
        cx = W * 0.72;
        cy = H * 0.5;
        halfW = Math.min(W * 0.2, H * 0.34);
      }

      const k = halfW / 16;

      heart.cx = cx;
      heart.cy = cy;
      heart.k = k;
      heart.halfW = halfW;
      heart.sep = halfW * (compact ? 0.34 : 0.32);
      heart.tilt = compact ? 0.2 : 0.17;
      heart.drop = halfW * 0.045;
      heart.depth = halfW * 0.16;
      heart.focal = Math.max(900, halfW * 5.2);

      /* Заливка и контуры: роза → золото → тёплый крем (свет фиксирован в экранных координатах) */
      const fillGrad = ctx.createLinearGradient(
        cx - halfW,
        cy - halfW * 0.75,
        cx + halfW,
        cy + halfW * 0.95
      );
      fillGrad.addColorStop(0, "rgba(255, 128, 178, 0.92)");
      fillGrad.addColorStop(0.42, "rgba(238, 98, 126, 0.86)");
      fillGrad.addColorStop(0.78, "rgba(250, 140, 118, 0.9)");
      fillGrad.addColorStop(1, "rgba(255, 196, 128, 0.94)");
      heart.fillGrad = fillGrad;

      const sheenGrad = ctx.createLinearGradient(
        cx - halfW * 0.62,
        cy - halfW * 0.95,
        cx + halfW * 0.32,
        cy + halfW * 0.25
      );
      sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.5)");
      sheenGrad.addColorStop(0.32, "rgba(255, 241, 230, 0.13)");
      sheenGrad.addColorStop(1, "rgba(255, 241, 230, 0)");
      heart.sheenGrad = sheenGrad;

      const glowGrad = ctx.createLinearGradient(
        cx - halfW,
        cy - halfW * 0.8,
        cx + halfW,
        cy + halfW * 0.9
      );
      glowGrad.addColorStop(0, "rgba(255, 146, 178, 0.95)");
      glowGrad.addColorStop(0.48, "rgba(255, 205, 158, 0.93)");
      glowGrad.addColorStop(1, "rgba(255, 239, 210, 0.9)");
      heart.glowGrad = glowGrad;

      const coreGrad = ctx.createLinearGradient(
        cx - halfW,
        cy - halfW * 0.8,
        cx + halfW,
        cy + halfW * 0.9
      );
      coreGrad.addColorStop(0, "rgba(255, 224, 226, 0.96)");
      coreGrad.addColorStop(0.5, "rgba(255, 241, 222, 0.98)");
      coreGrad.addColorStop(1, "rgba(255, 249, 234, 0.94)");
      heart.coreGrad = coreGrad;

      /* Частицы, привязанные к каждой половинке */
      const palette = [
        "rgba(255, 214, 150, ",
        "rgba(255, 154, 178, ",
        "rgba(255, 242, 220, ",
      ];
      const rnd = seeded(2027);
      heart.particles = { left: [], right: [] };

      for (let i = 0; i < 78; i += 1) {
        const t = rnd() * TAU;
        const point = heartLocal(t, k);
        const onCurve = rnd() < 0.62;
        const radial = onCurve ? 1 + (rnd() - 0.45) * 0.16 : 0.24 + rnd() * 0.64;
        const x = point.x * radial;
        const y = point.y * radial;
        const side = x < 0 ? "left" : "right";

        heart.particles[side].push({
          x,
          y,
          size: 0.8 + rnd() * 1.5,
          phase: rnd() * TAU,
          speed: 0.8 + rnd() * 1.4,
          alpha: 0.35 + rnd() * 0.5,
          color: palette[Math.floor(rnd() * palette.length)],
          wobble: 0.4 + rnd() * 1.2,
        });
      }

      /* Искры, которые вспыхивают на линии соединения половинок */
      const bridgeRnd = seeded(777);
      heart.bridge = [];
      for (let i = 0; i < 20; i += 1) {
        heart.bridge.push({
          u: bridgeRnd() * 2 - 1,
          v: 0.1 + bridgeRnd() * 0.82,
          phase: bridgeRnd() * TAU,
          speed: 0.7 + bridgeRnd() * 1.1,
          size: 1 + bridgeRnd() * 2.1,
          color: palette[Math.floor(bridgeRnd() * palette.length)],
          big: bridgeRnd() < 0.3,
        });
      }
    }

    function makeStars() {
      stars = [];
      const count = clamp(Math.round((W * H) / 26000), 24, 74);
      const rnd = seeded(42);
      for (let i = 0; i < count; i += 1) {
        stars.push({
          x: rnd() * W,
          y: rnd() * H,
          r: 0.5 + rnd() * 1.15,
          alpha: 0.16 + rnd() * 0.46,
          phase: rnd() * TAU,
          speed: 0.5 + rnd() * 1.5,
          warm: rnd() < 0.55,
        });
      }
    }

    function makeSnow() {
      snow = [];
      const count = clamp(Math.round((W * H) / 15000), 40, 125);
      const rnd = seeded(1337);
      for (let i = 0; i < count; i += 1) {
        snow.push({
          x: rnd() * W,
          y: rnd() * H,
          r: 0.6 + rnd() * 1.9,
          vy: 12 + rnd() * 24,
          drift: 8 + rnd() * 22,
          phase: rnd() * TAU,
          sway: 0.4 + rnd() * 0.9,
          alpha: 0.16 + rnd() * 0.46,
        });
      }
    }

    function resizeScene() {
      W = window.innerWidth;
      H = window.innerHeight;
      DPR = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

      computeHeart();
      makeStars();
      makeSnow();
      updateScroll();
    }

    /* ----------------------------------------------------------------------
       Отрисовка
       ---------------------------------------------------------------------- */

    function drawStars(time) {
      for (let i = 0; i < stars.length; i += 1) {
        const star = stars[i];
        const alpha = star.alpha * (0.55 + 0.45 * Math.sin(time * star.speed + star.phase));
        if (alpha <= 0.01) continue;
        ctx.fillStyle = star.warm
          ? `rgba(255, 222, 178, ${alpha})`
          : `rgba(212, 226, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawSnow(time, dtSeconds) {
      const motion = reduceMotion ? 0.06 : 1;

      for (let i = 0; i < snow.length; i += 1) {
        const flake = snow[i];
        flake.y += flake.vy * dtSeconds * motion;
        flake.x +=
          (Math.sin(time * flake.sway + flake.phase) * flake.drift + 4) * dtSeconds * motion;

        if (flake.y > H + 8) {
          flake.y = -8;
          flake.x = Math.random() * W;
        }
        if (flake.x > W + 8) flake.x = -8;
        if (flake.x < -8) flake.x = W + 8;

        const alpha = flake.alpha * (0.76 + 0.24 * Math.sin(time * 1.25 + flake.phase));
        ctx.fillStyle = `rgba(255, 243, 230, ${alpha})`;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawBridge(p, time) {
      const q = clamp((p - 0.42) / 0.54, 0, 1);
      if (q <= 0.001 || q >= 0.999) return;

      const fade = Math.pow(Math.sin(Math.PI * q), 0.8);
      const spread = heart.halfW * 0.2 * (1 - q) + 3;
      const k = heart.k;
      const wobble = reduceMotion ? 0 : 1;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < heart.bridge.length; i += 1) {
        const spark = heart.bridge[i];
        const twinkle = 0.5 + 0.5 * Math.sin(time * spark.speed * 2.3 + spark.phase);
        const x =
          heart.cx +
          spark.u * spread +
          Math.sin(time * 1.1 + spark.phase) * 4 * (1 - q) * wobble;
        const y =
          heart.cy +
          lerp(-7.5 * k, 14.5 * k, spark.v) +
          Math.cos(time * 0.9 + spark.phase) * 3 * (1 - q) * wobble;
        const alpha = fade * (0.25 + 0.75 * twinkle) * (0.6 + 0.4 * (1 - q));
        const radius = spark.size * (0.7 + 0.4 * twinkle);

        ctx.fillStyle = `${spark.color}${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();

        if (spark.big) {
          const ray = radius * 3.2;
          ctx.strokeStyle = `${spark.color}${alpha * 0.75})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - ray, y);
          ctx.lineTo(x + ray, y);
          ctx.moveTo(x, y - ray);
          ctx.lineTo(x, y + ray);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    const SLAB_STEPS = 8;

    /* Объёмное сердце: боковая грань из слоёв + лицевая грань с бликом */
    function drawSolid(key, rotY, rotX, cx, cy, sMul, alpha, beat, time) {
      if (alpha <= 0.002) return;

      const k = heart.k;
      const depth = heart.depth;
      const wobble = reduceMotion ? 0 : 1;
      const isFull = key === "full";

      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      /* Боковая грань: от дальнего слоя к лицевому */
      for (let i = SLAB_STEPS; i >= 1; i -= 1) {
        const f = i / SLAB_STEPS;
        const r = Math.round(lerp(232, 116, f));
        const g = Math.round(lerp(104, 32, f));
        const b = Math.round(lerp(132, 64, f));
        ctx.beginPath();
        traceShape(key, rotY, rotX, -depth * f, cx, cy, sMul);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * lerp(0.82, 0.6, f)})`;
        ctx.fill();
      }

      /* Лицевая грань */
      ctx.beginPath();
      traceShape(key, rotY, rotX, 0, cx, cy, sMul);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = heart.fillGrad;
      ctx.fill();

      /* Стеклянный блик */
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = alpha * (0.62 + 0.2 * joinFlash);
      ctx.fillStyle = heart.sheenGrad;
      ctx.fill();
      ctx.restore();

      /* Мягкое свечение и тонкий яркий контур */
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = alpha * (0.42 + 0.22 * beat + 0.3 * burstBoost + 0.35 * joinFlash);
      ctx.strokeStyle = heart.glowGrad;
      ctx.lineWidth = Math.max(5, k * 0.34);
      ctx.shadowColor = "rgba(255, 118, 155, 0.9)";
      ctx.shadowBlur = 30 + 16 * beat + 26 * burstBoost + 26 * joinFlash;
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = heart.coreGrad;
      ctx.lineWidth = clamp(k * 0.085, 1.3, 2.7);
      ctx.shadowColor = "rgba(255, 228, 196, 0.95)";
      ctx.shadowBlur = 10 + 6 * beat + 10 * burstBoost + 18 * joinFlash;
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      if (isFull) return;

      /* Искры, летящие вместе с половинкой */
      const particles = heart.particles[key];
      for (let i = 0; i < particles.length; i += 1) {
        const particle = particles[i];
        const twinkle = 0.5 + 0.5 * Math.sin(time * particle.speed * 1.8 + particle.phase);
        const wx = particle.x + Math.sin(time * 0.9 + particle.phase) * particle.wobble * wobble;
        const wy = particle.y + Math.cos(time * 0.75 + particle.phase) * particle.wobble * wobble;
        const pr = projectPoint(wx, wy, 0, rotY, rotX, cx, cy, sMul);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = alpha * particle.alpha * (0.35 + 0.65 * twinkle);
        ctx.fillStyle = `${particle.color}1)`;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, particle.size, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    /* Подпись, которая проявляется, когда сердце собрано */
    function drawJoinCaption(p) {
      /* На телефонах сердце живёт за текстом финала — подпись там только мешала бы */
      if (W < 1100) return;

      const a = smoothstep(0.955, 0.99, p);
      if (a <= 0.002) return;

      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 10px Manrope, 'Segoe UI', Arial, sans-serif";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
      ctx.shadowColor = "rgba(255, 180, 130, 0.8)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "rgba(255, 224, 182, 0.96)";
      ctx.fillText("СЕРДЦЕ СОБРАНО", heart.cx, heart.cy + heart.k * 18.2);
      ctx.restore();
    }

    function drawHeart(time, p) {
      const { cx, cy, k, halfW } = heart;
      const pe = clamp(p, 0, 1);
      const e = easeInOutCubic(pe);
      const alpha = 0.7 + 0.3 * easeOutCubic(pe);

      /* Сердце начинает биться, когда уже почти собралось */
      const near = smoothstep(0.72, 1, pe);
      let beat = 0;
      if (near > 0) {
        const phase = time * 2.35;
        const firstBeat = Math.pow(Math.max(0, Math.sin(phase)), 10);
        const secondBeat = Math.pow(Math.max(0, Math.sin(phase - 0.62)), 10);
        beat = (firstBeat + 0.5 * secondBeat) * near;
      }

      const pulse = 1 + beat * 0.034 + burstBoost * 0.06 + joinFlash * 0.055;

      /* Тёплое сияние позади сердца */
      const haloRadius = halfW * (1.55 + 0.1 * pe + 0.06 * beat + 0.1 * burstBoost + 0.14 * joinFlash);
      const haloAlpha = alpha * (0.11 + 0.11 * pe + 0.08 * burstBoost + 0.34 * joinFlash);
      const haloY = cy + k * 3;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const halo = ctx.createRadialGradient(cx, haloY, 0, cx, haloY, haloRadius);
      halo.addColorStop(0, `rgba(255, 112, 150, ${haloAlpha})`);
      halo.addColorStop(0.45, `rgba(255, 152, 124, ${haloAlpha * 0.55})`);
      halo.addColorStop(1, "rgba(255, 152, 124, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, haloY, haloRadius, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* Искры на месте будущего соединения */
      drawBridge(pe, time);

      /* Лёгкое «дыхание» половинок, пока они не встретились */
      const drift = reduceMotion ? 0 : 1;
      const offset =
        (1 - e) * heart.sep + (1 - e) * Math.sin(time * 0.8) * halfW * 0.01 * drift;
      const drop =
        (1 - e) * heart.drop + (1 - e) * Math.cos(time * 0.65) * halfW * 0.008 * drift;

      /* 3D-поворот: половинки раскрыты, как створки, и закрываются навстречу друг другу */
      const openAngle = (1 - e) * 0.94;
      const openTilt = (1 - e) * heart.tilt;
      const swayY = reduceMotion ? 0 : Math.sin(time * 0.56) * 0.2 + Math.sin(time * 0.23) * 0.05;
      const swayX = (reduceMotion ? 0 : Math.cos(time * 0.43) * 0.075) + openTilt;
      const cover = smoothstep(0.9, 0.98, pe);
      const scale = lerp(0.88, 1, e) * pulse;

      if (cover >= 0.999) {
        /* Половинки сомкнулись — рисуем цельное объёмное сердце */
        drawSolid("full", swayY, swayX + beat * 0.018, cx, cy, scale, alpha, beat, time);
      } else {
        drawSolid("left", openAngle + swayY, swayX, cx - offset, cy + drop, scale, alpha, beat, time);
        drawSolid("right", -openAngle + swayY, swayX, cx + offset, cy - drop * 0.4, scale, alpha, beat, time);

        /* Когда половинки почти сомкнулись, перекрываем шов общей заливкой */
        if (cover > 0.001) {
          drawSolid("full", swayY, swayX, cx, cy, scale, alpha * cover, beat, time);
        }
      }

      drawJoinCaption(pe);
    }

    function launchBurst(x, y, count) {
      const colors = [
        "255, 213, 143",
        "255, 154, 176",
        "255, 242, 220",
        "255, 179, 107",
        "255, 124, 160",
      ];

      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * TAU;
        const speed = 1.4 + Math.pow(Math.random(), 0.55) * 11;
        bursts.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          life: 0,
          maxLife: 70 + Math.random() * 70,
          size: 1.1 + Math.random() * 2.6,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: Math.random() < 0.28 ? "spark" : "dot",
          rot: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 0.3,
        });
      }
    }

    function celebrate(x, y) {
      launchBurst(x, y, reduceMotion ? 44 : 104);

      if (reduceMotion) {
        burstBoost = 0.7;
        return;
      }

      burstBoost = 1;
      shockwaves.push({
        x: heart.cx,
        y: heart.cy,
        r: heart.halfW * 0.45,
        maxR: heart.halfW * 2.15,
        life: 0,
        maxLife: 78,
        color: "255, 190, 150",
        width: 2.2,
      });

      window.setTimeout(() => {
        launchBurst(heart.cx, heart.cy, 72);
      }, 230);
    }

    /* Эффект воссоединения: вспышка, три кольца и тройной залп искр */
    function triggerJoin() {
      const { cx, cy, halfW } = heart;
      burstBoost = Math.max(burstBoost, 1);
      joinFlash = 1;

      if (reduceMotion) return;

      launchBurst(cx, cy, Math.round(clamp(halfW * 0.92, 76, 132)));

      const ringColors = ["255, 205, 150", "255, 140, 172", "255, 236, 214"];
      for (let i = 0; i < 3; i += 1) {
        shockwaves.push({
          x: cx,
          y: cy,
          r: halfW * (0.5 + i * 0.12),
          maxR: halfW * (2.05 + i * 0.5),
          life: -i * 10,
          maxLife: 82 + i * 12,
          color: ringColors[i],
          width: 2.6 - i * 0.5,
        });
      }

      window.setTimeout(() => launchBurst(cx, cy - halfW * 0.12, 64), 240);
      window.setTimeout(() => launchBurst(cx, cy, 44), 540);
    }

    function drawBursts(dt) {
      /* Расходящиеся кольца вокруг сердца */
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const wave = shockwaves[i];
        wave.life += dt;
        if (wave.life < 0) continue;

        const t = clamp(wave.life / wave.maxLife, 0, 1);
        const radius = lerp(wave.r, wave.maxR, easeOutCubic(t));
        const alpha = Math.pow(1 - t, 2) * 0.6;
        const rgb = wave.color || "255, 190, 150";

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
        ctx.lineWidth = (wave.width || 2.2) * (1 - t) + 0.5;
        ctx.shadowColor = `rgba(${rgb}, ${alpha * 0.8})`;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, radius, 0, TAU);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255, 124, 160, ${alpha * 0.4})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, radius * 0.86, 0, TAU);
        ctx.stroke();
        ctx.restore();

        if (wave.life >= wave.maxLife) shockwaves.splice(i, 1);
      }

      /* Искры салюта */
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        const particle = bursts[i];
        particle.life += dt;
        const t = particle.life / particle.maxLife;

        if (t >= 1) {
          bursts.splice(i, 1);
          continue;
        }

        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 0.085 * dt;
        const drag = Math.pow(0.992, dt);
        particle.vx *= drag;
        particle.vy *= drag;
        particle.rot += particle.spin * dt;

        const alpha = Math.pow(1 - t, 1.35);
        const size = particle.size * (1 - 0.35 * t);

        if (particle.shape === "spark") {
          const length = size * 3;
          ctx.save();
          ctx.translate(particle.x, particle.y);
          ctx.rotate(particle.rot);
          ctx.fillStyle = `rgba(${particle.color}, ${alpha})`;
          ctx.beginPath();
          for (let point = 0; point < 8; point += 1) {
            const angle = (point / 8) * TAU;
            const radius = point % 2 === 0 ? length : length * 0.32;
            const px = Math.cos(angle) * radius;
            const py = Math.sin(angle) * radius;
            if (point === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = `rgba(${particle.color}, ${alpha})`;
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, size, 0, TAU);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    /* ----------------------------------------------------------------------
       Анимационный цикл
       ---------------------------------------------------------------------- */

    let lastFrame = performance.now();

    function frame(now) {
      const elapsed = Math.min(64, now - lastFrame);
      lastFrame = now;

      const dt = elapsed / 16.6667;
      const seconds = elapsed / 1000;
      const time = now / 1000;

      if (reduceMotion) {
        currentP = targetP;
      } else {
        currentP += (targetP - currentP) * (1 - Math.exp(-elapsed / 150));
      }

      burstBoost *= Math.exp(-elapsed / 650);
      if (burstBoost < 0.002) burstBoost = 0;

      joinFlash *= Math.exp(-elapsed / 300);
      if (joinFlash < 0.003) joinFlash = 0;

      /* Эффект в момент воссоединения половинок */
      if (currentP >= 0.985) {
        if (!joinedLatch) {
          joinedLatch = true;
          triggerJoin();
        }
      } else if (currentP < 0.93) {
        joinedLatch = false;
      }

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);

      drawStars(time);
      drawHeart(time, currentP);
      drawSnow(time, seconds);
      drawBursts(dt);

      window.requestAnimationFrame(frame);
    }

    let resizeQueued = false;
    window.addEventListener("resize", () => {
      if (resizeQueued) return;
      resizeQueued = true;
      window.requestAnimationFrame(() => {
        resizeQueued = false;
        resizeScene();
      });
    });
    window.addEventListener("orientationchange", () => {
      window.setTimeout(resizeScene, 150);
    });

    resizeScene();
    currentP = targetP;
    window.requestAnimationFrame(frame);

    /* Искры в честь открытия открытки */
    celebrateAt = (x, y) => celebrate(x, y);
  }

  /* ------------------------------------------------------------------------
     Открытка: поворот ключа, замок и появление письма
     ------------------------------------------------------------------------ */

  const POSTCARD_KEY = "ny2027-postcard-open";

  function initPostcard() {
    if (!postcard || !postcardCover || !postcardBody || !postcardKey) return;

    let busy = false;
    let timers = [];

    const later = (fn, ms) => {
      timers.push(window.setTimeout(fn, ms));
    };
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const readStored = () => {
      try {
        return window.localStorage.getItem(POSTCARD_KEY) === "1";
      } catch (error) {
        return false;
      }
    };
    const storeOpened = (opened) => {
      try {
        if (opened) window.localStorage.setItem(POSTCARD_KEY, "1");
        else window.localStorage.removeItem(POSTCARD_KEY);
      } catch (error) {
        /* Приватный режим или file:// — просто не запоминаем */
      }
    };

    const setStatus = (text) => {
      if (postcardStatus) postcardStatus.textContent = text;
    };
    const setLabel = (text) => {
      if (postcardKeyLabel) postcardKeyLabel.textContent = text;
    };

    const revealLetterContent = () => {
      postcardBody.querySelectorAll(".reveal").forEach((element) => {
        element.classList.add("is-visible");
      });
    };

    /* Показ письма: скрываем обложку и запускаем появление открытки */
    const showLetter = (instant, moveFocus) => {
      postcardCover.hidden = true;
      postcardBody.hidden = false;
      postcard.classList.remove("is-turning");
      postcard.classList.add("is-open");
      postcard.classList.toggle("is-instant", Boolean(instant));

      postcardKey.disabled = false;
      postcardKey.setAttribute("aria-expanded", "true");
      setLabel("Повернуть ключ");

      postcardBody.classList.remove("is-entering");
      void postcardBody.offsetWidth;
      postcardBody.classList.add("is-entering");
      revealLetterContent();

      if (moveFocus) postcardBody.focus({ preventScroll: true });

      /* Показываем начало открытки сразу под верхней панелью */
      if (!instant) {
        postcardBody.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start",
        });
      }

      storeOpened(true);
      updateScroll();
      later(updateScroll, 950);
    };

    const sparkAtLock = () => {
      if (typeof celebrateAt !== "function") return;
      const rect = (postcardLock || postcardCover).getBoundingClientRect();
      celebrateAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    };

    /* Поворот ключа и открытие */
    if (postcardKey) {
      postcardKey.addEventListener("click", () => {
        if (busy || postcard.classList.contains("is-open")) return;
        busy = true;
        clearTimers();
        postcard.classList.remove("is-instant");
        postcardKey.disabled = true;
        postcard.classList.add("is-turning");
        setLabel("Открываю…");
        setStatus("Ключ поворачивается…");

        if (reduceMotion) {
          postcardCover.classList.add("is-unlocked");
          sparkAtLock();
          showLetter(true, false);
          setStatus("Открытка открыта ✦");
          busy = false;
          return;
        }

        later(() => {
          postcardCover.classList.add("is-unlocked");
          sparkAtLock();
          setStatus("Замок открыт…");
        }, 620);

        later(() => {
          postcardCover.classList.add("is-leaving");
        }, 1080);

        later(() => {
          showLetter(false, true);
          setStatus("Открытка открыта ✦");
          busy = false;
        }, 1480);
      });
    }

    /* Закрыть открытку и повернуть ключ ещё раз */
    if (postcardAgain) {
      postcardAgain.addEventListener("click", () => {
        clearTimers();
        busy = false;
        postcard.classList.remove("is-open", "is-turning", "is-instant");
        postcardCover.hidden = false;
        postcardCover.classList.remove("is-unlocked", "is-leaving");
        postcardBody.hidden = true;
        postcardBody.classList.remove("is-entering");
        postcardKey.disabled = false;
        postcardKey.setAttribute("aria-expanded", "false");
        setLabel("Повернуть ключ");
        setStatus("Открытка снова заперта. Поверни ключ, чтобы открыть её.");
        storeOpened(false);

        const coverReveal = postcardCover.querySelector(".reveal");
        if (coverReveal) coverReveal.classList.add("is-visible");

        updateScroll();
        postcardCover.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "center",
        });
      });
    }

    /* Если открытка уже открывалась — показываем письмо сразу */
    if (readStored()) {
      postcardCover.hidden = true;
      postcardBody.hidden = false;
      postcard.classList.add("is-open", "is-instant");
      postcardKey.setAttribute("aria-expanded", "true");
      postcardBody.classList.add("is-entering");
      revealLetterContent();
    }
  }

  initPostcard();

  /* Первичная синхронизация прогресса */
  updateScroll();
})();
