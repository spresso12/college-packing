/* ─────────────────────────────────────────────────────────────
   Packing for College
   A private, offline list. Saves itself to this browser.
   No accounts, no alarms, no deadlines, no resets.
   ───────────────────────────────────────────────────────────── */

const KEY    = 'college-packing/v1';
const BACKUP = 'college-packing/v1.backup';

const STATUSES = ['to-buy', 'not-packed', 'packed'];
const LABEL = { 'to-buy': 'To buy', 'not-packed': 'Not packed', 'packed': 'Packed' };

/* ── storage ─────────────────────────────────────────────── */

function blank() {
  return { version: 1, categories: [], links: [], notes: '', trash: [] };
}

function starterSections() {
  return ['Bedding', 'Bathroom & shower', 'Clothes', 'Shoes & outerwear',
          'Desk & school supplies', 'Electronics', 'Laundry & cleaning',
          'Kitchen & snacks', 'Health & first aid', 'Documents & money',
          'Decor & comfort', 'Storage & organizing', 'Odds and ends']
    .map(name => ({ id: uid(), name, shut: false, items: [] }));
}

function load() {
  for (const key of [KEY, BACKUP]) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.categories)) return migrate(parsed);
    } catch (err) {
      // Never throw away unreadable data — park it so it can be recovered by hand.
      localStorage.setItem(key + '.unreadable.' + Date.now(), raw);
    }
  }
  const fresh = blank();
  fresh.categories = starterSections();
  return fresh;
}

function migrate(d) {
  d.version    = 1;
  d.links      = Array.isArray(d.links) ? d.links : [];
  d.trash      = Array.isArray(d.trash) ? d.trash : [];
  d.notes      = typeof d.notes === 'string' ? d.notes : '';
  d.categories = d.categories.filter(Boolean).map(c => ({
    id:    c.id || uid(),
    name:  typeof c.name === 'string' ? c.name : 'Section',
    shut:  !!c.shut,
    items: (Array.isArray(c.items) ? c.items : []).filter(Boolean).map(it => ({
      id:       it.id || uid(),
      name:     typeof it.name === 'string' ? it.name : '',
      priority: it.priority === 'want' ? 'want' : 'need',
      status:   STATUSES.includes(it.status) ? it.status : 'not-packed',
      link:     typeof it.link === 'string' ? it.link : '',
      note:     typeof it.note === 'string' ? it.note : ''
    }))
  }));
  return d;
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
function flush() {
  clearTimeout(saveTimer);
  try {
    const json = JSON.stringify(data);
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BACKUP, prev);   // one generation of rollback
    localStorage.setItem(KEY, json);
    blip('Saved');
  } catch (err) {
    blip('Could not save — the browser storage is full.');
  }
}
addEventListener('beforeunload', flush);
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ── helpers ─────────────────────────────────────────────── */

const $  = sel => document.querySelector(sel);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function href(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^\/+/, '');
}

let blipTimer = null;
function blip(text) {
  const el = $('#saved');
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(blipTimer);
  blipTimer = setTimeout(() => { el.style.opacity = '.45'; }, 1200);
}

function findCat(id)  { return data.categories.find(c => c.id === id); }
function findItem(id) {
  for (const c of data.categories) {
    const it = c.items.find(i => i.id === id);
    if (it) return { cat: c, item: it };
  }
  return null;
}
function allItems() { return data.categories.flatMap(c => c.items); }

/* ── state ───────────────────────────────────────────────── */

let data   = load();
let view   = 'packing';
let filter = 'all';
let query  = '';
const opened = new Set();   // items with their link/note drawer showing

/* ── rendering: packing list ─────────────────────────────── */

function matches(item) {
  if (query) {
    const hay = (item.name + ' ' + item.note + ' ' + item.link).toLowerCase();
    if (!hay.includes(query)) return false;
  }
  if (filter === 'all')  return true;
  if (filter === 'need') return item.priority === 'need';
  if (filter === 'want') return item.priority === 'want';
  return item.status === filter;
}

