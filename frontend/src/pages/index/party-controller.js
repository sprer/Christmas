import { createCatchGame, startCatchGame, advanceCatchGame, collectDrop, pauseCatchGame, resumeCatchGame, createDuetGame, answerDuet, duetMatches, CATCH_DURATION, DROP_FLIGHT } from '../../lib/christmas-party.mjs';
import { createPartyAudio, MUSIC_TRACKS } from '../../lib/party-audio';

export function partyData() {
  return { catchGame: createCatchGame(), bestCatch: 0, duetGame: createDuetGame(), duetChoice: -1,
    musicStatus: 'paused', musicTrack: 'bells', musicTracks: MUSIC_TRACKS,
    playSections: [{ id: 'relax', label: '小互动' }, { id: 'gifts', label: '翻翻乐' }, { id: 'catch', label: '接礼物' }, { id: 'duet', label: '默契题' }] };
}

export const partyComputed = {
  availableMusicTracks() { return this.customMusic ? this.musicTracks.concat(this.customMusic) : this.musicTracks; },
  catchSeconds() { return Math.ceil((CATCH_DURATION - this.catchGame.elapsed) / 1000); },
  catchProgress() { return Math.max(0, 100 - this.catchGame.elapsed / CATCH_DURATION * 100); },
  visibleDrops() { return this.catchGame.drops.map(drop => ({ ...drop, left: (drop.lane * 24 + 2) + '%', top: (4 + (this.catchGame.elapsed - drop.born) / DROP_FLIGHT * 76) + '%' })); },
  duetQuestion() { return this.duetGame.questions[this.duetGame.index]; },
  duetScore() { return duetMatches(this.duetGame); },
  duetReview() { return this.duetGame.phase === 'result' ? this.duetGame.questions.map((question, index) => ({ ...question, firstAnswer: question.options[this.duetGame.first[index]], secondAnswer: question.options[this.duetGame.second[index]], same: this.duetGame.first[index] === this.duetGame.second[index] })) : []; }
};

export const partyMethods = {
  initParty() {
    // #ifdef H5
    this._partyVisibility = () => { if (document.hidden) this.suspendParty(); };
    document.addEventListener('visibilitychange', this._partyVisibility);
    // #endif
  },
  choosePlayTab(id) {
    if (!this.playSections.some(tab => tab.id === id)) return;
    if (this.playTab === 'catch' && id !== 'catch') this.pauseCatch();
    this.playTab = id;
  },
  beginCatch() { this.clearCatchTimer(); this.catchGame = startCatchGame(); this.runCatchTimer(); },
  runCatchTimer() {
    this.clearCatchTimer(); this._catchLastAt = Date.now();
    this._catchTimer = setInterval(() => {
      if (!this._alive || !this._visible || !this.playOpen || this.playTab !== 'catch') { this.pauseCatch(); return; }
      this.syncCatchClock();
    }, 80);
  },
  syncCatchClock() {
    if (this.catchGame.status !== 'running') return;
    const now = Date.now(), delta = Math.max(0, now - this._catchLastAt); this._catchLastAt = now;
    this.catchGame = advanceCatchGame(this.catchGame, delta);
    if (this.catchGame.status === 'finished') {
      this.clearCatchTimer();
      if (this.catchGame.score > this.bestCatch) { this.bestCatch = this.catchGame.score; this.savePlaySettings(); }
    }
  },
  catchDrop(id) { this.syncCatchClock(); this.catchGame = collectDrop(this.catchGame, id); },
  clearCatchTimer() { clearInterval(this._catchTimer); this._catchTimer = null; },
  pauseCatch() { this.clearCatchTimer(); this.catchGame = pauseCatchGame(this.catchGame); },
  continueCatch() {
    if (this.catchGame.status !== 'paused') return;
    this.catchGame = resumeCatchGame(this.catchGame); this.runCatchTimer();
  },
  beginDuet() { this.duetChoice = -1; this.duetGame = { ...createDuetGame(), phase: 'first' }; },
  handoffDuet() {
    if (this.duetGame.phase !== 'handoff') return;
    this.duetChoice = -1; this.duetGame = { ...this.duetGame, phase: 'second', index: 0 };
  },
  submitDuetChoice() {
    const next = answerDuet(this.duetGame, this.duetChoice);
    if (next === this.duetGame) return;
    this.duetChoice = -1; this.duetGame = next;
  },
  changeMusicTrack(id) {
    const track = this.availableMusicTracks.find(item => item.id === id);
    if (!track) return;
    if (id !== this.musicTrack && !this.viewOnly) this.publishedID = '';
    this.musicTrack = id; this.savePlaySettings();
    if (['playing', 'loading'].includes(this.musicStatus)) this._partyAudio?.play(track);
  },
  toggleMusic() {
    if (['playing', 'loading'].includes(this.musicStatus)) { this._partyAudio?.pause(); return; }
    this.playMusic();
  },
  playMusic(automatic = false) {
    if (!this._partyAudio) this._partyAudio = createPartyAudio(
      status => { if (this._alive) this.musicStatus = status; },
      () => { if (this._alive) this.toast('音乐暂时无法播放，请稍后重试'); }
    );
    const track = this.availableMusicTracks.find(item => item.id === this.musicTrack) || this.musicTracks[0];
    this._partyAudio.play(track, { automatic });
  },
  suspendParty() { this.pauseCatch(); this._partyAudio?.pause(); },
  disposeParty() {
    this.clearCatchTimer(); this._partyAudio?.destroy(); this._partyAudio = null;
    // #ifdef H5
    if (this._partyVisibility) document.removeEventListener('visibilitychange', this._partyVisibility);
    // #endif
  }
};
