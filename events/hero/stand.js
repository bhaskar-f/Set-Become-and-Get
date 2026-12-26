// The home page stand: the ten avatars, close up, in a small stadium. Decoration only: the page works without it.
import * as THREE from './three.module.min.js';

// skin, shirt, hair, trim (in the avatar order used by /avatars)
const PEOPLE = [['arjun', '#c98d5e', '#2b50f0', '#1c1310', '#ffffff'], ['meera', '#e3b48a', '#ffc81f', '#1c1310', '#ff7a59'], ['imran', '#b97a4c', '#f7f4ec', '#36201a', '#0f1f70'], ['tara', '#8a5534', '#ff7a59', '#1c1310', '#ffffff'], ['joseph', '#a86c42', '#2b50f0', '#1c1310', '#ffffff'],
  ['ananya', '#d9a274', '#ff7a59', '#5a3220', '#ffc81f'], ['rohit', '#e3b48a', '#1a2c8c', '#36201a', '#ffc81f'], ['riya', '#f0c8a4', '#ffc81f', '#1c1310', '#ffffff'], ['harpreet', '#c98d5e', '#f7f4ec', '#1c1310', '#ff7a59'], ['sana', '#d9a274', '#ffc81f', '#1c1310', '#8457bd']];
const color = (hex) => new THREE.Color(hex);
let files;
const load = () => files ||= Promise.all([fetch('/hero/people.json').then((r) => r.json()), fetch('/hero/people.bin').then((r) => { if (!r.ok) throw new Error('people'); return r.arrayBuffer(); })]);

function geometry(buffer, [start, count, index, length]) {
  const g = new THREE.BufferGeometry(), bytes = new THREE.InterleavedBuffer(new Uint8Array(buffer, start, count * 12), 12);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(buffer, start, count * 6), 6), 3, 0));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(buffer, start, count * 12), 12), 3, 8, true));
  g.setAttribute('aPart', new THREE.InterleavedBufferAttribute(bytes, 1, 6));
  g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(bytes, 1, 7, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, index, length), 1));
  return g;
}

