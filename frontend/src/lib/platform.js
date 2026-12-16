export const STORAGE_KEY = 'winter-letter-vue-v1';
export const DEFAULT_MESSAGE = '圣诞快乐！新的一年也要常见面。';
export const DEMO_PHOTOS = [1, 2, 3, 4].map(n => ({ id: 'demo-' + n, path: '/static/memory-' + n + '.png', demo: true }));
export const defaults = () => ({ recipient: '特别的你', message: DEFAULT_MESSAGE, palette: 'gold', photos: DEMO_PHOTOS.map(p => ({ ...p })) });
// Keep API references static so uni-app can include the required H5 implementations.
const calls = {
  chooseImage: options => uni.chooseImage(options),
  request: options => uni.request(options),
  showModal: options => uni.showModal(options),
  setClipboardData: options => uni.setClipboardData(options),
  // #ifdef MP-WEIXIN
  compressImage: options => uni.compressImage(options),
  uploadFile: options => uni.uploadFile(options),
  saveImageToPhotosAlbum: options => uni.saveImageToPhotosAlbum(options),
  // #endif
};
export function invoke(method, options = {}) {
  return new Promise((resolve, reject) => {
    if (!calls[method]) { reject(new Error('Unsupported platform method: ' + method)); return; }
    calls[method]({ ...options, success: resolve, fail: reject });
  });
}
export function loadDraft() {
  const result = defaults();
  try {
    const saved = uni.getStorageSync(STORAGE_KEY);
    if (!saved || typeof saved !== 'object') return result;
    if (typeof saved.recipient === 'string') result.recipient = Array.from(saved.recipient).slice(0, 12).join('');
    if (typeof saved.message === 'string') result.message = Array.from(saved.message).slice(0, 60).join('');
    if (['gold', 'rose', 'ice'].includes(saved.palette)) result.palette = saved.palette;
    if (Array.isArray(saved.photos)) result.photos = saved.photos.filter(p => {
      if (!p || typeof p.path !== 'string') return false;
      if (p.demo) return /^\/static\/memory-[1-4]\.png$/.test(p.path);
      // #ifdef H5
      return /^data:image\//.test(p.path);
      // #endif
      // #ifdef MP-WEIXIN
      if (!p.path.startsWith(wx.env.USER_DATA_PATH + '/winter-letter-')) return false;
      try { wx.getFileSystemManager().accessSync(p.path); return true; } catch (_) { return false; }
      // #endif
    }).slice(0, 6);
  } catch (_) {}
  return result;
}
export async function selectPhotos(count) {
  const selected = await invoke('chooseImage', { count, sizeType: ['compressed'], sourceType: ['album'] });
  const output = [];
  for (const original of selected.tempFilePaths.slice(0, count)) {
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
    let path = original;
    // #ifdef H5
    path = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const ratio = Math.min(1, 1200 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas'); canvas.width = Math.round(image.width * ratio); canvas.height = Math.round(image.height * ratio);
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height); resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch (error) { reject(error); }
      }; image.onerror = reject; image.src = original;
    });
    // #endif
    // #ifdef MP-WEIXIN
    try { path = (await invoke('compressImage', { src: original, quality: 78, compressedWidth: 1200 })).tempFilePath; } catch (_) {}
    const extension = (path.match(/\.(png|jpe?g)$/i) || ['', 'jpg'])[1];
    const destination = wx.env.USER_DATA_PATH + '/winter-letter-' + id + '.' + extension;
    await new Promise((resolve, reject) => wx.getFileSystemManager().copyFile({ srcPath: path, destPath: destination, success: resolve, fail: reject }));
    path = destination;
    // #endif
    output.push({ id, path, demo: false });
  }
  return output;
}
export function removeLocalPhoto(photo) {
  // #ifdef MP-WEIXIN
  if (photo && !photo.demo && photo.path.startsWith(wx.env.USER_DATA_PATH + '/winter-letter-')) wx.getFileSystemManager().unlink({ filePath: photo.path, fail() {} });
  // #endif
}
export async function getCanvas(page, selector) {
  await page.$nextTick();
  // #ifdef H5
  const wrapper = page.$el.querySelector(selector);
  if (!wrapper) throw new Error('Canvas not ready');
  const node = wrapper.tagName === 'CANVAS' ? wrapper : wrapper.querySelector('canvas');
  const rect = wrapper.getBoundingClientRect();
  if (!node) throw new Error('Canvas not ready');
  return { node, width: rect.width, height: rect.height, left: rect.left, top: rect.top };
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => uni.createSelectorQuery().in(page).select(selector).fields({ node: true, size: true, rect: true }).exec(result => result[0]?.node ? resolve(result[0]) : reject(new Error('Canvas not ready'))));
  // #endif
}
export async function canvasImage(canvas, source) {
  return new Promise((resolve, reject) => {
    const image = canvas.createImage ? canvas.createImage() : new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = source;
  });
}
export async function canvasSnapshot(canvas) {
  // #ifdef H5
  return canvas.toDataURL('image/png');
  // #endif
  // #ifdef MP-WEIXIN
  return (await new Promise((resolve, reject) => wx.canvasToTempFilePath({ canvas, fileType: 'png', success: resolve, fail: reject }))).tempFilePath;
  // #endif
}
export async function savePicture(path) {
  // #ifdef H5
  const response = await fetch(path);
  const objectURL = URL.createObjectURL(await response.blob());
  const link = document.createElement('a'); link.href = objectURL; link.download = '照片圣诞树-圣诞卡.png';
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(objectURL), 30000);
  // #endif
  // #ifdef MP-WEIXIN
  await invoke('saveImageToPhotosAlbum', { filePath: path });
  // #endif
}
