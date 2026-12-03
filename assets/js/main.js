/* HappyMax Auto Detailing — interactions */
(() => {
  'use strict';

  const TZ = 'Pacific/Honolulu';

  // Booking requests go to the Edge Function `detailing-lead`, which saves
  // them and posts a card to the team's Telegram group.
  const ENDPOINT = 'https://fujjzktpumaxnyofsszy.supabase.co/functions/v1/detailing-lead';
  const PHONE = '(808) 452-0002';

  // Google Ads conversions (account 547-101-0195). The Google tag itself is
  // loaded in index.html; if it is blocked, tracking is skipped silently.
  const ADS = {
    booking: 'AW-18574028512/m8ZLCMD6q8MdEODd5JhF', // "Заявка с формы сайта"
    contact: 'AW-18574028512/ZuRnCMP6q8MdEODd5JhF', // "Нажатие на телефон на сайте"
  };
  const trackConversion = (sendTo, value) => {
    if (typeof window.gtag !== 'function') return;
    const params = { send_to: sendTo };
    if (value) { params.value = value; params.currency = 'USD'; }
    try { window.gtag('event', 'conversion', params); } catch (err) { /* never break the page */ }
  };

  // Prices: market medians for Oʻahu (competitor research, Nov 2026),
  // rounded to the nearest $10 where the median was an odd number.
  // A number is one price for every vehicle; an object is priced by size;
  // null means "by estimate". Every price shown on the page is filled in
  // from this table through [data-price], so this is the only place to edit.
  // Express: $150 for every size, set by the owner on 3 Dec 2026.
  const SERVICES = {
    express:         { name: 'Standard Express Car Wash',          price: 150 },
    full:            { name: 'Full Interior & Exterior Detailing', price: { sedan: 300, suv: 420, truck: 420 } },
    interior:        { name: 'Interior Deep Cleaning',             price: 249 },
    polish:          { name: 'Paint Polishing',                    price: 350 },
    ceramic:         { name: 'Ceramic Coating · 1–3 yr',           price: 699 },
    ceramic5:        { name: 'Ceramic Coating · 5 yr',             price: 900 },
    engine:          { name: 'Engine Cleaning',                    price: 75 },
    pet:             { name: 'Pet Hair Removal',                   price: 100 },
    refresh:         { name: 'Interior Refresh',                   price: 75 },
    headlight:       { name: 'Headlight Restoration',              price: 100 },
    tint_carbon:     { name: 'Tint · full car, carbon film',       price: 300 },
    tint_ceramic:    { name: 'Tint · full car, ceramic film',      price: 400 },
    tint_ir:         { name: 'Tint · full car, IR ceramic film',   price: 525 },
    tint_front:      { name: 'Tint · front two windows',           price: 160 },
    tint_windshield: { name: 'Tint · windshield, clear film',      price: 190 },
    tint_strip:      { name: 'Tint · windshield sun strip',        price: 69 },
    tint_sunroof:    { name: 'Tint · sunroof',                     price: 135 },
    tint_rear:       { name: 'Tint · rear windows only',           price: null },
    tint_truck:      { name: 'Tint · pickup truck',                price: 450 },
    tint_removal:    { name: 'Old tint removal',                   price: 150 },
    // Boats: every job is quoted (length, type, harbor), so no prices here.
    boat_wash:       { name: 'Boat · wash-down',                   price: null, boat: true },
    boat_gelcoat:    { name: 'Boat · gelcoat polish & wax',        price: null, boat: true },
    boat_interior:   { name: 'Boat · interior & cabin cleaning',   price: null, boat: true },
    boat_teak:       { name: 'Boat · teak, stainless & canvas',    price: null, boat: true },
  };
  const SIZES = { sedan: 'Sedan / Coupe', suv: 'SUV / Crossover', truck: 'Truck / Van' };

  const priceOf = (id, size) => {
    const p = SERVICES[id] ? SERVICES[id].price : null;
    return p && typeof p === 'object' ? p[size] : p;
  };

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const money = (n) => '$' + n.toLocaleString('en-US');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Honolulu date helpers ---------- */
  const hst = (() => {
    const o = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date()).forEach((p) => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day };
  })();
  // Calendar days are kept as UTC-noon dates so weekday math never drifts.
  const addDays = (date, n) => new Date(date.getTime() + n * 864e5);
  const isoDay = (date) => date.toISOString().slice(0, 10);
  const fromIso = (s) => new Date(s + 'T12:00:00Z');
  const fmtDay = (date) => date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

  const today = new Date(Date.UTC(hst.y, hst.m - 1, hst.d, 12));
  const tomorrow = addDays(today, 1);

  $('#year').textContent = hst.y;

  /* ---------- Header, mobile dock ---------- */
  const header = $('#header');
  const dock = $('.dock');
  const hero = $('.hero');
  let bookVisible = false;

  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('scrolled', y > 12);
    dock.classList.toggle('show', y > hero.offsetHeight * 0.6 && !bookVisible);
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { bookVisible = en.isIntersecting; onScroll(); }, { threshold: 0.05 })
      .observe($('#book'));
  }
  onScroll();

  /* ---------- Phone / text taps ---------- */
  document.addEventListener('click', (e) => {
    const link = e.target.closest ? e.target.closest('a[href^="tel:"], a[href^="sms:"]') : null;
    if (link) trackConversion(ADS.contact);
  });

  /* ---------- Our work: tap a photo to see it bigger ---------- */
  const lightbox = $('#lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    const lbImg = $('img', lightbox);
    $$('.g-open').forEach((btn) => btn.addEventListener('click', () => {
      const thumb = $('img', btn);
      lbImg.src = btn.dataset.full;
      lbImg.alt = thumb ? thumb.alt : '';
      lightbox.showModal();
    }));
    // a click on the dark backdrop closes it too
    lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });
  }

  /* ---------- Mobile nav ---------- */
  const toggle = $('.nav-toggle');
  const setNav = (open) => {
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  toggle.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
  $$('#nav a').forEach((a) => a.addEventListener('click', () => setNav(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });

  /* ---------- Scroll spy ---------- */
  const navLinks = $$('#nav a[href^="#"]:not(.nav-book)');
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach((s) => spy.observe(s));
  }

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    // small stagger between siblings
    reveals.forEach((el) => {
      const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
      const i = sibs.indexOf(el);
      if (i > 0) el.style.transitionDelay = Math.min(i, 5) * 70 + 'ms';
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Hero counters ---------- */
  const countUp = (el) => {
    const target = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    const t0 = performance.now();
    const dur = 1500;
    const step = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      const v = target * (1 - Math.pow(1 - p, 3));
      el.textContent = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if (!reduceMotion) {
    $$('[data-count]').forEach((el) => {
      el.textContent = '0';
      setTimeout(() => countUp(el), 650);
    });
  }

  /* ---------- Prices + booking estimate ---------- */
  const form = $('#bookForm');
  const f = form.elements;
  const success = $('#bookSuccess');
  const svcField = $('#svcField');
  const formError = $('#formError');
  const submitBtn = $('#bookSubmit');
  const submitLabel = $('#bookSubmitLabel');
  let size = 'sedan';

  const picked = () => $$('input[name="services"]:checked', form)
    .filter((c) => SERVICES[c.value])
    .map((c) => ({ id: c.value, label: SERVICES[c.value].name, price: priceOf(c.value, size), boat: !!SERVICES[c.value].boat }));

  // What the request is for: the car size, "Boat / yacht", or both.
  const vehicleLabel = (lines) => {
    const boats = lines.filter((l) => l.boat).length;
    if (!boats) return SIZES[size];
    return boats === lines.length ? 'Boat / yacht' : `${SIZES[size]} + boat`;
  };

  const updateSummary = () => {
    const lines = picked();
    const priced = lines.filter((l) => l.price != null);
    const total = priced.reduce((sum, l) => sum + l.price, 0);
    const hasQuote = priced.length < lines.length;

    $('#sumPlan').textContent = !lines.length ? 'Pick your services'
      : lines.length === 1 ? lines[0].label : `${lines.length} services`;
    $('#sumSize').textContent = vehicleLabel(lines);
    $('#sumLines').replaceChildren(...lines.map((l) => {
      const li = document.createElement('li');
      const a = document.createElement('span');
      const b = document.createElement('span');
      a.textContent = l.label;
      b.textContent = l.price != null ? money(l.price) : 'Estimate';
      li.append(a, b);
      return li;
    }));
    $('#sumLabel').textContent = hasQuote && priced.length ? 'From · plus estimate' : 'From';
    $('#sumTotal').textContent = priced.length ? money(total) : lines.length ? 'Estimate' : '—';
    return { lines, total: priced.length ? total : null };
  };

  // [data-price="id"] shows that service's price; with data-size it is pinned
  // to one vehicle size, without it it follows the size picked in the form.
  const paintPrices = () => {
    $$('[data-price]').forEach((el) => {
      const p = priceOf(el.dataset.price, el.dataset.size || size);
      if (p != null) el.textContent = p.toLocaleString('en-US');
    });
  };

  const setSize = (s) => {
    size = SIZES[s] ? s : 'sedan';
    $$('input[name="size"]').forEach((r) => { r.checked = r.value === size; });
    paintPrices();
    updateSummary();
  };

  $$('input[name="size"]').forEach((r) => r.addEventListener('change', () => setSize(r.value)));

  // "Book …" buttons tick the matching service in the form.
  $$('[data-pick]').forEach((btn) => btn.addEventListener('click', () => {
    const box = form.querySelector(`input[name="services"][value="${btn.dataset.pick}"]`);
    if (box) { box.checked = true; svcField.classList.remove('invalid'); updateSummary(); }
  }));

  form.addEventListener('change', (e) => {
    if (e.target.name === 'services') { svcField.classList.remove('invalid'); updateSummary(); }
  });

  /* ---------- Booking form ---------- */
  f.date.min = isoDay(addDays(today, 1));
  f.date.value = isoDay(tomorrow);

  const digits = (v) => v.replace(/\D/g, '');
  const phone10 = (v) => {
    const d = digits(v);
    return d.length === 11 && d[0] === '1' ? d.slice(1) : d;
  };
  const validPhone = (v) => /^[2-9]\d{2}[2-9]\d{6}$/.test(phone10(v));
  const prettyPhone = (v) => phone10(v).replace(/^(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

  f.phone.addEventListener('blur', () => {
    if (validPhone(f.phone.value)) f.phone.value = prettyPhone(f.phone.value);
  });

  const clearError = (e) => {
    const field = e.target.closest('.field');
    if (field) field.classList.remove('invalid');
    formError.hidden = true;
  };
  form.addEventListener('input', clearError);
  form.addEventListener('change', clearError);

  const setBusy = (busy) => {
    submitBtn.disabled = busy;
    submitBtn.setAttribute('aria-busy', String(busy));
    submitLabel.textContent = busy ? 'Sending…' : 'Send my request';
  };

  const showError = (msg) => {
    formError.textContent = msg;
    formError.hidden = false;
  };

  let sending = false;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;

    const name = f.name.value.trim();
    const day = f.date.value ? fromIso(f.date.value) : null;
    const { lines, total } = updateSummary();
    const checks = [
      [f.name, /\p{L}.*\p{L}/u.test(name)],
      [f.phone, validPhone(f.phone.value)],
      [f.date, !!day && f.date.value >= f.date.min],
      [f.area, !!f.area.value],
    ];
    checks.forEach(([el, ok]) => el.closest('.field').classList.toggle('invalid', !ok));
    svcField.classList.toggle('invalid', !lines.length);

    const bad = checks.find(([, ok]) => !ok);
    if (bad) { bad[0].focus(); return; }
    if (!lines.length) {
      svcField.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      return;
    }

    sending = true;
    setBusy(true);
    formError.hidden = true;

    let ref = '';
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone: prettyPhone(f.phone.value),
          vehicle_size: vehicleLabel(lines),
          services: lines.map(({ label, price }) => ({ label, price })),
          estimate: total,
          date: f.date.value,
          time: f.time.value,
          area: f.area.value,
          notes: f.notes.value.trim(),
          company: f.company.value, // honeypot — the server drops anything that fills it
          page: location.href.slice(0, 300),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showError(data.error || `We couldn’t send your request. Please call or text ${PHONE}.`);
        return;
      }
      ref = data.ref || '';
    } catch (err) {
      showError(`We couldn’t send your request — check your connection, or call or text ${PHONE}.`);
      return;
    } finally {
      sending = false;
      setBusy(false);
    }

    trackConversion(ADS.booking, total);

    $('#sName').textContent = name.split(/\s+/)[0];
    $('#sId').textContent = ref;
    $('#sPhone').textContent = prettyPhone(f.phone.value);
    $('#sWhen').textContent = f.time.value === 'Any time'
      ? fmtDay(day) : `${fmtDay(day)} at ${f.time.value}`;

    form.hidden = true;
    success.hidden = false;
    success.focus({ preventScroll: true });
    success.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  });

  $('#bookAgain').addEventListener('click', () => {
    form.reset();
    f.date.value = isoDay(tomorrow);
    svcField.classList.remove('invalid');
    formError.hidden = true;
    setSize('sedan');
    success.hidden = true;
    form.hidden = false;
    f.name.focus();
  });

  setSize('sedan');
})();