function itemHTML(it) {
  const extra = (it.link || it.note) ? ' has-extra' : '';
  const open  = opened.has(it.id) ? ' is-open' : '';
  const seg = STATUSES.map(s =>
    `<button data-act="status" data-val="${s}" aria-pressed="${it.status === s}">${LABEL[s]}</button>`
  ).join('');
  const link = href(it.link);

  return `
  <li class="item${extra}${open}" data-id="${it.id}" data-status="${it.status}" data-priority="${it.priority}">
    <button class="pri" data-act="priority" title="Need or want?">${it.priority === 'need' ? 'Need' : 'Want'}</button>
    <input class="item-name" data-act="name" value="${esc(it.name)}" placeholder="Item" aria-label="Item name">
    <div class="seg" role="group" aria-label="Status">${seg}</div>
    <button class="icon linkbtn" data-act="drawer" title="Link and note" aria-label="Link and note">link</button>
    <button class="icon del" data-act="del" title="Remove" aria-label="Remove item">&times;</button>
    <div class="detail">
      <input data-act="link" value="${esc(it.link)}" placeholder="Link to buy it (optional)" aria-label="Link">
      ${link ? `<a class="open" href="${esc(link)}" target="_blank" rel="noopener">Open</a>` : ''}
      <input data-act="note" value="${esc(it.note)}" placeholder="Note — size, color, who's bringing it…" aria-label="Note">
    </div>
  </li>`;
}

function catHTML(c) {
  const rows = c.items.map(itemHTML).join('');
  const hiddenByFilter = (filter !== 'all' || query);
  const nothing = c.items.length === 0
    ? `<p class="empty">Nothing here yet — add the first thing below.</p>`
    : (hiddenByFilter && !c.items.some(matches)
        ? `<p class="empty">Nothing in this section matches that filter.</p>` : '');

  return `
  <section class="cat${c.shut ? ' is-shut' : ''}" data-cat="${c.id}">
    <header class="cat-head">
      <button class="twist" data-act="twist" aria-label="Show or hide section">&#9660;</button>
      <input class="cat-name" data-act="cat-name" value="${esc(c.name)}" aria-label="Section name">
      <span class="cat-count"></span>
      <button class="icon del" data-act="del-cat" title="Remove section" aria-label="Remove section">&times;</button>
    </header>
    <div class="cat-body">
      <ul class="items">${rows}</ul>
      ${nothing}
      <form class="add-item" data-act="add-item">
        <input placeholder="Add an item…" aria-label="Add an item to ${esc(c.name)}" autocomplete="off">
      </form>
    </div>
  </section>`;
}

function renderLists() {
  const host = $('#lists');
  host.innerHTML = data.categories.map(catHTML).join('');
  applyFilter();
  updateCounts();
}

function applyFilter() {
  document.querySelectorAll('#lists .item').forEach(li => {
    const found = findItem(li.dataset.id);
    li.classList.toggle('is-hidden', found ? !matches(found.item) : false);
  });
  document.querySelectorAll('#lists .cat').forEach(sec => {
    const c = findCat(sec.dataset.cat);
    if (!c) return;
    const empty = sec.querySelector('.empty');
    if (empty && c.items.length) {
      empty.style.display = c.items.some(matches) ? 'none' : '';
    }
  });
}

function updateCounts() {
  document.querySelectorAll('#lists .cat').forEach(sec => {
    const c = findCat(sec.dataset.cat);
    if (!c) return;
    const n = c.items.length;
    const packed = c.items.filter(i => i.status === 'packed').length;
    const buy    = c.items.filter(i => i.status === 'to-buy').length;
    const bits = [];
    if (n) bits.push(`${packed}/${n} packed`);
    if (buy) bits.push(`${buy} to buy`);
    sec.querySelector('.cat-count').textContent = bits.join(' · ');
  });
  updateProgress();
}

