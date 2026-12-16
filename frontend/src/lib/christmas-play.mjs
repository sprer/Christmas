export const PLAY_STORAGE_KEY = 'winter-letter-play-v1';
export const WISHES = [
  '圣诞快乐！新的一年也要常见面。',
  '今年的合照，明年继续拍。',
  '谢谢你陪我度过这一年。',
  '天气再冷，也记得好好吃饭。',
  '新的一年，想见的人都能见到。',
  '希望明年的我们，还有很多合照。',
  '忙完这一阵，一起去吃顿好的吧。',
  '天冷了，记得穿上最暖的那件外套。',
  '这个圣诞，想把好心情分你一半。',
  '下次见面，一起补上今年的拥抱。',
  '今天可以早点休息，明天再继续加油。',
  '新的一年，做点一直想做的事吧。'
];

export function drawWish(previous = '', random = Math.random) {
  const choices = WISHES.filter(wish => wish !== previous);
  return choices[Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)))];
}

const GIFTS = [
  { pair: 'tree', label: '圣诞树', icon: '🎄' },
  { pair: 'bell', label: '铃铛', icon: '🔔' },
  { pair: 'snow', label: '雪花', icon: '❄' },
  { pair: 'star', label: '星星', icon: '⭐' }
];

export function createGiftGame(random = Math.random) {
  const cards = GIFTS.flatMap(gift => [0, 1].map(copy => ({ ...gift, id: gift.pair + copy })));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return { cards, open: [], matched: [], moves: 0, pairs: 0, locked: false, finished: false };
}

export function flipGift(game, index) {
  if (!Number.isInteger(index) || !game.cards[index] || game.locked || game.finished || game.open.includes(index) || game.matched.includes(index)) return game;
  if (game.open.length === 0) return { ...game, open: [index] };
  const first = game.open[0], moves = game.moves + 1;
  if (game.cards[first].pair !== game.cards[index].pair) return { ...game, open: [first, index], moves, locked: true };
  const pairs = game.pairs + 1;
  return { ...game, open: [], matched: [...game.matched, first, index], moves, pairs, finished: pairs === GIFTS.length };
}

export function settleGiftTurn(game) {
  return game.locked ? { ...game, open: [], locked: false } : game;
}
