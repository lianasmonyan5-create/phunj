export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS') {
      return corsResponse(new Response(null, { status: 204 }));
    }

    try {

      if (request.method === 'POST' && pathname === '/api/ai-preview') {
        const body = await request.json().catch(() => ({}));
        const occasion = String(body.occasion || 'romance');
        const recipient = String(body.recipient || 'young');
        const scene = String(body.scene || 'wood');
        const wrappingText = String(body.wrapping || '').replace(/^WRAPPING:\s*/i, '').trim();
        const items = Array.isArray(body.items) ? body.items.slice(0, 15) : [];
        const sourceImage = typeof body.sourceImage === 'string' ? body.sourceImage.trim() : '';

        const sceneDesc = {
          wood: 'a warm rustic natural oak florist table next to a sunlit window with soft natural shadows',
          street: 'an outdoor cobblestone European street café table in soft afternoon daylight with creamy bokeh background',
          glossy: 'a sleek glossy white-and-cream marble studio surface with soft diffused editorial lighting'
        }[scene] || 'a warm rustic natural oak florist table next to a sunlit window with soft natural shadows';

        const stemsList = items.join(', ') || 'exact flowers shown in the reference bouquet';
        const visualPrompt = [
          'Convert this exact digital bouquet mockup into an ultra-realistic, real-life DSLR photograph.',
          `CRITICAL RULE: Keep the EXACT flower species, exact stem counts, exact colors, and spatial arrangement shown in the input image (${stemsList})${wrappingText ? `, wrapped neatly in ${wrappingText}` : ''}. Do NOT add any extra random flowers or change flower types.`,
          `Place the bouquet naturally resting on ${sceneDesc}.`,
          'Render realistic organic flower petals, natural stem textures, subtle moisture, authentic contact shadows, 85mm f/1.8 lens, true candid florist photography.'
        ].join(' ');

        const openaiKey = (env.OPENAI_API_KEY || '').trim();
        if (!openaiKey) {
          return corsResponse(json({
            ok: false,
            error: 'OPENAI_API_KEY is not configured in Cloudflare Worker secrets yet.'
          }, 400));
        }

        if (!sourceImage || !sourceImage.startsWith('data:image/')) {
          return corsResponse(json({
            ok: false,
            error: 'No assembled bouquet image received from canvas.'
          }, 400));
        }

        let aiAdvice = '';
        try {
          const chatRes = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openaiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'gpt-4o-mini',
              messages: [
                {
                  role: 'system',
                  content: 'You are a professional florist assistant for Phunj. Reply ONLY in warm, concise Armenian (2-3 sentences).'
                },
                {
                  role: 'user',
                  content: `Bouquet stems: ${stemsList}. Wrapping: ${wrappingText || 'none yet'}. Occasion: ${occasion}. Recipient: ${recipient}. Background: ${scene}. Give brief advice on this exact flower combination and how it looks on the chosen background.`
                }
              ],
              max_tokens: 180
            })
          });
          if (chatRes.ok) {
            const chatData = await chatRes.json().catch(() => ({}));
            aiAdvice = (chatData?.choices?.[0]?.message?.content || '').trim();
          }
        } catch (_) {}

        if (!aiAdvice) {
          aiAdvice = `Հավաքված «${stemsList}» փունջը պահպանված է իր ճշգրիտ բաղադրիչներով և ներդաշնակ է ընտրված ֆոնի վրա։`;
        }

        const commaIdx = sourceImage.indexOf(',');
        const mimeMatch = sourceImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
        const b64 = commaIdx !== -1 ? sourceImage.slice(commaIdx + 1) : '';
        const binStr = atob(b64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }

        const form = new FormData();
        form.append('model', 'gpt-image-1');
        form.append('image', new Blob([bytes], { type: mimeType }), 'bouquet.png');
        form.append('prompt', visualPrompt);
        form.append('size', '1024x1024');
        form.append('quality', 'high');

        const oaiRes = await fetch('https://api.openai.com/v1/images/edits', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openaiKey}`
          },
          body: form
        });

        const oaiData = await oaiRes.json().catch(() => ({}));
        if (!oaiRes.ok) {
          const errMsg = oaiData?.error?.message || (typeof oaiData?.error === 'string' ? oaiData.error : '') || JSON.stringify(oaiData).slice(0, 300) || `OpenAI HTTP ${oaiRes.status}`;
          return corsResponse(json({
            ok: false,
            error: errMsg
          }, 502));
        }

        const firstItem = oaiData?.data?.[0] || {};
        const imageUrl = firstItem.b64_json
          ? `data:image/png;base64,${firstItem.b64_json}`
          : (firstItem.url || '');

        return corsResponse(json({
          ok: true,
          provider: 'openai-gpt-image-1-high',
          scene,
          prompt: visualPrompt,
          advice: aiAdvice,
          imageUrl
        }));
      }

      if (request.method === 'GET' && pathname.startsWith('/api/media/')) {
        const key = decodeURIComponent(pathname.replace('/api/media/', ''));
        const obj = await env.MEDIA.get(key);
        if (!obj) return corsResponse(json({ error: 'Not found' }, 404));

        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        headers.set('Cache-Control', 'public, max-age=86400');
        return corsResponse(new Response(obj.body, { headers }));
      }

      if (request.method === 'POST' && pathname === '/api/partner/register') {
        return corsResponse(await handleRegister(request, env));
      }

      if (request.method === 'POST' && pathname === '/api/partner/login') {
        return corsResponse(await handlePartnerLogin(request, env));
      }

      if (pathname === '/api/partner/store') {
        const auth = await requireActivePartner(request, env);
        if (!auth.ok) return corsResponse(auth.res);

        if (request.method === 'GET') {
          return corsResponse(json({ store: sanitizeStore(auth.store) }));
        }
        if (request.method === 'PUT') {
          return corsResponse(await handleUpdateStore(request, env, auth.store.id));
        }
      }

      if (pathname === '/api/partner/items') {
        const auth = await requireActivePartner(request, env);
        if (!auth.ok) return corsResponse(auth.res);

        if (request.method === 'GET') {
          const rows = await env.DB
            .prepare('SELECT * FROM store_items WHERE store_id = ? ORDER BY created_at DESC')
            .bind(auth.store.id)
            .all();
          return corsResponse(json({ items: (rows.results || []).map(formatItem) }));
        }

        if (request.method === 'POST') {
          return corsResponse(await handleCreateItem(request, env, auth.store.id));
        }
      }

      if (pathname.startsWith('/api/partner/items/')) {
        const auth = await requireActivePartner(request, env);
        if (!auth.ok) return corsResponse(auth.res);
        const itemId = pathname.replace('/api/partner/items/', '');

        if (request.method === 'PATCH') {
          return corsResponse(await handleUpdateItemPrice(request, env, auth.store.id, itemId));
        }
        if (request.method === 'DELETE') {
          await env.DB
            .prepare('DELETE FROM store_items WHERE id = ? AND store_id = ?')
            .bind(itemId, auth.store.id)
            .run();
          return corsResponse(json({ ok: true }));
        }
      }

      if (pathname === '/api/partner/orders') {
        const auth = await requireActivePartner(request, env);
        if (request.method === 'GET') {
          const rows = await env.DB.prepare('SELECT * FROM orders WHERE store_id = ? ORDER BY created_at DESC').bind(auth.store.id).all();
          const orders = (rows.results || []).map(formatOrder);
          const valid = orders.filter(o => o.status !== 'cancelled');
          const totalSales = valid.reduce((a, b) => a + b.totalAmount, 0);
          const commissionAmount = valid.reduce((a, b) => a + Math.round(b.totalAmount * b.commissionRate), 0);
          return corsResponse(json({ orders, summary: { totalOrders: valid.length, totalSales, commissionAmount, netPayout: totalSales - commissionAmount } }));
        }
      }
      if (pathname.startsWith('/api/partner/orders/')) {
        const auth = await requireActivePartner(request, env);
        const orderId = decodeURIComponent(pathname.replace('/api/partner/orders/', ''));
        if (request.method === 'PATCH') {
          const body = await request.json();
          const allowed = ['new', 'accepted', 'ready', 'delivered', 'cancelled'];
          await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ? AND store_id = ?').bind(body.status, orderId, auth.store.id).run();
          return corsResponse(json({ ok: true, status: body.status }));
        }
      }
      if (pathname.startsWith('/api/admin/')) {
        if (!isAdmin(request, env)) {
          return corsResponse(json({ error: 'Unauthorized admin' }, 401));
        }

        if (request.method === 'GET' && pathname === '/api/admin/stores') {
          const status = url.searchParams.get('status') || 'pending';
          const query = status === 'all'
            ? 'SELECT * FROM stores ORDER BY created_at DESC'
            : 'SELECT * FROM stores WHERE status = ? ORDER BY created_at DESC';
          const stmt = status === 'all'
            ? env.DB.prepare(query)
            : env.DB.prepare(query).bind(status);

          const res = await stmt.all();
          const stores = (res.results || []).map(s => ({
            ...sanitizeStore(s),
            licenseUrl: `/api/media/${encodeURIComponent(s.license_key)}`,
            storePhotoUrl: `/api/media/${encodeURIComponent(s.store_photo_key)}`
          }));
          return corsResponse(json({ stores }));
        }

        const reviewMatch = pathname.match(/^\/api\/admin\/stores\/([^/]+)\/review$/);
        if (request.method === 'POST' && reviewMatch) {
          const storeId = reviewMatch[1];
          const body = await request.json();
          const decision = body.status;
          const reason = (body.rejectionReason || '').trim();

          if (!['active', 'rejected'].includes(decision)) {
            return corsResponse(json({ error: 'Invalid status' }, 400));
          }
          if (decision === 'rejected' && !reason) {
            return corsResponse(json({ error: 'Rejection reason required' }, 400));
          }

          await env.DB
            .prepare('UPDATE stores SET status = ?, rejection_reason = ? WHERE id = ?')
            .bind(decision, decision === 'rejected' ? reason : '', storeId)
            .run();

          return corsResponse(json({ ok: true, status: decision }));
        }
      }

      if (request.method === 'GET' && pathname === '/api/catalog') {
        const storesRes = await env.DB
          .prepare("SELECT id, store_name, address, hours, delivery_fee, is_open FROM stores WHERE status = 'active' AND is_open = 1")
          .all();
        const itemsRes = await env.DB
          .prepare(`
            SELECT i.*, s.store_name, s.address
            FROM store_items i
            JOIN stores s ON s.id = i.store_id
            WHERE s.status = 'active' AND s.is_open = 1
            ORDER BY i.created_at DESC
          `)
          .all();

        return corsResponse(json({
          stores: storesRes.results || [],
          items: (itemsRes.results || []).map(formatItem)
        }));
      }

      return corsResponse(json({ error: 'Route not found' }, 404));
    } catch (err) {
      return corsResponse(json({ error: err.message || 'Server error' }, 500));
    }
  }
};

async function handleRegister(request, env) {
  const fd = await request.formData();
  const storeName = String(fd.get('storeName') || '').trim();
  const legalName = String(fd.get('legalName') || '').trim();
  const tin = String(fd.get('tin') || '').trim();
  const phone = String(fd.get('phone') || '').trim();
  const address = String(fd.get('address') || '').trim();
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const licenseFile = fd.get('licenseFile');
  const storePhotoFile = fd.get('storePhotoFile');

  if (!storeName || !legalName || !/^\d{8}$/.test(tin) || !phone || !address || !email || password.length < 6) {
    return json({ error: 'Խնդրում ենք լրացնել բոլոր պարտադիր դաշտերը ճիշտ ձևաչափով։' }, 400);
  }

  if (!licenseFile || typeof licenseFile.arrayBuffer !== 'function' || !storePhotoFile || typeof storePhotoFile.arrayBuffer !== 'function') {
    return json({ error: 'Անհրաժեշտ է վերբեռնել վկայականի և խանութի նկարները։' }, 400);
  }

  const existing = await env.DB
    .prepare('SELECT id FROM stores WHERE email = ?')
    .bind(email)
    .first();
  if (existing) {
    return json({ error: 'Այս էլ. փոստով խանութ արդեն գրանցված է։' }, 409);
  }

  const storeId = `st_${crypto.randomUUID()}`;
  const licenseKey = `kyc/${storeId}/license_${Date.now()}_${sanitizeFilename(licenseFile.name || 'license.jpg')}`;
  const storePhotoKey = `kyc/${storeId}/store_${Date.now()}_${sanitizeFilename(storePhotoFile.name || 'store.jpg')}`;

  await env.MEDIA.put(licenseKey, await licenseFile.arrayBuffer(), {
    httpMetadata: { contentType: licenseFile.type || 'image/jpeg' }
  });
  await env.MEDIA.put(storePhotoKey, await storePhotoFile.arrayBuffer(), {
    httpMetadata: { contentType: storePhotoFile.type || 'image/jpeg' }
  });

  const passwordHash = await sha256(password);
  const createdAt = new Date().toISOString();

  await env.DB.prepare(`
    INSERT INTO stores (
      id, store_name, legal_name, tin, phone, email, password_hash,
      address, status, license_key, store_photo_key, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).bind(
    storeId, storeName, legalName, tin, phone, email, passwordHash,
    address, licenseKey, storePhotoKey, createdAt
  ).run();

  return json({
    ok: true,
    status: 'pending',
    message: 'Ձեր հայտն ընդունված է։ Գրանցումը կստուգվի 24 ժամվա ընթացքում։'
  }, 201);
}

