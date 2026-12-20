/* Daily Learning: a swipeable card deck.
   Swipe or drag right = "Got it", left = "Review again" (the card comes back at the end).
   Buttons and the arrow keys do the same. The popup opens once per visit: again after the tab is closed, not when moving around the site. */
(() => {
  if (!['/', '/index.html'].includes(location.pathname)) return;
  const API = window.JPEDIA_CONFIG?.API_BASE_URL || '/api';
  // Remembered only until the tab is closed, so a new visit shows the cards again.
  const WELCOME_KEY = 'setbget-daily-learning-shown';
  const shownThisVisit = () => { try { return sessionStorage.getItem(WELCOME_KEY) === '1'; } catch { return false; } };
  const markShown = () => { try { sessionStorage.setItem(WELCOME_KEY, '1'); } catch { /* storage unavailable */ } };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('section');
  root.className = 'section daily-learning-section';
  root.id = 'daily-learning';
  root.innerHTML = '<div class="section-heading"><div class="daily-learning-heading"><span class="daily-kicker">YOUR DAILY EDGE</span><h2>Daily Learning</h2><p>Swipe right if you knew it, left to see it again.</p></div><span class="daily-date" data-daily-date></span><a class="small-btn" href="/daily-learning/">Calendar and past days →</a></div><div class="daily-host"><p class="daily-empty">Loading today’s learning cards…</p></div>';
  const home = document.querySelector('#home');
  if (!home) return;
  const slot = home.querySelector('#dailyLearningSlot');
  if (slot) slot.replaceWith(root);
  else home.insertBefore(root, home.querySelector('#jobs'));

  let data = null;
  let pendingOpen = false;

  function cardBody(kind, item) {
    if (kind === 'affairs') {
      const takeaways = item.importantTakeaways?.length ? item.importantTakeaways : (item.takeaway ? [item.takeaway] : []);
      return `${item.imageUrl ? `<img class="daily-card-image" src="${esc(item.imageUrl)}" alt="Illustration for ${esc(item.title)}" loading="lazy" draggable="false">` : ''}
        <h3>${esc(item.title)}</h3>
        <p class="daily-card-copy">${esc(item.summary)}</p>
        ${item.whyItMatters ? `<div class="daily-why"><span>WHY IT MATTERS</span><p>${esc(item.whyItMatters)}</p></div>` : ''}
        ${takeaways.length ? `<div class="daily-takeaway"><span>IMPORTANT TAKEAWAYS</span><ul>${takeaways.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${item.source ? `<div class="daily-source">Source: ${esc(item.source)}${item.sourceUrl ? ` · <a href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">Read source ↗</a>` : ''}</div>` : ''}`;
    }
    return `${item.imageUrl ? `<img class="daily-card-image daily-vocab-image" src="${esc(item.imageUrl)}" alt="Illustration for ${esc(item.word)}" loading="lazy" draggable="false">` : ''}
      <div class="daily-word-line"><h3>${esc(item.word)}</h3><span>${esc(item.partOfSpeech)}</span></div>
      ${item.pronunciation ? `<p class="daily-pronunciation">${esc(item.pronunciation)}</p>` : ''}
      <p class="daily-meaning">${esc(item.meaning)}</p>
      ${item.example ? `<div class="daily-example"><span>IN A SENTENCE</span><p>“${esc(item.example)}”</p></div>` : ''}
      ${item.synonyms ? `<p class="daily-synonyms"><b>Synonyms:</b> ${esc(item.synonyms)}</p>` : ''}`;
  }

  // Builds one interactive deck inside `host`. Used on the page and in the popup.
  function mountDeck(host) {
    const decks = {
      affairs: { label: 'Current Affairs', items: data.currentAffairs || [] },
      vocabulary: { label: 'Daily Vocabulary', items: data.vocabulary || [] },
    };
    let kind = decks.affairs.items.length ? 'affairs' : 'vocabulary';
    let queue = [];
    let known = 0;
    let reviewed = new Set();

    host.innerHTML = `
      <div class="daily-tabs" role="tablist" aria-label="Daily learning categories">
        ${Object.entries(decks).map(([id, deck]) => `<button type="button" class="daily-tab" role="tab" data-deck="${id}">${deck.label} <span>${deck.items.length}</span></button>`).join('')}
      </div>
      <div class="swipe-deck" tabindex="0" aria-label="Learning cards. Use the left and right arrow keys or the buttons."><div class="swipe-stack"></div></div>
      <div class="swipe-actions">
        <button type="button" class="swipe-btn swipe-again" data-answer="again" aria-label="Review again"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"></path></svg><span>Review again</span></button>
        <p class="swipe-progress" aria-live="polite"></p>
        <button type="button" class="swipe-btn swipe-known" data-answer="known" aria-label="Got it"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"></path></svg><span>Got it</span></button>
      </div>`;
    const stack = host.querySelector('.swipe-stack');
    const deckEl = host.querySelector('.swipe-deck');
    const progress = host.querySelector('.swipe-progress');
    const actions = host.querySelector('.swipe-actions');

    function start(nextKind) {
      kind = nextKind;
      queue = decks[kind].items.map((item, index) => ({ item, index }));
      known = 0;
      reviewed = new Set();
      host.querySelectorAll('.daily-tab').forEach((tab) => {
        const on = tab.dataset.deck === kind;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', String(on));
      });
      render();
    }

    function render() {
      stack.replaceChildren();
      const total = decks[kind].items.length;
      if (!total) {
        stack.innerHTML = '<p class="daily-empty">No cards in this set today. Please check back soon.</p>';
        actions.hidden = true;
        return;
      }
      if (!queue.length) {
        stack.innerHTML = `<div class="swipe-done"><span class="paper-stamp">DONE FOR TODAY</span><strong>You knew ${known} of ${total}.</strong><p>New cards arrive tomorrow.</p><button type="button" class="small-btn" data-restart>Go through again</button></div>`;
        stack.querySelector('[data-restart]').addEventListener('click', () => start(kind));
        actions.hidden = true;
        progress.textContent = '';
        return;
      }
      actions.hidden = false;
      queue.slice(0, 3).reverse().forEach((entry, reverseIndex, shown) => {
        const depth = shown.length - 1 - reverseIndex;
        const card = document.createElement('article');
        card.className = `daily-card swipe-card${depth === 0 ? ' is-top' : ''}`;
        card.style.setProperty('--depth', depth);
        card.innerHTML = `<span class="daily-card-label">${kind === 'affairs' ? 'CURRENT AFFAIRS' : 'WORD OF THE DAY'} · ${entry.index + 1} / ${total}${reviewed.has(entry.index) ? ' · AGAIN' : ''}</span>
          <div class="daily-card-content">${cardBody(kind, entry.item)}</div>
          <span class="swipe-hint swipe-hint-known" aria-hidden="true">GOT IT</span>
          <span class="swipe-hint swipe-hint-again" aria-hidden="true">AGAIN</span>`;
        if (depth > 0) card.setAttribute('aria-hidden', 'true');
        stack.append(card);
        if (depth === 0) enableDrag(card);
      });
      const toReview = [...reviewed].filter((i) => queue.some((q) => q.index === i)).length;
      progress.textContent = `${known} of ${total} known${toReview ? ` · ${toReview} to review` : ''}`;
    }

    function answer(result, card = stack.querySelector('.swipe-card.is-top')) {
      if (!card || card.dataset.leaving) return;
      card.dataset.leaving = '1';
      const entry = queue.shift();
      if (result === 'known') known += 1;
      else { reviewed.add(entry.index); queue.push(entry); }
      const direction = result === 'known' ? 1 : -1;
      if (reducedMotion()) { render(); return; }
      card.classList.add(result === 'known' ? 'show-known' : 'show-again');
      card.style.transition = 'transform 320ms cubic-bezier(.2,.8,.2,1), opacity 320ms';
      card.style.transform = `translateX(${direction * 130}%) rotate(${direction * 18}deg)`;
      card.style.opacity = '0';
      setTimeout(render, 300);
    }

    function enableDrag(card) {
      let startX = 0, startY = 0, dx = 0, dragging = false, pointer = null;
      card.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('a, button')) return;
        pointer = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        dx = 0;
        dragging = false;
        // Hold on to the pointer from the press, so the release is heard wherever it happens.
        try { card.setPointerCapture(pointer); } catch { /* pointer already gone */ }
        // A mouse press must not start selecting text or dragging a picture instead.
        if (event.pointerType === 'mouse') { event.preventDefault(); deckEl.focus({ preventScroll: true }); }
      });
      card.addEventListener('pointermove', (event) => {
        if (event.pointerId !== pointer) return;
        // The button was released without the card being told: finish the drag now.
        if (event.pointerType === 'mouse' && !(event.buttons & 1)) { end(event); return; }
        const moveX = event.clientX - startX;
        if (!dragging) {
          if (Math.abs(moveX) < 8 || Math.abs(moveX) < Math.abs(event.clientY - startY)) return;
          dragging = true;
          card.classList.add('is-dragging');
        }
        dx = moveX;
        card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
        card.style.setProperty('--known', Math.max(0, Math.min(1, dx / 110)));
        card.style.setProperty('--again', Math.max(0, Math.min(1, -dx / 110)));
      });
      const end = (event) => {
        if (event.pointerId !== pointer) return;
        pointer = null;
        card.classList.remove('is-dragging');
        if (!dragging) return;
        dragging = false;
        if (Math.abs(dx) > 110) answer(dx > 0 ? 'known' : 'again', card);
        else {
          card.style.transition = 'transform 300ms cubic-bezier(.2,.8,.2,1)';
          card.style.transform = '';
          card.style.setProperty('--known', 0);
          card.style.setProperty('--again', 0);
          setTimeout(() => { card.style.transition = ''; }, 300);
        }
      };
      card.addEventListener('pointerup', end);
      card.addEventListener('pointercancel', end);
      card.addEventListener('lostpointercapture', end);
    }

    host.querySelectorAll('.daily-tab').forEach((tab) => tab.addEventListener('click', () => start(tab.dataset.deck)));
    host.querySelectorAll('[data-answer]').forEach((button) => button.addEventListener('click', () => answer(button.dataset.answer)));
    deckEl.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') { event.preventDefault(); answer('known'); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); answer('again'); }
    });
    start(kind);
  }

  function openDailyLearning() {
    if (!data) { pendingOpen = true; root.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const backdrop = document.querySelector('#modalBackdrop');
    const content = document.querySelector('#modalContent');
    if (!backdrop || !content) { root.scrollIntoView({ behavior: 'smooth' }); return; }
    content.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = 'Your Daily Learning';
    const intro = document.createElement('p');
    intro.className = 'daily-modal-intro';
    intro.textContent = 'Swipe right if you knew it, left to see it again. It takes two minutes.';
    const host = document.createElement('div');
    host.className = 'daily-modal-content';
    content.append(title, intro, host);
    mountDeck(host);
    backdrop.hidden = false;
  }

  async function init() {
    const host = root.querySelector('.daily-host');
    try {
      const response = await fetch(`${API}/daily-learning/today`);
      const result = await response.json();
      if (!response.ok || result.success === false || !result.data) {
        host.innerHTML = '<p class="daily-empty">Today’s cards will appear here once published.</p>';
        return;
      }
      data = result.data;
      const date = new Date(`${data.date}T00:00:00+05:30`);
      const shown = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() - 86400000);
      root.querySelector('[data-daily-date]').textContent = data.isToday === false && shown ? `${data.date === yesterday ? 'Yesterday' : 'Latest'} · ${shown}` : shown;
      mountDeck(host);
      if (pendingOpen) { pendingOpen = false; openDailyLearning(); }
      else if (!window.SetBGetApp && !shownThisVisit() && !location.search && document.querySelector('#modalBackdrop')?.hidden !== false) {
        markShown();
        // Never cover a screen the visitor opened in the meantime (for example sign in).
        setTimeout(() => { if (document.querySelector('#modalBackdrop')?.hidden !== false) openDailyLearning(); }, 600);
      }
    } catch {
      host.innerHTML = '<p class="daily-empty">Daily Learning is temporarily unavailable.</p>';
    }
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('a[href="#daily-learning"]')) { event.preventDefault(); openDailyLearning(); }
  });
  window.addEventListener('setbget:daily-learning-open', openDailyLearning);
  init();
})();
