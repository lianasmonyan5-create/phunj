(() => {
  const LIGHTS = [
    { id: 'studio', label: '☀️ Studio', top: '#4b0816', bot: '#1b0208', tint: null, pt: 'none' },
    { id: 'golden', label: '🌅 Golden', top: '#8a3e1c', bot: '#240810', tint: 'rgba(255,175,70,0.14)', pt: 'none' },
    { id: 'candle', label: '🕯️ Candle', top: '#562114', bot: '#140509', tint: 'rgba(255,145,50,0.18)', pt: 'fire' },
    { id: 'moon',   label: '🌙 Moon',   top: '#10203e', bot: '#050914', tint: 'rgba(80,140,255,0.16)', pt: 'fire' },
    { id: 'snow',   label: '❄️ Snow',   top: '#28364e', bot: '#0e1420', tint: 'rgba(220,240,255,0.12)', pt: 'snow' }
  ];

  window.mountPhunj3D = function mountPhunj3D(container, opts = {}) {
    if (!container) return null;

    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.style.transform = 'none';

    container.innerHTML = `
      <div data-p3d-host="1" style="position:relative;width:100%;height:100%;min-height:380px;overflow:hidden;border-radius:12px;">
        <canvas style="display:block;width:100%;height:100%;cursor:grab;touch-action:none;"></canvas>
        <div style="position:absolute;top:10px;right:10px;z-index:8;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:92%;">
          ${LIGHTS.map((l, idx) => `
            <button type="button" data-p3d-lidx="${idx}" style="border:1px solid rgba(246,216,166,0.35);border-radius:999px;padding:3px 8px;font-size:10.5px;font-weight:700;cursor:pointer;background:${idx === 0 ? '#f5ead8' : 'rgba(18,3,7,0.78)'};color:${idx === 0 ? '#2b050d' : '#f5ead8'};">${l.label}</button>
          `).join('')}
        </div>
        <div data-p3d-toast style="display:none;position:absolute;left:10px;right:10px;bottom:40px;z-index:8;background:rgba(16,3,7,0.92);border:1px solid rgba(246,216,166,0.35);color:#f6ead8;border-radius:12px;padding:6px 10px;align-items:center;justify-content:space-between;font-size:11px;">
          <span data-p3d-toast-msg>Took out 1 stem. Undo puts it back.</span>
          <button type="button" data-p3d-undo style="border:none;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:800;cursor:pointer;background:#f0b45a;color:#24040a;">Undo</button>
        </div>
        <div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;z-index:7;">
          <span style="background:rgba(18,3,7,0.78);color:#f5ead8;border:1px solid rgba(246,216,166,0.25);font-size:10.5px;padding:3px 9px;border-radius:999px;">Drag to turn · Hold for breeze · Tap stem</span>
          <span data-p3d-status style="background:rgba(18,3,7,0.82);color:#f0b45a;border:1px solid rgba(240,180,90,0.35);font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:999px;display:none;">Breeze</span>
        </div>
      </div>
    `;

    const host = container.querySelector('[data-p3d-host]');
    const canvas = host.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const menuBtns = [...host.querySelectorAll('[data-p3d-lidx]')];
    const toastEl = host.querySelector('[data-p3d-toast]');
    const toastMsg = host.querySelector('[data-p3d-toast-msg]');
    const undoBtn = host.querySelector('[data-p3d-undo]');
    const breezeBadge = host.querySelector('[data-p3d-status]');

    let w = 0, h = 0, dpr = 1;
    let stems = [], lastRemoved = null, toastTimer = null;
    let wrapId = opts.wrapId || 'cream-linen', noteText = opts.note || '';
    let lightIdx = 0;
    let yaw = 0.16, targetYaw = 0.16, pitch = -0.1, targetPitch = -0.1;
    let drag = false, lastX = 0, lastY = 0, moved = 0;
    let holdBreeze = false, holdTimer = null, breeze = 0;
    const imgCache = new Map();

    const pts = Array.from({ length: 30 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.0014, vy: 0.0012 + Math.random() * 0.0022, ph: Math.random() * 6.28
    }));

    function normalizeImgPath(raw) {
      if (!raw || typeof raw !== 'string') return '';
      const clean = raw.trim();
      if (!clean || clean.includes('-9.jpg') || clean.endsWith('/9.jpg') || clean === '9.jpg') return '';
      if (clean.startsWith('http') || clean.startsWith('data:') || clean.startsWith('./') || clean.startsWith('/')) {
        return clean;
      }
      return './images/' + clean.replace(/^\/+/, '');
    }

    function loadImg(url) {
      const norm = normalizeImgPath(url);
      if (!norm) return null;
      if (imgCache.has(norm)) return imgCache.get(norm);
      const im = new Image();
      const entry = { im, ready: false, failed: false };
      im.onload = () => { entry.ready = true; };
      im.onerror = () => { entry.failed = true; };
      im.src = norm;
      imgCache.set(norm, entry);
      return entry;
    }

    function resolveFlowerEntry(item, idx) {
      if (!item) return null;
      const base = item.flower || item.stem || item;

      if (typeof window.cutoutCache === 'object' && window.cutoutCache && base.key && window.cutoutCache[base.key]) {
        const cached = loadImg(window.cutoutCache[base.key]);
        if (cached && !cached.failed) return cached;
      }

      if (typeof window.getCutoutUrl === 'function') {
        try {
          window.getCutoutUrl(base, (readyUrl) => {
            if (readyUrl && stems[idx]) {
              const e = loadImg(readyUrl);
              if (e && !e.failed) stems[idx].imgEntry = e;
            }
          });
        } catch (_) {}
      }

      const candidates = [
        typeof base === 'string' ? base : '',
        base.img, base.image, base.src, base.photo, base.thumb,
        item.img, item.image, item.src
      ].filter(Boolean);

      if (Array.isArray(base.candidates)) {
        candidates.push(...base.candidates);
      }

      const label = String((base.names && (base.names.en || base.names.hy || base.names.ru)) || base.name || base.label || base.id || '').toLowerCase();
      if (label.includes('eucalyptus') && (label.includes('burgundy') || label.includes('red'))) {
        candidates.push('./images/eucalyptus-burgundy.jpg');
      } else if (label.includes('eucalyptus')) {
        candidates.push('./images/eucalyptus-green.jpg');
      } else if (label.includes('grass')) {
        candidates.push('./images/grass-green.jpg');
      } else if (label.includes('poppy')) {
        candidates.push('./images/cali-poppy.jpg');
      } else if (label.includes('lily')) {
        candidates.push('./images/white-lily.jpg');
      }

      for (const c of candidates) {
        const entry = loadImg(c);
        if (entry && !entry.failed) return entry;
      }
      return null;
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = container.getBoundingClientRect();
      w = Math.max(280, Math.round(rect.width || container.clientWidth || 440));
      h = Math.max(380, Math.round(rect.height || container.clientHeight || 420));
      host.style.width = w + 'px';
      host.style.height = h + 'px';
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layoutStems(list) {
      const n = list.length;
      return list.map((item, i) => {
        const t = (i + 0.5) / Math.max(n, 1);
        const rad = 20 + Math.sqrt(t) * 62;
        const ang = i * 2.39996323;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad * 0.8;
        const by = -74 - (1 - t) * 38;
        const imgEntry = resolveFlowerEntry(item, i);
        const prev = stems[i];
        return {
          raw: item,
          imgEntry,
          bx, by, bz,
          x: prev ? prev.x : bx * 0.25,
          y: prev ? prev.y : 35,
          z: prev ? prev.z : bz * 0.25,
          vx: 0, vy: 0, vz: 0,
          ph: prev ? prev.ph : Math.random() * 6.28,
          sx: 0, sy: 0, sr: 26, sz: 0
        };
      });
    }

    function syncLightUI() {
      menuBtns.forEach((b, idx) => {
        const active = idx === lightIdx;
        b.style.background = active ? '#f5ead8' : 'rgba(18,3,7,0.78)';
        b.style.color = active ? '#2b050d' : '#f5ead8';
      });
    }

    menuBtns.forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        lightIdx = Number(b.dataset.p3dLidx) || 0;
        syncLightUI();
      };
    });

    function showRemovedToast(raw) {
      const label = (raw?.names && (raw.names.en || raw.names.hy || raw.names.ru)) || raw?.name || raw?.label || 'stem';
      toastMsg.textContent = `Took out ${label}. Undo puts it back.`;
      toastEl.style.display = 'flex';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.style.display = 'none';
        lastRemoved = null;
      }, 4500);
    }

    undoBtn.onclick = () => {
      if (!lastRemoved) return;
      const nextRaw = [...stems.map(s => s.raw), lastRemoved];
      stems = layoutStems(nextRaw);
      lastRemoved = null;
      toastEl.style.display = 'none';
      if (typeof opts.onChange === 'function') opts.onChange(nextRaw);
    };

    canvas.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      drag = true;
      const r = canvas.getBoundingClientRect();
      lastX = e.clientX - r.left;
      lastY = e.clientY - r.top;
      moved = 0;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (moved < 8) {
          holdBreeze = true;
          breezeBadge.style.display = 'inline-block';
        }
      }, 200);
    });

    window.addEventListener('pointermove', e => {
      if (!drag) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const dx = x - lastX, dy = y - lastY;
      lastX = x; lastY = y;
      moved += Math.hypot(dx, dy);
      if (moved > 6) {
        holdBreeze = false;
        breezeBadge.style.display = 'none';
      }
      targetYaw += dx * 0.012;
      targetPitch = Math.max(-0.42, Math.min(0.42, targetPitch + dy * 0.006));
    });

    window.addEventListener('pointerup', e => {
      clearTimeout(holdTimer);
      breezeBadge.style.display = 'none';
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
            showRemovedToast(lastRemoved);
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
      const sc = 520 / (520 + rz + 180);
      return { sx: ox + rx * sc, sy: oy + ry * sc, sc, rz };
    }

    function drawSceneBg(ox, oy, t, L) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, L.top);
      g.addColorStop(1, L.bot);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      if (L.tint) {
        ctx.fillStyle = L.tint;
        ctx.fillRect(0, 0, w, h);
      }

      if (L.id === 'moon') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(w * 0.16, 48, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(235, 244, 255, 0.85)';
        ctx.fill();
        ctx.restore();
      }

      if (L.pt === 'fire') {
        pts.forEach(p => {
          p.x = (p.x + p.vx + Math.sin(t + p.ph) * 0.0008 + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
          const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.5 + p.ph));
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
          ctx.fillStyle = L.id === 'moon' ? `rgba(185,225,255,${a})` : `rgba(255,210,110,${a})`;
          ctx.fill();
        });
      } else if (L.pt === 'snow') {
        pts.forEach(p => {
          p.y += p.vy * 1.5;
          p.x = (p.x + Math.sin(t + p.ph) * 0.0014 + breeze * 0.005 + 1) % 1;
          if (p.y > 1) { p.y = -0.02; p.x = Math.random(); }
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.fill();
        });
      }

      if (noteText) {
        ctx.save();
        ctx.font = 'italic 600 15px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(248, 236, 216, 0.92)';
        ctx.fillText(`«${noteText}»`, ox, 38);
        ctx.restore();
      }
    }

    function drawWrapper(ox, oy, front) {
      const isVelvet = String(wrapId).includes('velvet') || String(wrapId).includes('burgundy');
      ctx.save();
      ctx.beginPath();
      if (!front) {
        ctx.moveTo(ox - 86, oy - 26); ctx.lineTo(ox + 86, oy - 26);
        ctx.lineTo(ox + 12, oy + 78); ctx.lineTo(ox - 12, oy + 78);
        ctx.closePath(); ctx.fillStyle = isVelvet ? '#4a0918' : '#dfd2be'; ctx.fill();
      } else {
        ctx.moveTo(ox - 78, oy - 10); ctx.lineTo(ox + 78, oy - 10);
        ctx.lineTo(ox + 10, oy + 80); ctx.lineTo(ox - 10, oy + 80);
        ctx.closePath(); ctx.fillStyle = isVelvet ? '#681024' : '#f5ede0'; ctx.fill();
        ctx.strokeStyle = isVelvet ? 'rgba(244,237,228,0.45)' : 'rgba(72,16,28,0.25)';
        ctx.lineWidth = 1.3; ctx.stroke();

        ctx.fillStyle = isVelvet ? '#efe5d6' : '#3b0812';
        ctx.beginPath(); ctx.moveTo(ox - 18, oy + 42); ctx.lineTo(ox, oy + 50); ctx.lineTo(ox - 14, oy + 64); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(ox + 18, oy + 42); ctx.lineTo(ox, oy + 50); ctx.lineTo(ox + 14, oy + 64); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(ox, oy + 50, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawFlower(s, ox, oy, t) {
      const top = proj(s.x, s.y, s.z, ox, oy);
      const bot = proj(s.x * 0.08, 60, s.z * 0.08, ox, oy);
      s.sx = top.sx; s.sy = top.sy; s.sr = 26 * top.sc; s.sz = top.rz;

      const wb = breeze * 25 * top.sc;
      const sw = Math.sin(t * 2.4 + s.ph) * (2.5 + breeze * 7) * top.sc;
      const fx = top.sx + wb + sw;
      const fy = top.sy;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bot.sx, bot.sy);
      ctx.quadraticCurveTo((bot.sx + top.sx) * 0.5 + wb * 0.5, (bot.sy + top.sy) * 0.5, fx, fy);
      ctx.strokeStyle = 'rgba(96, 145, 106, 0.9)';
      ctx.lineWidth = Math.max(2, 3.6 * top.sc);
      ctx.stroke();

      const size = 56 * top.sc;
      if (s.imgEntry && s.imgEntry.ready && !s.imgEntry.failed) {
        ctx.translate(fx, fy);
        ctx.rotate((wb + sw) * 0.016);
        ctx.drawImage(s.imgEntry.im, -size * 0.5, -size * 0.5, size, size);
      } else {
        const pal = ['#d92b3f', '#f2859e', '#f7a8b8', '#f4b41a', '#5c947b'];
        const col = pal[Math.abs(Math.floor(s.ph * 10)) % pal.length];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * size * 0.16, fy + Math.sin(a) * size * 0.16, size * 0.18, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(fx, fy, size * 0.13, 0, Math.PI * 2);
        ctx.fillStyle = '#fff1d6';
        ctx.fill();
      }
      ctx.restore();
    }

    function loop(now) {
      if (w < 280 || h < 380) resize();
      const t = now * 0.001;
      const L = LIGHTS[lightIdx] || LIGHTS[0];
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      breeze += ((holdBreeze ? 1 : 0) - breeze) * 0.12;

      stems.forEach(s => {
        s.vx = (s.vx + (s.bx - s.x) * 0.12) * 0.78;
        s.vy = (s.vy + (s.by - s.y) * 0.12) * 0.78;
        s.vz = (s.vz + (s.bz - s.z) * 0.12) * 0.78;
        s.x += s.vx; s.y += s.vy; s.z += s.vz;
      });

      const ox = w * 0.5, oy = h * 0.52;
      drawSceneBg(ox, oy, t, L);
      drawWrapper(ox, oy, false);

      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      [...stems]
        .sort((a, b) => (b.x * sy + b.z * cy) - (a.x * sy + a.z * cy))
        .forEach(st => drawFlower(st, ox, oy, t));

      drawWrapper(ox, oy, true);
      requestAnimationFrame(loop);
    }

    window.addEventListener('resize', resize);
    setTimeout(resize, 60);
    resize();
    if (Array.isArray(opts.items)) stems = layoutStems(opts.items);
    requestAnimationFrame(loop);

    return {
      setItems(nextItems) { resize(); stems = layoutStems(nextItems || []); },
      setWrap(id) { wrapId = id || 'cream-linen'; },
      setNote(txt) { noteText = txt || ''; },
      cycleLight() { lightIdx = (lightIdx + 1) % LIGHTS.length; syncLightUI(); },
      setView(v) {
        if (v === 'top') { targetPitch = -0.38; targetYaw = 0.15; }
        else if (v === 'front') { targetPitch = 0; targetYaw = 0; }
        else { targetPitch = -0.1; targetYaw += 0.45; }
      }
    };
  };
})();
