// 共通の小物：雪、トースト、効果音、紙吹雪、API呼び出し
export const $ = (s, root = document) => root.querySelector(s);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let data = null;
  try { data = await res.json(); } catch { /* 空 */ }
  if (!res.ok) throw new Error((data && data.error) || '通信に失敗しました。もう一度試してね');
  return data;
}

let toastTimer = 0;
export function toast(msg) {
  let t = $('#toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

export const lineShareUrl = (text) => `https://line.me/R/share?text=${encodeURIComponent(text)}`;

// ---- 音 ----
let actx = null;
export function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}

// スマホでは「指を離したとき」がはじめての操作として扱われるので、そこで音を使えるようにする（iOS Safari / Android Chrome）
{
  const evs = ['pointerup', 'touchend', 'click', 'keydown'];
  const unlockAudio = () => {
    audio();
    if (!actx) return;
    try {
      // 古い iOS は無音を一度鳴らすと音が出せるようになる
      const s = actx.createBufferSource();
      s.buffer = actx.createBuffer(1, 1, 22050);
      s.connect(actx.destination);
      s.start(0);
    } catch { /* 鳴らせなくても続ける */ }
    if (actx.state === 'running') evs.forEach((t) => removeEventListener(t, unlockAudio, true));
  };
  evs.forEach((t) => addEventListener(t, unlockAudio, { capture: true, passive: true }));
}
export function bell(freq, delay = 0, vol = 0.08, len = 1.4) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(c.destination);
  [[1, 1], [2.76, 0.35], [5.4, 0.15]].forEach(([m, a]) => {
    const o = c.createOscillator();
    const og = c.createGain();
    o.frequency.value = freq * m;
    og.gain.value = a;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + len + 0.05);
  });
}
export function tick(vol = 0.05) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'square';
  o.frequency.value = 1800;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.05);
}
export const fanfare = () => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bell(f, i * 0.09, 0.09));

// ---- 紙吹雪 ----
export function confetti(x, y, n = 80) {
  const colors = ['#e63946', '#ffd166', '#2a9d8f', '#4cc9f0', '#ffffff', '#80ed99'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'confetti';
    const a = Math.random() * Math.PI * 2;
    const d = 80 + Math.random() * 220;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.background = colors[i % colors.length];
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * d + 120}px`);
    s.style.setProperty('--rot', `${Math.random() * 900 - 450}deg`);
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1700);
  }
}

// ---- 背景の雪 ----
export function startSnow(canvas) {
  const cx = canvas.getContext('2d');
  let W = 0, H = 0, flakes = [];
  const r = (a, b) => a + Math.random() * (b - a);
  const make = (y) => ({ x: r(0, W), y, s: r(0.8, 2.6), v: r(0.3, 0.9), p: r(0, 6.3) });
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flakes = Array.from({ length: Math.round(Math.min(160, (W * H) / 8000)) }, () => make(r(0, H)));
  };
  const frame = () => {
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = 'rgba(255,255,255,.75)';
    cx.beginPath();
    for (const f of flakes) {
      f.p += 0.015;
      f.y += f.v * (f.s / 2 + 0.4);
      f.x += Math.sin(f.p) * 0.3;
      if (f.y > H + 5) Object.assign(f, make(-5));
      cx.moveTo(f.x + f.s, f.y);
      cx.arc(f.x, f.y, f.s, 0, Math.PI * 2);
    }
    cx.fill();
    requestAnimationFrame(frame);
  };
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 自分が作ったくじ（管理リンク）をこの端末に覚えておく
const MINE = 'secret-santa-mine-v1';
export function rememberEvent(entry) {
  try {
    const list = JSON.parse(localStorage.getItem(MINE) || '[]').filter((e) => e.id !== entry.id);
    list.unshift(entry);
    localStorage.setItem(MINE, JSON.stringify(list.slice(0, 10)));
  } catch { /* 保存できなくても続行 */ }
}
export function myEvents() {
  try { return JSON.parse(localStorage.getItem(MINE) || '[]'); } catch { return []; }
}
