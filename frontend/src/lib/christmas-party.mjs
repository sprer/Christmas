export const CATCH_DURATION = 20000;
export const DROP_FLIGHT = 2900;

export function createCatchGame() {
  return { status: 'idle', elapsed: 0, nextDrop: 0, drops: [], score: 0, caught: 0, missed: 0, mistakes: 0, combo: 0, maxCombo: 0, feedback: '礼物加分，雪团别点。' };
}

export function startCatchGame() {
  return advanceCatchGame({ ...createCatchGame(), status: 'running' }, 0);
}

export function advanceCatchGame(game, delta) {
  if (game.status !== 'running') return game;
  const elapsed = Math.min(CATCH_DURATION, game.elapsed + Math.max(0, Number.isFinite(delta) ? delta : 0));
  const expired = game.drops.filter(drop => elapsed - drop.born >= DROP_FLIGHT);
  const missed = game.missed + expired.filter(drop => drop.kind !== 'snow').length;
  const drops = game.drops.filter(drop => elapsed - drop.born < DROP_FLIGHT);
  let nextDrop = game.nextDrop;
  while (nextDrop * 600 <= elapsed && nextDrop * 600 < CATCH_DURATION) {
    const born = nextDrop * 600;
    const kind = nextDrop % 5 === 4 ? 'snow' : nextDrop % 7 === 6 ? 'star' : 'gift';
    const drop = { id: nextDrop, born, kind, lane: (nextDrop * 3 + Math.floor(nextDrop / 4)) % 4 };
    if (elapsed - born < DROP_FLIGHT) drops.push(drop);
    else if (kind !== 'snow') {
      // Account for drops skipped by a delayed timer without leaving stale targets.
      expired.push(drop);
    }
    nextDrop++;
  }
  const skipped = expired.filter(drop => !game.drops.some(old => old.id === drop.id) && drop.kind !== 'snow').length;
  return { ...game, elapsed, drops: elapsed === CATCH_DURATION ? [] : drops, nextDrop, missed: missed + skipped,
    combo: missed + skipped > game.missed ? 0 : game.combo, status: elapsed === CATCH_DURATION ? 'finished' : 'running' };
}

export function collectDrop(game, id) {
  if (game.status !== 'running') return game;
  const drop = game.drops.find(item => item.id === id);
  if (!drop) return game;
  const drops = game.drops.filter(item => item.id !== id);
  if (drop.kind === 'snow') return { ...game, drops, score: Math.max(0, game.score - 2), combo: 0, mistakes: game.mistakes + 1, feedback: '碰到雪团，扣 2 分。' };
  const combo = game.combo + 1;
  const gain = (drop.kind === 'star' ? 3 : 1) + Math.min(2, Math.floor(combo / 5));
  return { ...game, drops, score: game.score + gain, caught: game.caught + 1, combo, maxCombo: Math.max(game.maxCombo, combo),
    feedback: (drop.kind === 'star' ? '接到星星' : combo >= 5 ? combo + ' 连击' : '接住啦') + '，加 ' + gain + ' 分！' };
}

export function pauseCatchGame(game) { return game.status === 'running' ? { ...game, status: 'paused' } : game; }
export function resumeCatchGame(game) { return game.status === 'paused' ? { ...game, status: 'running' } : game; }

const QUESTIONS = [
  { id: 'evening', text: '圣诞夜最想怎么过？', options: ['窝在家看电影', '出门看灯光', '一起吃顿好的', '随便走走聊天'] },
  { id: 'drink', text: '天冷时会选哪杯？', options: ['热可可', '热奶茶', '热咖啡', '热水就很好'] },
  { id: 'gift', text: '收到哪种礼物最开心？', options: ['亲手做的小东西', '一直想要的实用品', '一顿好吃的', '一封认真写的信'] },
  { id: 'photo', text: '合照会先挑哪张？', options: ['两人都好看的', '笑得最开心的', '有点搞怪的', '随手拍最自然的'] },
  { id: 'trip', text: '放假更想去哪儿？', options: ['看雪的山里', '暖和的海边', '热闹的城市', '家附近就行'] },
  { id: 'meal', text: '聚餐最想吃什么？', options: ['热气腾腾的火锅', '烧烤或烤肉', '西餐加甜点', '一起在家做饭'] },
  { id: 'surprise', text: '更喜欢哪种安排？', options: ['提前计划好', '出发再看心情', '给我一个小惊喜', '一起商量着来'] },
  { id: 'memory', text: '最想留下什么纪念？', options: ['一张合照', '一段小视频', '一张票根', '一句当时说的话'] },
  { id: 'weather', text: '突然下雪了，会先做什么？', options: ['拍照发给对方', '喊对方出来看', '先堆个雪人', '在窗边安静看看'] },
  { id: 'nextyear', text: '明年一起做哪件小事？', options: ['去一个没去过的地方', '学做一道新菜', '多拍几张合照', '每月约一顿饭'] }
];

export function createDuetGame(random = Math.random) {
  const questions = QUESTIONS.map(question => ({ ...question, options: question.options.slice() }));
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return { phase: 'intro', questions: questions.slice(0, 5), index: 0, first: [], second: [] };
}

export function answerDuet(game, answer) {
  if (!['first', 'second'].includes(game.phase) || !Number.isInteger(answer) || answer < 0 || answer >= 4) return game;
  const key = game.phase, answers = [...game[key], answer], last = game.index + 1 === game.questions.length;
  return { ...game, [key]: answers, index: last ? 0 : game.index + 1, phase: last ? key === 'first' ? 'handoff' : 'result' : game.phase };
}

export function duetMatches(game) {
  return game.first.reduce((count, answer, index) => count + Number(answer === game.second[index]), 0);
}
