const environment = (import.meta.env.VITE_CLOUD_ENV || '').trim();
const service = (import.meta.env.VITE_CLOUD_SERVICE || '').trim();
let enabled = false;
// #ifdef MP-WEIXIN
enabled = Boolean(environment && service);
// #endif
export const cloudEnabled = enabled;
let initialized;
export async function callCloud(path, options = {}) {
  if (!enabled) throw new Error('cloud_not_configured');
  // #ifdef MP-WEIXIN
  if (!initialized) {
    const client = new wx.cloud.Cloud({ resourceEnv: environment });
    initialized = client.init().then(() => client).catch(error => { initialized = null; throw error; });
  }
  const client = await initialized;
  const result = await client.callContainer({ path, method: options.method || 'GET', data: options.data,
    dataType: options.responseType === 'arraybuffer' ? 'text' : 'json', responseType: options.responseType || 'text',
    header: { 'X-WX-SERVICE': service, 'Content-Type': options.contentType || 'application/json' } });
  if (result.statusCode < 200 || result.statusCode >= 300) throw new Error(result.data?.error || 'cloud_request_failed');
  return result;
  // #endif
}
export async function cloudPhoto(id) {
  // #ifdef MP-WEIXIN
  const result = await callCloud('/api/v1/photos/' + encodeURIComponent(id), { responseType: 'arraybuffer' });
  const typeKey = Object.keys(result.header || {}).find(key => key.toLowerCase() === 'content-type');
  const extension = typeKey && result.header[typeKey].includes('png') ? '.png' : '.jpg';
  const path = wx.env.USER_DATA_PATH + '/winter-shared-' + id + extension;
  await new Promise((resolve, reject) => wx.getFileSystemManager().writeFile({ filePath: path, data: result.data, success: resolve, fail: reject }));
  return path;
  // #endif
}
export async function cloudAudio(id, name = '') {
  // #ifdef MP-WEIXIN
  const fileSystem = wx.getFileSystemManager();
  const extension = (String(name).match(/\.(mp3|m4a|wav|aac)$/i) || [])[1]?.toLowerCase();
  if (extension) {
    const cached = wx.env.USER_DATA_PATH + '/winter-shared-audio-' + id + '.' + extension;
    try { fileSystem.accessSync(cached); return cached; } catch (_) {}
  }
  const result = await callCloud('/api/v1/audio/' + encodeURIComponent(id), { responseType: 'arraybuffer' });
  const typeKey = Object.keys(result.header || {}).find(key => key.toLowerCase() === 'content-type');
  const mime = typeKey ? result.header[typeKey].toLowerCase() : '';
  const actualExtension = mime.includes('mpeg') ? 'mp3' : mime.includes('mp4') ? 'm4a' : mime.includes('aac') ? 'aac' : mime.includes('wav') ? 'wav' : extension;
  if (!actualExtension) throw new Error('unsupported_audio');
  const path = wx.env.USER_DATA_PATH + '/winter-shared-audio-' + id + '.' + actualExtension;
  try { fileSystem.accessSync(path); return path; } catch (_) {}
  await new Promise((resolve, reject) => fileSystem.writeFile({ filePath: path, data: result.data, success: resolve, fail: reject }));
  return path;
  // #endif
}