/** Draws the stand into the canvas. Returns a function that stops it. */
export async function stand(canvas, { still = false } = {}) {
  const [index, buffer] = await load();
  if (!canvas.isConnected) return () => {};
  // Phones get fewer people and no shadows, to stay smooth and save battery.
  const small = canvas.clientWidth < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100), stage = new THREE.Group();
  scene.fog = new THREE.Fog('#0b1b66', 16, 30);
  scene.add(stage, new THREE.HemisphereLight('#eef3ff', '#5a4f9a', 1.7));
  const sun = new THREE.DirectionalLight('#fff0dc', 2.4);
  sun.position.set(-4, 7, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -6, near: 1, far: 24 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight('#8fb0ff', 1.8);
  rim.position.set(5, 5, -5);
  scene.add(sun, rim);

  const solid = (hex, rough = 0.7) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
  const box = (w, h, d, material, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); m.receiveShadow = true; stage.add(m); return m; };
  const ROWS = 4, STEP_Y = 0.78, STEP_Z = -0.92, GAP = 0.92, PER = small ? 7 : 11;
  const step = solid('#1b2f96'), edge = solid('#ffc81f', 0.5);
  for (let r = 0; r < ROWS; r++) {
    box(PER * GAP + 4, STEP_Y, 0.92, step, 0, r * STEP_Y - STEP_Y / 2, r * STEP_Z);
    box(PER * GAP + 4, 0.05, 0.05, edge, 0, r * STEP_Y - 0.02, r * STEP_Z + 0.48);
  }

  const geometries = {};
  for (const [name] of PEOPLE) geometries[name] = geometry(buffer, index[name]);
  // Baked models carry a part number on each point; a person's colours are looked up from it.
  const lifted = (uniforms) => {
    const m = solid('#ffffff', 0.62);
    m.customProgramCacheKey = () => 'person';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = 'attribute float aPart,aAo;uniform vec3 uSkin,uShirt,uHair,uTrim;uniform float uRaise,uSide;varying vec3 vTint;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position/20000.;float p=aPart,arm=0.;
        if(p>31.5){p-=32.;arm=-1.;}else if(p>15.5){p-=16.;arm=1.;}
        if(arm==uSide)transformed=mix(transformed,vec3(arm*.335,.6,-.06),smoothstep(0.,.3,uRaise));
        int k=int(p+.5);vTint=k==0?uSkin:k==1?uShirt:k==2?uHair:k==3?vec3(.012,.008,.007):k==4?vec3(.95):k==5?uSkin*vec3(.82,.42,.40):k==7?vec3(.10,.035,.012):uTrim;
        vTint*=mix(vec3(.34,.27,.36),vec3(1.),aAo);`);
      s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vTint;');
    };
    return m;
  };
  const armGeometry = ['arm', 'armsl'].map((key) => {
    const g = geometry(buffer, index[key]), from = g.attributes.position, points = new Float32Array(from.count * 3);
    for (let i = 0; i < from.count; i++) points.set([from.getX(i) / 20000 - 0.335, from.getY(i) / 20000 - 0.6, from.getZ(i) / 20000 + 0.06], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(points, 3));
    return g;
  });

  // Each person holds a card. As the wave passes, it turns to its other colour.
  const cardShape = new THREE.BoxGeometry(0.84, 0.37, 0.025), CARDS = [color('#ffc81f'), color('#3157f5'), color('#ffffff')];
  const people = [];
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < PER; c++) {
      const [name, skin, shirt, hair, trim] = PEOPLE[(c + r * 3) % PEOPLE.length];
      const side = random() > 0.3 ? 1 : -1;
      const uniforms = { uSkin: { value: color(skin) }, uShirt: { value: color(shirt) }, uHair: { value: color(hair) }, uTrim: { value: color(trim) }, uRaise: { value: 0 }, uSide: { value: side } };
      const group = new THREE.Group(), body = new THREE.Mesh(geometries[name], lifted(uniforms));
      body.castShadow = body.receiveShadow = true;
      const arm = new THREE.Group();
      arm.add(new THREE.Mesh(armGeometry[0], solid(skin, 0.6)), new THREE.Mesh(armGeometry[1], solid(shirt, 0.8)));
      arm.position.set(0.335 * side, 0.6, -0.06); arm.visible = false;
      const card = new THREE.Mesh(cardShape, solid('#ffc81f', 0.75)), base = r % 2 ? 1 : 0;
      card.material.color.copy(CARDS[base]);
      card.position.set(0, 0.28, 0.36); card.rotation.set(-0.08, 0, (random() - 0.5) * 0.14);
      card.castShadow = card.receiveShadow = true;
      group.add(body, arm, card);
      const x = (c - (PER - 1) / 2) * GAP + (r % 2 ? GAP / 2 : 0) - (r % 2 ? GAP / 4 : -GAP / 4);
      group.position.set(x, r * STEP_Y, r * STEP_Z);
      group.rotation.y = -x * 0.03;
      stage.add(group);
      people.push({ group, arm, card, base, tilt: card.rotation.z, uniforms, side, x, y: r * STEP_Y, phase: random() * 6.28, raise: 0, hold: 0 });
    }
  }

  // bunting and falling paper
  const flagShape = new THREE.BufferGeometry();
  flagShape.setAttribute('position', new THREE.Float32BufferAttribute([-0.14, 0, 0, 0.14, 0, 0, 0, -0.32, 0], 3));
  flagShape.computeVertexNormals();
  const paints = ['#ffc81f', '#ffffff', '#ff7a59', '#4c6bff'].map((hex) => new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }));
  const flags = [];
  for (let i = 0; i < 44; i++) {
    const flag = new THREE.Mesh(flagShape, paints[i % 4]), t = (i % 22) / 21;
    flag.position.set((t - 0.5) * 13, 5.05 - Math.sin(t * Math.PI) * 0.45 - (i > 21 ? 0.55 : 0), -3.2 - (i > 21 ? 0.4 : 0));
    stage.add(flag); flags.push(flag);
  }
  const paper = new THREE.PlaneGeometry(0.09, 0.055), bits = [];
  for (let i = 0; i < 90; i++) {
    const bit = new THREE.Mesh(paper, paints[i % 4]);
    bit.userData = { x: (random() - 0.5) * 12, y: random() * 7, z: random() * 3 - 2.5, speed: 0.25 + random() * 0.45, turn: random() * 6 };
    stage.add(bit); bits.push(bit);
  }

  let width = 0, height = 0, pointer = 0, clock = 0, last = 0, frame = 0, seen = true;
  const ray = new THREE.Raycaster(), spot = new THREE.Vector2();
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const draw = () => {
    resize();
    // Narrow screens show fewer people, larger; wide screens show more of the stand.
    const across = Math.min(9.2, Math.max(4.3, camera.aspect * 4.6)), tan = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(across / (2 * tan * camera.aspect), 4.5 / (2 * tan));
    camera.position.set(pointer * 0.9 + Math.sin(clock * 0.18) * 0.35, 2.55, distance);
    camera.lookAt(pointer * 0.2, 1.9, -1.2);
    renderer.render(scene, camera);
  };
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    if (last && now - last < 30) return; // about 30 pictures a second is plenty here
    if (!seen || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; clock += dt;
    const wave = ((clock + 6) % 9) * 7 - 9; // a wave crosses the stand every nine seconds
    for (const p of people) {
      p.hold = Math.max(0, p.hold - dt);
      const goal = p.hold > 0 ? 1 : Math.max(0, 1 - Math.abs(p.x - wave + p.y * 0.4) / 1.3);
      p.raise += (goal - p.raise) * Math.min(1, dt * 9);
      p.uniforms.uRaise.value = 0; // everyone keeps their own two arms
      p.arm.visible = false;
      if (p.arm.visible) {
        const k = Math.min(1, p.raise * 3) * 1.25;
        p.arm.scale.set(p.side * k, k, k);
        p.arm.rotation.z = p.side * (-(1 - p.raise) * 2.1) + Math.sin(clock * 8 + p.phase) * 0.14 * p.raise;
      }
      p.card.material.color.copy(CARDS[p.base]).lerp(CARDS[2 - p.base * 2], Math.min(1, p.raise * 1.4));
      p.card.rotation.z = p.tilt - p.side * p.raise * 0.55;
      p.card.position.x = -p.side * p.raise * 0.14;
      p.group.position.y = p.y + Math.sin(clock * 1.8 + p.phase) * 0.012 + p.raise * 0.1;
      p.group.rotation.z = Math.sin(clock * 0.9 + p.phase) * 0.018;
    }
    flags.forEach((flag, i) => { flag.rotation.x = Math.sin(clock * 2 + i) * 0.25; });
    for (const bit of bits) {
      const d = bit.userData;
      bit.position.set(d.x + Math.sin(clock + d.turn) * 0.2, 6 - ((d.y + clock * d.speed) % 7), d.z);
      bit.rotation.set(clock * 2 + d.turn, clock * 1.4, d.turn);
    }
    draw();
  };

  // Pointing at someone, or tapping them, makes them wave.
  const greet = (e) => {
    const rect = canvas.getBoundingClientRect();
    spot.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
    pointer = spot.x * 0.5;
    ray.setFromCamera(spot, camera);
    let best = null, near = 0.14;
    for (const p of people) {
      const head = new THREE.Vector3(p.x, p.y + 0.95, p.group.position.z), gap = ray.ray.distanceSqToPoint(head);
      if (gap < near) { near = gap; best = p; }
    }
    if (best) best.hold = 1.6;
  };
  const watcher = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
  const sizer = new ResizeObserver(() => { resize(); if (still) draw(); });
  watcher.observe(canvas); sizer.observe(canvas);
  if (still) draw();
  else {
    canvas.addEventListener('pointermove', greet); canvas.addEventListener('pointerdown', greet);
    frame = requestAnimationFrame(tick);
  }
  canvas.classList.add('ready');
  return () => {
    cancelAnimationFrame(frame); watcher.disconnect(); sizer.disconnect();
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    renderer.dispose(); renderer.forceContextLoss();
  };
}
