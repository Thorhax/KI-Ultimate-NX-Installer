// touch.js: the Switch's touch screen as a mouse for the page (nx.touch, read once a frame: env.js frame_ calls touchFrame_), for
// what the game leaves to a mouse: the Ultratech Labs editors (cosmetic editor, palette studio, voice banks, finisher reaction
// and humiliation editors), color wheels, menu rows, buttons, and the lists and info boxes that scroll with the mouse wheel.
// One finger, as a browser treats a touch:
//  - down: the element under it (paint.js hitTest_) gets pointerdown and mousedown, and becomes the hovered one (mouseover,
//    mouseenter: menus move their highlight there). Pointer events stay with it until the finger lifts (a touch's implicit
//    capture), or go to the element that called setPointerCapture (color wheels, the cosmetic editor's canvas).
//  - a drag: on a range slider it sets the value under the finger (input events, change at the end); with pointer capture the
//    captured element gets pointermove; otherwise past a few pixels it scrolls: wheel events for the game's own wheel
//    handlers (menu pages, info boxes, leaderboards, backstory) and, when none takes them, the nearest box that scrolls.
//  - up: pointerup and mouseup; without a scroll it is a click, with the click's default action: a checkbox or radio toggles,
//    a label works its control, a select opens a list to pick from (tap outside closes it), a text, number or color field
//    opens the Switch keyboard, a file input the downloads picker (env.js nxPickFile_). Focus is left where it was, so the pad
//    keeps working on menus after a touch (input.js ignores the pad while focus is in a form control).
(() => {
  const G = globalThis, K = 1920 / 1280, SLOP = 18;   // screen pixels -> page pixels; how far a finger moves before it scrolls
  G.WheelEvent ||= class WheelEvent extends G.MouseEvent {};
  let cur = null, hover = null, pop = null, pokeN = 0;
  const prop = (e, k) => e[k] !== undefined && e[k] !== null && e[k] !== '' ? e[k] : e.getAttribute?.(k) ?? undefined;
  const typeOf = (e) => String(prop(e, 'type') || (e.tagName === 'INPUT' ? 'text' : '')).toLowerCase();
  const poke = (e) => e.setAttribute?.('data-nx-touch', String(++pokeN));   // a property changed: the page lays out and paints it again
  const fire = (el, C, type, x, y, extra) => { if (!el) return true; const r = el.getBoundingClientRect?.() || { left: 0, top: 0 }, up = type.endsWith('up') || type === 'click';
    const e = new C(type, { bubbles: !/enter|leave/.test(type), cancelable: true, composed: true, view: G, detail: type === 'click' ? 1 : 0, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, x, y,
      offsetX: x - r.left, offsetY: y - r.top, button: 0, buttons: up ? 0 : 1, pointerId: 1, pointerType: 'touch', isPrimary: true, width: 20, height: 20, pressure: up ? 0 : .5, deltaX: 0, deltaY: 0, deltaZ: 0, deltaMode: 0, ...extra });
    el.dispatchEvent(e); if (e.bubbles && !e.stopped && el !== G) { e.currentTarget = G; G.dispatchEvent(e); } return !e.defaultPrevented; };
  const tell = (el, type) => el.dispatchEvent(new (type === 'input' ? G.InputEvent : G.Event)(type, { bubbles: true }));
  const chain = (e) => { const l = []; for (let n = e; n && n.nodeType === 1; n = n.parentNode) l.push(n); return l; };
  const hoverTo = (el, x, y) => { if (el === hover) return; const was = chain(hover), now = chain(el); if (hover) { fire(hover, G.PointerEvent, 'pointerout', x, y); fire(hover, G.MouseEvent, 'mouseout', x, y); for (const n of was) if (!now.includes(n)) { fire(n, G.PointerEvent, 'pointerleave', x, y); fire(n, G.MouseEvent, 'mouseleave', x, y); } }
    hover = el; if (el) { fire(el, G.PointerEvent, 'pointerover', x, y); fire(el, G.MouseEvent, 'mouseover', x, y); for (const n of now.reverse()) if (!was.includes(n)) { fire(n, G.PointerEvent, 'pointerenter', x, y); fire(n, G.MouseEvent, 'mouseenter', x, y); } } };
  // pointer capture (env.js's Element has it as no-ops): kept here, for the one pointer a touch is
  const E = G.Element.prototype;
  E.setPointerCapture = function () { if (cur) cur.capture = this; }; E.releasePointerCapture = function () { if (cur?.capture === this) cur.capture = null; };
  E.hasPointerCapture = function () { return !!cur && (cur.capture || cur.target) === this; };
  // the form control a tap on el works: el itself, or the one its label names or holds
  const control = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentNode) { if (/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName)) return n; if (n.tagName === 'BUTTON' || n.tagName === 'A') return null;
      if (n.tagName === 'LABEL') { const id = prop(n, 'htmlFor') || n.getAttribute?.('for'); return (id && G.document.getElementById(id)) || n.querySelector('input,select,textarea'); } } return null; };
  const sliderOf = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentNode) if (n.tagName === 'INPUT' && typeOf(n) === 'range') return n; return null; };
  const slide = (r, x) => { const b = r.getBoundingClientRect(), lo = +(prop(r, 'min') ?? 0) || 0, hi0 = prop(r, 'max'), hi = hi0 === undefined || hi0 === '' ? 100 : +hi0, st = prop(r, 'step');
    let v = lo + Math.max(0, Math.min(1, (x - b.left) / Math.max(1, b.width))) * (hi - lo); const s = st === 'any' ? 0 : +(st ?? 1) || 1; if (s) v = lo + Math.round((v - lo) / s) * s;
    v = +Math.max(lo, Math.min(hi, v)).toFixed(6); if (String(r.value) === String(v)) return; r.value = String(v); poke(r); tell(r, 'input'); r.changed_ = true; };
  const labelOf = (el) => { const l = el.closest?.('label'); const t = prop(el, 'ariaLabel') || el.getAttribute?.('aria-label') || prop(el, 'placeholder') || (l ? l.textContent.trim().split('\n')[0] : '') || prop(el, 'title') || prop(el, 'name') || 'Text';
    return String(t).replace(/\s+/g, ' ').trim().slice(0, 120); };
  const edit = (el, kind) => { const label = labelOf(el), maxl = +prop(el, 'maxLength') > 0 ? +prop(el, 'maxLength') : 500, old = String(el.value ?? '');
    const guide = kind === 'color' ? label + ': a color as #rrggbb' : kind === 'number' ? label + ': a number' + (prop(el, 'min') !== undefined ? ' from ' + prop(el, 'min') : '') + (prop(el, 'max') !== undefined ? ' to ' + prop(el, 'max') : '') : label;
    let v = nx.keyboard(label, kind === 'color' ? '' : old, Math.min(500, maxl), kind === 'color' ? guide + ' (now ' + old + ')' : guide); if (v == null) return; v = kind === 'textarea' ? v : v.trim();
    if (kind === 'color') { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(v); if (!m) return; v = '#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toLowerCase(); }
    if (kind === 'number') { let n = +v; if (v === '' || !Number.isFinite(n)) return; const lo = prop(el, 'min'), hi = prop(el, 'max'); if (lo !== undefined && lo !== '') n = Math.max(+lo, n); if (hi !== undefined && hi !== '') n = Math.min(+hi, n); v = String(n); }
    if (v === old) return; el.value = v; poke(el); tell(el, 'input'); tell(el, 'change'); };
  // a select's list: rows over the page, at the select; picking one sets the value (input, change), tapping outside closes it
  const closePop = () => { if (!pop) return; pop.back.remove(); pop.list.remove(); pop = null; };
  const openSelect = (sel) => { closePop(); const r = sel.getBoundingClientRect(), opts = [...sel.querySelectorAll('option')]; if (!opts.length) return; const d = G.document;
    const back = d.createElement('div'); back.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:2147483646;background:rgba(0,0,0,.35)';
    const rowH = 64, h = Math.min(opts.length * rowH + 8, 760), below = r.top + r.height + h <= 1070, top = below ? r.top + r.height : Math.max(10, r.top - h);
    const list = d.createElement('div'); list.style.cssText = `position:fixed;left:${Math.max(10, Math.min(r.left, 1910 - Math.max(r.width, 360)))}px;top:${top}px;min-width:${Math.max(r.width, 360)}px;max-height:${h}px;overflow-y:auto;z-index:2147483647;background:#0c1320;border:2px solid #6fd3ff;border-radius:4px;padding:4px 0;box-shadow:0 6px 24px rgba(0,0,0,.6);font:26px/1.2 var(--menu-font,sans-serif);color:#e8f6ff;box-sizing:border-box`;
    for (const o of opts) { const row = d.createElement('div'), on = String(o.value) === String(sel.value), off = !!(o.disabled || o.hasAttribute?.('disabled'));
      row.textContent = o.textContent.trim() || String(o.value); row.style.cssText = `box-sizing:border-box;padding:0 22px;height:${rowH}px;line-height:${rowH}px;font-size:26px;white-space:nowrap;overflow:hidden;${on ? 'background:#1f5f86;' : ''}${off ? 'opacity:.4;' : ''}`;
      if (!off) row.addEventListener('click', () => { closePop(); if (String(sel.value) !== String(o.value)) { sel.value = o.value; poke(sel); tell(sel, 'input'); tell(sel, 'change'); } }); list.appendChild(row); }
    back.addEventListener('click', closePop); d.body.appendChild(back); d.body.appendChild(list); pop = { back, list, sel };
    const i = opts.findIndex((o) => String(o.value) === String(sel.value)); if (i > 4) list.scrollTop = (i - 4) * rowH; };
  // a tap's click and its default action
  const activate = (el, x, y) => { const c = control(el); if (c && (c.disabled || c.hasAttribute?.('disabled'))) return; const t = c ? typeOf(c) : '', box = c && c.tagName === 'INPUT' && (t === 'checkbox' || t === 'radio');
    let was; if (box) { was = !!c.checked; if (t === 'checkbox') c.checked = !was; else c.checked = true; }
    const ok = fire(el, G.MouseEvent, 'click', x, y); if (c && c !== el && ok && !box) fire(c, G.MouseEvent, 'click', x, y);
    if (box) { if (!ok) { c.checked = was; return; } if (c.checked !== was) { c.checked ? c.setAttribute('checked', '') : c.removeAttribute('checked'); if (t === 'radio') { const n = prop(c, 'name'); if (n) for (const o of G.document.querySelectorAll('input')) if (o !== c && prop(o, 'name') === n && typeOf(o) === 'radio' && o.checked) { o.checked = false; o.removeAttribute('checked'); } }
        if (box && el !== c) fire(c, G.MouseEvent, 'click', x, y); tell(c, 'input'); tell(c, 'change'); } return; }
    if (!ok || !c) return;
    if (c.tagName === 'SELECT') openSelect(c);
    else if (c.tagName === 'TEXTAREA') edit(c, 'textarea');
    else if (t === 'file') G.nxPickFile_?.(c);
    else if (t === 'color') edit(c, 'color');
    else if (t === 'number') edit(c, 'number');
    else if (/^(text|search|email|url|tel|password)$/.test(t)) edit(c, 'text'); };
  // scrolling a drag: wheel events where the finger started; if no handler takes them, the nearest box that can scroll
  const scroller = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentNode) { const cs = G.getComputedStyle(n), o = cs?.overflowY ?? cs?.['overflow-y'] ?? cs?.overflow; if (/auto|scroll/.test(o || '') && n.scrollHeight > n.clientHeight + 1) return n; } return null; };
  const scroll = (c, d, x, y) => { c.wheel = (c.wheel || 0) + d; if (Math.abs(c.wheel) < 4) return; const dy = c.wheel; c.wheel = 0;
    if (!fire(c.target, G.WheelEvent, 'wheel', x, y, { deltaY: dy })) return; const s = scroller(c.target); if (s) s.scrollTop = Math.max(0, Math.min(s.scrollHeight - s.clientHeight, (s.scrollTop || 0) + dy)); };
  const down = (x, y, id) => { const t = G.hitTest_?.(x, y) || G.document.body; cur = { id, x, y, x0: x, y0: y, target: t, capture: null, scrolling: false, slider: null, wheel: 0 };
    hoverTo(t, x, y); fire(t, G.PointerEvent, 'pointerdown', x, y); fire(t, G.MouseEvent, 'mousedown', x, y);
    const r = sliderOf(t); if (r && !r.disabled) { cur.slider = r; slide(r, x); } };
  const move = (x, y) => { const c = cur, dy = y - c.y; if (x === c.x && y === c.y) return; c.x = x; c.y = y;
    if (c.slider) { slide(c.slider, x); return; } const t = c.capture || c.target; fire(t, G.PointerEvent, 'pointermove', x, y); fire(t, G.MouseEvent, 'mousemove', x, y);
    if (c.capture) return; if (!c.scrolling && Math.hypot(x - c.x0, y - c.y0) > SLOP) c.scrolling = true; if (c.scrolling) scroll(c, -dy, x, y); };
  const up = () => { const c = cur; if (!c) return; cur = null; const t = c.capture || c.target, x = c.x, y = c.y; cur = c; fire(t, G.PointerEvent, 'pointerup', x, y); fire(t, G.MouseEvent, 'mouseup', x, y); cur = null;
    if (c.slider) { if (c.slider.changed_) { c.slider.changed_ = false; tell(c.slider, 'change'); } return; }
    if (c.scrolling) return; const h = G.hitTest_?.(x, y); if (c.capture || h === t || t.contains?.(h) || h?.contains?.(t)) activate(!c.capture && h?.contains?.(t) ? h : t, x, y); };   // the click goes to what both ends share
  G.touchFrame_ = () => { if (cur?.test) return; const l = nx.touch(); const f = cur ? l.find((p) => p[0] === cur.id) : l[0];
    if (!cur && f) down(f[1] * K, f[2] * K, f[0]); else if (cur && f) move(f[1] * K, f[2] * K); else if (cur && !f) up(); };
  G.touch_ = { down: (x, y) => { down(x, y, -1); cur.test = true; }, move, up, get pop() { return pop; } };   // tests (page pixels; the touch screen is left alone meanwhile)
})();
