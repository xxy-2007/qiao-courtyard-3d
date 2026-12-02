'use strict';
(function () {
 const THREE = globalThis.THREE;
 const LOADERS = globalThis.THREE_LOADERS || {};
 if (!THREE) return;

 const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

 function buildViewMatrix(eye, target, azimuth) {
  const zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  const z0 = zx / zl, z1 = zy / zl, z2 = zz / zl;
  let xx = z2, xy = 0, xz = -z0;
  let xl = Math.hypot(xx, xy, xz);
  if (xl < 0.001) {
   const a = Number.isFinite(azimuth) ? azimuth : 0;
   xx = Math.cos(a); xy = 0; xz = -Math.sin(a);
   xl = Math.hypot(xx, xy, xz) || 1;
  }
  const x0 = xx / xl, x1 = xy / xl, x2 = xz / xl;
  const y0 = z1 * x2 - z2 * x1;
  const y1 = z2 * x0 - z0 * x2;
  const y2 = z0 * x1 - z1 * x0;
  const dx = x0 * eye[0] + x1 * eye[1] + x2 * eye[2];
  const dy = y0 * eye[0] + y1 * eye[1] + y2 * eye[2];
  const dz = z0 * eye[0] + z1 * eye[1] + z2 * eye[2];
  return [x0, y0, z0, 0, x1, y1, z1, 0, x2, y2, z2, 0, -dx, -dy, -dz, 1];
 }

 function createCourtyardUniforms() {
  return {
   uQiaoTime: { value: 0 },
   uQiaoWetness: { value: 0.22 },
   uQiaoNightAmount: { value: 0 },
   uQiaoWindowEmissive: { value: 0 },
   uQiaoChaseEnabled: { value: 0 },
   uQiaoCutMin: { value: new THREE.Vector3() },
   uQiaoCutMax: { value: new THREE.Vector3() },
   uQiaoRoomCut: { value: 0 },
   uQiaoRoomRoofY: { value: 3 },
   uQiaoStoryReveal: { value: 0 },
   uQiaoSurfaceAtlas: { value: null },
   uQiaoHasSurfaceAtlas: { value: 0 }
  };
 }

 function applyCourtyardShaderHooks(material, uniforms, isDepth) {
  material.onBeforeCompile = function (shader) {
   Object.assign(shader.uniforms, uniforms);
   shader.vertexShader = shader.vertexShader
    .replace(
     '#include <common>',
     `#include <common>
     attribute float aQiaoWind;
     attribute float aQiaoMaterial;
     uniform float uQiaoTime;
     varying vec3 vQiaoWorldPos;
     varying float vQiaoWind;
     varying float vQiaoMaterial;
     ${isDepth ? '' : 'varying vec3 vQiaoNormalRaw;\n     varying vec3 vQiaoSrgb;\n     varying vec4 vQiaoAtlas;\n     varying float vQiaoNear;'}`
    )
    .replace(
     '#include <begin_vertex>',
     `#include <begin_vertex>
     vQiaoWind = aQiaoWind;
     vQiaoMaterial = aQiaoMaterial;
     if (aQiaoWind > 0.5) {
      transformed.x += min(max(transformed.y - 0.25, 0.0) * 0.005, 0.035) * sin(uQiaoTime * 0.9 + transformed.x * 0.55 + transformed.z * 0.3);
     }
     vQiaoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
     ${isDepth ? '' : `vQiaoNormalRaw = normal;
     vQiaoAtlas = vec4(0.0);
     if ((aQiaoMaterial > 4.5 && aQiaoMaterial < 9.5) || (aQiaoMaterial > 1.5 && aQiaoMaterial < 3.5)) {
      vec3 qN = normal / max(length(normal), 0.0001);
      vec3 qAbs = abs(qN);
      vec2 qPlane;
      if (qAbs.y > qAbs.x && qAbs.y > qAbs.z) qPlane = transformed.xz;
      else if (qAbs.x > qAbs.z) qPlane = vec2(transformed.z, transformed.y);
      else qPlane = transformed.xy;
      vec2 qQuad = vec2(0.0);
      vec2 qMeters = qPlane * vec2(0.48, 1.02);
      if (aQiaoMaterial > 1.5 && aQiaoMaterial < 2.5) {
       qQuad = vec2(1.0, 1.0);
       qMeters = qPlane * 0.56;
      } else if ((aQiaoMaterial > 2.5 && aQiaoMaterial < 3.5) || (aQiaoMaterial > 6.5 && aQiaoMaterial < 7.5) || aQiaoMaterial > 8.5) {
       qQuad = vec2(0.0, 1.0);
       qMeters = vec2(qPlane.x * 1.4, qPlane.y * 0.40);
      } else if ((aQiaoMaterial > 5.5 && aQiaoMaterial < 6.5) || (aQiaoMaterial > 7.5 && aQiaoMaterial < 8.5)) {
       qQuad = vec2(1.0, 0.0);
       qMeters = transformed.xz * 0.44;
      }
      vQiaoAtlas = vec4(qMeters, qQuad);
     }
     vQiaoNear = 1.0 - smoothstep(12.0, 58.0, length(cameraPosition - vQiaoWorldPos));`}`
    );

   if (!isDepth) {
    shader.vertexShader = shader.vertexShader.replace(
     '#include <color_vertex>',
     `#include <color_vertex>
     #if defined( USE_COLOR )
      vQiaoSrgb = color;
      vColor.rgb = pow(max(color, vec3(0.0)), vec3(2.2));
     #else
      vQiaoSrgb = vec3(1.0);
     #endif`
    );
   }

   shader.fragmentShader = shader.fragmentShader
    .replace(
     '#include <common>',
     `#include <common>
     uniform float uQiaoTime;
     uniform float uQiaoWetness;
     uniform float uQiaoNightAmount;
     uniform float uQiaoWindowEmissive;
     uniform float uQiaoChaseEnabled;
     uniform vec3 uQiaoCutMin;
     uniform vec3 uQiaoCutMax;
     uniform float uQiaoRoomCut;
     uniform float uQiaoRoomRoofY;
     uniform float uQiaoStoryReveal;
     varying vec3 vQiaoWorldPos;
     varying float vQiaoWind;
     varying float vQiaoMaterial;
     ${isDepth ? '' : `uniform sampler2D uQiaoSurfaceAtlas;
     uniform float uQiaoHasSurfaceAtlas;
     varying vec3 vQiaoNormalRaw;
     varying vec3 vQiaoSrgb;
     varying vec4 vQiaoAtlas;
     varying float vQiaoNear;
     vec3 qiaoSafeNormal(vec3 v) { return v * inversesqrt(max(dot(v, v), 0.0001)); }
     float qiaoGroundHash(vec2 cell) {
      vec2 q = fract(mod(cell, 89.0) * vec2(0.1031, 0.1137));
      q += dot(q, q.yx + 17.13);
      return fract((q.x + q.y) * q.x);
     }
     float qiaoGroundGrain(vec2 p) {
      vec2 c = floor(p), w = fract(p);
      w = w * w * (3.0 - 2.0 * w);
      return mix(
       mix(qiaoGroundHash(c), qiaoGroundHash(c + vec2(1.0, 0.0)), w.x),
       mix(qiaoGroundHash(c + vec2(0.0, 1.0)), qiaoGroundHash(c + 1.0), w.x),
       w.y
      ) - 0.5;
     }
     float qiaoGroundFinish(vec2 p, float nearMix) {
      return 1.0 + 0.19 * qiaoGroundGrain(p * 1.7) + 0.25 * nearMix * qiaoGroundGrain(vec2(p.x * 0.87 + p.y * 0.49, p.y * 0.87 - p.x * 0.49) * 19.0);
     }`}`
    )
    .replace(
     '#include <clipping_planes_fragment>',
     `#include <clipping_planes_fragment>
     vec3 qp = vQiaoWorldPos;
     if (uQiaoRoomCut > 0.5 && qp.y > uQiaoRoomRoofY &&
         qp.x > uQiaoCutMin.x - 0.25 && qp.x < uQiaoCutMax.x + 0.25 &&
         qp.z > uQiaoCutMin.z - 0.25 && qp.z < uQiaoCutMax.z + 0.25) {
      discard;
     }
     if (uQiaoStoryReveal > 0.5 && qp.x > -27.0 && qp.x < -12.0 && qp.z > -34.5 && qp.z < -24.0 && qp.y > 1.25) {
      discard;
     }
     if (uQiaoChaseEnabled > 0.5 &&
         qp.x > uQiaoCutMin.x && qp.x < uQiaoCutMax.x &&
         qp.z > uQiaoCutMin.z && qp.z < uQiaoCutMax.z &&
         qp.y > mix(max(0.95, uQiaoCutMin.y), uQiaoCutMin.y, step(0.5, uQiaoRoomCut)) &&
         qp.y < uQiaoCutMax.y) {
      if (uQiaoRoomCut < 0.5 || qp.y > uQiaoRoomRoofY ||
          qp.x < uQiaoCutMin.x + 0.60 || qp.x > uQiaoCutMax.x - 0.60 ||
          qp.z < uQiaoCutMin.z + 0.60 || qp.z > uQiaoCutMax.z - 0.60) {
       discard;
      }
     }`
    );

   if (!isDepth) {
    shader.fragmentShader = shader.fragmentShader
     .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float qm = vQiaoMaterial;
      if (vQiaoWind < 0.0 && vQiaoWind >= -0.5) {
       diffuseColor.rgb *= mix(1.0, 0.34, clamp(uQiaoNightAmount, 0.0, 1.0));
      }
      if (qm > 10.5) {
       float gMod = clamp(qiaoGroundFinish(vQiaoWorldPos.xz, vQiaoNear), 0.35, 1.65);
       diffuseColor.rgb *= pow(vec3(gMod), vec3(2.2));
      }
      bool qWood = (qm > 2.5 && qm < 3.5) || (qm > 6.5 && qm < 7.5) || (qm > 8.5 && qm < 9.5);
      bool qTextured = (qm > 4.5 && qm < 9.5) || (qm > 1.5 && qm < 3.5);
      bool qPaving = ((qm > 5.5 && qm < 6.5) || (qm > 7.5 && qm < 8.5)) && vQiaoWorldPos.y < 0.35 && vQiaoNormalRaw.y > 0.77;
      float qAtlasLum = 0.5;
      float qAtlasWet = 0.0;
      bool qSampledAtlas = false;
      if (qTextured && uQiaoHasSurfaceAtlas > 0.5) {
       vec2 repeated = abs(fract(vQiaoAtlas.xy * 0.5) * 2.0 - 1.0);
       vec2 qUv = (clamp(repeated, 0.003, 0.997) + vQiaoAtlas.zw) * 0.5;
       vec3 surface = texture2D(uQiaoSurfaceAtlas, qUv).rgb;
       qAtlasLum = dot(surface, vec3(0.30, 0.59, 0.11));
       qSampledAtlas = true;
       float midpoint = qWood ? 0.36 : ((qm > 1.5 && qm < 2.5) ? 0.61 : ((qm > 4.5 && qm < 5.5) ? 0.43 : 0.59));
       vec3 detail = clamp((surface - vec3(midpoint)) * (1.15 + 0.58 * vQiaoNear) + vec3(0.98), vec3(0.53), vec3(1.30));
       diffuseColor.rgb *= pow(detail, vec3(2.2));
       if (qPaving) {
        float patchW = 0.5 + 0.5 * sin(vQiaoWorldPos.x * 0.37 + vQiaoWorldPos.z * 0.21) * sin(vQiaoWorldPos.z * 0.24 - vQiaoWorldPos.x * 0.19);
        float baseWet = clamp((uQiaoWetness - 0.16) * 1.18, 0.0, 1.0);
        qAtlasWet = baseWet * (0.25 + 0.75 * patchW) * smoothstep(0.24, 0.66, qAtlasLum);
        diffuseColor.rgb *= mix(vec3(1.0), pow(vec3(0.77, 0.83, 0.83), vec3(2.2)), qAtlasWet);
       }
      }
      if (qm > 4.5 && qm < 5.5) {
       diffuseColor.rgb *= pow(mix(vec3(0.90, 0.94, 0.91), vec3(1.0), smoothstep(0.12, 1.15, vQiaoWorldPos.y)), vec3(2.2));
      }`
     )
     .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float qMat = vQiaoMaterial;
      bool isWater = qMat > 0.5 && qMat < 1.5;
      bool isWood = (qMat > 2.5 && qMat < 3.5) || (qMat > 6.5 && qMat < 7.5) || (qMat > 8.5 && qMat < 9.5);
      bool isOutdoorFloor = ((qMat > 5.5 && qMat < 6.5) || (qMat > 7.5 && qMat < 8.5)) && vQiaoWorldPos.y < 0.35 && vQiaoNormalRaw.y > 0.77;
      bool isRoofTile = (qMat > 1.5 && qMat < 2.5) || (vQiaoWorldPos.y > 2.6 && vQiaoNormalRaw.y > 0.35);
      if (isWater) {
       roughnessFactor = 0.09;
      } else if (isOutdoorFloor) {
       float floorWet = qSampledAtlas ? qAtlasWet : clamp((uQiaoWetness - 0.2) * 1.25, 0.0, 1.0);
       roughnessFactor = mix(0.74, 0.22, floorWet);
      } else if (isRoofTile) {
       roughnessFactor = mix(0.84, 0.36, clamp((uQiaoWetness - 0.2) * 1.15, 0.0, 1.0));
      } else if (isWood) {
       roughnessFactor = mix(0.70, 0.45, clamp((uQiaoWetness - 0.2) * 0.8, 0.0, 1.0));
      } else {
       roughnessFactor = mix(0.90, 0.58, clamp((uQiaoWetness - 0.2) * 0.9, 0.0, 1.0));
      }`
     )
     .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      if (qSampledAtlas) {
       vec3 nWorld = qiaoSafeNormal(vQiaoNormalRaw);
       highp vec3 dpdx = dFdx(vQiaoWorldPos);
       highp vec3 dpdy = dFdy(vQiaoWorldPos);
       highp vec3 r1 = cross(dpdy, nWorld);
       highp vec3 r2 = cross(nWorld, dpdx);
       highp float det = dot(dpdx, r1);
       highp vec3 grad = (dFdx(qAtlasLum) * r1 + dFdy(qAtlasLum) * r2) * sign(det) / max(abs(det), 0.0001);
       float bumpDepth = qWood ? 0.014 : ((qm > 4.5 && qm < 5.5) ? 0.045 : ((qm > 1.5 && qm < 2.5) ? 0.055 : 0.028));
       grad *= bumpDepth * vQiaoNear * 1.12;
       grad *= min(1.0, 0.60 / max(length(grad), 0.0001));
       vec3 bumpedWorld = qiaoSafeNormal(nWorld - grad);
       normal = qiaoSafeNormal((viewMatrix * vec4(bumpedWorld, 0.0)).xyz);
      }`
     )
     .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      if (uQiaoWindowEmissive > 0.001 && vQiaoWind < -0.5 && vQiaoMaterial < 0.5 && abs(vQiaoNormalRaw.y) < 0.75) {
       vec3 glassRef = normalize(vec3(0.45, 0.61, 0.61));
       float colLen = length(vQiaoSrgb);
       if (colLen > 0.001) {
        vec3 sNorm = vQiaoSrgb / colLen;
        float dist = length(sNorm - glassRef);
        float mask = 1.0 - smoothstep(0.0, 0.055, dist);
        float ratio = colLen / length(vec3(0.45, 0.61, 0.61));
        mask *= step(0.68, ratio) * step(ratio, 1.18);
        totalEmissiveRadiance += vec3(1.0, 0.58, 0.22) * (mask * uQiaoWindowEmissive * 1.15);
       }
      }`
     );
   }
  };
 }

 class ThreeQiaoStage {
  constructor(viewer, meshData) {
   this.viewer = viewer;
   this.gl = viewer.gl;
   this.canvas = viewer.canvas;
   this.uniforms = createCourtyardUniforms();
   this.customModels = [];
   this.mixers = [];
   this.lastAnimMs = 0;
   this.disposed = false;

   const renderer = new THREE.WebGLRenderer({
    canvas: this.canvas,
    context: this.gl,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
   });
   renderer.autoClear = false;
   renderer.setPixelRatio(1);
   renderer.setSize(this.canvas.width, this.canvas.height, false);
   renderer.outputColorSpace = THREE.SRGBColorSpace;
   renderer.toneMapping = THREE.ACESFilmicToneMapping;
   renderer.toneMappingExposure = 1.04;
   renderer.shadowMap.enabled = true;
   renderer.shadowMap.type = THREE.PCFShadowMap;
   this.renderer = renderer;

   const texData = new Uint8Array([128, 128, 128, 255]);
   this._fallbackTex = this.gl.createTexture();
   this.gl.bindTexture(this.gl.TEXTURE_2D, this._fallbackTex);
   this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, 1, 1, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, texData);
   this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.NEAREST);
   this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.NEAREST);
   this.gl.bindTexture(this.gl.TEXTURE_2D, null);

   this.scene = new THREE.Scene();
   this.scene.fog = new THREE.FogExp2(0x16222c, 0.0065);

   this.camera = new THREE.PerspectiveCamera(42, Math.max(1, this.canvas.width) / Math.max(1, this.canvas.height), 0.045, 400);
   this.camera.matrixAutoUpdate = false;
   this.camera.matrixWorldAutoUpdate = false;

   if (LOADERS.RoomEnvironment) {
    try {
     const pmrem = new THREE.PMREMGenerator(renderer);
     const envTex = pmrem.fromScene(new LOADERS.RoomEnvironment(), 0.04).texture;
     this.scene.environment = envTex;
     this.scene.environmentIntensity = 0.14;
     this._envTex = envTex;
     pmrem.dispose();
    } catch (_) {}
   }

   this.hemiLight = new THREE.HemisphereLight(0xa4c0d8, 0x3b352c, 0.48);
   this.scene.add(this.hemiLight);

   this.ambientLight = new THREE.AmbientLight(0xd8cbb6, 0.12);
   this.scene.add(this.ambientLight);

   this.sunLight = new THREE.DirectionalLight(0xffe7c4, 2.85);
   this.sunLight.position.set(38, 62, 24);
   this.sunLight.castShadow = true;
   this.sunLight.shadow.mapSize.set(2048, 2048);
   this.sunLight.shadow.camera.near = 2;
   this.sunLight.shadow.camera.far = 220;
   this.sunLight.shadow.camera.left = -24;
   this.sunLight.shadow.camera.right = 24;
   this.sunLight.shadow.camera.top = 24;
   this.sunLight.shadow.camera.bottom = -24;
   this.sunLight.shadow.bias = -0.0005;
   this.sunLight.shadow.normalBias = 0.025;
   this.scene.add(this.sunLight);
   this.scene.add(this.sunLight.target);

   this.handLight = new THREE.PointLight(0xffa64a, 0, 9.5, 1.5);
   this.scene.add(this.handLight);

   this.lanternLights = [];
   for (let i = 0; i < 3; i++) {
    const pt = new THREE.PointLight(0xff9838, 0, 8.5, 1.6);
    this.scene.add(pt);
    this.lanternLights.push(pt);
   }

   this.courtyardGroup = new THREE.Group();
   this.courtyardGroup.name = 'qiao-courtyard-83rooms';
   this.scene.add(this.courtyardGroup);

   this.customGroup = new THREE.Group();
   this.customGroup.name = 'qiao-blender-glb-models';
   this.scene.add(this.customGroup);

   this.courtyardMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.FrontSide
   });
   applyCourtyardShaderHooks(this.courtyardMaterial, this.uniforms, false);

   this.courtyardDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking
   });
   applyCourtyardShaderHooks(this.courtyardDepthMaterial, this.uniforms, true);

   this.loadSurfaceAtlas();
   if (meshData) this.buildCourtyardGeometry(meshData);
   this.loadManifestModels();
  }

  loadSurfaceAtlas() {
   const opts = this.viewer && this.viewer.options;
   const raw = (opts && opts.materialAssets && opts.materialAssets.color) ||
    globalThis.__QIAO_SURFACE_ATLAS ||
    './pages/qiaoarchitecture/assets/surface.jpg';
   let url = raw;
   try {
    const base = (globalThis.document && globalThis.document.baseURI) || (globalThis.location && globalThis.location.href) || 'http://127.0.0.1/';
    url = raw.startsWith('/') ? new URL(raw.replace(/^\/+/, ''), base).href : new URL(raw, base).href;
   } catch (_) {}
   const loader = new THREE.TextureLoader();
   loader.load(url, tex => {
    if (this.disposed) { tex.dispose(); return; }
    tex.flipY = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    const maxA = this.renderer && this.renderer.capabilities && this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 4;
    tex.anisotropy = Math.min(8, maxA || 1);
    tex.needsUpdate = true;
    this._surfaceAtlasTex = tex;
    this.uniforms.uQiaoSurfaceAtlas.value = tex;
    this.uniforms.uQiaoHasSurfaceAtlas.value = 1;
    if (this.viewer) this.viewer.requestRender();
   }, undefined, () => {});
  }

  buildCourtyardGeometry(mesh) {
   const vertices = new Float32Array(mesh.vertices);
   const vertexCount = vertices.length / 9;
   const winds = mesh.windWeights instanceof Float32Array ? new Float32Array(mesh.windWeights) : Float32Array.from(mesh.windWeights || new Float32Array(vertexCount));
   const materials = Float32Array.from(mesh.materialKinds || new Float32Array(vertexCount));
   const interleaved = new THREE.InterleavedBuffer(vertices, 9);
   const posAttr = new THREE.InterleavedBufferAttribute(interleaved, 3, 0);
   const normAttr = new THREE.InterleavedBufferAttribute(interleaved, 3, 3);
   const colAttr = new THREE.InterleavedBufferAttribute(interleaved, 3, 6);
   const windAttr = new THREE.BufferAttribute(winds, 1);
   const matAttr = new THREE.BufferAttribute(materials, 1);

   const macro = new Map();
   const srcIndices = mesh.indices;
   for (const chunk of mesh.chunks || []) {
    const cx = chunk.cell ? Math.floor(chunk.cell[0] / 3) : 0;
    const cz = chunk.cell ? Math.floor(chunk.cell[1] / 3) : 0;
    const key = cx + ',' + cz;
    let bucket = macro.get(key);
    if (!bucket) {
     bucket = { chunks: [], count: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
     macro.set(key, bucket);
    }
    bucket.chunks.push(chunk);
    bucket.count += chunk.indexCount;
    for (let a = 0; a < 3; a++) {
     bucket.min[a] = Math.min(bucket.min[a], chunk.min[a]);
     bucket.max[a] = Math.max(bucket.max[a], chunk.max[a]);
    }
   }

   for (const bucket of macro.values()) {
    const idx = new Uint32Array(bucket.count);
    let cursor = 0;
    for (const chunk of bucket.chunks) {
     const base = chunk.vertexStart;
     const end = chunk.indexStart + chunk.indexCount;
     for (let k = chunk.indexStart; k < end; k++) {
      idx[cursor++] = base + srcIndices[k];
     }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('color', colAttr);
    geo.setAttribute('aQiaoWind', windAttr);
    geo.setAttribute('aQiaoMaterial', matAttr);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const box = new THREE.Box3(
     new THREE.Vector3(bucket.min[0], bucket.min[1], bucket.min[2]),
     new THREE.Vector3(bucket.max[0], bucket.max[1], bucket.max[2])
    );
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const meshObj = new THREE.Mesh(geo, this.courtyardMaterial);
    meshObj.customDepthMaterial = this.courtyardDepthMaterial;
    meshObj.castShadow = true;
    meshObj.receiveShadow = true;
    this.courtyardGroup.add(meshObj);
   }
  }

  resize() {
   if (this.disposed) return;
   this.renderer.setViewport(0, 0, this.canvas.width, this.canvas.height);
   this.renderer.setSize(this.canvas.width, this.canvas.height, false);
  }

  syncCamera(viewer, frame) {
   const proj = frame.projection || viewer.projection;
   const azimuth = viewer.sceneController ? viewer.sceneController.azimuth : viewer.azimuth;
   const viewArr = buildViewMatrix(frame.eye, frame.target, azimuth);
   this.camera.matrixWorldInverse.fromArray(viewArr);
   this.camera.matrixWorld.copy(this.camera.matrixWorldInverse).invert();
   this.camera.matrix.copy(this.camera.matrixWorld);
   this.camera.position.set(frame.eye[0], frame.eye[1], frame.eye[2]);
   if (proj && proj.length === 16) {
    this.camera.projectionMatrix.fromArray(proj);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
   }
  }

  syncLightingAndFX(viewer, frame, timeSec) {
   const visual = viewer.getVisualState ? viewer.getVisualState() : { enabled: true, preset: 'day', nightAmount: 0 };
   const night = Number.isFinite(visual.nightAmount) ? visual.nightAmount : (visual.preset === 'night' ? 1 : 0);
   const story = viewer.storyLighting && viewer.mode !== 'inspect' ? viewer.storyLighting : null;
   const rain = viewer.surfaceWetness > 0.45;
   const quality = viewer.cinematicQuality || 'balanced';

   const shadowsWanted = quality !== 'smooth';
   if (this.renderer.shadowMap.enabled !== shadowsWanted) {
    this.renderer.shadowMap.enabled = shadowsWanted;
   }
   this.sunLight.castShadow = shadowsWanted;

   const u = this.uniforms;
   u.uQiaoTime.value = timeSec;
   u.uQiaoWetness.value = clamp(viewer.surfaceWetness || 0.22, 0, 1);
   u.uQiaoNightAmount.value = visual.enabled ? night : (story ? 1 : 0);
   u.uQiaoWindowEmissive.value = visual.enabled ? night * 0.92 : (story ? 0.65 : 0);

   const chase = viewer.mode === 'walk' && (viewer.walkCamera === 'follow' || viewer.walkCamera === 'isometric');
   const room = chase && viewer.game && viewer.game.room;
   const bounds = room && room.bounds;
   const keepArch = chase && viewer.preserveArchitecture !== false;
   const externalCut = viewer.sceneController && viewer.sceneController.getCutaway ? viewer.sceneController.getCutaway(frame) : undefined;
   u.uQiaoStoryReveal.value = !keepArch && viewer.architectureReveal === 'refuge' ? 1 : 0;
   u.uQiaoRoomCut.value = externalCut && externalCut.kind === 'current-room-interior' ? 1 : 0;
   u.uQiaoRoomRoofY.value = (externalCut && externalCut.roofY) || 3;
   u.uQiaoChaseEnabled.value = externalCut === null ? 0 : (bounds || externalCut ? 1 : 0);
   if (externalCut) {
    u.uQiaoCutMin.value.set(externalCut.min[0], externalCut.min[1], externalCut.min[2]);
    u.uQiaoCutMax.value.set(externalCut.max[0], externalCut.max[1], externalCut.max[2]);
   } else if (bounds) {
    const py = viewer.game && viewer.game.player ? viewer.game.player.y : 0;
    u.uQiaoCutMin.value.set(bounds.minX - 1.45, py + 1.05, bounds.minZ - 1.45);
    u.uQiaoCutMax.value.set(bounds.maxX + 1.45, 20, bounds.maxZ + 1.45);
   }

   // Sun & Moon directional lighting
   const dir = viewer.caseLighting ? viewer.caseLighting.direction : [0.55, 0.72, 0.42];
   const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
   const sx = dir[0] / dl, sy = Math.max(0.22, dir[1] / dl), sz = dir[2] / dl;
   const anchor = viewer.mode === 'walk' && viewer.game && viewer.game.player ? [viewer.game.player.x, 0, viewer.game.player.z] : [0, 0, 0];
   const snap = viewer.mode === 'walk' ? 0.5 : 2.0;
   const ax = Math.round(anchor[0] / snap) * snap;
   const az = Math.round(anchor[2] / snap) * snap;
   this.sunLight.target.position.set(ax, 0, az);
   this.sunLight.target.updateMatrixWorld();
   this.sunLight.position.set(ax + sx * 75, sy * 75, az + sz * 75);
   const span = viewer.mode === 'walk' ? 24 : 60;
   const sc = this.sunLight.shadow.camera;
   if (sc.right !== span) {
    sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span;
    sc.updateProjectionMatrix();
   }

   // Palette blend across day / rain / night (reduce fog in high overview so aerial courtyard stays crisp)
   const isOverview = viewer.mode === 'overview' || viewer.mode === 'inspect';
   if (night > 0.35) {
    this.sunLight.color.setHex(0x8db6db);
    this.sunLight.intensity = rain ? 1.15 : 1.55;
    this.hemiLight.color.setHex(0x28435e);
    this.hemiLight.groundColor.setHex(0x16181a);
    this.hemiLight.intensity = rain ? 0.56 : 0.44;
    this.ambientLight.intensity = isOverview ? 0.32 : (viewer.mode === 'walk' && viewer.game && viewer.game.room ? 0.34 : 0.12);
    this.scene.fog.color.setHex(rain ? 0x101c24 : 0x0e1a24);
    this.scene.fog.density = isOverview ? 0.0004 : (rain ? 0.011 : 0.0068);
    this.renderer.toneMappingExposure = rain ? 1.02 : 1.06;
   } else {
    this.sunLight.color.setHex(rain ? 0xcad6df : 0xfff0d6);
    this.sunLight.intensity = rain ? 1.55 : 2.95;
    this.hemiLight.color.setHex(rain ? 0x8da1ae : 0x9ec4e0);
    this.hemiLight.groundColor.setHex(rain ? 0x303638 : 0x4b3f30);
    this.hemiLight.intensity = rain ? 0.62 : 0.44;
    this.ambientLight.intensity = isOverview ? 0.24 : (viewer.mode === 'walk' && viewer.game && viewer.game.room ? 0.34 : 0.08);
    this.scene.fog.color.setHex(rain ? 0x5c6d75 : 0xa5b9c4);
    this.scene.fog.density = isOverview ? 0.0003 : (rain ? 0.009 : 0.0028);
    this.renderer.toneMappingExposure = rain ? 0.96 : 1.06;
   }

   // Handheld investigation lantern real PointLight
   const lamp = viewer.investigationLantern;
   if (lamp && viewer.investigationLanternPosition) {
    const pos = viewer.investigationLanternPosition();
    this.handLight.position.set(pos.x, pos.y + 0.12, pos.z);
    this.handLight.intensity = 4.2 * (lamp.energy || 1);
   } else {
    this.handLight.intensity = 0;
   }

   // Dynamic local palace/gate lanterns near camera
   const allLights = (viewer.interiorLighting && viewer.interiorLighting.lights) || [];
   const px = frame.eye[0], pz = frame.eye[2];
   const activeLights = [];
   if (night > 0.25 && allLights.length) {
    for (let i = 0; i < allLights.length; i++) {
     const l = allLights[i];
     if (l.off) continue;
     const d2 = (l.x - px) * (l.x - px) + (l.z - pz) * (l.z - pz);
     if (d2 < 38 * 38) activeLights.push({ l, d2 });
    }
    activeLights.sort((a, b) => a.d2 - b.d2);
   }
   for (let i = 0; i < this.lanternLights.length; i++) {
    const pt = this.lanternLights[i];
    if (i < activeLights.length) {
     const item = activeLights[i].l;
     pt.position.set(item.x, item.y || 2.3, item.z);
     pt.intensity = 3.2 * night;
    } else {
     pt.intensity = 0;
    }
   }
  }

  renderCourtyard(viewer, frame, timeMs) {
   if (this.disposed) return;
   const gl = this.gl;
   const now = performance.now();
   const dt = this.lastAnimMs ? clamp((now - this.lastAnimMs) / 1000, 0, 0.1) : 0;
   this.lastAnimMs = now;
   for (const mixer of this.mixers) mixer.update(dt);

   this.syncCamera(viewer, frame);
   this.syncLightingAndFX(viewer, frame, (timeMs || now) / 1000);

   this.renderer.resetState();
   this.renderer.setViewport(0, 0, this.canvas.width, this.canvas.height);
   this.renderer.render(this.scene, this.camera);

   const info = this.renderer.info.render;
   viewer.renderStats.engine = 'Three.js r' + THREE.REVISION;
   viewer.renderStats.threeTriangles = info.triangles;
   viewer.renderStats.threeDrawCalls = info.calls;
   viewer.renderStats.glbModels = this.customModels.length;
   viewer.renderStats.mainTriangles += info.triangles;
   viewer.renderStats.drawCalls += info.calls;

   this.renderer.resetState();
   if (gl.bindVertexArray) gl.bindVertexArray(null);
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D, viewer.materialTexture || this._fallbackTex);
   gl.activeTexture(gl.TEXTURE2);
   gl.bindTexture(gl.TEXTURE_2D, viewer.surfaceTexture || this._fallbackTex);
   gl.activeTexture(gl.TEXTURE3);
   gl.bindTexture(gl.TEXTURE_2D, (viewer.shadow && viewer.shadow.texture) || this._fallbackTex);
   gl.activeTexture(gl.TEXTURE0);
   gl.bindTexture(gl.TEXTURE_2D, this._fallbackTex);
   gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
   gl.disable(gl.CULL_FACE);
   gl.useProgram(viewer.program);
  }

  loadManifestModels() {
   if (!LOADERS.GLTFLoader) return;
   fetch('./models/manifest.json')
    .then(r => (r.ok ? r.json() : null))
    .then(list => {
     if (!Array.isArray(list) || this.disposed) return;
     for (const entry of list) {
      if (entry && entry.url) this.addGLBFromUrl(entry.url, entry);
     }
    })
    .catch(() => {});
  }

  mountGLTF(gltf, options) {
   options = options || {};
   const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
   if (!root || this.disposed) return null;

   const box = new THREE.Box3().setFromObject(root);
   const size = new THREE.Vector3();
   box.getSize(size);
   let scale = Number.isFinite(options.scale) ? options.scale : 1;
   if (Number.isFinite(options.targetHeight) && size.y > 0.001) {
    scale = options.targetHeight / size.y;
   }
   root.scale.setScalar(scale);

   box.setFromObject(root);
   const center = new THREE.Vector3();
   box.getCenter(center);
   const minY = box.min.y;

   const holder = new THREE.Group();
   holder.add(root);
   root.position.set(-center.x, -minY, -center.z);

   const player = this.viewer.game && this.viewer.game.player;
   const yaw = player ? player.yaw : 0;
   const px = Array.isArray(options.position) ? options.position[0] : (player ? player.x + Math.sin(yaw) * 1.8 : 0);
   const py = Array.isArray(options.position) ? options.position[1] : (player ? player.y : 0);
   const pz = Array.isArray(options.position) ? options.position[2] : (player ? player.z - Math.cos(yaw) * 1.8 : 0);

   holder.position.set(px, py, pz);
   if (Number.isFinite(options.rotationY)) holder.rotation.y = options.rotationY;
   else if (player) holder.rotation.y = yaw + Math.PI;

   let meshCount = 0;
   root.traverse(obj => {
    if (obj.isMesh) {
     meshCount++;
     obj.castShadow = options.castShadow !== false;
     obj.receiveShadow = options.receiveShadow !== false;
    }
   });

   let mixer = null;
   if (gltf.animations && gltf.animations.length) {
    mixer = new THREE.AnimationMixer(root);
    const clip = gltf.animations[0];
    mixer.clipAction(clip).play();
    this.mixers.push(mixer);
   }

   this.customGroup.add(holder);
   const record = { id: options.id || 'glb-' + (this.customModels.length + 1), root: holder, mixer, meshCount, name: options.name || 'Blender GLB' };
   this.customModels.push(record);
   this.viewer.requestRender();
   return record;
  }

  addGLBFromUrl(url, options) {
   if (!LOADERS.GLTFLoader) return Promise.reject(new Error('GLTFLoader 不可用'));
   const loader = new LOADERS.GLTFLoader();
   return new Promise((resolve, reject) => {
    loader.load(url, gltf => resolve(this.mountGLTF(gltf, options)), undefined, reject);
   });
  }

  addGLBFromBuffer(buffer, options) {
   if (!LOADERS.GLTFLoader) return Promise.reject(new Error('GLTFLoader 不可用'));
   const loader = new LOADERS.GLTFLoader();
   return new Promise((resolve, reject) => {
    loader.parse(buffer, '', gltf => resolve(this.mountGLTF(gltf, options)), reject);
   });
  }

  clearCustomGLBs() {
   for (const item of this.customModels) {
    this.customGroup.remove(item.root);
    item.root.traverse(obj => {
     if (obj.isMesh) {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) if (m && m.dispose) m.dispose();
     }
    });
   }
   this.mixers = [];
   this.customModels = [];
   if (!this.disposed) this.viewer.requestRender();
  }

  destroy() {
   if (this.disposed) return;
   this.disposed = true;
   this.clearCustomGLBs();
   this.courtyardGroup.traverse(obj => {
    if (obj.isMesh && obj.geometry) obj.geometry.dispose();
   });
   this.courtyardMaterial.dispose();
   this.courtyardDepthMaterial.dispose();
   if (this._fallbackTex) this.gl.deleteTexture(this._fallbackTex);
   if (this._surfaceAtlasTex) this._surfaceAtlasTex.dispose();
   if (this._envTex) this._envTex.dispose();
   this.renderer.dispose();
  }
 }

 let activeStage = null;
 let patched = false;

 function attachViewerClass(QiaoGameViewer) {
  if (patched || !QiaoGameViewer || !QiaoGameViewer.prototype) return;
  patched = true;
  const proto = QiaoGameViewer.prototype;
  const origStartupStep = proto.startupStep;
  const origRefreshShadow = proto.refreshShadow;
  const origDrawWorld = proto.drawWorld;
  const origResize = proto.resize;
  const origDestroy = proto.destroy;

  proto.startupStep = function (stage, fn) {
   if (stage === '传入绘制索引' && !this._threeMeshSnapshot && this.renderMesh && this.renderMesh.vertices) {
    this._threeMeshSnapshot = {
     vertices: this.renderMesh.vertices,
     windWeights: this.renderMesh.windWeights,
     materialKinds: this.renderMesh.materialKinds,
     indices: this.renderMesh.indices,
     chunks: this.renderMesh.chunks
    };
   }
   const result = origStartupStep.call(this, stage, fn);
   if (stage === '传入绘制索引' && this._threeMeshSnapshot && !this._threeStage) {
    try {
     this._threeStage = new ThreeQiaoStage(this, this._threeMeshSnapshot);
     activeStage = this._threeStage;
    } catch (e) {
     console.warn('[Three.js 初始化回退]', e);
     this._threeStage = null;
    }
    this._threeMeshSnapshot = null;
   }
   return result;
  };

  proto.refreshShadow = function (eye) {
   if (this._threeStage) return;
   return origRefreshShadow.call(this, eye);
  };

  proto.drawWorld = function (chunks, reflection, useVisibleIndices) {
   if (!reflection && this._threeStage) {
    this._threeStage.renderCourtyard(this, this.cameraFrame(), this.lastTime);
    return;
   }
   return origDrawWorld.call(this, chunks, reflection, useVisibleIndices);
  };

  proto.resize = function (width, height, pixelRatio) {
   const r = origResize.call(this, width, height, pixelRatio);
   if (this._threeStage) this._threeStage.resize();
   return r;
  };

  proto.destroy = function () {
   if (this._threeStage) {
    if (activeStage === this._threeStage) activeStage = null;
    this._threeStage.destroy();
    this._threeStage = null;
   }
   return origDestroy.call(this);
  };
 }

 globalThis.QiaoThree = {
  version: 'Three.js r' + THREE.REVISION,
  attach(QiaoGameViewer) {
   attachViewerClass(QiaoGameViewer);
  },
  getStage() {
   return activeStage;
  },
  getStats() {
   if (!activeStage) return { active: false, version: 'Three.js r' + THREE.REVISION };
   const v = activeStage.viewer;
   return {
    active: true,
    version: 'Three.js r' + THREE.REVISION,
    triangles: v.renderStats.threeTriangles || 0,
    drawCalls: v.renderStats.threeDrawCalls || 0,
    glbModels: activeStage.customModels.length,
    surfaceAtlasReady: activeStage.uniforms.uQiaoHasSurfaceAtlas.value > 0.5
   };
  },
  loadGLBFromFile(file, options) {
   if (!activeStage) return Promise.reject(new Error('请先进入大院后再挂载模型'));
   return file.arrayBuffer().then(buf => activeStage.addGLBFromBuffer(buf, { targetHeight: 1.78, name: file.name, ...(options || {}) }));
  },
  loadGLBFromUrl(url, options) {
   if (!activeStage) return Promise.reject(new Error('请先进入大院后再挂载模型'));
   return activeStage.addGLBFromUrl(url, options);
  },
  clearCustomGLBs() {
   if (activeStage) activeStage.clearCustomGLBs();
  }
 };
})();