async function handlePartnerLogin(request, env) {
  const body = await request.json();
  const login = String(body.login || '').trim().toLowerCase();
  const password = String(body.password || '');

  const store = await env.DB
    .prepare('SELECT * FROM stores WHERE LOWER(email) = ? OR phone = ?')
    .bind(login, login)
    .first();

  if (!store) {
    return json({ error: 'Գրանցված խանութ չի գտնվել։' }, 401);
  }

  const hash = await sha256(password);
  if (hash !== store.password_hash) {
    return json({ error: 'Սխալ գաղտնաբառ։' }, 401);
  }

  if (store.status === 'pending') {
    return json({
      ok: false,
      status: 'pending',
      message: 'Ձեր գրանցումը դեռ ստուգման փուլում է (մինչև 24 ժամ)։'
    }, 403);
  }

  if (store.status === 'rejected') {
    return json({
      ok: false,
      status: 'rejected',
      rejectionReason: store.rejection_reason,
      message: `Ձեր հայտը մերժվել է։ Պատճառ՝ ${store.rejection_reason || 'չի նշվել'}`
    }, 403);
  }

  const token = await signToken({ storeId: store.id, exp: Date.now() + 7 * 86400 * 1000 }, env.ADMIN_SECRET);
  return json({
    ok: true,
    status: 'active',
    token,
    store: sanitizeStore(store)
  });
}