function updateProgress() {
  const items = allItems();
  const packed = items.filter(i => i.status === 'packed').length;
  const buy    = items.filter(i => i.status === 'to-buy').length;
  const pct = items.length ? Math.round((packed / items.length) * 100) : 0;
  $('#barfill').style.width = pct + '%';
  $('#progress').textContent = items.length
    ? `${packed} of ${items.length} packed${buy ? ` · ${buy} to buy` : ''}`
    : 'Add whatever comes to mind — in any order.';
  $('#buy-sum').textContent = buy
    ? `${buy} ${buy === 1 ? 'thing' : 'things'} on the list. Paste a link next to anything you want to remember where to get.`
    : 'Anything marked “To buy” shows up here with its link.';
}

/* ── rendering: to-buy view ──────────────────────────────── */

function renderBuy() {
  const host = $('#buy-list');
  const groups = data.categories
    .map(c => ({ c, items: c.items.filter(i => i.status === 'to-buy') }))
    .filter(g => g.items.length);

  host.innerHTML = groups.length ? groups.map(g => `
    <div class="buy-group">
      <h3>${esc(g.c.name)}</h3>
      ${g.items.map(it => {
        const link = href(it.link);
        return `
        <div class="buy-row" data-id="${it.id}">
          <span class="bname">${esc(it.name) || '<span style="color:var(--muted)">Untitled</span>'}</span>
          <span class="tag${it.priority === 'want' ? ' want' : ''}">${it.priority === 'need' ? 'Need' : 'Want'}</span>
          <input class="burl" data-act="buy-link" value="${esc(it.link)}" placeholder="https://…" aria-label="Link for ${esc(it.name)}">
          ${link ? `<a class="open-link" href="${esc(link)}" target="_blank" rel="noopener">Open</a>` : ''}
          <button class="got" data-act="bought">Got it</button>
          ${it.note ? `<span class="note-txt">${esc(it.note)}</span>` : ''}
        </div>`;
      }).join('')}
    </div>`).join('')
    : `<p class="empty">Nothing marked “To buy” right now.</p>`;
}

function renderLinks() {
  const host = $('#links');
  host.innerHTML = data.links.length ? data.links.map(l => `
    <li data-id="${l.id}">
      <a href="${esc(href(l.url))}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a>
      <span class="url">${esc(l.url)}</span>
      <button class="icon del" data-act="del-link" aria-label="Remove link">&times;</button>
    </li>`).join('')
    : `<p class="empty">No saved links yet.</p>`;
}

function renderTrash() {
  const host = $('#trash');
  host.innerHTML = data.trash.length ? data.trash.map(t => `
    <li data-id="${t.item.id}">
      <span>${esc(t.item.name) || 'Untitled'}</span>
      <span class="where">${esc(t.catName)}</span>
      <button class="btn ghost" data-act="restore">Put it back</button>
    </li>`).join('')
    : `<p class="empty">Nothing removed.</p>`;
}

function render() {
  renderLists();
  renderBuy();
  renderLinks();
  renderTrash();
  $('#notes').value = data.notes;
}

/* ── views ───────────────────────────────────────────────── */

function setView(next) {
  view = next;
  document.querySelectorAll('#tabs .tab').forEach(t => t.classList.toggle('is-on', t.dataset.view === next));
  $('#view-packing').hidden = next !== 'packing';
  $('#view-buy').hidden     = next !== 'buy';
  $('#view-notes').hidden   = next !== 'notes';
  if (next === 'buy') renderBuy();
  if (next === 'notes') renderTrash();
}

$('#tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (tab) setView(tab.dataset.view);
});

/* ── filters ─────────────────────────────────────────────── */

$('#filters').addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  filter = chip.dataset.filter;
  document.querySelectorAll('#filters .chip').forEach(c => c.classList.toggle('is-on', c === chip));
  applyFilter();
});

$('#q').addEventListener('input', e => {
  query = e.target.value.trim().toLowerCase();
  applyFilter();
});

/* ── two-click removal (no popups, ever) ─────────────────── */

