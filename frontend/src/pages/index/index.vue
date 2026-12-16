<template>
  <view class="page" :style="{ paddingTop: statusBarHeight + 'px' }">
    <view class="topbar"><view class="brand"><text class="brand-star">✦</text><text>照片圣诞树</text></view></view>
    <view class="intro">
      <view class="headline">{{ viewOnly ? '有一棵圣诞树送给你' : '送你一棵圣诞树' }}</view>
      <view class="subtitle">{{ viewOnly ? '点开照片，看看属于你们的回忆。' : '挑几张喜欢的照片，再写句祝福。' }}</view>
    </view>
    <view class="tree-stage">
      <canvas v-if="!overlaysVisible" id="tree" canvas-id="tree" type="2d" :hidpi="false" class="tree-canvas" @touchstart="touchStart" @touchmove.stop.prevent="touchMove" @touchend="touchEnd" @touchcancel="touchCancel" @mousedown="mouseStart" />
      <view class="tree-hint">拖动旋转 · 点照片放大 · 点空白放烟花</view>
    </view>
    <view class="workbench">
      <view class="letter" @tap="openEditor"><view class="letter-copy"><view class="letter-to">给 {{ recipient }}</view><view class="letter-message">{{ message }}</view></view><button v-if="!viewOnly" role="button" tabindex="0" class="edit-letter" @tap.stop="openEditor">修改</button></view>
      <view class="leisure-bar"><button role="button" tabindex="0" class="leisure-play" @tap="openPlay"><text>✳</text>玩一会儿</button><button role="button" tabindex="0" class="leisure-music" :class="{ playing: musicStatus === 'playing' }" @tap="toggleMusic"><text>♫</text>{{ musicStatus === 'loading' ? '加载音乐…' : musicStatus === 'playing' ? '暂停音乐' : viewOnly ? '轻点播放音乐' : '听点音乐' }}</button></view>
      <view v-if="viewOnly && customMusic" class="shared-music-note">随信音乐：{{ customMusic.label }}</view>
      <view v-if="!viewOnly" class="studio">
        <view class="studio-header">
          <view class="photo-label"><text class="studio-title">照片</text><text class="photo-count">{{ isDemo ? '示例' : photos.length + ' / 6' }}</text></view>
          <view class="themes"><button role="button" tabindex="0" v-for="item in palettes" :key="item.id" class="theme-choice" :class="{ selected: palette === item.id }" :aria-label="item.label + '灯光'" :aria-pressed="palette === item.id" @tap="changePalette(item.id)"><view class="theme-swatch" :style="{ background: item.color }" /><text>{{ item.label }}</text></button></view>
        </view>
        <view class="memory-row">
          <view v-for="(photo, index) in photos" :key="photo.id" class="memory-thumb" @tap="previewPhoto(index)"><image class="photo-picture" :src="photo.path" mode="aspectFill" /><button role="button" tabindex="0" class="remove-photo" :aria-label="'移除第' + (index + 1) + '张照片'" @tap.stop="removePhoto(index)">×</button></view>
          <button role="button" tabindex="0" v-if="photos.length < 6 || isDemo" class="add-memory" aria-label="选择照片" @tap="choosePhotos">＋</button>
          <view v-if="photos.length < 5" class="memory-note">{{ isDemo ? '点击替换' : '最多6张' }}</view>
        </view>
        <view class="actions"><button role="button" tabindex="0" class="button-primary" :disabled="choosing" @tap="choosePhotos">{{ choosing ? '正在添加…' : isDemo ? '换上我的照片' : '添加照片' }}</button><button role="button" tabindex="0" class="button-secondary" @tap="openEditor">写祝福</button></view>
        <view class="keepsake-actions"><button role="button" tabindex="0" class="save-button" :disabled="saving" @tap="saveCard">{{ saving ? '正在生成…' : '保存圣诞卡' }}</button><view class="action-divider" /><button role="button" tabindex="0" class="save-button send-button" :disabled="publishing" @tap="sendTree">{{ publishing ? '正在生成…' : '分享给朋友' }}</button></view>
      </view>
      <view v-else class="studio received-studio"><button role="button" tabindex="0" class="button-primary" @tap="startMyTree">我也做一棵</button><button role="button" tabindex="0" class="save-button" :disabled="saving" @tap="saveCard">{{ saving ? '正在生成…' : '保存这张圣诞卡' }}</button></view>
      <view class="footer">{{ viewOnly ? '圣诞快乐' : '照片先保存在本机，确认分享后才上传' }}</view>
    </view>
    <view v-if="playOpen" class="sheet-backdrop" @tap="closePlay"><view class="editor-sheet play-sheet" @tap.stop>
      <view class="sheet-handle" /><view class="sheet-heading">玩一会儿<button role="button" tabindex="0" class="close-sheet" aria-label="关闭小乐园" @tap="closePlay">×</button></view>
      <view class="play-tabs"><button role="button" tabindex="0" v-for="tab in playSections" :key="tab.id" :aria-pressed="playTab === tab.id" class="play-tab" :class="{ active: playTab === tab.id }" @tap="choosePlayTab(tab.id)">{{ tab.label }}</button></view>
      <view v-if="playTab === 'relax'">
        <view class="music-panel"><view class="music-heading"><view><view class="play-label">听点圣诞小调</view><view class="play-caption">{{ viewOnly && customMusic ? '这首音乐随圣诞树一起分享' : '选一首原创曲，或添加自己的音乐' }}</view></view><button role="button" tabindex="0" class="music-toggle" :class="{ on: musicStatus === 'playing' }" @tap="toggleMusic">{{ musicStatus === 'loading' ? '正在准备' : musicStatus === 'playing' ? '暂停音乐' : '播放音乐' }}</button></view><view class="track-list"><button role="button" tabindex="0" v-for="track in availableMusicTracks" :key="track.id" class="track-choice" :class="{ active: musicTrack === track.id }" :aria-pressed="musicTrack === track.id" @tap="changeMusicTrack(track.id)">{{ track.label }}</button><button v-if="!viewOnly" role="button" tabindex="0" class="track-choice custom-track-choice" :disabled="choosingMusic" @tap="chooseCustomMusic">{{ choosingMusic ? '正在读取…' : customMusic ? '换一首本地音乐' : '＋ 自选音乐' }}</button><button v-if="customMusic && !customMusic.remote && !viewOnly" role="button" tabindex="0" class="track-choice remove-track-choice" @tap="clearCustomMusic">移除</button></view><view v-if="customMusic && !customMusic.remote && !viewOnly" class="music-file-note">音乐文件仅在确认分享时上传，最大 8 MB。</view></view>
        <view class="snow-row"><text class="play-label">今晚下点雪</text><view class="snow-options"><button role="button" tabindex="0" v-for="option in snowOptions" :key="option.id" class="snow-option" :class="{ active: snowMode === option.id }" :aria-pressed="snowMode === option.id" @tap="changeSnow(option.id)">{{ option.label }}</button></view></view>
        <button role="button" tabindex="0" class="firework-action" @tap="launchFireworks"><text class="firework-symbol">✳</text><view class="firework-copy"><view class="play-label">放一场烟花</view><view class="play-caption">也可以点圣诞树旁的空白处</view></view><text class="play-chevron">›</text></button>
        <view class="wish-card" :class="{ drawing: drawingWish }"><view class="wish-label">{{ drawnWish ? '抽到的祝福' : '抽一句祝福' }}</view><view class="wish-message" aria-live="polite">{{ drawingWish ? '挑一句给你…' : drawnWish || '想不到写什么，就抽一句吧。' }}</view><view class="wish-caption">{{ viewOnly ? '抽一句，也送给自己。' : '喜欢的话，可以用在圣诞卡上。' }}</view></view>
        <view class="actions wish-actions"><button role="button" tabindex="0" class="button-primary" :disabled="drawingWish" @tap="drawBlessing">{{ drawingWish ? '正在抽…' : drawnWish ? '再抽一句' : '抽一句' }}</button><button role="button" tabindex="0" v-if="drawnWish && !viewOnly" class="button-secondary" :disabled="drawingWish" @tap="useDrawnWish">用这句祝福</button></view>
      </view>
      <view v-else-if="playTab === 'gifts'" class="gift-game">
        <view class="game-help">翻开两张相同图案的礼物，找齐四对就过关。</view>
        <view class="game-stats"><text>已找到 {{ giftGame.pairs }} / 4 对</text><text>翻找 {{ giftGame.moves }} 次</text><text>{{ bestMoves ? '最佳 ' + bestMoves + ' 次' : '试试你的记性' }}</text></view>
        <view class="gift-grid">
          <button role="button" tabindex="0" v-for="(card, index) in giftGame.cards" :key="card.id" class="gift-card" :class="{ revealed: giftGame.open.includes(index), matched: giftGame.matched.includes(index), berry: index % 3 === 1 }" :disabled="giftGame.locked || giftGame.matched.includes(index)" :aria-label="giftGame.open.includes(index) || giftGame.matched.includes(index) ? (giftGame.matched.includes(index) ? '已配对：' : '已翻开：') + card.label : '第' + (index + 1) + '份礼物'" @tap="flipGiftAt(index)">
            <view v-if="giftGame.open.includes(index) || giftGame.matched.includes(index)" class="gift-face"><text class="gift-icon">{{ card.icon }}</text><text class="gift-label">{{ card.label }}</text></view>
            <view v-else class="gift-back"><view class="gift-bow"><view /><view /></view><view class="gift-box"><view class="gift-ribbon" /></view></view>
          </button>
        </view>
        <view class="game-result" aria-live="polite">{{ giftGame.finished ? '都找齐了！这一局用了 ' + giftGame.moves + ' 次。' : giftGame.locked ? '没有配对上，再记一下位置。' : giftGame.open.length ? '再翻一份，找找有没有相同的。' : giftGame.pairs ? '记住位置，继续找下一对。' : '先翻开一份礼物吧。' }}</view>
        <button role="button" tabindex="0" class="button-primary sheet-submit" @tap="restartGiftGame">{{ giftGame.finished ? '再玩一局' : '重新开始' }}</button>
      </view>
      <view v-else-if="playTab === 'catch'" class="catch-game">
        <view class="catch-heading"><view><view class="play-label">雪夜接礼物</view><view class="play-caption">礼物 +1，星星 +3，雪团 −2</view></view><view class="catch-clock">{{ catchSeconds }}<text> 秒</text></view></view>
        <view class="catch-progress"><view :style="{ width: catchProgress + '%' }" /></view>
        <view class="game-stats catch-stats"><text>{{ catchGame.score }} 分</text><text>{{ catchGame.combo ? catchGame.combo + ' 连击' : '每 5 连击加成' }}</text><text>最高 {{ bestCatch }} 分</text></view>
        <view class="catch-board" :class="{ resting: catchGame.status !== 'running' }">
          <view class="catch-hills" /><view class="catch-baseline">别让礼物落到雪地里</view>
          <button role="button" tabindex="0" v-for="drop in visibleDrops" :key="drop.id" class="falling-drop" :class="drop.kind" :style="{ left: drop.left, top: drop.top }" :disabled="catchGame.status !== 'running'" :aria-label="(drop.kind === 'snow' ? '避开雪团' : drop.kind === 'star' ? '接住星星' : '接住礼物') + drop.id" @tap.stop="catchDrop(drop.id)"><text v-if="drop.kind === 'snow'" class="snowball-icon">●</text><text v-else-if="drop.kind === 'star'" class="catch-star">✦</text><view v-else class="gift-back"><view class="gift-bow"><view /><view /></view><view class="gift-box"><view class="gift-ribbon" /></view></view></button>
          <view v-if="catchGame.status !== 'running'" class="catch-cover"><view class="catch-cover-symbol">{{ catchGame.status === 'finished' ? '✦' : catchGame.status === 'paused' ? 'Ⅱ' : '✧' }}</view><view class="catch-cover-title">{{ catchGame.status === 'finished' ? '本局 ' + catchGame.score + ' 分' : catchGame.status === 'paused' ? '歇一下，礼物等你' : '给你 20 秒，能接住几份？' }}</view><view class="catch-cover-copy">{{ catchGame.status === 'finished' ? '接住 ' + catchGame.caught + ' 份 · 最高 ' + catchGame.maxCombo + ' 连击' : catchGame.status === 'paused' ? '点击继续，倒计时才会恢复。' : '点下落的礼物和星星，避开白色雪团。' }}</view></view>
        </view>
        <view class="game-result" aria-live="polite">{{ catchGame.status === 'running' ? catchGame.feedback : catchGame.status === 'finished' ? (catchGame.score >= bestCatch && catchGame.score > 0 ? '这就是你的本机最高分！' : '再试一次，看看能不能多接几份。') : '关闭面板或切换玩法都会暂停本局。' }}</view>
        <button role="button" tabindex="0" class="button-primary sheet-submit" @tap="catchGame.status === 'running' ? pauseCatch() : catchGame.status === 'paused' ? continueCatch() : beginCatch()">{{ catchGame.status === 'running' ? '暂停挑战' : catchGame.status === 'paused' ? '继续挑战' : catchGame.status === 'finished' ? '再挑战一次' : '开始挑战' }}</button>
      </view>
      <view v-else-if="playTab === 'duet'" class="duet-game">
        <view v-if="duetGame.phase === 'intro'" class="duet-intro"><view class="duet-pair"><text>☕</text><text>☕</text></view><view class="duet-title">这五题，咱俩会选一样吗？</view><view class="duet-copy"><view>同一台手机，两个人轮流回答。</view><view>第一位答完再交给第二位，最后一起揭晓。</view></view><view class="duet-note">不用填名字，答案只留在本页。</view><button role="button" tabindex="0" class="button-primary sheet-submit" @tap="beginDuet">第一位开始</button></view>
        <view v-else-if="duetGame.phase === 'handoff'" class="duet-intro"><view class="duet-pair handoff">↔</view><view class="duet-title">轮到另一位了</view><view class="duet-copy"><view>把手机交给对方。</view><view>先别对答案，答完五题一起看。</view></view><view class="duet-note">前一位的选择已经收起来了。</view><button role="button" tabindex="0" class="button-primary sheet-submit" @tap="handoffDuet">第二位开始</button></view>
        <view v-else-if="duetGame.phase === 'first' || duetGame.phase === 'second'" class="duet-question"><view class="duet-meta"><text>{{ duetGame.phase === 'first' ? '第一位' : '第二位' }}</text><text>第 {{ duetGame.index + 1 }} / 5 题</text></view><view class="duet-title">{{ duetQuestion.text }}</view><view class="duet-options"><button role="button" tabindex="0" v-for="(option, index) in duetQuestion.options" :key="duetQuestion.id + index" class="duet-option" :class="{ selected: duetChoice === index }" :aria-pressed="duetChoice === index" @tap="duetChoice = index"><text class="duet-option-dot" />{{ option }}</button></view><button role="button" tabindex="0" class="button-primary sheet-submit" :disabled="duetChoice < 0" @tap="submitDuetChoice">{{ duetGame.index === 4 ? '答完了' : '下一题' }}</button></view>
        <view v-else class="duet-result"><view class="duet-result-score">{{ duetScore }}<text> / 5 题</text></view><view class="duet-title">{{ duetScore === 5 ? '五题全都想到一起了！' : duetScore >= 3 ? '不少想法都在同一边。' : '原来你是这么想的！' }}</view><view class="duet-copy">没有标准答案，刚好可以接着聊。</view><view class="duet-review"><view v-for="question in duetReview" :key="question.id" class="duet-review-item"><view class="duet-review-title">{{ question.text }}<text :class="{ same: question.same }">{{ question.same ? '选到一起' : '不太一样' }}</text></view><view>第一位：{{ question.firstAnswer }}</view><view>第二位：{{ question.secondAnswer }}</view></view></view><button role="button" tabindex="0" class="button-primary sheet-submit" @tap="beginDuet">换五题再玩</button></view>
      </view>
    </view></view>
    <view v-if="editorOpen" class="sheet-backdrop" @tap="editorOpen = false"><view class="editor-sheet" @tap.stop>
      <view class="sheet-handle" /><view class="sheet-heading">写张圣诞卡<button role="button" tabindex="0" class="close-sheet" aria-label="关闭祝福编辑" @tap="editorOpen = false">×</button></view>
      <view class="field-label">送给谁</view><input v-model="draftRecipient" class="recipient-input" maxlength="12" placeholder="填写名字或昵称" :adjust-position="true" />
      <view class="field-label">想说的话</view><textarea v-model="draftMessage" class="message-input" maxlength="60" placeholder="圣诞快乐！新的一年也要常见面。" :show-confirm-bar="false" />
      <view class="message-counter">{{ Array.from(draftMessage).length }} / 60 字</view>
      <view class="preset-label">也可以选一句</view><view class="presets"><button role="button" tabindex="0" v-for="preset in presets" :key="preset" class="preset" @tap="draftMessage = preset">{{ preset }}</button></view>
      <button role="button" tabindex="0" class="button-primary sheet-submit" @tap="saveMessage">保存祝福</button>
    </view></view>
    <view v-if="shareOpen" class="sheet-backdrop" @tap="shareOpen = false"><view class="editor-sheet share-sheet" @tap.stop>
      <view class="sheet-handle" /><view class="sheet-heading">圣诞树做好了<button role="button" tabindex="0" class="close-sheet" aria-label="关闭分享" @tap="shareOpen = false">×</button></view><view class="share-copy"><view>朋友打开后，就能看到照片和祝福。</view><view>链接 30 天内有效，请只发给想分享的人。</view></view>
      <view v-if="canCopyShare" class="share-address"><text selectable class="share-link">{{ publishedURL }}</text><view class="share-link-hint">长按或选中链接也能复制</view></view>
      <button role="button" tabindex="0" v-if="canCopyShare" class="button-primary sheet-submit" @tap="copyShare">复制分享链接</button>
      <!-- #ifdef MP-WEIXIN -->
      <button role="button" tabindex="0" class="button-primary sheet-submit share-wechat" open-type="share">发送给微信好友</button>
      <!-- #endif -->
      <button role="button" tabindex="0" class="share-close" @tap="shareOpen = false">返回编辑</button>
    </view></view>
    <canvas id="poster" canvas-id="poster" type="2d" :hidpi="false" class="poster-canvas" />
  </view>
</template>

<script>
import controller from './controller';
export default controller;
</script>

<style src="./base.css"></style>
<style>
/* #ifdef H5 */
.page { height: 100dvh; width: 100%; max-width: 430px; margin: 0 auto; position: relative; }
.tree-canvas { cursor: grab; }
.tree-canvas:active { cursor: grabbing; }
.sheet-backdrop { position: absolute; }
.memory-thumb uni-image { width: 100%; height: 100%; }
.button-primary:hover { background: #2b5943; }
.button-secondary:hover, .preset:hover { background: #e9e5da; }
@media (min-width: 600px) {
  .page { height: calc(100dvh - 40px); max-height: 900px; border-radius: 18px; border: 1px solid #365043; }
  body { background: #e8e9e3; }
}
/* #endif */
</style>
