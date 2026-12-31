// A .capella file = 4-byte header length + JSON + the media files, so a piece can be moved between computers.
const KEYS = ['id', 'type', 'n', 'yaw', 'pitch', 'roll', 'level', 'loop', 'channel', 'group', 'power', 'angle', 'soft', 'color', 'width', 'routes', 'src', 'device', 'deviceLabel'];
export function saveProject(app) {
  const files = [], items = app.items.map(i => { const o = { pos: i.pos.toArray() }; KEYS.forEach(k => { if (i[k] !== undefined) o[k] = i[k]; }); if (i.file) { o.f = files.length; files.push(i.file); } return o; });
  const head = new TextEncoder().encode(JSON.stringify({ app: 'la-capella', v: 1, env: app.env, items, files: files.map(f => ({ name: f.name, type: f.type, size: f.size })) })); const len = new Uint8Array(new Uint32Array([head.length]).buffer);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([len, head, ...files])); a.download = 'installation.capella'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4);
}
export async function openProject(file) {
  const n = new Uint32Array(await file.slice(0, 4).arrayBuffer())[0]; if (n > 5e6) throw new Error('format'); const d = JSON.parse(await file.slice(4, 4 + n).text()); if (d.app !== 'la-capella') throw new Error('format'); let off = 4 + n; const files = d.files.map(f => { const b = new File([file.slice(off, off + f.size, f.type)], f.name, { type: f.type }); off += f.size; return b; });
  return { env: d.env, items: d.items.map(o => ({ ...o, file: o.f === undefined ? null : files[o.f] })) };
}