let armed = null;
function arm(btn) {
  disarm();
  armed = btn;
  btn.classList.add('is-armed');
  btn.dataset.was = btn.innerHTML;
  btn.innerHTML = 'remove?';
  btn._timer = setTimeout(disarm, 4000);
}
function disarm() {
  if (!armed) return;
  clearTimeout(armed._timer);
  armed.classList.remove('is-armed');
  if (armed.dataset.was) armed.innerHTML = armed.dataset.was;
  armed = null;
}
const isArmed = btn => armed === btn;

/* ── packing list interactions ───────────────────────────── */

const lists = $('#lists');

lists.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const act = btn.dataset.act;
  const li  = btn.closest('.item');
  const sec = btn.closest('.cat');

  if (act && act !== 'del' && act !== 'del-cat') disarm();

  if (act === 'twist') {
    const c = findCat(sec.dataset.cat);
    c.shut = !c.shut;
    sec.classList.toggle('is-shut', c.shut);
    save();
    return;
  }

  if (act === 'priority') {
    const { item } = findItem(li.dataset.id);
    item.priority = item.priority === 'need' ? 'want' : 'need';
    li.dataset.priority = item.priority;
    btn.textContent = item.priority === 'need' ? 'Need' : 'Want';
    save();
    return;
  }

  if (act === 'status') {
    const { item } = findItem(li.dataset.id);
    item.status = btn.dataset.val;
    li.dataset.status = item.status;
    li.querySelectorAll('.seg button').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.val === item.status)));
    updateCounts();
    save();
    return;
  }

  if (act === 'drawer') {
    const id = li.dataset.id;
    if (opened.has(id)) { opened.delete(id); li.classList.remove('is-open'); }
    else { opened.add(id); li.classList.add('is-open'); li.querySelector('[data-act="link"]').focus(); }
    return;
  }

  if (act === 'del') {
    if (!isArmed(btn)) { arm(btn); return; }
    disarm();
    const { cat, item } = findItem(li.dataset.id);
    cat.items = cat.items.filter(i => i.id !== item.id);
    data.trash.unshift({ item, catId: cat.id, catName: cat.name });
    data.trash = data.trash.slice(0, 100);
    li.remove();
    updateCounts();
    renderTrash();
    save();
    return;
  }

  if (act === 'del-cat') {
    if (!isArmed(btn)) { arm(btn); return; }
    disarm();
    const c = findCat(sec.dataset.cat);
    c.items.forEach(item => data.trash.unshift({ item, catId: c.id, catName: c.name }));
    data.trash = data.trash.slice(0, 100);
    data.categories = data.categories.filter(x => x.id !== c.id);
    sec.remove();
    updateCounts();
    renderTrash();
    save();
  }
});

lists.addEventListener('input', e => {
  const el  = e.target;
  const act = el.dataset.act;
  if (!act) return;

  if (act === 'cat-name') {
    findCat(el.closest('.cat').dataset.cat).name = el.value;
    save();
    return;
  }

  const li = el.closest('.item');
  if (!li) return;
  const found = findItem(li.dataset.id);
  if (!found) return;

  if (act === 'name') found.item.name = el.value;
  if (act === 'note') found.item.note = el.value;
  if (act === 'link') {
    found.item.link = el.value;
    const drawer = li.querySelector('.detail');
    let anchor = drawer.querySelector('.open');
    const url = href(el.value);
    if (url && !anchor) {
      anchor = document.createElement('a');
      anchor.className = 'open';
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      anchor.textContent = 'Open';
      el.after(anchor);
    }
    if (anchor) {
      if (url) anchor.href = url;
      else anchor.remove();
    }
  }
  li.classList.toggle('has-extra', !!(found.item.link || found.item.note));
  save();
});

lists.addEventListener('submit', e => {
  const form = e.target;
  if (form.dataset.act !== 'add-item') return;
  e.preventDefault();
  const input = form.querySelector('input');
  const name  = input.value.trim();
  if (!name) return;

  const c  = findCat(form.closest('.cat').dataset.cat);
  const it = { id: uid(), name, priority: 'need', status: 'not-packed', link: '', note: '' };
  c.items.push(it);

  form.closest('.cat-body').querySelector('.items').insertAdjacentHTML('beforeend', itemHTML(it));
  const empty = form.closest('.cat-body').querySelector('.empty');
  if (empty) empty.remove();
  input.value = '';
  input.focus();
  applyFilter();
  updateCounts();
  save();
});

