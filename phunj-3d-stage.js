(() => {
  const BG_MODES = {
    burgundy: { top: '#4a0917', bot: '#1e0309', spot: 'rgba(255, 214, 153, 0.22)', pt: 'none' },
    golden:   { top: '#6e351e', bot: '#240b12', spot: 'rgba(255, 198, 102, 0.30)', pt: 'none' },
    candle:   { top: '#472116', bot: '#17070b', spot: 'rgba(255, 162, 64, 0.32)',  pt: 'fire' },
    moon:     { top: '#132442', bot: '#070c1a', spot: 'rgba(145, 190, 255, 0.25)', pt: 'fire' },
    snow:     { top: '#2b1826', bot: '#12070e', spot: 'rgba(235, 245, 255, 0.26)', pt: 'snow' }
  };

  window.mountPhunj3D = function mountPhunj3D(container, opts = {}) {
    if (!container) return null;

    container.style.position = container.style.position || 'relative';

    let wrapEl = container.querySelector('[data-p3d-host]');
    if (!wrapEl) {
      wrapEl = document.createElement('div');
      wrapEl.setAttribute('data-p3d-host', '1');
      wrapEl.style.cssText = 'position:relative;width:100%;height:100%;min-height:360px;overflow:hidden;border-radius:12px;';
      container.appendChild(wrapEl);
    }

    wrapEl.innerHTML = `
      <canvas style="display:block;width:100%;height:100%;cursor:grab;touch-action:none;"></canvas>
      <div style="position:absolute;top:8px;left:8px;right:8px;display:flex;gap:5px;flex-wrap:wrap;z-index:4;">
        <button type="button" data-p3d-bg="burgundy" style="border:1px solid rgba(245,215,165,0.4);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;background:#f5ead8;color:#2b050d;">🍷 Burgundy</button>
        <button type="button" data-p3d-bg="golden"   style="border:1px solid rgba(245,215,165,0.25);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;cursor:pointer;background:rgba(20,3,8,0.68);color:#f5ead8;">🌅 Golden</button>
        <button type="button" data-p3d-bg="candle"   style="border:1px solid rgba(245,215,165,0.25);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;cursor:pointer;background:rgba(20,3,8,0.68);color:#f5ead8;">🕯️ Candle</button>
        <button type="button" data-p3d-bg="moon"     style="border:1px solid rgba(245,215,165,0.25);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;cursor:pointer;background:rgba(20,3,8,0.68);color:#f5ead8;">🌙 Moon</button>
        <button type="button" data-p3d-bg="snow"     style="border:1px solid rgba(245,215,165,0.25);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;cursor:pointer;background:rgba(20,3,8,0.68);color:#f5ead8;">❄️ Snow</button>
      </div>
      <div style="position:absolute;bottom:8px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;z-index:4;">
        <span style="background:rgba(18,2,6,0.75);color:#f6ead8;border:1px solid rgba(244,210,158,0.22);font-size:11px;padding:4px 9px;border-radius:999px;">Drag 3D · Hold for breeze · Tap stem to remove</span>
        <button type="button" data-p3d-undo style="pointer-events:auto;display:none;border:1px solid rgba(244,210,158,0.5);border-radius:999px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;background:#f5ede0;color:#2c060e;">Undo</button>
      </div>
    `;

    const canvas = wrapEl.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const undoBtn = wrapEl.querySelector('[data-p3d-undo]');
    const bgBtns = [...wrapEl.querySelectorAll('[data-p3d-bg]')];

    let w = 0, h = 0, dpr = 1;
    let stems = [], lastRemoved = null, wrapId = opts.wrapId || 'cream-linen';
    let bgMode = 'burgundy';
    let yaw = 0.25, targetYaw = 0.25, pitch = -0.16, targetPitch = -0.16;
    let drag = false, lastX = 0, lastY = 0, moved = 0;
    let holdBreeze = false, holdTimer = null, breeze = 0;
    const imgCache = new Map();

    const pts = Array.from({ length: 28 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.0014, vy: 0.001 + Math.random() * 0.0022, ph: Math.random() * 6.28
    }));

    function loadImg(url) {
      if (!url) return null;
      if (imgCache.has(url)) return imgCache.get(url);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.src = url;
      const entry = { im, ready: false };
      im.onload = () => { entry.ready = true; };
      imgCache.set(url, entry);
      return entry;
    }

    function resolveFlowerSrc(item, idx) {
      if (!item) return '';
      const base = item.flower || item.stem || item;
      if (typeof window.getCutoutUrl === 'function') {
        try {
          const cut = window.getCutoutUrl(base, (readyUrl) => {
            if (readyUrl) {
              const e = loadImg(readyUrl);
              if (e && stems[idx]) stems[idx].imgEntry = e;
            }
          });
          if (typeof cut === 'string' && cut) return cut;
        } catch (_) {}
      }
      if (typeof base === 'string') return base;
      return base.cutout || base.img || base.image || base.src || base.photo || item.img || item.src || '';
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = wrapEl.getBoundingClientRect();
      w = Math.max(260, r.width || container.clientWidth || 360);
      h = Math.max(320, r.height || container.clientHeight || 380);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layoutStems(list) {
      const n = list.length;
      return list.map((item, i) => {
        const t = (i + 0.5) / Math.max(n, 1);
        const rad = 22 + Math.sqrt(t) * 68;
        const ang = i * 2.39996323;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad * 0.85;
        const by = -92 - (1 - t) * 44;
        const src = resolveFlowerSrc(item, i);
        const imgEntry = src ? loadImg(src) : null;
        const prev = stems[i];
        return {
          raw: item,
          imgEntry,
          bx, by, bz,
          x: prev ? prev.x : bx * 0.2,
          y: prev ? prev.y : 52,
          z: prev ? prev.z : bz * 0.2,
          vx: 0, vy: 0, vz: 0,
          ph: prev ? prev.ph : Math.random() * 6.28,
          sx: 0, sy: 0, sr: 28, sz: 0
        };
      });
    }

    bgBtns.forEach(btn => {
      btn.onclick = () => {
        bgBtns.forEach(b => {
          b.style.background = 'rgba(20,3,8,0.68)';
          b.style.color = '#f5ead8';
          b.style.borderColor = 'rgba(245,215,165,0.25)';
        });
        btn.style.background = '#f5ead8';
        btn.style.color = '#2b050d';
        btn.style.borderColor = 'rgba(245,215,165,0.5)';
        bgMode = btn.dataset.p3dBg;
      };
    });

    undoBtn.onclick = () => {
      if (!lastRemoved) return;
      const nextRaw = [...stems.map(s => s.raw), lastRemoved];
      stems = layoutStems(nextRaw);
      lastRemoved = null;
      undoBtn.style.display = 'none';
      if (typeof opts.onChange === 'function') opts.onChange(nextRaw);
    };

    canvas.addEventListener('pointerdown', e => {
      drag = true;
      const r = canvas.getBoundingClientRect();
      lastX = e.clientX - r.left;
      lastY = e.clientY - r.top;
      moved = 0;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { if (moved < 8) holdBreeze = true; }, 220);
    });

    window.addEventListener('pointermove', e => {
      if (!drag) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const dx = x - lastX;
      const dy = y - lastY;
      lastX = x; lastY = y;
      moved += Math.hypot(dx, dy);
      if (moved > 6) holdBreeze = false;
      targetYaw += dx * 0.013;
      targetPitch = Math.max(-0.48, Math.min(0.48, targetPitch + dy * 0.007));
    });

    window.addEventListener('pointerup', e => {
      clearTimeout(holdTimer);
      const click = drag && moved < 7 && !holdBreeze;
      drag = false;
      holdBreeze = false;
      if (click && opts.allowRemove !== false) {
        const r = canvas.getBoundingClientRect();
        const px = e.clientX - r.left, py = e.clientY - r.top;
        const order = stems.map((_, i) => i).sort((a, b) => stems[b].sz - stems[a].sz);
        for (const idx of order) {
          const s = stems[idx];
          if (Math.hypot(px - s.sx, py - s.sy) <= s.sr) {
            lastRemoved = s.raw;
            const nextRaw = stems.filter((_, k) => k !== idx).map(x => x.raw);
            stems = layoutStems(nextRaw);
            undoBtn.style.display = 'inline-block';
            if (typeof opts.onChange === 'function') opts.onChange(nextRaw);
            break;
          }
        }
      }
    });

    function proj(x, y, z, ox, oy) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const rx = x * cy - z * sy;
      const tz = x * sy + z * cy;
      const ry = y * cp - tz * sp;
      const rz = y * sp + tz * cp;
      const sc = 500 / (500 + rz + 170);
      return { sx: ox + rx * sc, sy: oy + ry * sc, sc, rz };
    }

    function drawBackgroundAnd3DFloor(ox, oy, t) {
      const m = BG_MODES[bgMode] || BG_MODES.burgundy;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, m.top);
      g.addColorStop(1, m.bot);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      const rad = ctx.createRadialGradient(ox, oy - 25, 12, ox, oy - 25, Math.max(w, h) * 0.62);
      rad.addColorStop(0, m.spot);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      // Subtle 3D perspective ring under bouquet
      ctx.save();
      ctx.translate(ox, oy + 96);
      ctx.rotate(yaw * 0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, 92, 22 + Math.abs(pitch) * 28, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(245, 215, 165, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      if (m.pt !== 'none') {
        pts.forEach(p => {
          p.x = (p.x + p.vx + Math.sin(t + p.ph) * 0.0007 + 1) % 1;
          p.y = m.pt === 'snow' ? (p.y + p.vy * 1.5) % 1 : (p.y + p.vy + 1) % 1;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
          ctx.fillStyle = m.pt === 'snow' ? 'rgba(255,255,255,0.85)' : 'rgba(255,212,115,0.72)';
          ctx.fill();
        });
      }
    }

    function drawWrapper(ox, oy, front) {
      const isVelvet = String(wrapId).includes('velvet') || String(wrapId).includes('burgundy');
      ctx.save();
      ctx.beginPath();
      if (!front) {
        ctx.moveTo(ox - 106, oy - 56);
        ctx.lineTo(ox + 106, oy - 56);
        ctx.lineTo(ox + 14, oy + 94);
        ctx.lineTo(ox - 14, oy + 94);
        ctx.closePath();
        ctx.fillStyle = isVelvet ? '#4a0918' : '#dfd2be';
        ctx.fill();
      } else {
        ctx.moveTo(ox - 94, oy - 34);
        ctx.lineTo(ox + 94, oy - 34);
        ctx.lineTo(ox + 12, oy + 96);
        ctx.lineTo(ox - 12, oy + 96);
        ctx.closePath();
        ctx.fillStyle = isVelvet ? '#681024' : '#f5ede0';
        ctx.fill();
        ctx.strokeStyle = isVelvet ? 'rgba(244,237,228,0.45)' : 'rgba(72,16,28,0.25)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = isVelvet ? '#efe5d6' : '#3b0812';
        ctx.beginPath();
        ctx.moveTo(ox - 24, oy + 48); ctx.lineTo(ox, oy + 58); ctx.lineTo(ox - 18, oy + 74);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ox + 24, oy + 48); ctx.lineTo(ox, oy + 58); ctx.lineTo(ox + 18, oy + 74);
        ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(ox, oy + 58, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawFlower(s, ox, oy, t) {
      const top = proj(s.x, s.y, s.z, ox, oy);
      const bot = proj(s.x * 0.08, 70, s.z * 0.08, ox, oy);
      s.sx = top.sx; s.sy = top.sy; s.sr = 26 * top.sc; s.sz = top.rz;

      const wb = breeze * 26 * top.sc;
      const sw = Math.sin(t * 2.4 + s.ph) * (2.6 + breeze * 8) * top.sc;
      const fx = top.sx + wb + sw;
      const fy = top.sy;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bot.sx, bot.sy);
      ctx.quadraticCurveTo((bot.sx + top.sx) * 0.5 + wb * 0.5, (bot.sy + top.sy) * 0.5, fx, fy);
      ctx.strokeStyle = 'rgba(96, 145, 106, 0.88)';
      ctx.lineWidth = Math.max(2, 3.8 * top.sc);
      ctx.stroke();

      const size = 56 * top.sc;
      if (s.imgEntry && s.imgEntry.ready) {
        ctx.translate(fx, fy);
        ctx.rotate((wb + sw) * 0.016);
        ctx.drawImage(s.imgEntry.im, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.beginPath();
        ctx.arc(fx, fy, size * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = '#c83e4d';
        ctx.fill();
      }
      ctx.restore();
    }

    function loop(now) {
      const t = now * 0.001;
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      breeze += ((holdBreeze ? 1 : 0) - breeze) * 0.12;

      stems.forEach(s => {
        s.vx = (s.vx + (s.bx - s.x) * 0.12) * 0.78;
        s.vy = (s.vy + (s.by - s.y) * 0.12) * 0.78;
        s.vz = (s.vz + (s.bz - s.z) * 0.12) * 0.78;
        s.x += s.vx; s.y += s.vy; s.z += s.vz;
      });

      const ox = w * 0.5, oy = h * 0.58;
      drawBackgroundAnd3DFloor(ox, oy, t);
      drawWrapper(ox, oy, false);

      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      [...stems]
        .sort((a, b) => (b.x * sy + b.z * cy) - (a.x * sy + a.z * cy))
        .forEach(st => drawFlower(st, ox, oy, t));

      drawWrapper(ox, oy, true);
      requestAnimationFrame(loop);
    }

    window.addEventListener('resize', resize);
    resize();
    if (Array.isArray(opts.items)) stems = layoutStems(opts.items);
    requestAnimationFrame(loop);

    return {
      setItems(nextItems) { stems = layoutStems(nextItems || []); },
      setWrap(id) { wrapId = id || 'cream-linen'; },
      setView(v) {
        if (v === 'top') { targetPitch = -0.44; targetYaw = 0.15; }
        else if (v === 'front') { targetPitch = 0; targetYaw = 0; }
        else { targetPitch = -0.16; targetYaw += 0.45; }
      }
    };
  };
})();
