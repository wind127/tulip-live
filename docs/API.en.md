# Local event API

**English example** · [完整中文接口说明](API.md)

Run `node server.mjs` from the project folder with Node.js 22 or newer. Use a fresh rehearsal. Open the [stage](http://127.0.0.1:17321/stage) and run the following in a second terminal. Replace the port with the one printed by the server. Each run creates a simulated viewer. Gifts are local simulations and involve no payment.

Save this as `audience-example.mjs` and run `node audience-example.mjs`.

```js
import { randomUUID } from 'node:crypto';

const base = 'http://127.0.0.1:17321';
const actor = { id: randomUUID(), name: 'Spring', skin: 'milk' };
for (const event of [
  { type: 'join' },
  { type: 'gift', gift: 'ticket' },
  { type: 'comment', text: '点歌 郁金香跑操' },
]) {
  const response = await fetch(base + '/api/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: randomUUID(), actor, ...event }),
  });
  if (!response.ok) throw new Error(await response.text());
  console.log(event.type, await response.json());
}
```

Expect three receipts in order, **join**, **gift**, **comment**. Look for Spring on the stage. The ticket allows one song request. Keep the Chinese prefix **点歌** and the exact song title. Each viewer has one actor ID. Each event gets a separate ID, which you should reuse when retrying that event.

The service accepts trusted local callers and has no remote account authentication. Keep it on loopback. Do not expose the port. Browser clients must use the same origin. You can also try the [English audience controls](http://127.0.0.1:17321/audience?lang=en).
