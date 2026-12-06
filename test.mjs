import { server } from './server.js';
import assert from 'node:assert/strict';
process.env.STORE_STATS = '/tmp/store-test-stats.json';
await new Promise(r => server.listen(0, r)); const b = 'http://localhost:' + server.address().port;
const c = await (await fetch(b + '/api/apps')).json(); assert.equal(c.apps[0].id, 'mihrab');
assert.equal((await fetch(b + '/api/apps/mihrab/get?k=web', { method: 'POST' })).status, 200);
assert.equal((await fetch(b + '/api/apps/nope/get?k=web', { method: 'POST' })).status, 404);
assert.equal((await fetch(b + '/../catalog.json')).status, 404);
assert.equal((await fetch(b + '/')).status, 200); console.log('ok'); server.close();
