"use strict";

(() => {
  if (new URLSearchParams(window.location.search).get("prototype") !== "3d") return;
  const slot = document.querySelector('[data-model-slot="pass"]');
  const card = slot?.closest("#passport-card");
  if (!card) return;

  const green = 0x193d34;
  const bronze = 0xd7bd85;
  const ivory = 0xf5ecd8;
  const red = 0xa1362d;
  const segments = [
    [0, 1, 1, 1], [1, 1, 1, .5], [1, .5, 1, 0], [0, 0, 1, 0],
    [0, .5, 0, 0], [0, 1, 0, .5], [0, .5, 1, .5]
  ];
  const serialGlyphs = { J: [1, 2, 3, 4], C: [0, 3, 4, 5], "-": [6], 0: [0, 1, 2, 3, 4, 5],
    1: [1, 2], 2: [0, 1, 3, 4, 6], 6: [0, 2, 3, 4, 5, 6] };
  const coverGlyphs = [
    [[0, 1], [.18, 0], [.5, .40], [.82, 0], [1, 1]],
    [[0, 1], [0, .14], [.18, 0], [.82, 0], [1, .14], [1, 1]],
    [[0, 0], [0, 1], [0, .5], [1, .5], [1, 1], [1, 0]],
    [[0, 0], [.5, 1], [1, 0], [.76, .48], [.24, .48]],
    [[0, 0], [0, 1], [1, 0], [1, 1]]
  ];

  function line(builder, face, x1, y1, x2, y2, width, color, depth = .036) {
    builder.beam([face * x1, y1, face * depth], [face * x2, y2, face * depth], width, color);
  }

  function seal(builder, face, x, y, size, depth) {
    builder.box([face * x, y, face * depth], [size, size, .013], red);
    const mark = [
      [-.31, -.27, .31, -.27], [-.24, -.18, .24, -.18],
      [-.18, -.18, -.18, -.04], [.18, -.18, .18, -.04],
      [-.25, -.02, 0, .10], [0, .10, .25, -.02], [-.25, -.02, .25, -.02],
      [-.16, .14, 0, .25], [0, .25, .16, .14], [-.16, .14, .16, .14]
    ];
    for (const [x1, y1, x2, y2] of mark) {
      line(builder, face, x + x1 * size, y + y1 * size, x + x2 * size, y + y2 * size, .03 * size, ivory, depth + .01);
    }
  }

  function serial(builder, face, x, y, unit, color) {
    [..."JC-2026-0001"].forEach((digit, index) => {
      const left = x + index * unit * .92;
      for (const part of serialGlyphs[digit]) {
        const [x1, y1, x2, y2] = segments[part];
        line(builder, face, left + x1 * unit * .52, y + y1 * unit, left + x2 * unit * .52, y + y2 * unit, unit * .085, color, .037);
      }
    });
  }

  function makeCard(api) {
    const shell = api.builder();
    shell.box([0, 0, 0], [3.4, 2.1, .06], 0x928568);
    shell.box([0, 0, .03], [3.375, 2.075, .004], green);
    shell.box([0, 0, -.03], [3.375, 2.075, .004], ivory);
    for (const [inset, width, color] of [[0, .018, bronze], [.065, .009, 0x91a890]]) {
      const x = 1.55 - inset;
      const y = .89 - inset;
      line(shell, 1, -x, -y, x, -y, width, color);
      line(shell, 1, -x, y, x, y, width, color);
      line(shell, 1, -x, -y, -x, y, width, color);
      line(shell, 1, x, -y, x, y, width, color);
    }

    seal(shell, 1, -1, .25, .59, .042);
    coverGlyphs.forEach((points, index) => {
      const left = -.47 + index * .32;
      for (let point = 1; point < points.length; point++) {
        const [x1, y1] = points[point - 1];
        const [x2, y2] = points[point];
        line(shell, 1, left + x1 * .21, .22 + y1 * .28, left + x2 * .21, .22 + y2 * .28, .025, bronze);
      }
    });
    line(shell, 1, -.47, .05, 1.02, .05, .012, 0x91a890);
    serial(shell, 1, -1.30, -.65, .21, ivory);

    shell.box([0, .70, -.035], [3.375, .72, .006], green);
    const skyline = [
      [[.15, .48], [.75, .48], [.69, .55], [.61, .58], [.55, .69], [.48, .73], [.45, .88], [.42, .73], [.35, .69], [.29, .58], [.22, .55], [.15, .48]],
      [[.27, .48], [.27, .41], [.64, .41], [.64, .48]],
      [[.79, .53], [.79, .67], [1.5, .67], [1.5, .53], [.79, .53], [.91, .67], [1.03, .53], [1.15, .67], [1.27, .53], [1.38, .67], [1.5, .53]],
      [[.87, .53], [.87, .41], [1.4, .41], [1.4, .53]]
    ];
    for (const points of skyline) {
      for (let index = 1; index < points.length; index++) {
        line(shell, -1, ...points[index - 1], ...points[index], .012, bronze, .042);
      }
    }
    for (let row = 0; row < 5; row += 1) {
      const offset = -.43 + row * .12;
      for (let i = 0; i < 20; i += 1) {
        const x = -1.46 + i * .142;
        const wave = value => offset + .08 * Math.sin(value * 3.7 + row * .36);
        line(shell, -1, x, wave(x), x + .142, wave(x + .142), .006, 0xded1ac, .035);
      }
    }
    for (let i = 0; i < 18; i += 1) {
      const x = -1.53 + i * .175;
      line(shell, -1, x, -.62, x + .1, -.62, .012, 0x9d8863);
    }
    serial(shell, -1, -1.43, -.86, .13, green);
    return api.mesh(shell);
  }

  window.JiangchengGL?.mount(slot, api => {
    const shell = makeCard(api);
    const stampGeometry = api.builder();
    for (const radius of [.34, .29]) {
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI / 16;
        const b = (i + 1) * Math.PI / 16;
        line(stampGeometry, -1, 1.02 + radius * Math.cos(a), -.1 + radius * Math.sin(a),
          1.02 + radius * Math.cos(b), -.1 + radius * Math.sin(b), .015, red, .042);
      }
    }
    line(stampGeometry, -1, .84, -.12, 1.20, -.12, .025, red, .042);
    line(stampGeometry, -1, .92, -.22, 1.12, -.22, .02, red, .042);
    const stamp = api.mesh(stampGeometry);
    const issued = () => card.classList.contains("is-issued");
    let target = issued() ? 1 : 0;
    let turn = target;
    let startTurn = target;
    let changedAt = -Infinity;
    let tiltX = 0;
    let tiltY = 0;
    let pointerX = 0;
    let pointerY = 0;

    function syncIssued(now) {
      const next = issued() ? 1 : 0;
      if (next === target) return;
      startTurn = turn;
      target = next;
      changedAt = now;
    }

    const observer = new MutationObserver(() => {
      syncIssued(performance.now());
      api.invalidate();
    });
    observer.observe(card, { attributes: true, attributeFilter: ["class"] });
    api.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    slot.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      const bounds = slot.getBoundingClientRect();
      pointerY = ((event.clientX - bounds.left) / bounds.width - .5) * .20;
      pointerX = ((event.clientY - bounds.top) / bounds.height - .5) * .14;
    }, { signal: api.signal });
    slot.addEventListener("pointerleave", () => {
      pointerX = 0;
      pointerY = 0;
    }, { signal: api.signal });

    return frame => {
      const now = performance.now();
      syncIssued(now);
      const elapsed = now - changedAt;
      let strike = 1;
      if (frame.reduced) {
        turn = target;
        tiltX = tiltY = 0;
      } else {
        turn = startTurn + (target - startTurn) * Math.min(1, elapsed / 620);
        strike = Math.max(0, Math.min(1, (elapsed - 446) / 230));
        const follow = Math.min(1, frame.delta * 12);
        tiltX += (pointerX - tiltX) * follow;
        tiltY += (pointerY - tiltY) * follow;
      }
      const yaw = turn * turn * (3 - 2 * turn) * Math.PI + tiltY;
      const rotation = [tiltX, yaw, 0];
      frame.clear(0xeee6d4);
      frame.camera([0, .42, 5.15 * Math.max(1, 1.52 / frame.aspect)], [0, 0, 0], 32);
      frame.draw(shell, { rotation, shine: .11 });
      if (target === 1 && turn > .72) {
        const height = .24 * (1 - strike) ** 2;
        const position = [-height * Math.sin(yaw), height * Math.sin(tiltX), -height * Math.cos(yaw)];
        frame.draw(stamp, { rotation, position, shine: .07 });
      }
    };
  }, { label: "通行证 WebGL 立体对比", interactive: false, enabled: true });
})();