// Enter anywhere in a row moves focus along instead of submitting anything.
lists.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const el = e.target;
  if (el.dataset && ['name', 'note', 'link', 'cat-name'].includes(el.dataset.act)) {
    e.preventDefault();
    el.blur();
  }
});

/* ── new section ─────────────────────────────────────────── */

$('#add-cat').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#new-cat');
  const name  = input.value.trim();
  if (!name) return;
  const c = { id: uid(), name, shut: false, items: [] };
  data.categories.push(c);
  $('#lists').insertAdjacentHTML('beforeend', catHTML(c));
  input.value = '';
  updateCounts();
  save();
  const fresh = $(`.cat[data-cat="${c.id}"] .add-item input`);
  if (fresh) fresh.focus();
});

/* ── to-buy view ─────────────────────────────────────────── */

$('#view-buy').addEventListener('input', e => {
  if (e.target.dataset.act !== 'buy-link') return;
  const row = e.target.closest('.buy-row');
  const found = findItem(row.dataset.id);
  if (!found) return;
  found.item.link = e.target.value;
  let anchor = row.querySelector('.open-link');
  const url = href(e.target.value);
  if (url && !anchor) {
    anchor = document.createElement('a');
    anchor.className = 'open-link';
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    anchor.textContent = 'Open';
    e.target.after(anchor);
  }
  if (anchor) { if (url) anchor.href = url; else anchor.remove(); }
  save();
});

$('#view-buy').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;

  if (btn.dataset.act === 'bought') {
    const row = btn.closest('.buy-row');
    const found = findItem(row.dataset.id);
    if (found) found.item.status = 'not-packed';
    save();
    renderBuy();
    renderLists();
    return;
  }

  if (btn.dataset.act === 'del-link') {
    if (!isArmed(btn)) { arm(btn); return; }
    disarm();
    const id = btn.closest('li').dataset.id;
    data.links = data.links.filter(l => l.id !== id);
    renderLinks();
    save();
  }
});

$('#add-link').addEventListener('submit', e => {
  e.preventDefault();
  const label = $('#link-label').value.trim();
  const url   = $('#link-url').value.trim();
  if (!label && !url) return;
  data.links.unshift({ id: uid(), label: label || url, url });
  $('#link-label').value = '';
  $('#link-url').value = '';
  renderLinks();
  save();
  $('#link-label').focus();
});

/* ── notes, trash, backup ────────────────────────────────── */

$('#notes').addEventListener('input', e => { data.notes = e.target.value; save(); });

$('#trash').addEventListener('click', e => {
  const btn = e.target.closest('[data-act="restore"]');
  if (!btn) return;
  const id = btn.closest('li').dataset.id;
  const entry = data.trash.find(t => t.item.id === id);
  if (!entry) return;
  data.trash = data.trash.filter(t => t !== entry);
  let c = findCat(entry.catId);
  if (!c) {
    c = { id: entry.catId || uid(), name: entry.catName || 'Restored', shut: false, items: [] };
    data.categories.push(c);
  }
  c.items.push(entry.item);
  renderLists();
  renderTrash();
  renderBuy();
  save();
});

