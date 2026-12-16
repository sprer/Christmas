import { cloudEnabled, cloudAudio } from './cloud';

export const MUSIC_TRACKS = [
  { id: 'bells', label: '圣诞小铃', src: '/static/audio/winter-bells.wav', file: 'static/audio/winter-bells.wav' },
  { id: 'snow', label: '窗边落雪', src: '/static/audio/window-snow.wav', file: 'static/audio/window-snow.wav' }
];

export function createPartyAudio(onState, onError) {
  let player;
  let current = '';
  let playGeneration = 0;
  let quietFailure = false;
  let requested = false;
  let disposed = false;
  function fail() {
    if (disposed || !requested) return;
    requested = false; current = '';
    onState(quietFailure ? 'ready' : 'paused');
    if (!quietFailure) onError();
  }
  // #ifdef H5
  player = document.createElement('audio');
  player.setAttribute('data-winter-music', ''); player.setAttribute('aria-hidden', 'true');
  player.preload = 'none'; player.loop = true; player.volume = 0.25; player.hidden = true;
  player.addEventListener('playing', () => { if (requested && !disposed) onState('playing'); });
  player.addEventListener('pause', () => { if (!disposed) onState('paused'); });
  player.addEventListener('error', fail);
  document.body.appendChild(player);
  // #endif
  // #ifdef MP-WEIXIN
  player = uni.createInnerAudioContext(); player.loop = true; player.volume = 0.25;
  player.onPlay(() => { if (requested && !disposed) onState('playing'); }); player.onPause(() => { if (!disposed) onState('paused'); });
  player.onStop(() => { if (!disposed) onState('paused'); }); player.onError(fail);
  // #endif
  return {
    async play(selection, { automatic = false } = {}) {
      if (disposed) return;
      const track = selection && typeof selection === 'object' ? selection : MUSIC_TRACKS.find(item => item.id === selection) || MUSIC_TRACKS[0];
      const generation = ++playGeneration;
      quietFailure = automatic; requested = true;
      onState('loading');
      if (current !== track.id) {
        player.stop?.();
        current = '';
        // #ifdef H5
        player.src = track.src;
        // #endif
        // #ifdef MP-WEIXIN
        try {
          if (track.remote && cloudEnabled) {
            const localPath = await cloudAudio(track.id, track.name);
            if (generation !== playGeneration) return;
            player.src = localPath;
          } else if (track.localPath || track.path?.startsWith(wx.env.USER_DATA_PATH + '/')) {
            player.src = track.localPath || track.path;
          } else if (track.file) {
            const fileSystem = wx.getFileSystemManager();
            const binary = await new Promise((resolve, reject) => fileSystem.readFile({
              filePath: track.file, success: result => resolve(result.data), fail: reject
            }));
            if (generation !== playGeneration) return;
            const extension = track.file.split('.').pop() || 'wav';
            const localPath = `${wx.env.USER_DATA_PATH}/winter-party-${track.id}.${extension}`;
            await new Promise((resolve, reject) => fileSystem.writeFile({
              filePath: localPath, data: binary, success: resolve, fail: reject
            }));
            if (generation !== playGeneration) return;
            player.src = localPath;
          } else {
            player.src = track.src;
          }
        } catch (_) {
          if (generation === playGeneration) fail();
          return;
        }
        // #endif
        if (generation === playGeneration) current = track.id;
      }
      if (generation !== playGeneration) return;
      onState('loading');
      try { await player.play(); }
      catch (_) { if (generation === playGeneration) fail(); }
    },
    pause() { if (disposed) return; playGeneration++; requested = false; player.pause(); onState('paused'); },
    destroy() {
      playGeneration++; requested = false; disposed = true;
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
