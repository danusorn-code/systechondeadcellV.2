// ============================================================
// SYSTEM CELLS — Procedural Pixel-Art Tile & Texture Baker
// สร้างเท็กซ์เจอร์พิกเซลอาร์ตบน Offscreen Canvas เพื่อให้ภาพคมและลื่น 60 FPS
// ============================================================

window.SpriteBank = (() => {
  const tileCache = new Map();

  function hash(x, y, seed = 1) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // สร้างแผ่นกระเบื้องหินประจำแต่ละ Biome ขนาด 48×48 (พิกเซลสเกล 3px -> 16×16 พิกเซล!)
  function getBiomeTiles(biome) {
    if (tileCache.has(biome.key)) return tileCache.get(biome.key);

    const T = 48;
    const px = 3; // 16x16 pixel grid per tile

    function drawStoneBlock(variant, isTop) {
      const c = makeCanvas(T, T);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      // Base mortar
      ctx.fillStyle = biome.stoneDark;
      ctx.fillRect(0, 0, T, T);

      // Brick layout (4 rows)
      const bricks = [
        [0, 0, 9, 4], [10, 0, 6, 4],
        [0, 5, 5, 4], [6, 5, 10, 4],
        [0, 10, 11, 5], [12, 10, 4, 5]
      ];
      bricks.forEach(([bx, by, bw, bh], i) => {
        const shade = hash(bx + variant * 7, by + i, biome.id + 1);
        ctx.fillStyle = shade > 0.65 ? biome.stoneLight : biome.stoneMain;
        ctx.fillRect(bx * px, by * px, bw * px, bh * px);

        // Top bevel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(bx * px, by * px, bw * px, px);
        // Bottom bevel shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(bx * px, (by + bh - 1) * px, bw * px, px);

        // Subtle pixel cracks/specks
        if (shade < 0.35) {
          ctx.fillStyle = biome.stoneDark;
          ctx.fillRect((bx + 2) * px, (by + 1) * px, px, px);
          ctx.fillRect((bx + 3) * px, (by + 2) * px, px, px);
        }
      });

      // Glowing accent veins / moss / circuit line on top edge
      if (isTop) {
        ctx.fillStyle = biome.accent;
        ctx.fillRect(0, 0, T, px);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0, 0, T, 1);
        // Pixel moss/circuit drips
        for (let gx = 0; gx < 16; gx++) {
          if (hash(gx, variant, biome.id + 99) > 0.55) {
            const len = 1 + Math.floor(hash(gx, 3, biome.id + 11) * 2);
            ctx.fillStyle = biome.accent;
            ctx.globalAlpha = 0.72;
            ctx.fillRect(gx * px, px, px, len * px);
            ctx.globalAlpha = 1;
          }
        }
      } else if (variant === 2) {
        // Occasional embedded energy rune dot
        ctx.fillStyle = biome.accent;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(7 * px, 6 * px, 2 * px, 2 * px);
        ctx.globalAlpha = 1;
      }

      return c;
    }

    function drawOneWayPlatform() {
      const c = makeCanvas(T, 18);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0b111b';
      ctx.fillRect(0, 0, T, 12);
      ctx.fillStyle = biome.stoneLight;
      ctx.fillRect(0, 0, T, 6);
      ctx.fillStyle = biome.accent;
      ctx.fillRect(0, 0, T, 2);
      // Grate holes
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let x = 6; x < T - 4; x += 12) {
        ctx.fillRect(x, 6, 6, 4);
      }
      // Hanging rivets/brackets
      ctx.fillStyle = biome.stoneDark;
      ctx.fillRect(4, 12, 6, 5);
      ctx.fillRect(T - 10, 12, 6, 5);
      return c;
    }

    function drawCrate() {
      const c = makeCanvas(30, 30);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#4a2e1b';
      ctx.fillRect(0, 0, 30, 30);
      ctx.fillStyle = '#6c4428';
      ctx.fillRect(3, 3, 24, 24);
      ctx.fillStyle = '#331d10';
      ctx.fillRect(3, 13, 24, 4);
      ctx.fillRect(13, 3, 4, 24);
      // Diagonal brace
      ctx.fillStyle = '#825432';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(3 + i * 4, 24 - i * 4, 4, 3);
      }
      // Corner iron rivets
      ctx.fillStyle = biome.accent;
      ctx.fillRect(4, 4, 3, 3);
      ctx.fillRect(23, 4, 3, 3);
      ctx.fillRect(4, 23, 3, 3);
      ctx.fillRect(23, 23, 3, 3);
      return c;
    }

    const pack = {
      solid: [drawStoneBlock(0, false), drawStoneBlock(1, false), drawStoneBlock(2, false)],
      top: [drawStoneBlock(0, true), drawStoneBlock(1, true)],
      platform: drawOneWayPlatform(),
      crate: drawCrate()
    };
    tileCache.set(biome.key, pack);
    return pack;
  }

  return { getBiomeTiles, hash };
})();
