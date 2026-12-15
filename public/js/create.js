import { $, api, startSnow, myEvents, rememberEvent, bell } from './common.js?v=1';

startSnow($('#snow'));

const membersEl = $('#members');
const bulk = $('#bulk');
let bulkMode = false;

function addRow(value = '', focus = false) {
  const row = document.createElement('div');
  row.className = 'member-row';
  row.innerHTML = `
    <span class="num"></span>
    <input class="in" maxlength="16" placeholder="名前" autocomplete="off" enterkeyhint="next">
    <button type="button" class="del" aria-label="この参加者を消す">×</button>`;
  const input = row.querySelector('input');
  input.value = value;
  input.addEventListener('input', updateCount);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const next = row.nextElementSibling;
      if (next) next.querySelector('input').focus();
      else addRow('', true);
    }
  });
  row.querySelector('.del').addEventListener('click', () => {
    if (membersEl.children.length <= 3) {
      input.value = '';
      input.focus();
    } else {
      row.remove();
    }
    updateCount();
  });
  membersEl.appendChild(row);
  updateCount();
  if (focus) input.focus();
}

function names() {
  if (bulkMode) return bulk.value.split(/\n|,|、/).map((s) => s.trim()).filter(Boolean);
  return [...membersEl.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean);
}

function updateCount() {
  [...membersEl.children].forEach((r, i) => { r.querySelector('.num').textContent = i + 1; });
  $('#count').textContent = `${names().length}人`;
}

for (let i = 0; i < 4; i++) addRow();
$('#add').addEventListener('click', () => {
  if (membersEl.children.length >= 30) return;
  addRow('', true);
});

$('#toggleBulk').addEventListener('click', () => {
  if (!bulkMode) {
    bulk.value = names().join('\n');
    membersEl.hidden = true;
    $('#add').hidden = true;
    bulk.hidden = false;
    $('#toggleBulk').textContent = '1人ずつ入力する';
    bulk.focus();
  } else {
    const list = names();
    membersEl.textContent = '';
    list.forEach((n) => addRow(n));
    while (membersEl.children.length < 3) addRow();
    membersEl.hidden = false;
    $('#add').hidden = false;
    bulk.hidden = true;
    $('#toggleBulk').textContent = 'まとめて入力する';
  }
  bulkMode = !bulkMode;
  updateCount();
});
bulk.addEventListener('input', updateCount);

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#error');
  err.textContent = '';
  const list = names();
  if (list.length < 3) { err.textContent = '参加者は3人以上入れてね'; return; }
  if (list.length > 30) { err.textContent = '参加者は30人までです'; return; }
  const dup = list.find((n, i) => list.indexOf(n) !== i);
  if (dup) { err.textContent = `「${dup}」が2回入っています`; return; }

  const btn = $('#submit');
  btn.disabled = true;
  btn.textContent = '🎲 くじを引いています…';
  bell(784, 0, 0.06);
  try {
    const title = $('#title').value.trim() || 'プレゼント交換会';
    const res = await api('/api/events', {
      method: 'POST',
      body: JSON.stringify({ title, budget: $('#budget').value, date: $('#date').value, members: list }),
    });
    rememberEvent({ id: res.id, key: res.adminKey, title, count: list.length, at: Date.now() });
    location.href = `/admin/${res.id}/${res.adminKey}`;
  } catch (ex) {
    err.textContent = ex.message;
    btn.disabled = false;
    btn.textContent = '🎲 くじを作る';
  }
});

// この端末で作ったくじ
const mine = myEvents();
if (mine.length) {
  $('#minePanel').hidden = false;
  const ul = $('#mine');
  mine.forEach((m) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/admin/${m.id}/${m.key}`;
    const t = document.createElement('b');
    t.textContent = m.title;
    const s = document.createElement('span');
    s.textContent = `${m.count}人・${new Date(m.at).toLocaleDateString('ja-JP')}`;
    a.append(t, s);
    li.appendChild(a);
    ul.appendChild(li);
  });
}
