"use strict";

(() => {
  if (new URLSearchParams(window.location.search).get("prototype") === "svg") return;
  const slot = document.querySelector('[data-model-slot="kiosk"]');
  const figure = slot?.closest("#guide-kiosk");
  if (!figure) return;

  const wood = 0x925b34;
  const timber = 0x68412c;
  const trim = 0xbf8b55;
  const ink = 0x263f34;
  const tiles = [0x3e5847, 0x4e624d, 0x476456, 0x526755];
  const boards = [0xae7a4d, 0x8f5f3b, 0xa6714a, 0xba8452, 0x9c6844];
  const gold = 0xeed19a;

  function makeRoof(mesh) {
    const count = 12;
    const roofPoint = (side, t, u, lift = 0) => {
      const y = 2.72 - .92 * t + .29 * t * t + Math.pow(Math.abs(u) * t, 6) * .20 + lift;
      const x = u * (1.01 + .73 * t);
      const z = side * t * 1.20;
      return [x, y, z];
    };
    for (const side of [-1, 1]) {
      for (let row = 0; row < 6; row++) {
        for (let col = -count; col < count; col++) {
          const [a, b, c, d] = [
            roofPoint(side, row / 6, col / count),
            roofPoint(side, row / 6, (col + 1) / count),
            roofPoint(side, (row + 1) / 6, (col + 1) / count),
            roofPoint(side, (row + 1) / 6, col / count)
          ];
          mesh.quad(a, b, c, d, tiles[(col + 2 * row + count + (col & 3)) & 3]);
          mesh.beam(d, c, .013, ink);
        }
      }
      for (let col = -count; col <= count; col++) {
        const rib = Array.from({ length: 7 }, (_, i) => roofPoint(side, i / 6, col / count, .019));
        const edge = Math.abs(col) === count;
        mesh.tube(rib, edge ? .044 : .023, 5, edge ? ink : tiles[(col + count + 1) & 3], true);
      }
      const cornice = Array.from({ length: 25 }, (_, i) => roofPoint(side, 1, i / count - 1));
      mesh.tube(cornice, .055, 6, ink, true);
      mesh.tube(cornice.map(([x, y, z]) => [x, y - .069, z * .957]), .035, 6, timber, true);
    }
    for (const sign of [-1, 1]) {
      const gablePoint = (u, t) => roofPoint(u, t, sign);
      for (let row = 0; row < 6; row++) {
        const [t0, t1] = [row / 6, (row + 1) / 6];
        mesh.quad(gablePoint(-1, t1), gablePoint(-1, t0), gablePoint(1, t0), gablePoint(1, t1), tiles[(row + 1) & 3]);
      }
      for (let i = -5; i <= 5; i++) {
        mesh.tube(Array.from({ length: 6 }, (_, r) => {
          const t = r / 5;
          const [x, y] = gablePoint(1, t);
          return [x, y - .04 * (1 - Math.abs(i / 5)) * t + .025, i * t * .24];
        }), .022, 5, tiles[(i + 7) & 3], true);
      }
      const tip = roofPoint(1, 1, sign);
      for (const zSign of [-1, 1]) {
        const [x, y, z] = tip;
        mesh.tube([[x - sign * .09, y - .10, zSign * (z - .055)], [x, y, zSign * z],
          [x + sign * .095, y + .11, zSign * (z + .052)], [x + sign * .104, y + .16, zSign * (z + .057)]],
        .043, 7, ink, true);
      }
    }
    mesh.tube([[-1.18, 2.89, 0], [-1.18, 2.78, 0], [-1.03, 2.74, 0], [1.03, 2.74, 0],
      [1.18, 2.78, 0], [1.18, 2.89, 0]], .066, 7, ink, true);
    mesh.beam([-1.02, 2.70, -.014], [1.02, 2.70, -.014], .061, 0x68765a);
  }

  function makeLanding(mesh) {
    for (let i = 0; i < 16; i++) {
      const z = -1.12 + i * .161;
      mesh.box([.26, .135, z], [4.36 + (i % 3) * .035, .123, .155], boards[i % 5]);
      for (const x of [-1.76, -.91, .56, 2.25]) {
        mesh.box([x, .198, z + .042], [.018, .005, .017], timber);
      }
      if (i % 2 === 0) mesh.box([.68 - i * .062, .198, z], [.015, .004, .136], timber);
    }
    for (const x of [-1.64, -.30, 1.22, 2.27]) {
      mesh.box([x, .025, 1.02], [.153, .29, .16], timber);
    }
    const posts = [[-1.77, 1.36], [-.84, 1.37], [1.10, 1.37], [2.31, 1.37], [2.32, .25], [2.32, -.78]];
    for (const [x, z] of posts) {
      mesh.tube([[x, -.125, z], [x, .62, z]], .073, 7, timber);
      mesh.tube([[x, .62, z], [x, .66, z]], .063, 7, trim);
      for (const y of [.45, .477, .504]) mesh.tube([[x, y, z], [x, y + .015, z]], .083, 8, gold);
    }
    for (const i of [0, 2, 3, 4]) {
      const [x, z] = posts[i];
      const [end, depth] = posts[i + 1];
      const sag = Array.from({ length: 9 }, (_, j) => {
        const t = j / 8;
        return [x + (end - x) * t, .481 - .127 * Math.sin(Math.PI * t), z + (depth - z) * t];
      });
      mesh.tube(sag, .021, 6, 0xc2a476, true);
    }
  }

  function makeBoat(mesh) {
    const a = [-1.98, .04, 2.06], b = [-1.22, .04, 2.08];
    const c = [-1.55, .015, 2.25], d = [-1.62, .015, 1.88], tip = [-1.62, .30, 2.09];
    mesh.quad(a, [-1.81, -.036, 2.23], [-1.35, -.036, 2.24], b, 0xe0b97f);
    mesh.tri(a, c, tip, 0xf9e4b7);
    mesh.tri(c, b, tip, 0xeace99);
    mesh.tri(b, d, tip, 0xfdf1d2);
    mesh.tri(d, a, tip, 0xe0c69c);
  }

  function makeShop(mesh) {
    for (const x of [-1.21, 1.21]) {
      for (const z of [-.74, .74]) {
        mesh.box([x, 1.12, z], [.157, 1.83, .17], timber);
        mesh.box([x, .25, z], [.218, .127, .218], 0xac9274);
        mesh.box([x, 1.79, z], [.21, .11, .22], wood);
      }
      mesh.box([x, 1.97, 0], [.17, .19, 1.68], timber);
      for (let i = 0; i < 11; i++) {
        mesh.box([x, .55, -.67 + i * .135], [.092, .61, .128], boards[(i + 2) % 5]);
      }
      for (const y of [.91, 1.67]) mesh.box([x, y, 0], [.15, .07, 1.50], trim);
      for (const z of [-.73, -.38, -.02, .34, .72]) {
        mesh.box([x, 1.29, z], [.126, .76, .058], timber);
      }
      for (const y of [1.15, 1.40]) mesh.box([x, y, -.31], [.097, .031, .78], trim);
      mesh.box([x * .95, 1.28, -.41], [.025, .69, .59], 0x725c46);
    }
    mesh.box([0, 1.09, -.74], [2.34, 1.79, .102], 0x765037);
    for (let i = 0; i < 15; i++) mesh.box([-1.12 + i * .16, .547, .75], [.153, .60, .115], boards[i % 5]);
    for (const y of [.253, .83]) mesh.box([0, y, .8], [2.35, .077, .11], timber);
    const ledge = .91;
    mesh.box([0, ledge, .84], [2.53, .084, .34], wood);
    mesh.box([0, ledge + .043, .84], [2.52, .024, .333], trim);
    for (const y of [1.70, 1.98]) mesh.box([0, y, .77], [2.59, .16, .19], timber);
    for (const x of [-1.08, -.70, .70, 1.08]) {
      mesh.box([x, 1.89, .83], [.113, .26, .22], wood);
      mesh.beam([x, 1.73, .88], [x, 1.92, 1.02], .072, trim);
    }
    mesh.box([-.34, 1.35, -.29], [1.12, .66, .04], 0xbd9a65);
    for (const x of [-.89, -.34, .21]) mesh.box([x, 1.35, -.252], [.039, .69, .039], timber);
    for (const y of [1.03, 1.36, 1.68]) mesh.box([-.34, y, -.246], [1.16, .039, .05], timber);
    for (const y of [1.09, 1.33]) {
      mesh.box([-.78, y, .19], [.62, .045, .31], trim);
      for (let i = 0; i < 5; i++) {
        mesh.box([-1 + i * .082, y + .083, .19], [.064, .125 - (i % 3) * .017, .12],
          [0xad8454, 0xd6cda8, 0x729480][i % 3]);
      }
    }
    mesh.box([.61, 1.37, .56], [.52, .72, .062], timber);
    mesh.box([.61, 1.37, .60], [.46, .66, .028], 0xe4cc99);
    mesh.tube([[.46, 1.11, .625], [.60, 1.26, .625], [.53, 1.40, .625], [.75, 1.63, .625]], .028, 5, 0x769487);
    for (const x of [.43, .76]) mesh.box([x, 1.45, .625], [.075, .035, .015], 0x9b5836);
    for (const x of [-.56, -.24, .08]) {
      mesh.beam([x, .95, .96], [x, 1.087, .88], .075, 0xbeba91);
      mesh.box([x, 1.02, .949], [.068, .039, .011], 0x658477);
    }
  }

  function makeSign(mesh) {
    for (const x of [-.65, .65]) mesh.beam([x, 1.91, .872], [x, 1.99, .85], .026, gold);
    mesh.box([0, 1.777, .91], [1.58, .284, .085], timber);
    mesh.box([0, 1.777, .958], [1.51, .239, .02], 0xb88648);
    mesh.box([0, 1.777, .971], [1.46, .199, .013], 0x845334);
  }

  window.JiangchengGL?.mount(slot, api => {
    const structure = api.builder();
    makeLanding(structure);
    makeBoat(structure);
    makeShop(structure);
    makeSign(structure);
    makeRoof(structure);
    for (const [x, z] of [[-1.47, .44], [1.76, -.41]]) {
      structure.tube([[x, .20, z], [x, .30, z], [x, .42, z]], .139, 9, 0xa27b52);
      for (let i = 0; i < 13; i++) {
        const t = i * 2.4;
        const dx = Math.cos(t), dz = Math.sin(t);
        const reach = .15 + (i % 5) * .038;
        const leaf = [x + reach * dx, .59 + (i % 4) * .068, z + reach * dz];
        structure.beam([x, .37, z], leaf, .017, 0x536b3b);
        const tip = [leaf[0] + .19 * dx, leaf[1] + .075, leaf[2] + .19 * dz];
        const left = [leaf[0] + .09 * dx - .075 * dz, leaf[1] + .028, leaf[2] + .09 * dz + .075 * dx];
        const right = [leaf[0] + .09 * dx + .075 * dz, leaf[1] + .028, leaf[2] + .09 * dz - .075 * dx];
        const ridge = [leaf[0] + .085 * dx, leaf[1] + .060, leaf[2] + .085 * dz];
        structure.quad(leaf, left, tip, ridge, [0x627743, 0x4c6940, 0x7d8e50][i % 3]);
        structure.quad(leaf, ridge, tip, right, [0x7b884c, 0x688149, 0x98a65d][i % 3]);
      }
    }
    const body = api.mesh(structure);

    const shell = api.builder();
    const light = api.builder();
    for (const x of [-1.17, 1.19]) {
      const z = 1.03;
      shell.beam([x, 2.05, z], [x, 1.68, z], .023, timber);
      shell.tube([[x, 1.44, z], [x, 1.32, z]], .016, 5, 0xac5636);
      light.tube([[x, 1.471, z], [x, 1.54, z], [x, 1.655, z], [x, 1.714, z]], .095, 10, 0xffca6c, true);
      for (const y of [1.48, 1.527, 1.657, 1.705]) {
        light.tube([[x, y, z], [x, y + .008, z]], .100, 10, 0xe7a749);
      }
    }
    const lanterns = api.mesh(light);
    shell.box([-.91, 1.53, .845], [.106, .106, .045], timber);
    const lampFrame = api.mesh(shell);
    const lampBuilder = api.builder();
    lampBuilder.tube([[-.91, 1.53, .868], [-.91, 1.53, .894]], .035, 10, 0xb9ac8e);
    const lamp = api.mesh(lampBuilder);

    const waterBuilder = api.builder();
    for (let i = 0; i < 82; i++) {
      const x = -3.40 + ((i * 37) % 121) * .058;
      const z = -1.70 + ((i * 41) % 107) * .046;
      const length = .11 + (i % 9) * .049;
      const breadth = .010 + (i % 5) * .003;
      waterBuilder.quad([x - length, -.083, z], [x, -.083, z + breadth], [x + length, -.083, z + .012],
        [x + .05, -.083, z - breadth], i % 4 ? 0x86a69c : 0x608c83);
    }
    for (let i = 0; i < 6; i++) {
      const z = 2.25 + i * .083;
      const edge = .36 + i * .065;
      waterBuilder.quad([-1.62 - edge, -.077, z], [-1.62, -.077, z + .022],
        [-1.62 + edge, -.077, z + .013], [-1.62, -.077, z - .015], i % 2 ? 0xb4bca4 : 0x698b82);
    }
    const ripples = api.mesh(waterBuilder);

    const observer = new MutationObserver(() => api.invalidate());
    observer.observe(figure, { attributes: true, attributeFilter: ["data-state"] });
    const timeChange = () => api.invalidate();
    window.addEventListener?.("jiangcheng:time-change", timeChange);
    api.signal.addEventListener("abort", () => {
      observer.disconnect();
      window.removeEventListener?.("jiangcheng:time-change", timeChange);
    }, { once: true });

    return frame => {
      const tod = window.JiangchengTime?.getActual();
      const tint = {
        dawn: [1.02, 1.03, 1.02],
        dusk: [1.08, .97, .87],
        night: [.86, .91, .91]
      }[tod] || [1.03, 1.02, .96];
      const warning = ["failure", "offline"].includes(figure.dataset.state);
      const distance = Math.max(1, 1.65 / frame.aspect);
      frame.clear(0, 0);
      frame.camera([2.8 * distance, 3.07 * distance, 7.1 * distance], [.02, 1.09, 0], 32.7);
      frame.draw(body, { tint, shine: .15 });
      frame.draw(ripples, { alpha: .52, glow: .30, tint });
      frame.draw(lampFrame, { tint });
      frame.draw(lanterns, { glow: tod === "night" ? .65 : .30 });
      frame.draw(lamp, { tint: warning ? [1.25, .37, .31] : [1, 1, 1], glow: warning ? .28 : .13 });
    };
  }, { label: "江畔码头问询亭立体示意", interactive: false, animated: false, enabled: true });
})();
