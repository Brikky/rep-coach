// Exercise picker: a search box that filters the exercise catalogue by name as you type.
// mountPicker(el, id) fills el with the picker. When an exercise is chosen, el.value is set to its
// id (el.customName to the typed text for an exercise that isn't in the list) and a bubbling
// 'change' event fires from el, so a form-wide change listener can read e.target.dataset/value.
import { LIB } from './counter.js';
import { searchExercises } from './exercises.js';

const CSS = `
.xp{position:relative}
.xp .xp-in{appearance:none;-webkit-appearance:none;width:100%;min-height:32px;border:1px solid transparent;border-radius:10px;padding:0 30px 0 10px;margin-left:-10px;font-size:18px;font-weight:600;cursor:pointer;text-overflow:ellipsis;
  background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2398a1ac' stroke-width='2.5' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='6'/%3E%3Cpath d='m20 20-4.5-4.5'/%3E%3C/svg%3E") no-repeat right 8px center/17px}
.xp .xp-in:focus{cursor:text;background-color:var(--bg,#111);border-color:var(--line,#333)}
.xp .xp-in::-webkit-search-cancel-button{display:none}
.xp-list{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:30;max-height:min(55vh,420px);overflow:auto;margin:0;padding:4px;list-style:none;
  background:var(--s2,#1f232a);border:1px solid var(--line,#333);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
.xp-list li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:6px 10px;border-radius:8px;cursor:pointer}
.xp-list li[aria-selected="true"]{background:rgba(255,255,255,.08)}
.xp-list .xp-tag{flex:none;font-size:12px;color:var(--dim,#999)}
.xp-list .xp-tag.cam{color:var(--ok,#5c5)}
.xp-list .xp-none{color:var(--dim,#999);cursor:default;font-size:14px}
`;
let styled = false;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uid = 0;

export function mountPicker(el, value, { customName } = {}) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
  const id = 'xp' + (++uid);
  el.classList.add('xp');
  el.value = value;
  const shown = () => (value === 'manual' && customName) || LIB[value]?.name || 'Choose exercise';
  el.innerHTML = `<input class="xp-in" type="search" enterkeyhint="done" autocomplete="off" autocapitalize="off" spellcheck="false"
      role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}" aria-label="Exercise, type to search" placeholder="Search exercises">
    <ul class="xp-list" id="${id}" role="listbox" hidden></ul>`;
  const inp = el.querySelector('input'), list = el.querySelector('ul');
  inp.value = shown();
  let ids = [], hi = 0, typed = '';

  const render = () => {
    typed = inp.value.trim();
    ids = searchExercises(typed).filter(k => k !== 'manual');
    const custom = typed && !ids.some(k => LIB[k].name.toLowerCase() === typed.toLowerCase());
    if (custom) ids.push('manual');
    hi = Math.min(hi, ids.length - 1);
    list.innerHTML = ids.map((k, i) => {
      const e = LIB[k], cam = !!e.joint;
      const name = k === 'manual' && typed ? `Add “${esc(typed)}”` : esc(e.name);
      return `<li role="option" id="${id}-${i}" data-k="${k}" aria-selected="${i === hi}"><span>${name}</span>` +
        `<span class="xp-tag${cam ? ' cam' : ''}">${cam ? 'Video supported' : 'Tap to count'}</span></li>`;
    }).join('') || '<li class="xp-none">No matches</li>';
    inp.setAttribute('aria-activedescendant', ids.length ? `${id}-${hi}` : '');
  };
  const open = () => { if (!list.hidden) return; list.hidden = false; inp.setAttribute('aria-expanded', 'true'); };
  const close = () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
  const choose = k => {
    close();
    el.value = k; el.customName = k === 'manual' && typed && typed !== LIB.manual.name ? typed : undefined;
    inp.value = el.customName || LIB[k].name;
    inp.blur();
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const move = d => { if (!ids.length) return; hi = (hi + d + ids.length) % ids.length; render(); list.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block: 'nearest' }); };

  inp.addEventListener('focus', () => { inp.value = ''; hi = 0; render(); open(); });
  inp.addEventListener('input', () => { hi = 0; render(); open(); list.scrollTop = 0; });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); open(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (ids.length) choose(ids[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); inp.value = shown(); inp.blur(); }
  });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) { close(); inp.value = shown(); } }, 150));
  // keep the input's own change/search events away from the editor's change handler
  for (const t of ['change', 'search']) inp.addEventListener(t, e => e.stopPropagation());
  // pointerdown + preventDefault keeps focus in the input so blur doesn't close the list first
  list.addEventListener('pointerdown', e => e.preventDefault());
  list.addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) choose(li.dataset.k); });
  return el;
}
