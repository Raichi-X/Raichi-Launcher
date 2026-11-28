import { useEffect, useRef } from 'react';

export type WorldPreset = 'meadow' | 'cherry' | 'mountains' | 'nether' | 'end';

export const worldPresets: { id: WorldPreset; label: string }[] = [
  { id: 'meadow', label: 'Meadow · 1.21' },
  { id: 'cherry', label: 'Cherry Grove · 26.1' },
  { id: 'mountains', label: 'Mountains · 26.2' },
  { id: 'nether', label: 'Nether · 26.3' },
  { id: 'end', label: 'The End · 1.21' },
];

const panoramaFamily: Record<WorldPreset, string> = {
  meadow: '1.21',
  cherry: '26.1',
  mountains: '26.2',
  nether: '26.3',
  end: '1.21',
};

// Each Mojang panorama family has a different composition. Choose a calm
// horizon view per family instead of making every page open on a nearby tree.
const panoramaInitialYaw: Record<string, number> = {
  '1.21': Math.PI / 2,       // distant river and night horizon
  '26.1': Math.PI,           // open cherry grove and valley
  '26.2': 0.18,              // cave pool with the most readable depth
  '26.3': Math.PI / 2,       // open autumn valley
};
const panoramaStillFace: Record<string, number> = { '1.21': 1, '26.1': 2, '26.2': 0, '26.3': 1 };

// Minecraft's panorama_0..5 order is front, right, back, left, up, down.
// WebGL expects cube faces in +X, -X, +Y, -Y, +Z, -Z order.
const panoramaFaceTargets = [
  4, // panorama_0 -> +Z (front)
  0, // panorama_1 -> +X (right)
  5, // panorama_2 -> -Z (back)
  1, // panorama_3 -> -X (left)
  2, // panorama_4 -> +Y (up)
  3, // panorama_5 -> -Y (down)
] as const;

