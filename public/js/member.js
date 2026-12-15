import { $, api, wait, startSnow, audio, bell, tick, fanfare, confetti, escapeHtml } from './common.js?v=1';

startSnow($('#snow'));

const [, , id, token] = location.pathname.split('/');
const view = $('#view');
let data = null;

async function init() {
  try {
    data = await api(`/api/member/${id}/${token}`);
  } catch (e) {
    view.innerHTML = `<div class="panel missing"><p style="font-size:2.4rem;margin:0">📭</p><p>${escapeHtml(e.message)}<br>リンクが最後までコピーされているか確認してね。</p></div>`;
    return;
  }
  document.title = `🎁 ${data.title}｜プレゼント交換くじ`;
  if (data.opened) showResult(false);
  else showBox();
}

function infoTags() {
  return `${data.budget ? `<span class="tag">💰 予算 ${escapeHtml(data.budget)}</span>` : ''}${data.date ? `<span class="tag">📅 ${escapeHtml(data.date)}</span>` : ''}`;
}

function showBox() {
  view.innerHTML = `
    <p class="hello"><b>${escapeHtml(data.name)}</b>さん、ようこそ！<br>「${escapeHtml(data.title)}」のくじを引こう</p>
    <div class="box-stage idle" id="box" role="button" tabindex="0" aria-label="くじを引く">
      <div class="gift"><div class="lid"><div class="bow"></div></div><div class="body"></div></div>
      <div class="glow-burst"></div>
    </div>
    <div class="roulette" id="roulette" aria-live="polite"></div>
    <p class="tap-hint" id="hint">👆 プレゼントをタップしてくじを引く</p>`;
  const box = $('#box');
  const go = () => draw(box);
  box.addEventListener('click', go, { once: true });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }, { once: true });
}

async function draw(box) {
  audio();
  $('#hint').hidden = true;
  box.classList.remove('idle');
  box.classList.add('shaking');
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);

  // 自分以外の名前をスロットのように回す（だんだん遅くなる）
  const pool = data.names.filter((n) => n !== data.name);
  const roulette = $('#roulette');
  let delay = 60;
  let i = Math.floor(Math.random() * pool.length);
  while (delay < 340) {
    roulette.textContent = pool[i++ % pool.length];
    tick();
    await wait(delay);
    delay *= 1.12;
  }
  roulette.textContent = '';
  box.classList.remove('shaking');
  box.classList.add('open');
  fanfare();
  if (navigator.vibrate) navigator.vibrate(60);
  const r = box.getBoundingClientRect();
  confetti(r.left + r.width / 2, r.top + r.height * 0.35, 100);
  api(`/api/member/${id}/${token}/open`, { method: 'POST' }).catch(() => {});
  await wait(700);
  showResult(true);
}

function showResult(animated) {
  view.innerHTML = `
    <p class="hello"><b>${escapeHtml(data.name)}</b>さんへ</p>
    <div class="panel result">
      <span class="ribbon">${escapeHtml(data.title)}</span>
      <p class="label">あなたがプレゼントを渡すのは…</p>
      <p class="target">${escapeHtml(data.target)}<small>さん</small></p>
      <p class="label">🎁 素敵なプレゼントを選んでね！</p>
      <div class="info">${infoTags()}</div>
      <p class="secret">🤫 この結果は、あなたの画面にだけ表示されています。<br>当日まで内緒にしておこう。</p>
    </div>
    <button type="button" class="again" id="again">もう一度くじの演出を見る</button>`;
  if (!animated) {
    view.querySelector('.result').style.animation = 'none';
  } else {
    setTimeout(() => bell(1046.5, 0, 0.05), 200);
  }
  $('#again').addEventListener('click', showBox);
}

init();
