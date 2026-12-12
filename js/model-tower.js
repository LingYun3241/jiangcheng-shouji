"use strict";

(() => {
  const slot = document.querySelector('[data-model-slot="tower"]');
  if (!slot || !window.JiangchengGL) return;
  const notes = slot.closest("#place-tower")?.querySelector("details");

  function turn(x, y, z, side) {
    return [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][side];
  }

  function roof(builder, half, eave, top) {
    const samples = [-1, -.84, -.62, -.34, 0, .34, .62, .84, 1];
    const rows = [0, .24, .58, 1];
    const shades = [0x9b453e, 0x8b4336, 0xac5945, 0x995044];
    const crown = top ? .66 : .31;
    const inner = top ? 0 : half * .54;

    for (let side = 0; side < 4; side += 1) {
      function vertex(across, inward) {
        const edge = half + (inner - half) * inward;
        const rise = crown * inward ** 1.45 + .22 * Math.abs(across) ** 3.5 * (1 - inward) ** 2;
        return turn(across * edge, eave + rise, edge, side);
      }

      for (let i = 0; i < samples.length - 1; i += 1) {
        const a = samples[i];
        const b = samples[i + 1];
        for (let j = 0; j < rows.length - 1; j += 1) {
          const c = vertex(b, rows[j + 1]);
          const d = vertex(a, rows[j + 1]);
          const shade = shades[(i + side + j) % shades.length];
          if (top && j === rows.length - 2) builder.tri(vertex(a, rows[j]), vertex(b, rows[j]), c, shade);
          else builder.quad(vertex(a, rows[j]), vertex(b, rows[j]), c, d, shade);
        }
        builder.beam(vertex(a, 0), vertex(b, 0), .045, 0xd38b54);
      }
      for (const across of [-1, -.62, -.34, 0, .34, .62]) {
        for (let j = 0; j < rows.length - 1; j += 1) {
          builder.beam(vertex(across, rows[j]), vertex(across, rows[j + 1]), .027, 0xba654b);
        }
      }
    }
  }

  window.JiangchengGL.mount(slot, api => {
    const structure = api.builder();
    const windows = api.builder();
    const eaves = [];
    structure.box([0, .09, 0], [3.55, .18, 3.55], 0xa69b80);
    structure.box([0, .23, 0], [2.98, .16, 2.98], 0xd6c4a0);
    for (let step = 0; step < 4; step += 1) {
      structure.box([0, .061 + .032 * step, 1.71 - step * .096], [1.18, .08 + .056 * step, .36], 0xc0b291);
    }

    for (let level = 0; level < 5; level += 1) {
      const y = .31 + .87 * level;
      const width = 2.55 - .32 * level;
      const half = width / 2;
      const eave = y + .61;
      structure.box([0, y + .06, 0], [width + .25, .12, width + .25], 0xb58b69);
      structure.box([0, y + .31, 0], [width - .17, .49, width - .17], 0x35584d);
      structure.box([0, y + .55, 0], [width + .06, .10, width + .06], 0x544c39);

      for (const x of [-half, half]) for (const z of [-half, half]) {
        structure.box([x * .93, y + .315, z * .93], [.105, .53, .105], 0x704638);
      }
      for (let side = 0; side < 4; side += 1) {
        const depth = half - .062;
        for (const offset of [-.48, 0, .48]) {
          const x = offset * half;
          const panel = width * .15;
          const along = (w, h, d) => side % 2 ? [d, h, w] : [w, h, d];
          structure.box(turn(x, y + .325, depth, side), along(panel + .035, .34, .06), 0x594b36);
          windows.box(turn(x, y + .325, depth + .034, side), along(panel, .27, .018), 0xd1b078);
          structure.box(turn(x, y + .325, depth + .048, side), along(.021, .27, .019), 0x79604b);
          structure.box(turn(x, y + .34, depth + .048, side), along(panel, .02, .019), 0x79604b);
        }
      }

      const canopy = api.builder();
      roof(canopy, half + .35, eave, level === 4);
      eaves.push(api.mesh(canopy));
    }
    const body = api.mesh(structure);
    const glass = api.mesh(windows);
    const orbit = api.orbit({ yaw: .54, pitch: .24, speed: .15 });
    let approach = 0;
    let lighting = 0;

    slot.addEventListener("jiangcheng:tower-filter", api.invalidate, { signal: api.signal });
    notes?.addEventListener("toggle", api.invalidate, { signal: api.signal });

    return frame => {
      const highlighted = slot.dataset.highlighted === "true";
      if (frame.reduced) {
        approach = 0;
        lighting = 0;
      } else {
        approach += ((notes?.open ? 1 : 0) - approach) * Math.min(1, frame.delta * 5);
        lighting = Math.max(0, Math.min(1, lighting + frame.delta * (orbit.hovered ? 1.55 : -2.5)));
      }
      const aim = [0, 2.18, 0];
      const distance = Math.max(11.05, 8.1 / frame.aspect) - .76 * approach;
      frame.clear(0, 0);
      frame.camera(orbit.eye(frame, distance, aim), aim);
      frame.draw(body, { glow: highlighted ? .09 : 0 });
      frame.draw(glass, { glow: highlighted ? .42 : .25 });
      eaves.forEach((canopy, index) => {
        const lit = Math.max(0, Math.min(1, lighting * 1.6 - index * .25));
        frame.draw(canopy, { shine: .08, glow: lit * .25 + (highlighted ? .13 : 0) });
      });
    };
  }, { label: "黄鹤楼立体示意，拖动或用方向键旋转", interactive: true });
})();
