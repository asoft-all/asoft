// Общее для всех страниц: плавная прокрутка, появление блоков, меню, видео касс, расчёт, форма.
(function () {
  'use strict'
  const root = document.documentElement, motion = root.classList.contains('motion')
  const $ = (s, el = document) => [...el.querySelectorAll(s)], one = (s, el = document) => el.querySelector(s)
  const wide = matchMedia('(min-width: 900px)'), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x))
  const press = (list, i) => list.forEach((b, k) => b.setAttribute('aria-pressed', k === i))
  const HEAD = 96 // столько сверху занимает шапка

  /* ---------- прокрутка: обычная страница, колесо с инерцией ---------- */
  // Плавная всегда, и при «Меньше движения», и при отключённой анимации Windows: от скачков браузер не успевает дорисовать страницу, и видны дыры
  const lenis = window.Lenis ? new Lenis({ respectReducedMotion: false, lerp: .085, autoRaf: true, prevent: n => n.closest?.('.menu, .sel__l, textarea') }) : null
  const go = (to, now) => lenis ? lenis.scrollTo(to, now ? { immediate: true, force: true } : { force: true, duration: 1.2, easing: t => 1 - Math.pow(1 - t, 4) }) : scrollTo({ top: to, behavior: 'instant' })

  /* ---------- картинки: пока не готовы, их не видно; готовая плавно проступает, везде одинаково ---------- */
  const pics = $('.dev, img').filter(x => x.matches('.dev') || !x.closest('.dev, .logo')), hosts = new Map()
  // ждём и корпус, и кадр на экране, чтобы касса проступала целиком; дольше трёх секунд не ждём
  const ready = p => { const im = p.matches('img') ? [p] : $('img', p); im.forEach(i => { i.loading = 'eager' }); $('video', p).forEach(v => im.push(Object.assign(new Image(), { src: v.poster })))
    return Promise.race([Promise.all(im.map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 3000))]) }
  const lit = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; lit.unobserve(e.target); hosts.get(e.target).forEach(p => ready(p).then(() => p.classList.add('ok'))) }))
  pics.forEach(p => { const h = p.closest('[data-gal]') || p; if (!hosts.has(h)) { hosts.set(h, []); lit.observe(h) } hosts.get(h).push(p) })

  /* ---------- появление: заголовки поднимаются из размытия, блоки всплывают по очереди ----------
     Видимость зависит только от места на экране, поэтому назад всё идёт так же. Положение читаем
     при загрузке и смене размера, во время прокрутки только арифметика. Видео не размываем. */
  const items = []; let H = 1, max = 0, wrote = -1
  // размытие только из этих ступеней: под каждую новую силу видеокарта собирает отдельную программу, это рывок до 500 мс.
  const BLUR = [0, 1, 2, 3, 4.5, 6.5, 9, 11.5, 14], soft = b => BLUR.reduce((a, x) => Math.abs(x - b) < Math.abs(a - b) ? x : a)
  const top = el => { let t = 0; for (; el; el = el.offsetParent) t += el.offsetTop; return t } // offsetTop не учитывает translate и scale
  if (motion) {
    $('[data-r]').forEach(el => { const h = el.dataset.r === 'h'; items.push({ el, h, d: parseFloat(el.style.getPropertyValue('--d')) || 0, dy: h ? 60 : 72, blur: h && !el.closest('.final') ? 14 : 0, sc: h ? 1 : .96, k: -1, y0: 0, y1: 1, o0: 1e9, o1: 1e9 + 1 }) })
    // первый экран уходит вверх: текст размывается, картинка только отстаёт и бледнеет
    $('.hero__t, .phero__t, .us > *, .cat__t').forEach(el => items.push({ el, exit: true, h: true, d: 0, dy: 0, blur: 12, sc: 1, k: -1, y0: -2, y1: -1, o0: .12, o1: .8 }))
    $('.hero .stage, .phero__d, .cat .stage').forEach(el => items.push({ el, exit: true, d: 0, dy: 0, blur: 0, sc: 1, up: -60, k: -1, y0: -2, y1: -1, o0: .3, o1: 1.05 }))
  }
  function measure() {
    H = innerHeight; max = Math.max(1, root.scrollHeight - H)
    for (const it of items) {
      const t = top(it.el), h = it.el.offsetHeight; it.k = -1
      if (it.exit) { const s = it.el.closest('.sec').offsetHeight; it.a = it.o0 * s; it.b = it.o1 * s; continue }
      it.y1 = t - H * (.68 - it.d * .04); it.y0 = it.y1 - H * .3
      if (it.y1 > max - 4) { it.y1 = max - 4; it.y0 = Math.min(it.y0, it.y1 - H * .2) } // низ страницы: всё показано до упора
      it.a = it.h ? t + h - HEAD - 60 : 1e9; it.b = it.h ? t + h - 40 : 1e9 + 1
    }
    says.forEach(s => { const t = top(s.p); s.y0 = t - H * .82; s.y1 = Math.min(t - H * .3, max - 4) }); paint(true)
  }
  function paint(force) {
    const y = scrollY; if (y === wrote && !force) return; wrote = y
    for (const it of items) {
      const i = sm((y - it.y0) / (it.y1 - it.y0)), o = sm((y - it.a) / (it.b - it.a)), k = Math.round((i - o) * 1000) / 1000
      if (k === it.k) continue; it.k = k
      const u = 1 - i, st = it.el.style, v = i * (1 - o), dy = u * it.dy + o * (it.up || -40), bl = soft(Math.max(u, o) * it.blur)
      // ровно 0 браузер не готовит заранее, и первое появление дёргается
      st.opacity = v > .999 ? '' : Math.max(v, .002).toFixed(3); st.translate = Math.abs(dy) < .05 ? '' : `0 ${dy.toFixed(1)}px`
      st.scale = u < .002 || it.sc === 1 ? '' : (it.sc + (1 - it.sc) * i).toFixed(4); st.filter = bl ? `blur(${bl}px)` : ''
    }
    says.forEach(s => { const n = Math.round(clamp((y - s.y0) / (s.y1 - s.y0), 0, 1) * s.w.length); if (n !== s.n) { s.n = n; s.w.forEach((x, i) => x.classList.toggle('on', i < n)) } })
  }
  // большая фраза загорается по словам вслед за прокруткой
  const says = motion ? $('[data-say]').map(p => { const w = p.textContent.trim().split(/ +/).map(t => Object.assign(document.createElement('span'), { textContent: t })); p.replaceChildren(...w.flatMap(s => [s, ' '])); return { p, w, n: -1, y0: 0, y1: 1 } }) : []
  if (motion) {
    // слой заранее получает только то, что рядом с экраном
    const near = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('near', e.isIntersecting)), { rootMargin: '40% 0px' }); items.forEach(it => near.observe(it.el))
    let wait = false; if (lenis) lenis.on('scroll', () => paint()); addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(() => { wait = false; paint() }) } }, { passive: true })
    measure(); addEventListener('resize', measure); addEventListener('load', measure); document.fonts.ready.then(measure)
    let ph = root.scrollHeight; new ResizeObserver(() => { if (root.scrollHeight !== ph) { ph = root.scrollHeight; measure() } }).observe(one('main'))
  }

  // ссылки: внутри страницы едем к месту, на другую страницу уходим под шторку
  const jump = (hash, now) => { const el = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1))); if (!el) return false; go(top(el) - (el.matches('.sec') ? 0 : HEAD + 8), now); return true }
  const path = u => u.pathname.replace(/index\.html$/, '')
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.target) return
    const u = new URL(a.href); if (u.protocol !== location.protocol || u.host !== location.host) return
    if (path(u) === path(location)) { if (u.hash) { if (jump(u.hash)) { e.preventDefault(); closeAll(); history.replaceState(null, '', u.hash) } } else if (!u.search || u.search === location.search) { e.preventDefault(); closeAll(); go(0) } return }
    if (!motion) return
    e.preventDefault(); closeAll(); root.classList.add('leaving'); setTimeout(() => { location.href = a.href }, 540)
  })
  addEventListener('pageshow', e => { if (e.persisted) root.classList.remove('leaving') })
  if (location.hash) addEventListener('load', () => setTimeout(() => jump(location.hash, true), 60))

  /* ---------- меню ---------- */
  const mega = one('.mega'), prod = one('.nav__prod'), burger = one('.burger'), menu = one('.menu'); let mt = 0
  const nav = one('.nav'), pill = one('.nav__pill'), tabs = $('.nav > :is(a, button)'), cur = tabs.find(t => t.hasAttribute('aria-current'))
  const slide = (t, now) => { if (!t) return pill.classList.remove('on'); const fresh = now || !pill.classList.contains('on'); pill.classList.toggle('still', fresh); pill.style.width = t.offsetWidth + 'px'; pill.style.transform = `translateX(${t.offsetLeft}px)`; pill.classList.add('on'); if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.remove('still'))) }
  let over = null // вкладка под курсором важнее текущей
  const home = now => slide(over || (mega.classList.contains('open') ? prod : cur), now === true)
  const setMega = o => { mega.classList.toggle('open', o); mega.inert = !o; prod.setAttribute('aria-expanded', o); home() }
  const setMenu = o => { root.classList.toggle('menu-open', o); menu.inert = !o; burger.setAttribute('aria-expanded', o); burger.setAttribute('aria-label', o ? 'Закрыть меню' : 'Открыть меню'); document.body.style.overflow = o ? 'hidden' : ''; if (lenis) o ? lenis.stop() : lenis.start() }
  function closeAll() { setMega(false); if (root.classList.contains('menu-open')) setMenu(false) }
  const hover = matchMedia('(hover: hover)').matches
  if (hover) { const soon = (o, ms) => () => { clearTimeout(mt); mt = setTimeout(setMega, ms, o) }; prod.addEventListener('pointerenter', soon(true, 90)); mega.addEventListener('pointerenter', () => clearTimeout(mt)); one('.top').addEventListener('pointerleave', soon(false, 220)); $('.nav a, .bar__cta, .bar .logo').forEach(x => x.addEventListener('pointerenter', soon(false, 120)))
    tabs.forEach(t => t.addEventListener('pointerenter', () => { over = t; home() })); nav.addEventListener('pointerleave', () => { over = null; home() }) }
  home(true); document.fonts.ready.then(() => home(true)); addEventListener('resize', () => home(true))
  prod.addEventListener('click', e => { clearTimeout(mt); setMega(hover && e.detail ? true : !mega.classList.contains('open')) })
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.top')) setMega(false) })
  one('.top').addEventListener('focusout', e => { if (e.relatedTarget && !one('.top').contains(e.relatedTarget)) setMega(false) })
  burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')))
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (mega.classList.contains('open')) { setMega(false); prod.focus() } if (root.classList.contains('menu-open')) { setMenu(false); burger.focus() } })
  wide.addEventListener('change', () => closeAll())

  const calm = one('#calm'); calm.checked = !motion
  calm.addEventListener('change', () => { try { localStorage.calm = calm.checked ? '1' : '0' } catch { } location.reload() })

  /* ---------- видео и таймеры работают, только пока их видно ---------- */
  const eyes = new Map(), eye = new IntersectionObserver(es => es.forEach(e => { const f = eyes.get(e.target); f.on = e.isIntersecting; f.fn(f.on) }), { threshold: .15 })
  const watch = (el, fn) => { eyes.set(el, { on: false, fn }); eye.observe(el) }, shown = el => eyes.get(el).on && !document.hidden
  const vids = new Map(), sync = v => { const on = vids.get(v) && shown(v); if (on && v.paused) v.play().catch(() => {}); else if (!on && !v.paused) v.pause() }
  const track = (v, want) => { vids.set(v, want); watch(v, () => sync(v)) }, want = (v, on) => { vids.set(v, on); sync(v) }
  document.addEventListener('visibilitychange', () => { vids.forEach((_, v) => sync(v)) })

  // сцена с устройствами: выбранное впереди, остальные отходят назад
  $('.stage').forEach(st => {
    const devs = $('.dev', st), ctl = $(`[data-for="${st.id}"] [data-i]`), cap = one('.stage__cap', st), links = $('.mega__card'); let cur = -1, timer = 0
    devs.forEach(d => track(one('video', d), false)); watch(st, () => {})
    const show = i => {
      if (i === cur) return; cur = i; clearTimeout(timer)
      devs.forEach((d, k) => { const v = one('video', d); d.dataset.slot = (k - i + devs.length) % devs.length; if (k === i && v.readyState) v.currentTime = 0; want(v, k === i && motion) })
      ctl.forEach((c, k) => { c.matches('button') ? c.setAttribute('aria-pressed', k === i) : c.classList.toggle('on', k === i) })
      if (cap) { cap.href = links[i].getAttribute('href'); one('b', cap).textContent = links[i].querySelector('b').firstChild.textContent; one('small', cap).textContent = links[i].lastElementChild.textContent }
      if (cap && motion) tick()
    }
    const tick = () => { clearTimeout(timer); timer = setTimeout(() => { if (shown(st)) show((cur + 1) % devs.length); else tick() }, 9000) }
    ctl.forEach((c, k) => { c.addEventListener(c.matches('a') ? 'pointerenter' : 'click', () => show(k)); c.addEventListener('focus', () => c.matches(':focus-visible') && show(k)) })
    devs.forEach((d, k) => d.addEventListener('click', () => { if (k !== cur) show(k); else if (cap) cap.click(); else ctl[k]?.click() }))
    show(+st.dataset.stage)
  })
  // карточки программ и блок услуг: видео идёт, пока карточка на экране
  $('.prog video, .srv video, .kit video').forEach(v => track(v, motion))
  // первый экран продукта: видео с кнопкой паузы
  $('.phero__d').forEach(d => { const v = one('video', d), b = one('.pause', d); track(v, motion); const s = () => { b.classList.toggle('off', v.paused); b.setAttribute('aria-label', v.paused ? 'Включить видео' : 'Остановить видео') }; v.addEventListener('play', s); v.addEventListener('pause', s); s(); b.addEventListener('click', () => want(v, v.paused)) })
  // шаги и видео идут вместе
  $('[data-way]').forEach(w => {
    const v = one('video', w), st = $('.step', w), t = st.map(s => +s.dataset.t), bars = st.map(s => one('.step__bar', s)); let cur = -1, raf = 0
    track(v, motion); v.preload = 'metadata'
    const draw = () => { const n = v.currentTime, i = Math.max(0, t.findLastIndex(x => n >= x - .02)); if (i !== cur) { st.forEach((s, k) => s.classList.toggle('on', k === i)); if (cur >= 0) bars[cur].style.transform = ''; cur = i } const e = t[i + 1] || v.duration || t[i] + 3; bars[i].style.transform = `scaleX(${clamp((n - t[i]) / (e - t[i]), 0, 1).toFixed(3)})` }
    const loop = () => { draw(); raf = v.paused ? 0 : requestAnimationFrame(loop) }
    v.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(loop) }); v.addEventListener('seeked', draw); draw()
    st.forEach((s, i) => s.addEventListener('click', () => { v.currentTime = t[i] + .01; want(v, true) }))
  })

  /* ---------- переключатели ---------- */
  $('[data-prob]').forEach(p => { const b = $('button', p), s = $('.prob__s', p); let cur = 0, timer = 0
    const show = i => { cur = i; press(b, i); s.forEach((x, k) => x.classList.toggle('on', k === i)); run() }, run = () => { clearTimeout(timer); const on = motion && shown(p); p.classList.toggle('run', on); if (on) timer = setTimeout(() => show((cur + 1) % b.length), 7000) }
    watch(p, run); b.forEach((x, i) => x.addEventListener('click', () => show(i))); document.addEventListener('visibilitychange', run) })
  $('.tabs[data-for]').forEach(t => { const b = $('button', t), s = $('#' + t.dataset.for + ' > *'); b.forEach((x, i) => x.addEventListener('click', () => { press(b, i); s.forEach((q, k) => q.classList.toggle('on', k === i)) })) })
  $('[data-theme]').forEach(p => { const b = $('button', p), s = $('.scr', p); b.forEach((x, i) => x.addEventListener('click', () => { if (s[i].classList.contains('on')) return; press(b, i); s.forEach((q, k) => { q.classList.toggle('old', q.classList.contains('on')); q.classList.toggle('on', k === i); q.classList.toggle('go', k === i) }) })) })
  $('[data-qa]').forEach(u => { const li = $('li', u); li.forEach(l => one('button', l).addEventListener('click', () => { const o = !l.classList.contains('on'); li.forEach(x => { const on = x === l && o; x.classList.toggle('on', on); one('button', x).setAttribute('aria-expanded', on); one('.qa__a', x).inert = !on }) })); li.forEach(l => { one('.qa__a', l).inert = !l.classList.contains('on') }) })

  /* ---------- галерея: зажал мышью и тянешь, отпустил, и она докатывается сама ---------- */
  $('[data-gal]').forEach(g => {
    let on = false, x0 = 0, s0 = 0, pos = 0, v = 0, px = 0, pt = 0, raf = 0, moved = false
    const lim = () => g.scrollWidth - g.clientWidth, stop = () => { cancelAnimationFrame(raf); raf = 0 }
    g.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button === 1) return; stop(); on = true; moved = false; x0 = px = e.clientX; s0 = pos = g.scrollLeft; v = 0; pt = e.timeStamp; g.setPointerCapture(e.pointerId); g.classList.add('drag') })
    g.addEventListener('pointermove', e => { if (!on) return; const dt = e.timeStamp - pt; if (dt > 0) { v = v * .6 + (px - e.clientX) / dt * .4; px = e.clientX; pt = e.timeStamp } if (Math.abs(e.clientX - x0) > 4) moved = true; pos = clamp(s0 + x0 - e.clientX, 0, lim()); g.scrollLeft = pos })
    const up = e => { if (!on) return; on = false; g.classList.remove('drag'); if (e.timeStamp - pt > 90) v = 0; if (!motion || Math.abs(v) < .05) return; let last = performance.now()
      const f = t => { const dt = Math.min(t - last, 40); last = t; pos = clamp(pos + v * dt, 0, lim()); v *= Math.pow(.996, dt); g.scrollLeft = pos; raf = Math.abs(v) > .02 && pos > 0 && pos < lim() ? requestAnimationFrame(f) : 0 }; raf = requestAnimationFrame(f) }
    g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up); g.addEventListener('wheel', stop, { passive: true }); g.addEventListener('keydown', stop)
    g.addEventListener('contextmenu', e => { if (moved) e.preventDefault() }); g.addEventListener('dragstart', e => e.preventDefault())
  })

  /* ---------- во что обходится очередь ---------- */
  const fmt = n => Math.round(n).toLocaleString('ru-RU'), plural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2]
  $('[data-cost]').forEach(c => {
    const inp = $('.num input', c), val = i => clamp(Math.round(+i.value.replace(/\D/g, '')) || 0, +i.dataset.min, +i.dataset.max), out = one('[data-sum]', c); let at = 0, raf = 0
    const run = () => {
      const [g, p, d] = inp.map(val), sum = g * p * d; inp.forEach(i => { i.style.width = Math.max(i.value.length, 1) + 'ch' })
      $('[data-w]', c).forEach(w => { const i = w.dataset.of ? c.elements[w.dataset.of] : w.previousElementSibling.querySelector('input'); w.textContent = plural(val(i), w.dataset.w.split('|')) })
      one('[data-year]', c).textContent = fmt(sum * 12); const from = at, t0 = performance.now(); cancelAnimationFrame(raf)
      const f = t => { const k = motion && from ? clamp((t - t0) / 500, 0, 1) : 1; at = from + (sum - from) * (1 - Math.pow(1 - k, 3)); out.textContent = fmt(at); if (k < 1) raf = requestAnimationFrame(f) }; f(t0)
    }
    inp.forEach(i => { i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 4); run() }); i.addEventListener('blur', () => { i.value = val(i); run() }); i.addEventListener('focus', () => i.select())
      i.addEventListener('keydown', e => { const k = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (k) { e.preventDefault(); add(i, k * i.nextElementSibling.dataset.by) } }) })
    const add = (i, by) => { i.value = clamp(val(i) + by, +i.dataset.min, +i.dataset.max); run() }
    // кнопку можно держать
    $('.num button', c).forEach(b => { const i = one('input', b.parentElement); let t = 0; const off = () => clearTimeout(t), rep = ms => { t = setTimeout(() => { add(i, +b.dataset.by); rep(70) }, ms) }
      b.addEventListener('click', () => add(i, +b.dataset.by)); b.addEventListener('pointerdown', e => { if (!e.button) rep(420) });['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, off)); b.addEventListener('contextmenu', e => e.preventDefault()) })
    run()
  })

  /* ---------- свой выпадающий список поверх обычного select ---------- */
  $('[data-sel]').forEach((sel, n) => {
    const box = document.createElement('div'), id = 'sel' + n, opt = [...sel.options], lab = sel.closest('label'); box.className = 'sel'
    box.innerHTML = `<button type="button" class="sel__b" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}"><span></span><svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><ul class="sel__l" id="${id}" role="listbox" inert></ul>`
    const b = one('button', box), ul = one('ul', box), txt = one('span', b), li = opt.map((o, i) => Object.assign(document.createElement('li'), { id: id + '-' + i, textContent: o.textContent })); let act = 0, open = false, word = '', wt = 0
    li.forEach(l => l.setAttribute('role', 'option')); ul.append(...li); const name = lab.firstChild.textContent.trim(); ul.setAttribute('aria-label', name)
    // label внутри себя перехватывает нажатия, поэтому список живёт в обычном блоке
    const wrap = document.createElement('div'); wrap.className = 'fld'; const cap = document.createElement('span'); cap.textContent = name; cap.id = id + 'n'; lab.replaceWith(wrap); sel.hidden = true; wrap.append(cap, box, sel); b.setAttribute('aria-labelledby', cap.id + ' ' + id + 'v'); txt.id = id + 'v'
    const mark = i => { act = clamp(i, 0, li.length - 1); li.forEach((l, k) => l.classList.toggle('act', k === act)); b.setAttribute('aria-activedescendant', open ? li[act].id : ''); if (open) { const l = li[act]; if (l.offsetTop < ul.scrollTop) ul.scrollTop = l.offsetTop - 8; else if (l.offsetTop + l.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = l.offsetTop + l.offsetHeight - ul.clientHeight + 8 } }
    const show = () => { txt.textContent = opt[sel.selectedIndex].textContent; li.forEach((l, k) => l.setAttribute('aria-selected', k === sel.selectedIndex)) }
    const set = o => { open = o; if (o) { const r = b.getBoundingClientRect(), need = Math.min(ul.scrollHeight, 320) + 16; box.classList.toggle('up', innerHeight - r.bottom < need && r.top - HEAD > need) } box.classList.toggle('open', o); ul.inert = !o; b.setAttribute('aria-expanded', o); mark(sel.selectedIndex) }
    const pick = i => { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); set(false) }
    sel.addEventListener('change', show); b.addEventListener('click', () => set(!open)); cap.addEventListener('click', () => b.focus())
    li.forEach((l, i) => { l.addEventListener('pointermove', () => mark(i)); l.addEventListener('click', () => { pick(i); b.focus() }) })
    b.addEventListener('blur', e => { if (!box.contains(e.relatedTarget)) set(false) }); ul.addEventListener('pointerdown', e => e.preventDefault())
    b.addEventListener('keydown', e => {
      const k = e.key, step = { ArrowDown: 1, ArrowUp: -1, Home: -99, End: 99 }[k]
      if (step) { e.preventDefault(); if (!open) set(true); else mark(act + step) }
      else if (open && (k === 'Enter' || k === ' ')) { e.preventDefault(); pick(act) } else if (open && k === 'Escape') { e.preventDefault(); e.stopPropagation(); set(false) } else if (open && k === 'Tab') pick(act)
      else if (k.length === 1 && k !== ' ' && !e.ctrlKey && !e.metaKey) { clearTimeout(wt); wt = setTimeout(() => { word = '' }, 700); word += k.toLowerCase(); const i = opt.findIndex(o => o.textContent.toLowerCase().startsWith(word)); if (i >= 0) { if (!open) set(true); mark(i) } }
    })
    show()
  })

  /* ---------- поле само растёт под текст, ручкой снизу его можно растянуть или сузить ---------- */
  $('[data-grow]').forEach(t => {
    const MIN = 64, MAX = 420, grip = document.createElement('i'), box = document.createElement('span'); box.className = 'grow'; t.replaceWith(box); box.append(t, grip); grip.className = 'grip'; grip.title = 'Потяните, чтобы изменить высоту'; let own = 0
    // own: высота, которую поставил человек; tight: он сузил поле меньше текста, тогда оно не растёт, а прокручивается
    let tight = false; const need = () => { t.style.height = '0'; return t.scrollHeight + t.offsetHeight - t.clientHeight }
    const fit = () => { const n = need(), h = !own ? clamp(n, 80, 280) : tight ? own : clamp(n, own, Math.max(own, 280)); t.style.height = h + 'px'; t.style.overflowY = n > h + 1 ? 'auto' : 'hidden' }
    t.addEventListener('input', fit); t.addEventListener('fit', fit); addEventListener('resize', fit); document.fonts.ready.then(fit); fit()
    let y0 = 0, h0 = 0, on = false; const up = () => { on = false }
    grip.addEventListener('pointerdown', e => { e.preventDefault(); on = true; y0 = e.clientY; h0 = t.offsetHeight; grip.setPointerCapture(e.pointerId) })
    grip.addEventListener('pointermove', e => { if (on) { own = clamp(h0 + e.clientY - y0, MIN, MAX); tight = own < need(); fit() } })
    grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); grip.addEventListener('dblclick', () => { own = 0; fit() }); grip.addEventListener('click', e => e.preventDefault())
  })

  /* ---------- форма: сайт пока черновик, ничего не отправляем ---------- */
  $('[data-form]').forEach(f => { const q = new URLSearchParams(location.search), p = q.get('p'), t = q.get('t'), sel = f.elements.p, txt = f.elements.text
    if (p && [...sel.options].some(o => o.value === p)) { sel.value = p; sel.dispatchEvent(new Event('change')) }
    if (t) { txt.value = t.slice(0, 200); txt.dispatchEvent(new Event('fit')) }
    const bad = (el, m) => { el.classList.toggle('bad', !!m); el.setAttribute('aria-invalid', !!m); el.nextElementSibling.textContent = m; return !!m }, name = f.elements.name, tel = f.elements.tel
    const check = () => [bad(name, name.value.trim() ? '' : 'Напишите имя'), bad(tel, tel.value.replace(/\D/g, '').length >= 10 ? '' : 'Напишите телефон полностью, 10 цифр или больше')]
    f.addEventListener('input', e => { if (e.target.classList.contains('bad')) check() })
    f.addEventListener('submit', e => { e.preventDefault(); const b = check(); one('.form__n', f).textContent = ''; if (b.some(Boolean)) return (b[0] ? name : tel).focus(); one('.form__n', f).textContent = 'Это черновик сайта. Заявка заполнена верно, но пока никуда не отправляется.' }) })

  // картинки ниже декодируем заранее, чтобы первая прокрутка не дёргалась
  addEventListener('load', () => setTimeout(async () => { for (const p of pics) await ready(p) }, 500))
})()
