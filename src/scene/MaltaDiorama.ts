import { coastalLight, villages } from './Harbour';
import * as THREE from 'three';
import type { MapId } from '../types';
import { PALETTE } from '../data/artDirection';
import { MAP_CONFIGS } from '../data/maps';
import {
  getMediterraneanNightSkyTexture,
  getMediterraneanSkyTexture,
  getSeaSparkleTexture,
  getSunGlintTexture,
  getSunGlowTexture,
} from '../utils/textures';

interface MapBeaconRef {
  mapId: MapId;
  anchor: THREE.Group;
  hitMesh: THREE.Mesh;
  diamond: THREE.Mesh;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
}

interface BoatRef {
  group: THREE.Group;
  wake: THREE.Mesh;
  lanternMat?: THREE.MeshBasicMaterial;
  baseY: number;
  phase: number;
  radiusX: number;
  radiusZ: number;
  orbitSpeed: number;
  centerX: number;
  centerZ: number;
}

interface PlaneContrailPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

interface FireworkSpark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
}

interface DioramaFirework {
  rocketMesh: THREE.Mesh;
  rocketMat: THREE.MeshBasicMaterial;
  sparks: FireworkSpark[];
  originX: number;
  originY: number;
  originZ: number;
  peakY: number;
  age: number;
  ascentDur: number;
  burstDur: number;
  exploded: boolean;
  colorHex: number;
}

interface BirdRef {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

interface CloudRef {
  group: THREE.Group;
  speed: number;
  orbitAngle: number;
  orbitRadius: number;
  y: number;
  distant: boolean;
  limit: number;
}

interface HillFeature {
  x: number;
  z: number;
  rx: number;
  rz: number;
  height: number;
}

interface IslandConfig {
  name: string;
  outline: [number, number][];
  contourSamples: number;
  step: number;
  baseHeight: number;
  hillAmp: number;
  hills: HillFeature[];
}

interface BuiltIslandData {
  contour: [number, number][];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  config: IslandConfig;
}

const SEA_LEVEL = -0.35;

/**
 * Sculpted sunlit Mediterranean 3D diorama of the Maltese archipelago (Malta, Gozo, Comino, Cominotto, Filfla)
 * with continuous vertex-colored coastal cliffs, rolling inland hills, Valletta skyline, Triton beacon,
 * infinite radial ocean waves, atmospheric sky dome, boats, soaring gulls, and layered clouds.
 */
export class MaltaDiorama {
  readonly root = new THREE.Group();
  readonly islandGroup = new THREE.Group();
  private readonly tritonAnchor = new THREE.Object3D();
  private readonly beaconRings: THREE.Mesh[] = [];
  private readonly mapBeacons = new Map<MapId, MapBeaconRef>();
  private readonly beaconHitMeshes: THREE.Mesh[] = [];
  private selectedBeaconId: MapId | null = 'valletta';
  private hoveredBeaconId: MapId | null = null;
  private showAllBeacons = false;
  private readonly foamMeshes: THREE.Mesh[] = [];
  private readonly boats: BoatRef[] = [];
  private readonly birds: BirdRef[] = [];
  private readonly clouds: CloudRef[] = [];
  private readonly islandsData: BuiltIslandData[] = [];

  private seaMesh!: THREE.Mesh;
  private seaMat!: THREE.MeshStandardMaterial;
  private seaTex!: THREE.CanvasTexture;
  private seaBaseY!: Float32Array;
  private seaWaveWeights!: Float32Array;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private sunHalo!: THREE.Sprite;
  private sunCore!: THREE.Sprite;
  private moonHalo!: THREE.Sprite;
  private moonCore!: THREE.Sprite;
  private starsPoints!: THREE.Points;
  private starBaseColors!: Float32Array;
  private starPhases!: Float32Array;
  private sunGlintMesh!: THREE.Mesh;
  private italyMat!: THREE.MeshStandardMaterial;
  private africaMat!: THREE.MeshStandardMaterial;
  private readonly distantNightLightsGroup = new THREE.Group();
  private planeGroup!: THREE.Group;
  private planeStrobeMesh!: THREE.Mesh;
  private planeStrobeMat!: THREE.MeshBasicMaterial;
  private readonly planeContrails: PlaneContrailPuff[] = [];
  private planeX = 32;
  private planeContrailTimer = 0;
  private readonly fireworks: DioramaFirework[] = [];
  private fireworkSpawnTimer = 0.6;
  private readonly cloudMats: { mat: THREE.MeshStandardMaterial; warmTint: boolean; baseOpacity: number }[] = [];
  private readonly cityLightsGroup = new THREE.Group();
  private readonly cityLightHalos: { mesh: THREE.Mesh; baseScale: number; phase: number }[] = [];
  private nightMode = false;
  private elapsed = 0;

  private updateCoast: ReturnType<typeof coastalLight>;
  private lightWindows: ReturnType<typeof villages>;
  constructor() {
    this.buildSkyAndSun();
    this.buildInfiniteOcean();
    this.buildDistantCountries();
    this.buildIslands();
    this.islandGroup.rotation.y = innerHeight>innerWidth ? -1.28 : -.47;
    this.updateCoast = coastalLight(this.seaMat, (x,z)=>{
      let sd=-5;
      for(const isl of this.islandsData){
        if(x<isl.minX-4 || x>isl.maxX+4 || z<isl.minZ-4 || z>isl.maxZ+4)continue;
        sd=Math.max(sd,this.computeSignedDistance(x,z,isl.contour));
      }
      return sd;
    });
    this.lightWindows = villages(this.islandGroup,(x,z)=>this.sampleIslandHeight(x,z));
    this.buildLandmarks();
    this.buildCityLights();
    this.buildMapBeacons();
    this.buildFoliage();
    this.buildBoatsAndBirds();
    this.buildAirliner();
    this.buildFireworksPool();
    this.buildClouds();
    this.root.add(this.islandGroup);
  }