async function handleUpdateStore(request, env, storeId) {
  const body = await request.json();
  const storeName = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const address = String(body.address || '').trim();
  const hours = String(body.hours || '09:00 - 21:00').trim();
  const deliveryFee = Math.max(0, Number(body.deliveryFee) || 0);
  const isOpen = body.isOpen ? 1 : 0;

  await env.DB.prepare(`
    UPDATE stores
    SET store_name = ?, phone = ?, address = ?, hours = ?, delivery_fee = ?, is_open = ?
    WHERE id = ?
  `).bind(storeName, phone, address, hours, deliveryFee, isOpen, storeId).run();

  const updated = await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(storeId).first();
  return json({ ok: true, store: sanitizeStore(updated) });
}

async function handleCreateItem(request, env, storeId) {
  const fd = await request.formData();
  const name = String(fd.get('name') || '').trim();
  const category = String(fd.get('category') || 'Bouquet').trim();
  const price = Number(fd.get('price') || 0);
  const photoFile = fd.get('photoFile');

  if (!name || price <= 0 || !photoFile || typeof photoFile.arrayBuffer !== 'function') {
    return json({ error: 'Անվանումը, գինը և նկարը պարտադիր են։' }, 400);
  }

  const itemId = `itm_${crypto.randomUUID()}`;
  const photoKey = `items/${storeId}/${itemId}_${Date.now()}_${sanitizeFilename(photoFile.name || 'item.jpg')}`;

  await env.MEDIA.put(photoKey, await photoFile.arrayBuffer(), {
    httpMetadata: { contentType: photoFile.type || 'image/jpeg' }
  });

  const createdAt = new Date().toISOString();
  await env.DB.prepare(`
    INSERT INTO store_items (id, store_id, name, category, price, photo_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(itemId, storeId, name, category, price, photoKey, createdAt).run();

  return json({
    ok: true,
    item: formatItem({ id: itemId, store_id: storeId, name, category, price, photo_key: photoKey, created_at: createdAt })
  }, 201);
}

async function handleUpdateItemPrice(request, env, storeId, itemId) {
  const body = await request.json();
  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0) {
    return json({ error: 'Անվավեր գին' }, 400);
  }

  await env.DB
    .prepare('UPDATE store_items SET price = ? WHERE id = ? AND store_id = ?')
    .bind(price, itemId, storeId)
    .run();

  return json({ ok: true, price });
}

async function requireActivePartner(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const payload = await verifyToken(token, env.ADMIN_SECRET);
  if (!payload || !payload.storeId) {
    return { ok: false, res: json({ error: 'Unauthorized partner' }, 401) };
  }

  const store = await env.DB
    .prepare('SELECT * FROM stores WHERE id = ?')
    .bind(payload.storeId)
    .first();

  if (!store || store.status !== 'active') {
    return { ok: false, res: json({ error: 'Store not active' }, 403) };
  }

  return { ok: true, store };
}

function isAdmin(request, env) {
  const secret = request.headers.get('X-Admin-Secret') || '';
  return Boolean(env.ADMIN_SECRET) && secret === env.ADMIN_SECRET;
}

function sanitizeStore(s) {
  return {
    id: s.id,
    storeName: s.store_name,
    legalName: s.legal_name,
    tin: s.tin,
    phone: s.phone,
    email: s.email,
    address: s.address,
    hours: s.hours,
    deliveryFee: s.delivery_fee,
    isOpen: Boolean(s.is_open),
    status: s.status,
    rejectionReason: s.rejection_reason || '',
    createdAt: s.created_at
  };
}

function formatItem(row) {
  return {
    id: row.id,
    storeId: row.store_id,
    storeName: row.store_name || '',
    address: row.address || '',
    name: row.name,
    category: row.category,
    price: row.price,
    photoUrl: `/api/media/${encodeURIComponent(row.photo_key)}`,
    createdAt: row.created_at
  };
}

function sanitizeFilename(name) {
  return String(name).replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signToken(payloadObj, secret) {
  const payloadB64 = btoa(JSON.stringify(payloadObj));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return `${payloadB64}.${sigB64}`;
}

async function verifyToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigB64] = token.split('.');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const sigBytes = Uint8Array.from(atob(sigB64), c => c.charCodeAt(0));
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(payloadB64));
  if (!valid) return null;

  const payload = JSON.parse(atob(payloadB64));
  if (!payload.exp || Date.now() > payload.exp) return null;
  return payload;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function corsResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Secret');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function formatOrder(o) {
  return { id: o.id, storeId: o.store_id, customerName: o.customer_name, customerPhone: o.customer_phone, deliveryType: o.delivery_type || 'delivery', address: o.address || '', deliveryTime: o.delivery_time || '', cardMessage: o.card_message || '', bouquetSummary: o.bouquet_summary || '', totalAmount: Number(o.total_amount || 0), commissionRate: Number(o.commission_rate ?? 0.10), status: o.status || 'new', createdAt: o.created_at };
}
