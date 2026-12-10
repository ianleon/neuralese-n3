export async function copyCommand(
	command: string,
	clipboard: Pick<Clipboard, 'writeText'> | undefined,
	selectCommand: () => void,
): Promise<string> {
	if (clipboard) {
		try {
			await clipboard.writeText(command);
			return 'Command copied.';
		} catch {
			// Some browsers deny clipboard access even when the API is present.
		}
	}
	selectCommand();
	return 'Command selected. Copy it manually.';
}
