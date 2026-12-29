{
// F (films français) et I (films étrangers) viennent de films.js
const $ = id => document.getElementById(id), app = $('app'), stage = $('stage'), KEY = 'moviequest1', thisYear = new Date().getFullYear();
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// ---- films
const vids = s => (s || '').split(',').filter(Boolean).map(v => { const [id, d] = v.split(':'); return { id, d: +d || 120 }; });
const parse = (txt, o) => txt.split('\n').filter(Boolean).map(l => l.split('|')).map(a => ({ k: a[0] + '|' + a[2], t: a[0], vo: a[1], y: +a[2], h: a[3] === '1', im: a[4], fr: vids(a[5]), en: vids(a[6]), o }));
const parseOwn = txt => txt.split('\n').map(l => {
  const id = (l.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1], a = l.split(/\s*[;|]\s*/), y = +a[1];
  return id && a[0].trim() && y >= 1900 && y <= thisYear ? { k: a[0].trim() + '|' + y, t: a[0].trim(), vo: '', y, h: true, im: '', fr: [{ id, d: 120 }], en: [], o: 'p' } : null;
}).filter(Boolean);
const base = [...parse(F, 'f'), ...parse(I, 'i')];

const DEC = [['Avant 1970', 0, 1969, '#f3a6bd'], ['70', 1970, 1979, '#ff9b54'], ['80', 1980, 1989, '#6fd6e0'], ['90', 1990, 1999, '#bda8ff'], ['2000', 2000, 2009, '#a9d95f'], ['2010', 2010, 2019, '#ff8d80'], ['2020', 2020, 2999, '#ffdf70']];
const dn = y => DEC.findIndex(d => y >= d[1] && y <= d[2]), col = y => DEC[dn(y)][3];

// ---- état
const fresh = () => ({ s: 'home', names: ['', ''], goal: 7, tol: 0, src: 'all', big: 1, lang: 'fr', dec: DEC.map(() => 1), own: '', fix: {}, seen: [], pl: [], turn: 0, cur: null, g: null, ch: null, rev: 0, buy: 0, bonus: 0, quit: 0 });
let S = fresh(), FILMS = new Map();
const rnd = () => 1972 + (Math.random() * 45 | 0);
const index = () => { FILMS = new Map([...base, ...parseOwn(S.own)].map(x => [x.k, { ...x, y: S.fix[x.k] || x.y }])); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const pool = () => [...FILMS.values()].filter(x => (!S.big || x.h) && (x.o === 'p' || S.src === 'all' || x.o === S.src) && S.dec[dn(x.y)]);
const draw = () => {
  const held = new Set(S.pl.flatMap(p => p.tl)); if (S.cur) held.add(S.cur);
  const seen = new Set(S.seen);
  let p = pool().filter(x => !held.has(x.k) && !seen.has(x.k));
  if (!p.length) { S.seen = []; p = pool().filter(x => !held.has(x.k)); }
  if (!p.length) return null;
  // une décennie au hasard d'abord, pour varier les époques
  const ds = [...new Set(p.map(x => dn(x.y)))], d = ds[Math.random() * ds.length | 0]; p = p.filter(x => dn(x.y) === d);
  const k = p[Math.random() * p.length | 0].k; S.seen.push(k); return k;
};
const nextFilm = () => { S.g = S.ch = null; S.rev = S.buy = S.bonus = S.quit = 0; S.cur = draw(); if (!S.cur) S.s = 'end'; };

// ---- règles
const lo = () => Math.min(1930, ...[...FILMS.values()].map(x => x.y));
const tl = p => p.tl.map(k => FILMS.get(k)).filter(Boolean).sort((a, b) => a.y - b.y);
// repères du joueur : année de départ + billets gagnés
const pn = p => [...tl(p), { y: p.st, s: 1 }].sort((a, b) => a.y - b.y);
const near = (g, y) => g != null && (S.tol ? Math.abs(g - y) <= S.tol : g === y || !pn(S.pl[S.turn]).some(c => c.y === g || (c.y > g && c.y < y) || (c.y < g && c.y > y)));
const slot = g => pn(S.pl[S.turn]).reduce((n, c) => n + (c.y < g ? 1 : c.y === g ? .5 : 0), 0);
const side = g => { const l = pn(S.pl[S.turn]).map(c => c.y); if (l.includes(g)) return `en ${g}, comme un repère`; const a = l.filter(y => y < g).pop(), b = l.find(y => y > g); return a == null ? `avant ${b}` : b == null ? `après ${a}` : `entre ${a} et ${b}`; };
const same = () => S.ch && S.ch.g != null && (S.tol ? S.ch.g === S.g : slot(S.ch.g) === slot(S.g));
const who = () => S.ch || S;
const verdict = () => { const y = FILMS.get(S.cur).y; if (S.buy || near(S.g, y)) return S.turn; if (S.ch && near(S.ch.g, y)) return S.ch.p; return -1; };
const hint = () => { const g = who().g; return g == null ? (S.tol ? 'Fais glisser le curseur, puis ajuste avec − et +.' : `Avant ou après ${S.pl[S.turn].tl.length ? 'tes repères' : S.pl[S.turn].st} ? Fais glisser le curseur.`) : S.tol ? '' : 'Tu le places ' + side(g) + '.'; };

// ---- projecteur : lecteur YouTube caché derrière le rideau
// st : wait (chargement), ready, load (lancement), touch (toucher l'écran), on, off, net, file, none
const CLIP = 30, MORE = 20;
let P = { st: 'wait', k: null, list: [], i: 0, from: 0, to: 0, tries: 0, full: 0 }, yt = null, ytOK = false, timer = 0, late = 0;
const film = () => FILMS.get(S.cur);
const loadAPI = () => {
  if (location.protocol === 'file:') { P.st = 'file'; return paint(); }
  if (window.YT?.Player) return makePlayer();
  window.onYouTubeIframeAPIReady = makePlayer;
  const e = document.createElement('script'); e.src = 'https://www.youtube.com/iframe_api';
  e.onerror = () => { e.remove(); P.st = 'net'; paint(); }; document.head.append(e);
};
const makePlayer = () => {
  if (yt) return;
  yt = new YT.Player('yt', { width: '100%', height: '100%', playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, modestbranding: 1, origin: location.origin },
    events: { onReady: () => { ytOK = true; const f = yt.getIframe?.(); if (f) { f.title = 'Bande-annonce mystère'; f.tabIndex = -1; } P.k = null; cue(); }, onStateChange: e => onState(e.data), onError: e => onError(e.data), onAutoplayBlocked: () => { if (P.st === 'load') { P.st = 'touch'; paint(); } } } });
};
// prépare la bande-annonce du film en cours ; on évite le tout début (logos) et la fin (titre et date de sortie)
const cue = () => {
  if (S.s !== 'play' || !S.cur || S.rev) return;
  if (P.k === S.cur) return;
  const x = film(); P = { st: 'wait', k: S.cur, list: S.lang === 'fr' ? [...x.fr, ...x.en] : [...x.en, ...x.fr], i: 0, from: 0, to: 0, tries: P.tries, full: 0 };
  if (!ytOK) return yt ? paint() : loadAPI();
  arm();
};
const arm = () => {
  const v = P.list[P.i]; if (!v) return missing();
  P.from = v.d > 75 ? 9 : 4; P.max = Math.max(P.from + 20, v.d * .74); P.to = Math.min(P.from + CLIP, P.max); P.at = P.from;
  yt.cueVideoById({ videoId: v.id, startSeconds: P.from }); P.st = 'ready'; paint();
};
const missing = () => {
  if (S.g == null && !S.rev && P.tries < 6) { P.tries++; nextFilm(); return render(1); }
  P.st = 'none'; paint();
};
const onError = c => {
  if (c === 153) { P.st = 'file'; return paint(); }
  const was = P.st; if (P.full) { P.full = 0; P.st = 'none'; return paint(); }
  P.i++; clearTimeout(late); if (P.list[P.i]) arm(); else missing();
  if (P.st === 'ready' && (was === 'load' || was === 'touch')) play();
};
const onState = s => {
  if (s === 1) { clearTimeout(late); P.tries = 0; if (S.s !== 'play') return yt.pauseVideo(); P.st = 'on'; clearInterval(timer); timer = setInterval(tick, 200); try { yt.unloadModule('captions'); } catch (e) {} paint(); }
  else if ((s === 2 || s === 0) && P.st === 'on') { clearInterval(timer); P.st = 'off'; if (s === 2) P.at = yt.getCurrentTime(); paint(); }
};
const tick = () => {
  if (P.full || !yt.getCurrentTime) return; const t = yt.getCurrentTime();
  $('bar').style.transform = `scaleX(${Math.max(0, Math.min(1, (P.to - t) / (P.to - P.from)))})`;
  if (t >= P.to) { P.at = P.to; P.st = 'off'; clearInterval(timer); yt.pauseVideo(); paint(); }
};
const play = () => {
  P.st = 'load'; yt.playVideo(); paint(); clearTimeout(late);
  // sur iPhone, le premier lancement doit parfois venir d'un toucher sur la vidéo elle-même
  late = setTimeout(() => { if (P.st === 'load') { P.st = 'touch'; paint(); } }, 3500);
};
const stop = () => { clearInterval(timer); clearTimeout(late); if (ytOK) yt.pauseVideo(); if (P.st === 'on' || P.st === 'load' || P.st === 'touch') P.st = 'off'; };

const paint = () => {
  const playing = S.s === 'play', on = playing && P.st === 'on', card = $('card'), go = $('go'), tap = $('tap'), full = playing && P.full;
  card.hidden = playing; $('film').className = full ? 'full' : '';
  stage.className = !playing ? 'open' : on ? 'play' : 'shut'; if (playing && P.st === 'touch') stage.classList.add('touch');
  $('shield').hidden = !!full; $('bar').style.visibility = on && !full ? '' : 'hidden';
  const can = playing && !(S.rev && !full && P.st !== 'on');
  const lab = { ready: 'Lancer la bande-annonce', on: full ? 'Fermer' : 'Pause', off: P.at >= P.to ? '' : 'Reprendre', net: 'Réessayer' }[P.st];
  go.hidden = !can || !lab || (full && !on); go.textContent = lab || '';
  const info = playing && (!S.rev || P.full) && { wait: 'Je prépare la bande-annonce...', load: 'Ça commence...', touch: "Touche l'écran pour lancer", net: '', file: "Ouvre le jeu depuis son adresse en ligne : YouTube refuse la lecture d'un fichier ouvert directement.", none: "Cette bande-annonce n'est plus disponible." }[P.st];
  tap.hidden = !info; tap.textContent = info || '';
  const a = $('after'); if (a) { const end = P.st === 'off'; a.hidden = !end; $('more').hidden = P.to >= P.max - 1; }
};

// ---- affichage
const B = (a, v, t, c = '', x = '') => `<button type="button" data-a="${a}" data-v="${v}" class="${c}" ${x}>${t}</button>`;
const press = b => `aria-pressed="${!!b}"`;
const jet = n => n + (n > 1 ? ' jetons' : ' jeton');
const ticket = x => `<li class="c" style="--d:${col(x.y)}"><span class="big">${x.y}</span><span>${esc(x.t)}</span></li>`;
const frise = (pins, marks, slide, zone) => {
  const a = lo(), b = thisYear, Q = y => Math.max(0, Math.min(100, (y - a) / (b - a) * 100)); let d = '', t = '', last = -99;
  for (let y = Math.floor(a / 10) * 10; y <= b; y += 10) { const p = Q(y), q = Q(y + 10); d += `<i style="left:${p}%;width:${q - p}%;background:${col(Math.max(y, a))}"></i>`; if (y >= a && y % 20 === 0) t += `<small style="left:${p}%">${y}</small>`; }
  const bar = m => `<span class="mk ${m[2] || ''}" style="left:${Q(m[0])}%;--tx:${-Q(m[0])}%"><em>${esc(m[1])}</em></span>`;
  return `<div class="fr"><div class="ax">${d}${t}${zone ? `<span class="zone" style="left:${Q(zone[0])}%;width:${Q(zone[1]) - Q(zone[0])}%"></span>` : ''}${pins.map(x => { const q = Q(x.y), show = !marks.length && q - last > 11; if (show) last = q; return `<span class="pin${x.s ? ' st' : ''}" style="left:${q}%"></span>${show ? `<b class="py" style="left:${q}%">${x.y}</b>` : ''}`; }).join('')}${marks.map(bar).join('')}</div>${slide ? `<input type="range" id="yr" min="${a}" max="${b}" value="${who().g ?? S.pl[S.turn].st}" aria-label="Année de sortie">` : ''}</div>`;
};
const ownc = () => { const n = parseOwn(S.own).length, l = S.own.split('\n').filter(x => x.trim()).length; return n + (n > 1 ? ' films ajoutés' : ' film ajouté') + (l > n ? `, ${l - n} à corriger` : ''); };

const home = () => {
  const n = pool().length; $('card').innerHTML = '<h1>Movie Quest</h1><p>Regarde la bande-annonce, devine son année.</p>';
  return `<h3 style="margin-top:8px">Joueurs ou équipes</h3>${S.names.map((x, i) => `<div class="pl"><input id="n${i}" data-n="${i}" maxlength="18" autocomplete="off" aria-label="Nom du joueur ${i + 1}" placeholder="Joueur ${i + 1}" value="${esc(x)}">${S.names.length > 2 ? B('del', i, '×', '', `aria-label="Retirer le joueur ${i + 1}"`) : ''}</div>`).join('')}
${S.names.length < 8 ? B('add', '', 'Ajouter un joueur', 'wide') : ''}
<h3>Billets à réunir pour gagner</h3><div class="row">${[5, 7, 10].map(g => B('goal', g, g, '', press(S.goal === g))).join('')}</div>
<h3>Pour gagner le billet</h3><div class="row">${[0, 5, 3, 1].map(g => B('tol', g, g ? `À ${g} an${g > 1 ? 's' : ''} près` : 'Avant ou après', '', press(S.tol === g))).join('')}</div>
<h3>Films</h3><div class="row">${[[1, 'Grands films'], [0, 'Tous les films']].map(([v, t]) => B('big', v, t, '', press(S.big === v))).join('')}</div>
<div class="row" style="margin-top:8px">${[['all', 'Tout'], ['f', 'Français'], ['i', 'Étrangers']].map(([v, t]) => B('src', v, t, '', press(S.src === v))).join('')}</div>
<h3>Langue des bandes-annonces</h3><div class="row">${[['fr', "Français d'abord"], ['vo', "Version originale d'abord"]].map(([v, t]) => B('lang', v, t, '', press(S.lang === v))).join('')}</div>
<h3>Décennies</h3><div class="row">${DEC.map((d, i) => B('dec', i, d[0], '', press(S.dec[i]))).join('')}</div>
<details><summary>Règles du jeu</summary><ul><li>Chacun commence avec 2 jetons et une année de départ tirée au hasard.</li><li>À chaque tour, le rideau s'ouvre sur 30 secondes de bande-annonce, sans le titre. Tu peux la revoir ou regarder la suite.</li><li>Tu choisis une année sur la frise. Si le film est bien avant, après ou entre tes repères comme tu l'as dit, tu gagnes le billet et il devient un nouveau repère.</li><li>Pour corser le jeu, règle la victoire à 5, 3 ou 1 an près.</li><li>L'année exacte rapporte 1 jeton en plus.</li><li>Tu donnes le titre du film avant de révéler : 1 jeton gagné, 5 au maximum.</li><li>1 jeton sert à changer de film, ou à contester : tu proposes une autre année et tu voles le billet si le joueur s'est trompé et toi non.</li><li>3 jetons achètent le billet sans deviner.</li><li>L'année retenue est celle de la première sortie du film dans le monde.</li></ul></details>
<details ${S.own ? 'open' : ''}><summary>Ajouter mes films</summary><p>Un par ligne : titre ; année ; lien YouTube de la bande-annonce.</p><textarea id="own" rows="4" placeholder="Titre ; 1998 ; https://youtu.be/...">${esc(S.own)}</textarea><p class="small" id="ownc">${ownc()}</p></details>
<p class="small">Bandes-annonces lues sur YouTube. Données et affiches : TMDB. Ce jeu utilise TMDB mais n'est ni approuvé ni certifié par TMDB.</p>
<div class="act">${B('start', '', 'Lancer la partie', 'main', n < 30 ? 'disabled' : '')}<span class="small" style="text-align:center">${n < 30 ? `${n} films : il en faut au moins 30, ajoute une décennie.` : `${n} films en jeu`}</span></div>`;
};
const score = () => `<div class="score">${S.pl.map((p, i) => `<span class="${i === S.turn ? 'on' : ''}"><b>${esc(p.n)}</b>${p.tl.length}/${S.goal}, ${jet(p.j)}</span>`).join('')}</div>`;
const leave = () => `<div class="row" style="margin-top:12px">${S.quit ? B('quit2', '', 'Arrêter la partie') + B('quit0', '', 'Continuer', 'plain') : B('quit', '', 'Quitter la partie', 'plain small')}</div>`;
const span = y => { if (S.tol) return [y - S.tol, y + S.tol]; const l = pn(S.pl[S.turn]).map(c => c.y); return [l.filter(c => c < y).pop() ?? lo(), l.find(c => c > y) ?? thisYear]; };
const gap = (a, b) => { const n = Math.abs(a - b); return n + (n > 1 ? ' ans' : ' an') + " d'écart"; };

const reveal = (p, x, l) => {
  const w = verdict(), n = esc(p.n);
  const msg = S.buy ? `${n} achète le billet.` : S.g === x.y ? `Année exacte ! ${n} gagne le billet et 1 jeton.` : w === S.turn ? `${S.tol ? gap(S.g, x.y) : 'Bien placé'} : ${n} gagne le billet.` : w >= 0 ? `${S.tol ? gap(S.g, x.y) : 'Raté'}. ${esc(S.pl[w].n)} vole le billet !` : S.tol ? `${gap(S.g, x.y)} : le billet est perdu.` : `Raté, c'était ${side(x.y).split(',')[0]}. Le billet est perdu.`;
  return score() + `<div class="rev" style="--d:${col(x.y)}">${x.im ? `<img src="https://image.tmdb.org/t/p/w342/${x.im}.jpg" alt="Affiche de ${esc(x.t)}">` : ''}<div><div class="big">${x.y}</div><h2>${esc(x.t)}</h2>${x.vo ? `<p>${esc(x.vo)}</p>` : ''}</div></div>
<p class="msg" role="status">${msg}</p>
${frise(pn(p), [...(S.buy || S.g == null || S.g === x.y ? [] : [[S.g, p.n + ' : ' + S.g]]), ...(w !== S.turn && S.ch && S.ch.g !== x.y ? [[S.ch.g, S.pl[S.ch.p].n + ' : ' + S.ch.g, 'k']] : []), [x.y, '', 'r']], 0, span(x.y))}
${S.buy ? '' : B('bonus', '', 'Titre trouvé avant la réponse : +1 jeton', 'wide', press(S.bonus))}
<div class="row" style="margin-top:8px">${B('full', '', 'Voir la bande-annonce en entier', '', ytOK && P.list[P.i] ? '' : 'disabled')}</div>
<details><summary>Année fausse ?</summary><p>Ta correction est gardée pour les prochaines parties.</p><div class="pl"><input id="fix" type="number" inputmode="numeric" aria-label="Année corrigée" value="${x.y}">${B('fix', '', 'OK')}</div></details>
${l.length ? `<h3>Billets de ${n}</h3><ul class="tl">${l.map(ticket).join('')}</ul>` : ''}${leave()}
<div class="act">${B('next', '', S.pl.some((o, i) => o.tl.length + (i === w ? 1 : 0) >= S.goal) ? 'Voir le gagnant' : 'Joueur suivant', 'main')}</div>`;
};
const turn = () => {
  const p = S.pl[S.turn], x = film(), l = tl(p); if (S.rev) return reveal(p, x, l);
  const g = who().g, cn = S.ch ? S.pl[S.ch.p].n : p.n, others = S.pl.map((o, i) => i).filter(i => i !== S.turn && S.pl[i].j > 0);
  return `<div class="row after" id="after" hidden>${B('again', '', 'Revoir')}${B('more', '', 'Voir la suite', '', 'id="more"')}</div>` + score() + `
<h2 style="margin-top:16px">${S.ch ? `${esc(cn)}, une autre année ?` : `À ${esc(cn)} de jouer`}</h2>
<div class="yr">${B('step', -1, '−', '', 'aria-label="Un an de moins"')}<div class="big year" id="big" aria-live="polite">${g ?? '????'}</div>${B('step', 1, '+', '', 'aria-label="Un an de plus"')}</div>
${frise(pn(p), S.ch ? [[S.g, p.n + ' : ' + S.g]] : [], 1)}
<p id="hint">${hint()}</p>
<p class="small">Point rouge : l'année de départ de ${esc(p.n)} (${p.st}).${l.length ? ' Points noirs : ses billets gagnés.' : ''}</p>
${S.g != null && others.length ? `<h3>Quelqu'un conteste ? (1 jeton)</h3><div class="row">${others.map(i => B('ch', i, esc(S.pl[i].n), '', press(S.ch && S.ch.p === i))).join('')}</div>` : ''}
<div class="row" style="margin-top:14px">${B('skip', '', 'Changer de film (1 jeton)', 'small', p.j < 1 || S.ch ? 'disabled' : '')}${B('buy', '', 'Acheter (3 jetons)', 'small', p.j < 3 || S.ch ? 'disabled' : '')}</div>
${S.g == null ? B('broken', '', 'La vidéo ne marche pas ? Changer gratuitement', 'plain small wide') : ''}${leave()}
<div class="act">${B('reveal', '', 'Valider et révéler', 'main', g == null || same() ? 'disabled' : '')}</div>`;
};
const end = () => {
  const r = [...S.pl].sort((a, b) => b.tl.length - a.tl.length), w = r[0], tie = r.filter(p => p.tl.length === w.tl.length);
  $('card').innerHTML = tie.length > 1 ? `<h2>Égalité</h2><p>${esc(tie.map(p => p.n).join(' et '))}</p>` : `<h2>${esc(w.n)}</h2><p>gagne la partie avec ${w.tl.length} billets</p>`;
  return `${r.map(p => `<h3>${esc(p.n)} : ${p.tl.length} ${p.tl.length > 1 ? 'billets' : 'billet'}</h3>${frise(pn(p), [])}<ul class="tl">${tl(p).map(ticket).join('')}</ul>`).join('')}
<div class="act">${B('start', '', 'Revanche', 'main')}${B('home', '', 'Changer les réglages')}</div>`;
};
const render = top => {
  const f = document.activeElement, a = f?.dataset?.a, v = f?.dataset?.v, open = [...app.querySelectorAll('details')].map(d => d.open), y = scrollY;
  if (S.s === 'play' && !film()) nextFilm();
  if (S.s !== 'play') { stop(); P.k = null; }
  app.innerHTML = S.s === 'home' ? home() : S.s === 'play' ? turn() : end();
  if (!top) { app.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; }); scrollTo(0, y); if (a) app.querySelector(`[data-a="${a}"][data-v="${v}"]`)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  save(); paint(); cue();
};

const set = (k, n) => v => { S[k] = n ? +v : v; render(); };
const A = {
  add() { S.names.push(''); render(); $('n' + (S.names.length - 1))?.focus(); },
  del(i) { S.names.splice(i, 1); render(); },
  goal: set('goal', 1), tol: set('tol', 1), big: set('big', 1), src: set('src'), lang: set('lang'),
  dec(i) { S.dec[i] = S.dec[i] ? 0 : 1; render(); },
  start() { index(); S.pl = S.names.map((n, i) => ({ n: n.trim() || 'Joueur ' + (i + 1), tl: [], j: 2, st: rnd() })); S.cur = null; S.turn = Math.random() * S.pl.length | 0; S.s = 'play'; P.tries = 0; nextFilm(); render(1); },
  play() {
    if (P.st === 'net') { P.k = null; P.st = 'wait'; paint(); return ytOK ? cue() : loadAPI(); }
    if (P.st === 'on') return yt.pauseVideo();
    if (ytOK) play();
  },
  again() { yt.seekTo(P.from, true); P.at = P.from; play(); },
  more() { P.from = P.at = P.to; P.to = Math.min(P.to + MORE, P.max); play(); },
  full() { const v = P.list[P.i]; P.full = 1; P.st = 'load'; yt.loadVideoById({ videoId: v.id, startSeconds: 0 }); scrollTo(0, 0); paint(); late = setTimeout(() => { if (P.st === 'load') { P.st = 'touch'; paint(); } }, 3500); },
  step(v) { const w = who(); w.g = Math.max(lo(), Math.min(thisYear, (w.g ?? S.pl[S.turn].st) + +v)); render(); },
  ch(i) { i = +i; S.ch = S.ch && S.ch.p === i ? null : { p: i, g: null }; render(); },
  skip() { S.pl[S.turn].j--; stop(); nextFilm(); render(1); },
  broken() { stop(); P.tries = 0; nextFilm(); render(1); },
  buy() { S.pl[S.turn].j -= 3; S.buy = S.rev = 1; stop(); render(1); },
  reveal() { if (S.ch) S.pl[S.ch.p].j--; S.rev = 1; stop(); render(1); },
  bonus() { S.bonus = S.bonus ? 0 : 1; render(); },
  fix() { const y = +$('fix').value; if (y >= 1900 && y <= thisYear) { S.fix[S.cur] = y; index(); render(1); } },
  next() {
    const w = verdict(), p = S.pl[S.turn]; p.j = Math.min(5, p.j + (S.bonus ? 1 : 0) + (!S.buy && S.g === film().y ? 1 : 0)); if (w >= 0) S.pl[w].tl.push(S.cur);
    stop(); if (S.pl.some(o => o.tl.length >= S.goal)) S.s = 'end'; else { S.turn = (S.turn + 1) % S.pl.length; nextFilm(); } render(1);
  },
  quit() { S.quit = 1; render(); }, quit0() { S.quit = 0; render(); }, quit2() { S.s = 'home'; S.quit = 0; render(1); }, home() { S.s = 'home'; render(1); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset.v); });
app.addEventListener('input', e => {
  const t = e.target; if (t.dataset.n != null) { S.names[t.dataset.n] = t.value; save(); }
  if (t.id === 'yr') { who().g = +t.value; $('big').textContent = t.value; $('hint').textContent = hint(); save(); }
  if (t.id === 'own') { S.own = t.value; index(); $('ownc').textContent = ownc(); save(); }
});
app.addEventListener('change', e => { if (e.target.id === 'own' || e.target.id === 'yr') render(); });
app.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden && P.st === 'on') yt.pauseVideo(); });

try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.names && d?.pl) S = { ...fresh(), ...d }; } catch (e) {}
index(); render(1);
}
