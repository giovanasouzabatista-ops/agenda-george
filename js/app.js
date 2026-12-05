const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const ESPERA = new Promise(r => setTimeout(r, Math.max(0, 800 - (performance.now() - (window.T0 || 0)))));
const pronto = async () => { await ESPERA; if (window.barraFim) await window.barraFim(); };
const RECUP = /type=recovery/.test(location.hash);
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $app = document.getElementById('app');
const $layer = document.getElementById('layer');
const $toast = document.getElementById('toast');

/* ---------------- utilidades ---------------- */
const MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MESC = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const SEM = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const SEMC = ['dom','seg','ter','qua','qui','sex','sáb'];
const REP = { nao: 'Não repete', dia: 'Todo dia', semana: 'Toda semana', mes: 'Todo mês' };
const ONDE = { escritorio: 'No escritório', fora: 'Outro local', online: 'Online' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (id, cls = '') => `<svg class="i ${cls}"><use href="#${id}"/></svg>`;
const pad = n => String(n).padStart(2, '0');
const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const hoje = () => ds(new Date());
const hm = t => (t || '').slice(0, 5);
const min = t => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + m; };
const fimH = (t, dur) => { const x = min(t) + (dur || 60); return `${pad(Math.floor(x / 60) % 24)}:${pad(x % 60)}`; };
const longo = s => { const d = pd(s); return `${SEM[d.getDay()]}, ${d.getDate()} de ${MES[d.getMonth()]}`; };
const rel = s => s === hoje() ? 'Hoje' : s === add(hoje(), 1) ? 'Amanhã' : s === add(hoje(), -1) ? 'Ontem' : null;
const diaTxt = s => { const r = rel(s); const d = pd(s); return r ? `${r}, ${d.getDate()} de ${MESC[d.getMonth()]}` : `${SEMC[d.getDay()]}, ${d.getDate()} de ${MESC[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' de ' + d.getFullYear() : ''}`; };
const hojeExt = () => { const d = new Date(); const t = `${SEM[d.getDay()]}${d.getDay() % 6 ? '-feira' : ''}, ${d.getDate()} de ${MES[d.getMonth()]} de ${d.getFullYear()}`; return t[0].toUpperCase() + t.slice(1); };
const semIni = () => { const a = pd(S.anc), x = new Date(a); x.setDate(a.getDate() - ((a.getDay() + 6) % 7)); return x; };
const saud = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const isDesk = () => window.innerWidth >= 900;
const waLink = n => { let d = String(n).replace(/\D/g, ''); if (d.length <= 11) d = '55' + d; return `https://wa.me/${d}`; };
function toast(t) { $toast.textContent = t; $toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $toast.classList.remove('on'), 2200); }

/* ---------------- estado ---------------- */
const S = {
  user: null, papel: null, nome: '',
  itens: [], occ: new Map(), busy: [],
  tab: 'hoje', dia: hoje(), mes: hoje().slice(0, 7),
  dview: 'semana', anc: hoje(), q: '', busca: false,
  login: { modo: 'entrar', msg: '', err: false },
};
const george = () => S.papel === 'george';

/* ---------------- dados ---------------- */
async function carregar() {
  const [a, b, c] = await Promise.all([
    sb.from('compromissos').select('*'),
    sb.from('ocorrencias').select('*'),
    george() ? Promise.resolve({ data: [] }) : sb.rpc('ocupados'),
  ]);
  if (a.error) { toast('Erro ao carregar'); return; }
  S.itens = a.data || [];
  S.occ = new Map((b.data || []).map(o => [o.compromisso_id + '|' + o.dia, o]));
  S.busy = (c.data || []).map(x => ({ ...x, tipo: 'pessoal', ocupado: true, com_quem: 'Ocupado' }));
  try { localStorage.setItem('agenda-cache', JSON.stringify({ u: S.user?.id, papel: S.papel, nome: S.nome, itens: S.itens, occ: [...S.occ.values()], busy: S.busy })); } catch (_) {}
}

function caiNoDia(c, dia) {
  if (dia < c.data) return false;
  if (c.repetir === 'nao' || !c.repetir) return dia === c.data;
  if (c.repetir === 'dia') return true;
  const a = pd(c.data), b = pd(dia);
  if (c.repetir === 'semana') return c.dias_semana?.length ? c.dias_semana.includes(b.getDay()) : a.getDay() === b.getDay();
  if (c.repetir === 'mes') return a.getDate() === b.getDate();
  return false;
}

function doDia(dia) {
  const out = [];
  for (const c of [...S.itens, ...S.busy]) {
    if (!caiNoDia(c, dia)) continue;
    const o = S.occ.get(c.id + '|' + dia);
    if (o?.apagado) continue;
    out.push({ c, dia, feito: !!o?.feito, oc: !!c.ocupado });
  }
  return out.sort((x, y) => min(x.c.hora) - min(y.c.hora));
}

function proximo() {
  const n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
  for (let i = 0; i < 120; i++) {
    const d = add(hoje(), i);
    const l = doDia(d).filter(x => !x.oc && !x.feito && (i > 0 || min(x.c.hora) >= nm));
    if (l.length) return l[0];
  }
  return null;
}

/* ---------------- login ---------------- */
function campoSenha(nome, auto) {
  return `<label class="stack pw"><span>Senha</span><input name="${nome}" type="password" minlength="6" autocomplete="${auto}" required>
    <button type="button" class="eye" data-a="olho" aria-label="Mostrar senha">${ic('eye')}</button></label>`;
}
function vLogin() {
  const L = S.login, m = L.modo;
  const T = {
    entrar: ['Agenda George Marcelo', 'Entre com seu e-mail e senha.', 'Entrar'],
    novo: ['Primeiro acesso', 'Crie sua senha. Depois confirme no seu e-mail.', 'Criar acesso'],
    esqueci: ['Esqueci a senha', 'Digite seu e-mail. Vamos mandar um link para criar uma senha nova.', 'Enviar link'],
    nova: ['Nova senha', 'Crie sua senha nova.', 'Salvar senha'],
  }[m];
  $app.innerHTML = `<form class="login" id="flogin">
    <img class="logo" src="logo.png" alt="George Contabilidade">
    <h1>${T[0]}</h1><p>${T[1]}</p>
    ${L.msg ? `<div class="msg ${L.err ? 'e' : ''}">${esc(L.msg)}</div>` : ''}
    <div class="grp">
      ${m !== 'nova' ? `<label class="stack"><span>E-mail</span><input name="email" type="email" autocomplete="username" value="${esc(L.email || '')}" required></label>` : ''}
      ${m !== 'esqueci' ? campoSenha('senha', m === 'entrar' ? 'current-password' : 'new-password') : ''}
    </div>
    <button class="cta w" style="margin-top:12px">${T[2]}</button>
    ${m === 'entrar' ? `<button type="button" class="link" data-a="lmodo" data-v="esqueci">Esqueci a senha</button>
      <button type="button" class="link" data-a="lmodo" data-v="novo" style="margin-top:8px">Primeiro acesso</button>`
      : m !== 'nova' ? `<button type="button" class="link" data-a="lmodo" data-v="entrar">Voltar para entrar</button>` : ''}
  </form>`;
  document.getElementById('flogin').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), email = (f.get('email') || '').trim().toLowerCase(), senha = f.get('senha');
    const btn = e.target.querySelector('.cta'); btn.disabled = true;
    const volta = location.origin + location.pathname;
    if (m === 'novo') {
      const { error } = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: volta } });
      S.login = error ? { modo: 'novo', email, msg: traduz(error.message), err: true } : { modo: 'entrar', email, msg: 'Pronto! Abra seu e-mail e toque no link de confirmação. Depois entre aqui.' };
    } else if (m === 'esqueci') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta });
      S.login = error ? { modo: 'esqueci', email, msg: traduz(error.message), err: true } : { modo: 'entrar', email, msg: 'Enviamos um link para o seu e-mail. Abra e toque nele para criar a senha nova.' };
    } else if (m === 'nova') {
      const { data, error } = await sb.auth.updateUser({ password: senha });
      if (error) S.login = { modo: 'nova', msg: traduz(error.message), err: true };
      else { S.recup = false; toast('Senha alterada ✓'); return aposLogin(data.user); }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password: senha });
      if (!error) return;
      S.login = { modo: 'entrar', email, msg: traduz(error.message), err: true };
    }
    vLogin();
  };
}
function traduz(m) {
  if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/not confirmed/i.test(m)) return 'Falta confirmar o e-mail. Veja sua caixa de entrada.';
  if (/already registered/i.test(m)) return 'Esse e-mail já tem acesso. Use “Entrar”.';
  if (/at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  return m;
}

