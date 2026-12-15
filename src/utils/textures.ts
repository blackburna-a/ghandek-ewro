import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeSmoothTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}

function getRepeatedTexture(
  baseTex: THREE.CanvasTexture,
  baseKey: string,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  if (baseTex.repeat.x === repeatX && baseTex.repeat.y === repeatY) {
    return baseTex;
  }
  const repKey = `${baseKey}@${repeatX}x${repeatY}`;
  const cached = textureCache.get(repKey);
  if (cached) return cached;

  const clone = baseTex.clone();
  clone.repeat.set(repeatX, repeatY);
  clone.needsUpdate = true;
  textureCache.set(repKey, clone);
  return clone;
}

/** Smooth warm Maltese travertine rectangular paving slabs matching Valletta Plaza & walkways. */
export function getLimestonePlazaTexture(repeatX = 10, repeatY = 12): THREE.CanvasTexture {
  const base = makeSmoothTexture(
    'limestone_plaza_v2',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#ddd0b7';
      ctx.fillRect(0, 0, w, h);

      const cols = 4;
      const rows = 8;
      const cw = w / cols;
      const ch = h / rows;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset;
          const y = r * ch;
          const tone = ((r * 7 + c * 13) % 7) - 3;
          const grad = ctx.createLinearGradient(x, y, x + cw, y + ch);
          grad.addColorStop(0, `rgb(${225 + tone * 3}, ${211 + tone * 3}, ${184 + tone * 2})`);
          grad.addColorStop(1, `rgb(${214 + tone * 3}, ${198 + tone * 3}, ${170 + tone * 2})`);
          ctx.fillStyle = grad;
          ctx.fillRect(x + 1.5, y + 1.5, cw - 3, ch - 3);

          // Subtle natural limestone speckle
          ctx.fillStyle = 'rgba(130, 112, 85, 0.08)';
          for (let s = 0; s < 5; s++) {
            const sx = x + ((c * 31 + s * 47 + r * 19) % Math.floor(cw - 8)) + 4;
            const sy = y + ((r * 23 + s * 37 + c * 11) % Math.floor(ch - 8)) + 4;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.5 + (s % 2), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Thin warm mortar lines
      ctx.strokeStyle = 'rgba(148, 130, 102, 0.45)';
      ctx.lineWidth = 2;
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * ch);
        ctx.lineTo(w, r * ch);
        ctx.stroke();
      }
    },
    10,
    12
  );
  return getRepeatedTexture(base, 'limestone_plaza_v2', repeatX, repeatY);
}

/** Weathered honey-limestone Valletta bastion masonry matching the massive right-hand wall. */
export function getBastionStoneTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'bastion_stone_v2',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#c8aa74';
      ctx.fillRect(0, 0, w, h);

      const rows = 10;
      const cols = 6;
      const bh = h / rows;
      const bw = w / cols;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + offset;
          const y = r * bh;
          const v = ((r * 11 + c * 17) % 9) - 4;
          const grad = ctx.createLinearGradient(x, y, x, y + bh);
          grad.addColorStop(0, `rgb(${212 + v * 3}, ${182 + v * 3}, ${126 + v * 2})`);
          grad.addColorStop(1, `rgb(${194 + v * 3}, ${163 + v * 3}, ${108 + v * 2})`);
          ctx.fillStyle = grad;
          ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
        }
      }

      // Soft vertical rainwater weathering streaks along bastion stone
      for (let i = 0; i < 16; i++) {
        const sx = ((i * 53) % w);
        const sg = ctx.createLinearGradient(sx, 0, sx, h);
        sg.addColorStop(0, 'rgba(90, 74, 48, 0.14)');
        sg.addColorStop(0.6, 'rgba(90, 74, 48, 0.04)');
        sg.addColorStop(1, 'rgba(70, 58, 38, 0.16)');
        ctx.fillStyle = sg;
        ctx.fillRect(sx, 0, 14 + (i % 3) * 8, h);
      }
    },
    4,
    2
  );
}

/** Smooth dark charcoal asphalt with crisp white bus lane markings. */
export function getTarmacTexture(repeatX = 1, repeatY = 3): THREE.CanvasTexture {
  const base = makeSmoothTexture(
    'terminal_tarmac_v2',
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#383e46');
      grad.addColorStop(0.5, '#3e444d');
      grad.addColorStop(1, '#353b43');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle smooth asphalt aggregate speckles
      for (let i = 0; i < 1400; i++) {
        const x = (i * 73) % w;
        const y = (i * 139 + Math.floor(i / 7) * 19) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 2, 2);
      }

      // Crisp dashed white lane divider
      ctx.fillStyle = 'rgba(242, 244, 247, 0.72)';
      for (let y = 16; y < h; y += 64) {
        ctx.fillRect(w / 2 - 4, y, 8, 34);
      }
    },
    1,
    3
  );
  return getRepeatedTexture(base, 'terminal_tarmac_v2', repeatX, repeatY);
}

