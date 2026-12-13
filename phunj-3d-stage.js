(() => {
  window.mountPhunj3D = function mountPhunj3D(container, opts = {}) {
    if (!container) return null;

    container.innerHTML = `
      <div style="position:relative;width:100%;height:100%;min-height:${opts.height || 360}px;border-radius:12px;overflow:hidden;background:radial-gradient(circle at 50% 42%,rgba(244,210,158,0.12),rgba(32,3,9,0.55));">
        <canvas style="display:block;width:100%;height:100%;cursor:grab;touch-action:none;"></canvas>
        <div style="position:absolute;bottom:8px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;">
          <span style="background:rgba(22,3,8,0.72);color:#f6ead8;border:1px solid rgba(244,210,158,0.22);font-size:11px;padding:4px 9px;border-radius:999px;">Drag to tilt 3D · Hold for breeze · Tap stem to remove</span>
          <button type="button" data-p3d-undo style="pointer-events:auto;display:none;border:1px solid rgba(244,210,158,0.45);border-radius:999px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;background:#f5ede0;color:#2c060e;">Undo</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const undoBtn = container.querySelector('[data-p3d-undo]');

    let w = 0, h = 0, dpr = 1;
    let stems = [], lastRemoved = null, wrapId = opts.wrapId || 'cream-linen';
    let yaw = 0.2, targetYaw = 0.2, pitch = -0.18, targetPitch = -0.18;
    let drag = false, lastX = 0, lastY = 0, moved = 0;
    let holdBreeze = false, holdTimer = null, breeze = 0;
    const imgCache = new Map();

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
      const r = canvas.getBoundingClientRect();
      w = r.width || 360;
      h = r.height || 360;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layoutStems(list) {
      const n = list.length;
      return list.map((item, i) => {
        const t = (i + 0.5) / Math.max(n, 1);
        const rad = 20 + Math.sqrt(t) * 64;
        const ang = i * 2.39996323;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad * 0.78;
        const by = -86 - (1 - t) * 42;
        const src = resolveFlowerSrc(item, i);
        const imgEntry = src ? loadImg(src) : null;
        const prev = stems[i];
        return {
          raw: item,
          imgEntry,
          bx, by, bz,
          x: prev ? prev.x : bx * 0.25,
          y: prev ? prev.y : 55,
          z: prev ? prev.z : bz * 0.25,
          vx: 0, vy: 0, vz: 0,
          ph: prev ? prev.ph : Math.random() * 6.28,
          sx: 0, sy: 0, sr: 25, sz: 0
        };
      });
    }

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
      holdTimer = setTimeout(() => { if (moved < 8) holdBreeze = true; }, 250);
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
      targetYaw += dx * 0.011;
      targetPitch = Math.max(-0.45, Math.min(0.45, targetPitch + dy * 0.006));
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
      const sc = 540 / (540 + rz + 190);
      return { sx: ox + rx * sc, sy: oy + ry * sc, sc, rz };
    }

    function drawWrapper(ox, oy, front) {
      const isVelvet = String(wrapId).includes('velvet') || String(wrapId).includes('burgundy');
      ctx.save();
      ctx.beginPath();
      if (!front) {
        ctx.moveTo(ox - 104, oy - 56);
        ctx.lineTo(ox + 104, oy - 56);
        ctx.lineTo(ox + 14, oy + 94);
        ctx.lineTo(ox - 14, oy + 94);
        ctx.closePath();
        ctx.fillStyle = isVelvet ? '#4a0918' : '#ddd0bc';
        ctx.fill();
      } else {
        ctx.moveTo(ox - 92, oy - 34);
        ctx.lineTo(ox + 92, oy - 34);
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
      s.sx = top.sx; s.sy = top.sy; s.sr = 25 * top.sc; s.sz = top.rz;

      const wb = breeze * 22 * top.sc;
      const sw = Math.sin(t * 2.1 + s.ph) * (2.2 + breeze * 6) * top.sc;
      const fx = top.sx + wb + sw;
      const fy = top.sy;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bot.sx, bot.sy);
      ctx.quadraticCurveTo((bot.sx + top.sx) * 0.5 + wb * 0.5, (bot.sy + top.sy) * 0.5, fx, fy);
      ctx.strokeStyle = 'rgba(92, 138, 102, 0.85)';
      ctx.lineWidth = Math.max(2, 3.6 * top.sc);
      ctx.stroke();

      const size = 54 * top.sc;
      if (s.imgEntry && s.imgEntry.ready) {
        ctx.translate(fx, fy);
        ctx.rotate((wb + sw) * 0.015);
        ctx.drawImage(s.imgEntry.im, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.beginPath();
        ctx.arc(fx, fy, size * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#c83e4d';
        ctx.fill();
      }
      ctx.restore();
    }

    function loop(now) {
      const t = now * 0.001;
      yaw += (targetYaw - yaw) * 0.12;
      pitch += (targetPitch - pitch) * 0.12;
      breeze += ((holdBreeze ? 1 : 0) - breeze) * 0.08;

      stems.forEach(s => {
        s.vx = (s.vx + (s.bx - s.x) * 0.09) * 0.78;
        s.vy = (s.vy + (s.by - s.y) * 0.09) * 0.78;
        s.vz = (s.vz + (s.bz - s.z) * 0.09) * 0.78;
        s.x += s.vx; s.y += s.vy; s.z += s.vz;
      });

      ctx.clearRect(0, 0, w, h);
      const ox = w * 0.5, oy = h * 0.58;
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
        if (v === 'top') { targetPitch = -0.4; targetYaw = 0; }
        else if (v === 'front') { targetPitch = 0; targetYaw = 0; }
        else { targetPitch = -0.18; targetYaw += 0.35; }
      }
    };
  };
})();