async function aposLogin(user) {
  S.user = user;
  let cache = null;
  try { cache = JSON.parse(localStorage.getItem('agenda-cache') || 'null'); } catch (_) {}
  if (cache && cache.u === user.id && cache.papel) {
    S.papel = cache.papel; S.nome = cache.nome; S.itens = cache.itens || []; S.busy = cache.busy || [];
    S.occ = new Map((cache.occ || []).map(o => [o.compromisso_id + '|' + o.dia, o]));
    await pronto(); render();
    const { data } = await sb.from('papeis').select('papel,nome').eq('email', user.email.toLowerCase()).maybeSingle();
    if (!data) { localStorage.removeItem('agenda-cache'); S.papel = null; return aposLogin(user); }
    S.papel = data.papel; S.nome = data.nome || (george() ? 'George' : 'Zélia');
    await carregar(); render.keep = true; render();
    return;
  }
  const { data } = await sb.from('papeis').select('papel,nome').eq('email', user.email.toLowerCase()).maybeSingle();
  if (!data) {
    $app.innerHTML = `<div class="login"><img class="logo" src="logo.png" alt=""><h1>Acesso não liberado</h1><p>O e-mail ${esc(user.email)} ainda não tem permissão nesta agenda.</p><button class="ghost" data-a="sair">Sair</button></div>`;
    return;
  }
  S.papel = data.papel; S.nome = data.nome || (george() ? 'George' : 'Zélia');
  await carregar(); await pronto(); render();
}

/* ---------------- render ---------------- */
function render() {
  if (!S.papel) return;
  isDesk() ? vDesk() : vMob();
}

function linha(x, dia, destaque) {
  const c = x.c, n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
  const agora = dia === hoje() && !x.feito && nm >= min(c.hora) && nm < min(c.hora) + (c.duracao_min || 60);
  const p = c.tipo === 'pessoal';
  const tag = x.oc ? 'Ocupado' : agora ? 'Agora' : p ? 'Pessoal' : 'Trabalho';
  const meta = x.oc ? '' : [
    c.onde ? esc(ONDE[c.onde]) : '',
    c.repetir && c.repetir !== 'nao' ? repTxt(c) : '',
    c.criado_por === 'recepcao' && george() ? 'pela recepção' : '',
  ].filter(Boolean).join(' · ');
  const hi = destaque && !x.oc && !x.feito;
  return `<div class="tli ${x.feito ? 'done' : ''} ${hi ? 'hi' : ''}"><div class="node"><i class="${p ? 'p' : ''} ${x.oc ? 'o' : ''}"></i></div>
    <button class="card ${hi ? 'wine' : ''} ${x.oc ? 'oc' : ''}" ${x.oc ? '' : `data-a="det" data-id="${c.id}" data-d="${dia}"`}>
      <div class="ct"><span class="tg ${p ? 'p' : ''}">${tag}</span><span class="hr">${hm(c.hora)} – ${fimH(c.hora, c.duracao_min)}</span></div>
      <h3>${x.oc ? 'Compromisso pessoal' : esc(c.com_quem)}</h3>
      ${meta ? `<div class="mm">${meta}</div>` : ''}
      ${x.oc ? '' : `<div class="cb">${c.whatsapp && !x.feito ? `<a class="qa" href="${waLink(c.whatsapp)}" target="_blank" rel="noopener" data-stop aria-label="WhatsApp">${ic('wa')}</a>` : ''}
        <span class="ok ${x.feito ? 'on' : ''}" data-a="feito" data-id="${c.id}" data-d="${dia}" aria-label="Marcar como feito">${ic('check')}</span></div>`}
    </button></div>`;
}

function listaDia(dia) {
  const l = doDia(dia);
  if (!l.length) {
    const nx = proximo();
    return `<div class="empty"><div class="g">${ic('calok')}</div><h2>Sem compromissos</h2><p>${dia === hoje() ? 'Nada marcado para hoje.' : 'Nada marcado neste dia.'}</p>
    ${nx && nx.dia !== dia ? `<button class="card nx" data-a="det" data-id="${nx.c.id}" data-d="${nx.dia}"><div class="ct"><span class="tg">Próximo</span><span class="hr">${diaTxt(nx.dia)} · ${hm(nx.c.hora)}</span></div><h3>${esc(nx.c.com_quem)}</h3></button>` : ''}</div>`;
  }
  const n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
  let hiIdx = l.findIndex(x => !x.oc && !x.feito && (dia !== hoje() || min(x.c.hora) + (x.c.duracao_min || 60) > nm));
  return `<div class="tl2">${l.map((x, i) => linha(x, dia, i === hiIdx)).join('')}</div>`;
}

/* troca só o que mudou na tela (sem piscar/recarregar) */
function morph(alvo, html) {
  const t = document.createElement('div'); t.innerHTML = html;
  filhos(alvo, t);
}
function filhos(a, b) {
  const ac = [...a.childNodes], bc = [...b.childNodes];
  bc.forEach((n, i) => { if (i >= ac.length) a.appendChild(n); else igualar(ac[i], n); });
  for (let i = bc.length; i < ac.length; i++) ac[i].remove();
}
function igualar(x, y) {
  if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { x.replaceWith(y); return; }
  if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
  for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
  for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
  if ((x.tagName === 'INPUT' || x.tagName === 'TEXTAREA') && document.activeElement !== x && x.value !== (y.getAttribute('value') || '')) x.value = y.getAttribute('value') || '';
  filhos(x, y);
}

