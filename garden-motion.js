/* Animate the character cutout without changing its artwork between poses. */
window.createGardenMotion = function (canvas, image, scene) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
  if (!gl) return { reset() {}, stop() {} };

  const vertex = `
    attribute vec2 point;
    varying vec2 uv;
    void main() {
      uv = point * vec2(.5, -.5) + .5;
      gl_Position = vec4(point, 0., 1.);
    }`;
  const fragment = `
    precision mediump float;
    varying vec2 uv;
    uniform sampler2D artwork;
    uniform vec4 motion; // arm swing, breeze, blink, smile
    uniform vec4 stride; // left foot, right foot, torso lift, weight shift

    vec3 blinkEye(vec2 p, vec2 eye, vec3 original) {
      float x = (p.x - eye.x) / .048;
      float y = (p.y - eye.y) / .018;
      float eyeArea = (1. - smoothstep(.78, 1.16, length(vec2(x, y)))) * motion.z;
      vec3 lid = texture2D(artwork, vec2(p.x, eye.y - .022 + y * .005)).rgb;
      float lash = (1. - smoothstep(.06, .2, abs(y - .33 + .24 * x * x)));
      return mix(original, mix(lid, lid * .38, lash), eyeArea);
    }

    void main() {
      vec2 p = vec2(uv.x, uv.y * 1.08);
      float footSide = smoothstep(.45, .49, p.x);
      float side = smoothstep(.4, .6, p.x) * 2. - 1.;
      float feet = smoothstep(.873, .98, p.y);
      p.y -= feet * mix(stride.x, stride.y, footSide);
      p.y += stride.z * (1. - feet);
      p.x -= stride.w * (1. - smoothstep(.78, .98, p.y));

      float skirt = smoothstep(.49, .83, p.y) * (1. - smoothstep(.87, .95, p.y));
      float arm = smoothstep(.12, .24, abs(p.x - .5)) *
        smoothstep(.30, .56, p.y) * (1. - smoothstep(.59, .69, p.y));
      p.y += arm * side * motion.x * .023;
      p.x += arm * motion.x * .010 + skirt * (motion.x * .011 + motion.y * .003);
      p.x += motion.y * .006 * (1. - smoothstep(.11, .3, p.y));

      vec2 mouth = (p - vec2(.51, .215)) / vec2(.076, .023);
      float smile = (1. - smoothstep(.45, 1.1, length(mouth))) * motion.w;
      p.x -= mouth.x * smile * .011;
      p.y += abs(mouth.x) * smile * .009;
      if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) {
        gl_FragColor = vec4(0.);
        return;
      }
      vec4 color = texture2D(artwork, p);
      color.rgb = blinkEye(p, vec2(.442, .158), color.rgb);
      color.rgb = blinkEye(p, vec2(.563, .154), color.rgb);
      float blush = exp(-dot((p - vec2(.423, .194)) * vec2(29., 59.), (p - vec2(.423, .194)) * vec2(29., 59.)));
      vec2 cheek = (p - vec2(.594, .193)) * vec2(29., 59.);
      blush += exp(-dot(cheek, cheek));
      color.rgb = mix(color.rgb, vec3(.98, .40, .50), blush * (.10 + .22 * motion.w));
      gl_FragColor = color;
    }`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return { reset() {}, stop() {} };
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program, 'point');
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(point);
  const motion = gl.getUniformLocation(program, 'motion');
  const stride = gl.getUniformLocation(program, 'stride');
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let frame;
  let start;
  let tapped;
  let loaded = false;
  let running = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const actor = scene.querySelector('.garden-character');
  // Depths describe contact points on the path. Each foot holds its depth
  // until the opposite foot is down, so stance and forward travel agree.
  const leftSteps = [[.6, 1.24, .37], [1.9, 2.54, .76], [3.31, 3.91, 1]];
  const rightSteps = [[0, .6, .18], [1.24, 1.9, .57], [2.54, 3.31, .94], [3.91, 4.2, 1]];

  function smooth(progress) {
    return progress * progress * (3 - 2 * progress);
  }

  function footAt(time, steps, depth, scale) {
    let planted = 0;
    for (const [liftAt, landAt, contact] of steps) {
      if (time < liftAt) break;
      if (time < landAt) {
        const phase = (time - liftAt) / (landAt - liftAt);
        const reach = planted + (contact - planted) * smooth(phase);
        const lift = Math.pow(Math.sin(Math.PI * phase), 1.6) * .018;
        return (reach - depth) * .32 / scale - lift;
      }
      planted = contact;
    }
    return (planted - depth) * .32 / scale;
  }

  function tick(now) {
    const elapsed = Math.max(0, (now - start) / 1000);
    const time = Math.min(elapsed / 4.2, 1);
    // Cruise through the middle of the path and ease to a stop.
    const depth = time + time * time - time * time * time;
    const scale = .56 + .44 * depth;
    const left = footAt(elapsed, leftSteps, depth, scale);
    const right = footAt(elapsed, rightSteps, depth, scale);
    const settle = 1 - smooth(Math.max(0, (time - .78) / .22));
    const swing = Math.max(-1, Math.min(1, (right - left) * 13)) * settle;
    const rise = Math.max(0, -Math.min(left, right) * .095) * settle;
    if (scene.classList.contains('is-tapped')) tapped ??= now;
    const reaction = tapped === undefined ? 0 : (now - tapped) / 1000;
    const idleBlink = Math.pow(Math.max(0, 1 - Math.abs(elapsed % 4.8 - 3.85) / .15), 1.8);
    const happyBlink = Math.max(0, 1 - Math.abs(reaction - .23) / .20);
    const smile = Math.min(1, reaction * 5);
    gl.uniform4f(motion, swing, Math.sin(elapsed * 2.1), Math.max(idleBlink, happyBlink), smile);
    gl.uniform4f(stride, left, right, rise, swing * .008);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!scene.classList.contains('has-motion')) {
      if (gl.getError() !== gl.NO_ERROR) return;
      scene.classList.add('has-motion');
    }
    if (time < 1) {
      actor.style.setProperty('--walk-distance', `${(depth - 1) * 32}%`);
      actor.style.setProperty('--walk-scale', scale);
    } else if (actor.style.getPropertyValue('--walk-scale')) {
      actor.style.removeProperty('--walk-distance');
      actor.style.removeProperty('--walk-scale');
    }
    frame = requestAnimationFrame(tick);
  }

  function reset() {
    cancelAnimationFrame(frame);
    running = true;
    start = performance.now();
    tapped = undefined;
    if (loaded && !reducedMotion.matches) {
      frame = requestAnimationFrame(tick);
    }
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    scene.classList.remove('has-motion');
    actor.style.removeProperty('--walk-distance');
    actor.style.removeProperty('--walk-scale');
  }

  image.decode().then(() => {
    canvas.width = image.naturalWidth;
    canvas.height = Math.round(image.naturalHeight * 1.08);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    loaded = gl.getError() === gl.NO_ERROR;
    if (running && loaded && !reducedMotion.matches) frame = requestAnimationFrame(tick);
  }).catch(() => {});

  canvas.addEventListener('webglcontextlost', () => {
    stop();
    loaded = false;
  });

  return { reset, stop };
};