/** Concentric terracotta/rose-red circular brick medallion inside the Valletta turnaround loop. */
export function getTurnaroundBrickTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'turnaround_brick_v2',
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#9b5862';
      ctx.fillRect(0, 0, w, h);

      for (let r = 240; r >= 20; r -= 22) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = (r / 22) % 2 === 0 ? '#a85f6a' : '#8d4c56';
        ctx.fill();
        ctx.strokeStyle = 'rgba(230, 200, 195, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Outer stone trim border
      ctx.beginPath();
      ctx.arc(cx, cy, 246, 0, Math.PI * 2);
      ctx.strokeStyle = '#d4c3a8';
      ctx.lineWidth = 12;
      ctx.stroke();
    },
    1,
    1
  );
}

/** Authentic Malta Public Transport (Tallinja) side livery: white upper + lime/emerald green swoosh + ad panel. */
export function getTallinjaSideTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'tallinja_side_v2',
    512,
    256,
    (ctx, w, h) => {
      // Bright clean white body
      ctx.fillStyle = '#f5f7f6';
      ctx.fillRect(0, 0, w, h);

      // Sweeping lime-green & emerald-green Tallinja lower stripe
      const greenGrad = ctx.createLinearGradient(0, h * 0.65, w, h);
      greenGrad.addColorStop(0, '#7ad12a');
      greenGrad.addColorStop(0.55, '#33b557');
      greenGrad.addColorStop(1, '#128a5c');
      ctx.fillStyle = greenGrad;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.bezierCurveTo(w * 0.3, h * 0.62, w * 0.7, h * 0.78, w, h * 0.66);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Thin crisp lime accent line above windows
      ctx.fillStyle = '#7ad12a';
      ctx.fillRect(0, 26, w, 5);

      // Sleek dark-tinted panoramic bus windows
      ctx.fillStyle = '#1b2b38';
      ctx.beginPath();
      ctx.roundRect(22, 42, w - 44, 102, 10);
      ctx.fill();

      // Window pillars & subtle sky reflection sheen
      for (let x = 90; x < w - 60; x += 84) {
        ctx.fillStyle = '#131d26';
        ctx.fillRect(x, 42, 6, 102);
        const sheen = ctx.createLinearGradient(x + 8, 46, x + 48, 130);
        sheen.addColorStop(0, 'rgba(130, 195, 235, 0.24)');
        sheen.addColorStop(1, 'rgba(130, 195, 235, 0.0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x + 8, 46, 48, 86);
      }

      // Dark blue side ad / route accent box (matches left foreground bus in photo)
      ctx.fillStyle = '#1e3c72';
      ctx.beginPath();
      ctx.roundRect(140, 158, 175, 58, 6);
      ctx.fill();
      ctx.fillStyle = '#eef6ff';
      ctx.font = 'bold 20px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('tallinja', 228, 188);
    },
    1,
    1
  );
}

/** Crisp amber LED front banner for Route 82 Paola / MCAST. */
export function getTallinjaLedTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'tallinja_led_v2',
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#11161c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2d3945';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);

      ctx.fillStyle = '#ffb82e';
      ctx.font = 'bold 48px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('82  PAOLA • MCAST', w / 2, h / 2 + 2);
    },
    1,
    1
  );
}

