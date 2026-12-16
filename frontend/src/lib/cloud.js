const environment = import.meta.env.VITE_CLOUD_ENV || '';
const service = import.meta.env.VITE_CLOUD_SERVICE || '';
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
