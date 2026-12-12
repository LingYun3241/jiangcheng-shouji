"use strict";

(() => {
  const slot = document.querySelector('[data-model-slot="culture-bridge"]');
  if (!slot || !window.JiangchengGL) return;

  const lower = -.42;
  const upper = .86;
  const sides = [-.89, .89];
  const piers = [-9.7, -7.5, -5, -2.5, 2.5, 5, 7.5, 9.7];
  const bays = Array.from({ length: 8 }, (_, index) => [index, 15 - index]).flat();
  const steel = 0x455b52;
  const stone = 0xada28e;
  const trim = 0xc9b99d;
  const asphalt = 0x777a72;

  function members(index) {
    const x = -10 + index * 1.25;
    const end = x + 1.25;
    const diagonal = index % 2 ? [upper, lower] : [lower, upper];
    const result = [
      [[x, upper], [end, upper], .11],
      [[x, lower], [end, lower], .10],
      [[x, lower], [x, upper], .075],
      [[x, diagonal[0]], [end, diagonal[1]], .092],
      [[x, diagonal[1]], [end, diagonal[0]], .058]
    ];
    if (index === 5 || index === 15) result.push([[end, lower], [end, upper], .075]);
    return result;
  }

  function updateFallback() {
    const figure = slot.closest("#bridge")?.querySelector("[data-bridge-figure]");
    const layers = figure?.querySelectorAll("[data-truss-stage] path");
    if (layers?.length !== 3) return;
    const project = ([x, y]) => `${(320 + 29 * x).toFixed(2)} ${(108 - 49 * y).toFixed(2)}`;
    const pathFor = indices => indices.flatMap(members).map(([a, b]) => `M${project(a)}L${project(b)}`).join("");
    const foundations = piers.map(x => `M${project([x, lower])}L${project([x, -1.18])}`).join("");
    layers[0].setAttribute("d", pathFor(bays.slice(0, 12)) + foundations);
    layers[1].setAttribute("d", pathFor(bays.slice(12)));
    layers[2].setAttribute("d", Array.from({ length: 16 }, (_, i) => `M${project([-9.4 + i * 1.25, 1.03])}h3`).join(""));
    for (const path of layers) path.setAttribute("stroke-width", "2.8");
    figure.querySelector("[data-truss-deck]")?.setAttribute("d", "");
  }

  updateFallback();

  function arch(builder, x) {
    const spring = -.52;
    const point = (angle, radius, z) => [x + Math.cos(angle) * radius, spring + Math.sin(angle) * radius, z];
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI / 9;
      const b = (i + 1) * Math.PI / 9;
      for (const z of [-1.12, 1.12]) {
        const shade = i % 2 === 0 ? stone : trim;
        const [from, to] = z < 0 ? [a, b] : [b, a];
        const outerFrom = point(from, .91, z);
        const outerTo = point(to, .91, z);
        builder.quad(point(from, .7, z), point(to, .7, z), outerTo, outerFrom, shade);
        builder.quad(outerFrom, outerTo, [outerTo[0], .42, z], [outerFrom[0], .42, z], stone);
      }
      builder.quad(point(b, .7, -1.12), point(a, .7, -1.12), point(a, .7, 1.12), point(b, .7, 1.12), stone);
    }
  }

  function tower(builder, x, z) {
    builder.box([x, .55, z], [.66, 1.9, .61], stone);
    for (const y of [-.2, .41, 1.31, 1.54]) {
      builder.box([x, y, z], [.75, .075, .70], trim);
    }
    builder.box([x, 1.7, z], [.50, .27, .45], stone);
    for (const side of [-1, 1]) {
      for (const offset of [-.14, .14]) {
        builder.box([x + offset, 1.05, z + side * .308], [.09, .32, .012], 0x555449);
        builder.box([x + offset, 1.7, z + side * .227], [.08, .12, .014], 0x555449);
      }
      builder.box([x + side * .333, 1.05, z], [.012, .33, .12], 0x555449);
    }
    const ring = (halfWidth, height) => [[-1, -1], [-1, 1], [1, 1], [1, -1]]
      .map(([dx, dz]) => [x + dx * halfWidth, height, z + dz * halfWidth]);
    const eaves = ring(.43, 1.82);
    const hip = ring(.31, 1.92);
    const crown = ring(.09, 2.12);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      builder.quad(eaves[i], eaves[j], hip[j], hip[i], 0x936a43);
      builder.quad(hip[i], hip[j], crown[j], crown[i], 0xad8455);
    }
    builder.box([x, 2.14, z], [.17, .045, .17], 0xad8455);
    builder.box([x, 2.20, z], [.045, .12, .045], 0x98774e);
  }

  window.JiangchengGL.mount(slot, api => {
    const foundation = api.builder();
    foundation.box([0, -1.53, 0], [25.8, .19, 5.45], 0x70523e);
    foundation.box([0, -1.41, 0], [25.55, .055, 5.20], 0x627f75);
    for (const x of piers) {
      foundation.box([x, -.94, 0], [.52, .87, 1.29], stone);
      foundation.box([x, -.55, 0], [.66, .13, 1.91], trim);
      foundation.box([x, -.46, 0], [.37, .07, 1.53], steel);
      foundation.box([x, -1.32, 0], [.73, .15, 1.58], 0x888575);
      for (const y of [-1.20, -1.03, -.86, -.69]) {
        foundation.box([x, y, 0], [.528, .012, 1.298], 0x9a917f);
      }
    }
    for (const x of [-11, 11]) {
      foundation.box([x, -1.29, 0], [2.6, .19, 3.8], 0x8d8e77);
      for (const offset of [-.86, .86]) {
        foundation.box([x + offset, -.43, 0], [.40, 1.55, 2.24], stone);
      }
      arch(foundation, x);
      foundation.box([x, .55, 0], [2.17, .38, 2.24], stone);
      foundation.box([x, .77, 0], [2.17, .11, 2.31], trim);
      foundation.box([x, .845, 0], [2.17, .05, 1.7], asphalt);
      for (const z of [-1.03, 1.03]) {
        foundation.box([x, .91, z], [2.17, .12, .13], trim);
        tower(foundation, x * .962, z);
      }
    }
    const supports = api.mesh(foundation);

    const segments = bays.map(index => {
      const builder = api.builder();
      const x = -10 + index * 1.25;
      for (const z of sides) {
        for (const [[aX, aY], [bX, bY], width] of members(index)) {
          builder.beam([aX, aY, z], [bX, bY, z], width, steel);
        }
        builder.beam([x, lower + .23, z], [x + 1.25, lower + .23, z], .027, 0x6b8b76);
        builder.beam([x, upper + .18, z], [x + 1.25, upper + .18, z], .043, trim);
        for (const dx of [.06, .47, .88, 1.19]) {
          builder.beam([x + dx, upper, z], [x + dx, upper + .18, z], .034, steel);
        }
      }
      builder.beam([x, upper - .08, sides[0]], [x, upper - .08, sides[1]], .069, steel);
      builder.beam([x, lower, sides[0]], [x, lower, sides[1]], .080, steel);
      builder.beam([x, upper - .16, sides[0]], [x + 1.25, upper - .16, sides[1]], .044, steel);
      builder.beam([x + 1.25, lower - .09, sides[0]], [x, lower - .09, sides[1]], .049, steel);
      builder.box([x + .625, upper - .03, 0], [1.25, .115, 1.79], asphalt);
      builder.box([x + .625, lower - .015, 0], [1.25, .11, 1.58], 0x727c72);
      for (const z of [-.34, .34]) builder.box([x + .625, lower + .063, z], [1.25, .037, .043], 0xb1b2a0);
      for (const offset of [.19, .51, .83, 1.15]) {
        builder.box([x + offset, lower + .037, 0], [.07, .022, .88], 0x585951);
      }
      builder.box([x + .625, upper + .031, 0], [.62, .013, .034], 0xd3c6a7);
      const lampZ = index % 2 ? -.76 : .76;
      builder.beam([x + .6, upper, lampZ], [x + .6, upper + .49, lampZ], .036, steel);
      builder.beam([x + .6, upper + .49, lampZ], [x + .6, upper + .49, lampZ * .78], .033, steel);
      builder.box([x + .6, upper + .485, lampZ * .76], [.13, .061, .093], 0xa49277);
      return api.mesh(builder);
    });

    const litDeck = api.builder();
    for (let index = 0; index < 16; index += 1) {
      const x = -9.40 + index * 1.25;
      const z = (index % 2 ? -.76 : .76) * .76;
      litDeck.box([x, upper + .42, z], [.15, .095, .12], 0xffba50);
      litDeck.box([x, upper + .034, z], [.44, .008, .24], 0xab7942);
    }
    const lights = api.mesh(litDeck);
    const orbit = api.orbit({ yaw: -.32, pitch: .26, speed: 0 });
    let amount = null;
    slot.addEventListener("jiangcheng:bridge-stage", api.invalidate, { signal: api.signal });

    return frame => {
      const stage = Number(slot.dataset.stage) || 1;
      const progress = slot.dataset.progress === undefined ? stage / 3 : Number(slot.dataset.progress);
      const goal = stage === 3 ? 16 : stage === 2
        ? 12 + 4 * Math.max(0, Math.min(1, progress * 3 - 1))
        : 4 + 8 * Math.max(0, Math.min(1, progress * 3));
      const still = frame.reduced || amount === null;
      amount = still ? (frame.reduced ? [12, 16, 16][stage - 1] : goal)
        : amount + (goal - amount) * Math.min(1, frame.delta * 10);
      if (Math.abs(amount - goal) < .02) amount = goal;

      const aim = [0, .1, 0];
      frame.clear(0, 0);
      // A long lens keeps both approaches in view. Pull back for steep or end-on views.
      const distance = Math.max(31, 88 / frame.aspect);
      const eye = orbit.eye(frame, distance, aim);
      const depth = Math.abs(eye[0]) / distance;
      const elevation = (eye[1] - aim[1]) / distance;
      const fit = Math.max(1, (3 + 13 * depth * elevation) / (distance * .135));
      frame.camera(eye.map((value, i) => aim[i] + (value - aim[i]) * fit), aim, 20);
      frame.draw(supports);
      for (let i = 0; i < Math.ceil(amount); i += 1) {
        const raised = i + 1 > amount ? -1.05 * (i + 1 - amount) : 0;
        frame.draw(segments[i], { position: [0, raised, 0], shine: .10 });
      }
      if (stage === 3 && amount === segments.length) frame.draw(lights, { glow: .65 });
    };
  }, { label: "长江大桥双层桁架示意，拖动或用方向键旋转", interactive: true });
})();
