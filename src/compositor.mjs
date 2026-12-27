// Typeset text once at resize, then composite
// its sprites in a single batch per plane. The lake samples the sky texture
// directly. No per-frame bitmap copy, font shaping or GPU readback.
export function lakeBatch(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    stencil: false,
    depth: false,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type, source) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
    layout(location=0) in vec4 box;
    layout(location=1) in vec4 region;
    layout(location=2) in vec2 paint;
    uniform vec2 viewport;
    out vec2 uv; flat out vec2 dims;
    flat out int imageID;
    flat out float alpha;
    void main() {
      vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
      vec2 p=(box.xy+corner*box.zw)/viewport;
      gl_Position=vec4(p*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      dims=box.zw;uv=region.xy+corner*region.zw;
      imageID=int(paint.x);
      alpha=paint.y;
    }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    uniform sampler2D back,mid,nearby,moon,marks,reflection,scene,columns;
    uniform vec2 viewport,surfaceSize; uniform float strength; flat in vec2 dims;
    in vec2 uv;
    flat in int imageID;
    flat in float alpha;
    out vec4 color;
    void main() {
      if (imageID==0) color=texture(back,uv);
      else if (imageID==1) color=texture(mid,uv);
      else if (imageID==2) color=texture(nearby,uv);
      else if (imageID==3) color=texture(moon,uv);
      else if (imageID==4) color=texture(marks,uv);
      else if (imageID==5) color=texture(reflection,vec2(uv.x,1.-uv.y));
      else if (imageID==6) {
        vec3 a=vec3(7.,12.,28.),b=vec3(28.,36.,64.),c=vec3(71.,67.,98.);
        color=vec4((uv.y<.52 ? mix(a,b,uv.y/.52) : mix(b,c,(uv.y-.52)/.48))/255.,1.);
      } else if (imageID==7) {
        color=vec4(1.,.847,.647,1.)*.286*max(0.,1.-length(2.*uv-1.));
      }
      else if (imageID==11) color=texture(columns,uv);
      else if (imageID==9) {
        color=texture(scene,vec2(uv.x,1.-uv.y));
      } else if (imageID==10) {
        // Distance to the nearest edge and the normal at the rounded lip.
        vec2 p=uv-dims*.5;
        vec2 q=abs(p)-dims*.5+alpha;
        vec2 d=max(q,vec2(0.));
        float inside=alpha-length(d)-min(max(q.x,q.y),0.);
        if(inside<0.) discard;
        vec2 n=length(d)>.001 ? normalize(d)*sign(p) :
          (q.x>q.y ? vec2(sign(p.x),0.) : vec2(0.,sign(p.y)));
        float rim=1.-smoothstep(0.,clamp(.7*alpha,5.,14.),inside);
        float bevel=sqrt(rim);
        vec2 at=gl_FragCoord.xy/surfaceSize;
        vec2 normal=n*vec2(1.,-1.);
        vec2 px=1./viewport;
        float lens=strength;
        vec2 ref=at-px*lens*(normal*(bevel*min(8.,.46*alpha)+.35*rim)+
          p*vec2(1.,-1.)*.012);
        vec3 rgb=texture(scene,ref).rgb;
        if(rim>.002) {
          vec2 sep=px*normal*(.68*rim*lens);
          rgb.r=texture(scene,ref+sep).r;
          rgb.b=texture(scene,ref-sep).b;
          float hit=pow(abs(dot(n,vec2(.53,.848))),5.);
          rgb+=vec3(.81,.92,1.)*rim*(.028+.067*hit)*strength;
        }
        color=vec4(rgb,1.);
        return;
      }
      else {
        vec4 a=vec4(11.,21.,37.,48.),b=vec4(12.,22.,39.,52.),c=vec4(6.,12.,20.,188.);
        color=(uv.y<.74 ? mix(a,b,uv.y/.74) : mix(b,c,(uv.y-.74)/.26))/255.;
        color.rgb*=color.a;
      }
      color*=alpha;
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error("Lake compositor unavailable");
  gl.useProgram(program);
  const viewport = gl.getUniformLocation(program, "viewport");
  const frame = gl.createFramebuffer();
  function newTexture(i) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    return tex;
  }
  const images = ["back", "mid", "nearby", "moon", "marks", "reflection", "scene", "columns"].map(
    (name, i) => {
      gl.uniform1i(gl.getUniformLocation(program, name), i);
      return newTexture(i);
    },
  );
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // Bounded scratch for glints, shoreline and up to six pairs of ripples.
  const batch = new Float32Array(12288 * 10);
  gl.bufferData(gl.ARRAY_BUFFER, batch.byteLength, gl.STREAM_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 4, gl.FLOAT, false, 40, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(6 / 255, 12 / 255, 20 / 255, 1);
  let count = 0,
    w,
    h,
    top,
    height;
  function flush() {
    if (!count) return;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch, 0, count * 10);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    count = 0;
  }
  function quad(id, x, y, width, height, a = 1, u = 0, v = 0, du = 1, dv = 1) {
    if (count * 10 === batch.length) flush();
    let i = count++ * 10;
    batch[i++] = x;
    batch[i++] = y;
    batch[i++] = width;
    batch[i++] = height;
    batch[i++] = u;
    batch[i++] = v;
    batch[i++] = du;
    batch[i++] = dv;
    batch[i++] = id;
    batch[i] = a;
  }
  function setup(width, band, water) {
    w = width;
    h = band;
    top = water;
    height = Math.round((canvas.height * water) / band);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, images[5]);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      canvas.width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, images[5], 0);
    if (
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE ||
      gl.getError() !== gl.NO_ERROR
    )
      throw Error("Lake texture setup failed");
    allocate();
  }
  function begin(cx, cy, r) {
    // Avoid even an inactive sampler pointing at the current render target.
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, images[4]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, canvas.width, height);
    gl.uniform2f(viewport, w, top);
    quad(6, 0, 0, w, top);
    quad(7, cx - r, cy - r, 2 * r, 2 * r);
  }
  function reflect() {
    flush();
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, images[4]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, whole);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, images[5]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewport, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    quad(5, 0, 0, w, top);
  }
  // Offscreen scene texture stays entirely on the GPU. Reuse the instance
  // buffer to sample it once per visible glass panel, after the water pass.
  const whole = gl.createFramebuffer();
  const resolution = gl.getUniformLocation(program, "surfaceSize");

  const depth = gl.getUniformLocation(program, "strength");
  function allocate() {
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, images[6]);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      canvas.width,
      canvas.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, whole);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, images[6], 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Scene allocation");
    gl.uniform2f(resolution, canvas.width, canvas.height);
  }
  function finish(rects, power) {
    flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, images[6]);

    gl.uniform1f(depth, power);
    gl.disable(gl.BLEND);
    quad(9, 0, 0, w, h);
    if (power > 0.001) for (const [x, y, d, e, r] of rects) quad(10, x, y, d, e, r, 0, 0, d, e);
    flush();
    gl.enable(gl.BLEND);
  }
  function atlas(unit, image, release = true, texture = images[unit]) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    // Upload consumes the pixels synchronously. Return the scratch backing
    // immediately, even if Chromium keeps the JS canvas alive for a while.
    if (release) image.width = image.height = 1;
  }
  // A split or resize only needs an extra set of ridges during preparation.
  // Keep the old set bound until all three new layers are ready to display.
  function stage(i, image) {
    const texture = newTexture(i);
    atlas(i, image, true, texture);
    gl.bindTexture(gl.TEXTURE_2D, images[i]);
    return texture;
  }
  function finishStage(textures, commit) {
    textures.forEach((texture, i) => {
      if (!commit) {
        gl.deleteTexture(texture);
        return;
      }
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.deleteTexture(images[i]);
      images[i] = texture;
    });
  }
  canvas.addEventListener("webglcontextlost", () => self.postMessage("fallback"));
  return { setup, begin, quad, reflect, flush, finish, atlas, stage, finishStage };
}
