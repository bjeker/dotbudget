// "Spending orbit": free spending as a little solar system.
// One ring per day (newest closest to the centre) and one planet per purchase.
// It rotates slowly, can be dragged or flicked, and tapping selects a day or purchase.

(() => {
  const dialog = $('#graph');
  const orbit = $('#orbit');
  const list = $('#ginfo');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- What is shown ----
  let days = []; // [{ date, items, sum, label }]
  let selectedDay = null; // index into days
  let selectedId = null; // transaction id

  // ---- Motion ----
  let spin = 0; // degrees added by dragging (all rings together)
  let drift = 0; // degrees of idle rotation (inner rings move faster)
  let velocity = 0; // degrees per millisecond after a flick
  let drag = null; // { angle, time, x, y } while a finger is down
  let dragged = false; // true once a press has turned into a spin
  let frameId;
  let lastFrameTime = 0;

  // Groups the shown period's spending by day
  function collectDays() {
    const period = S.periods[S.view];
    const spending = period.tx.filter((t) => t.type === 'out');
    const dates = [...new Set(spending.map((t) => t.date))].sort().reverse();

    days = dates.map((day) => {
      const items = spending.filter((t) => t.date === day).sort((a, b) => b.amt - a.amt);
      const weekday = date(day).toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
      return { date: day, items, sum: sumAmounts(items), label: weekday + ' ' + date(day).getDate() };
    });
    $('#gtitle').textContent = `Free spending · ${monthDay(period.start)} – ${monthDay(periodEnd(S.view))}`;
  }

  // ---- Drawing ----

  const shorten = (name) => (name.length > 12 ? name.slice(0, 11) + '…' : name);

  // A focusable, tappable SVG group
  const node = (attributes, label, content, pressed) =>
    `<g class="node" role="button" tabindex="0" aria-label="${escapeHtml(label)}" ` +
    `aria-pressed="${!!pressed}" ${attributes}>${content}</g>`;

  function draw() {
    const total = days.reduce((sum, day) => sum + day.sum, 0);
    const count = days.length;
    const gap = count > 1 ? Math.min(55, 95 / (count - 1)) : 0;
    const crowded = count > 3;
    const largest = Math.max(1, ...days.flatMap((day) => day.items.map((t) => t.amt)));
    const radiusOf = (k) => (count === 1 ? 125 : 75 + k * gap);

    let rings = '';
    let labels = '';
    let planets = '';

    days.forEach((day, k) => {
      const radius = radiusOf(k);
      const isSelected = selectedDay === k;
      const dimmed = selectedDay != null && !isSelected;

      rings +=
        `<circle class="ring ${isSelected ? 'lit' : ''}" r="${radius}"/>` +
        node(`data-day="${k}"`, `${day.label}, ${formatMoney(day.sum)}`, `<circle class="hit" r="${radius}"/>`, isSelected);

      // With many days the labels would collide, so only the ends and the selection are named
      const isEnd = selectedDay == null && (k === 0 || k === count - 1);
      if (!crowded || isSelected || isEnd) {
        labels +=
          `<g class="tag-day" opacity="${dimmed ? 0.35 : 1}">` +
          `<rect x="-25" y="${-radius - 8}" width="50" height="16" rx="8"/>` +
          `<text y="${-radius + 4}">${day.label}</text></g>`;
      }

      const itemCount = day.items.length;
      day.items.forEach((t, j) => {
        // Spread evenly around the ring, offsetting alternate rings
        const angle = -90 + ((j + 1) * 360) / (itemCount + 1) + (k % 2) * 35;
        const isPicked = selectedId === t.id;
        const size = (crowded ? 4 : 7) + Math.sqrt(t.amt / largest) * (crowded ? 6 : 12);
        const showName = isPicked || (!crowded && itemCount < 7) || (isSelected && itemCount < 9);

        const content =
          `<g class="pop" style="animation-delay:${(k + j) * 35}ms" opacity="${dimmed ? 0.25 : 1}">` +
          `<circle cx="0" cy="0" r="${Math.max(size, 13)}" fill="transparent"/>` +
          `<circle cx="0" cy="0" r="${size}" class="planet ${isPicked ? 'sel' : ''}"/>` +
          (showName ? `<text class="name" x="0" y="${size + 13}">${escapeHtml(shorten(t.name))}</text>` : '') +
          '</g>';
        planets += node(
          `data-tx-id="${t.id}" data-a="${angle}" data-r="${radius}" data-k="${k}"`,
          `${t.name} ${formatMoney(t.amt)}, ${day.label}`,
          content,
          isPicked,
        );
      });
    });

    orbit.innerHTML =
      `<svg viewBox="-195 -195 390 390">${rings}${labels}${centre(total)}${planets}</svg>`;
    placePlanets();
    drawList();
  }

  // The middle of the orbit shows the selected purchase, the selected day, or the total
  function centre(total) {
    const picked = days.flatMap((day) => day.items).find((t) => t.id === selectedId);
    let value = total;
    let label = 'spent';
    if (picked) {
      value = picked.amt;
      label = shorten(picked.name);
    } else if (selectedDay != null) {
      value = days[selectedDay].sum;
      label = days[selectedDay].label;
    }

    const smaller = value >= 1e7 ? 'style="font-size:13px"' : '';
    return node(
      'data-reset',
      `${label} ${formatMoney(value)}`,
      `<circle class="core" r="52"/>` +
        `<text y="1" class="sum" ${smaller}>${formatMoney(value)}</text>` +
        `<text y="19" class="dim">${escapeHtml(label)}</text>`,
    );
  }

  function drawList() {
    const shown = selectedDay == null ? days : [days[selectedDay]];
    const row = (t) =>
      `<button class="row ${selectedId === t.id ? 'hit' : ''}" data-tx-id="${t.id}">` +
      `<span>${escapeHtml(t.name)}</span><b>${formatMoney(t.amt)}</b></button>`;

    list.innerHTML =
      shown
        .map(
          (day) =>
            `<div class="day mono"><span>${day.label}</span><span>${formatMoney(day.sum)}</span></div>` +
            day.items.map(row).join(''),
        )
        .join('') || '<div class="empty">No free spending this period yet.</div>';
  }

  // ---- Animation ----

  // Moves each planet to its current angle, without redrawing
  function placePlanets() {
    for (const planet of orbit.querySelectorAll('[data-a]')) {
      const { a, r, k } = planet.dataset;
      const ringSpeed = Math.max(0.35, 1 - k * 0.18);
      const radians = ((+a + spin + drift * ringSpeed) * Math.PI) / 180;
      const x = +(Math.cos(radians) * r).toFixed(1);
      const y = +(Math.sin(radians) * r).toFixed(1);
      planet.setAttribute('transform', `translate(${x} ${y})`);
    }
  }

  function animate(now) {
    if (!dialog.open) return;
    const elapsed = Math.min(50, now - lastFrameTime || 16);
    lastFrameTime = now;

    if (!drag) {
      spin += velocity * elapsed;
      velocity *= Math.pow(0.997, elapsed);
      if (Math.abs(velocity) < 0.002) velocity = 0;

      // Hold still while something is selected or focused, so it can be read
      const reading = selectedId || selectedDay != null || orbit.querySelector(':focus-visible');
      if (!reducedMotion.matches && !reading) drift += elapsed * 0.006;
    }
    placePlanets();
    frameId = requestAnimationFrame(animate);
  }

  // ---- Dragging to spin ----

  // Angle of the pointer around the centre of the orbit, in degrees
  function pointerAngle(event) {
    const box = orbit.querySelector('svg').getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  orbit.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    drag = { angle: pointerAngle(event), time: event.timeStamp, x: event.clientX, y: event.clientY };
    dragged = false;
    velocity = 0;
  });

  addEventListener('pointermove', (event) => {
    if (!drag || !event.isPrimary) return;
    // Ignore tiny movements so taps still work
    if (!dragged && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;

    const angle = pointerAngle(event);
    const delta = ((angle - drag.angle + 540) % 360) - 180; // shortest way round
    const elapsed = Math.max(8, event.timeStamp - drag.time);
    dragged = true;
    spin += delta;
    velocity = Math.max(-1, Math.min(1, delta / elapsed));
    drag.angle = angle;
    drag.time = event.timeStamp;
    placePlanets();
  });

  function release(event) {
    // No flick if the finger had already stopped
    if (drag && (event.timeStamp - drag.time > 80 || reducedMotion.matches)) velocity = 0;
    drag = null;
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  // A spin must not count as a tap
  dialog.addEventListener(
    'click',
    (event) => {
      if (dragged && orbit.contains(event.target)) {
        event.stopImmediatePropagation();
        dragged = false;
      }
    },
    true,
  );

  // ---- Selecting ----

  // Handles taps in both the orbit and the list, and Enter / Space in the orbit
  function select(event) {
    const target = event.target.closest('[data-day],[data-tx-id],[data-reset]');
    if (!target) return;
    const fromOrbit = orbit.contains(target);
    const { txId, day } = target.dataset;
    let focusSelector;

    if (txId) {
      selectedId = selectedId === txId ? null : txId;
      selectedDay = selectedId ? days.findIndex((d) => d.items.some((t) => t.id === txId)) : null;
      focusSelector = `[data-tx-id="${txId}"]`;
    } else if (day) {
      selectedDay = selectedDay === +day && !selectedId ? null : +day;
      selectedId = null;
      focusSelector = `[data-day="${+day}"]`;
    } else {
      selectedDay = selectedId = null;
      focusSelector = '[data-reset]';
    }

    draw();
    if (fromOrbit && txId) window.meow?.();
    // Redrawing loses keyboard focus, so put it back
    if (event.type === 'keydown') orbit.querySelector(focusSelector)?.focus();
  }

  dialog.addEventListener('click', select);
  orbit.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(event);
    }
  });

  // ---- Opening and closing ----

  $('#gclose').onclick = () => dialog.close();

  $('#barcode').onclick = () => {
    spin = drift = velocity = lastFrameTime = 0;
    dragged = false;
    selectedDay = selectedId = null;
    collectDays();
    draw();
    dialog.showModal();
    dialog.scrollTop = 0;
    cancelAnimationFrame(frameId);
    frameId = requestAnimationFrame(animate);
  };
})();
