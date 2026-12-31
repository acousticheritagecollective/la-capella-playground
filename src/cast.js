// CAST: send the 3D view and the binaural mix from this browser straight to each viewer (WebRTC through PeerJS).
// The public PeerJS service only introduces the two browsers; picture and sound go directly, encrypted.
// To use your own signalling server or a TURN relay, define before this script:
//   window.CAPELLA_PEER = { host: 'peer.example.com', port: 443, path: '/', secure: true }
//   window.CAPELLA_ICE  = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'turn:turn.example.com:3478', username: '…', credential: '…' }]
import { Peer } from 'peerjs';
const PREFIX = 'lacapella-cast-', MAX = 10;
const opts = () => ({ debug: 0, ...(window.CAPELLA_PEER || {}), ...(window.CAPELLA_ICE ? { config: { iceServers: window.CAPELLA_ICE } } : {}) });
const stereo = sdp => sdp.replace(/useinbandfec=1/g, 'useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=192000');   // keep the binaural mix in stereo
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
let peer = null; const viewers = new Map();
export const casting = () => !!peer;
export function startCast(canvas, audio, change) {
  return new Promise((ok, no) => {
    const v = canvas.captureStream(30), stream = new MediaStream([...v.getVideoTracks(), ...audio.getAudioTracks()]); stream.getVideoTracks()[0].contentHint = 'motion';
    const id = code(), p = peer = new Peer(PREFIX + id, opts()); let open = false;
    p.on('open', () => { open = true; ok(location.href.split('#')[0] + '#watch-' + id); });
    p.on('error', e => { if (!open) { endCast(); no(e); } });
    p.on('disconnected', () => { if (peer === p && !p.destroyed) p.reconnect(); });
    p.on('connection', conn => conn.on('open', () => {
      if (viewers.size >= MAX) { conn.send('full'); setTimeout(() => conn.close(), 800); return; }
      const call = p.call(conn.peer, stream, { sdpTransform: stereo }); let gone = false;
      const bye = () => { if (gone) return; gone = true; viewers.delete(conn.peer); try { call.close(); } catch { } try { conn.close(); } catch { } if (peer === p) change(viewers.size); };
      viewers.set(conn.peer, bye); conn.on('close', bye); call.on('close', bye); call.on('error', bye);
      const pc = call.peerConnection; pc?.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') bye(); if (pc.connectionState === 'connected') pc.getSenders().forEach(s => { if (!s.track) return; const q = s.getParameters(); if (!q.encodings?.length) q.encodings = [{}]; q.encodings[0].maxBitrate = s.track.kind === 'video' ? 4e6 : 192e3; s.setParameters(q).catch(() => { }); }); });
      change(viewers.size);
    }));
  });
}
export function endCast() { const p = peer; peer = null; [...viewers.values()].forEach(f => f()); viewers.clear(); try { p?.destroy(); } catch { } }

// ---- viewer page (#watch-code)
export function watch(id, $) {
  const say = t => { $('wstat').textContent = t; }, video = $('wv');
  $('wgo').addEventListener('click', () => {
    $('wgo').disabled = true; say('Connecting'); const p = new Peer(opts()); let got = false;
    const end = t => { if (!got && !t) t = 'This cast could not be reached. It may have ended, or this network blocks direct connections.'; document.body.classList.remove('live'); $('wgo').disabled = false; $('wgo').textContent = 'Try again'; say(t || 'The cast has ended.'); try { p.destroy(); } catch { } };
    p.on('open', () => { const conn = p.connect(PREFIX + id, { reliable: true }); conn.on('data', d => { if (d === 'full') end('This cast is full. Try again later.'); }); conn.on('close', () => got && end()); setTimeout(() => { if (!got && !p.destroyed) end(); }, 20000); });
    p.on('call', call => { call.answer(undefined, { sdpTransform: stereo }); call.on('stream', s => { got = true; video.srcObject = s; video.play().catch(() => { }); document.body.classList.add('live'); }); call.on('close', () => end()); });
    p.on('error', e => end(e.type === 'peer-unavailable' ? 'This cast has ended, or the link is incomplete.' : e.type === 'browser-incompatible' ? 'This browser cannot receive the cast. Try a recent Chrome, Firefox or Safari.' : undefined));
  });
  $('wfull').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : $('watch').requestFullscreen?.())?.catch?.(() => { }));
}
