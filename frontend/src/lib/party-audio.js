export const MUSIC_TRACKS = [
  { id: 'bells', label: '圣诞小铃', src: '/static/audio/winter-bells.wav', file: 'static/audio/winter-bells.wav' },
  { id: 'snow', label: '窗边落雪', src: '/static/audio/window-snow.wav', file: 'static/audio/window-snow.wav' }
];

export function createPartyAudio(onState, onError) {
  let player;
  // #ifdef H5
  player = document.createElement('audio');
  player.setAttribute('data-winter-music', ''); player.setAttribute('aria-hidden', 'true');
  player.preload = 'none'; player.loop = true; player.volume = 0.25; player.hidden = true;
  player.addEventListener('playing', () => onState('playing'));
  player.addEventListener('pause', () => onState('paused'));
  player.addEventListener('error', () => { onState('paused'); onError(); });
  document.body.appendChild(player);
  // #endif
  // #ifdef MP-WEIXIN
  player = uni.createInnerAudioContext(); player.loop = true; player.volume = 0.25;
  player.onPlay(() => onState('playing')); player.onPause(() => onState('paused'));
  player.onStop(() => onState('paused')); player.onError(() => { onState('paused'); onError(); });
  // #endif
  let current = '';
  let playGeneration = 0;
  return {
    async play(id) {
      const track = MUSIC_TRACKS.find(item => item.id === id) || MUSIC_TRACKS[0];
      const generation = ++playGeneration;
      if (current !== track.id) {
        player.stop?.();
        current = track.id;
        // #ifdef H5
        player.src = track.src;
        // #endif
        // #ifdef MP-WEIXIN
        try {
          const fileSystem = wx.getFileSystemManager();
          const binary = await new Promise((resolve, reject) => fileSystem.readFile({
            filePath: track.file, success: result => resolve(result.data), fail: reject
          }));
          if (generation !== playGeneration) return;
          const localPath = `${wx.env.USER_DATA_PATH}/winter-party-${track.id}.wav`;
          await new Promise((resolve, reject) => fileSystem.writeFile({
            filePath: localPath, data: binary, success: resolve, fail: reject
          }));
          if (generation !== playGeneration) return;
          player.src = localPath;
        } catch (_) {
          current = '';
          if (generation === playGeneration) { onState('paused'); onError(); }
          return;
        }
        // #endif
      }
      if (generation !== playGeneration) return;
      onState('loading');
      try { const pending = player.play(); if (pending?.catch) pending.catch(() => { onState('paused'); onError(); }); }
      catch (_) { onState('paused'); onError(); }
    },
    pause() { playGeneration++; player.pause(); onState('paused'); },
    destroy() {
      playGeneration++;
      player.pause();
      // #ifdef H5
      player.removeAttribute('src'); player.load(); player.remove();
      // #endif
      // #ifdef MP-WEIXIN
      player.destroy();
      // #endif
    }
  };
}
