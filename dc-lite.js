/* Small runtime for the portfolio pages: {{path}} values, onClick="{{fn}}",
   <sc-for list as>, <sc-if value>, full re-render on setState. */
(function () {
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state) : patch;
      this.state = Object.assign({}, this.state, p);
      if (this.__render) this.__render();
    }
    renderVals() { return {}; }
  }
  window.DCLogic = DCLogic;

  const ONE = /^\{\{\s*([^}]*?)\s*\}\}$/;
  const ANY = /\{\{\s*([^}]*?)\s*\}\}/g;
  function look(expr, scope) {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    let v = scope;
    for (const k of expr.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function str(v) { return v == null || v === false ? '' : String(v); }

  function walk(node, scope, out) {
    if (node.nodeType === 3) {
      out.appendChild(document.createTextNode(node.nodeValue.replace(ANY, (_, e) => str(look(e, scope)))));
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'sc-for') {
      const m = ONE.exec(node.getAttribute('list') || '');
      const list = m ? look(m[1], scope) : null;
      const as = node.getAttribute('as') || 'item';
      (Array.isArray(list) ? list : []).forEach((item, i) => {
        const s = Object.create(scope); s[as] = item; s.$index = i;
        node.childNodes.forEach(c => walk(c, s, out));
      });
      return;
    }
    if (tag === 'sc-if') {
      const m = ONE.exec(node.getAttribute('value') || '');
      if (m && look(m[1], scope)) node.childNodes.forEach(c => walk(c, scope, out));
      return;
    }
    const el = document.createElementNS(node.namespaceURI, node.localName);
    for (const a of node.attributes) {
      if (a.name.startsWith('hint-')) continue;
      const m = ONE.exec(a.value);
      if (/^on[a-z]+$/i.test(a.name) && m) {
        const fn = look(m[1], scope);
        if (typeof fn === 'function') el.addEventListener(a.name.slice(2).toLowerCase(), fn);
        continue;
      }
      el.setAttribute(a.name, a.value.indexOf('{{') < 0 ? a.value : a.value.replace(ANY, (_, e) => str(look(e, scope))));
    }
    const src = tag === 'template' ? node.content : node;
    src.childNodes.forEach(c => walk(c, scope, el));
    out.appendChild(el);
  }

  function boot() {
    const host = document.querySelector('x-dc');
    const script = document.querySelector('script[type="text/x-dc"]');
    if (!host) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = host.innerHTML;
    host.innerHTML = '';
    let Comp = DCLogic;
    if (script) {
      try { Comp = new Function('DCLogic', script.textContent + '\n;return typeof Component!=="undefined"?Component:DCLogic;')(DCLogic); }
      catch (e) { console.error(e); }
    }
    const c = new Comp({});
    const root = document.createElement('div');
    root.className = 'dc-root';
    host.replaceWith(root);
    c.__render = function () {
      const keep = [...root.querySelectorAll('.u-hs,[data-keep-scroll]')].map(e => e.scrollLeft);
      let vals = {};
      try { vals = c.renderVals() || {}; } catch (e) { console.error(e); }
      const frag = document.createDocumentFragment();
      tpl.content.childNodes.forEach(n => walk(n, vals, frag));
      root.replaceChildren(frag);
      root.querySelectorAll('.u-hs,[data-keep-scroll]').forEach((e, i) => { if (keep[i]) e.scrollLeft = keep[i]; });
      fitShots();
      syncLive(root);
      riseOnce(root);
    };
    c.__render();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    if (typeof c.componentDidMount === 'function') c.componentDidMount();
  }
  /* Phones: product screens shrink to fit, tap opens them full screen. */
  const phone = window.matchMedia('(max-width: 900px)');
  /* Case titles rise line by line, like the home headline, once per page load. */
  let rose = false;
  function riseOnce(root) {
    if (rose) return;
    rose = true;
    const h = root.querySelector('h1[data-rise]');
    if (!h || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const words = h.textContent.trim().split(/\s+/);
    h.innerHTML = words.map(w => '<span class="dc-w">' + esc(w) + '</span>').join(' ');
    const lines = [];
    h.querySelectorAll('.dc-w').forEach(w => {
      const t = w.offsetTop;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.t - t) < 4) last.w.push(w.textContent); else lines.push({ t, w: [w.textContent] });
    });
    h.innerHTML = lines.map((l, i) => '<span class="dc-rl" style="animation-delay:' + (0.05 + i * 0.1).toFixed(2) + 's">' + esc(l.w.join(' ')) + '</span>').join('');
    const lede = h.nextElementSibling;
    if (lede && lede.tagName === 'P') { lede.classList.add('dc-rise'); lede.style.animationDelay = (0.05 + lines.length * 0.1).toFixed(2) + 's'; }
  }
  const DESK = 1152;
  function fitShots() {
    document.querySelectorAll('.shotw').forEach(w => {
      const f = w.querySelector('.shotf');
      if (!f) return;
      if (w.dataset.h == null) w.dataset.h = w.style.height || '';
      f.style.zoom = ''; w.style.height = w.dataset.h;
      if (!phone.matches) return;
      const z = Math.min(1, w.clientWidth / f.offsetWidth);
      f.style.zoom = z;
      const h = parseFloat(w.dataset.h);
      if (h) w.style.height = Math.round(h * z) + 'px';
    });
    document.querySelectorAll('.pstate > div').forEach(w => {
      const f = w.firstElementChild;
      if (!f || w.classList.contains('dc-lb-shot')) return;
      f.style.zoom = ''; f.style.width = ''; w.classList.add('dc-pan');
      if (!phone.matches) return;
      f.style.width = '640px';
      f.style.zoom = Math.min(1, w.clientWidth / 640);
    });
    /* Screens drawn at 1312px inside case frames: always shrink to the frame's width. */
    if (!phone.matches) document.querySelectorAll('.shotf').forEach(f => {
      if (f.closest('.dc-lb')) return;
      const host = f.parentElement, w = f.closest('.shotw');
      if (!host) return;
      const nat = parseFloat(getComputedStyle(f).width) || 1312;
      const was = parseFloat(getComputedStyle(f).zoom) || 1;
      const z = Math.min(was, host.clientWidth / nat);
      if (z >= was - 0.001) return;
      f.style.zoom = z;
      const h = w && parseFloat(w.dataset.h);
      if (h) w.style.height = Math.round(h * z / was) + 'px';
    });
    document.querySelectorAll('.u-emb').forEach(w => {
      const f = w.querySelector(':scope > .frame');
      if (!f) return;
      if (w.classList.contains('dc-lb-shot')) return;
      const live = !!w.querySelector('button');
      w.classList.toggle('dc-live', live);
      f.style.zoom = ''; f.style.width = ''; f.style.minWidth = ''; w.style.overflowX = '';
      if (!phone.matches) return;
      f.style.width = DESK + 'px';
      f.style.zoom = Math.min(1, w.clientWidth / DESK);
    });
  }
  window.addEventListener('resize', fitShots);

  let box = null;
  function closeBox(fromHistory) {
    if (!box) return;
    if (box.live) {
      const n = box.live.node, ph = box.live.ph;
      n.classList.remove('dc-lb-shot');
      if (ph.isConnected) ph.replaceWith(n);
    }
    box.remove(); box = null;
    fitShots();
    document.documentElement.style.overflow = '';
    if (!fromHistory && history.state && history.state.lb) history.back();
  }
  function openBox(w) {
    const lb = document.createElement('div');
    lb.className = 'dc-lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Full screen view');
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'dc-lb-x'; close.setAttribute('aria-label', 'Close');
    close.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>';
    const sc = document.createElement('div');
    sc.className = 'dc-lb-sc';
    const img = w && w.querySelector('img');
    if (!w) {
      /* filled by openLive */
    } else if (img && !w.querySelector('.shotf, .frame')) {
      const c = img.cloneNode(); c.removeAttribute('style'); c.className = 'dc-lb-img';
      sc.appendChild(c);
    } else {
      const c = w.cloneNode(true);
      c.removeAttribute('style');
      if (c.classList.contains('u-emb')) c.classList.add('dc-lb-shot'); else c.className = 'dc-lb-shot';
      const f = c.querySelector('.shotf') || c.querySelector(':scope > .frame') || c.firstElementChild;
      if (f.classList.contains('frame')) f.style.width = DESK + 'px';
      if (f.classList.contains('kd')) f.style.width = '640px';
      sc.appendChild(c);
      requestAnimationFrame(() => {
        f.style.zoom = '';
        const fit = (window.innerWidth - 24) / f.offsetWidth;
        const fitH = (window.innerHeight - 140) / f.offsetHeight;
        f.style.zoom = Math.min(1, Math.max(fit, fitH));
      });
    }
    const hint = document.createElement('p');
    hint.className = 'dc-lb-hint'; hint.textContent = 'Swipe sideways to see the whole screen. Tap × to close.';
    lb.append(close, sc, hint);
    lb.addEventListener('click', e => { if (e.target === lb || e.target === sc || e.target === hint || close.contains(e.target)) closeBox(); });
    document.body.appendChild(lb);
    document.documentElement.style.overflow = 'hidden';
    box = lb;
    history.pushState({ lb: 1 }, '');
    close.focus();
  }
  function liveZoom(f) {
    f.style.zoom = '';
    const fit = (window.innerWidth - 24) / f.offsetWidth;
    const fitH = (window.innerHeight - 140) / f.offsetHeight;
    return Math.min(1, Math.max(fit, fitH));
  }
  function placeLive(n) {
    const ph = document.createElement('div');
    ph.style.height = n.offsetHeight + 'px';
    n.replaceWith(ph);
    n.classList.add('dc-lb-shot');
    const f = n.querySelector(':scope > .frame');
    f.style.width = DESK + 'px';
    return { ph, f };
  }
  function openLive(w, root) {
    const idx = [...root.querySelectorAll('.u-emb.dc-live')].indexOf(w);
    openBox(null);
    const sc = box.querySelector('.dc-lb-sc');
    const { ph, f } = placeLive(w);
    sc.appendChild(w);
    const z = liveZoom(f); f.style.zoom = z;
    box.live = { idx, node: w, ph, z };
    box.querySelector('.dc-lb-hint').textContent = 'Swipe sideways to see the whole screen. The buttons work here. Tap × to close.';
  }
  function syncLive(root) {
    if (!box || !box.live) return;
    const n = root.querySelectorAll('.u-emb.dc-live')[box.live.idx];
    if (!n) return;
    const sc = box.querySelector('.dc-lb-sc');
    const x = sc.scrollLeft, y = sc.scrollTop;
    const { ph, f } = placeLive(n);
    box.live.node.replaceWith(n);
    f.style.zoom = box.live.z;
    box.live.node = n; box.live.ph = ph;
    sc.scrollLeft = x; sc.scrollTop = y;
  }
  window.addEventListener('popstate', () => closeBox(true));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });
  document.addEventListener('click', e => {
    if (!phone.matches || box) return;
    const lw = e.target.closest && e.target.closest('.u-emb.dc-live');
    if (lw) { e.preventDefault(); e.stopPropagation(); openLive(lw, lw.closest('.dc-root')); }
  }, true);
  document.addEventListener('click', e => {
    if (!phone.matches || box) return;
    const w = e.target.closest && e.target.closest('.shotw, .u-emb:not(.dc-live), .dc-pan');
    if (w) { e.preventDefault(); openBox(w); }
  });
  const st = document.createElement('style');
  st.textContent = '@media (max-width:900px){.shotw,.u-emb:not(.dc-lb-shot),.dc-pan:not(.dc-lb-shot){cursor:zoom-in;overflow:hidden!important}}'
    + '@keyframes dcRise{from{transform:translateY(20px);opacity:0}to{transform:none;opacity:1}}.dc-rl{display:block;animation:dcRise .55s both cubic-bezier(.16,.8,.24,1)}.dc-rise{animation:dcRise .55s both cubic-bezier(.16,.8,.24,1)}'
    + '.dc-lb{position:fixed;inset:0;z-index:9999;background:#0c0c10;display:flex;flex-direction:column}'
    + '.dc-lb-sc{flex:1;overflow:auto;display:flex;align-items:center;justify-content:flex-start;padding:64px 12px 12px;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y pinch-zoom}'
    + '.dc-lb-img{display:block;height:calc(100dvh - 140px);width:auto;max-width:none;margin:auto;border-radius:8px;flex:none}@media (orientation:landscape){.dc-lb-img{height:auto;width:100%;max-height:calc(100dvh - 120px);object-fit:contain}}'
    + '.dc-lb-shot{margin:auto;background:#fff;border-radius:8px;overflow:hidden;flex:none}'
    + '.dc-lb-x{position:absolute;top:12px;right:12px;width:44px;height:44px;border-radius:22px;border:0;background:#ffffff;color:#000;display:grid;place-items:center;cursor:pointer;z-index:1}'
    + '.dc-lb-x:focus-visible{outline:2px solid #eab8d6;outline-offset:3px}'
    + '.dc-lb-hint{margin:0;padding:8px 16px 20px;text-align:center;color:#c9c9cf;font:13px/1.4 system-ui,sans-serif}';
  document.head.appendChild(st);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
