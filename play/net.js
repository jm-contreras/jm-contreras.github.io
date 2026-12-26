// Phone-to-phone messaging for a static site.
// Every phone connects out to several public MQTT relays at once and publishes
// to all of them, so any one relay can fail. Messages are AES-GCM encrypted with
// a key derived from the room code; the relays see only ciphertext and a hashed topic.
(() => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const override = local && new URLSearchParams(location.search).get('relay');
  const RELAYS = override ? override.split(',') : [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };

  function packet(type, head, body = new Uint8Array(0)) {
    let n = head.length + body.length; const len = [];
    do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
    const out = new Uint8Array(1 + len.length + head.length + body.length);
    out.set([type, ...len, ...head]); out.set(body, 1 + len.length + head.length);
    return out;
  }

  class Relay {
    constructor(url, topic, onData, onChange) {
      Object.assign(this, { url, topic, onData, onChange, up: false, wait: 1000, rx: 0 });
      this.open();
    }
    open() {
      clearTimeout(this.timer);
      this.up = false; this.buf = new Uint8Array(0); this.rx = Date.now();
      let ws;
      try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return this.retry(); }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('sc' + hex(crypto.getRandomValues(new Uint8Array(9))))]));
      ws.onmessage = e => { if (ws === this.ws) this.feed(new Uint8Array(e.data)); };
      ws.onclose = () => { if (ws === this.ws) this.retry(); };
    }
    retry() {
      this.up = false; this.onChange();
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.open(), this.wait);
      this.wait = Math.min(this.wait * 1.7, 12000);
    }
    restart() { const old = this.ws; this.ws = null; try { old && old.close(); } catch {} this.wait = 1000; this.open(); this.onChange(); }
    feed(chunk) {
      this.rx = Date.now();
      let b = new Uint8Array(this.buf.length + chunk.length);
      b.set(this.buf); b.set(chunk, this.buf.length);
      for (;;) {
        let i = 1, n = 0, m = 1, d;
        do { if (i >= b.length) { this.buf = b; return; } d = b[i++]; n += (d & 127) * m; m *= 128; } while (d & 128);
        if (b.length < i + n) { this.buf = b; return; }
        const type = b[0] >> 4, body = b.subarray(i, i + n);
        if (type === 2) { if (body[1] === 0) this.ws.send(packet(0x82, [0, 1, ...str(this.topic), 0])); else this.ws.close(); }
        if (type === 9) { this.up = true; this.wait = 1000; this.onChange(); }
        if (type === 3) this.onData(body.slice(2 + (body[0] << 8 | body[1])));
        b = b.slice(i + n);
      }
    }
    send(topic, bytes) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, str(topic), bytes)); }
    ping() {
      if (this.ws && this.ws.readyState === 1) this.ws.send(packet(0xC0, []));
      if (this.ws && this.ws.readyState < 2 && Date.now() - this.rx > 25000) this.restart();
    }
  }

  // side: 'h' for the host phone, 'c' for everyone else.
  window.joinRoom = async (code, side, onMessage, onStatus) => {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('scribble-chain-v1'), iterations: 200000 }, base, 384));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const topic = 'scribble/' + hex(bits.slice(32)) + '/';
    const other = side === 'h' ? 'c' : 'h';
    const seen = new Set();
    const relays = [];
    const status = () => onStatus(relays.filter(r => r.up).length);
    const onData = async raw => {
      if (raw.length < 29 || raw.length > 200000) return;
      const iv = raw.slice(0, 12), id = hex(iv);
      if (seen.has(id)) return;
      seen.add(id); if (seen.size > 600) seen.delete(seen.values().next().value);
      let msg;
      try { msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, raw.slice(12)))); } catch { return; }
      onMessage(msg);
    };
    for (const u of RELAYS) relays.push(new Relay(u, topic + side, onData, status));
    setInterval(() => relays.forEach(r => r.ping()), 10000);
    // iOS suspends sockets while the phone is locked; check them on the way back.
    let checked = 0;
    const wake = () => {
      if (document.visibilityState !== 'visible' || Date.now() - checked < 1000) return;
      const t = checked = Date.now();
      relays.forEach(r => {
        if (!r.up) return r.restart();
        r.ping(); setTimeout(() => { if (r.rx < t) r.restart(); }, 2500);
      });
    };
    document.addEventListener('visibilitychange', wake);
    addEventListener('pageshow', e => e.persisted && wake());
    addEventListener('online', wake);
    return async msg => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(msg))));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
      relays.forEach(r => r.send(topic + other, out));
    };
  };
})();
