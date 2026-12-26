import {
  ACESFilmicToneMapping,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Shape,
  SphereGeometry,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const CAMERA_Z = 12;
const FIELD_OF_VIEW = 35;

// x and y go from -1 to 1 across the visible area, so a layout fits any screen shape.
const LAYOUTS = {
  hero: [
    { x: -0.8, y: 0.5, z: -1, size: 0.6, look: "lime", dots: true },
    { x: 0.8, y: 0.52, z: -1.5, size: 0.6, look: "chrome", flip: true },
    { x: -0.61, y: 0.2, z: -5, size: 0.4, look: "black", flip: true },
    { x: 0.61, y: 0.18, z: -5, size: 0.4, look: "white", dots: true },
  ],
  // On a narrow screen a pair sits above the headline, where there is no text to cover.
  heroNarrow: [
    { x: -0.09, y: 0.74, z: -1, size: 0.34, look: "lime", dots: true },
    { x: 0.13, y: 0.79, z: -3, size: 0.34, look: "chrome", flip: true },
  ],
  auth: [
    { x: -0.5, y: 0.72, z: -1, size: 0.85, look: "lime", dots: true },
    { x: 0.62, y: 0.62, z: -3, size: 0.8, look: "black", flip: true },
    { x: -0.62, y: -0.42, z: -3, size: 0.75, look: "chrome" },
    { x: 0.6, y: -0.5, z: -1.5, size: 0.7, look: "black", dots: true, flip: true },
  ],
  closing: [
    { x: -0.78, y: 0.2, z: -1, size: 1.1, look: "lime", dots: true },
    { x: 0.8, y: -0.1, z: -1, size: 1.1, look: "chrome", flip: true },
  ],
  empty: [
    { x: -0.28, y: 0.02, z: 0, size: 1.35, look: "lime", dots: true },
    { x: 0.42, y: 0.12, z: -2.5, size: 1.3, look: "black", flip: true },
  ],
};

const LOOKS = {
  // Tone mapping would wash the lime out.
  lime: {
    color: "#a6e000",
    emissive: "#5c8200",
    roughness: 0.32,
    metalness: 0,
    toneMapped: false,
  },
  white: { color: "#c9c9c9", roughness: 0.38, metalness: 0 },
  black: { color: "#101010", roughness: 0.16, metalness: 0.2 },
  chrome: { color: "#e6e6e6", roughness: 0.1, metalness: 1 },
};

/** A rounded speech bubble with its tail at the bottom left. */
function bubbleGeometry() {
  const [w, h, r] = [1.02, 0.6, 0.55];
  const shape = new Shape();
  shape.moveTo(-w + r, h);
  shape.lineTo(w - r, h);
  shape.quadraticCurveTo(w, h, w, h - r);
  shape.lineTo(w, -h + r);
  shape.quadraticCurveTo(w, -h, w - r, -h);
  shape.lineTo(-w + r + 0.1, -h);
  shape.quadraticCurveTo(-w + 0.25, -h - 0.02, -w - 0.2, -h - 0.22);
  shape.quadraticCurveTo(-w, -h + 0.05, -w, h - r);
  shape.quadraticCurveTo(-w, h, -w + r, h);
  // The wide bevel is what makes the bubble look inflated.
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelThickness: 0.34,
    bevelSize: 0.36,
    bevelSegments: 16,
    curveSegments: 28,
  });
  geometry.center();
  return geometry;
}

