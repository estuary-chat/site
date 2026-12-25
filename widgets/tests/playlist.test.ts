import assert from 'node:assert/strict';
import test from 'node:test';
import { isRaw, must } from '../src/lib/check.ts';
import * as playlist from '../src/playlist/model.ts';
import { addressOf, playAll, videosIn } from '../src/playlist/youtube.ts';

test('playlist: finding the videos in what someone pastes', () => {
	const [one, two] = ['dQw4w9WgXcQ', '9bZkp7q19f0'];
	const links = [`https://www.youtube.com/watch?v=${one}&list=PLx&index=2`, `https://youtu.be/${one}?si=abc`, `https://music.youtube.com/watch?v=${one}&feature=share`, `https://m.youtube.com/watch?app=desktop&v=${one}`, `https://youtube.com/shorts/${one}?feature=share`, `https://www.youtube.com/live/${one}`, `youtube.com/watch?v=${one}`, `Listen to this: https://youtu.be/${one}, it's good`];
	for (const link of links) assert.deepEqual(videosIn(link), { videos: [one], lists: false }, link);
	assert.deepEqual(videosIn(`https://youtu.be/${two}\nhttps://youtu.be/${one}\nhttps://www.youtube.com/watch?v=${two}`).videos, [two, one], 'each once, in order');
	assert.deepEqual(videosIn('https://www.youtube.com/playlist?list=PL123'), { videos: [], lists: true });
	for (const other of ['', 'a song', `https://example.org/watch?v=${one}`, `https://youtube.com.example.org/watch?v=${one}`, `https://notyoutube.com/watch?v=${one}`, 'https://youtu.be/short', 'https://www.youtube.com/@someone']) assert.deepEqual(videosIn(other).videos, [], other);
	assert.equal(addressOf(one, 'music'), `https://music.youtube.com/watch?v=${one}`);
	assert.equal(playAll(Array(60).fill(one)).split(',').length, 50);
});

test('playlist: adding, liking and removing', () => {
	const state = playlist.initial();
	const [ADMIN, A, B] = ['@admin:x', '@a:x', '@b:x'];
	let ts = 0;
	const say = (sender: string, op: unknown) => {
		must(isRaw(op));
		const next = structuredClone(state);
		try {
			playlist.reduce(next, op, { sender, id: '$x', ts: (ts += 1000), moderator: sender === ADMIN });
		} catch {
			return false;
		}
		Object.assign(state, next);
		return true;
	};
	const song = (n: number) => ({ id: `song_${n}`.padEnd(11, '-'), v: `Song ${n}` });
	const order = (by: playlist.Order) => playlist.sorted(state.songs, by).map(({ v }) => Number(v.slice(5)));
	assert.ok(say(A, { t: 'add', songs: [song(1), song(2)] }) && say(B, { t: 'add', songs: [song(2), song(3)] }));
	assert.deepEqual([order('added'), state.songs[1].by], [[1, 2, 3], A], 'the one that was there stays');
	assert.ok(!say(B, { t: 'add', songs: [song(3)] }) && !say(B, { t: 'add', songs: [song(4), song(4)] }) && !say(B, { t: 'add', songs: [{ id: 'javascript:', v: 'x' }] }) && !say(B, { t: 'add', songs: [{ ...song(5), v: ' ' }] }) && !say(B, { t: 'add', songs: [] }));
	for (const user of [A, B, B]) say(user, { t: 'up', id: song(3).id, on: true });
	assert.equal(state.songs[2].up.length, 2, 'once each');
	assert.deepEqual([order('liked'), order('added')], [[3, 1, 2], [1, 2, 3]]);
	assert.ok(!say(B, { t: 'del', id: song(1).id }) && !say(B, { t: 'edit', id: song(1).id, v: 'Mine' }));
	assert.ok(say(A, { t: 'edit', id: song(1).id, v: 'Song 9' }) && say(A, { t: 'del', id: song(2).id }) && say(ADMIN, { t: 'del', id: song(3).id }));
	assert.deepEqual(order('added'), [9]);
	assert.ok(say(A, { t: 'name', v: 'Road trip' }) && !say(B, { t: 'name', v: 'Mine' }) && say(ADMIN, { t: 'name', v: 'Ours' }));
});
