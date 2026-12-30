import { callTool, connect, rpc } from './client.ts';
import { BezHandsError, shellTarget, toolFailure } from './mcp.ts';
import { asReceipt, jobSnapshot, shellCommand, type Receipt } from '../terminal/command.ts';

const TASKS_CAPABILITY = {
	extensions: { 'io.modelcontextprotocol/tasks': {} },
};

/**
 * One replaceable transport. The renderer never sees MCP envelopes or jobs.
 * Closing the view stops reads, not execution; cancellation is explicit.
 * Read partial output only when the Hub provides it. Polling executors can
 * return only a final result; don't open a separate connection to the machine.
 */
export const commandTransport = {
	async start(machine: string, command: string, cwd: string, operation: string) {
		const marker = `__CLOUD_OS_CWD_${operation}__`;
		const args = {
			cmd: shellCommand(command, marker),
			timeout: 3600,
			...(cwd && { cwd }),
		};
		const payload = await callTool('exec', {
			code: `return await mcp.tasks.start(${JSON.stringify(shellTarget(machine))}, "shell_exec", ${JSON.stringify(args)}, ${JSON.stringify({ idempotency_key: operation })});`,
		});
		const receipt = asReceipt(payload?.result, marker) ?? asReceipt(payload?.error?.receipt, marker);
		if (receipt) return receipt;
		const failure = toolFailure(payload);
		throw failure ?? new BezHandsError('failed', 'BezHands не вернул номер команды.');
	},
	async read({ id, marker, ...owner }: Receipt) {
		const payload = await callTool('job', { id, ...owner, detail: 'full' });
		const update = jobSnapshot(payload, marker);
		if (update) return update;
		throw toolFailure(payload) ?? new BezHandsError('failed', 'Не удалось прочитать состояние команды.');
	},
	async cancel({ id, marker: _marker, ...owner }: Receipt) {
		await connect();
		await rpc('tasks/cancel', {
			taskId: id,
			_meta: {
				'io.modelcontextprotocol/clientCapabilities': TASKS_CAPABILITY,
				'io.gptadmin/owner': owner,
			},
		});
	},
};
