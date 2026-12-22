"use strict";

(() => {
  const slot = document.querySelector('[data-model-slot="bowl"]');
  if (!slot || !window.JiangchengGL) return;

  const tau = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const noodleColors = [0xe7b772, 0xd3a360, 0xf5cb87, 0xc69352, 0xe6b16a, 0xf0c17d];

  function circle(radius, height, angle) {
    return [Math.cos(angle) * radius, height, Math.sin(angle) * radius];
  }

  function porcelain(builder) {
    // One continuous profile forms the foot, curved wall, rolled rim and glazed interior.
    builder.lathe([
      [0, .052], [.48, .052], [.515, .044], [.526, .02], [.55, .014],
      [.598, .016], [.619, .038], [.622, .095], [.646, .121], [.705, .147],
      [.797, .199], [.888, .266], [.984, .356], [1.065, .461], [1.132, .576],
      [1.179, .697], [1.198, .758], [1.202, .786], [1.193, .808], [1.173, .821],
      [1.152, .817], [1.138, .798], [1.133, .772], [1.12, .708], [1.088, .616],
      [1.023, .507], [.931, .405], [.809, .312], [.673, .247], [.512, .208],
      [.301, .188], [0, .182]
    ], 64, 0xebddc4, true);
  }

  function spline(controls, divisions) {
    const result = [];
    for (let i = 0; i < controls.length - 1; i++) {
      const a = controls[Math.max(0, i - 1)];
      const b = controls[i];
      const c = controls[i + 1];
      const d = controls[Math.min(controls.length - 1, i + 2)];
      for (let j = 0; j < divisions; j++) {
        const t = j / divisions;
        result.push(b.map((v, axis) => {
          const p = a[axis], q = c[axis], r = d[axis];
          return v + .5 * t * (q - p + t * (2 * p - 5 * v + 4 * q - r + t * (3 * (v - q) + r - p)));
        }));
      }
    }
    return [...result, controls.at(-1)];
  }

  function noodleStrand(index) {
    const start = index * goldenAngle;
    const outer = index < 19;
    const inner = index >= 40;
    const phase = index * 1.73;
    const span = Math.PI * (outer ? .65 + .56 * (.5 + .5 * Math.sin(phase)) : 1.34 + .39 * Math.sin(phase));
    const offset = inner ? .21 : outer ? .08 : .13;
    const count = outer ? 12 : 14;
    const controls = Array.from({ length: count }, (_, point) => {
      const t = point / (count - 1);
      const angle = start + t * span + .14 * Math.sin(t * tau * 1.35 + phase);
      const curl = .154 * Math.sin(t * tau * (1.09 + .23 * Math.sin(phase)) + phase)
        + (.043 + .019 * Math.cos(start)) * Math.sin(t * tau * 2.5 - start);
      const radius = (outer ? .861 + .053 * Math.sin(phase * 1.8) : inner ? .49 : .72) - .17 * t + curl;
      const x = Math.cos(angle) * radius + Math.cos(start) * offset;
      const z = Math.sin(angle) * radius + Math.sin(start) * offset;
      const distance = Math.hypot(x, z);
      const buryEnds = .045 * Math.abs(2 * t - 1) ** 6;
      const y = .731 + .245 * (1 - distance ** 2) + (outer ? .035 : inner ? .105 : .066)
        + .031 * Math.cos(start) * Math.sin(t * Math.PI)
        + .039 * Math.sin(t * tau * 1.7 - phase) + .022 * Math.sin(t * tau * 2.8 + start) - buryEnds;
      return [x, y, z];
    });
    return spline(controls, outer ? 2 : 3).map(([x, y, z]) => {
      const distance = Math.hypot(x, z);
      const fit = Math.min(1, 1.04 / (distance || 1));
      return [x * fit, Math.max(.718, y), z * fit];
    });
  }

  function lowerFold(index) {
    const angle = index * goldenAngle;
    const center = circle(.68 + .13 * Math.sin(index * 2.3), 0, angle);
    const controls = Array.from({ length: 11 }, (_, point) => {
      const t = point / 10;
      const turn = angle - 1.5 + t * (4.9 + .6 * Math.sin(index));
      const curl = .23 + .051 * Math.sin(index * 1.3 + t * tau);
      const x = center[0] + Math.cos(turn) * curl;
      const z = center[2] + Math.sin(turn) * curl;
      const y = .725 + .215 * (1 - x * x - z * z) + .025 * Math.sin(t * tau + index);
      return [x, Math.max(.698, y), z];
    });
    return spline(controls, 2);
  }

  function noodleBed(builder) {
    // Dark, irregular support hides gaps under the pile; no high, flat sauce surface.
    const bands = 8;
    const segments = 48;
    const point = (band, segment) => {
      const t = band / bands;
      const angle = tau * (segment % segments) / segments;
      return circle(t * (.969 + .032 * Math.sin(angle * 11)), .894 - .268 * t * t + .025 * t * Math.sin(angle * 13 + band), angle);
    };
    const colors = [0xa37644, 0x956c3e, 0xb28955, 0x8c6137, 0xa67c4c];
    for (let segment = 0; segment < segments; segment++) {
      builder.tri(point(0, 0), point(1, segment + 1), point(1, segment), colors[segment % colors.length]);
      for (let band = 1; band < bands; band++) {
        const pigment = colors[(segment * 3 + band * 7) % colors.length];
        builder.quad(point(band, segment), point(band, segment + 1), point(band + 1, segment + 1), point(band + 1, segment), pigment);
      }
    }
  }

  function scallion(builder, [x, y, z], size, angle, pigment) {
    function edge(side, radius, lift) {
      const a = side * tau / 8;
      return [x + size * radius * Math.cos(a), y + size * (lift + .34 * Math.cos(a - angle)), z + size * radius * Math.sin(a)];
    }
    for (let side = 0; side < 8; side++) {
      const next = side + 1;
      const a = edge(side, 1, .11), b = edge(next, 1, .11);
      const c = edge(side, .94, .67), d = edge(next, .94, .67);
      const e = edge(side, .49, .65), f = edge(next, .49, .65);
      builder.quad(b, a, c, d, pigment);
      builder.quad(d, c, e, f, 0xa7ad4f);
      builder.quad(f, e, edge(side, .51, .14), edge(next, .51, .14), 0x485328);
    }
  }

  function toppings(builder, group) {
    const greens = [0x5e8a2d, 0x84a43f, 0x486d2d];
    const radish = [0xd37929, 0xe58e30, 0xc66d28, 0xee9b43];
    for (let index = group; index < 44; index += 3) {
      const angle = index * goldenAngle;
      const radius = .08 + .40 * Math.sqrt(index / 44);
      const green = index % 5 < 3;
      const position = circle(radius, 1.058 - .14 * radius ** 2 + .023 * Math.sin(index * 2.9), angle);
      position[0] += green ? -.16 : .22;
      position[2] -= .10;
      const size = .025 + .017 * (.5 + .5 * Math.sin(index * 4.07));
      if (green) scallion(builder, position, size, angle, greens[index % greens.length]);
      else builder.box(position, [size * 1.8, size, size * (1.4 + .4 * Math.sin(index))], radish[index % radish.length]);
    }
  }

  function shadow(builder) {
    const bands = 14;
    const segments = 40;
    for (let band = 0; band < bands; band++) {
      const inner = band ? .51 + band * .05 : 0;
      const outer = .51 + (band + 1) * .05;
      const weight = Math.pow(1 - band / (bands - 1), 2.4);
      const color = [236 - 59 * weight, 221 - 61 * weight, 195 - 59 * weight].map(channel => channel / 255);
      for (let segment = 0; segment < segments; segment++) {
        const a = segment * tau / segments;
        const b = (segment + 1) * tau / segments;
        builder.quad(circle(inner, .005, a), circle(inner, .005, b), circle(outer, .005, b), circle(outer, .005, a), color);
      }
    }
  }

  const details = document.querySelector("#recipe-noodles details");
  const button = document.querySelector("[data-mix-bowl]");
  const status = document.querySelector("[data-mix-status]");
  const steps = [...document.querySelectorAll(".bowl-steps li")];
  const duration = 2.35;
  let elapsed = duration;
  let coating = 0;
  let lastStep = -1;
  let initialized = false;

  window.JiangchengGL.mount(slot, api => {
    const orbit = api.orbit({ pitch: 38 * Math.PI / 180, yaw: .28, speed: 0 });
    let startedAt, timer, pulse;
    function step(value) {
      if (value === lastStep) return;
      steps[lastStep]?.removeAttribute("aria-current");
      steps[value]?.setAttribute("aria-current", "step");
      lastStep = value;
    }
    function finish() {
      elapsed = duration;
      coating = 1;
      step(2);
      button.removeAttribute("aria-disabled");
      button.textContent = "再拌一次";
      if (status) status.textContent = "拌匀了，浅色面条已裹上棕金色的芝麻酱。";
      pulse?.dispose();
      pulse = null;
      window.clearTimeout?.(timer);
    }
    function requestMix() {
      if (elapsed < duration) return false;
      coating = 0;
      elapsed = 0;
      startedAt = window.performance?.now();
      step(0);
      button.setAttribute("aria-disabled", "true");
      if (status) status.textContent = "正在从碗底翻拌…";
      button.textContent = "翻拌中";
      api.invalidate();
      if (elapsed < duration) {
        // The clock still runs if GPU frames are slow or the bowl scrolls off screen.
        pulse = window.JiangchengMotion?.raf("bowl-mix", () => api.invalidate());
        timer = window.setTimeout?.(() => { finish(); api.invalidate(); }, duration * 1000);
      }
      return true;
    }
    api.signal.addEventListener("abort", () => { if (elapsed < duration) finish(); }, { once: true });
    details?.addEventListener("toggle", () => {
      if (details.open) requestMix();
    }, { signal: api.signal });
    button.addEventListener("click", () => {
      if (!requestMix()) return;
      const bounds = slot.getBoundingClientRect();
      if (bounds.bottom < bounds.height / 3 || bounds.top >= window.innerHeight) {
        slot.scrollIntoView({ block: "center" });
      }
    }, { signal: api.signal });
    if (!initialized && details?.open) requestMix();
    initialized = true;

    const build = fill => {
      const builder = api.builder();
      fill(builder);
      return api.mesh(builder);
    };
    const bowl = build(porcelain);
    const bed = build(noodleBed);
    const ground = build(shadow);
    const noodles = Array.from({ length: 6 }, (_, group) => build(builder => {
      for (let index = group; index < 47; index += 6) {
        builder.tube(noodleStrand(index), .021 + .0046 * Math.cos(index * 2.4), 8, noodleColors[index % noodleColors.length], true);
      }
      for (let index = group; index < 15; index += 6) {
        builder.tube(lowerFold(index), .0185 + .0025 * Math.sin(index), 7, noodleColors[(index + 2) % noodleColors.length], true);
      }
    }));
    const garnish = Array.from({ length: 3 }, (_, group) => build(builder => toppings(builder, group)));

    return frame => {
      const target = [0, .50, 0];
      frame.clear(0xecddc3);
      frame.camera(orbit.eye(frame, Math.max(4.02, 5.70 / frame.aspect), target), target, 31);
      frame.draw(ground, { position: [.086, 0, -.028], glow: .25 });
      frame.draw(bowl, { ceramic: true, shine: .37 });

      if (elapsed < duration) {
        const wallTime = startedAt === undefined ? 0 : (window.performance.now() - startedAt) / 1000;
        elapsed = frame.reduced ? duration : Math.min(Math.max(elapsed + frame.delta, wallTime), duration);
        const progress = elapsed / duration;
        coating = progress * progress * (3 - 2 * progress);
        step(progress < .19 ? 0 : progress < .76 ? 1 : 2);
        if (elapsed === duration) finish();
      }

      const progress = elapsed / duration;
      const envelope = progress < 1 ? Math.sin(progress * Math.PI) : 0;
      frame.draw(bed);
      noodles.forEach((mesh, index) => {
        const phase = progress * tau * 1.15 + index * tau / 6;
        const turn = (index % 2 ? -.52 : .61) * (envelope + coating * .19);
        frame.draw(mesh, {
          position: [0, envelope * (.058 + .055 * Math.sin(phase)), 0],
          rotation: [envelope * .058 * Math.cos(phase), turn, envelope * .045 * Math.sin(phase)],
          coating, shine: .21 + coating * .14
        });
      });
      garnish.forEach((mesh, index) => {
        const phase = progress * tau + index * tau / 3;
        frame.draw(mesh, {
          position: [0, envelope * (.072 + .042 * Math.cos(phase)), 0],
          rotation: [0, envelope * (.31 + .21 * Math.sin(phase)) + coating * (.12 + index * .06), 0],
          shine: .10
        });
      });
    };
  }, { label: "热干面程序化示意，可拖动或按方向键旋转", interactive: true, animated: false });
})();