/* ----- celular ----- */
function vMob() {
  const sc = document.querySelector('.scroll')?.scrollTop || 0;
  let corpo;
  if (S.busca) corpo = vBusca();
  else if (S.tab === 'hoje') corpo = vHoje();
  else corpo = vCal();
  morph($app, `<div class="m">${corpo}
    ${S.busca ? '' : `<nav class="dock">
      <button class="${S.tab === 'hoje' ? 'on' : ''}" data-a="tab" data-t="hoje" aria-label="Hoje">${ic('today')}<span>Hoje</span></button>
      <button class="plus" data-a="novo" aria-label="Novo compromisso">${ic('plus')}</button>
      <button class="${S.tab === 'cal' ? 'on' : ''}" data-a="tab" data-t="cal" aria-label="Calendário">${ic('cal')}<span>Agenda</span></button></nav>`}</div>`);
  const s = document.querySelector('.scroll'); if (s) s.scrollTop = render.keep ? sc : 0;
  render.keep = false;
  if (S.busca) { const i = document.getElementById('q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

function topo() {
  return `<div class="top"><img class="logo" src="logo.png" alt="George Contabilidade">
    ${george() ? `<button class="rb" data-a="alarme" aria-label="Configurar alarme">${ic('bell')}</button>` : ''}
    <button class="rb" data-a="voz" aria-label="Marcar por voz">${ic('mic')}</button>
    <button class="rb" data-a="busca" aria-label="Buscar">${ic('srch')}</button>
    <button class="rb" data-a="sair" aria-label="Sair">${ic('out')}</button></div>`;
}

function vHoje() {
  const d0 = pd(S.dia), seg = new Date(d0); seg.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
  let wk = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date(seg); d.setDate(seg.getDate() + i); const s = ds(d);
    const ev = doDia(s).length > 0;
    wk += `<button class="${s === S.dia ? 'on' : ''} ${s === hoje() ? 'td' : ''} ${ev ? 'ev' : ''}" data-a="dia" data-d="${s}"><span>${SEMC[d.getDay()]}</span><b>${d.getDate()}</b><s></s></button>`;
  }
  const qt = doDia(S.dia).length, r = rel(S.dia);
  const sub = qt ? `${qt} ${qt > 1 ? 'compromissos' : 'compromisso'} ${r === 'Hoje' ? 'hoje' : r === 'Amanhã' ? 'amanhã' : 'neste dia'}` : (r === 'Hoje' ? 'Agenda livre hoje' : 'Agenda livre neste dia');
  return `<div class="px">${topo()}
    <p class="hs">${saud()},</p><h1 class="hi">${esc(S.nome)}!</h1>
    <p class="sub">${sub}</p>
    <div class="dl"><b>${longo(S.dia).replace(/^./, c => c.toUpperCase())}</b>${S.dia !== hoje() ? `<button data-a="dia" data-d="${hoje()}">Voltar para hoje</button>` : ''}</div>
    <div class="week">${wk}</div></div>
    <div class="scroll">${listaDia(S.dia)}</div>`;
}

function vCal() {
  const [y, m] = S.mes.split('-').map(Number);
  const first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - first.getDay());
  let g = SEMC.map(s => `<div class="w">${s}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const s = ds(d);
    if (i >= 35 && d.getMonth() !== m - 1) break;
    const l = doDia(s);
    const temR = l.some(x => !x.oc && x.c.tipo === 'reuniao'), temP = l.some(x => x.oc || x.c.tipo === 'pessoal');
    g += `<button class="d ${d.getMonth() !== m - 1 ? 'x' : ''} ${s === hoje() ? 't' : ''} ${s === S.dia ? 'sel' : ''}" data-a="cdia" data-d="${s}"><b>${d.getDate()}</b><span class="dots">${temR ? '<i></i>' : ''}${temP ? '<i class="p"></i>' : ''}</span></button>`;
  }
  return `<div class="px">${topo()}</div>
    <div class="scroll">
    <div class="calc"><div class="mh"><button class="rb" data-a="mes" data-n="-1" aria-label="Mês anterior">${ic('left')}</button><b>${MES[m - 1][0].toUpperCase() + MES[m - 1].slice(1)} ${y}</b><button class="rb" data-a="mes" data-n="1" aria-label="Próximo mês">${ic('chev')}</button></div>
    <div class="cal">${g}</div></div>
    <div class="sec">${diaTxt(S.dia)}</div>${listaDia(S.dia)}</div>`;
}

function achados() {
  const q = S.q.trim().toLowerCase(); if (!q) return [];
  const out = [];
  for (const c of S.itens) {
    if (!(c.com_quem + ' ' + (c.observacao || '')).toLowerCase().includes(q)) continue;
    let dia = c.data;
    if (c.repetir !== 'nao') { for (let i = 0; i < 400; i++) { const d = add(hoje(), i); if (caiNoDia(c, d) && !S.occ.get(c.id + '|' + d)?.apagado) { dia = d; break; } } }
    out.push({ c, dia, feito: !!S.occ.get(c.id + '|' + dia)?.feito });
  }
  const h = hoje();
  return out.sort((a, b) => (a.dia < h) - (b.dia < h) || (a.dia < h ? (b.dia + b.c.hora).localeCompare(a.dia + a.c.hora) : (a.dia + a.c.hora).localeCompare(b.dia + b.c.hora)));
}
function resBusca() {
  const r = achados();
  if (!S.q.trim()) return `<p class="gl" style="text-align:center;margin-top:30px">Digite o nome de um cliente ou pessoa.</p>`;
  if (!r.length) return `<p class="gl" style="text-align:center;margin-top:30px">Nada encontrado.</p>`;
  return r.map(x => `<button class="row ${x.c.tipo === 'pessoal' ? 'p' : ''} ${x.feito ? 'done' : ''}" data-a="det" data-id="${x.c.id}" data-d="${x.dia}">
    <div class="t">${hm(x.c.hora)}</div><div class="rail"><i></i></div><div class="b"><div class="bi"><div class="k ${x.c.tipo === 'pessoal' ? 'p' : ''}">${diaTxt(x.dia)}</div><h3>${esc(x.c.com_quem)}</h3>
    ${x.c.observacao ? `<div class="mm">${esc(x.c.observacao.slice(0, 60))}</div>` : ''}</div><div class="ra">${ic('chev', 'chev')}</div></div></button>`).join('');
}
function vBusca() {
  return `<div class="px"><div class="nb" style="grid-template-columns:1fr auto"><div class="srch" style="margin:0">${ic('srch')}<input id="q" placeholder="Buscar compromisso" value="${esc(S.q)}" autocomplete="off"></div>
    <button class="x" data-a="fbusca" style="color:var(--ink2)">Fechar</button></div></div>
    <div class="scroll" id="res">${resBusca()}</div>`;
}

/* ----- computador ----- */
function vDesk() {
  const a = pd(S.anc);
  let tit, corpo;
  if (S.dview === 'semana') {
    const seg = new Date(a); seg.setDate(a.getDate() - ((a.getDay() + 6) % 7));
    const fim = new Date(seg); fim.setDate(seg.getDate() + 5);
    tit = seg.getMonth() === fim.getMonth() ? `${seg.getDate()} – ${fim.getDate()} de ${MES[fim.getMonth()]}` : `${seg.getDate()} ${MESC[seg.getMonth()]} – ${fim.getDate()} ${MESC[fim.getMonth()]}`;
    corpo = vSemana(seg);
  } else {
    tit = `${MES[a.getMonth()][0].toUpperCase() + MES[a.getMonth()].slice(1)} ${a.getFullYear()}`;
    corpo = vMesD(a);
  }
  const q = S.q.trim();
  morph($app, `<div class="d">${vSide()}<div class="main">
    <div class="bar">
      <button class="pill" data-a="dhoje">Hoje</button>
      <button class="ic" data-a="dnav" data-n="-1" aria-label="Anterior">${ic('left')}</button>
      <button class="ic" data-a="dnav" data-n="1" aria-label="Próximo">${ic('chev')}</button>
      <h2 class="tt">${ic('cal')}<span>${hojeExt()}</span>${(S.dview === 'semana' ? !(hoje() >= ds(semIni()) && hoje() <= add(ds(semIni()), 6)) : S.anc.slice(0, 7) !== hoje().slice(0, 7)) ? `<small>· vendo ${tit}</small>` : ''}</h2>
      <label class="pill dsrch">${ic('srch')}<input id="q" placeholder="Buscar" value="${esc(S.q)}" autocomplete="off"></label>
      <button class="ic" data-a="voz" aria-label="Marcar por voz" title="Marcar por voz">${ic('mic')}</button>
      <div class="seg"><button class="${S.dview === 'semana' ? 'on' : ''}" data-a="dview" data-v="semana">Semana</button><button class="${S.dview === 'mes' ? 'on' : ''}" data-a="dview" data-v="mes">Mês</button></div>
    </div>
    ${q ? `<div class="scroll" id="res" style="max-width:640px;width:100%;margin:0 auto;padding-bottom:40px">${resBusca()}</div>` : corpo}
  </div></div>`);
  const w = document.querySelector('.wkv');
  if (w) { w.scrollTop = render.wtop ?? 7 * 48 - 10; w.onscroll = () => { render.wtop = w.scrollTop; }; }
  if (render.focoQ) { const i = document.getElementById('q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); render.focoQ = false; }
}

function vSide() {
  const a = pd(S.anc), y = a.getFullYear(), m = a.getMonth();
  const first = new Date(y, m, 1), st = new Date(first); st.setDate(1 - first.getDay());
  let g = SEMC.map(s => `<span>${s[0].toUpperCase()}</span>`).join('');
  for (let i = 0; i < 42; i++) { const d = new Date(st); d.setDate(st.getDate() + i); const s = ds(d); g += `<button class="${d.getMonth() !== m ? 'x' : ''} ${s === hoje() ? 'td' : ''} ${s === S.anc ? 'sel' : ''}" data-a="danc" data-d="${s}">${d.getDate()}</button>`; }
  const l = doDia(hoje());
  return `<aside class="side"><img class="logo" src="logo.png" alt="George Contabilidade">
    <div class="who">${saud()},<b>${esc(S.nome)}!</b></div>
    <button class="cta" data-a="novo">${ic('plus')}Novo compromisso</button>
    <div class="mini"><div class="h">${MES[m][0].toUpperCase() + MES[m].slice(1)} ${y}<div><button class="ic" data-a="dmes" data-n="-1">${ic('left')}</button><button class="ic" data-a="dmes" data-n="1">${ic('chev')}</button></div></div><div class="g">${g}</div></div>
    <div><div class="k" style="color:var(--mut);margin-bottom:6px">Hoje</div><div class="tl">${l.length ? l.map(x => `<div class="${x.oc ? 'o' : x.c.tipo === 'pessoal' ? 'p' : ''}"><span>${hm(x.c.hora)}</span><b>${x.oc ? 'Ocupado' : esc(x.c.com_quem)}</b></div>`).join('') : '<div><span></span><b style="color:var(--mut)">Sem compromissos</b></div>'}</div></div>
    <div class="legend"><span><i></i>Trabalho</span>${george() ? '<span><i class="s"></i>Pessoal</span>' : '<span><i class="o"></i>Ocupado (pessoal do George)</span>'}</div>
    <button class="out" data-a="sair">${ic('out')}Sair</button></aside>`;
}

function vSemana(seg) {
  const H0 = 0, H1 = 24, PX = 48;
  let hd = '<div class="hd" style="left:0"></div>', cols = '';
  let hrs = '';
  for (let h = H0; h < H1; h++) hrs += `<div>${pad(h)}:00</div>`;
  for (let i = 0; i < 6; i++) {
    const d = new Date(seg); d.setDate(seg.getDate() + i); const s = ds(d);
    let col = '';
    for (let h = H0; h < H1; h++) col += `<div class="l" data-a="slot" data-d="${s}" data-h="${pad(h)}:00"></div>`;
    for (const x of doDia(s)) {
      const c = x.c, top = 64 + (min(c.hora) / 60 - H0) * PX, ht = Math.max(22, (c.duracao_min || 60) / 60 * PX - 3);
      col += `<button class="evt ${x.oc ? 'o' : c.tipo === 'pessoal' ? 'p' : ''} ${x.feito ? 'done' : ''}" style="top:${top}px;height:${ht}px" ${x.oc ? '' : `data-a="det" data-id="${c.id}" data-d="${s}"`}>
        <b>${x.oc ? 'Ocupado' : esc(c.com_quem)}</b><span>${hm(c.hora)} – ${fimH(c.hora, c.duracao_min)}</span></button>`;
    }
    cols += `<div class="c"><div class="hd ${s === hoje() ? 'td' : ''}">${SEMC[d.getDay()]}<b>${d.getDate()}</b></div>${col}</div>`;
  }
  const n = new Date(), nowTop = 64 + (n.getHours() + n.getMinutes() / 60 - H0) * PX;
  const inWeek = hoje() >= ds(seg) && hoje() <= add(ds(seg), 5);
  return `<div class="wkv"><div class="hrs"><div class="hd"></div>${hrs}</div>${cols}${inWeek ? `<div class="nowl" style="top:${nowTop}px"></div>` : ''}</div>`;
}

function vMesD(a) {
  const y = a.getFullYear(), m = a.getMonth();
  const first = new Date(y, m, 1), st = new Date(first); st.setDate(1 - first.getDay());
  let g = SEM.map(s => `<div class="w">${s[0].toUpperCase() + s.slice(1, 3)}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(st); d.setDate(st.getDate() + i); const s = ds(d);
    if (i >= 35 && d.getMonth() !== m) break;
    const l = doDia(s);
    g += `<div class="dd ${d.getMonth() !== m ? 'x' : ''} ${s === hoje() ? 't' : ''}" data-a="slot" data-d="${s}" data-h="09:00"><span>${d.getDate()}</span>
      ${l.slice(0, 3).map(x => `<em class="${x.oc ? 'o' : x.c.tipo === 'pessoal' ? 'p' : ''}" ${x.oc ? '' : `data-a="det" data-id="${x.c.id}" data-d="${s}"`}><i>${hm(x.c.hora)}</i>${x.oc ? 'Ocupado' : esc(x.c.com_quem)}</em>`).join('')}
      ${l.length > 3 ? `<small>+${l.length - 3} mais</small>` : ''}</div>`;
  }
  return `<div class="mg">${g}</div>`;
}

/* ---------------- folhas ---------------- */
function abrir(html, cls = '') {
  const sh = $layer.querySelector('.sheet');
  if (sh) { sh.className = `sheet ${cls} fixo`; sh.innerHTML = `<div class="gb"></div>${html}`; return; }
  $layer.innerHTML = `<div class="dim" data-a="fechar"></div><div class="sheet ${cls}" role="dialog"><div class="gb"></div>${html}</div>`;
  document.body.style.overflow = 'hidden';
}
function fechar() { pararVoz(false); $layer.innerHTML = ''; document.body.style.overflow = ''; F = null; }

/* detalhe */
function vDet(id, dia) {
  const c = S.itens.find(x => x.id === id); if (!c) return;
  const feito = !!S.occ.get(id + '|' + dia)?.feito, p = c.tipo === 'pessoal';
  abrir(`<div class="dh"><span class="pillt">${hm(c.hora)} – ${fimH(c.hora, c.duracao_min)}</span><h2>${esc(c.com_quem)}</h2>
    <div class="w">${p ? 'Pessoal' : 'Trabalho'} · ${diaTxt(dia)}</div>
    ${c.criado_por === 'recepcao' ? `<div class="by"><i></i>Marcado pela recepção</div>` : ''}</div>
    <div class="grp">
      ${c.onde ? `<div><span>Onde</span><b>${ONDE[c.onde]}</b></div>` : ''}
      <div><span>Repetir</span><b>${repTxt(c)}</b></div>
      <div><span>Alarme</span><b>${c.alarme === false ? 'Desligado' : ic('bell') + '20 min antes'}</b></div>
      ${c.observacao ? `<div class="stack" style="padding:10px 14px"><span>Observação</span><div style="white-space:pre-wrap">${esc(c.observacao)}</div></div>` : ''}
    </div>
    <div class="grp act">
      <button data-a="feito" data-id="${id}" data-d="${dia}"><b>${feito ? 'Desmarcar como feito' : 'Marcar como feito'}</b>${ic('check')}</button>
      ${c.whatsapp ? `<a class="wa" href="${waLink(c.whatsapp)}" target="_blank" rel="noopener"><b>WhatsApp</b>${ic('wa')}</a>` : ''}
      ${c.link ? `<a href="${esc(c.link.startsWith('http') ? c.link : 'https://' + c.link)}" target="_blank" rel="noopener"><b>Abrir link da reunião</b>${ic('chev', 'chev')}</a>` : ''}
      <button data-a="editar" data-id="${id}" data-d="${dia}"><b>Editar ou remarcar</b>${ic('chev', 'chev')}</button>
    </div>
    <div class="grp act"><button class="del" data-a="apagar" data-id="${id}" data-d="${dia}">Apagar compromisso</button></div>`);
}

/* configurar alarme no iPhone */
async function vAlarme() {
  const { data: chave } = await sb.rpc('chave_alarme');
  vAlarme.v = { url: SUPABASE_URL + '/rest/v1/rpc/alarmes_de_hoje', api: SUPABASE_KEY, chave: chave || '' };
  const row = (k, t) => `<button data-a="copiar" data-k="${k}"><span>${t}</span><b>Copiar${ic('check')}</b></button>`;
  abrir(`<h3>Configurar alarme</h3><p>Copie cada item quando o passo a passo pedir.</p>
    <div class="grp act">${row('url', '1. Endereço')}${row('api', '2. apikey')}${row('chave', '3. Chave')}</div>
    <div class="bt1"><button class="ghost" data-a="fechar">Fechar</button></div>`);
}

/* marcar por voz */
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
function interpretar(txt) {
  const sem = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const orig = txt.replace(/[,!?;]/g, ' ').replace(/\.(?=\s|$)/g, ' ').split(/\s+/).filter(Boolean);
  let t = ' ' + orig.map(w => sem(w.toLowerCase())).join(' ') + ' ';
  const r = {};
  const tira = re => { t = t.replace(re, ' '); };
  if (/\bpessoal\b/.test(t)) { r.tipo = 'pessoal'; tira(/\b(compromisso )?pessoal\b/); }
  if (/\b(reuniao|trabalho)\b/.test(t)) { r.tipo = r.tipo || 'reuniao'; tira(/\b(de |do )?trabalho\b/); }
  if (/\bonline\b/.test(t)) { r.onde = 'online'; tira(/\bonline\b/); }
  if (/\bno escrit[oó]rio\b/.test(t)) { r.onde = 'escritorio'; tira(/\bno escrit[oó]rio\b/); }
  if (/\btod[oa]s? (as )?semanas?\b/.test(t)) { r.repetir = 'semana'; tira(/\btod[oa]s? (as )?semanas?\b/); }
  else if (/\btodo (o )?dia\b|\btodos os dias\b/.test(t)) { r.repetir = 'dia'; tira(/\btodo (o )?dia\b|\btodos os dias\b/); }
  else if (/\btodo (o )?m[eê]s\b|\btodos os meses\b/.test(t)) { r.repetir = 'mes'; tira(/\btodo (o )?m[eê]s\b|\btodos os meses\b/); }
  // data
  const h0 = hoje();
  if (/depois de amanh[aã]/.test(t)) { r.data = add(h0, 2); tira(/depois de amanh[aã]/); }
  else if (/\bamanh[aã]\b/.test(t)) { r.data = add(h0, 1); tira(/\bamanh[aã]\b/); }
  else if (/\bhoje\b/.test(t)) { r.data = h0; tira(/\bhoje\b/); }
  const dias = ['domingo', 'segunda', 'ter[cç]a', 'quarta', 'quinta', 'sexta', 's[aá]bado'];
  dias.forEach((n, i) => { const re = new RegExp(`\\b(na |no |nessa |nesse |próxima |proxima |próximo |proximo )?${n}(-feira)?( feira)?\\b`); if (!r.data && re.test(t)) { let d = h0; do d = add(d, 1); while (pd(d).getDay() !== i); r.data = d; if (r.repetir === 'semana') r.dias = [i]; tira(re); } });
  const md = t.match(/\bdia (\d{1,2})( de (janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?\b/);
  if (md && !r.data) {
    const hj = pd(h0); let y = hj.getFullYear(), m = md[3] ? MES.findIndex(x => x.replace('ç', 'c') === md[3].replace('ç', 'c')) : hj.getMonth();
    let d = new Date(y, m, +md[1]); if (ds(d) < h0) d = md[3] ? new Date(y + 1, m, +md[1]) : new Date(y, m + 1, +md[1]);
    r.data = ds(d); tira(md[0]);
  }
  // hora
  let mh = t.match(/\b(?:[àa]s?|ao|para as|pras)?\s*meio[- ]dia( e meia)?\b/);
  if (mh) { r.hora = mh[1] ? '12:30' : '12:00'; tira(mh[0]); }
  else {
    mh = t.match(/\b(?:[àa]s?|para as|pras|por volta das)\s+(\d{1,2}|uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?:\s*(?:horas?|h|:)\s*(\d{1,2})?)?(\s*e\s*(meia|\d{1,2}))?(\s*(da|de) (manh[aã]|tarde|noite))?/)
      || t.match(/\b(\d{1,2})(?:\s*(?:horas?|h|:)\s*(\d{2})?)(\s*e\s*(meia|\d{1,2}))?(\s*(da|de) (manh[aã]|tarde|noite))?/);
    if (mh) {
      let h = isNaN(+mh[1]) ? NUM[mh[1].replace('ê', 'ê')] || NUM[mh[1]] : +mh[1];
      let m = mh[2] ? +mh[2] : mh[4] ? (mh[4] === 'meia' ? 30 : +mh[4]) : 0;
      const per = mh[7] || '';
      if ((/tarde|noite/.test(per) && h < 12) || (!per && h >= 1 && h <= 6)) h += 12;
      if (h <= 23 && m <= 59) { r.hora = `${pad(h)}:${pad(m)}`; tira(mh[0]); }
    }
  }
  // alarme
  if (/\bsem (o )?alarme\b|\bnao (precisa|quero|coloca|coloque|bota)( de)?( o)? alarme\b/.test(t)) { r.alarme = false; tira(/\bsem (o )?alarme\b|\bnao (precisa|quero|coloca|coloque|bota)( de)?( o)? alarme\b/); }
  else if (/\balarme\b/.test(t)) { r.alarme = true; }
  // título: resumo do que sobrou
  tira(/\b(pela|de|da|a|na) (manha|tarde|noite)\b/g);
  tira(/\b(e )?(coloque|coloca|coloca|bota|poe|ponha|com|liga|ligue)( o)? alarme\b/g);
  tira(/\b(vai|va|ok|okay|entao|olha|bom|tipo|ai|ah|oi|ei|hey|alo|beleza|claude|eu|quero|queria|gostaria|que|voce|vc|me|mim|por favor|favor|marque|marca|marcar|agende|agendar|agenda|anote|anota|anotar|marcasse|agendasse|anotasse|colocasse|tenho|tem|ter|ir|vou|preciso|precisa|coloque|coloca|colocar|bota|botar|ponha|poe|cria|criar|crie|alarme|lembrete|compromisso|horas?|um|uma|dia)\b/g);
  const FN = /^(o|a|os|as|de|do|da|dos|das|no|na|nos|nas|em|pro|pra|para|e|por|pelo|pela|ao|com)$/;
  let w = t.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  while (w.length && FN.test(w[0]) && w[0] !== 'com') w.shift();
  while (w.length && FN.test(w[w.length - 1])) w.pop();
  w = w.filter((x, i) => !(FN.test(x) && FN.test(w[i + 1] || '') && !/^(com)$/.test(x)));
  // resumo: [tipo do evento] com [pessoa]  |  [tipo do evento] no/da [lugar]
  const EV = { reuniao: 'Reunião', consulta: 'Consulta', almoco: 'Almoço', jantar: 'Jantar', cafe: 'Café', aula: 'Aula', visita: 'Visita', audiencia: 'Audiência', dentista: 'Dentista', medico: 'Médico', exame: 'Exame', treino: 'Treino', culto: 'Culto', missa: 'Missa', viagem: 'Viagem', voo: 'Voo', entrevista: 'Entrevista', ligacao: 'Ligação', call: 'Call', evento: 'Evento', festa: 'Festa', aniversario: 'Aniversário', curso: 'Curso', palestra: 'Palestra', terapia: 'Terapia', academia: 'Academia', cirurgia: 'Cirurgia', vacina: 'Vacina', prova: 'Prova', assembleia: 'Assembleia', apresentacao: 'Apresentação', pagamento: 'Pagamento', cartorio: 'Cartório', receita: 'Receita' };
  const PARA = /^(e|que|pra|para|pro|em|as|o|a|os|sem|com|amanha|hoje|dia|semana|mes|todo|toda|sobre|porque|pois|mas|ja|tambem|depois|antes|la|aqui|ali|tudo|isso|esse|essa|pela|pelo|no|na|nos|nas|\d.*)$/;
  const LIG = /^(da|do|de|dos|das)$/;
  const FALA = /^(ta|esta|estou|to|falando|falei|disse|dizendo|ne|entendeu|beleza|certo|tipo|assim|sabe|viu|hein|blz|obrigado|obrigada|tchau)$/;
  let ci = 0;
  const caixa = w.map(x => { while (ci < orig.length && sem(orig[ci].toLowerCase()) !== x) ci++; return ci < orig.length ? orig[ci++] : x; });
  const cap = x => /^(da|do|de|dos|das|e)$/i.test(x) ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1);
  const k0 = w.findIndex(x => EV[x]);
  const ev = k0 >= 0 ? EV[w[k0]] : '';
  let quem = [], lugar = [];
  const kc = w.indexOf('com', Math.max(0, k0));
  if (kc >= 0) {
    let j = kc + 1;
    const art = /^(o|a|os|as)$/.test(w[j] || '') ? w[j++] : '';
    const TIT = /^(doutor|doutora|dr|dra|sr|sra|seu|dona|professor|professora|padre|pastor|tio|tia)$/;
    const MAI = i => /^[A-ZÀ-Ú]/.test(caixa[i] || '');
    const temMai = w.some((x, i) => i > kc && MAI(i));
    let viuNome = false;
    for (; j < w.length && quem.length < 4; j++) {
      const x = w[j];
      if (FALA.test(x)) break;
      if (LIG.test(x)) {
        if (quem.length && w[j + 1] && !PARA.test(w[j + 1]) && !LIG.test(w[j + 1]) && !FALA.test(w[j + 1])) {
          quem.push(caixa[j].toLowerCase());
          // depois do nome, "do banco": pega só a palavra seguinte e para
          if (viuNome && !MAI(j + 1)) { quem.push(caixa[j + 1]); break; }
          continue;
        }
        break;
      }
      if (PARA.test(x)) break;
      // a fala vem com nomes em maiúscula: depois do nome, palavra minúscula é resto da frase ("tá falando")
      if (temMai && viuNome && !MAI(j) && !TIT.test(x)) break;
      if (MAI(j)) viuNome = true;
      quem.push(/^(dr|dra|sr|sra)$/.test(x) ? cap(caixa[j]).replace(/\.?$/, '.') : caixa[j]);
    }
    if (quem.length && art) quem.unshift(art);
  } else if (k0 >= 0 && /^(no|na|nos|nas|do|da|dos|das|de|em|sobre)$/.test(w[k0 + 1 + (/^(la|ali|aqui)$/.test(w[k0 + 1] || '') ? 1 : 0)] || '')) {
    const k1 = k0 + 1 + (/^(la|ali|aqui)$/.test(w[k0 + 1]) ? 1 : 0);
    lugar.push(w[k1]);
    for (let j = k1 + 1; j < w.length && lugar.length < 3; j++) { if (PARA.test(w[j]) || LIG.test(w[j]) || EV[w[j]]) break; lugar.push(caixa[j]); }
    if (lugar.length < 2) lugar = [];
  }
  let titulo = '';
  if (quem.length) titulo = `${ev || (r.tipo === 'pessoal' ? 'Compromisso' : 'Reunião')} com ${quem.join(' ')}`;
  else if (ev && lugar.length) titulo = `${ev} ${lugar.join(' ')}`;
  else if (ev && k0 > 0 && k0 < 5 && caixa.slice(0, k0).some(x => /^[A-ZÀ-Ú]/.test(x))) titulo = caixa.slice(0, k0 + 1).join(' ');
  else if (ev) titulo = ev;
  else if (w.length) titulo = caixa.filter((x, i) => !(i === 0 && /^(o|a|e)$/i.test(x))).slice(0, 5).join(' ');
  titulo = titulo.replace(/\s+/g, ' ').trim();
  if (titulo) r.com_quem = titulo[0].toUpperCase() + titulo.slice(1);
  return r;
}
let SES = null, MIC = null; // MIC: microfone mantido aberto — é o que faz o iPhone transcrever da 2ª vez em diante (testado)
function vDitar() {
  lerForm();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    abrir(`<div class="nb"><button class="x" data-a="vform">Voltar</button><b>Marcar por voz</b><span></span></div>
      <div class="vozc"><p id="vst">Este aparelho não liberou a voz direto no app.</p>
      <button class="dit" data-a="tecvoz">${ic('mic')}<span>Usar o ditado do teclado</span></button>
      <div id="tecbox" hidden style="width:100%"><div class="grp"><textarea id="dt" rows="3" placeholder="Toque no 🎤 do teclado e fale…"></textarea></div>
      <button class="ok" data-a="okditar" style="margin:10px auto 0;display:block">Enviar</button></div></div>`, 'form');
    return;
  }
  ouvir();
  abrir(`<div class="nb"><button class="x" data-a="vform">Voltar</button><b>Marcar por voz</b><span></span></div>
    <div class="vozc"><button class="micb on" data-a="ouvir" aria-label="Falar">${ic('mic')}</button>
    <p id="vst">Ouvindo… toque no microfone para salvar</p>
    <p id="dt" class="vtx">Ex.: “Reunião com Carlos Mendes amanhã às 3 da tarde”</p><small style="color:var(--mut);opacity:.5">v46</small></div>`, 'form');
}
// iPhone às vezes repete pedaços da fala: tira trechos que já estão dentro de outro
function juntaFala(seg) {
  const ws = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const dentro = (a, b) => { const c = ws(b); return ws(a).every(w => { const i = c.indexOf(w); if (i < 0) return false; c.splice(i, 1); return true; }); };
  const out = seg.filter((x, i) => !seg.some((y, j) => j !== i && y.length > x.length && dentro(x, y)));
  return out.filter((x, i) => out.indexOf(x) === i).join(' ').replace(/\s+/g, ' ').trim();
}
function pararVoz(enviar) {
  const ses = SES; if (!ses) return;
  ses.enviar = !!enviar; ses.parar = true;
  if (enviar) vozMsg('Salvando…');
  try { ses.rec && ses.rec.stop(); } catch (_) { fimVoz(ses); }
  // o iPhone às vezes não avisa que parou: salva assim mesmo
  setTimeout(() => { if (SES === ses) { if (ses.ult) { ses.fins.push(...ses.ult); ses.ult = null; } try { ses.rec && ses.rec.abort(); } catch (_) {} fimVoz(ses); } }, 1200);
}
const ERRO_VOZ = { 'not-allowed': 'Microfone bloqueado. Libere em Ajustes.', 'service-not-allowed': 'O iPhone bloqueou o reconhecimento de voz. Ative o Ditado em Ajustes › Geral › Teclado.', 'audio-capture': 'Microfone ocupado. Pare música ou vídeo e tente de novo.', 'network': 'Sem internet para reconhecer a voz.', 'no-speech': 'Não ouvi nada. Toque no microfone e fale.' };
function vozMsg(m) { const st = document.getElementById('vst'); if (st) st.textContent = m; }
function vozBtn(on) { document.querySelector('.micb')?.classList.toggle('on', on); }
function abrirMic() {
  if (MIC || !navigator.mediaDevices?.getUserMedia) return;
  MIC = 1;
  navigator.mediaDevices.getUserMedia({ audio: true }).then(st => { MIC = st; }).catch(() => { MIC = null; });
}
function fimVoz(ses) {
  if (SES !== ses) return;
  SES = null; vozBtn(false);
  if (ses.enviar && ses.txt) { vozMsg('Salvando…'); aplicarVoz(ses.txt); return; }
  vozMsg(ERRO_VOZ[ses.erro] || (ses.erro ? `Não funcionou (${ses.erro}). Toque no microfone de novo.` : 'Toque no microfone para falar'));
}
function rodarVoz(ses) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR(); r.lang = 'pt-BR'; r.interimResults = true; r.continuous = false;
  ses.rec = r; let fins = [];
  r.onresult = e => {
    if (SES !== ses) return;
    const tmp = []; fins = [];
    for (let i = 0; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (!t) continue; (e.results[i].isFinal ? fins : tmp).push(t); }
    ses.txt = juntaFala([...ses.fins, ...fins, ...tmp]); ses.ult = [...fins, ...tmp];
    const out = document.getElementById('dt'); if (out && ses.txt) { out.textContent = ses.txt; out.classList.add('on'); }
  };
  r.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') ses.erro = e.error; };
  r.onend = () => {
    if (SES !== ses) return;
    if (ses.ult) { ses.fins.push(...ses.ult); ses.ult = null; }
    // terminou sozinho (pausa na fala) e a pessoa ainda não tocou pra parar: continua ouvindo
    if (!ses.parar && !ses.erro && document.querySelector('.micb') && Date.now() - ses.t0 < 60000) { try { rodarVoz(ses); return; } catch (_) {} }
    fimVoz(ses);
  };
  r.start();
}
function ouvir() {
  if (SES) { pararVoz(true); return; }
  abrirMic();
  const ses = SES = { txt: '', fins: [], enviar: true, t0: Date.now(), erro: '' };
  vozBtn(true); vozMsg('Ouvindo… toque no microfone para salvar');
  try { rodarVoz(ses); } catch (_) { ses.erro = 'start'; fimVoz(ses); }
}
function aplicarVoz(txt) {
  const r = interpretar(txt);
  if (r.tipo && george()) F.tipo = r.tipo;
  ['com_quem', 'data', 'hora', 'onde', 'repetir'].forEach(k => { if (r[k]) F[k] = r[k]; });
  if (r.alarme !== undefined) F.alarme = r.alarme;
  if (r.dias) F.dias = r.dias; else if (F.repetir === 'semana' && !F.dias.length) F.dias = [pd(F.data).getDay()];
  F.qual = F.data === hoje() ? 'hoje' : F.data === add(hoje(), 1) ? 'amanha' : 'outro';
  vForm();
  if (!r.com_quem) { toast('Não entendi com quem. Complete e salve.'); return; }
  if (!r.hora) { toast('Não entendi o horário. Confira e salve.'); return; }
  F.voz = true; salvar();
}

