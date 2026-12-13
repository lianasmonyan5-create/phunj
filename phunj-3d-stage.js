(() => {
  const LIGHTS = [
    { id: 'studio', label: '☀️ Studio light', top: '#4b0816', bot: '#1b0208', tint: null, pt: 'none' },
    { id: 'golden', label: '🌅 Golden hour',   top: '#8a3e1c', bot: '#240810', tint: 'rgba(255,175,70,0.14)', pt: 'none' },
    { id: 'candle', label: '🕯️ Candlelight',   top: '#562114', bot: '#140509', tint: 'rgba(255,145,50,0.18)', pt: 'fire' },
    { id: 'moon',   label: '🌙 Moonlight',     top: '#10203e', bot: '#050914', tint: 'rgba(80,140,255,0.16)', pt: 'fire' },
    { id: 'snow',   label: '❄️ First snow',    top: '#28364e', bot: '#0e1420', tint: 'rgba(220,240,255,0.12)', pt: 'snow' }
  ];

  window.mountPhunj3D = function mountPhunj3D(container, opts = {}) {
    if (!container) return null;

    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    let host = container.querySelector('[data-p3d-host]');
    if (!host) {
      host = document.createElement('div');
      host.setAttribute('data-p3d-host', '1');
      container.appendChild(host);
    }
    host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;';

    host.innerHTML = `
      <canvas style="display:block;width:100%;height:100%;cursor:grab;touch-action:none;"></canvas>
      <div style="position:absolute;top:10px;right:10px;z-index:7;display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
        <button type="button" data-p3d-light-toggle style="border:1px solid rgba(246,216,166,0.45);border-radius:999px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;background:rgba(20,3,8,0.82);color:#f6ead8;backdrop-filter:blur(6px);">☀️ Studio light</button>
        <div data-p3d-light-menu style="display:none;flex-direction:column;gap:4px;background:rgba(20,3,8,0.92);border:1px solid rgba(246,216,166,0.35);border-radius:14px;padding:6px;min-width:142px;box-shadow:0 10px 24px rgba(0,0,0,0.4);">
          ${LIGHTS.map((l, idx) => `
            <button type="button" data-p3d-lidx="${idx}" style="text-align:left;border:none;border-radius:9px;padding:6px 9px;font-size:11px;font-weight:700;cursor:pointer;background:${idx === 0 ? '#f5ead8' : 'transparent'};color:${idx === 0 ? '#2b050d' : '#f5ead8'};">${l.label}</button>
          `).join('')}
        </div>
      </div>
      <div data-p3d-toast style="display:none;position:absolute;left:10px;right:10px;bottom:42px;z-index:7;background:rgba(16,3,7,0.92);border:1px solid rgba(246,216,166,0.35);color:#f6ead8;border-radius:12px;padding:7px 11px;align-items:center;justify-content:space-between;font-size:11px;">
        <span data-p3d-toast-msg>Removed 1 stem</span>
        <button type="button" data-p3d-undo style="border:none;border-radius:999px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;background:#f0b45a;color:#24040a;">Undo</button>
      </div>
      <div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;z-index:6;">
        <span style="background:rgba(18,3,7,0.78);color:#f5ead8;border:1px solid rgba(246,216,166,0.25);font-size:11px;padding:4px 9px;border-radius:999px;">Drag to turn · Press & hold for breeze · Tap stem</span>
        <span data-p3d-status style="background:rgba(18,3,7,0.78);color:#f0b45a;border:1px solid rgba(240,180,90,0.3);font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px;display:none;">Breeze</span>
      </div>
    `;

    const canvas = host.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const toggleBtn = host.querySelector('[data-p3d-light-toggle]');
    const menuEl = host.querySelector('[data-p3d-light-menu]');
    const menuBtns = [...host.querySelectorAll('[data-p3d-lidx]')];
    const toastEl = host.querySelector('[data-p3d-toast]');
    const toastMsg = host.querySelector('[data-p3d-toast-msg]');
    const undoBtn = host.querySelector('[data-p3d-undo]');
    const breezeBadge = host.querySelector('[data-p3d-status]');

    let w = 0, h = 0, dpr = 1;
    let stems = [], lastRemoved = null, toastTimer = null;
    let wrapId = opts.wrapId || 'cream-linen', noteText = opts.note || '';
    let lightIdx = 0, menuOpen = false;
    let yaw = 0.16, targetYaw = 0.16, pitch = -0.1, targetPitch = -0.1;
    let drag = false, lastX = 0, lastY = 0, moved = 0;
    let holdBreeze = false, holdTimer = null, breeze = 0;
    const imgCache = new Map();

    const pts = Array.from({ length: 34 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.0014, vy: 0.0012 + Math.random() * 0.0022, ph: Math.random() * 6.28
    }));

    function loadImg(url) {
      if (!url) return null;
      if (imgCache.has(url)) return imgCache.get(url);
      const im = new Image();
      im.src = url;
      const entry = { im, ready: false };
      im.onload = () => { entry.ready = true; };
      imgCache.set(url, entry);
      return entry;
    }

    function findDomImgSrc(item) {
      const imgs = [...document.querySelectorAll('img')].filter(el => !el.closest('[data-p3d-host]') && el.src);
      const label = String(item?.name || item?.label || item?.title || item?.id || '').toLowerCase();
      if (label) {
        const hit = imgs.find(el => (el.alt || '').toLowerCase().includes(label) || (el.src || '').toLowerCase().includes(label.replace(/\s+/g, '-')));
        if (hit) return hit.src;
      }
      const catalogImg = imgs.find(el => el.complete && el.naturalWidth > 20 && el.naturalHeight > 20 && !el.src.includes('data:image/svg'));
      return catalogImg ? catalogImg.src : '';
    }

    function resolveFlowerSrc(item) {
      if (!item) return '';
      const base = item.flower || item.stem || item;
      if (typeof base === 'string') return base;
      const direct = base.img || base.image || base.src || base.photo || base.thumb || item.img || item.image || item.src || '';
      if (direct) return direct;
      return findDomImgSrc(base);
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = host.getBoundingClientRect();
      w = Math.max(240, r.width || container.clientWidth || 360);
      h = Math.max(280, r.height || container.clientHeight || 380);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layoutStems(list) {
      const n = list.length;
      return list.map((item, i) => {
        const t = (i + 0.5) / Math.max(n, 1);
        const rad = 18 + Math.sqrt(t) * 58;
        const ang = i * 2.39996323;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad * 0.8;
        const by = -78 - (1 - t) * 38;
        const src = resolveFlowerSrc(item);
        const imgEntry = src ? loadImg(src) : null;
        const prev = stems[i];
        return {
          raw: item,
          imgEntry,
          bx, by, bz,
          x: prev ? prev.x : bx * 0.2,
          y: prev ? prev.y : 42,
          z: prev ? prev.z : bz * 0.2,
          vx: 0, vy: 0, vz: 0,
          ph: prev ? prev.ph : Math.random() * 6.28,
          sx: 0, sy: 0, sr: 25, sz: 0
        };
      });
    }

    function syncLightUI() {
      const L = LIGHTS[lightIdx] || LIGHTS[0];
      toggleBtn.textContent = L.label;
      menuBtns.forEach((b, idx) => {
        const active = idx === lightIdx;
        b.style.background = active ? '#f5ead8' : 'transparent';
        b.style.color = active ? '#2b050d' : '#f5ead8';
      });
    }

    toggleBtn.onclick = (e) => {
      e.stopPropagation();
      menuOpen = !menuOpen;
      menuEl.style.display = menuOpen ? 'flex' : 'none';
    };

    menuBtns.forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        lightIdx = Number(b.dataset.p3dLidx) || 0;
        menuOpen = false;
        menuEl.style.display = 'none';
        syncLightUI();
      };
    });

    document.addEventListener('click', () => {
      if (menuOpen) { menuOpen = false; menuEl.style.display = 'none'; }
    });

    function showRemovedToast(raw) {
      const label = raw?.name || raw?.label || raw?.flower?.name || 'stem';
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
        ctx.arc(w * 0.2, 58, 16, 0, Math.PI * 2);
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
        ctx.font = 'italic 600 16px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(248, 236, 216, 0.92)';
        ctx.fillText(`«${noteText}»`, ox, 44);
        ctx.restore();
      }
    }

    function drawWrapper(ox, oy, front) {
      const isVelvet = String(wrapId).includes('velvet') || String(wrapId).includes('burgundy');
      ctx.save();
      ctx.beginPath();
      if (!front) {
        ctx.moveTo(ox - 88, oy - 36); ctx.lineTo(ox + 88, oy - 36);
        ctx.lineTo(ox + 12, oy + 78); ctx.lineTo(ox - 12, oy + 78);
        ctx.closePath(); ctx.fillStyle = isVelvet ? '#4a0918' : '#dfd2be'; ctx.fill();
      } else {
        ctx.moveTo(ox - 78, oy - 18); ctx.lineTo(ox + 78, oy - 18);
        ctx.lineTo(ox + 10, oy + 80); ctx.lineTo(ox - 10, oy + 80);
        ctx.closePath(); ctx.fillStyle = isVelvet ? '#681024' : '#f5ede0'; ctx.fill();
        ctx.strokeStyle = isVelvet ? 'rgba(244,237,228,0.45)' : 'rgba(72,16,28,0.25)';
        ctx.lineWidth = 1.3; ctx.stroke();

        ctx.fillStyle = isVelvet ? '#efe5d6' : '#3b0812';
        ctx.beginPath(); ctx.moveTo(ox - 20, oy + 42); ctx.lineTo(ox, oy + 50); ctx.lineTo(ox - 15, oy + 64); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(ox + 20, oy + 42); ctx.lineTo(ox, oy + 50); ctx.lineTo(ox + 15, oy + 64); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(ox, oy + 50, 4.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawFlower(s, ox, oy, t) {
      const top = proj(s.x, s.y, s.z, ox, oy);
      const bot = proj(s.x * 0.08, 62, s.z * 0.08, ox, oy);
      s.sx = top.sx; s.sy = top.sy; s.sr = 25 * top.sc; s.sz = top.rz;

      const wb = breeze * 26 * top.sc;
      const sw = Math.sin(t * 2.4 + s.ph) * (2.6 + breeze * 8) * top.sc;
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
      if (s.imgEntry && s.imgEntry.ready) {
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

      const ox = w * 0.5, oy = h * 0.46;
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
    resize();
    if (Array.isArray(opts.items)) stems = layoutStems(opts.items);
    requestAnimationFrame(loop);

    return {
      setItems(nextItems) { stems = layoutStems(nextItems || []); },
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