  private buildSkyAndSun(): void {
    const skyGeo = new THREE.SphereGeometry(950, 48, 32);
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: getMediterraneanSkyTexture(),
      color: 0xffffff,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyDomeMat);
    skyDome.rotation.y = Math.PI * 0.25;
    const skyNight={value:0};
    skyDome.onBeforeRender=()=>{skyNight.value=Number(this.nightMode)};
    this.skyDomeMat.onBeforeCompile = shader => {
      shader.uniforms.skyNight=skyNight;
      shader.vertexShader = 'varying vec3 skyPos;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n skyPos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = 'uniform float skyNight; varying vec3 skyPos;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 ray=normalize(skyPos-cameraPosition);
        float h=clamp(ray.y,0.,1.);
        float glow=distance(ray,normalize(vec3(.24,.065,-1.)));
        vec3 sky=mix(vec3(1.,.74,.5),vec3(.033,.41,1.22),smoothstep(.0,.098,h));
        sky=mix(sky,vec3(.038,.24,.81),smoothstep(.2,.62,h));
        sky+=vec3(1.,.58,.18)*(.19/(.088+glow*4.));
        diffuseColor.rgb=mix(sky,mix(vec3(.015,.043,.114),diffuseColor.rgb,smoothstep(.0,.117,h)),skyNight);
      `);
    };
    this.root.add(skyDome);

    const sunTex = getSunGlowTexture();
    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunTex,
        color: 0xffdf9a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        fog: false,
        depthWrite: false,
      })
    );
    this.sunHalo.position.set(121, 34, -520);
    this.sunHalo.scale.set(143, 143, 1);
    this.root.add(this.sunHalo);

    this.sunCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunTex,
        color: 0xfff8de,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        fog: false,
        depthWrite: false,
      })
    );
    this.sunCore.position.set(121, 34, -520);
    this.sunCore.scale.set(46, 46, 1);
    this.root.add(this.sunCore);

    // Moon sprites for starry Mediterranean night mode
    this.moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunTex,
        color: 0x92b8f5,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        fog: false,
        depthWrite: false,
      })
    );
    this.moonHalo.position.set(121, 34, -520);
    this.moonHalo.scale.set(140, 140, 1);
    this.moonHalo.visible = false;
    this.root.add(this.moonHalo);

    this.moonCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunTex,
        color: 0xe6f0ff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        fog: false,
        depthWrite: false,
      })
    );
    this.moonCore.position.set(121, 34, -520);
    this.moonCore.scale.set(32, 32, 1);
    this.moonCore.visible = false;
    this.root.add(this.moonCore);

    // Subtle twinkling star field across the upper hemisphere (visible only in night mode)
    const starCount = 360;
    const starPos = new Float32Array(starCount * 3);
    this.starBaseColors = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    this.starPhases = new Float32Array(starCount);
    let starSeed = 91;
    const starRand = (): number => {
      starSeed = (starSeed * 1664525 + 1013904223) % 4294967296;
      return starSeed / 4294967296;
    };
    const tmpStarCol = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const theta = starRand() * Math.PI * 2;
      const phi = Math.acos(0.06 + starRand() * 0.92); // upper sky dome
      const r = 790 + starRand() * 70;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tintPick = starRand();
      if (tintPick < 0.22) tmpStarCol.setHex(0xffe6b3);
      else if (tintPick < 0.45) tmpStarCol.setHex(0xcbe0ff);
      else tmpStarCol.setHex(0xffffff);

      const brightness = 0.55 + starRand() * 0.45;
      this.starBaseColors[i * 3] = tmpStarCol.r * brightness;
      this.starBaseColors[i * 3 + 1] = tmpStarCol.g * brightness;
      this.starBaseColors[i * 3 + 2] = tmpStarCol.b * brightness;
      starColors[i * 3] = this.starBaseColors[i * 3];
      starColors[i * 3 + 1] = this.starBaseColors[i * 3 + 1];
      starColors[i * 3 + 2] = this.starBaseColors[i * 3 + 2];
      this.starPhases[i] = starRand() * Math.PI * 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 4.2,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      fog: false,
      depthWrite: false,
    });
    this.starsPoints = new THREE.Points(starGeo, starMat);
    this.starsPoints.visible = false;
    this.root.add(this.starsPoints);

    // Shimmering sun-glint reflection band extending from the archipelago toward the horizon sun
    const glintGeo = new THREE.PlaneGeometry(46, 420);
    glintGeo.rotateX(-Math.PI / 2);
    const glintMat = new THREE.MeshBasicMaterial({
      map: getSunGlintTexture(),
      color: 0xffeeb8,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sunGlintMesh = new THREE.Mesh(glintGeo, glintMat);
    const sunDirAngle = Math.atan2(240, -520);
    this.sunGlintMesh.rotation.y = -sunDirAngle;
    this.sunGlintMesh.position.set(106, -0.3, -230);
    this.sunGlintMesh.visible = false;
  }

  private buildInfiniteOcean(): void {
    const radii = [
      0, 2.5, 5, 8, 11.5, 15, 19, 23.5, 28.5, 34, 41, 50, 62, 78, 100, 132, 180, 260, 400, 640, 960,
    ];
    const segs = 72;
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const nearCol = new THREE.Color(PALETTE.SEA_FOAM).lerp(new THREE.Color(0x1a94bc), 0.7);
    const midCol = new THREE.Color(PALETTE.HARBOUR_BLUE).lerp(new THREE.Color(0x1171a1), 0.65);
    const farCol = new THREE.Color(PALETTE.HARBOUR_BLUE);
    const tmpCol = new THREE.Color();

    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const radius = radii[rIdx];
      const tMid = Math.min(1, radius / 90);
      const tFar = Math.min(1, Math.max(0, (radius - 90) / 480));
      tmpCol.copy(nearCol).lerp(midCol, tMid).lerp(farCol, tFar);

      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        positions.push(x, 0, z);
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
        uvs.push(x / 90, z / 90);
      }
    }

    const ringStride = segs + 1;
    for (let rIdx = 0; rIdx < radii.length - 1; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * ringStride + s;
        const b = a + 1;
        const c = (rIdx + 1) * ringStride + s;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const seaGeo = new THREE.BufferGeometry();
    seaGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    seaGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    seaGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    seaGeo.setIndex(indices);
    seaGeo.computeVertexNormals();

    const posAttr = seaGeo.attributes.position as THREE.BufferAttribute;
    this.seaBaseY = new Float32Array(posAttr.count);
    this.seaWaveWeights = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const dist = Math.hypot(vx, vz);
      this.seaBaseY[i] = posAttr.getY(i);
      const t = Math.max(0, Math.min(1, (dist - 45) / (130 - 45)));
      // Smoothstep fade to 0 far out so horizon silhouette remains razor-clean
      this.seaWaveWeights[i] = 1 - t * t * (3 - 2 * t);
    }

    this.seaTex = getSeaSparkleTexture().clone();
    this.seaTex.needsUpdate = true;

    this.seaMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.seaTex,
      roughness: 0.52,
      metalness: 0.02,
      flatShading: false,
    });
    this.seaMesh = new THREE.Mesh(seaGeo, this.seaMat);
    this.seaMesh.position.y = SEA_LEVEL;
    this.seaMesh.receiveShadow = true;
    this.root.add(this.seaMesh);
  }

  /**
   * Distant horizon landmass silhouettes (Tip of Italy / Calabria to the NE,
   * Tunisia / North Africa to the SW) framing Malta cleanly in the central Mediterranean sea.
   */
  private buildDistantCountries(): void {
    this.italyMat = new THREE.MeshStandardMaterial({
      color: 0x67859a,
      roughness: 0.9,
      flatShading: false,
    });
    this.africaMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4a0,
      roughness: 0.95,
    });

    const backdropGroup = new THREE.Group();

    // Tip of Italy (Calabria boot toe + Aspromonte ridge) to the NE
    const italyGroup = new THREE.Group();
    const calabriaSpecs: [number, number, number, number, number][] = [
      [39, -82, 12, 4.2, 7.5],
      [50, -86, 14, 6.0, 8.5],
      [62, -91, 15, 7.4, 9.0],
      [74, -97, 16, 6.6, 8.5],
    ];
    for (const [ix, iz, iw, ih, id] of calabriaSpecs) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(iw, ih * 1.45, 7), this.italyMat);
      m.scale.set(1.0, 1.0, id / iw);
      m.position.set(ix, SEA_LEVEL + ih * 0.36, iz);
      italyGroup.add(m);
    }
    backdropGroup.add(italyGroup);

    // Coastal night city lights along Calabria coastline
    const lightGeo = new THREE.SphereGeometry(0.24, 6, 5);
    const lightMatAmber = new THREE.MeshBasicMaterial({ color: 0xffd37a });
    const lightMatGold = new THREE.MeshBasicMaterial({ color: 0xffe9a6 });
    const coastalTowns: [number, number, number, number][] = [
      [40, -73, 9, 6],   // Reggio Calabria
      [56, -77, 10, 5],  // Southern Calabria coast
    ];
    for (const [cx, cz, spread, cnt] of coastalTowns) {
      for (let i = 0; i < cnt; i++) {
        const t = cnt > 1 ? i / (cnt - 1) - 0.5 : 0;
        const b = new THREE.Mesh(lightGeo, i % 2 === 0 ? lightMatAmber : lightMatGold);
        b.position.set(cx + t * spread, SEA_LEVEL + 0.55 + (i % 3) * 0.22, cz + Math.sin(i * 1.9) * 1.4);
        this.distantNightLightsGroup.add(b);
      }
    }
    this.distantNightLightsGroup.visible = false;
    backdropGroup.add(this.distantNightLightsGroup);
    backdropGroup.scale.set(1.7,.39,1.7);this.root.add(backdropGroup);

    // Distant Tunisian / North African Atlas coast silhouette to the South-Southwest
    const tunisiaGroup = new THREE.Group();
    for (const [tx, tz, tr, th] of [
      [-165, 130, 38, 6.2],
      [-130, 155, 42, 7.2],
      [-90, 175, 34, 5.6],
      [-190, 95, 32, 5.0],
    ] as [number, number, number, number][]) {
      const dune = new THREE.Mesh(new THREE.ConeGeometry(tr, th * 1.3, 8), this.africaMat);
      dune.scale.set(1.1, 1.0, 0.45);
      dune.position.set(tx, SEA_LEVEL + th * 0.34, tz);
      tunisiaGroup.add(dune);
    }
    this.islandGroup.add(tunisiaGroup);
  }

  private sampleSmoothContour(points: [number, number][], segments: number): [number, number][] {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'centripetal',
      0.5
    );
    return curve.getSpacedPoints(segments).slice(0, segments).map((v) => [v.x, v.z]);
  }

  private computeSignedDistance(px: number, pz: number, poly: [number, number][]): number {
    let inside = false;
    let minDistSq = Infinity;
    const n = poly.length;

    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i][0];
      const zi = poly[i][1];
      const xj = poly[j][0];
      const zj = poly[j][1];

      if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi) {
        inside = !inside;
      }

      const dx = xi - xj;
      const dz = zi - zj;
      const lenSq = dx * dx + dz * dz;
      let t = lenSq > 1e-10 ? ((px - xj) * dx + (pz - zj) * dz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const projX = xj + t * dx;
      const projZ = zj + t * dz;
      const distSq = (px - projX) * (px - projX) + (pz - projZ) * (pz - projZ);
      if (distSq < minDistSq) minDistSq = distSq;
    }

    const dist = Math.sqrt(minDistSq);
    return inside ? dist : -dist;
  }

  private evalIslandElevation(px: number, pz: number, sd: number, cfg: IslandConfig): number {
    if (sd <= 0) {
      // Submerged bathymetric apron dipping cleanly below SEA_LEVEL (-0.35)
      const norm = Math.max(0, Math.min(1, -sd / 0.85));
      return -0.06 - norm * 0.68;
    }

    const cliffRise = Math.pow(Math.min(1, sd / 1.15), 0.56) * cfg.baseHeight;
    const undulation =
      (Math.sin(px * 0.72 + pz * 0.45) * 0.5 +
        Math.cos(px * 0.41 - pz * 0.85) * 0.35 +
        Math.sin(px * 1.4 + pz * 1.1) * 0.15) *
      cfg.hillAmp *
      Math.min(1, sd / 0.8);

    let hillBoost = 0;
    const coastFactor = Math.min(1, sd / 0.55);
    for (const h of cfg.hills) {
      const dx = (px - h.x) / h.rx;
      const dz = (pz - h.z) / h.rz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 3.5) {
        hillBoost += h.height * Math.exp(-d2 * 1.6) * coastFactor;
      }
    }

    return Math.max(-0.04, cliffRise + undulation + hillBoost - 0.12);
  }

  private sampleIslandHeight(px: number, pz: number): number {
    let bestY = SEA_LEVEL - 0.3;
    for (const isl of this.islandsData) {
      if (px < isl.minX || px > isl.maxX || pz < isl.minZ || pz > isl.maxZ) continue;
      const sd = this.computeSignedDistance(px, pz, isl.contour);
      if (sd > -0.75) {
        const y = this.evalIslandElevation(px, pz, sd, isl.config);
        if (y > bestY) bestY = y;
      }
    }
    return bestY;
  }

  private buildSculptedIsland(cfg: IslandConfig): THREE.Mesh {
    const contour = this.sampleSmoothContour(cfg.outline, cfg.contourSamples);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of contour) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const pad = 1.4;
    minX -= pad;
    maxX += pad;
    minZ -= pad;
    maxZ += pad;

    this.islandsData.push({ contour, minX, maxX, minZ, maxZ, config: cfg });

    const cols = Math.ceil((maxX - minX) / cfg.step) + 1;
    const rows = Math.ceil((maxZ - minZ) / cfg.step) + 1;

    const sds = new Float32Array(cols * rows);
    const heights = new Float32Array(cols * rows);
    const vertMap = new Int32Array(cols * rows).fill(-1);

    for (let r = 0; r < rows; r++) {
      const z = minZ + r * cfg.step;
      for (let c = 0; c < cols; c++) {
        const x = minX + c * cfg.step;
        const idx = r * cols + c;
        const sd = this.computeSignedDistance(x, z, contour);
        sds[idx] = sd;
        if (sd > -1.05) {
          heights[idx] = this.evalIslandElevation(x, z, sd, cfg);
        }
      }
    }

    const positions: number[] = [];
    const vertSds: number[] = [];
    const indices: number[] = [];

    const ensureVert = (r: number, c: number): number => {
      const gIdx = r * cols + c;
      if (vertMap[gIdx] !== -1) return vertMap[gIdx];
      const vIdx = positions.length / 3;
      const x = minX + c * cfg.step;
      const z = minZ + r * cfg.step;
      positions.push(x, heights[gIdx], z);
      vertSds.push(sds[gIdx]);
      vertMap[gIdx] = vIdx;
      return vIdx;
    };

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i00 = r * cols + c;
        const i10 = i00 + 1;
        const i01 = i00 + cols;
        const i11 = i01 + 1;
        if (sds[i00] > -0.75 || sds[i10] > -0.75 || sds[i01] > -0.75 || sds[i11] > -0.75) {
          const v00 = ensureVert(r, c);
          const v10 = ensureVert(r, c + 1);
          const v01 = ensureVert(r + 1, c);
          const v11 = ensureVert(r + 1, c + 1);
          indices.push(v00, v01, v10);
          indices.push(v10, v01, v11);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const normAttr = geo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);

    const colTurq = new THREE.Color(0x35c8be);
    const colWetRock = new THREE.Color(0xccb17e);
    const colCliff = new THREE.Color(0xe8ce92);
    const colOlive = new THREE.Color(0x629536);
    const colSage = new THREE.Color(0x96b55e);
    const colOchre = new THREE.Color(0xd6c08a);
    const colSummit = new THREE.Color(0xe4d5a8);
    const outCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const ny = normAttr.getY(i);
      const sd = vertSds[i];

      if (vy < -0.18) {
        const t = Math.max(0, Math.min(1, (vy + 0.65) / 0.47));
        outCol.copy(colTurq).lerp(colWetRock, t * 0.4);
      } else if (vy < 0.14) {
        const t = Math.max(0, Math.min(1, (vy + 0.18) / 0.32));
        outCol.copy(colWetRock).lerp(colCliff, t);
      } else if (ny < 0.78 || sd < 0.42) {
        outCol.copy(colCliff);
      } else {
        const patch = 0.5 + 0.5 * Math.sin(vx * 0.85 + vz * 0.72);
        const valleyWeight = 0.5 + 0.5 * Math.cos(vx * 0.55 - vz * 0.63);
        outCol.copy(colSage).lerp(colOlive, valleyWeight * 0.65).lerp(colOchre, patch * 0.52);
        if (vy > 0.78) {
          outCol.lerp(colSummit, Math.min(0.55, (vy - 0.78) * 0.7));
        }
      }

      // Small, irregular fields with sun-bleached limestone boundaries.
      if (ny>.84 && sd>.51) {
        const u=(vx*.92+vz*.35)*2.21+.13*Math.sin(vz*2);
        const v=(vz*.92-vx*.35)*2.83+.18*Math.cos(vx);
        const patch=Math.sin(Math.floor(u)*12.81+Math.floor(v)*73.15);
        outCol.lerp(patch>0?colOlive:colOchre,.34*Math.abs(patch));
        if (Math.abs(u-Math.round(u))<.055 || Math.abs(v-Math.round(v))<.048) outCol.lerp(colCliff,.27);
      }
      colors[i * 3] = outCol.r;
      colors[i * 3 + 1] = outCol.g;
      colors[i * 3 + 2] = outCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.03,
      flatShading: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.islandGroup.add(mesh);

    // Delicate white shoreline foam collar hugging the smooth contour
    this.buildShorelineFoam(contour);
    return mesh;
  }

  private buildShorelineFoam(contour: [number, number][]): void {
    const n = contour.length;
    const verts: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i < n; i++) {
      const prev = contour[(i - 1 + n) % n];
      const curr = contour[i];
      const next = contour[(i + 1) % n];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const len = Math.hypot(tx, tz) || 1;
      // Right/left check: compute outward normal using tiny probe
      let nx = tz / len;
      let nz = -tx / len;
      if (this.computeSignedDistance(curr[0] + nx * 0.1, curr[1] + nz * 0.1, contour) > 0) {
        nx = -nx;
        nz = -nz;
      }

      verts.push(curr[0] + nx * 0.03, SEA_LEVEL + 0.05, curr[1] + nz * 0.03);
      verts.push(curr[0] + nx * 0.29, SEA_LEVEL + 0.04, curr[1] + nz * 0.29);
    }

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a = i * 2;
      const b = a + 1;
      const c = next * 2;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }

    const foamGeo = new THREE.BufferGeometry();
    foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    foamGeo.setIndex(idx);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const foam = new THREE.Mesh(foamGeo, foamMat);
    this.foamMeshes.push(foam);
    this.islandGroup.add(foam);
  }

  private buildIslands(): void {
    // 1. Malta (Main Island)
    this.buildSculptedIsland({
      name: 'Malta',
      outline: [
        [-11.5, -1.6],
        [-10.2, -3.1],
        [-7.8, -2.5],
        [-6.0, -3.6],
        [-3.5, -3.2],
        [-0.8, -2.6],
        [1.2, -2.1],
        [2.0, -1.1],
        [2.2, -1.9],
        [3.7, -2.35],
        [3.95, -1.45],
        [2.65, -0.8],
        [3.85, -0.35],
        [5.4, 0.7],
        [6.4, 2.3],
        [5.2, 4.1],
        [2.8, 5.1],
        [-0.4, 5.2],
        [-3.8, 4.4],
        [-7.4, 3.0],
        [-9.8, 1.4],
        [-11.4, -0.2],
      ],
      contourSamples: 96,
      step: 0.124,
      baseHeight: 0.72,
      hillAmp: 0.22,
      hills: [
        { x: -3.4, z: 1.3, rx: 1.9, rz: 1.5, height: 0.56 }, // Mdina / Rabat plateau
        { x: -5.8, z: 2.3, rx: 2.8, rz: 1.4, height: 0.52 }, // Dingli Cliffs ridge
        { x: -8.6, z: -1.1, rx: 2.0, rz: 1.3, height: 0.34 }, // Mellieha ridge
        { x: 2.7, z: -1.45, rx: 1.2, rz: 0.65, height: 0.25 }, // Sciberras (Valletta)
      ],
    });

    // 2. Gozo (Għawdex)
    this.buildSculptedIsland({
      name: 'Gozo',
      outline: [
        [-18.8, -6.2],
        [-16.4, -7.8],
        [-13.5, -7.3],
        [-11.8, -5.6],
        [-12.6, -4.0],
        [-15.6, -3.5],
        [-18.2, -4.4],
      ],
      contourSamples: 56,
      step: 0.124,
      baseHeight: 0.65,
      hillAmp: 0.18,
      hills: [
        { x: -15.3, z: -5.6, rx: 1.4, rz: 1.1, height: 0.42 }, // Cittadella plateau
        { x: -15.2, z: -4.1, rx: 1.9, rz: 0.7, height: 0.28 }, // Ta' Cenc cliffs
      ],
    });

    // 3. Comino (Kemmuna)
    this.buildSculptedIsland({
      name: 'Comino',
      outline: [
        [-12.4, -3.45],
        [-10.9, -3.75],
        [-10.6, -2.65],
        [-12.1, -2.45],
      ],
      contourSamples: 32,
      step: 0.098,
      baseHeight: 0.45,
      hillAmp: 0.12,
      hills: [{ x: -11.4, z: -3.05, rx: 0.9, rz: 0.6, height: 0.22 }],
    });

    // 4. Cominotto (Kemmunett) across the Blue Lagoon
    this.buildSculptedIsland({
      name: 'Cominotto',
      outline: [
        [-12.8, -3.15],
        [-12.5, -3.45],
        [-12.45, -2.85],
        [-12.75, -2.75],
      ],
      contourSamples: 20,
      step: 0.22,
      baseHeight: 0.34,
      hillAmp: 0.08,
      hills: [],
    });

    // 5. Filfla sea-stack islet off SW Dingli Cliffs
    this.buildSculptedIsland({
      name: 'Filfla',
      outline: [
        [-6.35, 5.0],
        [-5.65, 4.95],
        [-5.6, 5.45],
        [-6.3, 5.5],
      ],
      contourSamples: 20,
      step: 0.2,
      baseHeight: 0.46,
      hillAmp: 0.06,
      hills: [],
    });

    // Glowing Blue Lagoon turquoise water cove between Comino & Cominotto
    const lagoon = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 28),
      new THREE.MeshBasicMaterial({
        color: 0x4af0e0,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    );
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.set(-12.35, SEA_LEVEL + 0.03, -3.05);
    this.islandGroup.add(lagoon);
  }

  private buildLandmarks(): void {
    // Layer low broken rock shelves below the limestone ledges.
    const rock=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),new THREE.MeshStandardMaterial({flatShading:true}),750);
    const matrix=new THREE.Object3D(), tint=new THREE.Color();
    rock.count=0;rock.castShadow=true;rock.receiveShadow=true;
    for(const isl of this.islandsData){
      const pts=isl.contour;
      for(let j=0;j<pts.length;j++){
        const [x,z]=pts[j], [u,v]=pts[(j+1)%pts.length];
        if(Math.sin(x*1.6-z*2.7)<-.37)continue;
        for(let k=0;k<3;k++){
          const a=k/3,px=x+a*(u-x),pz=z+a*(v-z),f=.5+.5*Math.sin(74*px+92*pz);
          matrix.position.set(px+.082*Math.cos(px*11),-.214+.043*Math.sin(pz*7),pz+.071*Math.sin(px*12));
          matrix.rotation.set(.34*f,Math.atan2(x-u,z-v)+.39*Math.sin(61*pz),.18);
          matrix.scale.set(.224+f*.168,.162+f*.26,.298+f*.161);
          matrix.updateMatrix();
          rock.setMatrixAt(rock.count,matrix.matrix);
          rock.setColorAt(rock.count++,tint.setHex(f>.57?0xeac88f:0xd9ab72));
        }
      }
    }
    this.islandGroup.add(rock);
    const bastionMat = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.78 });
    const wallMat = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE_WARM, roughness: 0.78 });
    const facadeMat = new THREE.MeshStandardMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.68 });
    const domeMat = new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.58 });
    const balconyAccentMat = new THREE.MeshStandardMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.65 });
    const bronzeDomeMat = new THREE.MeshStandardMaterial({ color: 0x9c8266, roughness: 0.52 });
    const lighthouseMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ee, roughness: 0.5 });

    // --- Valletta Peninsula (Sciberras Ridge) ---
    const vallettaBase = new THREE.Group();
    const valTerrainY = this.sampleIslandHeight(2.65, -1.45);
    vallettaBase.position.set(2.55, Math.max(0.55, valTerrainY - 0.12), -1.45);
    vallettaBase.rotation.y = -0.32;

    // Tapered octagonal/sloped limestone bastion footprint
    const bastionHull = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.02, 0.34, 8), bastionMat);
    bastionHull.scale.set(1.55, 1, 0.74);
    bastionHull.position.set(0.26, 0.12, 0);
    bastionHull.castShadow = true;
    bastionHull.receiveShadow = true;
    vallettaBase.add(bastionHull);

    // Fort St. Elmo prow facing the open Mediterranean mouth
    const stElmo = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.36, 4), bastionMat);
    stElmo.rotation.y = Math.PI / 4;
    stElmo.position.set(1.36, 0.11, -0.02);
    stElmo.castShadow = true;
    vallettaBase.add(stElmo);

    // Varied Mediterranean palazzi & townhouses along Republic/Merchant Streets
    const townSpecs: [number, number, number, number, number, boolean][] = [
      [-0.42, -0.18, 0.24, 0.24, 0.18, true],
      [-0.12, -0.22, 0.26, 0.28, 0.16, false],
      [0.2, -0.22, 0.25, 0.25, 0.18, true],
      [0.54, -0.18, 0.24, 0.27, 0.17, false],
      [0.86, -0.1, 0.22, 0.22, 0.16, true],
      [-0.38, 0.16, 0.24, 0.26, 0.17, false],
      [-0.08, 0.2, 0.27, 0.29, 0.18, true],
      [0.26, 0.18, 0.26, 0.23, 0.16, false],
      [0.6, 0.16, 0.22, 0.25, 0.17, true],
      [0.92, 0.08, 0.2, 0.2, 0.14, false],
    ];
    for (const [bx, bz, bw, bh, bd, warmRoof] of townSpecs) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), warmRoof ? wallMat : facadeMat);
      bldg.position.set(bx, 0.26 + bh * 0.5, bz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      vallettaBase.add(bldg);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.88, 0.035, bd * 0.88),
        warmRoof ? roofMat : balconyAccentMat
      );
      cap.position.set(bx, 0.27 + bh, bz);
      vallettaBase.add(cap);
    }

    // Iconic Basilica of Our Lady of Mount Carmel oval dome & St. Paul's Pro-Cathedral spire
    const carmelDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.24, 16), wallMat);
    carmelDrum.position.set(0.38, 0.56, -0.2);
    const carmelDome = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), bronzeDomeMat);
    carmelDome.scale.set(1, 1.38, 1);
    carmelDome.position.set(0.38, 0.72, -0.2);
    const carmelLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.11, 8), facadeMat);
    carmelLantern.position.set(0.38, 0.94, -0.2);
    vallettaBase.add(carmelDrum, carmelDome, carmelLantern);

    const spireTower = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.11), wallMat);
    spireTower.position.set(0.58, 0.62, -0.18);
    const spireNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 8), facadeMat);
    spireNeedle.position.set(0.58, 0.93, -0.18);
    vallettaBase.add(spireTower, spireNeedle);

    // St. Elmo Breakwater pier & white-and-crimson lighthouse
    const breakwater = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.12), bastionMat);
    breakwater.position.set(1.88, -0.78, 0.12);
    breakwater.rotation.y = 0.28;
    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.36, 12), lighthouseMat);
    lhTower.position.set(2.26, -0.58, 0.22);
    const lhCap = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 10), domeMat);
    lhCap.position.set(2.26, -0.37, 0.22);
    vallettaBase.add(breakwater, lhTower, lhCap);

    // Triton Fountain & Golden Beacon at City Gate neck
    this.tritonAnchor.position.set(-0.88, 0.36, 0.04);
    vallettaBase.add(this.tritonAnchor);

    const miniBasin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.3, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x35d4c5, roughness: 0.25 })
    );
    const tritonPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.18, 12), wallMat);
    tritonPedestal.position.y = 0.08;
    this.tritonAnchor.add(miniBasin, tritonPedestal);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd147,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 32), ringMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08 + i * 0.12;
      this.tritonAnchor.add(ring);
      this.beaconRings.push(ring);
    }

    const spireBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.065, 1.25, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe074, transparent: true, opacity: 0.45 })
    );
    spireBeam.position.y = 0.68;
    this.tritonAnchor.add(spireBeam);

    this.islandGroup.add(vallettaBase);

    // --- Three Cities / Fort St. Angelo across Grand Harbour ---
    const stAngeloY = this.sampleIslandHeight(3.35, -0.38);
    const stAngelo = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.32, 6), bastionMat);
    stAngelo.position.set(3.35, stAngeloY + 0.12, -0.38);
    stAngelo.castShadow = true;
    this.islandGroup.add(stAngelo);

    // --- Manoel Island / Sliema waterfront silhouettes ---
    const sliemaSpots: [number, number, number][] = [
      [1.85, -2.18, 0.28],
      [2.3, -2.15, 0.24],
      [1.35, -2.05, 0.22],
    ];
    for (const [sx, sz, h] of sliemaSpots) {
      const sy = this.sampleIslandHeight(sx, sz);
      const fort = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, h, 8), facadeMat);
      fort.position.set(sx, sy + h * 0.45, sz);
      fort.castShadow = true;
      this.islandGroup.add(fort);
    }

    // --- Mdina (The Silent City) walled citadel & St. Paul's Cathedral Dome ---
    const mdinaY = this.sampleIslandHeight(-3.4, 1.3);
    const mdinaWall = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 0.34, 16), bastionMat);
    mdinaWall.position.set(-3.4, mdinaY + 0.12, 1.3);
    mdinaWall.castShadow = true;
    const mdinaChurch = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.26, 12), wallMat);
    mdinaChurch.position.set(-3.4, mdinaY + 0.36, 1.28);
    const mdinaDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), domeMat);
    mdinaDome.position.set(-3.4, mdinaY + 0.52, 1.28);
    const bellA = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), wallMat);
    bellA.position.set(-3.62, mdinaY + 0.46, 1.35);
    const bellB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), wallMat);
    bellB.position.set(-3.18, mdinaY + 0.46, 1.35);
    // Crenellated walls, a row of stone townhouses and a lantern over the dome.
    const details=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),144);
    let count=0;
    const block=(x:number,y:number,z:number,w:number,h:number,d:number,a:number,c:number)=>{
      const part=new THREE.Object3D();
      part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.y=a;part.updateMatrix();
      details.setMatrixAt(count,part.matrix);details.setColorAt(count++,new THREE.Color(c));
    };
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,u=Math.sin(a),v=Math.cos(a);
      block(-3.4+.88*u,mdinaY+.314,1.3+.88*v,.119,.076,.087,a,0xf5daa0);
      if(i%2===0){
        const h=.12+.126*(.5+.5*Math.cos(i*17));
        block(-3.4+.56*u,mdinaY+.29+h/2,1.3+.56*v,.202,h,.235,a,0xffe6bc);
        block(-3.4+.56*u,mdinaY+.298+h,1.3+.56*v,.21,.03,.246,a,i%4?0xb8573a:0xe5b67b);
        block(-3.4+.68*u,mdinaY+.279+h*.67,1.3+.68*v,.091,.053,.012,a,0x36615c);
      }
    }
    block(-3.4,mdinaY+.79,1.28,.074,.127,.074,0,0xffedc4);
    block(-3.4,mdinaY+.87,1.28,.086,.041,.086,0,0xbb592f);
    details.count=count;details.castShadow=details.receiveShadow=true;this.islandGroup.add(details);
    this.islandGroup.add(mdinaWall, mdinaChurch, mdinaDome, bellA, bellB);

    // --- Gozo Cittadella & Ta' Pinu Sanctuary Spire ---
    const cittaY = this.sampleIslandHeight(-15.3, -5.6);
    const citta = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.34, 10), bastionMat);
    citta.position.set(-15.3, cittaY + 0.12, -5.6);
    citta.castShadow = true;
    const cittaKeep = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.28, 8), facadeMat);
    cittaKeep.position.set(-15.3, cittaY + 0.38, -5.6);
    this.islandGroup.add(citta, cittaKeep);

    const taPinuY = this.sampleIslandHeight(-16.8, -6.2);
    const taPinu = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.48, 8), wallMat);
    taPinu.position.set(-16.8, taPinuY + 0.22, -6.2);
    taPinu.castShadow = true;
    this.islandGroup.add(taPinu);

    // --- Kemmuna (Comino) St. Mary's Coastal Watchtower ---
    const cominoY = this.sampleIslandHeight(-11.4, -3.05);
    const stMarysTower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), bastionMat);
    stMarysTower.position.set(-11.45, cominoY + 0.16, -2.92);
    stMarysTower.castShadow = true;
    this.islandGroup.add(stMarysTower);

    // --- Mosta Rotunda miniature dome on central Malta ---
    const mostaY = this.sampleIslandHeight(-2.15, -0.92);
    const mostaDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.2, 12), wallMat);
    mostaDrum.position.set(-2.15, mostaY + 0.1, -0.92);
    const mostaDome = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), facadeMat);
    mostaDome.position.set(-2.15, mostaY + 0.22, -0.92);
    this.islandGroup.add(mostaDrum, mostaDome);
  }

  private buildCityLights(): void {
    this.cityLightsGroup.visible = false;
    this.islandGroup.add(this.cityLightsGroup);

    const bulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
    const haloGeo = new THREE.CircleGeometry(0.24, 14);
    haloGeo.rotateX(-Math.PI / 2);

    const warmAmberMat = new THREE.MeshBasicMaterial({ color: PALETTE.NIGHT_LAMP });
    const warmGoldMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const softOrangeMat = new THREE.MeshBasicMaterial({ color: 0xffa64d });
    const haloMat = new THREE.MeshBasicMaterial({
      color: PALETTE.NIGHT_LAMP,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mats = [warmAmberMat, warmGoldMat, softOrangeMat];

    const addTownCluster = (
      cx: number,
      cz: number,
      spreadX: number,
      spreadZ: number,
      count: number,
      seedOffset: number,
      hasHalo = true
    ) => {
      if (hasHalo) {
        const hy = Math.max(0.08, this.sampleIslandHeight(cx, cz));
        const halo = new THREE.Mesh(haloGeo, haloMat.clone());
        halo.position.set(cx, hy + 0.08, cz);
        const baseScale = 0.9 + Math.min(1.6, count * 0.11);
        halo.scale.setScalar(baseScale);
        this.cityLightsGroup.add(halo);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map:getSunGlowTexture(),color:0xff9a32,transparent:true,opacity:.48,
          blending:THREE.AdditiveBlending,depthWrite:false
        }));
        glow.position.set(cx,hy+.41,cz);
        glow.scale.set(2.2,1.22,1);
        this.cityLightsGroup.add(glow);
        this.cityLightHalos.push({ mesh: halo, baseScale, phase: seedOffset * 0.7 });
      }

      let s = 131 + seedOffset * 37;
      const rand = (): number => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };

      for (let i = 0; i < count; i++) {
        const lx = cx + (rand() - 0.5) * spreadX;
        const lz = cz + (rand() - 0.5) * spreadZ;
        const ly = Math.max(0.06, this.sampleIslandHeight(lx, lz));
        const bulb = new THREE.Mesh(bulbGeo, mats[i % mats.length]);
        const sc = 0.65 + rand() * 0.75;
        bulb.scale.setScalar(sc);
        bulb.position.set(lx, ly + 0.09 + (i % 3) * 0.03, lz);
        this.cityLightsGroup.add(bulb);
      }
    };

    // Malta towns
    addTownCluster(2.55, -1.45, 1.35, 0.75, 14, 1, true); // Valletta
    addTownCluster(1.85, -2.15, 1.25, 0.55, 9, 2, true); // Sliema / St. Julian's
    addTownCluster(0.85, -1.45, 0.9, 0.7, 7, 3, true); // Msida / UoM
    addTownCluster(1.85, -0.25, 0.85, 0.65, 7, 4, true); // Marsa / Aldo Moro
    addTownCluster(2.65, 0.95, 1.0, 0.85, 8, 5, true); // Paola / Raħal Ġdid
    addTownCluster(3.35, -0.38, 0.75, 0.6, 6, 6, true); // Three Cities
    addTownCluster(-2.15, -0.92, 1.05, 0.8, 8, 7, true); // Mosta
    addTownCluster(-3.35, 1.32, 1.15, 0.9, 9, 8, true); // Rabat / Mdina

    // Gozo & Comino
    addTownCluster(-15.3, -5.6, 1.4, 1.0, 9, 9, true); // Victoria / Cittadella
    addTownCluster(-12.9, -4.4, 0.65, 0.45, 4, 10, false); // Mġarr Harbour
    addTownCluster(-11.45, -2.92, 0.2, 0.2, 2, 11, true); // Comino St. Mary's Lantern
  }

  private buildMapBeacons(): void {
    const ALL_MAP_IDS: MapId[] = [
      'valletta',
      'rabat',
      'uom',
      'mcast_mosta',
      'aldo_moro',
      'rahal_gdid',
      'marsa_park_ride',
    ];
    const DEFAULT_DIORAMA_POS: Record<MapId, { x: number; z: number }> = {
      valletta: { x: 2.38, z: -1.62 },
      rabat: { x: -3.25, z: 1.38 },
      uom: { x: 0.85, z: -1.45 },
      mcast_mosta: { x: -2.15, z: -0.92 },
      aldo_moro: { x: 1.85, z: -0.25 },
      rahal_gdid: { x: 2.65, z: 0.95 },
      marsa_park_ride: { x: 1.48, z: 0.48 },
    };
    const colors: Record<MapId, number> = {
      valletta: PALETTE.EURO_GOLD,
      rabat: 0x3ef29b,
      uom: 0xff6b57,
      mcast_mosta: 0x57d4ff,
      aldo_moro: 0xff9f43,
      rahal_gdid: 0xd47cff,
      marsa_park_ride: 0x26b872,
    };

    const configs = MAP_CONFIGS as Partial<Record<MapId, { dioramaPos?: { x: number; z: number } }>>;
    ALL_MAP_IDS.forEach((mapId) => {
      const pos = configs[mapId]?.dioramaPos ?? DEFAULT_DIORAMA_POS[mapId];
      const bx = pos.x;
      const bz = pos.z;
      const by = Math.max(0.25, this.sampleIslandHeight(bx, bz));

      const anchor = new THREE.Group();
      anchor.position.set(bx, by + 0.12, bz);
      this.islandGroup.add(anchor);

      const ringMat = new THREE.MeshBasicMaterial({
        color: colors[mapId],
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.08, 1.3, 12),
        new THREE.MeshBasicMaterial({ color: colors[mapId], transparent: true, opacity: 0.45 })
      );
      beam.position.y = 0.72;

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({
          color: colors[mapId],
          emissive: colors[mapId],
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      );
      diamond.position.y = 1.45;

      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.78, 12, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 0.7;
      hitMesh.userData.mapId = mapId;

      anchor.add(ring, beam, diamond, hitMesh);
      this.beaconHitMeshes.push(hitMesh);
      this.mapBeacons.set(mapId, { mapId, anchor, hitMesh, diamond, ring, beam });
    });

    this.setMapBeaconsMode(false);
  }

  setMapBeaconsMode(interactive: boolean): void {
    this.showAllBeacons = interactive;
    for (const [id, ref] of this.mapBeacons.entries()) {
      if (interactive) {
        ref.anchor.visible = true;
      } else {
        ref.anchor.visible = id === 'valletta';
      }
    }
  }

  setBeaconSelection(selectedId: MapId | null, hoveredId: MapId | null): void {
    this.selectedBeaconId = selectedId;
    this.hoveredBeaconId = hoveredId;
  }

  getBeaconHitMeshes(): THREE.Mesh[] {
    return this.beaconHitMeshes;
  }

  getLocationWorldPosition(mapId: MapId = 'valletta', target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const beacon = this.mapBeacons.get(mapId);
    if (beacon) {
      return beacon.anchor.getWorldPosition(target);
    }
    return this.tritonAnchor.getWorldPosition(target);
  }

  private buildFoliage(): void {
    const cypressGeo = new THREE.ConeGeometry(0.11, 0.44, 7);
    const oliveGeo = new THREE.SphereGeometry(0.15, 8, 7);
    const cypressMat = new THREE.MeshStandardMaterial({ color: 0x3b693c, roughness: 0.85 });
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x5c8044, roughness: 0.88 });

    // Handpicked Mediterranean grove spots in valleys (Buskett, Mellieħa, Mosta, Gozo)
    const groveCenters: [number, number, number][] = [
      [-5.2, 1.9, 10], // Buskett Gardens south of Mdina
      [-7.8, -0.4, 8], // Mellieħa / Mġarr valley
      [-1.5, 1.6, 8], // Central Malta hills
      [1.2, 2.8, 7], // South-east olive groves
      [-9.6, 0.6, 6], // Ġnejna / Golden Bay hills
      [4.2, 1.8, 6], // Marsaskala countryside
      [-14.2, -5.2, 8], // Gozo valleys
      [-16.6, -5.0, 6], // West Gozo
      [-11.3, -3.0, 4], // Comino shrubs
    ];

    let seed = 17;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const [cx, cz, count] of groveCenters) {
      for (let i = 0; i < count; i++) {
        const tx = cx + (rand() - 0.5) * 2.2;
        const tz = cz + (rand() - 0.5) * 1.6;
        const ty = this.sampleIslandHeight(tx, tz);
        if (ty < 0.08) continue;

        const isCypress = i % 3 === 0;
        const tree = new THREE.Mesh(isCypress ? cypressGeo : oliveGeo, isCypress ? cypressMat : oliveMat);
        const s = 0.78 + rand() * 0.45;
        tree.scale.set(s, isCypress ? s * 1.15 : s * 0.78, s);
        tree.position.set(tx, ty + (isCypress ? 0.18 * s : 0.08 * s), tz);
        tree.castShadow = true;
        this.islandGroup.add(tree);
      }
    }
  }

  private buildBoatsAndBirds(): void {
    const spots: { cx: number; cz: number; rx: number; rz: number; kind: 'luzzu' | 'yacht' | 'ferry'; speed: number }[] = [
      // Grand Harbour & Marsamxett Harbour traffic
      { cx: 3.45, cz: -1.15, rx: 0.48, rz: 0.34, kind: 'luzzu', speed: 0.42 }, // Grand Harbour Inner Luzzu
      { cx: 4.35, cz: -0.75, rx: 0.65, rz: 0.42, kind: 'ferry', speed: -0.34 }, // Three Cities–Valletta Ferry
      { cx: 3.85, cz: -2.05, rx: 0.58, rz: 0.45, kind: 'luzzu', speed: 0.38 }, // Valletta Breakwater Luzzu
      { cx: 2.25, cz: -2.45, rx: 0.52, rz: 0.36, kind: 'ferry', speed: 0.45 }, // Sliema–Valletta Ferry
      { cx: 1.85, cz: -3.15, rx: 0.72, rz: 0.48, kind: 'yacht', speed: -0.32 }, // Marsamxett / Manoel Yacht
      { cx: 2.95, cz: -3.25, rx: 0.65, rz: 0.42, kind: 'luzzu', speed: 0.36 }, // Sliema Creek Luzzu
      { cx: 5.35, cz: -1.55, rx: 0.85, rz: 0.52, kind: 'yacht', speed: -0.27 }, // Outside Grand Harbour Cruiser
      {cx:-5,cz:6.81,rx:1.55,rz:.58,kind:'yacht',speed:.21},
      {cx:.4,cz:7.22,rx:2.86,rz:.81,kind:'ferry',speed:.19},
      {cx:-8.4,cz:4.54,rx:1.38,rz:.68,kind:'luzzu',speed:.21},
      // Coastal & Gozo Channel boats
      { cx: 7.4, cz: 2.6, rx: 1.0, rz: 0.75, kind: 'yacht', speed: 0.25 }, // Marsaxlokk bay yacht
      { cx: 6.2, cz: 3.1, rx: 0.7, rz: 0.5, kind: 'luzzu', speed: -0.35 }, // Marsaxlokk Luzzu
      { cx: -7.0, cz: -4.6, rx: 1.1, rz: 0.7, kind: 'luzzu', speed: 0.3 }, // North coast Luzzu
      { cx: -11.4, cz: -4.4, rx: 0.95, rz: 0.6, kind: 'ferry', speed: 0.38 }, // Gozo Channel Ferry
      { cx: -13.2, cz: -2.5, rx: 0.7, rz: 0.55, kind: 'yacht', speed: -0.32 }, // Blue Lagoon yacht
    ];

    const blueMat = new THREE.MeshStandardMaterial({ color: PALETTE.HARBOUR_BLUE, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.5 });
    const redMat = new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.5 });
    const ferryMat = new THREE.MeshStandardMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.48 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf9fafb, roughness: 0.45 });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xeaf9ff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const boat = new THREE.Group();

      if (sp.kind === 'yacht') {
        const hull = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 8), whiteMat);
        hull.rotation.z = -Math.PI / 2;
        hull.scale.set(1, 1, 0.55);
        const sail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 3), whiteMat);
        sail.scale.set(0.15, 1, 1);
        sail.position.set(-0.02, 0.24, 0);
        const mast=new THREE.Mesh(new THREE.CylinderGeometry(.009,.009,.65,6),ferryMat);
        mast.position.set(.03,.307,0);
        const sailCloth=new THREE.BufferGeometry();
        sailCloth.setAttribute('position',new THREE.Float32BufferAttribute([.044,.57,0,.044,.094,0,.256,.094,0,-.268,.094,0,.012,.094,0,.012,.61,0],3));
        sailCloth.computeVertexNormals();
        const canvas=new THREE.Mesh(sailCloth,new THREE.MeshStandardMaterial({color:0xfff6df,side:THREE.DoubleSide}));
        sail.position.set(.028,.561,0);sail.scale.set(.39,.21,.46);sail.material=redMat;
        boat.add(hull,sail,mast,canvas);
      } else if (sp.kind === 'ferry') {
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.2), whiteMat);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.21), ferryMat);
        stripe.position.y = -0.01;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.16), whiteMat);
        deck.position.set(-0.02, 0.1, 0);
        boat.add(hull, stripe, deck);
      } else {
        const hull = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 8), blueMat);
        hull.rotation.z = -Math.PI / 2;
        hull.scale.set(0.85, 1, 0.65);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.13), yellowMat);
        trim.position.y = 0.04;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.1), redMat);
        cabin.position.set(-0.02, 0.09, 0);
        boat.add(hull, trim, cabin);
      }

      const lanternMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffdf7a : 0xfff3c4,
      });
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), lanternMat);
      lantern.position.set(0.06, sp.kind === 'yacht' ? 0.44 : 0.18, 0);
      lantern.visible = this.nightMode;
      boat.add(lantern);

      const wake = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 4), wakeMat);
      wake.rotation.z = Math.PI / 2;
      wake.scale.set(0.1, 1, 0.8);
      wake.position.set(-0.46, -0.02, 0);
      boat.add(wake);

      boat.position.set(sp.cx, SEA_LEVEL + 0.09, sp.cz);
      boat.scale.setScalar(1.32);this.islandGroup.add(boat);
      this.boats.push({
        group: boat,
        wake,
        lanternMat,
        baseY: SEA_LEVEL + 0.09,
        phase: i * 1.25,
        radiusX: sp.rx,
        radiusZ: sp.rz,
        orbitSpeed: sp.speed,
        centerX: sp.cx,
        centerZ: sp.cz,
      });
    }

    // Soaring white seagulls circling above Valletta & Dingli Cliffs
    const gullWingGeo = new THREE.BoxGeometry(0.24, 0.02, 0.07);
    const gullBodyGeo = new THREE.SphereGeometry(0.055, 6, 5);
    const gullMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const gullRoutes: [number, number, number, number, number][] = [
      [2.8, -1.3, 2.3, 1.8, 1.4],
      [3.4, -0.6, 2.6, 2.2, 1.8],
      [1.9, -2.0, 2.9, 1.6, 1.3],
      [-5.6, 2.4, 3.1, 2.8, 1.7],
      [-6.2, 2.0, 3.3, 2.5, 1.9],
      [-14.8, -5.2, 2.7, 2.4, 1.8],
      [-11.8, -3.2, 2.4, 1.6, 1.4],
    ];
    for (let i = 0; i < gullRoutes.length; i++) {
      const [gx, gz, gy, rx, rz] = gullRoutes[i];
      const g = new THREE.Group();
      const body = new THREE.Mesh(gullBodyGeo, gullMat);
      body.scale.set(1.5, 0.75, 0.85);
      const lw = new THREE.Mesh(gullWingGeo, gullMat);
      lw.position.set(0, 0, 0.12);
      const rw = new THREE.Mesh(gullWingGeo, gullMat);
      rw.position.set(0, 0, -0.12);
      g.add(body, lw, rw);
      this.islandGroup.add(g);
      this.birds.push({
        group: g,
        leftWing: lw,
        rightWing: rw,
        centerX: gx,
        centerZ: gz,
        baseY: gy,
        radiusX: rx,
        radiusZ: rz,
        speed: 0.42 + (i % 3) * 0.09,
        phase: i * 1.1,
      });
    }
  }

  private createCloudCluster(scale: number, warmTint: boolean, opacity: number): THREE.Group {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: warmTint ? 0xfff5e4 : 0xffffff,
      roughness: 0.94,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    this.cloudMats.push({ mat: cloudMat, warmTint, baseOpacity: opacity });
    const g = new THREE.Group();
    const puffs: [number, number, number, number, number, number][] = [
      [0, 0, 0, 1.65, 0.62, 1.0],
      [0.95, 0.25, 0.12, 1.05, 0.72, 0.9],
      [-1.05, -0.05, -0.15, 0.95, 0.58, 0.85],
      [0.25, 0.38, -0.22, 0.88, 0.65, 0.8],
    ];
    for (const [px, py, pz, sx, sy, sz] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 9), cloudMat);
      m.position.set(px * scale, py * scale, pz * scale);
      m.scale.set(sx * scale, sy * scale, sz * scale);
      g.add(m);
    }
    return g;
  }

  private buildAirliner(): void {
    this.planeGroup = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.35, metalness: 0.15 });
    const redTailMat = new THREE.MeshStandardMaterial({ color: 0xd94f45, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdfaf39, metalness: 0.5, roughness: 0.3 });
    const darkWingMat = new THREE.MeshStandardMaterial({ color: 0x4b5c72, roughness: 0.45 });

    // Nose points along -X (right to left flight)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.55, 12), bodyMat);
    fuselage.rotation.z = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 12), bodyMat);
    nose.rotation.z = Math.PI / 2;
    nose.position.x = -0.98;
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 12), redTailMat);
    tailCone.rotation.z = -Math.PI / 2;
    tailCone.position.x = 0.96;

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.05), redTailMat);
    tailFin.position.set(0.74, 0.24, 0);
    tailFin.rotation.z = -0.28;
    const crossAccent = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.065), goldMat);
    crossAccent.position.set(0.74, 0.25, 0);

    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 2.05), bodyMat);
    mainWing.position.set(-0.08, -0.02, 0);
    const tailPlane = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.72), redTailMat);
    tailPlane.position.set(0.75, 0.04, 0);

    const engL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 8), darkWingMat);
    engL.rotation.z = Math.PI / 2;
    engL.position.set(-0.14, -0.09, 0.48);
    const engR = engL.clone();
    engR.position.z = -0.48;

    const navGreen = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0x3ef29b })
    );
    navGreen.position.set(-0.08, 0.01, -1.03);
    const navRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xff4545 })
    );
    navRed.position.set(-0.08, 0.01, 1.03);

    this.planeStrobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.planeStrobeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), this.planeStrobeMat);
    this.planeStrobeMesh.position.set(0.72, 0.48, 0);

    this.planeGroup.add(
      fuselage,
      nose,
      tailCone,
      tailFin,
      crossAccent,
      mainWing,
      tailPlane,
      engL,
      engR,
      navGreen,
      navRed,
      this.planeStrobeMesh
    );
    this.planeGroup.scale.setScalar(1.15);
    this.planeX = 32;
    this.planeGroup.position.set(this.planeX, 5.1, -3.5);
    this.islandGroup.add(this.planeGroup);

    const puffGeo = new THREE.SphereGeometry(0.14, 7, 6);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf4f9ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.islandGroup.add(mesh);
      this.planeContrails.push({ mesh, mat, age: 99, maxAge: 2.8 });
    }
  }

  private buildFireworksPool(): void {
    const rocketGeo = new THREE.SphereGeometry(0.09, 6, 5);
    const sparkGeo = new THREE.SphereGeometry(0.075, 6, 5);
    const sparkColors = [0xffd94a, 0xff5a52, 0x57d4ff, 0x4cc9a7, 0xff85e1];
    const sparksPerBurst = 16;

    for (let f = 0; f < 5; f++) {
      const rocketMat = new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 1 });
      const rocketMesh = new THREE.Mesh(rocketGeo, rocketMat);
      rocketMesh.visible = false;
      this.islandGroup.add(rocketMesh);

      const sparks: FireworkSpark[] = [];
      for (let s = 0; s < sparksPerBurst; s++) {
        const phi = Math.acos(1 - (2 * (s + 0.5)) / sparksPerBurst);
        const theta = Math.PI * (1 + Math.sqrt(5)) * s;
        const speed = 1.65 + (s % 3) * 0.42;
        const mat = new THREE.MeshBasicMaterial({
          color: sparkColors[(f + s) % sparkColors.length],
          transparent: true,
          opacity: 1,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.visible = false;
        this.islandGroup.add(mesh);
        sparks.push({
          mesh,
          mat,
          vx: Math.sin(phi) * Math.cos(theta) * speed,
          vy: Math.cos(phi) * speed,
          vz: Math.sin(phi) * Math.sin(theta) * speed,
        });
      }

      this.fireworks.push({
        rocketMesh,
        rocketMat,
        sparks,
        originX: 0,
        originY: 0,
        originZ: 0,
        peakY: 3.5,
        age: 99,
        ascentDur: 0.72,
        burstDur: 1.5,
        exploded: false,
        colorHex: sparkColors[f % sparkColors.length],
      });
    }
  }

  private launchNextFirework(): void {
    const slot = this.fireworks.find((fw) => fw.age >= fw.ascentDur + fw.burstDur);
    if (!slot) return;

    const launchSites: [number, number][] = [
      [2.5, -1.5],  // Valletta
      [3.35, -0.4], // Three Cities
      [1.8, -2.2],  // Sliema
      [-3.3, 1.3],  // Mdina
      [-15.2, -5.5], // Gozo Cittadella
    ];
    const site = launchSites[Math.floor(Math.random() * launchSites.length)];
    const jitterX = (Math.random() - 0.5) * 0.8;
    const jitterZ = (Math.random() - 0.5) * 0.7;
    const palette = [0xffd94a, 0xff5a52, 0x57d4ff, 0x4cc9a7, 0xff85e1];
    const burstColor = palette[Math.floor(Math.random() * palette.length)];

    slot.originX = site[0] + jitterX;
    slot.originZ = site[1] + jitterZ;
    slot.originY = Math.max(0.25, this.sampleIslandHeight(slot.originX, slot.originZ));
    slot.peakY = slot.originY + 2.5 + Math.random() * 1.4;
    slot.age = 0;
    slot.exploded = false;
    slot.colorHex = burstColor;

    slot.rocketMesh.position.set(slot.originX, slot.originY, slot.originZ);
    slot.rocketMesh.visible = true;
    slot.rocketMat.opacity = 1;
    for (const sp of slot.sparks) {
      sp.mesh.visible = false;
      sp.mat.color.setHex(burstColor);
    }
  }

  private buildClouds(): void {
    // Near drifting mid-sky Mediterranean clouds
    // Drift behind the coast, independent of manual rotation and the island pivot.
    const localLayout: [number, number, number, number][] = [
      [-49, 9.2, -48, 3.2], [-31, 6.3, -60, 2.45],
      [-16, 8.3, -43, 2.4], [-4, 5.3, -53, 1.65],
      [10, 9.1, -56, 2.85], [26, 6.1, -49, 2.3],
      [45, 10.1, -53, 3.6], [65, 7.8, -58, 2.4],
      [-68, 6.6, -55, 2.9],
    ];
    for (let i = 0; i < localLayout.length; i++) {
      const [x, y, z, sc] = localLayout[i];
      const g = this.createCloudCluster(sc, i % 2 === 1, 0.86);
      g.position.set(x, y, z);
      g.scale.y = .79;
      this.root.add(g);
      this.clouds.push({
        group: g,
        speed: 0.48,
        orbitAngle: 0,
        orbitRadius: 0,
        y,
        distant: false,
        limit: 88,
      });
    }

    // Expansive horizon cloudbanks ringed across the far sky dome
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + 0.25;
      const radius = 145 + (i % 3) * 52;
      const y = 11 + (i % 4) * 2.4;
      const sc = 3.8 + (i % 3) * 1.65;
      const warmTowardSun = Math.cos(angle - Math.atan2(-520, 240)) > 0.1;
      const g = this.createCloudCluster(sc, warmTowardSun, 0.76);
      g.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      g.rotation.y = -angle + Math.PI / 2;
      g.scale.y*=.52; this.root.add(g);
      this.clouds.push({
        group: g,
        speed: 0.008 + (i % 2) * 0.004,
        orbitAngle: angle,
        orbitRadius: radius,
        y,
        distant: true,
        limit: 0,
      });
    }
  }

  setNightMode(enabled: boolean): void {
    this.nightMode = enabled;
    this.lightWindows(enabled);
    if (enabled) {
      this.skyDomeMat.map = getMediterraneanNightSkyTexture();
      this.skyDomeMat.color.setHex(0xffffff);
      this.seaMat.color.setHex(0x4674ab);
      this.italyMat.color.setHex(0x283c59);
      this.africaMat.color.setHex(0x28364d);
      (this.sunGlintMesh.material as THREE.MeshBasicMaterial).color.setHex(0xb4d0ff);
    } else {
      this.skyDomeMat.map = getMediterraneanSkyTexture();
      this.skyDomeMat.color.setHex(0xffffff);
      this.seaMat.color.setHex(0xffffff);
      this.italyMat.color.setHex(0x67859a);
      this.africaMat.color.setHex(0x9aa4a0);
      (this.sunGlintMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffeeb8);
    }
    this.skyDomeMat.needsUpdate = true;

    this.sunHalo.visible = !enabled;
    this.sunCore.visible = !enabled;
    this.moonHalo.visible = enabled;
    this.moonCore.visible = enabled;
    this.starsPoints.visible = enabled;
    this.cityLightsGroup.visible = enabled;
    this.distantNightLightsGroup.visible = enabled;

    for (const b of this.boats) {
      if (b.lanternMat) {
        const mesh = b.wake.parent?.children.find(
          (c) => (c as THREE.Mesh).material === b.lanternMat
        );
        if (mesh) mesh.visible = enabled;
      }
    }

    for (const c of this.cloudMats) {
      c.mat.color.setHex(enabled ? 0x263b5e : c.warmTint ? 0xfff5e4 : 0xffffff);
      c.mat.emissive.setHex(enabled ? 0x1c3455 : 0xa39a90);
      c.mat.opacity = enabled ? c.baseOpacity * 0.76 : c.baseOpacity;
    }
  }

  // Bound the rotating coastline in camera space. Account for perspective foreshortening
  // so Gozo stays on screen as it passes in front of the camera.
  titleFrame(aspect:number, target:THREE.Vector3, camera:THREE.Vector3) {
    const yaw=this.islandGroup.rotation.y, c=Math.cos(yaw), s=Math.sin(yaw);
    const tall=aspect<=1, pitch=tall ? .185 : .224, cp=Math.cos(pitch), sp=Math.sin(pitch);
    const halfWidth=aspect*Math.tan(23*Math.PI/180);
    let far=-Infinity, near=Infinity, left=Infinity, right=-Infinity;
    for(const island of this.islandsData){
      for(const [x,z] of island.contour){
        const u=x*c+z*s, v=z*c-x*s;
        far=Math.max(far,v); near=Math.min(near,v);
        left=Math.min(left,u);right=Math.max(right,u);
      }
    }
    const mid=(near+far)/2;
    const minScreen=.08, maxScreen=.92;
    let dist=Math.max(tall?25:22, (far-mid)*(cp+sp/(tall ? .24 : .189))+2);
    let lo=0, hi=0;
    for(let i=0;i<2;i++){
      lo=-Infinity;hi=Infinity;
      for(const island of this.islandsData)for(const [x,z] of island.contour){
        const u=x*c+z*s, v=z*c-x*s-mid;
        lo=Math.max(lo,u-(dist-v*cp)*halfWidth*(maxScreen*2-1));
        hi=Math.min(hi,u-(dist-v*cp)*halfWidth*(minScreen*2-1));
      }
      dist+=Math.max(0,lo-hi)/(2*(maxScreen-minScreen)*halfWidth);
    }
    let pivot=(left+right)/2;
    // Center the projected shoreline, compensating for the nearer coast appearing larger.
    for(let i=0;i<3;i++){
      let min=Infinity, max=-Infinity;
      for(const island of this.islandsData)for(const [x,z] of island.contour){
        const screen=(x*c+z*s-pivot)/(dist-(z*c-x*s-mid)*cp);
        min=Math.min(min,screen);
        max=Math.max(max,screen);
      }
      pivot=THREE.MathUtils.clamp(pivot+(min+max)*dist*.43,lo,hi);
    }
    target.set(pivot,tall ? 1.08 : innerHeight<500 ? -1.26 : -.55,mid);
    camera.set(pivot,target.y+sp*dist,mid+cp*dist);

    // Keep the cloud base above the physical horizon even during portrait pullbacks.
    for (const cloud of this.clouds) {
      if (!cloud.distant) {
        const range = camera.z - cloud.group.position.z;
        cloud.group.position.y = camera.y + range * (.042 + (cloud.y-5)*.015);
        cloud.group.scale.setScalar(range / 83);
        cloud.group.scale.y *= .87;
      }
    }
    const skyX = tall ? Math.min(115,aspect*139) : 121;
    for (const body of [this.sunCore,this.sunHalo,this.moonCore,this.moonHalo]) {
      body.position.x = pivot + skyX;
      body.position.y = camera.y + 32;
    }
  }

  rotateManual(deltaYaw: number): void {
    this.islandGroup.rotation.y += deltaYaw;
  }

  getTritonWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.tritonAnchor.getWorldPosition(target);
  }

  update(dt: number, rotationSpeed: number): void {
    this.elapsed += dt;
    this.islandGroup.rotation.y += rotationSpeed * dt;
    this.updateCoast(this.elapsed,this.islandGroup.rotation.y,this.nightMode);

    // Gentle living Mediterranean swell near islands, fading smoothly toward the horizon
    const pos = this.seaMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const w = this.seaWaveWeights[i];
      if (w <= 0.001) continue;
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const wave =
        (Math.sin(vx * 0.22 + this.elapsed * 1.35) * 0.018 +
          Math.cos(vz * 0.24 + this.elapsed * 1.08) * 0.014) *
        w;
      pos.setY(i, this.seaBaseY[i] + wave);
    }
    pos.needsUpdate = true;

    this.seaTex.offset.x = (this.elapsed * 0.012) % 1;
    this.seaTex.offset.y = (this.elapsed * 0.008) % 1;
    (this.sunGlintMesh.material as THREE.MeshBasicMaterial).opacity =
      (this.nightMode ? 0.28 : 0.3) + Math.sin(this.elapsed * 1.6) * 0.04;

    if (this.nightMode && this.starsPoints.visible) {
      const colorAttr = this.starsPoints.geometry.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < this.starPhases.length; i++) {
        const twinkle = 0.72 + 0.28 * Math.sin(this.elapsed * 2.1 + this.starPhases[i]);
        colorAttr.setXYZ(
          i,
          this.starBaseColors[i * 3] * twinkle,
          this.starBaseColors[i * 3 + 1] * twinkle,
          this.starBaseColors[i * 3 + 2] * twinkle
        );
      }
      colorAttr.needsUpdate = true;
    }

    if (this.nightMode) {
      for (const h of this.cityLightHalos) {
        const s = h.baseScale * (0.94 + Math.sin(this.elapsed * 2.4 + h.phase) * 0.08);
        h.mesh.scale.setScalar(s);
      }
    }

    for (let i = 0; i < this.foamMeshes.length; i++) {
      const foam = this.foamMeshes[i];
      const pulse = 0.12 + Math.sin(this.elapsed * 1.9 + i * 0.7) * 0.06;
      (foam.material as THREE.MeshBasicMaterial).opacity = pulse;
      foam.position.y = Math.sin(this.elapsed * 1.9 + i * 0.7) * 0.012;
    }

    for (let i = 0; i < this.beaconRings.length; i++) {
      const ring = this.beaconRings[i];
      const t = (this.elapsed * 0.9 + i * 0.5) % 1;
      const scale = 0.85 + t * 1.6;
      ring.scale.set(scale, scale, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }

    for (const [id, ref] of this.mapBeacons.entries()) {
      if (!ref.anchor.visible) continue;
      const isSelected = id === this.selectedBeaconId;
      const isHovered = id === this.hoveredBeaconId;
      const pulse = 1 + Math.sin(this.elapsed * (isSelected ? 5.0 : 2.8)) * 0.14;
      const targetScale = isSelected ? 1.38 : isHovered ? 1.24 : 0.92;
      ref.diamond.scale.setScalar(targetScale * pulse);
      ref.diamond.rotation.y += dt * (isSelected ? 3.2 : 1.6);
      ref.diamond.position.y = (this.showAllBeacons ? 1.4 : 1.1) + Math.sin(this.elapsed * 3.0 + ref.anchor.position.x) * 0.1;
      const diamondMat = ref.diamond.material as THREE.MeshStandardMaterial;
      diamondMat.emissiveIntensity = this.nightMode
        ? isSelected
          ? 2.1
          : isHovered
            ? 1.75
            : 1.35
        : isSelected
          ? 0.9
          : 0.65;
      const rScale = (isSelected ? 1.6 : isHovered ? 1.35 : 1.0) * (1 + ((this.elapsed * 0.9) % 1) * 0.9);
      ref.ring.scale.set(rScale, rScale, 1);
      (ref.ring.material as THREE.MeshBasicMaterial).opacity =
        (1 - ((this.elapsed * 0.9) % 1)) * (isSelected ? 0.95 : this.nightMode ? 0.85 : 0.68);
      ref.beam.visible = this.showAllBeacons || this.nightMode;
      (ref.beam.material as THREE.MeshBasicMaterial).opacity = isSelected
        ? this.nightMode
          ? 0.92
          : 0.78
        : isHovered
          ? 0.65
          : this.nightMode
            ? 0.45
            : 0.32;
    }

    for (const b of this.boats) {
      const a = this.elapsed * b.orbitSpeed + b.phase;
      const nx = b.centerX + Math.cos(a) * b.radiusX;
      const nz = b.centerZ + Math.sin(a) * b.radiusZ;
      const tx = -Math.sin(a) * b.radiusX * b.orbitSpeed;
      const tz = Math.cos(a) * b.radiusZ * b.orbitSpeed;
      b.group.position.set(nx, b.baseY + Math.sin(this.elapsed * 2.4 + b.phase) * 0.03, nz);
      b.group.rotation.y = Math.atan2(-tz, tx);
      b.group.rotation.z = Math.sin(this.elapsed * 2.1 + b.phase) * 0.05;
    }

    for (const bird of this.birds) {
      const a = this.elapsed * bird.speed + bird.phase;
      const bx = bird.centerX + Math.cos(a) * bird.radiusX;
      const bz = bird.centerZ + Math.sin(a) * bird.radiusZ;
      const tx = -Math.sin(a) * bird.radiusX;
      const tz = Math.cos(a) * bird.radiusZ;
      bird.group.position.set(bx, bird.baseY + Math.sin(this.elapsed * 1.6 + bird.phase) * 0.16, bz);
      bird.group.rotation.y = Math.atan2(-tz, tx);
      const flap = Math.sin(this.elapsed * 8.5 + bird.phase) * 0.42;
      bird.leftWing.rotation.x = flap;
      bird.rightWing.rotation.x = -flap;
    }

    for (const c of this.clouds) {
      c.group.position.y = c.y;
      if (c.distant) {
        c.orbitAngle += c.speed * dt;
        c.group.position.set(
          Math.cos(c.orbitAngle) * c.orbitRadius,
          c.y,
          Math.sin(c.orbitAngle) * c.orbitRadius
        );
        c.group.rotation.y = -c.orbitAngle + Math.PI / 2;
      } else {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > c.limit) {
          c.group.position.x = -c.limit;
        }
      }
    }

    // Airliner cruising right to left (+X -> -X) across Malta sky
    if (this.planeGroup) {
      this.planeX -= 3.9 * dt;
      if (this.planeX < -36) {
        this.planeX = 36;
        for (const p of this.planeContrails) {
          p.mesh.visible = false;
          p.age = 99;
        }
      }
      const planeY = 5.15 + Math.sin(this.elapsed * 0.85) * 0.16;
      const planeZ = -3.4 + Math.cos(this.elapsed * 0.45) * 0.35;
      this.planeGroup.position.set(this.planeX, planeY, planeZ);
      this.planeGroup.rotation.x = Math.sin(this.elapsed * 1.1) * 0.04;
      const strobeOn = Math.sin(this.elapsed * 9.5) > 0.45;
      this.planeStrobeMesh.visible = strobeOn;

      this.planeContrailTimer -= dt;
      if (this.planeContrailTimer <= 0) {
        this.planeContrailTimer = 0.14;
        const free = this.planeContrails.find((p) => !p.mesh.visible || p.age >= p.maxAge);
        if (free) {
          free.age = 0;
          free.mesh.visible = true;
          free.mesh.position.set(this.planeX + 1.1, planeY - 0.02, planeZ);
          free.mesh.scale.setScalar(0.6);
          free.mat.opacity = this.nightMode ? 0.28 : 0.45;
        }
      }
      for (const p of this.planeContrails) {
        if (!p.mesh.visible) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.mesh.visible = false;
          continue;
        }
        const t = p.age / p.maxAge;
        p.mesh.scale.setScalar(0.6 + t * 2.1);
        p.mat.opacity = (1 - t) * (this.nightMode ? 0.28 : 0.42);
      }
    }

    // Looping Festa fireworks above Malta
    this.fireworkSpawnTimer -= dt;
    if (this.fireworkSpawnTimer <= 0) {
      this.fireworkSpawnTimer = this.nightMode ? 2.4 : 9;
      if (this.nightMode) this.launchNextFirework();
    }
    for (const fw of this.fireworks) {
      if (fw.age >= fw.ascentDur + fw.burstDur) continue;
      fw.age += dt;
      if (fw.age < fw.ascentDur) {
        const u = fw.age / fw.ascentDur;
        const ease = 1 - Math.pow(1 - u, 2);
        fw.rocketMesh.position.set(
          fw.originX,
          fw.originY + (fw.peakY - fw.originY) * ease,
          fw.originZ
        );
        fw.rocketMat.opacity = 1 - u * 0.2;
      } else {
        if (!fw.exploded) {
          fw.exploded = true;
          fw.rocketMesh.visible = false;
          for (const sp of fw.sparks) {
            sp.mesh.visible = true;
            sp.mesh.position.set(fw.originX, fw.peakY, fw.originZ);
            sp.mat.opacity = 1;
          }
        }
        const bt = fw.age - fw.ascentDur;
        const norm = Math.min(1, bt / fw.burstDur);
        if (bt >= fw.burstDur) {
          for (const sp of fw.sparks) sp.mesh.visible = false;
          continue;
        }
        for (const sp of fw.sparks) {
          const sx = fw.originX + sp.vx * bt * (1 - norm * 0.28);
          const sy = fw.peakY + sp.vy * bt - 0.85 * bt * bt;
          const sz = fw.originZ + sp.vz * bt * (1 - norm * 0.28);
          sp.mesh.position.set(sx, sy, sz);
          sp.mesh.scale.setScalar(Math.max(0.25, 1.15 - norm * 0.85));
          sp.mat.opacity = Math.max(0, 1 - norm * norm);
        }
      }
    }
  }
}


