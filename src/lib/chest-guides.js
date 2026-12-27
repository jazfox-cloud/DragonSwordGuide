// Leave the map and its checklist usable even when the optional guide file is unavailable.
function mountGuides(root) {
  const dialog = root.querySelector('#chest-guides');
  const ja = root.dataset.locale === 'ja';
  const t = (en, jp) => ja ? jp : en;
  const get = selector => dialog.querySelector(selector);
  const search = get('#guide-search');
  const list = get('[data-guide-list]');
  const index = get('[data-index]');
  const detail = get('[data-guide-detail]');
  const status = get('[data-guide-message]');
  const pages = get('[data-guide-pages]');
  const loading = t('Loading guides…', '攻略を読み込み中…');
  let pending, guides;
  const byMarker = new Map();

  function load() {
    if (!pending) {
      pending = fetch(dialog.dataset.url).then(response => {
        if (!response.ok) throw new Error('Guide data unavailable');
        return response.json();
      }).then(rows => {
        if (!Array.isArray(rows) || !rows.length || !rows.every((row, i) => row.n === i + 1 && row.steps?.length))
          throw new Error('Invalid guide data');
        for (const row of rows) {
          for (const id of row.id ? [row.id] : row.targets || []) {
            if (!byMarker.has(id)) byMarker.set(id, []);
            byMarker.get(id).push(row);
          }
        }
        guides = rows;
      }).catch(error => { pending = null; throw error; });
    }
    return pending;
  }

  function element(tag, text, css) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (css) el.className = css;
    return el;
  }

  function button(label, fn, css) {
    const el = element('button', label, css);
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
  }

  function errorBox(target, retry) {
    target.replaceChildren(element('p', t('Guides could not load. You can still use the map.', '攻略を読み込めませんでした。地図は引き続き利用できます。')),
      button(t('Try again', '再試行'), retry));
  }

  function video(href, author) {
    const url = new URL(href);
    const seconds = parseInt(url.searchParams.get('t'), 10);
    const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    const lang = url.hostname === 'www.bilibili.com' ? t('Chinese', '中国語') : t('English', '英語');
    const a = element('a', author + ' · ' + time + ' (' + lang + ') ↗');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function card(row, inline) {
    const kinds = {
      chest: t('Approximate map match', '地図上の推定位置'),
      entrance: t('Pin marks the entrance. Follow the steps inside.', 'ピンは入口です。中に入って手順に沿って進みます。'),
      candidate: t('Several pins may match. Check the landmarks before marking a find.', '候補は複数あります。目印を確認してから記録してください。'),
      landmark: row.door ? t('Building entrance only', '建物の入口のみ') : t('Nearby landmark only', '周辺の目印のみ'),
    };
    const box = element('section', '', 'guide-card');
    box.dataset.guideNumber = row.n;
    box.append(element('div', kinds[row.kind], 'guide-kind'),
      element(inline ? 'h4' : 'h3', '#' + row.n + ' · ' + row.title));
    const steps = element('ol', '');
    for (const text of row.steps) steps.append(element('li', text));
    box.append(steps);
    box.append(element('small', row.by === 'Sam三明'
      ? t('Video reference · v1.0 walkthrough', '参考動画 · バージョン1.0の攻略')
      : t('Game version unconfirmed', 'ゲームのバージョンは未確認です')));
    if (row.n === 1) {
      box.append(video(row.url, row.by + ' · ' + t('Crates by the tree', '枯れ木の木箱')),
        video('https://www.youtube.com/watch?v=6Ym75w5cn1E&t=195s', row.by + ' · ' + t('Chest prompt', '宝箱のアイコン')));
    } else {
      box.append(video(row.url, row.by));
    }
    if (row.alt) box.append(video(row.alt, 'Mattuy'));
    if (inline) box.append(button(t('Open guide', '攻略を開く') + ' #' + row.n, () => open(row.n)));
    return box;
  }

  async function attach(target) {
    if (!target) return;
    target.textContent = loading;
    try { await load(); }
    catch { errorBox(target, () => attach(target)); return; }
    if (!target.isConnected) return;
    const rows = byMarker.get(target.dataset.routesFor) || [];
    target.replaceChildren();
    if (!rows.length && target.dataset.routesFor.startsWith('marker:chest:')) {
      target.append(element('p', t('No walkthrough linked to this pin. Check the region and grid.', 'このピンに対応する攻略はありません。地域とグリッドを確認してください。')));
    }
    const chosen = Number(target.closest('[data-detail]').dataset.guide);
    // Each pin can lead to several walkthroughs. Preserve the requested one without changing the checklist ID.
    for (const row of rows) {
      if (rows.length === 1) target.append(card(row, true));
      else {
        const fold = element('details', '');
        fold.append(element('summary', '#' + row.n + ' · ' + row.title), card(row, true));
        fold.open = chosen === row.n;
        if (fold.open) target.prepend(fold);
        else target.append(fold);
      }
    }
  }
  root.addEventListener('map:marker', () => attach(root.querySelector('[data-routes-for]')));
  attach(root.querySelector('[data-routes-for]'));

  const pageSize = 8;
  let page = 0;
  let found = [];
  function renderIndex() {
    const term = search.value.normalize('NFKC').toLowerCase().trim();
    const number = term.match(/^#?\s*([0-9]+)$/);
    const tokens = term.split(/\s+/);
    found = guides.filter(row => number ? row.n === Number(number[1])
      : tokens.every(word => row.title.normalize('NFKC').toLowerCase().includes(word)));
    const count = found.length;
    const last = Math.max(0, Math.ceil(count / pageSize) - 1);
    page = Math.min(page, last);
    get('[data-guide-count]').textContent = count
      ? t(count + (count === 1 ? ' guide' : ' guides'), '攻略 ' + count + ' 件')
      : t('No match. Try a title or a number from 1 to ' + guides.length + '.', '該当なし。タイトルか 1〜' + guides.length + ' の番号をお試しください。');
    list.replaceChildren(...found.slice(page * pageSize, (page + 1) * pageSize).map(row => {
      const item = button('', () => show(row));
      item.append(element('b', '#' + row.n), element('span', row.title));
      return item;
    }));
    pages.hidden = !last;
    get('[data-first-page]').disabled = page === 0;
    get('[data-more]').disabled = page === last;
    pages.querySelector('span').textContent = (page + 1) + ' / ' + (last + 1);
  }

  function setQuery(n) {
    const url = new URL(location.href);
    if (n) url.searchParams.set('route', n);
    else url.searchParams.delete('route');
    history.replaceState(history.state, '', url);
  }
  function browse() {
    index.hidden = false;
    detail.hidden = true;
    status.replaceChildren();
    setQuery(null);
    renderIndex();
    dialog.scrollTop = 0;
    search.focus({ preventScroll: true });
  }
  function show(row) {
    index.hidden = true;
    detail.hidden = false;
    status.replaceChildren();
    setQuery(row.n);
    const back = button(t('← Find another guide', '← 別の攻略を探す'), browse);
    const nav = element('div', '', 'row');
    for (const i of [row.n - 1, row.n + 1]) {
      const b = button(i < row.n ? t('← Previous', '← 前へ') : t('Next →', '次へ →'), () => show(guides[i - 1]));
      b.disabled = i < 1 || i > guides.length;
      nav.append(b);
    }
    detail.replaceChildren(back, card(row, false));
    const targets = row.id ? [row.id] : (row.targets?.length ? row.targets : [null]);
    for (const id of targets) {
      let label = t('Show on map', '地図で見る');
      if (row.kind === 'entrance') label = t('Show entrance', '入口を表示');
      if (row.kind === 'landmark') label = t('Show nearby area', '周辺を表示');
      if (row.kind === 'candidate') label = t('Check possible pin ', '候補のピンを確認 ') + '#' + id.split(':').at(-1);
      const locate = button(label, () => {
        dialog.close();
        root.dispatchEvent(new CustomEvent('map:locate-guide', { detail: { id, row } }));
      }, 'guide-target');
      detail.append(locate);
    }
    const lang = element('a', ja ? 'English' : '日本語');
    lang.href = (ja ? '/map/' : '/ja/map/') + '?route=' + row.n + '#atlas';
    lang.hreflang = ja ? 'en' : 'ja';
    nav.insertBefore(lang, nav.lastChild);
    detail.append(nav);
    dialog.scrollTop = 0;
    const title = detail.querySelector('h3');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }

  let request = 0;
  async function open(n) {
    const key = ++request;
    index.hidden = detail.hidden = true;
    status.textContent = loading;
    if (!dialog.open) dialog.showModal();
    try { await load(); }
    catch { errorBox(status, () => open(n)); return; }
    if (key !== request || !dialog.open) return;
    if (n && guides[n-1]) show(guides[n-1]);
    else {
      if (n != null) search.value = String(n);
      browse();
    }
  }
  dialog.addEventListener('close', () => { if (!dialog.open) setQuery(null); });
  get('[data-close]').onclick = () => dialog.close();
  root.querySelector('[data-open-guides]').onclick = () => open();
  search.oninput = () => { page = 0; renderIndex(); };
  search.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing && found.length) show(found[0]);
  };
  for (const [selector, delta] of [['[data-first-page]', -1], ['[data-more]', 1]]) {
    get(selector).onclick = () => { page += delta; renderIndex(); list.firstChild?.focus(); };
  }
  root.addEventListener('map:area', ({ detail: row }) => {
    const area = root.querySelector('[data-guide-area]');
    const back = button(t('← Back to list', '← リストに戻る'), () => {
      root.querySelector('[data-guide-spot]').hidden = true;
      root.querySelector('[data-map-action="reset"]').click();
      root.querySelector('[data-open-guides]').focus();
    });
    const notice = element('p', t('Use the circle for orientation. Terrain is illustrated. Follow the landmarks below in the game.',
      '円は大まかな範囲です。地形はイメージです。ゲーム内で次の目印を確認してください。'));
    area.replaceChildren(back, notice, card(row, true));
  });
  root.addEventListener('map:open-guide', event => open(event.detail));
  const raw = new URL(location.href).searchParams.get('route');
  if (raw !== null) open(/^\d{1,5}$/.test(raw) ? Number(raw) : 0);
}

const map = document.querySelector('[data-map-mvp]');
if (map) mountGuides(map);
