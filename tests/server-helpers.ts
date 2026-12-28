import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { CLI } from './helpers.ts';

import type { ChildProcess } from 'node:child_process';

const procs = new Set<ChildProcess>();

export interface Srv { proc: ChildProcess; url: string; port: number; path: string; key: string; base: string; stop: () => Promise<void> }
export interface RawResponse { status: number; headers: http.IncomingHttpHeaders; text: string }

/** Starts a real `gloss serve` process on a free port and resolves once it printed its URL. */
export function startGloss(target: string, extraArgs: string[] = [], cliPath: string = CLI): Promise<Srv> {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', [cliPath, 'serve', target, '--port', '0', ...(extraArgs.includes('--cdn-default') ? [] : ['--no-cdn']), ...extraArgs.filter((a) => a !== '--cdn-default')], { stdio: ['ignore', 'pipe', 'pipe'] });
    procs.add(proc);
    let out = '', err = '';
    const timer = setTimeout(() => reject(new Error('gloss serve did not start: ' + out + err)), 10000);
    proc.stdout!.on('data', (d) => {
      out += d;
      const m = out.match(/Open: (http:\/\/127\.0\.0\.1:(\d+)(\/[^\s?]*)?\?k=([\w-]+))/);
      if (m) {
        clearTimeout(timer);
        resolve({
          proc, url: m[1], port: Number(m[2]), path: m[3] || '/', key: m[4], base: `http://127.0.0.1:${m[2]}`,
          stop: () => new Promise<void>((r) => { if (proc.exitCode !== null) return r(); proc.once('exit', () => r()); proc.kill('SIGTERM'); }),
        });
      }
    });
    proc.stderr!.on('data', (d) => { err += d; });
    proc.on('exit', (code) => { clearTimeout(timer); if (!out.includes('Open:')) reject(new Error(`gloss serve exited with ${code}: ${out}${err}`)); });
  });
}

export function stopAll() {
  for (const p of procs) { try { p.kill('SIGTERM'); } catch { /* already gone */ } }
  procs.clear();
}

/** A raw HTTP request that sends the path exactly as given (no normalisation) and any headers, including Host. */
export function raw(srv: Srv, { method = 'GET', path = '/', headers = {}, body, cookie }: { method?: string; path?: string; headers?: Record<string, string>; body?: unknown; cookie?: string } = {}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : (typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    const req = http.request({
      host: '127.0.0.1', port: srv.port, method, path,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data !== undefined ? { 'Content-Length': Buffer.byteLength(data) } : {}), ...headers },
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (data !== undefined) req.write(data);
    req.end();
  });
}

/** Sends exactly these bytes over a plain TCP connection (for requests Node's HTTP client would 'fix', e.g. no Host header). */
export function rawSocket(srv: Srv, text: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve) => {
    const s = net.connect(srv.port, '127.0.0.1', () => s.write(text));
    let out = '';
    s.on('data', (d) => { out += d; });
    s.on('close', () => resolve({ status: Number((out.match(/^HTTP\/\d\.\d (\d{3})/) || [])[1]) || 0, text: out }));
    s.on('error', () => resolve({ status: 0, text: out }));
    setTimeout(() => s.destroy(), 3000);
  });
}

/** Exchange the one-time key for the session cookie, like the browser does. Returns the Cookie header value. */
export async function login(srv: Srv) {
  const r = await raw(srv, { path: `${srv.path}?k=${srv.key}` });
  const set = ([] as string[]).concat(r.headers['set-cookie'] || [])[0] || '';
  return set.split(';')[0];
}

/** Headers a legitimate same-origin page would send on a POST. */
export const goodPost = (srv: Srv) => ({ 'Content-Type': 'application/json', 'X-Gloss': '1', Origin: srv.base });
