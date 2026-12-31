import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hubAddress } from './address.ts';

test('BezHands addresses become origins, not requests to the desk', () => {
	for (const [input, expected] of [
		[null, ''], ['', ''], ['  ', ''],
		['hub.example', 'https://hub.example'],
		['тест.example', 'https://xn--e1aybc.example'],
		[' Hub.Example:8443/path/?ignore=yes#fragment ', 'https://hub.example:8443'],
		['https://hub.example:443/', 'https://hub.example'],
		['http://localhost:9000/mcp', 'http://localhost:9000'],
		['[::1]:9000/', 'https://[::1]:9000'],
		['https://user:pass@hub.example', ''], ['user@hub.example', ''],
		['https:///hub.example', ''], ['https://', ''], ['https://hub.example:65536', ''],
		['/register', ''], ['//hub.example', ''], ['hub example', ''],
		['javascript:alert(1)', ''], ['ftp://hub.example', ''],
	] as const) assert.equal(hubAddress(input), expected, String(input));
});
