import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createContactShadowTexture, createVolcanicTextures } from './lavaTextures';
import type { LavaMood } from '../types';

interface MouseLavaSceneProps {
  mood: LavaMood;
  audioLevel?: number; // 0..1 live mic or speaking pulse
  pointerNormalized?: { x: number; y: number }; // -1..1 global cursor tracking
  compact?: boolean;
  onPoke?: () => void;
  className?: string;
}

const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();

const MOOD_GLOW: Record<LavaMood, { color: number; emissive: number; speed: number; heat: number }> = {
  idle: { color: 0xff621e, emissive: 1.45, speed: 0.9, heat: 0.65 },
  listening: { color: 0xff9e2c, emissive: 2.15, speed: 1.55, heat: 0.95 },
  thinking: { color: 0xffbe3b, emissive: 2.35, speed: 1.9, heat: 1.05 },
  speaking: { color: 0xff701f, emissive: 2.55, speed: 1.85, heat: 1.15 },
  gaming: { color: 0xff4218, emissive: 2.7, speed: 2.3, heat: 1.25 },
  tasking: { color: 0xff8a1f, emissive: 2.2, speed: 1.6, heat: 0.95 },
  happy: { color: 0xffb326, emissive: 2.4, speed: 1.65, heat: 1.05 },
  surprised: { color: 0xffcf4a, emissive: 2.85, speed: 2.4, heat: 1.25 },
  alert: { color: 0xe63518, emissive: 2.6, speed: 2.1, heat: 1.2 },
};

/**
 * Signature iBock AI character: pure organic volcanic Mouse Lava physically
 * linked via a glowing molten energy tether to a compact volcanic basalt
 * robotic companion unit that tracks the cursor & mirrors Mouse Lava's mood.
 */
