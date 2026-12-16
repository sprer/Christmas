export const MAX_CUSTOM_MUSIC_BYTES = 8 * 1024 * 1024;

function audioExtension(name) {
  return (String(name || '').match(/\.(mp3|m4a|wav|aac)$/i) || [])[1]?.toLowerCase() || '';
}

export function selectCustomMusic() {
  // #ifdef H5
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.mp3,.m4a,.wav,.aac,audio/mpeg,audio/mp4,audio/wav,audio/aac';
    let settled = false;
    let cancelTimer;
    const cleanup = () => { clearTimeout(cancelTimer); window.removeEventListener('focus', cancelAfterPicker); };
    const cancel = () => { if (settled) return; settled = true; cleanup(); reject(new Error('cancel')); };
    const cancelAfterPicker = () => { cancelTimer = setTimeout(() => { if (!input.files?.length) cancel(); }, 300); };
    input.onchange = () => {
      if (settled) return;
      settled = true; cleanup();
      const file = input.files?.[0];
      if (!file) { reject(new Error('cancel')); return; }
      const extension = audioExtension(file.name);
      if (!extension) { reject(new Error('unsupported_audio')); return; }
      if (file.size > MAX_CUSTOM_MUSIC_BYTES) { reject(new Error('audio_too_large')); return; }
      const path = URL.createObjectURL(file);
      resolve({ id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), label: Array.from(file.name).slice(0, 24).join(''), name: file.name, path, src: path, file, mime: file.type || 'audio/' + extension, custom: true });
    };
    input.oncancel = cancel;
    window.addEventListener('focus', cancelAfterPicker, { once: true });
    input.click();
  });
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => uni.chooseMessageFile({
    count: 1,
    type: 'file',
    extension: ['mp3', 'm4a', 'wav', 'aac'],
    success: result => {
      const file = result.tempFiles?.[0];
      if (!file) { reject(new Error('cancel')); return; }
      const extension = audioExtension(file.name || file.path);
      if (!extension) { reject(new Error('unsupported_audio')); return; }
      if (file.size > MAX_CUSTOM_MUSIC_BYTES) { reject(new Error('audio_too_large')); return; }
      const path = wx.env.USER_DATA_PATH + '/winter-custom-music-' + Date.now() + '.' + extension;
      wx.getFileSystemManager().copyFile({ srcPath: file.path, destPath: path,
        success: () => resolve({ id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), label: Array.from(file.name || '我的音乐').slice(0, 24).join(''), name: file.name || ('我的音乐.' + extension), path, src: path, localPath: path, mime: ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac' })[extension], custom: true }),
        fail: reject });
    },
    fail: reject
  }));
  // #endif
}

export function removeCustomMusicFile(music) {
  if (!music || music.remote) return;
  // #ifdef H5
  if (music.path?.startsWith('blob:')) URL.revokeObjectURL(music.path);
  // #endif
  // #ifdef MP-WEIXIN
  if (music.path?.startsWith(wx.env.USER_DATA_PATH + '/winter-custom-music-')) {
    wx.getFileSystemManager().unlink({ filePath: music.path, fail() {} });
  }
  // #endif
}
