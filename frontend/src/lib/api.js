import { invoke } from './platform';
import { cloudEnabled, callCloud, cloudPhoto } from './cloud';
const uploadedPhotos = new Map();
let base = import.meta.env.VITE_API_BASE || '';
// #ifdef MP-WEIXIN
base = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8080';
// #endif
base = base.replace(/\/$/, '');
export function apiURL(path) { return base + path; }
export async function request(path, method = 'GET', data) {
  if (cloudEnabled) return (await callCloud('/api/v1' + path, { method, data })).data;
  const result = await invoke('request', { url: apiURL('/api/v1' + path), method, data, timeout: 15000, header: { 'Content-Type': 'application/json' } });
  if (result.statusCode < 200 || result.statusCode >= 300) throw new Error(result.data?.error || 'request_failed');
  return result.data;
}
export async function uploadPhoto(photo) {
  if (photo.demo) return photo.id;
  if (photo.remoteId) return photo.remoteId;
  if (uploadedPhotos.has(photo.id)) return uploadedPhotos.get(photo.id);
  // #ifdef MP-WEIXIN
  if (cloudEnabled) {
    const file = await new Promise((resolve, reject) => wx.getFileSystemManager().readFile({ filePath: photo.path, success: resolve, fail: reject }));
    const result = await callCloud('/api/v1/photos/raw', { method: 'POST', data: file.data, contentType: 'application/octet-stream' });
    uploadedPhotos.set(photo.id, result.data.id); return result.data.id;
  }
  // #endif
  // #ifdef H5
  const binary = await (await fetch(photo.path)).blob(), form = new FormData();
  form.append('photo', binary, 'memory.jpg');
  const response = await fetch(apiURL('/api/v1/photos'), { method: 'POST', body: form });
  const value = await response.json(); if (!response.ok) throw new Error(value.error || 'upload_failed'); uploadedPhotos.set(photo.id, value.id); return value.id;
  // #endif
  // #ifdef MP-WEIXIN
  const result = await invoke('uploadFile', { url: apiURL('/api/v1/photos'), filePath: photo.path, name: 'photo', timeout: 20000 });
  const value = JSON.parse(result.data); if (result.statusCode !== 201) throw new Error(value.error || 'upload_failed'); uploadedPhotos.set(photo.id, value.id); return value.id;
  // #endif
}
export async function publishTree(draft) {
  const photos = [];
  for (const photo of draft.photos) photos.push(await uploadPhoto(photo));
  return request('/trees', 'POST', { recipient: draft.recipient, message: draft.message, palette: draft.palette, photos });
}
export async function fetchTree(id) {
  const tree = await request('/trees/' + encodeURIComponent(id));
  const photos = await Promise.all(tree.photos.map(async id => /^demo-[1-4]$/.test(id)
    ? { id, demo: true, path: '/static/memory-' + id.slice(-1) + '.png' }
    : { id, remoteId: id, demo: false, path: cloudEnabled ? await cloudPhoto(id) : apiURL('/api/v1/photos/' + id) }));
  return { ...tree, photos };
}
export function shareURL(id) {
  let origin = base;
  // #ifdef MP-WEIXIN
  origin = import.meta.env.VITE_PUBLIC_SHARE_URL || (cloudEnabled ? '' : base);
  if (!origin) return '';
  // #endif
  // #ifdef H5
  origin = window.location.origin;
  // #endif
  return origin + '/#/pages/index/index?id=' + encodeURIComponent(id);
}