export function MouseLavaScene({
  mood,
  audioLevel = 0,
  pointerNormalized,
  compact = false,
  onPoke,
  className = '',
}: MouseLavaSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<LavaMood>(mood);
  const audioRef = useRef<number>(audioLevel);
  const pointerRef = useRef<{ x: number; y: number }>(pointerNormalized || { x: 0, y: 0 });
  const onPokeRef = useRef(onPoke);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    if (pointerNormalized) {
      pointerRef.current = pointerNormalized;
    }
  }, [pointerNormalized]);

  useEffect(() => {
    onPokeRef.current = onPoke;
  }, [onPoke]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0a09, 0.085);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0.42, compact ? 1.5 : 1.58, compact ? 4.15 : 4.55);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0.05);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 6.8;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.update();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Warm organic volcanic lighting rig
    const hemiLight = new THREE.HemisphereLight(0x9fb0cc, 0xff5a1f, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe7c9, 2.35);
    keyLight.position.set(4.0, 5.8, 4.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      const d = 3.0;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88bcff, 1.05);
    rimLight.position.set(-4.2, 3.2, -4.0);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xff6b21, 3.8, 7.0, 1.8);
    warmFill.position.set(0.2, 1.05, 1.15);
    scene.add(warmFill);

    const underEmber = new THREE.PointLight(0xff4210, 2.8, 5.0, 1.7);
    underEmber.position.set(0, 0.25, 0.25);
    scene.add(underEmber);

    const volcanicTex = createVolcanicTextures(renderer.capabilities.getMaxAnisotropy());
    const shadowTex = createContactShadowTexture();

    // Natural organic volcanic stone skin with glowing molten fissures
    const lavaSkinMat = new THREE.MeshStandardMaterial({
      map: volcanicTex.colorMap,
      emissive: new THREE.Color(0xff621e),
      emissiveMap: volcanicTex.emissiveMap,
      emissiveIntensity: 1.45,
      roughnessMap: volcanicTex.roughnessMap,
      roughness: 0.86,
      metalness: 0.08,
      bumpMap: volcanicTex.bumpMap,
      bumpScale: 0.055,
    });

    // Darker velvety obsidian stone for ear rims, nose bridge, and paw tips
    const smoothObsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1614,
      roughness: 0.42,
      metalness: 0.12,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
      bumpMap: volcanicTex.bumpMap,
      bumpScale: 0.025,
    });

    // Soft glowing inner magma (inner ears, belly seams, tail rings)
    const softMagmaMat = new THREE.MeshStandardMaterial({
      color: 0xffa829,
      emissive: new THREE.Color(0xff621e),
      emissiveIntensity: 2.1,
      roughness: 0.3,
      metalness: 0.05,
    });

    // Beautiful layered eyes: glossy iris, deep pupil, bright specular catchlight
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      color: 0xffb636,
      emissive: new THREE.Color(0xff8c1a),
      emissiveIntensity: 2.25,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const eyePupilMat = new THREE.MeshPhysicalMaterial({
      color: 0x160904,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    });

    const eyeGlintMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e6,
    });

    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0xffae4a,
      emissive: new THREE.Color(0xff6a1f),
      emissiveIntensity: 1.5,
      roughness: 0.35,
      metalness: 0.15,
    });

    const rockBaseMat = new THREE.MeshStandardMaterial({
      color: 0x1c1715,
      roughness: 0.9,
      metalness: 0.08,
      bumpMap: volcanicTex.bumpMap,
      bumpScale: 0.045,
    });

    // Dark brushed titanium-basalt material strictly for the linked robot companion
    const robotShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x201d1c,
      roughness: 0.34,
      metalness: 0.72,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });

    const robotJointMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      roughness: 0.48,
      metalness: 0.65,
    });

    const robotVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e0a09,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const tetherGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffa62e,
      emissive: new THREE.Color(0xff621e),
      emissiveIntensity: 2.35,
      roughness: 0.22,
      metalness: 0.15,
    });

    const disposables: Array<{ dispose: () => void }> = [
      volcanicTex,
      shadowTex,
      lavaSkinMat,
      smoothObsidianMat,
      softMagmaMat,
      eyeIrisMat,
      eyePupilMat,
      eyeGlintMat,
      whiskerMat,
      rockBaseMat,
      robotShellMat,
      robotJointMat,
      robotVisorMat,
      tetherGlowMat,
      envTex,
    ];
    const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };

    // --- Natural Volcanic Rock Mound (no mechanical rings!) ---
    const moundGroup = new THREE.Group();
    scene.add(moundGroup);

    const rockMoundGeo = addGeo(new THREE.CylinderGeometry(1.38, 1.72, 0.32, 32));
    const rockMound = new THREE.Mesh(rockMoundGeo, rockBaseMat);
    rockMound.position.y = 0.04;
    rockMound.receiveShadow = true;
    moundGroup.add(rockMound);

    // Subtle organic pebbles tucked around the stone base
    const pebbleGeo = addGeo(new THREE.DodecahedronGeometry(0.15, 1));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const dist = 1.38 + (i % 2) * 0.14;
      const pebble = new THREE.Mesh(pebbleGeo, i % 3 === 0 ? lavaSkinMat : rockBaseMat);
      pebble.position.set(Math.cos(a) * dist, 0.06, Math.sin(a) * dist);
      pebble.scale.set(1.1 + (i % 2) * 0.35, 0.55 + (i % 3) * 0.15, 0.9);
      pebble.rotation.set(a * 0.4, a, 0.1);
      pebble.receiveShadow = true;
      moundGroup.add(pebble);
    }

    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    disposables.push(shadowMat);
    const contactShadow = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(2.1, 2.1)), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.205;
    moundGroup.add(contactShadow);

    // --- Pure Organic Full-Body Volcanic Mouse ---
    const mouseRoot = new THREE.Group();
    mouseRoot.position.y = 0.202;
    scene.add(mouseRoot);

    const bodyPivot = new THREE.Group();
    mouseRoot.add(bodyPivot);

    // Rounded plump pear-shaped volcanic mouse body (LatheGeometry for silky organic form!)
    const bodyProfile = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.38, 0.04),
      new THREE.Vector2(0.56, 0.22),
      new THREE.Vector2(0.6, 0.48),
      new THREE.Vector2(0.52, 0.78),
      new THREE.Vector2(0.38, 1.02),
      new THREE.Vector2(0.24, 1.14),
      new THREE.Vector2(0.01, 1.16),
    ];
    const bodyGeo = addGeo(new THREE.LatheGeometry(bodyProfile, 28));
    bodyGeo.scale(1.0, 1.0, 1.08);
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.08, -0.02);
    bodyPivot.add(bodyGroup);

    const bodyMesh = new THREE.Mesh(bodyGeo, lavaSkinMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyGroup.add(bodyMesh);

    // Warm soft glowing belly patch
    const bellyGeo = addGeo(new THREE.SphereGeometry(0.35, 20, 20));
    bellyGeo.scale(0.84, 1.15, 0.56);
    const belly = new THREE.Mesh(bellyGeo, softMagmaMat);
    belly.position.set(0, 0.44, 0.34);
    bodyGroup.add(belly);

    // Cute rounded hind feet / paws grounded flush on rock mound
    const buildPaw = (x: number, y: number, z: number, scale: number) => {
      const pawGroup = new THREE.Group();
      pawGroup.position.set(x, y, z);
      const pad = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.16 * scale, 16, 14)),
        smoothObsidianMat
      );
      pad.scale.set(0.95, 0.58, 1.38);
      pad.castShadow = true;
      pad.receiveShadow = true;
      pawGroup.add(pad);

      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(
          addGeo(new THREE.SphereGeometry(0.058 * scale, 10, 10)),
          lavaSkinMat
        );
        toe.position.set(t * 0.072 * scale, -0.015, 0.16 * scale);
        toe.scale.set(0.88, 0.72, 1.15);
        pawGroup.add(toe);
      }
      return pawGroup;
    };

    const leftFoot = buildPaw(-0.34, 0.085, 0.24, 1.05);
    const rightFoot = buildPaw(0.34, 0.085, 0.24, 1.05);
    bodyPivot.add(leftFoot, rightFoot);

    // Cute tucked organic front mouse paws resting gently by chest
    const buildFrontArm = (side: -1 | 1) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.36, 0.72, 0.26);

      const limb = new THREE.Mesh(
        addGeo(new THREE.CapsuleGeometry(0.095, 0.22, 8, 14)),
        lavaSkinMat
      );
      limb.position.set(side * 0.02, -0.11, 0.1);
      limb.rotation.x = -0.82;
      limb.rotation.z = side * -0.22;
      limb.castShadow = true;
      armPivot.add(limb);

      const hand = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.095, 14, 12)),
        smoothObsidianMat
      );
      hand.position.set(side * 0.03, -0.2, 0.24);
      hand.scale.set(1.0, 0.74, 1.18);
      armPivot.add(hand);

      return armPivot;
    };
    const leftArm = buildFrontArm(-1);
    const rightArm = buildFrontArm(1);
    bodyGroup.add(leftArm, rightArm);

    // --- Organic Head Group (cute rounded mouse head & beautiful eyes!) ---
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.08, 0.1);
    bodyGroup.add(headPivot);

    // Rounded plump cranium
    const headGeo = addGeo(new THREE.SphereGeometry(0.45, 28, 24));
    headGeo.scale(1.06, 0.9, 1.04);
    const headMesh = new THREE.Mesh(headGeo, lavaSkinMat);
    headMesh.position.set(0, 0.2, 0.04);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headPivot.add(headMesh);

    // Soft rounded cheeks
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.22, 18, 16)),
        lavaSkinMat
      );
      cheek.position.set(side * 0.25, 0.08, 0.26);
      cheek.scale.set(1.08, 0.84, 0.86);
      headPivot.add(cheek);
    });

    // Smooth organic tapered mouse snout (rounded tip, no harsh cone!)
    const snoutGeo = addGeo(new THREE.SphereGeometry(0.26, 22, 18));
    snoutGeo.scale(0.92, 0.72, 1.48);
    const snout = new THREE.Mesh(snoutGeo, lavaSkinMat);
    snout.position.set(0, 0.07, 0.42);
    snout.castShadow = true;
    headPivot.add(snout);

    // Cute warm ember mouse nose
    const nose = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.076, 16, 14)),
      softMagmaMat
    );
    nose.position.set(0, 0.11, 0.77);
    nose.scale.set(1.22, 0.88, 0.88);
    headPivot.add(nose);

    // Soft subtle smiling lower chin glow when speaking
    const mouthGlow = new THREE.Mesh(
      addGeo(new THREE.CapsuleGeometry(0.032, 0.11, 6, 10)),
      softMagmaMat
    );
    mouthGlow.rotation.z = Math.PI / 2;
    mouthGlow.position.set(0, -0.025, 0.56);
    headPivot.add(mouthGlow);

    // --- Beautiful Expressive Layered Mouse Eyes ---
    const buildBeautifulEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.22, 0.25, 0.41);
      eyeGroup.rotation.y = side * 0.34;
      eyeGroup.rotation.x = -0.04;

      // Soft dark lash-like obsidian rim
      const rim = new THREE.Mesh(
        addGeo(new THREE.TorusGeometry(0.118, 0.018, 10, 24)),
        smoothObsidianMat
      );
      rim.position.z = -0.005;
      eyeGroup.add(rim);

      // Luminous warm amber-gold iris dome
      const iris = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.116, 22, 20)),
        eyeIrisMat
      );
      iris.scale.set(1.0, 1.06, 0.65);
      eyeGroup.add(iris);

      // Rich deep pupil center (tracks slightly with cursor!)
      const pupil = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.068, 16, 14)),
        eyePupilMat
      );
      pupil.name = 'pupil';
      pupil.position.set(0, 0.0, 0.048);
      pupil.scale.set(0.92, 1.04, 0.55);
      eyeGroup.add(pupil);

      // Primary bright catchlight glint (gives eyes warmth & beauty!)
      const glintMain = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.028, 12, 12)),
        eyeGlintMat
      );
      glintMain.position.set(side * -0.032, 0.044, 0.088);
      eyeGroup.add(glintMain);

      // Secondary tiny soft catchlight
      const glintSub = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.013, 10, 10)),
        eyeGlintMat
      );
      glintSub.position.set(side * 0.036, -0.032, 0.085);
      eyeGroup.add(glintSub);

      // Smooth curved volcanic upper eyelid for natural blinking
      const eyelid = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.128, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
        smoothObsidianMat
      );
      eyelid.name = 'eyelid';
      eyelid.rotation.x = -1.05; // open position
      eyelid.scale.set(1.04, 1.08, 0.78);
      eyeGroup.add(eyelid);

      return eyeGroup;
    };

    const leftEye = buildBeautifulEye(-1);
    const rightEye = buildBeautifulEye(1);
    headPivot.add(leftEye, rightEye);

    // --- Large Cute Rounded Volcanic Mouse Ears ---
    const buildEar = (side: -1 | 1) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.34, 0.54, -0.02);
      earPivot.rotation.set(-0.08, side * 0.25, side * -0.34);

      // Smooth rounded outer volcanic ear shell
      const outer = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.32, 24, 20)),
        smoothObsidianMat
      );
      outer.scale.set(1.0, 1.05, 0.28);
      outer.castShadow = true;
      earPivot.add(outer);

      // Warm glowing inner ear hollow
      const inner = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.24, 20, 16)),
        softMagmaMat
      );
      inner.position.z = 0.048;
      inner.scale.set(0.95, 1.0, 0.22);
      earPivot.add(inner);

      // Organic lava rim ring
      const rim = new THREE.Mesh(
        addGeo(new THREE.TorusGeometry(0.285, 0.036, 12, 28)),
        lavaSkinMat
      );
      rim.position.z = 0.024;
      rim.scale.set(1.0, 1.05, 0.85);
      earPivot.add(rim);

      return earPivot;
    };

    const leftEar = buildEar(-1);
    const rightEar = buildEar(1);
    headPivot.add(leftEar, rightEar);

    // Delicate gently curved glowing whiskers (3 per side)
    [-1, 1].forEach((side) => {
      for (let w = -1; w <= 1; w++) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.16, 0.07 + w * 0.03, 0.54),
          new THREE.Vector3(side * 0.38, 0.07 + w * 0.075, 0.58),
          new THREE.Vector3(side * 0.58, 0.04 + w * 0.115, 0.5),
        ]);
        const whisker = new THREE.Mesh(
          addGeo(new THREE.TubeGeometry(curve, 10, 0.0075, 6, false)),
          whiskerMat
        );
        headPivot.add(whisker);
      }
    });

    // --- Graceful S-Curved Organic Mouse Tail ---
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.28, -0.44);
    bodyPivot.add(tailPivot);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.14, 0.02, -0.42),
      new THREE.Vector3(-0.22, 0.18, -0.78),
      new THREE.Vector3(-0.18, 0.52, -0.96),
      new THREE.Vector3(0.14, 0.88, -0.82),
      new THREE.Vector3(0.28, 1.04, -0.62),
    ]);
    const tailSegments = 26;
    const tailGeo = addGeo(new THREE.TubeGeometry(tailCurve, tailSegments, 0.068, 10, false));
    // Smooth organic taper along the mouse tail!
    const posAttr = tailGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= tailSegments; i++) {
      const t = i / tailSegments;
      const center = tailCurve.getPoint(t);
      const taper = Math.max(0.28, 1.0 - t * 0.72);
      for (let j = 0; j <= 10; j++) {
        const idx = i * 11 + j;
        if (idx >= posAttr.count) continue;
        posAttr.setXYZ(
          idx,
          center.x + (posAttr.getX(idx) - center.x) * taper,
          center.y + (posAttr.getY(idx) - center.y) * taper,
          center.z + (posAttr.getZ(idx) - center.z) * taper
        );
      }
    }
    tailGeo.computeVertexNormals();
    const tailMesh = new THREE.Mesh(tailGeo, lavaSkinMat);
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);

    const tailTip = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.036, 12, 10)),
      softMagmaMat
    );
    tailTip.position.copy(tailCurve.getPoint(1));
    tailPivot.add(tailTip);

    // --- Compact Linked Volcanic Robot Unit (tethered to Mouse Lava!) ---
    // Clearly distinct from the organic mouse so Mouse Lava stays the hero while
    // visually showing its real linked robotic control unit.
    const robotAnchor = new THREE.Group();
    robotAnchor.position.set(1.06, 1.38, -0.34);
    scene.add(robotAnchor);

    const robotBody = new THREE.Group();
    robotAnchor.add(robotBody);

    // Rounded armored volcanic basalt chassis
    const botTorso = new THREE.Mesh(
      addGeo(new THREE.CapsuleGeometry(0.24, 0.22, 10, 18)),
      robotShellMat
    );
    botTorso.castShadow = true;
    robotBody.add(botTorso);

    // Shoulder collar ring with glowing magma seam
    const botCollar = new THREE.Mesh(
      addGeo(new THREE.TorusGeometry(0.25, 0.028, 10, 24)),
      tetherGlowMat
    );
    botCollar.rotation.x = Math.PI / 2;
    botCollar.position.y = 0.08;
    robotBody.add(botCollar);

    // Articulated glossy visor head
    const botHead = new THREE.Group();
    botHead.position.set(0, 0.34, 0.02);
    robotBody.add(botHead);

    const botHelm = new THREE.Mesh(
      addGeo(new THREE.BoxGeometry(0.38, 0.26, 0.3)),
      robotShellMat
    );
    botHelm.castShadow = true;
    botHead.add(botHelm);

    // Recessed glossy dark visor face
    const botVisor = new THREE.Mesh(
      addGeo(new THREE.BoxGeometry(0.31, 0.14, 0.04)),
      robotVisorMat
    );
    botVisor.position.set(0, 0.0, 0.145);
    botHead.add(botVisor);

    // Twin synced magma optic eyes matching Mouse Lava
    const botEyeGeo = addGeo(new THREE.SphereGeometry(0.036, 12, 10));
    const botLeftEye = new THREE.Mesh(botEyeGeo, eyeIrisMat);
    botLeftEye.position.set(-0.075, 0, 0.165);
    const botRightEye = new THREE.Mesh(botEyeGeo, eyeIrisMat);
    botRightEye.position.set(0.075, 0, 0.165);
    botHead.add(botLeftEye, botRightEye);

    // Cute compact signal antenna linking to Android/system bridge
    const antennaRod = new THREE.Mesh(
      addGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.18, 8)),
      robotJointMat
    );
    antennaRod.position.set(0.11, 0.22, -0.02);
    botHead.add(antennaRod);
    const antennaTip = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.032, 10, 10)),
      tetherGlowMat
    );
    antennaTip.position.set(0.11, 0.32, -0.02);
    botHead.add(antennaTip);

    // Articulated pointer arm (represents real Android/mouse pointer control!)
    const botPointerArm = new THREE.Group();
    botPointerArm.position.set(-0.27, 0.04, 0.08);
    robotBody.add(botPointerArm);

    const armSocket = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.068, 12, 10)),
      robotJointMat
    );
    botPointerArm.add(armSocket);

    const armSegment = new THREE.Mesh(
      addGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.28, 10)),
      robotShellMat
    );
    armSegment.rotation.x = Math.PI / 2;
    armSegment.position.set(0, -0.02, 0.16);
    botPointerArm.add(armSegment);

    const pointerNib = new THREE.Mesh(
      addGeo(new THREE.ConeGeometry(0.04, 0.11, 10)),
      tetherGlowMat
    );
    pointerNib.rotation.x = Math.PI / 2;
    pointerNib.position.set(0, -0.02, 0.34);
    botPointerArm.add(pointerNib);

    // Side stabilizer pod
    const botSidePod = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.075, 12, 10)),
      robotJointMat
    );
    botSidePod.position.set(0.26, 0.02, 0);
    robotBody.add(botSidePod);

    // Dual hover micro-thrusters with warm magma exhaust cores
    const thrusterGeo = addGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.14, 12));
    const flameGeo = addGeo(new THREE.ConeGeometry(0.048, 0.16, 10));
    flameGeo.rotateX(Math.PI);
    const botFlames: THREE.Mesh[] = [];
    [-0.1, 0.1].forEach((tx) => {
      const nozzle = new THREE.Mesh(thrusterGeo, robotJointMat);
      nozzle.position.set(tx, -0.26, -0.02);
      robotBody.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, tetherGlowMat);
      flame.position.set(tx, -0.39, -0.02);
      robotBody.add(flame);
      botFlames.push(flame);
    });

    // Small glowing backpack dock port on Mouse Lava's back for the tether
    const mouseDockPort = new THREE.Mesh(
      addGeo(new THREE.TorusGeometry(0.11, 0.022, 10, 20)),
      robotShellMat
    );
    mouseDockPort.position.set(0.28, 0.72, -0.36);
    mouseDockPort.rotation.y = 0.75;
    bodyGroup.add(mouseDockPort);

    const mouseDockCore = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.058, 12, 10)),
      tetherGlowMat
    );
    mouseDockCore.position.set(0.28, 0.72, -0.36);
    bodyGroup.add(mouseDockCore);

    // Glowing molten magma energy tether linking Mouse Lava <-> Robot unit
    const linkStart = new THREE.Vector3(0.32, 0.92, -0.36);
    const linkMidA = new THREE.Vector3(0.62, 0.82, -0.58);
    const linkMidB = new THREE.Vector3(0.88, 1.05, -0.5);
    const linkEnd = new THREE.Vector3(0.92, 1.32, -0.34);
    const linkCurve = new THREE.CatmullRomCurve3([linkStart, linkMidA, linkMidB, linkEnd]);
    const linkCable = new THREE.Mesh(
      addGeo(new THREE.TubeGeometry(linkCurve, 22, 0.02, 8, false)),
      tetherGlowMat
    );
    scene.add(linkCable);

    // Animated traveling data/magma pulse beads along the Mouse Lava <-> Robot link
    const pulseBeadA = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.042, 10, 10)),
      eyeGlintMat
    );
    const pulseBeadB = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.034, 10, 10)),
      tetherGlowMat
    );
    scene.add(pulseBeadA, pulseBeadB);

    // --- Soft Rising Volcanic Embers ---
    const emberCount = 42;
    const emberGeo = addGeo(new THREE.SphereGeometry(0.022, 6, 6));
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffa629 });
    disposables.push(emberMat);
    const embers = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    embers.frustumCulled = false;

    const emberMeta = Array.from({ length: emberCount }, (_, i) => ({
      angle: (i / emberCount) * Math.PI * 2 * 3.1,
      radius: 0.78 + ((i * 19) % 100) / 100 * 1.15,
      y: ((i * 31) % 100) / 100 * 2.45,
      speed: 0.2 + ((i * 13) % 100) / 100 * 0.38,
      scale: 0.55 + ((i * 23) % 100) / 100 * 0.85,
    }));
    scene.add(embers);

    // Click / poke reaction
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pokeImpulse = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects([...mouseRoot.children, ...robotAnchor.children], true);
      if (hits.length > 0) {
        pokeImpulse = 1.0;
        onPokeRef.current?.();
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => setWebglError(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let resizeRafId = 0;
    let lastObservedW = Math.round(width);
    let lastObservedH = Math.round(height);
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const w = Math.max(Math.round(entry.contentRect.width), 160);
      const h = Math.max(Math.round(entry.contentRect.height), 160);
      if (w === lastObservedW && h === lastObservedH) return;
      lastObservedW = w;
      lastObservedH = h;
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let elapsed = 0;
    let lastTime = performance.now();
    let blinkTimer = 2.6;
    let blinkProgress = 0;
    let smoothedAudio = 0;
    let smoothedGlow = 1.45;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const curMood = moodRef.current;
      const cfg = MOOD_GLOW[curMood] || MOOD_GLOW.idle;
      const rawAudio = Math.min(1, Math.max(0, audioRef.current));
      smoothedAudio = THREE.MathUtils.damp(smoothedAudio, rawAudio, 12, dt);

      if (pokeImpulse > 0.001) {
        pokeImpulse = THREE.MathUtils.damp(pokeImpulse, 0, 5.2, dt);
      } else {
        pokeImpulse = 0;
      }

      _targetColor.setHex(cfg.color);
      lavaSkinMat.emissive.lerp(_targetColor, Math.min(1, dt * 4));
      softMagmaMat.emissive.lerp(_targetColor, Math.min(1, dt * 4));
      tetherGlowMat.emissive.lerp(_targetColor, Math.min(1, dt * 4));
      warmFill.color.lerp(_targetColor, Math.min(1, dt * 4));
      emberMat.color.lerp(_targetColor, Math.min(1, dt * 4));

      const heartbeat = Math.sin(elapsed * 2.5 * cfg.speed) * 0.22;
      smoothedGlow = THREE.MathUtils.damp(
        smoothedGlow,
        cfg.emissive + heartbeat + smoothedAudio * 1.15 + pokeImpulse * 1.1,
        8,
        dt
      );
      lavaSkinMat.emissiveIntensity = smoothedGlow * 0.88;
      softMagmaMat.emissiveIntensity = smoothedGlow * 0.96;
      tetherGlowMat.emissiveIntensity = 1.65 + smoothedGlow * 0.55;
      eyeIrisMat.emissiveIntensity = 1.9 + smoothedAudio * 0.65 + pokeImpulse * 0.9;
      warmFill.intensity = 2.8 + smoothedGlow * 0.72;

      volcanicTex.emissiveMap.offset.y = (elapsed * 0.012 * cfg.speed) % 1;

      // Gentle breathing & cheerful hop on poke
      const breath = Math.sin(elapsed * 2.0) * 0.024;
      bodyPivot.position.y = Math.sin(pokeImpulse * Math.PI) * 0.22;
      bodyGroup.scale.set(1 + breath * 0.4, 1 + breath * 0.75, 1 + breath * 0.4);
      bodyGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.04;

      // Smooth cursor head & eye gaze tracking
      const p = pointerRef.current;
      const lookYaw = THREE.MathUtils.clamp(p.x * 0.48, -0.48, 0.48);
      const lookPitch = THREE.MathUtils.clamp(
        p.y * 0.26 + (curMood === 'thinking' ? -0.1 : 0),
        -0.3,
        0.3
      );
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, lookYaw, 6.5, dt);
      headPivot.rotation.x = THREE.MathUtils.damp(
        headPivot.rotation.x,
        lookPitch + Math.sin(elapsed * 1.6) * 0.02,
        6.5,
        dt
      );
      headPivot.rotation.z = THREE.MathUtils.damp(
        headPivot.rotation.z,
        curMood === 'thinking' ? 0.14 : curMood === 'listening' ? -0.05 : 0,
        5,
        dt
      );

      // Cute ear wiggle & perk while listening
      const perk = curMood === 'listening' || curMood === 'surprised' ? 0.18 : 0;
      leftEar.rotation.x = THREE.MathUtils.damp(
        leftEar.rotation.x,
        -0.08 + perk + Math.sin(elapsed * 2.4) * 0.035,
        7,
        dt
      );
      rightEar.rotation.x = THREE.MathUtils.damp(
        rightEar.rotation.x,
        -0.08 + perk + Math.cos(elapsed * 2.2) * 0.035,
        7,
        dt
      );

      // Natural blinking eyelids & subtle pupil tracking
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkProgress = 1.0;
        blinkTimer = 2.8 + Math.random() * 2.8;
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - dt * 6.0);
      }
      const lidAngle = blinkProgress > 0.45 ? 0.12 : -1.08;
      [leftEye, rightEye].forEach((eg) => {
        const lid = eg.getObjectByName('eyelid');
        if (lid) {
          lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, lidAngle, 20, dt);
        }
        const pup = eg.getObjectByName('pupil');
        if (pup) {
          pup.position.x = THREE.MathUtils.damp(pup.position.x, p.x * 0.018, 8, dt);
          pup.position.y = THREE.MathUtils.damp(pup.position.y, p.y * 0.014, 8, dt);
        }
      });

      // Soft mouth glow while speaking
      const mouthScale =
        curMood === 'speaking'
          ? 1.0 + smoothedAudio * 1.45 + Math.abs(Math.sin(elapsed * 12)) * 0.35
          : 0.72;
      mouthGlow.scale.y = THREE.MathUtils.damp(mouthGlow.scale.y, mouthScale, 14, dt);

      // Expressive front paws
      const pawBob = Math.sin(elapsed * 2.2) * 0.045;
      leftArm.rotation.x = THREE.MathUtils.damp(
        leftArm.rotation.x,
        pawBob + (curMood === 'happy' ? -0.22 : 0) - pokeImpulse * 0.35,
        7,
        dt
      );
      rightArm.rotation.x = THREE.MathUtils.damp(
        rightArm.rotation.x,
        -pawBob + (curMood === 'happy' ? -0.22 : 0) - pokeImpulse * 0.35,
        7,
        dt
      );

      // Organic swaying mouse tail
      const tailSpeed = curMood === 'gaming' || curMood === 'happy' ? 3.2 : 1.5;
      tailPivot.rotation.y = Math.sin(elapsed * tailSpeed) * 0.22;
      tailPivot.rotation.z = Math.cos(elapsed * tailSpeed * 0.65) * 0.07;

      // Linked volcanic robot companion hovering, mirroring cursor & pulsing link
      robotBody.position.y = Math.sin(elapsed * 2.1 + 0.6) * 0.08 + Math.sin(pokeImpulse * Math.PI) * 0.14;
      robotBody.rotation.z = Math.sin(elapsed * 1.2) * 0.045;
      botHead.rotation.y = THREE.MathUtils.damp(botHead.rotation.y, lookYaw * 0.95 - 0.16, 6.5, dt);
      botHead.rotation.x = THREE.MathUtils.damp(botHead.rotation.x, lookPitch * 0.8, 6.5, dt);
      botPointerArm.rotation.y = THREE.MathUtils.damp(botPointerArm.rotation.y, lookYaw * 0.75 - 0.1, 7, dt);
      botPointerArm.rotation.x = THREE.MathUtils.damp(botPointerArm.rotation.x, lookPitch * 0.85 - 0.08, 7, dt);
      botFlames.forEach((fl, fi) => {
        fl.scale.y = 0.82 + Math.sin(elapsed * 18 + fi * 1.7) * 0.26 + smoothedAudio * 0.55;
      });

      const pulseT = (elapsed * (0.65 + cfg.speed * 0.18)) % 1;
      const pulseT2 = (pulseT + 0.5) % 1;
      pulseBeadA.position.copy(linkCurve.getPoint(pulseT));
      pulseBeadB.position.copy(linkCurve.getPoint(pulseT2));

      // Soft rising embers
      for (let i = 0; i < emberCount; i++) {
        const em = emberMeta[i];
        const yPos = (em.y + elapsed * em.speed * cfg.heat) % 2.5;
        const a = em.angle + elapsed * 0.32 * (i % 2 === 0 ? 1 : -0.6);
        const rad = em.radius + Math.sin(elapsed * 1.2 + i) * 0.06;
        const fade = Math.sin((yPos / 2.5) * Math.PI);
        _dummy.position.set(Math.cos(a) * rad, 0.22 + yPos, Math.sin(a) * rad);
        _dummy.scale.setScalar(em.scale * fade);
        _dummy.updateMatrix();
        embers.setMatrixAt(i, _dummy.matrix);
      }
      embers.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [compact]);

  if (webglError) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[#110E0C] ${className}`}
      >
        <img
          src="/src/assets/images/mouse_lava_showcase_1798480490782.jpg"
          alt="شخصية Mouse Lava"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-90"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-ml-label="شخصية Mouse Lava ثلاثية الأبعاد"
      data-ml-id="ml-3d-character"
      className={`relative h-full w-full touch-none select-none ${className}`}
    />
  );
}