/** Some browsers ignore `failIfMajorPerformanceCaveat`, so the name of the GPU is checked too. */
function isSoftwareRendered(context) {
  const info = context.getExtension("WEBGL_debug_renderer_info");
  const name = context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Draws a layout inside `container` and returns a function that removes it, or null without a GPU. */
export function startBubbleScene(container, layoutName) {
  // With software rendering the animation would only slow the page down, so it is left out.
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!context || isSoftwareRendered(context)) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  container.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50);
  camera.position.z = CAMERA_Z;
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.03);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();

  // One strong light from the top left gives the bubbles a dark side.
  const light = new DirectionalLight("#ffffff", 2.2);
  light.position.set(-4, 6, 5);
  scene.add(light);
  scene.environmentIntensity = 0.55;

  const bubble = bubbleGeometry();
  const dot = new SphereGeometry(0.15, 24, 16);
  const materials = Object.fromEntries(
    Object.entries(LOOKS).map(([name, look]) => [
      name,
      new MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.08 }),
    ]),
  );
  const world = new Group();
  scene.add(world);

  let items = [];
  let currentLayout;
  function build(name) {
    if (name === currentLayout) return;
    currentLayout = name;
    world.clear();
    items = LAYOUTS[name].map((spec, index) => {
      const group = new Group();
      const body = new Mesh(bubble, materials[spec.look]);
      // The tail points towards whoever is talking.
      if (spec.flip) body.scale.x = -1;
      group.add(body);
      const dots = spec.dots
        ? [-0.5, 0, 0.5].map((x) => {
            const mesh = new Mesh(dot, materials[spec.look === "black" ? "white" : "black"]);
            mesh.position.set(x, 0, 0.4);
            group.add(mesh);
            return mesh;
          })
        : [];
      world.add(group);
      return { ...spec, group, dots, phase: index * 1.7 };
    });
  }

  let halfHeight = 1;
  let aspect = 1;
  function resize() {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    aspect = clientWidth / clientHeight;
    halfHeight = Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    build(layoutName === "hero" && clientWidth <= 1180 ? "heroNarrow" : layoutName);
    if (!frame) draw(performance.now());
  }

  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  const startedAt = performance.now();
  let frame = 0;

  function draw(now) {
    const time = isStill ? 0 : (now - startedAt) / 1000;
    eased.x += (pointer.x - eased.x) * 0.05;
    eased.y += (pointer.y - eased.y) * 0.05;
    world.rotation.set(eased.y * 0.08, eased.x * 0.12, 0);
    for (const { group, dots, phase, x, y, z, size, flip } of items) {
      const enter = isStill
        ? 1
        : 1 - (1 - Math.min(1, Math.max(0, time - phase * 0.08) / 1.3)) ** 4;
      const reach = (CAMERA_Z - z) * halfHeight;
      group.position.set(
        x * reach * aspect,
        y * reach + Math.sin(time * 0.7 + phase) * 0.16,
        z - (1 - enter) * 9,
      );
      group.rotation.set(
        Math.sin(time * 0.5 + phase) * 0.16 + eased.y * 0.45,
        (flip ? -0.45 : 0.45) +
          Math.sin(time * 0.4 + phase) * 0.28 +
          eased.x * 0.6 +
          (1 - enter) * 4,
        Math.cos(time * 0.45 + phase) * 0.09,
      );
      group.scale.setScalar(size * Math.max(0.001, enter));
      dots.forEach((mesh, index) => {
        mesh.position.y = Math.max(0, Math.sin(time * 3.2 - index * 0.7)) * 0.16;
      });
    }
    renderer.render(scene, camera);
  }

  // A device that cannot keep up gets a still picture instead of a slow page.
  let isTooSlow = false;
  let slowFrames = 0;
  let lastFrameAt = 0;
  function loop(now) {
    frame = requestAnimationFrame(loop);
    draw(now);
    const hasEntered = now - startedAt > 2000;
    const gap = lastFrameAt ? now - lastFrameAt : 0;
    lastFrameAt = now;
    slowFrames = hasEntered && gap > 50 ? slowFrames + 1 : 0;
    if (slowFrames >= 20) {
      isTooSlow = true;
      update();
    }
  }
  let isOnScreen = true;
  // Nothing is drawn while the scene is scrolled away or the tab is in the background.
  function update() {
    const shouldRun = isOnScreen && !document.hidden && !isStill && !isTooSlow;
    if (shouldRun && !frame) frame = requestAnimationFrame(loop);
    if (!shouldRun && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrameAt = 0;
    }
  }
  const onPointer = ({ clientX, clientY }) => {
    pointer.x = (clientX / innerWidth) * 2 - 1;
    pointer.y = (clientY / innerHeight) * 2 - 1;
  };

  const sizes = new ResizeObserver(resize);
  sizes.observe(container);
  const visibility = new IntersectionObserver(([entry]) => {
    isOnScreen = entry.isIntersecting;
    update();
  });
  visibility.observe(container);
  document.addEventListener("visibilitychange", update);
  window.addEventListener("pointermove", onPointer, { passive: true });
  resize();
  update();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    visibility.disconnect();
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("pointermove", onPointer);
    bubble.dispose();
    dot.dispose();
    Object.values(materials).forEach((material) => material.dispose());
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
