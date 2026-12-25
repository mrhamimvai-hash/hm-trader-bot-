import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.62, 0.68, 0.42).normalize();
export const HAZE = new THREE.Color(0.60, 0.75, 0.88);

/** the sky of a bright day, baked once into a cube map (cheap on phones): the clouds come from a photograph (tex/sky), the blue and the haze are painted */
export function makeSky(renderer, scene, clouds) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, haze: { value: HAZE }, land: { value: 0 }, tS: { value: clouds } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze; uniform float land; uniform sampler2D tS;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++){ s += a * n(p); p = p * 2.07 + 11.3; a *= .5; } return s; }
      void main(){
        vec3 v = normalize(d); float up = max(v.y, 0.), s = max(dot(v, sun), 0.);
        vec3 c = mix(haze, vec3(.055, .235, .66), pow(smoothstep(0., .8, up), .55));
        float az = atan(v.x, v.z) / 3.14159265 + .37, el = asin(clamp(v.y, -1., 1.)), row = (el - .012) / 1.28; // the picture goes round twice; its clouds end before its edges
        az = fract(az); vec3 q = textureLod(tS, vec2(az, clamp(row, .002, .998)), 0.).rgb;
        float cl = smoothstep(.10, .62, q.r / max(q.b, .02)) * smoothstep(-.01, .03, row) * smoothstep(1., .86, row) * smoothstep(.0, .035, az) * smoothstep(1., .965, az), lum = dot(q, vec3(.3, .5, .2)); vec3 white = mix(vec3(.60, .68, .80), vec3(1.42, 1.38, 1.30), smoothstep(.30, .95, lum));
        white = mix(haze * 1.12, white, smoothstep(-.02, .30, up)); c = mix(c, white, cl * mix(.55, .97, smoothstep(0., .25, up)));
        c += vec3(1., .82, .55) * pow(s, 8.) * .16 + vec3(1., .9, .7) * pow(s, 120.) * .8; c += vec3(1., .93, .78) * smoothstep(.9992, .9997, s) * 30. * (1. - cl * .8);
        if (v.y < 0.) c = mix(haze, haze * .55, smoothstep(0., -.4, v.y));
        if (land > .5) { float a = atan(v.x, v.z), t = .05 + .09 * fbm(vec2(a * 5. + 9., 1.)) + .05 * n(vec2(a * 31., 4.)); vec3 wood = mix(vec3(.035, .05, .022), vec3(.10, .12, .055), n(vec2(a * 60., v.y * 70.))); c = mix(c, wood, smoothstep(t, t - .025, v.y)); if (v.y < 0.) c = mix(vec3(.13, .125, .07), vec3(.07, .062, .04), smoothstep(0., -.6, v.y)); }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const box = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat), sky = new THREE.Scene(); sky.add(box);
  const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(0.1, 50, target).update(renderer, sky);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(target.texture);
  // what shines on a vehicle: the same sky, but with trees and dark ground around it
  mat.uniforms.land.value = 1; const round = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType }); new THREE.CubeCamera(0.1, 50, round).update(renderer, sky); scene.userData.round = pm.fromCubemap(round.texture).texture; round.dispose(); pm.dispose();
  renderer.toneMapping = tone; box.geometry.dispose(); mat.dispose();
  scene.background = target.texture; scene.environment = env.texture; scene.environmentIntensity = 0.62;
  scene.fog = new THREE.FogExp2(HAZE.clone().multiplyScalar(0.97), 0.0042);
}

export function makeSun(scene, quality) {
  const sun = new THREE.DirectionalLight(0xffeccb, 3.9); sun.castShadow = quality.shadow > 0;
  const c = sun.shadow.camera, r = quality.shadowRange; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 190;
  sun.shadow.mapSize.setScalar(quality.shadow || 512); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight(0xc4dcf2, 0x6d7440, 0.6));
  const texel = (r * 2) / (quality.shadow || 512), right = new THREE.Vector3().crossVectors(SUN, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, SUN), t = new THREE.Vector3();
  /** keep the shadow box on the player, moving in whole shadow-map pixels so edges do not shimmer */
  sun.userData.follow = (p, f) => {
    t.set(p.x + f.x * r * 0.55, p.y, p.z + f.z * r * 0.55); const a = Math.round(t.dot(right) / texel) * texel - t.dot(right), b = Math.round(t.dot(up) / texel) * texel - t.dot(up);
    t.addScaledVector(right, a).addScaledVector(up, b); sun.target.position.copy(t); sun.position.copy(t).addScaledVector(SUN, 95);
  };
  return sun;
}

export function makeWater(scene, depthTex, normals, size = 480) {
  const n = normals.clone(); n.needsUpdate = true; n.repeat.set(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1d4a47, roughness: 0.09, metalness: 0.0, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, envMapIntensity: 1.6 });
  const u = { time: { value: 0 }, depthMap: { value: depthTex } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float time; uniform sampler2D depthMap;')
      .replace('#include <normal_fragment_maps>', `vec3 w1 = texture2D(normalMap, vW.xz * .055 + time * vec2(.012, .009)).xyz * 2. - 1., w2 = texture2D(normalMap, vW.zx * .13 - time * vec2(.017, .011)).xyz * 2. - 1.;
        vec3 wn = normalize(vec3((w1.xy + w2.xy) * .16, 1.)); normal = normalize((viewMatrix * vec4(wn.x, wn.z, wn.y, 0.)).xyz);`)
      .replace('#include <map_fragment>', `vec2 duv = vW.xz / ${size.toFixed(1)} + .5; float g = (duv.x < 0. || duv.y < 0. || duv.x > 1. || duv.y > 1.) ? -5. : texture2D(depthMap, duv).r * 16. - 6.;
        float dep = clamp(-g, 0., 5.), foam = smoothstep(.42, .0, dep + sin(time * .8 + vW.x * .35 + vW.z * .28) * .13 + (texture2D(normalMap, vW.xz * .21 + time * .01).x - .5) * .55);
        diffuseColor.rgb = mix(vec3(.15, .27, .21), vec3(.025, .085, .10), smoothstep(0., 3.5, dep)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85), foam * .75); diffuseColor.a = max(smoothstep(-.05, 1.9, dep) * .93, foam * .8);`);
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), mat); m.renderOrder = 2; scene.add(m);
  return t => { u.time.value = t; };
}