/* formulário */
let F = null;
function novo(pre = {}, semTela = false) {
  F = { id: null, tipo: george() ? 'reuniao' : 'reuniao', com_quem: '', data: pre.data || S.dia || hoje(), hora: pre.hora || proxHora(), duracao_min: 60, repetir: 'nao', dias: [], alarme: true, onde: 'escritorio', link: '', whatsapp: '', observacao: '', qual: pre.data && pre.data !== hoje() ? 'outro' : 'hoje' };
  if (F.data === hoje()) F.qual = 'hoje'; else if (F.data === add(hoje(), 1)) F.qual = 'amanha'; else F.qual = 'outro';
  if (!semTela) vForm();
}
function proxHora() { const n = new Date(); let m = n.getHours() * 60 + n.getMinutes(); m = Math.ceil((m + 1) / 15) * 15; if (m >= 24 * 60) m = 9 * 60; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
function editar(id) {
  const c = S.itens.find(x => x.id === id); if (!c) return;
  F = { ...c, dias: c.dias_semana?.length ? [...c.dias_semana] : [pd(c.data).getDay()], hora: hm(c.hora), link: c.link || '', whatsapp: c.whatsapp || '', observacao: c.observacao || '', onde: c.onde || 'escritorio' };
  F.qual = F.data === hoje() ? 'hoje' : F.data === add(hoje(), 1) ? 'amanha' : 'outro';
  vForm();
}
function vForm() {
  const f = F, p = f.tipo === 'pessoal';
  abrir(`<div class="nb"><button class="x" data-a="fechar">Cancelar</button><b>${f.id ? 'Editar' : 'Novo compromisso'}</b><button class="ok" data-a="salvar">Salvar</button></div>
    ${!f.id ? `<button class="dit" data-a="ditar">${ic('mic')}<span>Marcar por voz</span></button>` : ''}
    ${george() ? `<div class="seg"><button class="${!p ? 'on' : ''}" data-a="ftipo" data-v="reuniao"><i></i>Trabalho</button><button class="${p ? 'on' : ''}" data-a="ftipo" data-v="pessoal"><i class="s"></i>Pessoal</button></div>` : ''}
    <div class="grp"><label class="stack ${f.erro ? 'err' : ''}"><span>${p ? 'O quê / com quem' : 'Com quem'} *</span><input id="fq" value="${esc(f.com_quem)}" placeholder="${p ? 'Ex.: Terapia da Ana' : 'Ex.: Padaria Pão Nosso'}" autocomplete="off"></label></div>
    <div class="seg s3">${[['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['outro', 'Outro dia']].map(([k, t]) => `<button class="${f.qual === k ? 'on' : ''}" data-a="fqual" data-v="${k}">${t}</button>`).join('')}</div>
    <div class="grp">
      <button data-a="fdata"><span>Dia</span><b>${diaTxt(f.data)}${ic('chev', 'chev')}</b></button>
      <button data-a="fhora"><span>Horário</span><b class="big">${f.hora}${ic('chev', 'chev')}</b></button>
      <button data-a="frep"><span>Repetir</span><b>${REP[f.repetir]}${ic('chev', 'chev')}</b></button>
    </div>
    ${f.repetir === 'semana' ? `<p class="gl">Em quais dias?</p><div class="dias">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button class="${f.dias.includes(i) ? 'on' : ''}" data-a="fdia" data-v="${i}">${SEMC[i]}</button>`).join('')}</div>` : ''}
    <p class="gl">Opcional</p>
    <div class="seg s3">${Object.entries({ escritorio: 'Escritório', online: 'Online', fora: 'Outro' }).map(([k, t]) => `<button class="${f.onde === k ? 'on' : ''}" data-a="fonde" data-v="${k}">${t}</button>`).join('')}</div>
    <div class="grp">
      ${f.onde === 'online' ? `<label class="stack"><span>Link da reunião</span><input id="fl" value="${esc(f.link)}" placeholder="meet.google.com/…" inputmode="url" autocomplete="off"></label>` : ''}
      <label class="stack"><span>WhatsApp</span><input id="fw" value="${esc(f.whatsapp)}" placeholder="(00) 00000-0000" inputmode="tel" autocomplete="off"></label>
      <label class="stack"><span>Observação</span><textarea id="fo" rows="2" placeholder="Ex.: levar balanço de 2026">${esc(f.observacao)}</textarea></label>
    </div>
    <div class="grp"><button data-a="falarme" role="switch" aria-checked="${f.alarme !== false}"><span style="color:var(--ink);display:flex;gap:8px;align-items:center">${ic('bell')}Alarme <small style="color:var(--mut)">20 min antes</small></span><i class="sw ${f.alarme !== false ? 'on' : ''}"></i></button></div>`, 'form');
}
function lerForm() {
  if (!F) return;
  const g = id => document.getElementById(id);
  if (g('fq')) F.com_quem = g('fq').value;
  if (g('fl')) F.link = g('fl').value;
  if (g('fw')) F.whatsapp = g('fw').value;
  if (g('fo')) F.observacao = g('fo').value;
}

/* rodas */
function roda(vals, sel, key) {
  return `<div class="wh" data-k="${key}">${vals.map(([v, t]) => `<div data-v="${v}" class="${v === sel ? 'c' : ''}">${t}</div>`).join('')}</div>`;
}
function ligarRodas(onChange) {
  document.querySelectorAll('.wh').forEach(w => {
    const items = [...w.children];
    const i0 = Math.max(0, items.findIndex(x => x.classList.contains('c')));
    w.scrollTop = i0 * 36;
    let t;
    w.addEventListener('scroll', () => {
      const i = Math.min(items.length - 1, Math.max(0, Math.round(w.scrollTop / 36)));
      items.forEach((x, j) => x.classList.toggle('c', j === i));
      clearTimeout(t); t = setTimeout(() => onChange(w.dataset.k, items[i].dataset.v), 120);
    });
    items.forEach((x, j) => x.addEventListener('click', () => w.scrollTo({ top: j * 36, behavior: 'smooth' })));
  });
}
function moverRoda(k, v) {
  const w = document.querySelector(`.wh[data-k="${k}"]`); if (!w) return;
  const i = [...w.children].findIndex(x => x.dataset.v === v); if (i >= 0) w.scrollTop = i * 36;
}
function vHora() {
  lerForm();
  const [h, m] = F.hora.split(':');
  const H = Array.from({ length: 24 }, (_, i) => [pad(i), pad(i)]);
  const M = Array.from({ length: 60 }, (_, i) => [pad(i), pad(i)]);
  const mm = m;
  const tmp = { h, m: mm };
  abrir(`<div class="nb"><button class="x" data-a="vform">Voltar</button><b>Horário</b><button class="ok" data-a="okhora">OK</button></div>
    <div class="whs"><div class="band"></div>${roda(H, h, 'h')}<div class="colon">:</div>${roda(M, mm, 'm')}</div>
    <p class="wcap">Role ou digite:</p><div class="tin"><input id="tin" type="time" value="${h}:${mm}"></div>
    <div class="grp" style="margin-top:12px"><button data-a="fdur"><span>Duração</span><b>${durTxt(F.duracao_min)}${ic('chev', 'chev')}</b></button></div>`, 'form');
  vHora.tmp = tmp;
  const tin = document.getElementById('tin');
  ligarRodas((k, v) => { tmp[k] = v; tin.value = `${tmp.h}:${tmp.m}`; });
  tin.addEventListener('change', () => { const [a, b] = tin.value.split(':'); if (!b) return; tmp.h = a; tmp.m = b; moverRoda('h', a); moverRoda('m', b); });
}
const repTxt = c => c.repetir === 'semana' && c.dias_semana?.length ? (c.dias_semana.length === 7 ? 'Todo dia' : 'Toda ' + [...c.dias_semana].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(i => SEMC[i]).join(', ')) : REP[c.repetir || 'nao'];
const durTxt = d => d < 60 ? `${d} min` : d % 60 ? `${Math.floor(d / 60)}h${pad(d % 60)}` : `${d / 60} h`;
function vData() {
  lerForm();
  const d = pd(F.data), y0 = new Date().getFullYear();
  const tmp = { d: d.getDate(), m: d.getMonth(), y: d.getFullYear() };
  const D = Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]);
  const M = MES.map((t, i) => [String(i), t]);
  const Y = Array.from({ length: 4 }, (_, i) => [String(y0 + i), String(y0 + i)]);
  abrir(`<div class="nb"><button class="x" data-a="vform">Voltar</button><b>Dia</b><button class="ok" data-a="okdata">OK</button></div>
    <div class="whs"><div class="band"></div>${roda(D, String(tmp.d), 'd')}<div style="flex:2;display:flex">${roda(M, String(tmp.m), 'm')}</div>${roda(Y, String(tmp.y), 'y')}</div>
    <p class="wcap" id="wcap">${longo(F.data)}</p><div class="tin"><input id="tin" type="date" value="${F.data}"></div>`, 'form');
  vData.tmp = tmp;
  const cap = () => { const dd = Math.min(tmp.d, new Date(tmp.y, +tmp.m + 1, 0).getDate()); document.getElementById('wcap').textContent = longo(ds(new Date(tmp.y, tmp.m, dd))); };
  const tin = document.getElementById('tin');
  ligarRodas((k, v) => { tmp[k] = +v; cap(); const dd = Math.min(tmp.d, new Date(tmp.y, +tmp.m + 1, 0).getDate()); tin.value = ds(new Date(tmp.y, tmp.m, dd)); });
  tin.addEventListener('change', () => { if (!tin.value) return; const x = pd(tin.value); tmp.d = x.getDate(); tmp.m = x.getMonth(); tmp.y = x.getFullYear(); moverRoda('d', String(tmp.d)); moverRoda('m', String(tmp.m)); moverRoda('y', String(tmp.y)); cap(); });
}
function vOpts(titulo, opts, atual, acao) {
  lerForm();
  abrir(`<div class="nb"><button class="x" data-a="vform">Voltar</button><b>${titulo}</b><span></span></div>
    <div class="opts">${opts.map(([v, t]) => `<button class="${String(v) === String(atual) ? 'on' : ''}" data-a="${acao}" data-v="${v}">${t}${String(v) === String(atual) ? ic('check') : ''}</button>`).join('')}</div>`, 'form');
}

/* salvar */
function conflitos(f) {
  const ini = min(f.hora), fim = ini + (f.duracao_min || 60);
  return doDia(f.data).filter(x => x.c.id !== f.id && min(x.c.hora) < fim && ini < min(x.c.hora) + (x.c.duracao_min || 60));
}
async function salvar(forcar = false) {
  lerForm();
  if (!F.com_quem.trim()) { F.erro = true; vForm(); document.getElementById('fq').focus(); return; }
  if (!forcar) {
    const cf = conflitos(F);
    if (cf.length) {
      const x = cf[0];
      const n = cf.length;
      const quando = `${diaTxt(F.data)}, das ${hm(x.c.hora)} às ${fimH(x.c.hora, x.c.duracao_min)}`;
      abrir(`<div class="avi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 2.8 19.5h18.4z" fill="none" stroke="#f2b631" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v4.2" stroke="#f2b631" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1" fill="#f2b631"/></svg></div>
        <h3>Horário ocupado</h3>
        <p>${george() ? `Você já tem um compromisso marcado:<br><b>${esc(x.c.com_quem)}</b> · ${quando}` : `George já tem um compromisso marcado nesse horário:<br>${quando}`}${cf.length > 1 ? ` (e mais ${cf.length - 1})` : ''}.</p>
        <button class="sec" data-a="vform">Escolher outro horário</button>
        <button class="lnk" data-a="forcar">Marcar mesmo assim</button>`, 'alerta');
      return;
    }
  }
  const row = { tipo: george() ? F.tipo : 'reuniao', com_quem: F.com_quem.trim(), data: F.data, hora: F.hora, duracao_min: F.duracao_min, repetir: F.repetir, alarme: F.alarme !== false, dias_semana: F.repetir === 'semana' ? F.dias : null, onde: F.onde || null, link: F.onde === 'online' ? (F.link.trim() || null) : null, whatsapp: F.whatsapp.trim() || null, observacao: F.observacao.trim() || null };
  const r = F.id ? await sb.from('compromissos').update(row).eq('id', F.id) : await sb.from('compromissos').insert(row);
  if (r.error) { toast('Não salvou. Tente de novo.'); console.error(r.error); return; }
  const era = F.id; S.dia = F.data; S.anc = F.data; S.mes = F.data.slice(0, 7);
  const voz = F.voz ? `Marcado: ${F.com_quem.trim()} · ${diaTxt(F.data)} às ${F.hora}` : '';
  fechar(); await carregar(); render(); toast(era ? 'Alterado' : voz || 'Marcado');
  if (voz) { clearTimeout(toast.t); toast.t = setTimeout(() => $toast.classList.remove('on'), 4500); }
}

async function marcarOcc(id, dia, campos) {
  const k = id + '|' + dia, o = S.occ.get(k) || { compromisso_id: id, dia, apagado: false, feito: false };
  const n = { compromisso_id: id, dia, apagado: o.apagado, feito: o.feito, ...campos };
  const { error } = await sb.from('ocorrencias').upsert(n);
  if (error) { toast('Não salvou. Tente de novo.'); console.error(error); return false; }
  S.occ.set(k, n); return true;
}

/* ---------------- cliques ---------------- */
document.addEventListener('click', async e => {
  if (e.target.closest('[data-stop]')) return;
  const el = e.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, d = el.dataset;
  switch (a) {
    case 'lmodo': { const em = document.querySelector('#flogin [name=email]')?.value; S.login = { modo: d.v, msg: '', email: em }; vLogin(); break; }
    case 'olho': { const i = el.parentElement.querySelector('input'); const v = i.type === 'password'; i.type = v ? 'text' : 'password'; el.innerHTML = ic(v ? 'eyeoff' : 'eye'); el.setAttribute('aria-label', v ? 'Esconder senha' : 'Mostrar senha'); break; }
    case 'sair': fechar(); localStorage.removeItem('agenda-cache'); await sb.auth.signOut(); S.papel = null; S.login = { modo: 'entrar', msg: '' }; vLogin(); break;
    case 'tab': S.tab = d.t; if (d.t === 'hoje') S.dia = hoje(); render(); break;
    case 'dia': S.dia = d.d; render(); break;
    case 'cdia': S.dia = d.d; render.keep = true; render(); break;
    case 'mes': { const [y, m] = S.mes.split('-').map(Number); const x = new Date(y, m - 1 + +d.n, 1); S.mes = ds(x).slice(0, 7); render(); break; }
    case 'busca': S.busca = true; S.q = ''; render(); break;
    case 'fbusca': S.busca = false; S.q = ''; render(); break;
    case 'det': e.stopPropagation(); vDet(d.id, d.d); break;
    case 'fechar': fechar(); break;
    case 'alarme': vAlarme(); break;
    case 'copiar': try { await navigator.clipboard.writeText(vAlarme.v[d.k]); toast('Copiado ✓'); } catch { toast('Toque e segure para copiar'); } break;
    case 'novo': novo(isDesk() ? { data: S.anc } : { data: S.dia }); break;
    case 'slot': if (e.target.closest('[data-a="det"]')) return; novo({ data: d.d, hora: d.h }); break;
    case 'editar': editar(d.id); break;
    case 'feito': {
      const f = !S.occ.get(d.id + '|' + d.d)?.feito;
      if (await marcarOcc(d.id, d.d, { feito: f })) { fechar(); render(); toast(f ? 'Feito ✓' : 'Desmarcado'); }
      break;
    }
    case 'apagar': {
      const c = S.itens.find(x => x.id === d.id);
      if (c.repetir !== 'nao') abrir(`<h3>Apagar compromisso</h3><p>${esc(c.com_quem)} se repete. O que você quer apagar?</p>
        <div class="bt1"><button class="ghost" data-a="apg1" data-id="${d.id}" data-d="${d.d}">Só ${diaTxt(d.d).toLowerCase()}</button><button class="ghost" style="color:#e2564b" data-a="apgT" data-id="${d.id}">Todos</button><button class="ghost" data-a="fechar">Cancelar</button></div>`);
      else abrir(`<h3>Apagar compromisso?</h3><p>${esc(c.com_quem)} · ${diaTxt(d.d)} às ${hm(c.hora)}</p>
        <div class="bt"><button class="ghost" data-a="fechar">Cancelar</button><button class="cta" data-a="apgT" data-id="${d.id}">Apagar</button></div>`);
      break;
    }
    case 'apg1': if (await marcarOcc(d.id, d.d, { apagado: true })) { fechar(); render(); toast('Apagado'); } break;
    case 'apgT': { const { error } = await sb.from('compromissos').delete().eq('id', d.id); if (error) { toast('Não apagou. Tente de novo.'); break; } fechar(); await carregar(); render(); toast('Apagado'); break; }
    /* formulário */
    case 'vform': pararVoz(false); vForm(); break;
    case 'ftipo': lerForm(); F.tipo = d.v; vForm(); break;
    case 'fonde': lerForm(); F.onde = F.onde === d.v ? null : d.v; vForm(); break;
    case 'fqual': lerForm(); F.qual = d.v; if (d.v === 'hoje') F.data = hoje(); else if (d.v === 'amanha') F.data = add(hoje(), 1); else { if (F.data <= add(hoje(), 1)) F.data = add(hoje(), 2); vData(); break; } vForm(); break;
    case 'fdata': vData(); break;
    case 'okdata': { const t = vData.tmp, dd = Math.min(t.d, new Date(t.y, t.m + 1, 0).getDate()); F.data = ds(new Date(t.y, t.m, dd)); F.qual = F.data === hoje() ? 'hoje' : F.data === add(hoje(), 1) ? 'amanha' : 'outro'; vForm(); break; }
    case 'fhora': vHora(); break;
    case 'okhora': F.hora = `${vHora.tmp.h}:${vHora.tmp.m}`; vForm(); break;
    case 'fdur': vOpts('Duração', [15, 30, 45, 60, 90, 120, 180, 240].map(v => [v, durTxt(v)]), F.duracao_min, 'sdur'); break;
    case 'sdur': F.duracao_min = +d.v; vHora(); break;
    case 'frep': vOpts('Repetir', Object.entries(REP), F.repetir, 'srep'); break;
    case 'srep': F.repetir = d.v; if (d.v === 'semana' && !F.dias?.length) F.dias = [pd(F.data).getDay()]; vForm(); break;
    case 'ditar': vDitar(); break;
    case 'voz': novo(isDesk() ? { data: S.anc } : { data: S.dia }, true); vDitar(); break;
    case 'ouvir': ouvir(); break;
    case 'tecvoz': { el.hidden = true; const b = document.getElementById('tecbox'); b.hidden = false; document.getElementById('dt').focus(); break; }
    case 'okditar': { const v = document.getElementById('dt').value; if (v.trim()) aplicarVoz(v); else vForm(); break; }
    case 'falarme': lerForm(); F.alarme = F.alarme === false; vForm(); break;
    case 'fdia': { lerForm(); const i = +d.v; F.dias = F.dias.includes(i) ? (F.dias.length > 1 ? F.dias.filter(x => x !== i) : F.dias) : [...F.dias, i]; vForm(); break; }
    case 'salvar': salvar(); break;
    case 'forcar': salvar(true); break;
    /* computador */
    case 'dhoje': S.anc = hoje(); render.wtop = null; render(); break;
    case 'dnav': { const x = pd(S.anc); if (S.dview === 'semana') x.setDate(x.getDate() + 7 * d.n); else x.setMonth(x.getMonth() + +d.n, 1); S.anc = ds(x); render(); break; }
    case 'dmes': { const x = pd(S.anc); x.setMonth(x.getMonth() + +d.n, 1); S.anc = ds(x); render(); break; }
    case 'danc': S.anc = d.d; render(); break;
    case 'dview': S.dview = d.v; render(); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.q = e.target.value; const r = document.getElementById('res'); if (r && (S.busca || S.q.trim())) r.innerHTML = resBusca(); else { render.focoQ = true; render(); } }
  if (e.target.id === 'fq' && F) { F.erro = false; e.target.closest('label').classList.remove('err'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $layer.innerHTML) fechar(); });

let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!document.activeElement?.matches('input,textarea')) render(); }, 150); });
document.addEventListener('visibilitychange', async () => { if (!document.hidden && S.papel && !$layer.innerHTML) { await carregar(); render(); } });
setInterval(async () => { if (S.papel && !document.hidden && !$layer.innerHTML && !document.activeElement?.matches('input,textarea')) { await carregar(); render.keep = true; render(); } }, 60000);

/* ---------------- início ---------------- */
sb.auth.onAuthStateChange((ev, sess) => {
  if (ev === 'PASSWORD_RECOVERY') { S.recup = true; S.login = { modo: 'nova', msg: '' }; setTimeout(vLogin); return; }
  if (ev === 'SIGNED_IN' && S.pronto && sess && !S.papel && !S.recup) setTimeout(() => aposLogin(sess.user));
  if (ev === 'SIGNED_OUT') { S.papel = null; }
});
(async () => {
  const { data } = await sb.auth.getSession();
  S.pronto = true;
  if (data.session && !(RECUP || S.recup)) return aposLogin(data.session.user);
  await ESPERA;
  if (data.session) { S.recup = true; S.login = { modo: 'nova', msg: '' }; }
  vLogin();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
