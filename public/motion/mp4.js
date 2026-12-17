// Petit assembleur MP4 (sans dépendance) : une piste vidéo H.264 et une piste audio (AAC ou Opus).
// Le fichier est construit en mémoire, avec l'index (« moov ») au début : la vidéo se lit dès le début du téléchargement.

const u8 = n => new Uint8Array(n);
const be32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const be16 = v => [(v >>> 8) & 255, v & 255];
const str = s => [...s].map(c => c.charCodeAt(0));
function box(type, ...parts) {
  const body = parts.flatMap(p => (p instanceof Uint8Array ? [...p] : p));
  return [...be32(8 + body.length), ...str(type), ...body];
}
const full = (type, version, flags, ...parts) => box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
const matrix = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].flatMap(be32);

export class Mp4Writer {
  constructor({ width, height, fps, audio = null }) {
    this.w = width; this.h = height; this.fps = fps;
    this.v = { samples: [], desc: null };
    this.a = audio ? { samples: [], desc: null, codec: audio.codec, rate: audio.sampleRate, ch: audio.channels } : null;
  }
  addVideo(chunk, meta) {
    if (meta?.decoderConfig?.description && !this.v.desc) this.v.desc = new Uint8Array(meta.decoderConfig.description);
    const d = u8(chunk.byteLength); chunk.copyTo(d);
    this.v.samples.push({ data: d, key: chunk.type === 'key' });
  }
  addAudio(chunk, meta) {
    if (!this.a) return;
    if (meta?.decoderConfig?.description && !this.a.desc) this.a.desc = new Uint8Array(meta.decoderConfig.description);
    const d = u8(chunk.byteLength); chunk.copyTo(d);
    this.a.samples.push({ data: d, dur: Math.round((chunk.duration || 0) * this.a.rate / 1e6) });
  }
  // ----- boîtes -----
  stbl(tr, sampleEntry, offsets) {
    const s = tr.samples;
    const stts = tr === this.v
      ? full('stts', 0, 0, be32(1), be32(s.length), be32(Math.round(90000 / this.fps)))
      : (() => { const runs = []; for (const x of s) { const d = x.dur || 1024; if (runs.length && runs.at(-1)[1] === d) runs.at(-1)[0]++; else runs.push([1, d]); } return full('stts', 0, 0, be32(runs.length), runs.flatMap(([c, d]) => [...be32(c), ...be32(d)])); })();
    const parts = [full('stsd', 0, 0, be32(1), sampleEntry), stts];
    if (tr === this.v) { const keys = s.map((x, i) => (x.key ? i + 1 : 0)).filter(Boolean); parts.push(full('stss', 0, 0, be32(keys.length), keys.flatMap(be32))); }
    parts.push(full('stsc', 0, 0, be32(1), be32(1), be32(1), be32(1)));
    parts.push(full('stsz', 0, 0, be32(0), be32(s.length), s.flatMap(x => be32(x.data.length))));
    parts.push(full('stco', 0, 0, be32(offsets.length), offsets.flatMap(be32)));
    return box('stbl', ...parts);
  }
  videoEntry() {
    const avcC = box('avcC', this.v.desc || u8(0));
    return box('avc1', u8(6), be16(1), u8(16), be16(this.w), be16(this.h), be32(0x00480000), be32(0x00480000), u8(4), be16(1), u8(32), be16(0x18), be16(0xffff), avcC);
  }
  audioEntry() {
    const a = this.a;
    const head = [...u8(6), ...be16(1), ...u8(8), ...be16(a.ch), ...be16(16), ...u8(4), ...be32(a.rate << 16)];
    if (a.codec === 'opus') {
      // le décalage de départ (pre-skip) est lu dans l'en-tête « OpusHead » fourni par l'encodeur
      const d = a.desc; const preSkip = d && d.length >= 12 && String.fromCharCode(...d.slice(0, 8)) === 'OpusHead' ? d[10] | (d[11] << 8) : 312;
      const dOps = box('dOps', [0, a.ch, ...be16(preSkip), ...be32(a.rate), ...be16(0), 0]);
      return box('Opus', head, dOps);
    }
    // AAC : descripteur « esds » (ISO 14496-1)
    const asc = a.desc && a.desc.length ? [...a.desc] : [0x11, 0x90]; // AAC-LC, 48 kHz, stéréo
    const desc = (tag, body) => [tag, body.length, ...body];
    const dec = desc(4, [0x40, 0x15, 0, 0, 0, ...be32(192000), ...be32(128000), ...desc(5, asc)]);
    const es = desc(3, [0, 2, 0, ...dec, ...desc(6, [2])]);
    return box('mp4a', head, full('esds', 0, 0, es));
  }
  trak(id, tr, offsets) {
    const isV = tr === this.v;
    const ts = isV ? 90000 : this.a.rate;
    const dur = isV ? tr.samples.length * Math.round(90000 / this.fps) : tr.samples.reduce((s, x) => s + (x.dur || 1024), 0);
    const durMs = Math.round(dur / ts * 1000);
    const tkhd = full('tkhd', 0, 3, be32(0), be32(0), be32(id), be32(0), be32(durMs), u8(8), be16(0), be16(0), be16(isV ? 0 : 0x0100), be16(0), matrix, be32(isV ? this.w << 16 : 0), be32(isV ? this.h << 16 : 0));
    const mdhd = full('mdhd', 0, 0, be32(0), be32(0), be32(ts), be32(dur), be16(0x55c4), be16(0));
    const hdlr = full('hdlr', 0, 0, be32(0), str(isV ? 'vide' : 'soun'), u8(12), str(isV ? 'VideoHandler' : 'SoundHandler'), [0]);
    const xmhd = isV ? full('vmhd', 0, 1, u8(8)) : full('smhd', 0, 0, u8(4));
    const dinf = box('dinf', full('dref', 0, 0, be32(1), full('url ', 0, 1)));
    const minf = box('minf', xmhd, dinf, this.stbl(tr, isV ? this.videoEntry() : this.audioEntry(), offsets));
    return { box: box('trak', tkhd, box('mdia', mdhd, hdlr, minf)), durMs };
  }
  moov(vOff, aOff) {
    const vt = this.trak(1, this.v, vOff);
    const at = this.a && this.a.samples.length ? this.trak(2, this.a, aOff) : null;
    const durMs = Math.max(vt.durMs, at?.durMs || 0);
    const mvhd = full('mvhd', 0, 0, be32(0), be32(0), be32(1000), be32(durMs), be32(0x00010000), be16(0x0100), u8(10), matrix, u8(24), be32(at ? 3 : 2));
    return box('moov', mvhd, vt.box, ...(at ? [at.box] : []));
  }
  /** Fichier final (Blob video/mp4). Les images et le son sont entrelacés par tranches d'environ 1 s. */
  finish() {
    const ftyp = box('ftyp', str('isom'), be32(512), str('isomiso2avc1mp41'));
    // ordre d'écriture dans « mdat » : entrelacement vidéo / audio par seconde
    const order = [];
    const vs = this.v.samples, as = this.a?.samples || [];
    const perSecV = this.fps, perSecA = this.a ? Math.max(1, Math.round(this.a.rate / 1024)) : 1;
    for (let sec = 0, vi = 0, ai = 0; vi < vs.length || ai < as.length; sec++) {
      for (let k = 0; k < perSecV && vi < vs.length; k++) order.push(['v', vi++]);
      for (let k = 0; k < perSecA && ai < as.length; k++) order.push(['a', ai++]);
    }
    const compute = base => {
      const vOff = new Array(vs.length), aOff = new Array(as.length); let pos = base;
      for (const [t, i] of order) { if (t === 'v') { vOff[i] = pos; pos += vs[i].data.length; } else { aOff[i] = pos; pos += as[i].data.length; } }
      return [vOff, aOff, pos - base];
    };
    let [vOff, aOff, mdatLen] = compute(0);
    const moovLen = this.moov(vOff, aOff).length;
    [vOff, aOff] = compute(ftyp.length + moovLen + 8);
    const moov = this.moov(vOff, aOff);
    const parts = [new Uint8Array(ftyp), new Uint8Array(moov), new Uint8Array([...be32(8 + mdatLen), ...str('mdat')])];
    for (const [t, i] of order) parts.push(t === 'v' ? vs[i].data : as[i].data);
    return new Blob(parts, { type: 'video/mp4' });
  }
}
