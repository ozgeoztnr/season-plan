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
    const el = document.createElementNS(node.namespaceURI, node.tagName);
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
    };
    c.__render();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    if (typeof c.componentDidMount === 'function') c.componentDidMount();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
