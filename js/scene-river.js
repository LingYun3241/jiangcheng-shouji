"use strict";

(() => {
  const slot = document.querySelector('[data-model-slot="river"]');
  const adapter = window.JiangchengScene?.instance;
  if (!slot || !adapter || !window.JiangchengGL) return;

  const PALETTES = {
    dawn: [0xddd3bc, 0xa7bbb4, 0xf4d6a4, 0x789078],
    day: [0xdde1ce, 0x94b7b8, 0xe7e8cf, 0x879980],
    dusk: [0xdcc9b5, 0x98afad, 0xf3d0a9, 0x7a8d75],
    night: [0x566f73, 0x607e87, 0xa6b7bd, 0x526d62]
  };
  const BANKS = [
    [[-110,-112],[32,-112],[25,-82],[18,-52],[11,-29],[3,-10],[-10,-18],[-35,-34],[-70,-49],[-110,-43]],
    [[-110,-15],[-73,-24],[-51,-16],[-27,-2],[-8,14],[-8,29],[-18,59],[-24,85],[-32,112],[-110,112]],
    [[57,-112],[54,-83],[47,-52],[40,-27],[35,1],[26,34],[17,63],[12,86],[7,112],[110,112],[110,-112]]
  ];
  const BOAT_RIVER_OFFSET = 12;
  const BOAT_DISPLAY_SCALE = 5;
  const mix = (a, b, progress) => a + (b - a) * progress;
  const blend = (a, b, progress) => a.map((value, index) => mix(value, b[index], progress));
  const clamp = value => Math.max(0, Math.min(1, value));
  const rgb = color => [color >> 16 & 255, color >> 8 & 255, color & 255].map(value => value / 255);
  const point = ([x, z], height) => [x, height, z];

  function smoothEdge(controls) {
    const path = [controls[0]];
    for (let index = 1; index < controls.length; index++) {
      const a = controls[Math.max(0, index - 2)];
      const b = controls[index - 1];
      const c = controls[index];
      const d = controls[Math.min(controls.length - 1, index + 1)];
      for (const t of [.33, .67, 1]) {
        path.push(b.map((value, axis) => .5 * (
          2 * value + (-a[axis] + c[axis]) * t
          + (2 * a[axis] - 5 * value + 4 * c[axis] - d[axis]) * t * t
          + (-a[axis] + 3 * value - 3 * c[axis] + d[axis]) * t * t * t
        )));
      }
    }
    return path;
  }

  function land(builder, outline) {
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const winding = Math.sign(outline.reduce((area, a, index) => {
      const b = outline[(index + 1) % outline.length];
      return area + a[0] * b[1] - a[1] * b[0];
    }, 0));
    const indices = outline.map((_, index) => index);
    while (indices.length > 2) {
      const ear = indices.findIndex((index, offset) => {
        const [a, b, c] = [indices.at(offset - 1), index, indices[(offset + 1) % indices.length]].map(i => outline[i]);
        return turn(a, b, c) * winding > 0
          && !indices.some(i => {
            const p = outline[i];
            return p !== a && p !== b && p !== c
              && [turn(a, b, p), turn(b, c, p), turn(c, a, p)].every(value => value * winding > .00001);
          });
      });
      if (ear < 0) break;
      const vertices = [indices.at(ear - 1), indices[ear], indices[(ear + 1) % indices.length]];
      builder.tri(...vertices.map(i => point(outline[i], 1.2)), 0xffffff);
      indices.splice(ear, 1);
    }
    outline.forEach((a, index) => {
      const b = outline[(index + 1) % outline.length];
      builder.quad(point(a, -.15), point(b, -.15), point(b, 1.2), point(a, 1.2), 0xacbda9);
    });
  }

  function build(api) {
    const water = api.builder();
    water.quad([-130,0,130], [130,0,130], [130,0,-130], [-130,0,-130], 0xffffff);
    const banks = api.builder();
    for (const controls of BANKS) land(banks, smoothEdge(controls));

    const bridge = api.builder();
    const [start, end, z] = [14, 50, -49];
    for (const x of [17, 32, 47]) bridge.box([x, 1.4, z], [1.7, 3.2, 2.6], 0x586f64);
    bridge.box([(start + end) / 2, 3.1, z], [end - start, .45, 2.1], 0x61766d);
    for (const side of [z - 1.02, z + 1.02]) {
      bridge.beam([start,4.8,side], [end,4.8,side], .23, 0x536f62);
      for (let part = 0; part < 14; part++) {
        const x = mix(start, end, part / 14);
        const next = mix(start, end, (part + 1) / 14);
        bridge.beam([x,3.3,side], [x,4.8,side], .16, 0x4e6a5e);
        bridge.beam([x,part % 2 ? 3.3 : 4.8,side], [next,part % 2 ? 4.8 : 3.3,side], .15, 0x587162);
      }
    }

    const channel = api.builder();
    const lamp = api.builder();
    channel.lathe([[.43,.01],[.37,.32],[.18,.66]], 8, 0x7a5142);
    channel.box([0,.72,0], [.09,.2,.09], 0x4d685b);
    lamp.box([0,.9,0], [.23,.22,.23], 0xf0bb7d);

    const boat = api.builder();
    const shapes = [
      [[-.3,.09,0], [0,.04,.11], [.3,.09,0], 0xbb8b57],
      [[.3,.09,0], [0,.04,-.11], [-.3,.09,0], 0xae8050],
      [[-.27,.09,0], [0,.245,0], [-.05,.085,.12], 0xffefcf],
      [[.27,.09,0], [-.05,.085,.12], [0,.245,0], 0xf4e5c2],
      [[-.27,.09,0], [-.05,.085,-.12], [0,.245,0], 0xdfc99e],
      [[.27,.09,0], [0,.245,0], [-.05,.085,-.12], 0xf1dfb6]
    ];
    for (const [a,b,c,color] of shapes) boat.tri(a, b, c, color);
    boat.tri([-.03,.204,0],[-.03,.296,0],[.136,.262,0],0x9b5144);
    return { water, banks, bridge, channel, lamp, boat };
  }

  function cameraFrom(snapshot, reduced) {
    const progress = reduced ? 0 : snapshot.cameraProgress;
    const angle = mix(55, 12, progress) * Math.PI / 180;
    const camera = reduced ? { x: 0, y: 0, scale: 1 } : snapshot.camera;
    return {
      target: [-2 + camera.x * .42, 0, 1 - progress * 15 + camera.y * .2],
      height: 122 / camera.scale * Math.sin(angle),
      distance: 122 / camera.scale * Math.cos(angle)
    };
  }

  function positionOnRiver(anchor, offset = 0) {
    const z = (anchor.y - 39) * 1.64 + offset;
    return [-.29 * z + (anchor.x - 51) * .65 + 1, z];
  }

  window.JiangchengGL.mount(slot, api => {
    const meshes = Object.fromEntries(Object.entries(build(api)).map(([name, shape]) => [name, api.mesh(shape)]));
    const hero = slot.closest("[data-pointer-parallax]") || slot.parentElement;
    let snapshot = adapter.getState();
    let light = PALETTES[snapshot.tod].map(rgb);
    let currentCamera = cameraFrom(snapshot, false);
    const initialBoat = positionOnRiver(adapter.getPresets()[0].boat, BOAT_RIVER_OFFSET);
    let boat = positionOnRiver(snapshot.boat, BOAT_RIVER_OFFSET);
    let renderedTarget = currentCamera.target;
    let from = [light, currentCamera, boat];
    let target = from;
    let elapsed = .6;
    let ripple = { at: [0, 0], age: Infinity, delay: 0, strength: 0 };
    let previousPointerAt = -Infinity;

    function retarget(next) {
      const nextTarget = [PALETTES[next.tod].map(rgb), cameraFrom(next, false), positionOnRiver(next.boat, BOAT_RIVER_OFFSET)];
      if (JSON.stringify(target) !== JSON.stringify(nextTarget)) {
        from = [light, currentCamera, boat];
        target = nextTarget;
        elapsed = 0;
      }
      snapshot = next;
      api.invalidate();
    }

    window.addEventListener("jiangcheng:scene-state", event => retarget(event.detail), { signal: api.signal });
    window.addEventListener("jiangcheng:carousel-change", () => {
      if (window.JiangchengMotion.reduced()) return;
      ripple = { at: positionOnRiver(snapshot.ripple), age: -.3, delay: .3, strength: 1 };
    }, { signal: api.signal });
    hero.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || window.JiangchengMotion.reduced()
        || event.timeStamp - previousPointerAt < 155 || event.target.closest("a,button,.river-carousel")
        || ripple.age < .4 && ripple.delay > 0) return;
      const bounds = hero.getBoundingClientRect();
      const u = (event.clientX - bounds.left) / bounds.width * 2 - 1;
      const v = 1 - (event.clientY - bounds.top) / bounds.height * 2;
      const { height, distance } = currentCamera;
      const span = Math.tan(35 * Math.PI / 360);
      const length = Math.hypot(height, distance);
      const dy = (-height + v * span * distance) / length;
      if (dy >= 0) return;
      const t = -height / dy;
      const x = renderedTarget[0] + t * u * span * (bounds.width / bounds.height);
      const z = renderedTarget[2] + distance + t * (-distance - v * span * height) / length;
      ripple = { at: [x, z], age: 0, delay: 0, strength: .78 };
      previousPointerAt = event.timeStamp;
    }, { signal: api.signal });

    return frame => {
      const { delta, time, reduced } = frame;
      elapsed = Math.min(.6, elapsed + delta);
      const fraction = elapsed / .6;
      const easing = fraction * (2 - fraction);
      light = reduced ? target[0] : from[0].map((color, i) => blend(color, target[0][i], easing));
      currentCamera = reduced ? cameraFrom(snapshot, true) : {
        target: blend(from[1].target, target[1].target, easing),
        height: mix(from[1].height, target[1].height, easing),
        distance: mix(from[1].distance, target[1].distance, easing)
      };
      boat = reduced ? initialBoat : blend(from[2], target[2], easing);
      const [sky, water, reflection, banks] = light;
      const aim = [...currentCamera.target];
      aim[0] += 16 * clamp((frame.aspect - .65) / .9);
      renderedTarget = aim;
      frame.clear(sky);
      frame.camera([aim[0], currentCamera.height, aim[2] + currentCamera.distance], aim, 35);
      frame.atmosphere(sky, 187);
      ripple.age += delta;
      const strength = !reduced && ripple.age >= 0 && ripple.age < 2 ? (1 - ripple.age / 2) * ripple.strength : 0;
      frame.draw(meshes.water, {
        tint: water, water: { sky: reflection, ripple: [...ripple.at, strength ? ripple.age : 0, strength] }
      });
      frame.draw(meshes.banks, { tint: banks });
      const shade = clamp((.65 - sky[0]) * 3);
      frame.draw(meshes.bridge, { shine: .23, tint: [1 - .11 * shade, 1 - .06 * shade, 1] });
      for (const [index, position] of [[8,0,-5], [3,0,5], [15,0,25]].entries()) {
        frame.draw(meshes.channel, { position });
        frame.draw(meshes.lamp, { position, glow: .52 + .15 * Math.sin(2 * time + index) });
      }
      frame.draw(meshes.boat, {
        position: [boat[0], .04 + .062 * Math.sin(time * 1.55), boat[1]],
        rotation: [0, -.83 + (reduced ? 0 : (snapshot.boat.rotation ?? 0) * .014), .024 * Math.sin(time * 1.8)],
        // 地图尺度下仍需辨认折纸轮廓。
        scale: BOAT_DISPLAY_SCALE,
        glow: .26
      });
    };
  });
})();
