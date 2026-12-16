import test from 'node:test';
import assert from 'node:assert/strict';
import { WISHES, drawWish, createGiftGame, flipGift, settleGiftTurn } from '../src/lib/christmas-play.mjs';

test('a board can be completed in four pairs and does not accept more moves afterward', () => {
  let game = createGiftGame();
  const pairs = [...new Set(game.cards.map(card => card.pair))].map(pair => game.cards.flatMap((card, index) => card.pair === pair ? [index] : []));
  for (const pair of pairs) {
    assert.equal(pair.length, 2);
    game = flipGift(flipGift(game, pair[0]), pair[1]);
  }
  assert.equal(game.finished, true);
  assert.equal(game.moves, 4);
  assert.equal(game.matched.length, 8);
  assert.equal(flipGift(game, 0), game);
});

test('a mismatch stays visible and blocks rapid third taps until settled', () => {
  let game = createGiftGame();
  const second = game.cards.findIndex(card => card.pair !== game.cards[0].pair);
  game = flipGift(flipGift(game, 0), second);
  assert.equal(game.locked, true);
  assert.deepEqual(game.open, [0, second]);
  assert.equal(flipGift(game, 7), game);
  game = settleGiftTurn(game);
  assert.deepEqual(game.open, []);
  assert.equal(game.locked, false);
  assert.equal(game.moves, 1);
  assert.equal(game.pairs, 0);
});

test('tapping an open or matched card cannot earn another pair', () => {
  let game = createGiftGame();
  const second = game.cards.findIndex((card, index) => index > 0 && card.pair === game.cards[0].pair);
  game = flipGift(game, 0);
  assert.equal(flipGift(game, 0), game);
  game = flipGift(game, second);
  assert.equal(flipGift(game, 0), game);
  assert.equal(game.moves, 1);
  assert.equal(flipGift(game, -1), game);
  assert.equal(flipGift(game, 50), game);
});

test('wishes come from the local collection without immediately repeating', () => {
  for (const previous of WISHES) {
    for (const random of [() => 0, () => 0.5, () => 0.99999]) {
      const wish = drawWish(previous, random);
      assert.ok(WISHES.includes(wish));
      assert.notEqual(wish, previous);
    }
  }
});
