import { Scene, drawPostcard } from '../../lib/christmas-scene';
import { STORAGE_KEY, defaults, loadDraft, selectPhotos, removeLocalPhoto, getCanvas, canvasImage, canvasSnapshot, savePicture, invoke } from '../../lib/platform';
import { publishTree, fetchTree, shareURL } from '../../lib/api';
import { PLAY_STORAGE_KEY, drawWish, createGiftGame, flipGift, settleGiftTurn } from '../../lib/christmas-play.mjs';
import { partyData, partyComputed, partyMethods } from './party-controller';

export default {
  data() {
    return { ...defaults(), ...partyData(), statusBarHeight: 20, year: new Date().getFullYear(), editorOpen: false,
      draftRecipient: '', draftMessage: '', saving: false, choosing: false, publishing: false,
      viewOnly: false, shareOpen: false, publishedID: '',
      playOpen: false, playTab: 'relax', snowMode: 'light', drawnWish: '', drawingWish: false,
      giftGame: createGiftGame(), bestMoves: 0,
      snowOptions: [{ id: 'off', label: '不下雪' }, { id: 'light', label: '小雪' }, { id: 'heavy', label: '大雪' }],
      palettes: [{ id: 'gold', label: '暖金', color: '#c1a054' }, { id: 'rose', label: '粉红', color: '#c6857e' }, { id: 'ice', label: '冰蓝', color: '#76a8b4' }],
      presets: ['圣诞快乐！新的一年也要常见面。', '谢谢你陪我度过这一年。', '今年的合照，明年继续拍。'] };
  },
  computed: { ...partyComputed, isDemo() { return this.photos.length > 0 && this.photos.every(photo => photo.demo); }, publishedURL() { return shareURL(this.publishedID); }, canCopyShare() { return Boolean(this.publishedURL); } },
  onLoad(query = {}) {
    this._alive = true; this._visible = true; Object.assign(this, loadDraft());
    try {
      const savedPlay = uni.getStorageSync(PLAY_STORAGE_KEY);
      if (['off', 'light', 'heavy'].includes(savedPlay?.snowMode)) this.snowMode = savedPlay.snowMode;
      if (Number.isInteger(savedPlay?.bestMoves) && savedPlay.bestMoves >= 4) this.bestMoves = savedPlay.bestMoves;
      if (Number.isInteger(savedPlay?.bestCatch) && savedPlay.bestCatch >= 0) this.bestCatch = savedPlay.bestCatch;
      if (this.musicTracks.some(track => track.id === savedPlay?.musicTrack)) this.musicTrack = savedPlay.musicTrack;
    } catch (_) {}
    this.initParty();
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync(); this.statusBarHeight = info.statusBarHeight || 20;
    if (query.recipient) this.recipient = Array.from(query.recipient).slice(0, 12).join('');
    if (query.message) this.message = Array.from(query.message).slice(0, 60).join('');
    if (query.id) this.loadSharedTree(query.id);
    // #ifdef MP-WEIXIN
    uni.showShareMenu({ menus: ['shareAppMessage'] });
    // #endif
  },
  async onReady() {
    try {
      const rect = await getCanvas(this, '#tree'); if (!this._alive) return;
      this._canvas = rect.node; this._bounds = rect;
      const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync();
      this._scene = new Scene(rect.node, { width: rect.width, height: rect.height, dpr: info.pixelRatio });
      this._scene.setSnow(this.snowMode);
      this.refreshScene(); if (this._visible) this._scene.start();
    } catch (_) { this.toast('画面还没准备好，请重新打开'); }
  },
  onShow() { this._visible = true; this._scene?.start(); },
  onHide() { this._visible = false; this._scene?.stop(); this.stopPlayTimers(); this.suspendParty(); },
  onUnload() { this._alive = false; this._scene?.dispose(); this.removeMouseListeners(); this.stopPlayTimers(); this.disposeParty(); },
  onResize() { this.resizeScene(); },
  onShareAppMessage() {
    const path = this.publishedID ? '/pages/index/index?id=' + this.publishedID : '/pages/index/index?recipient=' + encodeURIComponent(this.recipient) + '&message=' + encodeURIComponent(this.message);
    return { title: this.recipient + '，这棵圣诞树送给你', path };
  },
  methods: {
    ...partyMethods,
    toast(title) { uni.showToast({ title, icon: 'none' }); },
    openPlay() { this.editorOpen = false; this.shareOpen = false; this.playOpen = true; },
    closePlay() { this.playOpen = false; this.stopPlayTimers(); this.pauseCatch(); },
    stopPlayTimers() {
      clearTimeout(this._giftTimer); clearTimeout(this._wishTimer);
      this._giftTimer = null; this._wishTimer = null; this.drawingWish = false;
      this.giftGame = settleGiftTurn(this.giftGame);
    },
    savePlaySettings() {
      try { uni.setStorageSync(PLAY_STORAGE_KEY, { snowMode: this.snowMode, bestMoves: this.bestMoves, bestCatch: this.bestCatch, musicTrack: this.musicTrack }); } catch (_) {}
    },
    changeSnow(mode) {
      if (!['off', 'light', 'heavy'].includes(mode)) return;
      this.snowMode = mode; this._scene?.setSnow(mode); this.savePlaySettings();
    },
    launchFireworks() {
      if (!this._scene) { this.toast('画面还没准备好，请稍后再试'); return; }
      this.closePlay();
      const { width, height } = this._scene;
      this._scene.burst(width * 0.28, height * 0.32, 0);
      this._scene.burst(width * 0.73, height * 0.43, 240);
      this._scene.burst(width * 0.49, height * 0.24, 500);
    },
    drawBlessing() {
      if (this.drawingWish) return;
      this.drawingWish = true;
      this._wishTimer = setTimeout(() => {
        this._wishTimer = null;
        if (!this._alive) return;
        this.drawnWish = drawWish(this.drawnWish); this.drawingWish = false;
      }, 320);
    },
    useDrawnWish() {
      if (!this.drawnWish || this.viewOnly) return;
      this.closePlay(); this.openEditor(); this.draftMessage = this.drawnWish;
    },
    restartGiftGame() { clearTimeout(this._giftTimer); this._giftTimer = null; this.giftGame = createGiftGame(); },
    flipGiftAt(index) {
      const next = flipGift(this.giftGame, index);
      if (next === this.giftGame) return;
      this.giftGame = next;
      if (next.locked) this._giftTimer = setTimeout(() => {
        this._giftTimer = null;
        if (this._alive) this.giftGame = settleGiftTurn(this.giftGame);
      }, 750);
      if (next.finished) {
        if (!this.bestMoves || next.moves < this.bestMoves) { this.bestMoves = next.moves; this.savePlaySettings(); }
        this._scene?.burst(this._scene.width / 2, this._scene.height * 0.3);
      }
    },
    handleTreeTap(clientX, clientY) {
      if (!this._scene || !this._bounds) return;
      const x = clientX - this._bounds.left, y = clientY - this._bounds.top;
      if (x < 0 || y < 0 || x > this._scene.width || y > this._scene.height) return;
      const index = this._scene.hitTest(x, y);
      if (index >= 0) this.previewPhoto(index); else this._scene.burst(x, y);
    },
    async resizeScene() {
      if (!this._scene) return;
      try { const rect = await getCanvas(this, '#tree'); if (!this._alive) return; this._bounds = rect; this._scene.resize(rect.width, rect.height, this._scene.dpr); } catch (_) {}
    },
    refreshScene() {
      if (this._scene) { this._scene.setPalette(this.palette); this._photosReady = this._scene.setPhotos(this.photos); }
    },
    persist() {
      this.publishedID = '';
      if (this.viewOnly) return;
      try { uni.setStorageSync(STORAGE_KEY, { recipient: this.recipient, message: this.message, palette: this.palette, photos: this.photos }); }
      catch (_) { this.toast('修改已生效，请及时保存圣诞卡'); }
    },
    async choosePhotos() {
      if (this.choosing) return;
      const current = this.isDemo ? [] : this.photos;
      if (current.length >= 6) { this.toast('最多添加 6 张，请先移除一张'); return; }
      this.choosing = true;
      try { const added = await selectPhotos(6 - current.length); this.photos = current.concat(added); this.refreshScene(); this.persist(); this.toast('照片已添加'); }
      catch (error) { if (!/cancel/i.test(error.errMsg || '')) this.toast('照片暂未添加，请重试'); }
      finally { this.choosing = false; }
    },
    removePhoto(index) { const removed = this.photos.splice(index, 1)[0]; this.photos = this.photos.slice(); this.refreshScene(); this.persist(); removeLocalPhoto(removed); },
    previewPhoto(index) {
      const photo = this.photos[index]; if (photo) uni.previewImage({ current: photo.path, urls: this.photos.map(p => p.path) });
    },
    changePalette(id) { if (this.viewOnly) return; this.palette = id; this._scene?.setPalette(id); this.persist(); },
    touchStart(event) {
      const touch = event.touches?.[0]; if (!touch) return;
      this._lastTouchAt = Date.now();
      this._touch = { x: touch.clientX ?? touch.x, startX: touch.clientX ?? touch.x, startY: touch.clientY ?? touch.y, moved: false };
    },
    touchMove(event) {
      const touch = event.touches?.[0]; if (!touch || !this._touch || !this._scene) return;
      const x = touch.clientX ?? touch.x; if (Math.hypot(x - this._touch.startX, (touch.clientY ?? touch.y) - this._touch.startY) > 7) this._touch.moved = true;
      this._scene.drag(x - this._touch.x); this._touch.x = x;
    },
    touchEnd(event) {
      const gesture = this._touch; this._touch = null;
      const touch = event.changedTouches?.[0]; if (!gesture || gesture.moved || !touch || !this._scene) return;
      this.handleTreeTap(touch.clientX ?? touch.x, touch.clientY ?? touch.y);
    },
    touchCancel() { this._touch = null; },
    mouseStart(event) {
      // #ifdef H5
      if (Date.now() - (this._lastTouchAt || 0) < 700) return;
      this.removeMouseListeners();
      this._mouseX = event.clientX;
      const startX = event.clientX, startY = event.clientY;
      this._mouseMoved = false;
      this._mouseMove = move => {
        if (Math.hypot(move.clientX - startX, move.clientY - startY) > 7) this._mouseMoved = true;
        this._scene?.drag(move.clientX - this._mouseX); this._mouseX = move.clientX;
      };
      this._mouseUp = up => {
        if (!this._mouseMoved && this._scene && this._bounds) {
          this.handleTreeTap(up.clientX, up.clientY);
        }
        this.removeMouseListeners();
      };
      window.addEventListener('mousemove', this._mouseMove); window.addEventListener('mouseup', this._mouseUp, { once: true });
      // #endif
    },
    removeMouseListeners() {
      // #ifdef H5
      if (this._mouseMove) window.removeEventListener('mousemove', this._mouseMove);
      if (this._mouseUp) window.removeEventListener('mouseup', this._mouseUp);
      this._mouseMove = null; this._mouseUp = null;
      // #endif
    },
    openEditor() { if (this.viewOnly) return; this.draftRecipient = this.recipient; this.draftMessage = this.message; this.editorOpen = true; },
    saveMessage() {
      this.recipient = Array.from(this.draftRecipient.trim() || '特别的你').slice(0, 12).join('');
      this.message = Array.from(this.draftMessage.trim() || defaults().message).slice(0, 60).join('');
      this.editorOpen = false; this.persist(); this.resizeScene();
    },
    async saveCard() {
      if (this.saving || !this._scene) return; this.saving = true;
      try {
        await this._photosReady; this._scene.stop(); this._scene.draw();
        const snapshot = await canvasSnapshot(this._canvas); if (this._visible) this._scene.start();
        const { node } = await getCanvas(this, '#poster'); node.width = 750; node.height = 1200;
        const image = await canvasImage(node, snapshot);
        drawPostcard(node.getContext('2d'), image, { width: 750, height: 1200, year: this.year, recipient: this.recipient, message: this.message });
        await savePicture(await canvasSnapshot(node)); this.toast('圣诞卡已生成');
      } catch (error) {
        console.warn('[winter-letter] Card export failed:', error?.message || error?.errMsg || error?.type || 'unknown');
        if (/auth|deny|denied/i.test(error.errMsg || '')) {
          const answer = await invoke('showModal', { title: '需要相册权限', content: '请允许保存到相册后重试。', confirmText: '去设置' });
          if (answer.confirm) uni.openSetting({});
        } else this.toast('暂时没保存成功，请重试');
      } finally { this.saving = false; if (this._alive && this._visible) this._scene?.start(); }
    },
    async sendTree() {
      if (this.publishing) return;
      if (this.publishedID) { this.shareOpen = true; return; }
      const answer = await invoke('showModal', { title: '分享这棵圣诞树？', content: '确认后会上传当前照片和祝福，生成有效期 30 天的链接。拿到链接的人都能查看。', confirmText: '确认分享', cancelText: '继续编辑', confirmColor: '#345d43' });
      if (!answer.confirm) return;
      this.publishing = true;
      try { const tree = await publishTree(this); this.publishedID = tree.id; this.shareOpen = true; }
      catch (_) { this.toast('分享失败，请稍后重试或先保存圣诞卡'); }
      finally { this.publishing = false; }
    },
    async copyShare() {
      if (!this.canCopyShare) { this.toast('请使用“发送给微信好友”分享'); return; }
      try { await invoke('setClipboardData', { data: shareURL(this.publishedID) }); this.toast('分享链接已复制'); } catch (_) { this.toast('暂时无法复制，可长按下方链接复制'); }
    },
    async loadSharedTree(id) {
      uni.showLoading({ title: '正在打开圣诞树' });
      try {
        const tree = await fetchTree(id); if (!this._alive) return;
        this.recipient = tree.recipient; this.message = tree.message; this.photos = tree.photos; this.palette = tree.palette;
        this.year = new Date(tree.created_at).getFullYear();
        this.viewOnly = true; this.publishedID = tree.id; this.refreshScene(); this.resizeScene();
      } catch (_) { this.toast('无法打开，这个分享可能已经过期'); }
      finally { uni.hideLoading(); }
    },
    startMyTree() { Object.assign(this, loadDraft()); this.viewOnly = false; this.publishedID = ''; this.shareOpen = false; this.refreshScene(); this.resizeScene(); }
  }
};
