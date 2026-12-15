import { $, api, startSnow, toast, copyText, lineShareUrl, escapeHtml, rememberEvent } from './common.js?v=1';

startSnow($('#snow'));

const [, , id, key] = location.pathname.split('/');
const panel = $('#panel');

async function load() {
  let ev;
  try {
    ev = await api(`/api/admin/${id}/${key}`);
  } catch (e) {
    panel.innerHTML = `<p class="missing">😢 ${escapeHtml(e.message)}<br><br><a href="/">新しいくじを作る</a></p>`;
    return;
  }
  rememberEvent({ id, key, title: ev.title, count: ev.members.length, at: ev.createdAt });
  const opened = ev.members.filter((m) => m.opened).length;
  const total = ev.members.length;
  panel.innerHTML = `
    <div class="event-head">
      <h2 style="margin:0;font-size:1.3rem">${escapeHtml(ev.title)}</h2>
      <div class="meta">
        <span class="tag">👥 ${total}人</span>
        ${ev.budget ? `<span class="tag">💰 ${escapeHtml(ev.budget)}</span>` : ''}
        ${ev.date ? `<span class="tag">📅 ${escapeHtml(ev.date)}</span>` : ''}
      </div>
    </div>
    <div class="progress"><div style="width:${(opened / total) * 100}%"></div></div>
    <div class="progress-label">くじを開いた人：${opened} / ${total}人 <button type="button" class="chip ghost" id="reload">↻ 更新</button></div>
    <ul class="links" id="links"></ul>
    <div class="warn">⚠️ 主催者も参加する場合は、<b>自分以外のリンクは開かないでね</b>（相手がわかってしまいます）。送るときは「コピー」か「LINE」を使ってください。</div>`;

  const ul = $('#links');
  ev.members.forEach((m) => {
    const url = `${location.origin}/m/${id}/${m.token}`;
    const text = `${m.name}さん🎁\n「${ev.title}」のプレゼント交換くじです。\nあなた専用のリンクなので、ほかの人には見せないでね！\n${url}`;
    const li = document.createElement('li');
    li.className = 'link-row';
    li.innerHTML = `
      <span class="who"></span>
      <span class="state ${m.opened ? 'done' : 'wait'}">${m.opened ? '開封済み ✓' : '未開封'}</span>
      <button type="button" class="b-copy">コピー</button>
      <a class="b-line" target="_blank" rel="noopener">LINE</a>`;
    li.querySelector('.who').textContent = m.name;
    li.querySelector('.b-line').href = lineShareUrl(text);
    li.querySelector('.b-copy').addEventListener('click', async () => {
      await copyText(text);
      toast(`${m.name}さんへのメッセージをコピーしました`);
    });
    ul.appendChild(li);
  });
  $('#reload').addEventListener('click', load);
}

$('#copyAdmin').addEventListener('click', async () => {
  await copyText(location.href);
  toast('管理用リンクをコピーしました');
});

load();