$('#export').addEventListener('click', () => {
  flush();
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `college-packing-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  $('#io-note').textContent = 'Copy downloaded.';
});

$('#import').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = migrate(JSON.parse(reader.result));
      // Merge rather than replace, so restoring can never wipe what's here.
      for (const c of incoming.categories) {
        const mine = data.categories.find(x => x.name.toLowerCase() === c.name.toLowerCase());
        if (!mine) { data.categories.push(c); continue; }
        for (const it of c.items) {
          if (!mine.items.some(x => x.name.toLowerCase() === it.name.toLowerCase())) mine.items.push(it);
        }
      }
      for (const l of incoming.links) {
        if (!data.links.some(x => x.url === l.url)) data.links.push(l);
      }
      if (incoming.notes && !data.notes.includes(incoming.notes)) {
        data.notes = (data.notes ? data.notes + '\n\n' : '') + incoming.notes;
      }
      render();
      save();
      $('#io-note').textContent = 'Restored and merged into your list — nothing was overwritten.';
    } catch (err) {
      $('#io-note').textContent = "That file couldn't be read, so nothing changed.";
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

/* ── suggested items (adds only what's missing) ──────────── */

const SUGGESTED = {
  'Bedding': ['Twin XL sheets', 'Extra pillowcases', 'Comforter or duvet', 'Pillows', 'Mattress topper', 'Throw blanket', 'Mattress protector'],
  'Bathroom & shower': ['Shower caddy', 'Towels', 'Washcloths', 'Shower shoes', 'Toothbrush & toothpaste', 'Shampoo & conditioner', 'Body wash', 'Razor', 'Deodorant', 'Hairbrush', 'Nail clippers', 'Robe'],
  'Clothes': ['Everyday shirts', 'Jeans & pants', 'Sweatshirts', 'Pajamas', 'Underwear & socks', 'Workout clothes', 'One nice outfit', 'Swimsuit', 'Belt'],
  'Shoes & outerwear': ['Sneakers', 'Sandals', 'Boots', 'Rain jacket', 'Warm coat', 'Hat & gloves', 'Umbrella'],
  'Desk & school supplies': ['Notebooks', 'Pens & pencils', 'Highlighters', 'Sticky notes', 'Backpack', 'Folders', 'Stapler', 'Scissors', 'Tape', 'Desk lamp', 'Planner'],
  'Electronics': ['Laptop & charger', 'Phone charger', 'Headphones', 'Power strip', 'Extension cord', 'USB hub', 'HDMI cable', 'Portable battery', 'Alarm clock'],
  'Laundry & cleaning': ['Laundry hamper', 'Detergent pods', 'Dryer sheets', 'Stain remover', 'Disinfecting wipes', 'Paper towels', 'Trash bags', 'Small trash can', 'Lint roller', 'Hangers'],
  'Kitchen & snacks': ['Water bottle', 'Travel mug', 'Reusable utensils', 'Mug or bowl for microwave', 'Snacks', 'Tea or coffee', 'Dish soap & sponge', 'Food storage containers'],
  'Health & first aid': ['Bandages', 'Pain reliever', 'Thermometer', 'Cold medicine', 'Prescriptions', 'Vitamins', 'Insurance card copy', 'Tissues', 'Hand sanitizer'],
  'Documents & money': ['ID & driver license', 'Debit or credit card', 'Insurance info', 'Social security card copy', 'Housing paperwork', 'Class schedule', 'Emergency contacts'],
  'Decor & comfort': ['Photos', 'String lights', 'Poster or wall art', 'Command hooks', 'Rug', 'Plant', 'Fan', 'Something from home'],
  'Storage & organizing': ['Under-bed bins', 'Drawer organizers', 'Closet shelves', 'Over-door hooks', 'Shoe rack', 'Desk organizer'],
  'Odds and ends': ['Sewing kit', 'Tool kit or screwdriver', 'Batteries', 'Flashlight', 'Reusable bag', 'Sunglasses', 'Backup keys plan']
};

$('#seed').addEventListener('click', () => {
  for (const [catName, names] of Object.entries(SUGGESTED)) {
    let c = data.categories.find(x => x.name.toLowerCase() === catName.toLowerCase());
    if (!c) { c = { id: uid(), name: catName, shut: false, items: [] }; data.categories.push(c); }
    for (const name of names) {
      if (c.items.some(i => i.name.trim().toLowerCase() === name.toLowerCase())) continue;
      c.items.push({ id: uid(), name, priority: 'need', status: 'not-packed', link: '', note: '' });
    }
  }
  renderLists();
  save();
});

$('#print').addEventListener('click', () => window.print());

/* ── go ──────────────────────────────────────────────────── */

render();
setView('packing');
$('#saved').style.opacity = '.45';
