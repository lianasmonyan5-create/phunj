(() => {
  const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';

  const LIGHTS = [
    {
      id: 'studio', label: '☀️ Studio light', hint: '',
      top: '#4b0816', bot: '#1b0208', tint: null, pt: 'none',
      bgHex: 0x2b040d, ambHex: 0xfff3e6, ambInt: 1.0,
      dirHex: 0xfff5e4, dirInt: 1.5, dirPos: [3.2, 5.5, 4.2],
      rimHex: 0xffd29d, rimInt: 0.6
    },
    {
      id: 'golden', label: '🌅 Golden hour', hint: 'Warm golden light',
      top: '#8a3e1c', bot: '#240810', tint: 'rgba(255,175,70,0.14)', pt: 'none',
      bgHex: 0x4b1d12, ambHex: 0xffcf96, ambInt: 0.95,
      dirHex: 0xffa84c, dirInt: 1.85, dirPos: [-4.5, 3.8, 3.2],
      rimHex: 0xffdf9e, rimInt: 0.75
    },
    {
      id: 'candle', label: '🕯️ Candlelight', hint: 'Warm candlelight glow',
      top: '#562114', bot: '#140509', tint: 'rgba(255,145,50,0.18)', pt: 'fire',
      bgHex: 0x24090c, ambHex: 0xffb878, ambInt: 0.72,
      dirHex: 0xff9b42, dirInt: 1.4, dirPos: [2.0, 3.0, 3.8],
      rimHex: 0xffbe6b, rimInt: 0.65
    },
    {
      id: 'moon', label: '🌙 Moonlight', hint: 'Moonlight and fireflies',
      top: '#10203e', bot: '#050914', tint: 'rgba(80,140,255,0.16)', pt: 'fire',
      bgHex: 0x0b152b, ambHex: 0x8fb4eb, ambInt: 0.68,
      dirHex: 0xb7d5ff, dirInt: 1.3, dirPos: [3.8, 5.2, 2.5],
      rimHex: 0x7cb4ff, rimInt: 0.75
    },
    {
      id: 'snow', label: '❄️ First snow', hint: 'First snow of the winter',
      top: '#28364e', bot: '#0e1420', tint: 'rgba(220,240,255,0.12)', pt: 'snow',
      bgHex: 0x182234, ambHex: 0xdbe9ff, ambInt: 1.0,
      dirHex: 0xeef6ff, dirInt: 1.45, dirPos: [-2.6, 5.4, 3.6],
      rimHex: 0xcbe3ff, rimInt: 0.65
    }
  ];

  let threePromise = null;
  function ensureThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threePromise) return threePromise;
    threePromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = THREE_CDN;
      s.async = true;
      s.onload = () => resolve(window.THREE || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return threePromise;
  }

  function buildUrlList(item) {
    const out = [];
    const pushVal = (v) => {
      if (!v || typeof v !== 'string') return;
      const c = v.trim();
      if (!c) return;
      if (!out.includes(c)) out.push(c);
      if (!c.startsWith('http') && !c.startsWith('/') && !c.startsWith('./') && !c.startsWith('images/')) {
        const imgP = 'images/' + c;
        if (!out.includes(imgP)) out.push(imgP);
      }
    };
    if (!item) return out;
    const base = item.flower || item.stem || item;
    pushVal(item._resolvedSrc);
    if (typeof window.cutoutCache === 'object' && window.cutoutCache) {
      if (base.key && window.cutoutCache[base.key]) pushVal(window.cutoutCache[base.key]);
      if (base.names && base.names.en && window.cutoutCache[base.names.en]) pushVal(window.cutoutCache[base.names.en]);
    }
    if (Array.isArray(base.candidates)) base.candidates.forEach(pushVal);
    if (typeof base === 'string') pushVal(base);
    [base.img, base.image, base.src, base.photo, base.thumb, item.img, item.image, item.src].forEach(pushVal);
    return out;
  }

  // Մաքրում է սպիտակ/շատ բաց քառակուսի ֆոնը եզրերից (flood-fill + bright threshold)
  function stripWhiteBackground(img) {
    const c = document.createElement('canvas');
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.width || 256, img.height || 256));
    c.width = Math.max(32, Math.round((img.width || 256) * scale));
    c.height = Math.max(32, Math.round((img.height || 256) * scale));
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);

    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    const w = c.width, h = c.height;

    const isNearWhite = (idx) => {
      const r = d[idx], g = d[idx + 1], b = d[idx + 2], a = d[idx + 3];
      if (a < 15) return true;
      return r > 232 && g > 232 && b > 228;
    };

    const visited = new Uint8Array(w * h);
    const queue = [];

    for (let x = 0; x < w; x++) {
      queue.push(x, (h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      queue.push(y * w, y * w + (w - 1));
    }

    let head = 0;
    while (head < queue.length) {
      const p = queue[head++];
      if (p < 0 || p >= w * h || visited[p]) continue;
      visited[p] = 1;
      const idx = p * 4;
      if (isNearWhite(idx)) {
        d[idx + 3] = 0;
        const x = p % w, y = (p - x) / w;
        if (x > 0) queue.push(p - 1);
        if (x < w - 1) queue.push(p + 1);
        if (y > 0) queue.push(p - w);
        if (y < h - 1) queue.push(p + w);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  function makePaperTexture(THREE, isVelvet) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isVelvet ? '#5c0d1f' : '#efe3cf';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const alpha = 0.03 + Math.random() * 0.05;
      ctx.fillStyle = isVelvet
        ? (Math.random() > 0.5 ? `rgba(255,210,180,${alpha})` : `rgba(18,2,6,${alpha * 1.4})`)
        : (Math.random() > 0.5 ? `rgba(255,255,255,${alpha * 1.6})` : `rgba(88,58,28,${alpha})`);
      ctx.fillRect(x, y, 2, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  function makeFallbackFlowerTexture(THREE, seed) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const pals = [
      ['#c91e37', '#f06277', '#ffd6dc'],
      ['#e57399', '#f7a8c2', '#fff0f5'],
      ['#d98218', '#f5b041', '#fff4d6'],
      ['#7c2d4a', '#b85075', '#f7dce5']
    ];
    const pal = pals[Math.abs(Math.floor(seed)) % pals.length];
    const cx = 128, cy = 124;

    for (let ring = 0; ring < 2; ring++) {
      const petals = ring === 0 ? 8 : 6;
      const rad = ring === 0 ? 36 : 20;
      const pSize = ring === 0 ? 24 : 16;
      for (let i = 0; i < petals; i++) {
        const ang = (i / petals) * Math.PI * 2 + ring * 0.4;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
        ctx.rotate(ang);
        ctx.fillStyle = pal[ring];
        ctx.beginPath();
        ctx.ellipse(0, 0, pSize, pSize * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.fillStyle = pal[2];
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();

    return new THREE.CanvasTexture(c);
  }

  window.mountPhunj3D = function mountPhunj3D(container, opts = {}) {
    if (!container) return null;

    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.style.transform = 'none';

    container.innerHTML = `
      <div data-p3d-host="1" style="position:relative;width:100%;height:100%;min-height:400px;overflow:hidden;border-radius:14px;background:#24040b;">
        <div data-p3d-gl style="position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none;"></div>
        <canvas data-p3d-2d style="display:none;position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none;"></canvas>
        <div style="position:absolute;top:10px;right:10px;z-index:8;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:92%;">
          ${LIGHTS.map((l, idx) => `
            <button type="button" data-p3d-lidx="${idx}" style="border:1px solid rgba(246,216,166,0.35);border-radius:999px;padding:3px 8px;font-size:10.5px;font-weight:700;cursor:pointer;background:${idx === 0 ? '#f5ead8' : 'rgba(18,3,7,0.78)'};color:${idx === 0 ? '#2b050d' : '#f5ead8'};">${l.label}</button>
          `).join('')}
          <button type="button" data-p3d-topview style="border:1px solid rgba(240,180,90,0.5);border-radius:999px;padding:3px 9px;font-size:10.5px;font-weight:700;cursor:pointer;background:rgba(18,3,7,0.86);color:#f0b45a;">⬆️ Top view</button>
        </div>
        <div data-p3d-mode-hint style="display:none;position:absolute;left:50%;bottom:74px;transform:translateX(-50%);z-index:8;background:rgba(16,3,7,0.86);border:1px solid rgba(246,216,166,0.3);color:#f6ead8;border-radius:999px;padding:4px 12px;font-size:11px;white-space:nowrap;pointer-events:none;"></div>
        <div data-p3d-toast style="display:none;position:absolute;left:10px;right:10px;bottom:42px;z-index:8;background:rgba(16,3,7,0.92);border:1px solid rgba(246,216,166,0.35);color:#f6ead8;border-radius:12px;padding:6px 10px;align-items:center;justify-content:space-between;font-size:11px;">
          <span data-p3d-toast-msg>Took out 1 stem. Undo puts it back.</span>
          <button type="button" data-p3d-undo style="border:none;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:800;cursor:pointer;background:#f0b45a;color:#24040a;">Undo</button>
        </div>
        <div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;z-index:7;">
          <span style="pointer-events:none;background:rgba(18,3,7,0.78);color:#f5ead8;border:1px solid rgba(246,216,166,0.25);font-size:10.5px;padding:3px 9px;border-radius:999px;">Drag to turn · Hold for breeze · Tap stem</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <span data-p3d-status style="pointer-events:none;background:rgba(18,3,7,0.82);color:#f0b45a;border:1px solid rgba(240,180,90,0.35);font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:999px;display:none;">Breeze</span>
            <button type="button" data-p3d-clear style="border:1px solid rgba(246,216,166,0.35);border-radius:999px;padding:3px 10px;font-size:10.5px;font-weight:700;cursor:pointer;background:rgba(18,3,7,0.84);color:#f5ead8;">Clear</button>
          </div>
        </div>
      </div>
    `;

    const host = container.querySelector('[data-p3d-host]');
    const glMount = host.querySelector('[data-p3d-gl]');
    const canvas2d = host.querySelector('[data-p3d-2d]');
    const ctx2d = canvas2d.getContext('2d');
    const menuBtns = [...host.querySelectorAll('[data-p3d-lidx]')];
    const topViewBtn = host.querySelector('[data-p3d-topview]');
    const modeHintEl = host.querySelector('[data-p3d-mode-hint]');
    const toastEl = host.querySelector('[data-p3d-toast]');
    const toastMsg = host.querySelector('[data-p3d-toast-msg]');
    const undoBtn = host.querySelector('[data-p3d-undo]');
    const clearBtn = host.querySelector('[data-p3d-clear]');
    const breezeBadge = host.querySelector('[data-p3d-status]');

    let rawItems = Array.isArray(opts.items) ? [...opts.items] : [];
    let lastRemoved = null, toastTimer = null, hintTimer = null;
    let wrapId = opts.wrapId || 'cream-linen', noteText = opts.note || '';
    let lightIdx = 0;
    let yaw = 0.22, targetYaw = 0.22, pitch = 0.16, targetPitch = 0.16;
    let drag = false, lastX = 0, lastY = 0, moved = 0;
    let holdBreeze = false, holdTimer = null, breeze = 0;

    let THREE = null, renderer = null, scene = null, camera = null;
    let bouquetGroup = null, wrapperGroup = null, stemsGroup = null, particleSystem = null, moonMesh = null;
    let paperTexCream = null, paperTexVelvet = null;
    let ambLight = null, dirLight = null, rimLight = null, warmPointLight = null;
    let useWebGL = false, destroyed = false;
    const texCache = new Map();

    let w = 440, h = 420, dpr = 1;
    const img2dCache = new Map();
    const pts2d = Array.from({ length: 34 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.0014, vy: 0.0012 + Math.random() * 0.0022, ph: Math.random() * 6.28
    }));

    function getSize() {
      const rect = container.getBoundingClientRect();
      return {
        cw: Math.max(280, Math.round(rect.width || container.clientWidth || 440)),
        ch: Math.max(380, Math.round(rect.height || container.clientHeight || 420))
      };
    }

    function showModeHint(txt) {
      if (!txt) { modeHintEl.style.display = 'none'; return; }
      modeHintEl.textContent = txt;
      modeHintEl.style.display = 'block';
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { modeHintEl.style.display = 'none'; }, 2400);
    }

    function syncLightUI() {
      menuBtns.forEach((b, idx) => {
        const active = idx === lightIdx;
        b.style.background = active ? '#f5ead8' : 'rgba(18,3,7,0.78)';
        b.style.color = active ? '#2b050d' : '#f5ead8';
      });
      const L = LIGHTS[lightIdx] || LIGHTS[0];
      showModeHint(L.hint);
      if (useWebGL && scene) {
        scene.background = new THREE.Color(L.bgHex);
        scene.fog = new THREE.FogExp2(L.bgHex, 0.032);
        if (ambLight) { ambLight.color.setHex(L.ambHex); ambLight.intensity = L.ambInt; }
        if (dirLight) {
          dirLight.color.setHex(L.dirHex);
          dirLight.intensity = L.dirInt;
          dirLight.position.set(...L.dirPos);
        }
        if (rimLight) { rimLight.color.setHex(L.rimHex); rimLight.intensity = L.rimInt; }
        if (warmPointLight) {
          warmPointLight.intensity = L.id === 'candle' ? 2.4 : (L.id === 'golden' ? 1.2 : 0.35);
          warmPointLight.color.setHex(L.id === 'moon' ? 0x7ab8ff : 0xffaa44);
        }
        if (moonMesh) moonMesh.visible = L.id === 'moon';
        rebuildParticlesGL(L.pt);
      }
    }

    menuBtns.forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        lightIdx = Number(b.dataset.p3dLidx) || 0;
        syncLightUI();
      };
    });

    topViewBtn.onclick = (e) => {
      e.stopPropagation();
      const isTop = Math.abs(targetPitch - 0.85) < 0.1;
      targetPitch = isTop ? 0.16 : 0.85;
      targetYaw += 0.25;
      showModeHint(isTop ? 'Front-3D view' : 'Top view into bouquet');
    };

    function showRemovedToast(raw) {
      const label = (raw?.names && (raw.names.en || raw.names.hy || raw.names.ru)) || raw?.name || raw?.label || 'stem';
      toastMsg.textContent = `Took out ${label}. Undo puts it back.`;
      toastEl.style.display = 'flex';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.style.display = 'none'; lastRemoved = null; }, 4500);
    }

    function commitItems(nextList, removedItem = null) {
      rawItems = nextList;
      if (removedItem) lastRemoved = removedItem;
      if (useWebGL) rebuildStemsGL();
      if (typeof opts.onChange === 'function') opts.onChange(nextList);
    }

    undoBtn.onclick = (e) => {
      e.stopPropagation();
      if (!lastRemoved) return;
      const restored = lastRemoved;
      lastRemoved = null;
      toastEl.style.display = 'none';
      commitItems([...rawItems, restored]);
    };

    clearBtn.onclick = (e) => {
      e.stopPropagation();
      if (!rawItems.length) return;
      const last = rawItems[rawItems.length - 1];
      toastEl.style.display = 'none';
      commitItems([], last);
    };

    function loadFlowerTextureGL(item, onLoaded) {
      const urls = buildUrlList(item);
      const cacheKey = urls[0] || item?.key || String(Math.random());
      if (texCache.has(cacheKey)) {
        const cached = texCache.get(cacheKey);
        if (cached.tex) return cached.tex;
      }

      const fallbackTex = makeFallbackFlowerTexture(THREE, (item?.uid || 1) * 1.73);
      const entry = { tex: fallbackTex };
      texCache.set(cacheKey, entry);

      if (typeof window.getCutoutUrl === 'function') {
        try {
          window.getCutoutUrl(item, (readyUrl) => {
            if (readyUrl && !urls.includes(readyUrl)) urls.unshift(readyUrl);
            tryUrls(0);
          });
        } catch (_) {}
      }

      const loader = new THREE.ImageLoader();
      loader.setCrossOrigin('anonymous');

      function tryUrls(idx) {
        if (idx >= urls.length) return;
        loader.load(
          urls[idx],
          (loadedImg) => {
            try {
              const cleanedCanvas = stripWhiteBackground(loadedImg);
              const cleanedTex = new THREE.CanvasTexture(cleanedCanvas);
              cleanedTex.colorSpace = THREE.SRGBColorSpace || cleanedTex.colorSpace;
              cleanedTex.needsUpdate = true;
              entry.tex = cleanedTex;
              if (typeof onLoaded === 'function') onLoaded(cleanedTex);
            } catch (_) {
              const rawTex = new THREE.Texture(loadedImg);
              rawTex.colorSpace = THREE.SRGBColorSpace || rawTex.colorSpace;
              rawTex.needsUpdate = true;
              entry.tex = rawTex;
              if (typeof onLoaded === 'function') onLoaded(rawTex);
            }
          },
          undefined,
          () => tryUrls(idx + 1)
        );
      }
      tryUrls(0);
      return fallbackTex;
    }

    function rebuildWrapperGL() {
      if (!THREE || !wrapperGroup) return;
      while (wrapperGroup.children.length) {
        const child = wrapperGroup.children[0];
        wrapperGroup.remove(child);
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      }

      const wid = String(wrapId || 'cream-linen');
      if (wid === 'no-wrap') {
        const tieGeo = new THREE.TorusGeometry(0.24, 0.04, 12, 24);
        tieGeo.rotateX(Math.PI / 2);
        const tieMat = new THREE.MeshStandardMaterial({ color: 0x6b1024, roughness: 0.45 });
        const tieMesh = new THREE.Mesh(tieGeo, tieMat);
        tieMesh.position.set(0, -0.82, 0);
        wrapperGroup.add(tieMesh);
        return;
      }

      const isDouble = wid.includes('double');
      const isTranslucent = wid.includes('translucent');
      const isHalf = wid.includes('half');
      const paperTex = isDouble ? paperTexVelvet : paperTexCream;

      let outerCol = 0xf5ecd9;
      let innerCol = 0xd6c3a5;
      let opacity = 1;
      let topRadius = 1.48;

      if (isDouble) {
        outerCol = 0x6b1024;
        innerCol = 0xf5ecd9;
      } else if (isTranslucent) {
        outerCol = 0xe8eef5;
        innerCol = 0xc8d4e3;
        opacity = 0.52;
      } else if (isHalf) {
        outerCol = 0xeadbc4;
        innerCol = 0xc7b090;
        topRadius = 1.32;
      }

      const outerGeo = new THREE.CylinderGeometry(topRadius, 0.22, 1.75, 44, 14, true);
      const pos = outerGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const normY = (y + 0.875) / 1.75;
        const pleats = Math.sin(Math.atan2(z, x) * 5) * 0.065 * normY;
        const flare = 1 + normY * 0.16;
        pos.setX(i, x * flare + pleats);
        pos.setZ(i, z * flare + pleats * 0.7);
      }
      outerGeo.computeVertexNormals();

      const outerMat = new THREE.MeshStandardMaterial({
        color: outerCol,
        map: paperTex,
        roughness: isDouble ? 0.86 : 0.65,
        metalness: 0.04,
        transparent: opacity < 1,
        opacity,
        side: THREE.DoubleSide
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.position.set(0, -0.52, 0);
      outerMesh.castShadow = true;
      outerMesh.receiveShadow = true;
      wrapperGroup.add(outerMesh);

      const innerGeo = new THREE.CylinderGeometry(1.18, 0.32, 0.92, 36, 8, true);
      const innerMat = new THREE.MeshStandardMaterial({
        color: innerCol,
        map: paperTex,
        roughness: 0.78,
        transparent: opacity < 1,
        opacity: Math.min(1, opacity + 0.1),
        side: THREE.DoubleSide
      });
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.position.set(0, -0.45, 0.02);
      wrapperGroup.add(innerMesh);

      const ribbonGeo = new THREE.TorusGeometry(0.36, 0.055, 14, 28);
      ribbonGeo.rotateX(Math.PI / 2);
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: isDouble ? 0xf3e6d2 : 0x3b0712,
        roughness: 0.35,
        metalness: 0.12
      });
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.position.set(0, -0.82, 0);
      ribbonMesh.castShadow = true;
      wrapperGroup.add(ribbonMesh);
    }
    function rebuildStemsGL() {
      if (!THREE || !stemsGroup) return;
      while (stemsGroup.children.length) {
        const ch = stemsGroup.children[0];
        stemsGroup.remove(ch);
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      }

      const n = rawItems.length;
      if (!n) return;

      const tieY = -0.82;

      rawItems.forEach((item, idx) => {
        const t = (idx + 0.5) / Math.max(n, 1);
        const angle = idx * 2.39996323;
        const spreadRad = 0.14 + Math.sqrt(t) * 0.72;
        const headX = Math.cos(angle) * spreadRad;
        const headZ = Math.sin(angle) * spreadRad * 0.78;
        const headY = 0.92 - Math.sqrt(t) * 0.34;

        const stemPivot = new THREE.Group();
        stemPivot.position.set(0, tieY, 0);
        stemPivot.userData = {
          stemIndex: idx,
          targetRotZ: -headX * 0.2,
          targetRotX: headZ * 0.2,
          phase: idx * 0.9 + Math.random() * 1.5,
          pop: 0.25
        };

        const localHeadY = headY - tieY;
        const midX = headX * 0.42;
        const midY = localHeadY * 0.52;
        const midZ = headZ * 0.42;

        const stemCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(midX, midY, midZ),
          new THREE.Vector3(headX, localHeadY, headZ)
        ]);
        const tubeGeo = new THREE.TubeGeometry(stemCurve, 12, 0.02, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0x4f8c5a,
          roughness: 0.62,
          metalness: 0.02
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        tubeMesh.castShadow = true;
        stemPivot.add(tubeMesh);

        const planeGeo = new THREE.PlaneGeometry(1.38, 1.38);
        const initialTex = makeFallbackFlowerTexture(THREE, (item?.uid || idx + 1) * 1.73);
        const flowerMat = new THREE.MeshStandardMaterial({
          map: initialTex,
          transparent: true,
          alphaTest: 0.04,
          roughness: 0.48,
          side: THREE.DoubleSide
        });
        const flowerMesh = new THREE.Mesh(planeGeo, flowerMat);
        flowerMesh.position.set(headX, localHeadY + 0.34, headZ + 0.06);
        flowerMesh.rotation.y = Math.atan2(headX, Math.max(0.2, headZ + 1.2)) * 0.25;
        flowerMesh.rotation.x = -0.12;
        flowerMesh.castShadow = true;
        flowerMesh.receiveShadow = true;
        flowerMesh.renderOrder = 5;
        flowerMesh.userData.stemIndex = idx;

        loadFlowerTextureGL(item, (readyTex) => {
          if (!destroyed && flowerMat && readyTex) {
            flowerMat.map = readyTex;
            flowerMat.needsUpdate = true;
          }
        });
        stemPivot.add(flowerMesh);
        stemsGroup.add(stemPivot);
      });
    }
    function rebuildParticlesGL(ptType) {
      if (!THREE || !scene) return;
      if (particleSystem) {
        scene.remove(particleSystem);
        particleSystem.geometry.dispose();
        particleSystem.material.dispose();
        particleSystem = null;
      }
      if (ptType === 'none') return;

      const count = ptType === 'snow' ? 140 : 48;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 8;
        positions[i * 3 + 1] = (Math.random() - 0.3) * 6.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 6;
        phases[i] = Math.random() * Math.PI * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

      const mat = new THREE.PointsMaterial({
        color: ptType === 'snow' ? 0xf4f9ff : (lightIdx === 3 ? 0xa8d4ff : 0xffcf66),
        size: ptType === 'snow' ? 0.085 : 0.07,
        transparent: true,
        opacity: ptType === 'snow' ? 0.85 : 0.78
      });
      particleSystem = new THREE.Points(geo, mat);
      particleSystem.userData = { ptType };
      scene.add(particleSystem);
    }

    function handleStemTapGL(clientX, clientY) {
      if (!useWebGL || !renderer || !camera || !stemsGroup || opts.allowRemove === false) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, camera);
      const hits = rc.intersectObjects(stemsGroup.children, true);
      for (const h of hits) {
        const idx = h.object?.userData?.stemIndex;
        if (typeof idx === 'number' && rawItems[idx]) {
          const removed = rawItems[idx];
          const next = rawItems.filter((_, k) => k !== idx);
          commitItems(next, removed);
          showRemovedToast(removed);
          break;
        }
      }
    }

    function resizeAll() {
      const sz = getSize();
      w = sz.cw;
      h = sz.ch;
      host.style.width = w + 'px';
      host.style.height = h + 'px';

      if (useWebGL && renderer && camera) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
      } else {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas2d.style.width = w + 'px';
        canvas2d.style.height = h + 'px';
        canvas2d.width = Math.floor(w * dpr);
        canvas2d.height = Math.floor(h * dpr);
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    function getImg2d(item) {
      const urls = buildUrlList(item);
      for (const u of urls) {
        if (img2dCache.has(u)) {
          const e = img2dCache.get(u);
          if (!e.failed) return e;
        } else {
          const im = new Image();
          const e = { im, ready: false, failed: false };
          im.onload = () => { e.ready = true; };
          im.onerror = () => { e.failed = true; };
          im.src = u;
          img2dCache.set(u, e);
          return e;
        }
      }
      return null;
    }

    function render2DFallback(now) {
      const t = now * 0.001;
      const L = LIGHTS[lightIdx] || LIGHTS[0];
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      breeze += ((holdBreeze ? 1 : 0) - breeze) * 0.12;

      const ox = w * 0.5, oy = h * 0.54;
      const g = ctx2d.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, L.top); g.addColorStop(1, L.bot);
      ctx2d.fillStyle = g; ctx2d.fillRect(0, 0, w, h);
      if (L.tint) { ctx2d.fillStyle = L.tint; ctx2d.fillRect(0, 0, w, h); }

      if (L.pt === 'fire' || L.pt === 'snow') {
        pts2d.forEach(p => {
          p.y = (p.y + p.vy + 1) % 1;
          p.x = (p.x + Math.sin(t + p.ph) * 0.0012 + breeze * 0.004 + 1) % 1;
          ctx2d.beginPath(); ctx2d.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
          ctx2d.fillStyle = L.pt === 'snow' ? 'rgba(255,255,255,0.85)' : 'rgba(255,215,120,0.8)';
          ctx2d.fill();
        });
      }

      const tieX = ox + Math.sin(yaw) * 14;
      const tieY = oy + 52;
      rawItems.forEach((item, idx) => {
        const ang = idx * 2.39996 + yaw;
        const rad = 18 + (idx % 4) * 15;
        const fx = ox + Math.cos(ang) * rad + breeze * 18 + Math.sin(t * 2.2 + idx) * 2.5;
        const fy = oy - 38 - (idx % 3) * 14 + Math.cos(t * 1.8 + idx) * 1.5;

        ctx2d.strokeStyle = '#528c5c';
        ctx2d.lineWidth = 2.5;
        ctx2d.beginPath();
        ctx2d.moveTo(tieX, tieY);
        ctx2d.quadraticCurveTo((tieX + fx) * 0.5, (tieY + fy) * 0.5, fx, fy + 10);
        ctx2d.stroke();

        const entry = getImg2d(item);
        if (entry && entry.ready && !entry.failed) {
          ctx2d.drawImage(entry.im, fx - 40, fy - 40, 80, 80);
        }
      });

      const isVelvet = String(wrapId).includes('velvet') || String(wrapId).includes('burgundy');
      ctx2d.fillStyle = isVelvet ? '#5e0d1f' : '#efe3cf';
      ctx2d.beginPath();
      ctx2d.moveTo(ox - 98, oy - 12);
      ctx2d.lineTo(ox + 98, oy - 12);
      ctx2d.lineTo(tieX + 14, tieY + 38);
      ctx2d.lineTo(tieX - 14, tieY + 38);
      ctx2d.closePath(); ctx2d.fill();

      if (!destroyed) requestAnimationFrame(render2DFallback);
    }

    function animateGL(now) {
      if (destroyed) return;
      requestAnimationFrame(animateGL);

      const t = now * 0.001;
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      breeze += ((holdBreeze ? 1 : 0) - breeze) * 0.12;

      if (bouquetGroup) {
        bouquetGroup.rotation.y = yaw;
        bouquetGroup.rotation.x = pitch;
      }

      if (warmPointLight && lightIdx === 2) {
        warmPointLight.intensity = 2.1 + Math.sin(t * 7.5) * 0.35;
      }

      if (stemsGroup) {
        stemsGroup.children.forEach((pivot) => {
          const ud = pivot.userData || {};
          ud.pop = Math.min(1, (ud.pop || 0.2) + 0.07);
          const sScale = 0.72 + ud.pop * 0.28;
          pivot.scale.setScalar(sScale);

          const swayZ = Math.sin(t * 2.1 + (ud.phase || 0)) * (0.02 + breeze * 0.12);
          const swayX = Math.cos(t * 1.7 + (ud.phase || 0)) * (0.012 + breeze * 0.08);
          pivot.rotation.z = (ud.targetRotZ || 0) + swayZ - breeze * 0.14;
          pivot.rotation.x = (ud.targetRotX || 0) + swayX;
        });
      }

      if (particleSystem) {
        const posAttr = particleSystem.geometry.attributes.position;
        const phaseAttr = particleSystem.geometry.attributes.aPhase;
        const isSnow = particleSystem.userData.ptType === 'snow';
        for (let i = 0; i < posAttr.count; i++) {
          const ph = phaseAttr.getX(i);
          let x = posAttr.getX(i);
          let y = posAttr.getY(i);
          let z = posAttr.getZ(i);
          if (isSnow) {
            y -= 0.016;
            x += Math.sin(t * 1.4 + ph) * 0.006 + breeze * 0.025;
            if (y < -2.6) { y = 3.2; x = (Math.random() - 0.5) * 8; }
          } else {
            x += Math.sin(t * 1.1 + ph) * 0.005;
            y += Math.cos(t * 1.3 + ph) * 0.004;
            z += Math.sin(t * 0.9 + ph) * 0.005;
          }
          posAttr.setXYZ(i, x, y, z);
        }
        posAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    function bindPointerEvents(targetEl) {
      targetEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        drag = true;
        const r = targetEl.getBoundingClientRect();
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

      window.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const r = targetEl.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        const dx = x - lastX, dy = y - lastY;
        lastX = x; lastY = y;
        moved += Math.hypot(dx, dy);
        if (moved > 6) {
          holdBreeze = false;
          breezeBadge.style.display = 'none';
        }
        targetYaw += dx * 0.012;
        targetPitch = Math.max(-0.35, Math.min(0.95, targetPitch + dy * 0.007));
      });

      window.addEventListener('pointerup', (e) => {
        clearTimeout(holdTimer);
        breezeBadge.style.display = 'none';
        const isTap = drag && moved < 7 && !holdBreeze;
        drag = false;
        holdBreeze = false;
        if (isTap && useWebGL) {
          handleStemTapGL(e.clientX, e.clientY);
        }
      });
    }

    ensureThree().then((T) => {
      if (destroyed) return;
      const sz = getSize();
      w = sz.cw;
      h = sz.ch;

      if (T && T.WebGLRenderer) {
        try {
          THREE = T;
          scene = new THREE.Scene();
          scene.background = new THREE.Color(LIGHTS[0].bgHex);
          scene.fog = new THREE.FogExp2(LIGHTS[0].bgHex, 0.032);

          camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 60);
          camera.position.set(0, 0.55, 5.5);
          camera.lookAt(0, -0.1, 0);

          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          renderer.setSize(w, h, false);
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

          glMount.innerHTML = '';
          glMount.appendChild(renderer.domElement);
          useWebGL = true;

          ambLight = new THREE.AmbientLight(0xfff3e6, 1.0);
          scene.add(ambLight);

          dirLight = new THREE.DirectionalLight(0xfff5e4, 1.5);
          dirLight.position.set(3.2, 5.5, 4.2);
          dirLight.castShadow = true;
          dirLight.shadow.mapSize.set(1024, 1024);
          scene.add(dirLight);

          rimLight = new THREE.DirectionalLight(0xffd29d, 0.6);
          rimLight.position.set(-3.5, 2.5, -3.2);
          scene.add(rimLight);

          warmPointLight = new THREE.PointLight(0xffaa44, 0.4, 9);
          warmPointLight.position.set(0.8, 0.8, 2.2);
          scene.add(warmPointLight);

          const moonGeo = new THREE.SphereGeometry(0.32, 20, 20);
          const moonMat = new THREE.MeshBasicMaterial({ color: 0xeaf3ff });
          moonMesh = new THREE.Mesh(moonGeo, moonMat);
          moonMesh.position.set(2.2, 2.3, -2.5);
          moonMesh.visible = false;
          scene.add(moonMesh);

          paperTexCream = makePaperTexture(THREE, false);
          paperTexVelvet = makePaperTexture(THREE, true);

          bouquetGroup = new THREE.Group();
          wrapperGroup = new THREE.Group();
          stemsGroup = new THREE.Group();
          bouquetGroup.add(wrapperGroup);
          bouquetGroup.add(stemsGroup);
          scene.add(bouquetGroup);

          rebuildWrapperGL();
          rebuildStemsGL();
          syncLightUI();
          resizeAll();
          bindPointerEvents(glMount);
          requestAnimationFrame(animateGL);
          return;
        } catch (_) {
          useWebGL = false;
        }
      }

      glMount.style.display = 'none';
      canvas2d.style.display = 'block';
      resizeAll();
      bindPointerEvents(canvas2d);
      requestAnimationFrame(render2DFallback);
    });

    window.addEventListener('resize', resizeAll);
    setTimeout(resizeAll, 80);

    return {
      setItems(nextItems) {
        rawItems = Array.isArray(nextItems) ? [...nextItems] : [];
        if (useWebGL) rebuildStemsGL();
      },
      setWrap(id) {
        wrapId = id || 'cream-linen';
        if (useWebGL) rebuildWrapperGL();
      },
      setNote(txt) {
        noteText = txt || '';
      },
      cycleLight() {
        lightIdx = (lightIdx + 1) % LIGHTS.length;
        syncLightUI();
      },
      setView(v) {
        if (v === 'top') { targetPitch = 0.85; targetYaw += 0.25; }
        else if (v === 'front') { targetPitch = 0.06; targetYaw = 0; }
        else { targetPitch = 0.16; targetYaw += 0.55; }
      },
      destroy() {
        destroyed = true;
        window.removeEventListener('resize', resizeAll);
        if (renderer && renderer.dispose) renderer.dispose();
      }
    };
  };
})();
