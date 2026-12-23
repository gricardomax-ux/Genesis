import type { IncomingMessage, ServerResponse } from 'node:http';
import servidor from './index';

/** Liga o servidor (que fala Request/Response) ao formato de função do Node usado na Vercel. */
export default async function (req: IncomingMessage, res: ServerResponse): Promise<void> {
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  const cabecalhos = new Headers();
  for (const n of ['origin', 'content-type']) {
    const v = req.headers[n];
    if (typeof v === 'string') cabecalhos.set(n, v);
  }
  const temCorpo = req.method !== 'GET' && req.method !== 'HEAD' && partes.length > 0;
  const r = await servidor.fetch(
    new Request('https://servidor/', {
      method: req.method,
      headers: cabecalhos,
      body: temCorpo ? Buffer.concat(partes).toString('utf8') : undefined,
    }),
    {
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL,
    },
  );
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(await r.text());
}
