const { Scene, drawPostcard } = require('../../utils/christmas-scene');
const STORAGE_KEY = 'winter-letter-v1';
const DEFAULT_MESSAGE = '愿你的每个冬天，都有温暖相伴。';
const DEMO_PHOTOS = [1, 2, 3, 4].map(function (number) {
  return { id: 'demo-' + number, path: '/assets/memory-' + number + '.png', demo: true };
});

function callWx(method, options) {
  return new Promise(function (resolve, reject) {
    wx[method](Object.assign({}, options, { success: resolve, fail: reject }));
  });
}
function loadImage(canvas, path) {
  return new Promise(function (resolve, reject) {
    const image = canvas.createImage();
    image.onload = function () { resolve(image); }; image.onerror = reject; image.src = path;
  });
}
function decodeQuery(value, fallback, limit) {
  try { return Array.from(decodeURIComponent(value || fallback)).slice(0, limit).join(''); }
  catch (_) { return fallback; }
}

Page({
  data: {
    statusBarHeight: 24, year: new Date().getFullYear(), photos: DEMO_PHOTOS,
    recipient: '特别的你', message: DEFAULT_MESSAGE, palette: 'gold', isDemo: true,
    editorOpen: false, saving: false, draftRecipient: '', draftMessage: '',
    palettes: [{ id: 'gold', color: '#d9bb80' }, { id: 'rose', color: '#d99a92' }, { id: 'ice', color: '#9fc7cb' }],
    presets: ['愿你的每个冬天，都有温暖相伴。', '把今年的好回忆，送给明年的我们。', '圣诞快乐。见字如面，想念有声。']
  },
  onLoad(query) {
    this._alive = true; this._visible = true;
    let saved = {};
    try { saved = wx.getStorageSync(STORAGE_KEY) || {}; } catch (_) {}
    const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const fs = wx.getFileSystemManager();
    let photos = Array.isArray(saved.photos) ? saved.photos.filter(function (photo) {
      if (!photo || typeof photo.path !== 'string') return false;
      if (photo.demo) return /^\/assets\/memory-[1-4]\.png$/.test(photo.path);
      if (photo.path.indexOf(wx.env.USER_DATA_PATH + '/winter-letter-') !== 0) return false;
      try { fs.accessSync(photo.path); return true; } catch (_) { return false; }
    }).slice(0, 6) : DEMO_PHOTOS;
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 24, photos: photos,
      isDemo: photos.length > 0 && photos.every(function (p) { return p.demo; }),
      palette: ['gold', 'rose', 'ice'].indexOf(saved.palette) >= 0 ? saved.palette : 'gold',
      recipient: decodeQuery(query.recipient, typeof saved.recipient === 'string' ? saved.recipient : '特别的你', 12),
      message: decodeQuery(query.message, typeof saved.message === 'string' ? saved.message : DEFAULT_MESSAGE, 60) });
    if (wx.showShareMenu) wx.showShareMenu({ menus: ['shareAppMessage'] });
  },
  onReady() { this.initScene(); },
  onShow() { this._visible = true; if (this._scene) this._scene.start(); },
  onHide() { this._visible = false; if (this._scene) this._scene.stop(); },
  onUnload() { this._alive = false; if (this._scene) this._scene.dispose(); },
  onResize() { this.resizeScene(); },
  getCanvas(selector) {
    const self = this;
    return new Promise(function (resolve, reject) {
      self.createSelectorQuery().select(selector).fields({ node: true, size: true, rect: true }).exec(function (result) {
        if (result[0] && result[0].node) resolve(result[0]);
        else reject(new Error('Canvas not available'));
      });
    });
  },
  async initScene() {
    try {
      const rect = await this.getCanvas('#tree');
      if (!this._alive) return;
      this._canvas = rect.node; this._bounds = rect;
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this._scene = new Scene(rect.node, { width: rect.width, height: rect.height, dpr: info.pixelRatio });
      this._scene.setPalette(this.data.palette);
      this._photosReady = this._scene.setPhotos(this.data.photos);
      await this._photosReady;
      if (this._alive && this._visible) this._scene.start();
    } catch (_) { wx.showToast({ title: '画面加载失败，请重新打开', icon: 'none' }); }
  },
  resizeScene() {
    if (!this._scene) return;
    const self = this;
    wx.nextTick(async function () {
      try {
        const rect = await self.getCanvas('#tree');
        if (!self._alive) return;
        self._bounds = rect;
        self._scene.resize(rect.width, rect.height, self._scene.dpr);
      } catch (_) {}
    });
  },
  persist() {
    try {
      wx.setStorageSync(STORAGE_KEY, { photos: this.data.photos, palette: this.data.palette,
        recipient: this.data.recipient, message: this.data.message });
    } catch (_) { wx.showToast({ title: '修改已生效，本机存储暂不可用', icon: 'none' }); }
  },
  setPhotos(photos) {
    this.setData({ photos: photos, isDemo: photos.length > 0 && photos.every(function (p) { return p.demo; }) });
    if (this._scene) this._photosReady = this._scene.setPhotos(photos);
    this.persist();
  },
  async choosePhotos() {
    if (this._choosing) return;
    const current = this.data.isDemo ? [] : this.data.photos;
    const count = 6 - current.length;
    if (!count) { wx.showToast({ title: '最多挂 6 张，先移除一张再添加吧', icon: 'none' }); return; }
    this._choosing = true;
    const created = [];
    try {
      const result = await callWx('chooseMedia', { count: count, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'] });
      if (!this._alive) return;
      wx.showLoading({ title: '正在挂上回忆' });
      const fs = wx.getFileSystemManager();
      for (let i = 0; i < result.tempFiles.length; i++) {
        let source = result.tempFiles[i].tempFilePath;
        try { const smaller = await callWx('compressImage', { src: source, quality: 78, compressedWidth: 1200 }); source = smaller.tempFilePath; } catch (_) {}
        const extension = (source.match(/\.(jpe?g|png|webp|bmp)$/i) || [null, 'jpg'])[1];
        const id = Date.now().toString(36) + '-' + i + '-' + Math.random().toString(36).slice(2, 7);
        const path = wx.env.USER_DATA_PATH + '/winter-letter-' + id + '.' + extension;
        await new Promise(function (resolve, reject) { fs.copyFile({ srcPath: source, destPath: path, success: resolve, fail: reject }); });
        created.push({ id: id, path: path, demo: false });
      }
      if (this._alive) { this.setPhotos(current.concat(created)); wx.showToast({ title: '回忆已挂上圣诞树', icon: 'none' }); }
    } catch (error) {
      if (created.length && this._alive) this.setPhotos(current.concat(created));
      if (!/cancel/.test(error.errMsg || '')) wx.showToast({ title: created.length ? '部分照片已添加，请再试一次' : '照片暂未添加，请重试', icon: 'none' });
    } finally { this._choosing = false; wx.hideLoading(); }
  },
  removePhoto(event) {
    const index = Number(event.currentTarget.dataset.index), photos = this.data.photos.slice();
    const removed = photos.splice(index, 1)[0]; this.setPhotos(photos);
    if (removed && !removed.demo && removed.path.indexOf(wx.env.USER_DATA_PATH + '/winter-letter-') === 0) {
      wx.getFileSystemManager().unlink({ filePath: removed.path, fail: function () {} });
    }
  },
  previewPhoto(event) { this.showPhoto(Number(event.currentTarget.dataset.index)); },
  showPhoto(index) {
    const photo = this.data.photos[index];
    if (photo) wx.previewImage({ current: photo.path, urls: this.data.photos.map(function (p) { return p.path; }) });
  },
  changePalette(event) {
    const id = event.currentTarget.dataset.id;
    this.setData({ palette: id }); if (this._scene) this._scene.setPalette(id); this.persist();
  },
  onTreeStart(event) {
    const t = event.touches[0]; if (!t) return;
    const x = t.clientX === undefined ? t.x : t.clientX;
    this._touch = { startX: x, x: x, moved: false };
  },
  onTreeMove(event) {
    const t = event.touches[0]; if (!t || !this._touch || !this._scene) return;
    const x = t.clientX === undefined ? t.x : t.clientX;
    if (Math.abs(x - this._touch.startX) > 7) this._touch.moved = true;
    this._scene.drag(x - this._touch.x); this._touch.x = x;
  },
  onTreeEnd(event) {
    const touch = this._touch; this._touch = null;
    if (!touch || touch.moved || !this._scene) return;
    const t = event.changedTouches[0]; if (!t) return;
    const x = t.clientX === undefined ? t.x : t.clientX, y = t.clientY === undefined ? t.y : t.clientY;
    const index = this._scene.hitTest(x - this._bounds.left, y - this._bounds.top);
    if (index >= 0) this.showPhoto(index);
  },
  onTreeCancel() { this._touch = null; },
  noop() {},
  openEditor() { this.setData({ editorOpen: true, draftRecipient: this.data.recipient, draftMessage: this.data.message }); },
  closeEditor() { this.setData({ editorOpen: false }); },
  inputRecipient(event) { this.setData({ draftRecipient: event.detail.value }); },
  inputMessage(event) { this.setData({ draftMessage: event.detail.value }); },
  usePreset(event) { this.setData({ draftMessage: event.currentTarget.dataset.message }); },
  saveMessage() {
    this.setData({ recipient: this.data.draftRecipient.trim() || '特别的你', message: this.data.draftMessage.trim() || DEFAULT_MESSAGE, editorOpen: false }, () => this.resizeScene());
    this.persist();
  },
  async saveCard() {
    if (this.data.saving) return;
    if (!this._scene) { wx.showToast({ title: '圣诞树还在加载，请稍等', icon: 'none' }); return; }
    this.setData({ saving: true });
    try {
      await this._photosReady;
      this._scene.stop(); this._scene.draw();
      const snapshot = await callWx('canvasToTempFilePath', { canvas: this._canvas, fileType: 'png' });
      if (this._visible) this._scene.start();
      const result = await this.getCanvas('#poster'), canvas = result.node;
      canvas.width = 750; canvas.height = 1200;
      const image = await loadImage(canvas, snapshot.tempFilePath);
      drawPostcard(canvas.getContext('2d'), image, { width: 750, height: 1200, year: this.data.year, recipient: this.data.recipient, message: this.data.message });
      const card = await callWx('canvasToTempFilePath', { canvas: canvas, fileType: 'png', destWidth: 750, destHeight: 1200 });
      await callWx('saveImageToPhotosAlbum', { filePath: card.tempFilePath });
      wx.showToast({ title: '圣诞卡已保存到相册', icon: 'none' });
    } catch (error) {
      if (/auth|deny|denied/.test(error.errMsg || '')) {
        wx.showModal({ title: '允许保存圣诞卡', content: '请在设置中允许保存到相册，就能留下这份心意。', confirmText: '去设置', success: function (result) { if (result.confirm) wx.openSetting({}); } });
      } else wx.showToast({ title: '暂时没保存成功，请重试', icon: 'none' });
    } finally {
      if (this._alive) { this.setData({ saving: false }); if (this._visible) this._scene.start(); }
    }
  },
  onShareAppMessage() {
    return { title: this.data.recipient + '，这棵圣诞树送给你', path: '/pages/index/index?recipient=' + encodeURIComponent(this.data.recipient) + '&message=' + encodeURIComponent(this.data.message) };
  }
});
