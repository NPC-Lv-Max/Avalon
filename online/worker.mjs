import { DurableObject } from 'cloudflare:workers';
import { createHash, randomBytes } from 'node:crypto';
import { Rooms, Problem } from '../server/rooms.cjs';
import { Match } from '../server/match.cjs';
import { version } from '../package.json';

const limits = new Map();
const reply = (value, status, headers = {}) => Response.json(value, {
  status, headers: { 'cache-control': 'private, no-store', ...headers }
});

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/') || req.method !== 'POST')
      return reply({error:'ไม่พบคำสั่ง'},404);
    if ((req.headers.has('origin') && req.headers.get('origin') !== url.origin) ||
        req.headers.get('sec-fetch-site') === 'cross-site')
      return reply({error:'ส่งคำสั่งจากหน้าเกมเท่านั้น'},403);
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json')
      return reply({error:'รูปแบบคำขอไม่ถูกต้อง'},415);
    const route = url.pathname.slice(5);
    const slow = ['create','join','lookup'].includes(route);
    const ip = req.headers.get('cf-connecting-ip');
    const bucket = ip + ':' + slow;
    const minute = Math.floor(Date.now()/60000);
    if (limits.get('minute') !== minute) {
      limits.clear();
      limits.set('minute',minute);
    }
    const count = (limits.get(bucket) || 0) + 1;
    limits.set(bucket,count);
    if (count > (slow ? 120 : 12000)) return reply({error:'กรุณารอสักครู่'},429);
    let body;
    try {
      let bytes = 0, text = '';
      const decoder = new TextDecoder();
      for await (const chunk of req.body) {
        bytes += chunk.length;
        if (bytes > 4096) return reply({error:'ข้อมูลยาวเกินไป'},413);
        text += decoder.decode(chunk,{stream:true});
      }
      body = JSON.parse(text + decoder.decode());
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error();
    } catch { return reply({error:'ข้อมูลไม่ถูกต้อง'},400); }
    const headers = {};
    let key = req.headers.get('cookie')?.match(/(?:^|;\s*)avalon_guest=([\w-]{43})(?:;|$)/)?.[1];
    if (!key && route === 'profile') {
      key = randomBytes(32).toString('base64url');
      headers['set-cookie'] = 'avalon_guest=' + key + '; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=31536000';
    }
    if (!key && route !== 'watch') return reply({error:'กรุณาเปิดคุกกี้แล้วโหลดหน้าใหม่'},403);
    const id = key ? createHash('sha256').update(key).digest('hex') : null;
    const council = env.COUNCIL.getByName('avalon');
    const {value,status} = await council.action(route,id,body,req.headers.get('x-seat'));
    return reply({...value,version},status,headers);
  }
};

// A single coordinator serializes room commands and awards in one SQLite transaction.
export class Council extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    const sql = ctx.storage.sql;
    this.exec = (query,...args) => sql.exec(query,...args);
    this.rooms = new Rooms({
      exec:this.exec,
      prepare: query => ({
        get: (...args) => this.exec(query,...args).toArray()[0],
        run: (...args) => this.exec(query,...args)
      }),
      transactionSync: fn => fn() // already inside action's transaction
    });
    this.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, data TEXT)');
    for (const {code,data} of this.exec('SELECT code,data FROM rooms')) {
      const room = JSON.parse(data);
      room.host = room.players[room.host] || null;
      for (const p of room.players) p.recent = new Set(p.recent);
      if (room.match) room.match = Match.restore(room.match);
      this.rooms.rooms.set(code,room);
    }
    this.nextSweep = 0;
  }

  action(route,id,body,ticket) {
    const now = Date.now();
    const all = this.rooms.rooms;
    if (now >= this.nextSweep) {
      const keys = [...all.keys()];
      this.rooms.sweep();
      for (const code of keys) if (!all.has(code)) this.exec('DELETE FROM rooms WHERE code=?',code);
      this.nextSweep = now + 30000;
    }
    const before = all.get(body.code);
    const last = before?.players.find(p=>p.id===id)?.last;
    try {
      return this.ctx.storage.transactionSync(() => {
        const value = this.rooms.handle(route,id,body,ticket);
        const code = value.state?.code;
        if (value.left && !all.has(body.code)) this.exec('DELETE FROM rooms WHERE code=?',body.code);
        const room = all.get(code || (value.left && body.code));
        if (room && route !== 'watch' && (route !== 'sync' || now - last >= 10000 || now - (room.saved || 0) >= 10000)) {
          room.saved = now;
          const data = JSON.stringify({...room,host:room.players.indexOf(room.host),
            match:room.match?.snapshot() || null,
            players:room.players.map(p=>({...p,recent:[...p.recent]}))});
          this.exec('INSERT OR REPLACE INTO rooms VALUES(?,?)',room.code,data);
        }
        return {value,status:200};
      });
    } catch (err) {
      if (err instanceof Problem) return {value:{error:err.message},status:err.status};
      this.ctx.abort('Storage error');
    }
  }
}
