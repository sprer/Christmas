(function () {
  'use strict';
  const $ = function (selector) { return document.querySelector(selector); };
  const defaults = { recipient: '特别的你', message: '愿你的每个冬天，都有温暖相伴。', palette: 'gold',
    photos: [1, 2, 3, 4].map(function (n) { return { id: 'demo-' + n, path: '/assets/memory-' + n + '.png', demo: true }; }) };
  let stored;
  try { stored = JSON.parse(localStorage.getItem('winter-letter-preview-v1')); } catch (_) {}
  const state = Object.assign({}, defaults, stored || {});
  if (!Array.isArray(state.photos)) state.photos = defaults.photos;
  state.photos = state.photos.filter(function (p) { return p && typeof p.path === 'string' && (/^data:image\//.test(p.path) || /^\/assets\/memory-[1-4]\.png$/.test(p.path)); }).slice(0, 6);
  const canvas = $('#tree'), stage = canvas.parentElement;
  const scene = new ChristmasScene.Scene(canvas, { width: stage.clientWidth, height: stage.clientHeight,
    dpr: window.devicePixelRatio || 1,
    resolvePath: function (path) { return path.startsWith('/assets/') ? '/miniprogram' + path : path; } });
  let photosReady, toastTimer, touch, lastFocus;
  function isDemo() { return state.photos.length > 0 && state.photos.every(function (p) { return p.demo; }); }
  function persist() {
    try { localStorage.setItem('winter-letter-preview-v1', JSON.stringify(state)); }
    catch (_) { toast('修改已生效，照片较大时请及时保存圣诞卡'); }
  }
  function toast(message) {
    $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $('#toast').hidden = true; }, 2400);
  }
  function render() {
    $('#date-label').textContent = 'DECEMBER 25 · ' + new Date().getFullYear();
    $('#letter-to').textContent = 'TO ' + state.recipient; $('#letter-message').textContent = state.message;
    $('#memory-badge').textContent = isDemo() ? '回忆示意' : state.photos.length + ' 段回忆';
    $('#add-label').textContent = isDemo() ? '挂上我的照片' : '添加照片';
    document.querySelectorAll('[data-palette]').forEach(function (button) { button.classList.toggle('theme-active', button.dataset.palette === state.palette); button.setAttribute('aria-pressed', String(button.dataset.palette === state.palette)); });
    const row = $('#memory-row'); row.replaceChildren();
    state.photos.forEach(function (photo, index) {
      const tile = document.createElement('div'); tile.className = 'memory-thumb';
      const preview = document.createElement('button'); preview.style.cssText = 'display:block;width:100%;height:100%;background:transparent'; preview.setAttribute('aria-label', '查看第 ' + (index + 1) + ' 张照片');
      const image = document.createElement('img'); image.src = scene.resolvePath(photo.path); image.alt = photo.demo ? '冬日回忆示意插画' : '我的圣诞回忆'; preview.append(image); preview.onclick = function () { previewPhoto(index); };
      const remove = document.createElement('button'); remove.className = 'remove-photo'; remove.textContent = '×'; remove.setAttribute('aria-label', '移除第 ' + (index + 1) + ' 张照片');
      remove.onclick = function () { state.photos.splice(index, 1); refreshPhotos(); persist(); };
      tile.append(preview, remove); row.append(tile);
    });
    if (state.photos.length < 6 || isDemo()) {
      const add = document.createElement('button'); add.className = 'add-memory'; add.textContent = '＋'; add.setAttribute('aria-label', '选择照片'); add.onclick = choosePhotos; row.append(add);
    }
    if (state.photos.length < 5) {
      const note = document.createElement('span'); note.className = 'memory-note'; note.textContent = isDemo() ? '换上你的照片\n让回忆发光' : state.photos.length + '/6 张照片\n每一张，都很特别'; row.append(note);
    }
  }
  function refreshPhotos() { photosReady = scene.setPhotos(state.photos); render(); }
  function choosePhotos() {
    if (state.photos.length >= 6 && !isDemo()) { toast('最多挂 6 张，先移除一张再添加吧'); return; }
    $('#photo-files').click();
  }
  function compressFile(file) {
    return new Promise(function (resolve, reject) {
      const image = new Image(), url = URL.createObjectURL(file);
      image.onload = function () {
        try {
          const scale = Math.min(1, 900 / Math.max(image.width, image.height));
          const small = document.createElement('canvas'); small.width = Math.max(1, Math.round(image.width * scale)); small.height = Math.max(1, Math.round(image.height * scale));
          small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
          resolve({ id: 'photo-' + Date.now() + '-' + Math.random().toString(36).slice(2), path: small.toDataURL('image/jpeg', 0.82), demo: false });
        } catch (error) { reject(error); } finally { URL.revokeObjectURL(url); }
      };
      image.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Unsupported image')); }; image.src = url;
    });
  }
  $('#photo-files').addEventListener('change', async function (event) {
    const current = isDemo() ? [] : state.photos;
    const files = Array.from(event.target.files).slice(0, 6 - current.length); event.target.value = '';
    if (!files.length) return;
    $('#add-photos').disabled = true;
    const results = await Promise.allSettled(files.map(compressFile));
    const photos = results.filter(function (result) { return result.status === 'fulfilled'; }).map(function (result) { return result.value; });
    if (photos.length) { state.photos = current.concat(photos); refreshPhotos(); persist(); toast('回忆已挂上圣诞树'); }
    else toast('照片暂未添加，请尝试 JPG 或 PNG 图片');
    $('#add-photos').disabled = false;
  });
  function openEditor() {
    lastFocus = document.activeElement; $('#recipient').value = state.recipient; $('#message').value = state.message;
    $('#editor').hidden = false; $('#recipient').focus();
  }
  function closeEditor() { $('#editor').hidden = true; if (lastFocus) lastFocus.focus(); }
  function previewPhoto(index) {
    const photo = state.photos[index]; if (!photo) return;
    lastFocus = document.activeElement; $('#large-photo').src = scene.resolvePath(photo.path);
    $('#lightbox').hidden = false; $('#close-lightbox').focus();
  }
  function closeLightbox() { $('#lightbox').hidden = true; if (lastFocus) lastFocus.focus(); }
  $('#edit-letter').onclick = openEditor; $('#edit-message').onclick = openEditor;
  $('#close-editor').onclick = closeEditor;
  $('#editor').addEventListener('click', function (event) { if (event.target === this) closeEditor(); });
  $('#save-message').onclick = function () {
    state.recipient = Array.from($('#recipient').value.trim() || defaults.recipient).slice(0, 12).join('');
    state.message = Array.from($('#message').value.trim() || defaults.message).slice(0, 60).join('');
    render(); persist(); closeEditor();
  };
  defaults.message && [defaults.message, '把今年的好回忆，送给明年的我们。', '圣诞快乐。见字如面，想念有声。'].forEach(function (text) {
    const button = document.createElement('button'); button.className = 'preset'; button.textContent = text;
    button.onclick = function () { $('#message').value = text; }; $('#presets').append(button);
  });
  $('#close-lightbox').onclick = closeLightbox;
  $('#lightbox').onclick = function (event) { if (event.target === this) closeLightbox(); };
  document.addEventListener('keydown', function (event) {
    const container = !$('#lightbox').hidden ? $('#lightbox') : !$('#editor').hidden ? $('#editor') : null;
    if (!container) return;
    if (event.key === 'Escape') { if (container.id === 'editor') closeEditor(); else closeLightbox(); }
    if (event.key === 'Tab') {
      const controls = Array.from(container.querySelectorAll('button,input,textarea'));
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  $('#add-photos').onclick = choosePhotos;
  document.querySelectorAll('[data-palette]').forEach(function (button) { button.onclick = function () { state.palette = button.dataset.palette; scene.setPalette(state.palette); render(); persist(); }; });
  canvas.addEventListener('pointerdown', function (event) { canvas.setPointerCapture(event.pointerId); touch = { x: event.clientX, startX: event.clientX, moved: false }; });
  canvas.addEventListener('pointermove', function (event) {
    if (!touch) return; if (Math.abs(event.clientX - touch.startX) > 7) touch.moved = true;
    scene.drag(event.clientX - touch.x); touch.x = event.clientX;
  });
  canvas.addEventListener('pointerup', function (event) {
    if (touch && !touch.moved) { const rect = canvas.getBoundingClientRect(); const index = scene.hitTest(event.clientX - rect.left, event.clientY - rect.top); if (index >= 0) previewPhoto(index); }
    touch = null;
  });
  canvas.addEventListener('pointercancel', function () { touch = null; });
  canvas.addEventListener('keydown', function (event) { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); scene.drag(event.key === 'ArrowLeft' ? -20 : 20); } });
  $('#save-card').onclick = async function () {
    const button = $('#save-card'); button.disabled = true; button.textContent = '正在制作圣诞卡';
    try {
      await photosReady; scene.stop(); scene.draw();
      const poster = document.createElement('canvas'); poster.width = 750; poster.height = 1200;
      ChristmasScene.drawPostcard(poster.getContext('2d'), canvas, { width: 750, height: 1200, year: new Date().getFullYear(), recipient: state.recipient, message: state.message });
      const blob = await new Promise(function (resolve, reject) { poster.toBlob(function (result) { if (result) resolve(result); else reject(new Error('Could not export card')); }, 'image/png'); });
      const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = '冬日来信-圣诞卡.png'; link.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000); toast('圣诞卡已制作，快把心意送出去吧');
    } catch (_) { toast('暂时没保存成功，请重试'); }
    finally { scene.start(); button.disabled = false; button.innerHTML = '保存这份圣诞心意 <span>↓</span>'; }
  };
  new ResizeObserver(function () { scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1); }).observe(stage);
  document.addEventListener('visibilitychange', function () { if (document.hidden) scene.stop(); else scene.start(); });
  scene.setPalette(state.palette); refreshPhotos(); scene.start();
})();