/** Smooth Maltese limestone facade with classical windows & traditional gallariji balconies. */
export function getMalteseBuildingTexture(balconyHex = '#235e4a'): THREE.CanvasTexture {
  return makeSmoothTexture(
    `maltese_facade_${balconyHex}`,
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#ead4aa');
      grad.addColorStop(1, '#d2b480');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Horizontal floor stringcourses
      ctx.fillStyle = '#bfa06b';
      for (const y of [165, 335]) {
        ctx.fillRect(0, y, w, 10);
      }

      // Traditional shuttered Maltese windows & central enclosed wooden gallarija
      const rows = [32, 200, 368];
      for (let r = 0; r < rows.length; r++) {
        const y = rows[r];
        for (const x of [48, 206, 364]) {
          if (r === 1 && x === 206) {
            // Iconic enclosed Maltese wooden gallarija balcony
            ctx.fillStyle = '#cbb07f';
            ctx.fillRect(x - 16, y + 96, 132, 16);
            ctx.fillStyle = balconyHex;
            ctx.beginPath();
            ctx.roundRect(x - 12, y - 4, 124, 102, 4);
            ctx.fill();
            ctx.fillStyle = '#9ac0d4';
            ctx.fillRect(x + 2, y + 10, 28, 58);
            ctx.fillRect(x + 36, y + 10, 28, 58);
            ctx.fillRect(x + 70, y + 10, 28, 58);
          } else {
            ctx.fillStyle = '#384852';
            ctx.fillRect(x + 12, y, 76, 98);
            ctx.fillStyle = balconyHex;
            ctx.fillRect(x - 4, y, 16, 98);
            ctx.fillRect(x + 88, y, 16, 98);
            ctx.fillStyle = '#c4a774';
            ctx.fillRect(x - 8, y - 10, 116, 10);
          }
        }
      }
    },
    2,
    1
  );
}

/** Smooth bus bay marker sign texture (e.g. A2, A4, A6). */
export function getBaySignTexture(bayCode: string, highlight = false): THREE.CanvasTexture {
  return makeSmoothTexture(
    `bay_sign_v2_${bayCode}_${highlight}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = highlight ? '#118a62' : '#1b354b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = highlight ? '#7ad12a' : '#4ecdc4';
      ctx.fillRect(0, 0, w, 24);
      ctx.fillRect(0, h - 24, w, 24);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 104px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bayCode, w / 2, h / 2 + 4);
    },
    1,
    1
  );
}

/** Smooth striped Mediterranean kiosk awning texture. */
export function getAwningTexture(stripeA = '#b6352d', stripeB = '#f7edd4'): THREE.CanvasTexture {
  return makeSmoothTexture(
    `awning_v2_${stripeA}_${stripeB}`,
    256,
    128,
    (ctx, w, h) => {
      const stripes = 8;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
        ctx.fillRect(i * sw, 0, sw, h);
      }
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, 'rgba(255,255,255,0.12)');
      shade.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    },
    2,
    1
  );
}

/** Smooth woven patched Maltese cloth texture for beggar attire. */
export function getWornFabricTexture(baseHex: string, patchHex: string): THREE.CanvasTexture {
  return makeSmoothTexture(
    `fabric_v2_${baseHex}_${patchHex}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);

      // Soft woven linen/tweed threads
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      // Soft fabric crease shadow
      const crease = ctx.createLinearGradient(0, 0, w, h);
      crease.addColorStop(0, 'rgba(0,0,0,0.0)');
      crease.addColorStop(0.5, 'rgba(0,0,0,0.14)');
      crease.addColorStop(1, 'rgba(0,0,0,0.0)');
      ctx.fillStyle = crease;
      ctx.fillRect(0, 0, w, h);

      // Neat stitched cloth patch
      ctx.fillStyle = patchHex;
      ctx.beginPath();
      ctx.roundRect(64, 84, 78, 66, 8);
      ctx.fill();

      ctx.strokeStyle = 'rgba(245, 228, 196, 0.65)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(68, 88, 70, 58);
      ctx.setLineDash([]);
    },
    1,
    1
  );
}

/** Burger King Valletta (Republic Street) storefront sign texture. */
export function getBurgerKingSignTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'burger_king_valletta',
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#502314';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f5ebdc';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      // Iconic bun + text crest
      ctx.fillStyle = '#f28c28';
      ctx.beginPath();
      ctx.arc(105, 118, 44, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#6e2d16';
      ctx.fillRect(61, 122, 88, 16);
      ctx.fillStyle = '#28a84b';
      ctx.fillRect(61, 116, 88, 6);
      ctx.fillStyle = '#f28c28';
      ctx.beginPath();
      ctx.roundRect(61, 140, 88, 20, 8);
      ctx.fill();

      ctx.fillStyle = '#ffebcf';
      ctx.font = '900 44px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('BURGER', 175, 96);
      ctx.fillStyle = '#d62300';
      ctx.fillText('KING', 175, 144);
      ctx.fillStyle = '#f5c644';
      ctx.font = 'bold 20px Outfit, Segoe UI, sans-serif';
      ctx.fillText('VALLETTA • REPUBLIC ST.', 175, 190);
    },
    1,
    1
  );
}

