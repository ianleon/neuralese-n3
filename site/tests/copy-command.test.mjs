import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyCommand } from '../src/copy-command.ts';

const command = 'gh skill install owner/repo skill --agent codex';

test('copies the full command without selecting it', async () => {
	const clipboard = { writeText: async (text) => assert.equal(text, command) };
	const notice = await copyCommand(command, clipboard, () => assert.fail('Unexpected selection'));
	assert.equal(notice, 'Command copied.');
});

test('selects the command if the clipboard denies access or is unavailable', async () => {
	const denied = { writeText: async () => { throw new Error('Denied'); } };
	for (const clipboard of [denied, undefined]) {
		let selected = false;
		const notice = await copyCommand(command, clipboard, () => { selected = true; });
		assert.equal(selected, true);
		assert.equal(notice, 'Command selected. Copy it manually.');
	}
});
