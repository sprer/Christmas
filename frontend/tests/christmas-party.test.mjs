import test from 'node:test';
import assert from 'node:assert/strict';
import { startCatchGame, advanceCatchGame, collectDrop, pauseCatchGame, resumeCatchGame, createDuetGame, answerDuet, duetMatches, CATCH_DURATION, DROP_FLIGHT } from '../src/lib/christmas-party.mjs';

test('collecting an item removes it so fast repeated taps cannot count twice', () => {
  let game = startCatchGame();
  const id = game.drops[0].id;
  game = collectDrop(game, id);
  assert.equal(game.score, 1);
  assert.equal(game.caught, 1);
  assert.equal(collectDrop(game, id), game);
});

test('snowballs deduct points without negative scores and break the combo', () => {
  let game = advanceCatchGame(startCatchGame(), 2400);
  const gift = game.drops.find(drop => drop.kind === 'gift');
  game = collectDrop(game, gift.id);
  const snow = game.drops.find(drop => drop.kind === 'snow');
  game = collectDrop(game, snow.id);
  assert.equal(game.score, 0);
  assert.equal(game.combo, 0);
  assert.equal(game.mistakes, 1);
});

test('stars and combo milestones award the advertised bonus', () => {
  let game = startCatchGame();
  for (let step = 0; step < 8; step++) {
    game = advanceCatchGame(game, step === 0 ? 0 : 600);
    for (const drop of game.drops.filter(drop => drop.kind !== 'snow')) game = collectDrop(game, drop.id);
  }
  assert.equal(game.caught, 7);
  assert.equal(game.maxCombo, 7);
  assert.equal(game.score, 12); // 7 catches + 2 star points + 3 combo points.
});

test('paused challenges do not lose time and finished challenges reject taps', () => {
  let game = pauseCatchGame(advanceCatchGame(startCatchGame(), 1000));
  assert.equal(advanceCatchGame(game, 999999), game);
  assert.equal(collectDrop(game, game.drops[0].id), game);
  game = advanceCatchGame(resumeCatchGame(game), CATCH_DURATION);
  assert.equal(game.elapsed, CATCH_DURATION);
  assert.equal(game.status, 'finished');
  assert.deepEqual(game.drops, []);
  assert.equal(collectDrop(game, 0), game);
});

test('expired targets cannot be collected after a delayed timer', () => {
  let game = advanceCatchGame(startCatchGame(), DROP_FLIGHT);
  assert.equal(collectDrop(game, 0), game);
  assert.equal(game.missed, 1);
  game = advanceCatchGame(startCatchGame(), 12000);
  assert.ok(game.drops.every(drop => game.elapsed - drop.born < DROP_FLIGHT));
  assert.ok(game.drops.length <= 5);
  assert.equal(game.missed, 13);
});

test('duet uses the same five questions, hides first answers until results, and scores correctly', () => {
  let game = { ...createDuetGame(() => 0.5), phase: 'first' };
  const questions = game.questions;
  assert.equal(new Set(questions.map(question => question.id)).size, 5);
  assert.equal(answerDuet(game, -1), game);
  for (const answer of [0, 1, 2, 3, 0]) game = answerDuet(game, answer);
  assert.equal(game.phase, 'handoff');
  assert.deepEqual(game.second, []);
  assert.equal(answerDuet(game, 0), game);
  game = { ...game, phase: 'second' };
  for (const answer of [0, 1, 0, 0, 0]) game = answerDuet(game, answer);
  assert.equal(game.phase, 'result');
  assert.equal(game.questions, questions);
  assert.equal(duetMatches(game), 3);
  assert.equal(answerDuet(game, 0), game);
});