/** Smooth painterly Malta island terrain texture for the boot diorama. */
export function getMaltaTerrainTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'malta_terrain_v2',
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w * 0.45, h * 0.45, 30, w * 0.5, h * 0.5, w * 0.7);
      grad.addColorStop(0, '#a4b26b');
      grad.addColorStop(0.6, '#c7b57c');
      grad.addColorStop(1, '#dfc896');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft terraced Mediterranean fields & olive groves
      for (let i = 0; i < 45; i++) {
        const x = ((i * 89) % (w - 80)) + 40;
        const y = ((i * 137) % (h - 80)) + 40;
        const rx = 28 + (i % 4) * 14;
        const ry = 18 + (i % 3) * 12;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 138, 72, 0.35)' : 'rgba(218, 198, 148, 0.32)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, (i % 5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    2,
    2
  );
}

/** Sunlit Mediterranean sky dome gradient blending seamlessly into #d0e9f7 horizon haze. */
export function getMediterraneanSkyTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'med_sky_dome_v1',
    1024,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#195fae');
      grad.addColorStop(0.22, '#3c8fd9');
      grad.addColorStop(0.4, '#7ec4ef');
      grad.addColorStop(0.495, '#d0e9f7');
      grad.addColorStop(0.506, '#f2e7d2');
      grad.addColorStop(0.53, '#1f6d9b');
      grad.addColorStop(1.0, '#0d3c5e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft sunlit wispy cirrus streaks across the sky dome
      for (let i = 0; i < 38; i++) {
        const cx = ((i * 137) % w);
        const cy = h * (0.16 + ((i * 29) % 28) / 100);
        const rx = 54 + (i % 5) * 28;
        const ry = 6 + (i % 3) * 4;
        const wisp = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
        wisp.addColorStop(0, i % 3 === 0 ? 'rgba(255, 248, 232, 0.24)' : 'rgba(255, 255, 255, 0.16)');
        wisp.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.translate(-cx, -cy);
        ctx.fillStyle = wisp;
        ctx.beginPath();
        ctx.arc(cx, cy, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    1
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Luminous twilight-indigo night sky dome so sea horizons, Sicily, Italy, and fireworks stand out crisply. */
export function getMediterraneanNightSkyTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'med_night_sky_dome_v1',
    1024,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#0a1630');
      grad.addColorStop(0.24, '#132852');
      grad.addColorStop(0.41, '#1f4178');
      grad.addColorStop(0.495, '#3b5d8c');
      grad.addColorStop(0.51, '#263d5e');
      grad.addColorStop(0.56, '#10243d');
      grad.addColorStop(1.0, '#091526');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft moonlit cloud wisps
      for (let i = 0; i < 28; i++) {
        const cx = ((i * 151) % w);
        const cy = h * (0.2 + ((i * 23) % 24) / 100);
        const rx = 58 + (i % 4) * 24;
        const ry = 6 + (i % 3) * 3;
        const wisp = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
        wisp.addColorStop(0, 'rgba(130, 175, 235, 0.14)');
        wisp.addColorStop(1, 'rgba(130, 175, 235, 0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.translate(-cx, -cy);
        ctx.fillStyle = wisp;
        ctx.beginPath();
        ctx.arc(cx, cy, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    1
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Soft radial golden Mediterranean sun bloom for additive sky sprites. */
export function getSunGlowTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'sun_glow_v1',
    256,
    256,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx);
      grad.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
      grad.addColorStop(0.22, 'rgba(255, 226, 145, 0.52)');
      grad.addColorStop(0.55, 'rgba(255, 196, 110, 0.14)');
      grad.addColorStop(1.0, 'rgba(255, 196, 110, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Seamless tiling painterly Mediterranean water surface with soft wave crests and sparkles. */
export function getSeaSparkleTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'sea_sparkle_v1',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d8eef7';
      ctx.fillRect(0, 0, w, h);

      // Soft dark-teal troughs
      for (let i = 0; i < 65; i++) {
        const x = (i * 97) % w;
        const y = (i * 151) % h;
        const rx = 28 + (i % 4) * 14;
        const ry = 8 + (i % 3) * 4;
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            const g = ctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, rx);
            g.addColorStop(0, 'rgba(72, 138, 174, 0.24)');
            g.addColorStop(1, 'rgba(72, 138, 174, 0)');
            ctx.save();
            ctx.translate(x + ox, y + oy);
            ctx.scale(1, ry / rx);
            ctx.translate(-(x + ox), -(y + oy));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Soft curving sunlit wave crests
      ctx.lineCap = 'round';
      for (let i = 0; i < 85; i++) {
        const x = (i * 73) % w;
        const y = (i * 131) % h;
        const len = 18 + (i % 5) * 9;
        const amp = 3 + (i % 3) * 1.5;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.36)' : 'rgba(235, 250, 255, 0.22)';
        ctx.lineWidth = 1.5 + (i % 2) * 1.0;
        for (const ox of [-w, 0, w]) {
          ctx.beginPath();
          ctx.moveTo(x + ox, y);
          ctx.quadraticCurveTo(x + ox + len * 0.5, y - amp, x + ox + len, y + amp * 0.3);
          ctx.stroke();
        }
      }

      // Tiny crisp specular sparkle dots
      for (let i = 0; i < 120; i++) {
        const sx = (i * 83 + 17) % w;
        const sy = (i * 193 + 41) % h;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 253, 240, 0.65)' : 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.2, 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    36,
    36
  );
}

/** Soft vertical shimmering sun-glint reflection band for the ocean surface. */
export function getSunGlintTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'sun_glint_v1',
    256,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      const hGrad = ctx.createLinearGradient(0, 0, w, 0);
      hGrad.addColorStop(0.0, 'rgba(255, 242, 198, 0.0)');
      hGrad.addColorStop(0.28, 'rgba(255, 242, 198, 0.14)');
      hGrad.addColorStop(0.5, 'rgba(255, 252, 232, 0.78)');
      hGrad.addColorStop(0.72, 'rgba(255, 242, 198, 0.14)');
      hGrad.addColorStop(1.0, 'rgba(255, 242, 198, 0.0)');

      const vGrad = ctx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      vGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.85)');
      vGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.55)');
      vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      // Horizontal shimmer bars across the sun track
      for (let i = 0; i < 42; i++) {
        const y = 24 + ((i * 11.4) % (h - 48));
        const bw = 24 + ((i * 37) % 86);
        const bx = w / 2 - bw / 2 + (((i * 19) % 24) - 12);
        ctx.fillStyle = 'rgba(255, 253, 242, 0.34)';
        ctx.fillRect(bx, y, bw, 2.2);
      }
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Carved Maltese globigerina limestone brise-soleil texture for Renzo Piano's Parliament House. */
export function getParliamentFacadeTexture(): THREE.CanvasTexture {
  return makeSmoothTexture(
    'malta_parliament_v1',
    512,
    512,
    (ctx, w, h) => {
      // Warm pale globigerina limestone base
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#eee0c2');
      grad.addColorStop(0.5, '#e7d6b4');
      grad.addColorStop(1, '#dcc79f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle limestone block ashlar seams
      ctx.strokeStyle = 'rgba(164, 142, 108, 0.25)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Carved stone brise-soleil louver/honeycomb window perforation panels
      const panels: [number, number, number, number][] = [
        [44, 56, 192, 184],
        [276, 56, 192, 184],
        [44, 276, 192, 184],
        [276, 276, 192, 184],
      ];

      for (const [px, py, pw, ph] of panels) {
        // Outer recessed stone frame
        ctx.fillStyle = 'rgba(130, 108, 76, 0.28)';
        ctx.fillRect(px - 4, py - 4, pw + 8, ph + 8);
        ctx.fillStyle = '#e3cfab';
        ctx.fillRect(px, py, pw, ph);

        // Staggered carved geometric shadow perforations (Renzo Piano honeycomb louvers)
        const cols = 10;
        const rows = 9;
        const cw = pw / cols;
        const ch = ph / rows;
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (cw * 0.45);
          for (let c = 0; c < cols; c++) {
            const x = px + 4 + ((c * cw + offset) % (pw - 12));
            const y = py + 5 + r * ch;
            // Deep recessed shadow slot
            ctx.fillStyle = '#5c4b37';
            ctx.fillRect(x, y, cw * 0.52, ch * 0.56);
            // Sunlit bottom limestone bevel highlight
            ctx.fillStyle = 'rgba(255, 245, 224, 0.55)';
            ctx.fillRect(x, y + ch * 0.56, cw * 0.52, 2);
          }
        }
      }
    },
    2,
    1
  );
}

/** Backlit pale cream fascia sign with crisp glowing red BURGER KING lettering inside the Valletta Arcade. */
export function getBurgerKingArcadeSignTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'burger_king_arcade_sign_v1',
    512,
    160,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#fff7e8');
      grad.addColorStop(0.5, '#f6ebd4');
      grad.addColorStop(1, '#e8d8b8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#c8aa78';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);

      // Subtle warm glow behind letters
      ctx.shadowColor = 'rgba(230, 38, 12, 0.45)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#d62300';
      ctx.font = '900 58px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BURGER KING', w / 2, h / 2 + 2);
      ctx.shadowBlur = 0;
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Crisp Malta BCRS €0.10 bottle refund voucher texture for magnet floor pickups. */
export function getBcrsTicketTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'bcrs_ticket_v1',
    256,
    384,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fbf7';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#18a86b';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      ctx.fillStyle = '#118a57';
      ctx.fillRect(16, 18, w - 32, 76);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BCRS MALTA', w / 2, 56);

      ctx.fillStyle = '#0e5237';
      ctx.font = '900 54px Outfit, Segoe UI, sans-serif';
      ctx.fillText('€0.10', w / 2, 162);

      ctx.fillStyle = '#18a86b';
      ctx.font = 'bold 22px Outfit, Segoe UI, sans-serif';
      ctx.fillText('MAGNET VOUCHER', w / 2, 214);

      // Barcode lines
      ctx.fillStyle = '#1a232a';
      const bars = [4, 2, 6, 3, 2, 5, 2, 4, 6, 2, 3, 5, 2, 4];
      let bx = 34;
      for (let i = 0; i < bars.length; i++) {
        const bw = bars[i] * 2.1;
        ctx.fillRect(bx, 254, bw, 88);
        bx += bw + 6;
      }
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Authentic Rabat Is-Serkin (Crystal Palace Bar) green & cream Maltese pastizzerija signboard. */
export function getSerkinSignTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'serkin_sign_v1',
    512,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#15472b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f5e7c4';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);

      ctx.fillStyle = '#ffd966';
      ctx.font = '900 44px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IS-SERKIN', w / 2, 54);

      ctx.fillStyle = '#f5f0e0';
      ctx.font = 'bold 22px Outfit, Segoe UI, sans-serif';
      ctx.fillText('CRYSTAL PALACE BAR • PASTIZZI & TE\'', w / 2, 114);
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** University of Malta (L-Università ta' Malta) Msida campus gateway banner. */
export function getUomSignTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'uom_sign_v1',
    512,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b1e24';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f2dec0';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UNIVERSITY OF MALTA', w / 2, 54);

      ctx.fillStyle = '#ffd978';
      ctx.font = 'bold 20px Outfit, Segoe UI, sans-serif';
      ctx.fillText("L-UNIVERSITÀ TA' MALTA • MSIDA", w / 2, 110);
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** MCAST Mosta (Institute for the Creative Arts) sleek turquoise/dark facade signboard. */
export function getMcastMostaSignTexture(): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    'mcast_mosta_sign_v1',
    512,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#172330';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#16a39a';
      ctx.fillRect(0, 0, 22, h);
      ctx.fillRect(w - 22, 0, 22, h);

      ctx.fillStyle = '#ffd94a';
      ctx.font = '900 40px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MCAST MOSTA', w / 2, 56);

      ctx.fillStyle = '#d7f3f0';
      ctx.font = 'bold 20px Outfit, Segoe UI, sans-serif';
      ctx.fillText('INSTITUTE FOR THE CREATIVE ARTS', w / 2, 112);
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Sun-baked Maltese parking tarmac with crisp white bay lines. */
export function getParkingAsphaltTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  const base = makeSmoothTexture(
    'parking_asphalt_v1',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#3c4249';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 1500; i++) {
        const x = (i * 79) % w;
        const y = (i * 137 + Math.floor(i / 9) * 17) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 2, 2);
      }

      ctx.fillStyle = 'rgba(236, 240, 244, 0.52)';
      for (let x = 0; x < w; x += 128) {
        ctx.fillRect(x + 4, 24, 6, 150);
        ctx.fillRect(x + 4, 338, 6, 150);
      }
      ctx.fillRect(0, 250, 140, 4);
      ctx.fillRect(256, 250, 140, 4);
    },
    4,
    4
  );
  return getRepeatedTexture(base, 'parking_asphalt_v1', repeatX, repeatY);
}

/** Colorful Valletta kiosk fascia sign texture. */
export function getKioskBannerTexture(title: string, bgHex: string, textHex = '#ffffff'): THREE.CanvasTexture {
  const tex = makeSmoothTexture(
    `kiosk_banner_${title}_${bgHex}`,
    384,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = textHex;
      ctx.font = '900 32px Outfit, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, w / 2, h / 2 + 2, w - 24);
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