const vertexSource = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const fragmentSource = `
precision mediump float;
varying vec2 vUv;
uniform samplerCube uPanorama;
uniform float uAspect;
uniform float uYaw;
void main() {
  vec2 screen = vUv * 2.0 - 1.0;
  // vUv follows WebGL's bottom-up framebuffer coordinates. Keeping screen.y
  // positive here makes the panorama's horizon and sky upright.
  vec3 direction = normalize(vec3(screen.x * uAspect, screen.y, 1.16));
  float yaw = uYaw;
  mat3 turn = mat3(
    cos(yaw), 0.0, -sin(yaw),
    0.0, 1.0, 0.0,
    sin(yaw), 0.0, cos(yaw)
  );
  gl_FragColor = textureCube(uPanorama, turn * direction);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const item = gl.createShader(type);
  if (!item) throw new Error('Could not create panorama shader.');
  gl.shaderSource(item, source);
  gl.compileShader(item);
  if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(item) || 'Panorama shader did not compile.';
    gl.deleteShader(item);
    throw new Error(message);
  }
  return item;
}

function loadFace(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('A Minecraft panorama face could not be loaded.'));
    image.src = url;
  });
}

/** A fixed, non-interactive Minecraft title-screen panorama. The player preview stays separate. */
export function WorldScene({ scene, className = '', label = 'Minecraft panorama', autoRotate = true, reducedMotion = false, still = false }: {
  scene: WorldPreset; className?: string; label?: string; autoRotate?: boolean; reducedMotion?: boolean; still?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (still) return;
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!canvas || !gl) return;
    delete canvas.dataset.failed;
    let disposed = false;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let texture: WebGLTexture | null = null;
    let positionLocation = -1;
    let panoramaLocation: WebGLUniformLocation | null = null;
    let aspectLocation: WebGLUniformLocation | null = null;
    let yawLocation: WebGLUniformLocation | null = null;
    let renderWidth = 1;
    let renderHeight = 1;
    let animationFrame = 0;
    let lastDraw = 0;
    let yaw = panoramaInitialYaw[panoramaFamily[scene]] ?? 0.18;
    let inView = true;
    let focused = document.hasFocus();
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canAnimate = () => autoRotate && !reducedMotion && !disposed && inView && focused && document.visibilityState === 'visible' && !reducedMotionQuery.matches;
    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      renderWidth = Math.max(1, Math.round(rect.width * ratio));
      renderHeight = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
        canvas.width = renderWidth;
        canvas.height = renderHeight;
      }
    };
    const draw = (currentYaw = yaw) => {
      if (!gl || !program || !buffer || disposed) return;
      gl.viewport(0, 0, renderWidth, renderHeight);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
      gl.uniform1i(panoramaLocation, 0);
      gl.uniform1f(aspectLocation, renderWidth / renderHeight);
      gl.uniform1f(yawLocation, currentYaw);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const stopAnimation = () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      lastDraw = 0;
    };
    const animate = (now: number) => {
      animationFrame = 0;
      if (!canAnimate()) return;
      // Restrained horizontal movement only; never tilt or respond to pointer drag.
      if (!lastDraw || now - lastDraw >= 1000 / 12) {
        const delta = lastDraw ? Math.min((now - lastDraw) / 1000, 0.1) : 0;
        lastDraw = now;
        yaw += delta * 0.022;
        draw(yaw);
      }
      animationFrame = requestAnimationFrame(animate);
    };
    const syncAnimation = () => {
      stopAnimation();
      if (canAnimate() && program && texture) animationFrame = requestAnimationFrame(animate);
      else draw(yaw);
    };
    const resize = new ResizeObserver(() => { syncCanvasSize(); draw(yaw); });
    resize.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncAnimation(); });
    intersection.observe(canvas);
    const onVisibility = () => syncAnimation();
    const onFocus = () => { focused = true; syncAnimation(); };
    const onBlur = () => { focused = false; syncAnimation(); };
    const onResize = () => { syncCanvasSize(); draw(yaw); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    reducedMotionQuery.addEventListener('change', onVisibility);
    const initialize = async () => {
      try {
        const root = new URL('./art/panoramas/' + panoramaFamily[scene] + '/', document.baseURI);
        const faces = await Promise.all([0, 1, 2, 3, 4, 5].map(index => loadFace(new URL('panorama_' + index + '.png', root).toString())));
        if (disposed) return;
        const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
        const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
        program = gl.createProgram();
        if (!program) throw new Error('Could not create panorama program.');
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Could not link panorama program.');
        positionLocation = gl.getAttribLocation(program, 'aPosition');
        panoramaLocation = gl.getUniformLocation(program, 'uPanorama');
        aspectLocation = gl.getUniformLocation(program, 'uAspect');
        yawLocation = gl.getUniformLocation(program, 'uYaw');
        buffer = gl.createBuffer();
        texture = gl.createTexture();
        if (!buffer || !texture) throw new Error('Could not create panorama texture.');
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        faces.forEach((face, index) => gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + panoramaFaceTargets[index], 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face));
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        syncCanvasSize();
        draw(yaw);
        syncAnimation();
      } catch {
        if (!disposed) canvas.dataset.failed = 'true';
      }
    };
    void initialize();
    return () => {
      disposed = true;
      stopAnimation();
      intersection.disconnect();
      resize.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      reducedMotionQuery.removeEventListener('change', onVisibility);
      if (buffer) gl.deleteBuffer(buffer);
      if (texture) gl.deleteTexture(texture);
      if (program) gl.deleteProgram(program);
    };
  }, [scene, autoRotate, reducedMotion, still]);

  const family = panoramaFamily[scene];
  const fallback = new URL(`./art/panoramas/${family}/panorama_${panoramaStillFace[family] ?? 0}.png`, document.baseURI).toString();
  return <div className={'world-scene world-scene-' + scene + ' ' + className} data-scene={scene} style={{ backgroundImage: 'url("' + fallback + '")' }} role={still?'img':undefined} aria-label={still?label:undefined}>
    {!still&&<canvas ref={canvasRef} aria-label={label} role="img" />}
  </div>;
}
