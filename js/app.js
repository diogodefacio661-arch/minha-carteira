/* Telas e ações do aplicativo */
(function () {
  'use strict';
  const C = window.Calc, D = window.Dados, A = window.Agenda;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = A.plural, brl = C.brl, brl0 = C.brl0;

  /* estado: dados do aparelho + o que está sendo mostrado */
  const E = { aba: 'inicio', sub: 'simular', sim: null, filtroBanco: '', hj: C.hoje(), local: null, valorNovo: null, buscando: false, filtroMercado: 'diaria', soMeus: false, verPromo: false, quantos: 12, importando: null };

  const TRACO = {
    casa: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/>',
    carteira: '<rect x="3" y="6" width="18" height="13.5" rx="3"/><path d="M3 10.2h18M15.5 15h2"/>',
    agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    comparar: '<path d="M7 5v14M3.5 15.5 7 19l3.5-3.5M17 19V5M13.5 8.5 17 5l3.5 3.5"/>',
    mais: '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="14.5" cy="7" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>',
    olho: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    olhoNao: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><path d="M4 4l16 16"/>',
    girar: '<path d="M20 11.5A8 8 0 1 0 17.5 17.5"/><path d="M20.5 5.5v6h-6"/>',
    soma: '<path d="M12 5v14M5 12h14"/>',
    alerta: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.2M12 17v.1"/>',
    relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.1"/>',
    certo: '<path d="M5 12.5 10 17.5 19.5 7"/>',
    cadeado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    baixar: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    lembrete: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15Z"/><path d="M10 21h4"/>'
  };
  const ico = (n, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${TRACO[n]}</svg>`;
  const NIVEL_ICO = { critico: 'alerta', serio: 'alerta', aviso: 'relogio', info: 'info', bom: 'certo' };

  /* ============ Bancos: cor fixa por banco ============ */
  function cor(banco, criar) {
    const k = C.norm(banco), cs = E.cfg.cores;
    if (!(k in cs)) {
      if (!criar) return 0;
      const usadas = new Set(Object.values(cs));
      let n = 1;
      while (n <= 8 && usadas.has(n)) n++;
      cs[k] = n <= 8 ? n : 0;
      salvarCfg({});
    }
    return cs[k];
  }
  function sigla(banco) {
    const s = String(banco).replace(/^banco\s+(d[eo]\s+)?/i, '').trim();
    const num = s.match(/^\d{1,3}/), caps = s.match(/[A-ZÀ-Ü]/g);
    return num ? num[0] : caps && caps.length > 1 ? caps.slice(0, 2).join('') : s.slice(0, 2);
  }
  const selo = (banco, criar) => `<span class="sig c${cor(banco, criar)}" aria-hidden="true">${esc(sigla(banco))}</span>`;
  const meuBanco = b => E.posicoes.some(p => C.mesmaMarca(p.banco, b)) || E.ofertas.some(o => C.mesmaMarca(o.banco, b));

  const salvarCfg = mud => { Object.assign(E.cfg, mud); return D.guardar('cfg', E.cfg); };
  const sit = p => C.situacao(p, E.ctx, E.hj);
  const pos = id => E.posicoes.find(p => p.id === id);
  const taxaTxt = p => C.textoTaxa(p.idx, p.taxa);
  const ofertasOrdenadas = () => E.ofertas.slice().sort((a, b) => (a.disponivel === false) - (b.disponivel === false) || C.anual(b.idx, b.taxa, E.ctx) - C.anual(a.idx, a.taxa, E.ctx));

  /* com os valores escondidos, troca todo R$ da tela */
  const mascarar = html => E.cfg.oculto ? html.replace(/R\$ [\d.]+(?:,\d\d)?/g, 'R$ ••••') : html;

  /* ============ Notas (0 a 10) ============ */
  /* calculadas uma vez por desenho da tela */
  const cands = () => E.cand || (E.cand = C.candidatos(E, E.hj));
  const ntPos = p => { E.notas = E.notas || new Map(); if (!E.notas.has(p.id)) E.notas.set(p.id, C.notasPosicao(p, E, E.hj, cands())); return E.notas.get(p.id); };
  const ntCand = (c, valor) => C.notas({ pct: c.pct, classe: c.classe, liquidez: c.classe === 'diaria' ? 'diaria' : c.mercadoDiario ? 'mercado' : c.carencia ? 'carencia' : 'vencimento',
    dias: c.venc ? C.dias(E.hj, c.venc) : { ate1: 360, '1a3': 720, '3mais': 1440 }[c.classe], garantia: C.garantiaDe(c) }, cands(), valor || 1000);
  const nivelNota = n => n >= 8 ? 'alto' : n >= 5 ? 'medio' : 'baixo';
  /* semRend: o banco só informou a taxa máxima, então não dá para dar nota ao rendimento */
  const chips = (nt, semRend) => nt ? `<span class="notas" title="Notas de 0 a 10">${[['Rend.', nt.rend], ['Seg.', nt.seg], ['Liq.', nt.liq]].map(([r, x], i) => i === 0 && semRend ? '<i class="n">Rend. ?</i>' : `<i class="n ${nivelNota(x.n)}">${r} ${x.n}</i>`).join('')}</span>` : '';
  const SELO = { vermelho: ['critico', 'alerta', 'rende bem abaixo do mercado'], amarelo: ['aviso', 'alerta', 'tem melhor no mercado'], verde: ['bom', 'certo', 'taxa boa'] };
  /* bloco das notas com a explicação de cada uma, para a folha de detalhe */
  function blocoNotas(nt, extra) {
    if (!nt) return '';
    const linha = (rot, x) => `<div><dt>${rot}</dt><dd><b class="n ${nivelNota(x.n)}">${x.n} de 10</b><small>${esc(x.texto)}</small></dd></div>`;
    return `<section class="bloco-notas"><h3>Notas</h3><dl class="fatos">${linha('Rendimento', nt.rend)}${linha('Segurança', nt.seg)}${linha('Liquidez', nt.liq)}</dl>${extra || ''}
      <p class="dica">Rendimento: 90% do CDI ou menos vale 0; o melhor com o mesmo resgate vale 10. Regra fixa do app, não é recomendação.</p></section>`;
  }

  /* ============ Pedaços de tela ============ */
  function linhaPosicao(p) {
    const s = sit(p);
    const prazo = p.vencimento ? (s.campanha ? 'taxa até ' : s.vencida ? 'venceu ' : 'vence ') + C.dataBR(p.vencimento).replace(/20(\d\d)$/, '$1') + ', ' + C.falta(s.diasVenc) : 'sem prazo';
    const nt = ntPos(p);
    return `<li${nt && nt.cor ? ` class="cor-${nt.cor}"` : ''}><button type="button" class="linha" data-a="abrir" data-v="${esc(p.id)}">
      ${selo(p.banco, true)}
      <span class="meio"><b>${esc(p.produto)}</b><small>${taxaTxt(p)}</small></span>
      <span class="fim"><b>${brl(s.valor)}</b><small>líq. ${s.saque.estimado ? '≈ ' : ''}${brl(s.saque.liquido)}</small></span>
      <small class="prazo">${esc(p.banco)} · ${prazo}</small>${etiquetas(p, s)}${chips(nt)}
    </button></li>`;
  }
  /* imposto que sai se sacar hoje */
  function textoImposto(ir, iof) {
    const t = [ir >= 0.005 ? brl(ir) + ' de IR' : '', iof >= 0.005 ? brl(iof) + ' de IOF' : ''].filter(Boolean);
    return t.length ? 'Desconta ' + t.join(' e ') + '.' : 'Hoje não há imposto a descontar.';
  }
  function etiquetas(p, s) {
    const t = [];
    const add = (n, i, x) => t.push(`<span class="tag ${n}">${ico(i)}${x}</span>`);
    const lim = E.cfg.diasAviso || 15;
    if (s.vencida) add('critico', 'alerta', s.campanha ? 'campanha acabou' : 'venceu, resolver');
    else if (s.diasVenc != null && s.diasVenc <= lim) add('serio', 'alerta', (s.campanha ? 'campanha acaba ' : 'vence ') + C.falta(s.diasVenc));
    const c = C.conferirTaxa(p, E.ctx);
    if (c) add('serio', 'alerta', `rende ${C.num(c.sugerida, 1)}%, não ${C.num(c.cadastrada, 1)}%`);
    if (s.perdaTeto >= 5 || (p.teto && s.perdaTeto == null && s.excesso >= Math.max(50, p.teto * 0.01))) add('aviso', 'alerta', 'passou do teto');
    if (s.presa) add('', 'cadeado', 'só no vencimento');
    else if (s.iofPct > 0) add('aviso', 'relogio', 'IOF até ' + C.dataBR(s.iofAte).slice(0, 5));
    if (s.faixa && !s.vencida && !s.presa && s.faixa.emDias <= 30) add('', 'relogio', `IR cai ${C.falta(s.faixa.emDias)}`);
    const nt = ntPos(p);
    if (nt && nt.cor) t.unshift(`<span class="tag ${SELO[nt.cor][0]}">${ico(SELO[nt.cor][1])}${SELO[nt.cor][2]}</span>`);
    return t.length ? `<span class="tags">${t.join('')}</span>` : '';
  }
  function linhaEvento(e) {
    const d = e.data, cls = e.dias < 0 ? 'atrasada' : e.dias <= (E.cfg.diasAviso || 15) ? 'perto' : '';
    const nota = C.notaData(d);
    const dia = `<span class="dia"><b>${+d.slice(8, 10)}</b><small>${C.mesAno(d)}</small></span>`;
    if (e.tipo === 'lembrete') {
      return `<li><button type="button" class="linha ${cls}" data-a="lembrete" data-v="${esc(e.lembrete.id)}">${dia}
        <span class="meio"><b>${esc(e.texto)}</b><small>lembrete · ${C.falta(e.dias)}</small></span><span class="fim">${ico('lembrete')}</span></button></li>`;
    }
    if (e.tipo === 'copom') {
      return `<li><button type="button" class="linha" data-a="copom">${dia}
        <span class="meio"><b>${esc(e.texto)}</b><small>Selic hoje ${C.pct(E.ind.selic)}${A.esperado(E, e) ? ' · ' + A.esperado(E, e) : ''}</small></span><span class="fim">${ico('info')}</span></button></li>`;
    }
    /* valores do dia do vencimento: bruto e líquido (sem IR e IOF), um em destaque conforme a escolha */
    const liq = E.cfg.verLiquido, quase = e.estimado ? '≈ ' : '';
    return `<li><button type="button" class="linha ${cls}" data-a="evento" data-v="${esc(e.itens.map(x => x.p.id).join(','))}">${dia}
      <span class="meio"><b>${esc(e.banco)}</b><small>${esc(e.produto)} · ${esc(e.taxa)}${e.tipo === 'campanha' ? ' · fim da campanha' : ''}</small>${nota ? `<small>${esc(nota)}</small>` : ''}</span>
      <span class="fim"><b>${liq ? quase + brl(e.liquido) : brl(e.bruto)}</b><small>${liq ? 'bruto ' + brl(e.bruto) : 'líq. ' + quase + brl(e.liquido)}</small><small>${C.semana(d)}, ${C.falta(e.dias)}</small></span></button></li>`;
  }
  function listaAlertas(lista) {
    return `<ul class="als">${lista.map(a => `<li class="al ${a.nivel}"><span class="al-ico">${ico(NIVEL_ICO[a.nivel])}</span><div>
      <b>${esc(a.titulo)}</b><p>${esc(a.texto)}</p>
      <div class="bts">${a.acao ? `<button type="button" class="lk" data-a="${a.acao.a}" data-v="${esc(a.acao.v || '')}">${esc(a.acao.t)}</button>` : ''}${a.dispensa ? `<button type="button" class="lk fraco" data-a="dispensar" data-v="${esc(a.id)}">Dispensar</button>` : ''}</div></div></li>`).join('')}</ul>`;
  }

  /* ============ Início ============ */
  function telaInicio() {
    if (!E.posicoes.length) return telaVazia();
    const r = C.resumo(E.posicoes, E.ctx, E.hj);
    r.bancos.forEach(b => cor(b.banco, true));
    const bancos = r.bancos.slice().sort((a, b) => (cor(a.banco) || 99) - (cor(b.banco) || 99));
    const al = A.alertas(E, E.hj);
    const evs = A.eventos(E, E.hj).filter(e => e.dias >= 0);
    const prox = evs.find(e => e.tipo !== 'lembrete');
    const graves = al.filter(a => a.nivel !== 'info'), infos = al.filter(a => a.nivel === 'info');
    const mostra = E.todosAvisos ? graves : graves.slice(0, 6);
    const perto = prox && prox.dias <= E.cfg.diasAviso;
    return `
    <section class="painel">
      <div class="par">
        <div><p class="rot">Bruto hoje</p><p class="total">${brl(r.total)}</p>
          <p class="sub">rende <b>${C.pct(r.aa)} ao ano</b> (${C.num(r.cdi, 0)}% do CDI)</p></div>
        <div><p class="rot">Líquido se sacar hoje, ${C.dataBR(E.hj).slice(0, 5)}</p><p class="liq">${brl(r.liquido)}</p>
          <p class="nota-liq">${textoImposto(r.ir, r.iof)}${r.preso >= 1 ? ` ${brl(r.preso)} só saem ${r.presoDatas.length === 1 ? 'em ' + C.dataBR(r.presoDatas[0]) : 'no vencimento'}.` : ''}</p></div>
      </div>
      <dl class="trio">
        <div><dt>por dia útil</dt><dd>${brl(r.dia)}</dd></div>
        <div><dt>por mês</dt><dd>${brl0(r.dia * 21)}</dd></div>
        <div><dt>por ano</dt><dd>${brl0(r.ano)}</dd></div>
      </dl>
      <p class="fonte">Rendimento antes do imposto · CDI ${C.pct(E.ind.cdiAno)}${E.ind.selic ? ' · Selic ' + C.pct(E.ind.selic) : ''} · Banco Central, ${C.dataBR(E.ind.cdiAte).slice(0, 5)}</p>
    </section>
    <div class="duas">
    <section class="cartao">
      <h2>${graves.length ? 'Precisa de atenção' : 'Tudo em dia'}</h2>
      ${prox && !perto ? `<p class="dica">Nada vence nos próximos ${E.cfg.diasAviso} dias. O próximo é ${C.dataBR(prox.data)}, ${C.falta(prox.dias)}.</p>` : ''}
      ${mostra.length ? listaAlertas(mostra) : ''}
      ${mostra.length < graves.length ? `<button type="button" class="lk" data-a="todosAvisos">Mostrar mais ${graves.length - mostra.length}</button>` : ''}
    </section>
    ${cartaoFuturo(r)}
    <section class="cartao">
      <h2>Onde está o dinheiro</h2>
      <p class="dica">${divisao()}</p>
      <div class="faixa" role="img" aria-label="${esc(bancos.map(b => b.banco + ' ' + Math.round(b.fatia * 100) + '%').join(', '))}">${bancos.map(b => `<i class="c${cor(b.banco)}" style="flex:${Math.max(b.fatia, 0.004)}" title="${esc(b.banco)}: ${Math.round(b.fatia * 100)}%"></i>`).join('')}</div>
      <ul class="linhas">${bancos.map(b => `<li><button type="button" class="linha" data-a="verBanco" data-v="${esc(b.banco)}">${selo(b.banco)}
        <span class="meio"><b>${esc(b.banco)}</b><small>${C.num(b.fatia * 100, b.fatia < 0.01 ? 1 : 0)}% · ${C.pct(b.aa)} a.a.</small></span>
        <span class="fim"><b>${brl(b.total)}</b><small>líq. ${brl(b.liquido)}</small></span></button></li>`).join('')}</ul>
    </section>
    ${evs.length ? `<section class="cartao">
      <h2>Próximas datas</h2>
      <ul class="linhas">${evs.slice(0, 5).map(linhaEvento).join('')}</ul>
      <button type="button" class="lk" data-a="ir" data-v="agenda">Ver todas</button>
    </section>` : ''}
    ${infos.length ? `<section class="cartao"><h2>Vale saber</h2>${listaAlertas(infos)}</section>` : ''}
    </div>`;
  }
  /* quanto a carteira terá mais à frente, sem mexer em nada */
  const HORIZONTES = [[91, 'Em 3 meses'], [182, 'Em 6 meses'], [365, 'Em 1 ano'], [730, 'Em 2 anos']];
  function cenarioTexto(ate) {
    const fut = E.ctx.futuro || [];
    if (E.cfg.cenario === 'atual' || !fut.length) return 'CDI parado em ' + C.pct(E.ind.cdiAno) + '.';
    const ali = fut.filter(x => x.data <= ate), sel = ali.length ? ali[ali.length - 1].selic : E.ind.selic;
    return 'CDI pelo Focus do Banco Central: Selic de ' + C.pct(E.ind.selic) + ' hoje' + (sel !== E.ind.selic ? ' para ' + C.pct(sel) + ' em ' + C.mesAno(ate) : ', sem mudar até ' + C.mesAno(ate)) + '.';
  }
  function cartaoFuturo(r) {
    const l = HORIZONTES.map(([n, rot]) => { const ate = C.soma(E.hj, n); return { rot, ate, f: C.projetar(E.posicoes, E.ctx, E.hj, ate) }; });
    const ano = l[2], parado = C.projetar(E.posicoes, E.ctxHoje, E.hj, ano.ate);
    const perde = parado.liquido - ano.f.liquido;
    /* cada ponto a menos no CDI, em reais por ano, antes do IR */
    const ponto = E.posicoes.reduce((s, p) => { const x = sit(p); return p.idx === 'CDI' && !(x.vencida && !x.campanha) ? s + x.valor * x.taxaHoje / 100 / 100 : s; }, 0);
    return `<section class="cartao"><h2>Quanto vai ter</h2>
      <p class="dica">Sem mexer em nada; o que vence fica a ${C.DEPOIS}% do CDI. ${cenarioTexto(ano.ate)} O “+” é o que rende a partir de hoje, já sem imposto.</p>
      <dl class="fatos">${l.map(x => `<div><dt>${x.rot}<small>${C.dataBR(x.ate)}</small></dt><dd><b>${brl(x.f.liquido)}</b><small>líquido, +${brl(x.f.liquido - r.liquido)}</small><small>bruto ${brl(x.f.bruto)}</small></dd></div>`).join('')}</dl>
      ${perde >= 1 ? `<p class="nota">Se a Selic ficasse em ${C.pct(E.ind.selic)}, em 1 ano seriam ${brl(perde)} a mais.</p>` : ''}
      ${ponto >= 10 ? `<p class="dica">No CDI, cada 1 ponto a menos na Selic tira cerca de ${brl0(ponto)} por ano da carteira, antes do IR.</p>` : ''}
    </section>`;
  }
  /* como o dinheiro está dividido: indexador e resgate (só fatos, sem recomendação) */
  function divisao() {
    const t = { CDI: 0, PRE: 0, IPCA: 0 };
    let total = 0, presa = 0;
    for (const p of E.posicoes) { const s = sit(p); t[p.idx] += s.valor; total += s.valor; if (s.presa) presa += s.valor; }
    if (!total) return '';
    const q = v => C.num(v / total * 100, 0) + '%';
    return [t.CDI && q(t.CDI) + ' no CDI', t.PRE && q(t.PRE) + ' prefixado', t.IPCA && q(t.IPCA) + ' na inflação'].filter(Boolean).join(' · ') +
      ' · ' + q(total - presa) + ' sai a qualquer hora' + (presa >= 1 ? ', ' + q(presa) + ' só no vencimento' : '');
  }
  function telaVazia() {
    return `<section class="vazio">
      <h2>Comece trazendo a sua carteira</h2>
      <p class="dica">Tudo fica guardado só neste aparelho.</p>
      ${E.local ? `<button type="button" class="bt" data-a="carregarLocal">Carregar a carteira deste computador</button><p class="dica">${plural(E.local.posicoes.length, 'aplicação', 'aplicações')}, ${brl(E.local.total)}</p>` : ''}
      <button type="button" class="bt ${E.local ? 'neutro' : ''}" data-a="importar">Importar backup</button>
      <button type="button" class="bt neutro" data-a="nova">Cadastrar uma aplicação</button>
    </section>`;
  }

  /* ============ Carteira ============ */
  const ORDENS = [['taxa', 'Rende menos primeiro'], ['nota', 'Tem coisa melhor primeiro'], ['vence', 'Vence primeiro'], ['valor', 'Maior valor'], ['banco', 'Por banco']];
  const PESO_COR = { vermelho: 0, amarelo: 1, verde: 3 };
  function telaCarteira() {
    if (!E.posicoes.length) return telaVazia();
    const bancos = [...new Set(E.posicoes.map(p => p.banco))].sort((a, b) => (cor(a, true) || 99) - (cor(b, true) || 99));
    if (E.filtroBanco && !bancos.includes(E.filtroBanco)) E.filtroBanco = '';
    const itens = E.posicoes.filter(p => !E.filtroBanco || p.banco === E.filtroBanco).map(p => {
      const s = sit(p), c = C.conferirTaxa(p, E.ctx);
      /* ordena pela taxa de verdade; trocado (menos de R$ 10) vai para o fim */
      return { p, s, o: s.valor < 10 ? 999 : c ? C.anual('CDI', c.medida, E.ctx) : s.aa };
    });
    const v = x => x.p.vencimento || '9999';
    const ord = { taxa: (a, b) => Math.abs(a.o - b.o) > 0.02 ? a.o - b.o : v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : b.s.valor - a.s.valor, vence: (a, b) => v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : b.s.valor - a.s.valor, valor: (a, b) => b.s.valor - a.s.valor };
    /* o que tem coisa melhor primeiro, pelo tanto que daria trocar */
    const peso = x => { const n = ntPos(x.p); return n && n.cor ? PESO_COR[n.cor] : 2; };
    ord.nota = (a, b) => peso(a) - peso(b) || ((ntPos(b.p) || {}).ganho || 0) - ((ntPos(a.p) || {}).ganho || 0) || ord.taxa(a, b);
    const total = itens.reduce((x, y) => x + y.s.valor, 0), liquido = itens.reduce((x, y) => x + y.s.saque.liquido, 0);
    let corpo;
    if (E.cfg.ordem === 'banco') {
      corpo = bancos.filter(b => !E.filtroBanco || b === E.filtroBanco).map(b => {
        const l = itens.filter(x => x.p.banco === b).sort(ord.vence);
        return `<p class="grupo">${esc(b)}<span>${brl(l.reduce((x, y) => x + y.s.valor, 0))} · líq. ${brl(l.reduce((x, y) => x + y.s.saque.liquido, 0))}</span></p><ul class="linhas">${l.map(x => linhaPosicao(x.p)).join('')}</ul>`;
      }).join('');
    } else corpo = `<ul class="linhas">${itens.sort(ord[E.cfg.ordem] || ord.taxa).map(x => linhaPosicao(x.p)).join('')}</ul>`;
    return `
    <div class="cab estreita"><h2>Carteira</h2><button type="button" class="bt" data-a="nova">${ico('soma', 'p')}Adicionar</button></div>
    <div class="fichas estreita" role="group" aria-label="Filtrar por banco">
      <button type="button" class="ficha" data-a="filtrarBanco" data-v="" aria-pressed="${!E.filtroBanco}">Todos</button>
      ${bancos.map(b => `<button type="button" class="ficha" data-a="filtrarBanco" data-v="${esc(b)}" aria-pressed="${E.filtroBanco === b}">${esc(b)}</button>`).join('')}
    </div>
    <div class="ordenar estreita"><span>${plural(itens.length, 'aplicação', 'aplicações')}<br>bruto ${brl(total)}<br>líquido ${brl(liquido)}</span>
      <label class="so-leitor" for="ordem">Ordem</label><select id="ordem" data-m="ordem">${ORDENS.map(o => `<option value="${o[0]}"${E.cfg.ordem === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    <section class="cartao estreita">${corpo}</section>
    <div class="bts estreita"><button type="button" class="bt sec" data-a="saldos">Atualizar saldos pelo app do banco</button></div>
    <p class="rodape estreita">${LEGENDA} Verde: taxa boa. Amarelo: tem melhor no mercado. Vermelho: rende bem abaixo do mercado. As cores já contam o IR e o IOF de sair hoje. Toque numa aplicação para ver a explicação.</p>`;
  }
  const LEGENDA = 'Rend., Seg. e Liq.: notas de 0 a 10 para rendimento (contra o melhor com o mesmo resgate), segurança (garantia) e liquidez. Não é recomendação de investimento.';

  /* ============ Agenda ============ */
  /* carteira inteira no fim de cada mês: quanto teria líquido e quanto rendeu no mês */
  function cartaoMeses() {
    if (!E.posicoes.length) return '';
    const n = E.mesesVer || 36, r = C.resumo(E.posicoes, E.ctx, E.hj), l = [];
    let antes = r.liquido;
    for (let i = 0; l.length < n; i++) {
      const f = C.fimDoMes(E.hj, i);
      if (f <= E.hj) continue;
      const p = C.projetar(E.posicoes, E.ctx, E.hj, f);
      l.push({ f, b: p.bruto, l: p.liquido, ganho: p.liquido - antes });
      antes = p.liquido;
    }
    const max = Math.max(1, ...l.map(x => Math.abs(x.ganho))), ult = l[l.length - 1];
    if (!(r.liquido >= 1)) return '';
    const aa = (Math.pow(ult.l / r.liquido, 365 / C.dias(E.hj, ult.f)) - 1) * 100;
    return `<section class="cartao estreita"><h2>Carteira no fim de cada mês</h2>
      <p class="dica">Líquido, sem IR e IOF, se sacasse tudo no último dia do mês sem mexer em nada antes. O que vence fica a ${C.DEPOIS}% do CDI. ${cenarioTexto(ult.f)} A barra é o quanto rendeu no mês.</p>
      <div class="barras">${l.map(x => `<div class="mes"><span>${C.mesAno(x.f)}</span><span><i style="width:${Math.max(0.8, Math.abs(x.ganho) / max * 100).toFixed(1)}%"${x.ganho < 0 ? ' class="neg"' : ''}></i></span><span><b>${brl0(x.l)}</b><small>${x.ganho < 0 ? '−' : '+'}${brl0(Math.abs(x.ganho))} no mês</small></span></div>`).join('')}
        <div class="tot"><span>${l.length} meses</span><span>rende ${brl0(ult.l - r.liquido)} líquido, ${C.pct(aa)} ao ano</span><span><b>${brl0(ult.l)}</b><small>bruto ${brl0(ult.b)}</small></span></div></div>
      ${n < 60 ? '<button type="button" class="lk" data-a="maisMeses">Mostrar mais 12 meses</button>' : ''}
    </section>`;
  }
  function telaAgenda() {
    const evs = A.eventos(E, E.hj), liq = E.cfg.verLiquido;
    /* por mês: bruto e líquido no dia de cada vencimento */
    const meses = new Map();
    for (const e of evs) if (e.valor > 0 && e.dias >= 0) {
      const k = e.data.slice(0, 7), x = meses.get(k) || { b: 0, l: 0 };
      x.b += e.bruto; x.l += e.liquido; meses.set(k, x);
    }
    const val = x => liq ? x.l : x.b, outro = x => liq ? 'bruto ' + brl0(x.b) : 'líq. ' + brl0(x.l);
    const max = Math.max(1, ...[...meses.values()].map(val));
    const tot = [...meses.values()].reduce((t, x) => ({ b: t.b + x.b, l: t.l + x.l }), { b: 0, l: 0 });
    const r = C.resumo(E.posicoes, E.ctx, E.hj);
    const crit = A.dataCritica(evs, r.total, E.hj);
    let mes = '';
    const linhas = evs.map(e => {
      const m = e.data.slice(0, 7), novo = m !== mes;
      mes = m;
      return (novo ? `${mes && '</ul>'}<h3 class="ret-mes" id="m-${m}">${C.mesLongo(e.data)}</h3><ul class="linhas">` : '') + linhaEvento(e);
    }).join('').replace('</ul>', '') + (evs.length ? '</ul>' : '');
    const semData = E.lembretes.filter(l => !l.data && !l.feito), feitos = E.lembretes.filter(l => l.feito);
    const semPrazo = E.posicoes.filter(p => !p.vencimento).reduce((x, p) => x + sit(p).valor, 0);
    return `
    <div class="cab estreita"><h2>Agenda</h2><button type="button" class="bt sec" data-a="novoLembrete">${ico('soma', 'p')}Lembrete</button></div>
    ${evs.length ? `<div class="bts estreita"><button type="button" class="bt" data-a="calendario">${ico('agenda', 'p')}Pôr no calendário do celular</button></div>` : ''}
    ${meses.size ? `<div class="seg estreita" role="group" aria-label="Valores"><button type="button" data-a="verLiquido" data-v="" aria-pressed="${!liq}">Bruto</button><button type="button" data-a="verLiquido" data-v="1" aria-pressed="${liq}">Líquido</button></div>` : ''}
    ${meses.size ? `<section class="cartao estreita"><h2>Quanto vence em cada mês</h2>
      <p class="dica">Valor no dia do vencimento, ${liq ? 'já sem IR e IOF' : 'antes do imposto'}. ${cenarioTexto(C.soma(E.hj, 365))}</p>
      ${crit ? `<p class="dica">${brl0(crit.valor)} mudam de regra entre ${A.textoDatas(crit.de, crit.ate)}: ${Math.round(crit.fatia * 100)}% da carteira.</p>` : ''}
      <div class="barras">${[...meses].map(([m, x]) => `<a href="#agenda" data-a="irMes" data-v="m-${m}"><span>${C.mesAno(m + '-01')}</span><span><i style="width:${Math.max(0.8, val(x) / max * 100).toFixed(1)}%"></i></span><span><b>${brl0(val(x))}</b><small>${outro(x)}</small></span></a>`).join('')}
        <div class="tot"><span>Total</span><span>do que vence nessas datas</span><span><b>${brl0(val(tot))}</b><small>${outro(tot)}</small></span></div></div>
      <dl class="fatos carteira-toda"><div><dt>Carteira inteira hoje</dt><dd><b>${brl(liq ? r.liquido : r.total)}</b><small>${liq ? 'líquido · bruto ' + brl(r.total) : 'bruto · líquido ' + brl(r.liquido)}</small></dd></div>
        ${semPrazo >= 1 ? `<div><dt>Sem data de vencimento</dt><dd>${brl(semPrazo)}<small>cofrinhos e contas, fora das barras</small></dd></div>` : ''}</dl></section>` : ''}
    ${cartaoMeses()}
    ${semData.length ? `<section class="cartao estreita"><h2>Para decidir</h2><ul class="linhas">${semData.map(l => `<li><button type="button" class="linha" data-a="lembrete" data-v="${esc(l.id)}"><span class="al-ico">${ico('lembrete')}</span><span class="meio"><b>${esc(l.texto)}</b><small>sem data</small></span><span></span></button></li>`).join('')}</ul></section>` : ''}
    <section class="cartao estreita">${evs.length ? linhas : '<p class="dica">Nenhum vencimento nem lembrete cadastrado.</p>'}</section>
    <p class="rodape estreita">${semPrazo > 0 ? brl(semPrazo) + ' estão em aplicações sem prazo. ' : ''}${feitos.length ? `<button type="button" class="lk fraco" data-a="feitos">${plural(feitos.length, 'lembrete feito', 'lembretes feitos')}</button>` : ''}</p>`;
  }

  /* ============ Comparar ============ */
  const SUBS = [['simular', 'Simular'], ['novo', 'Aplicar'], ['trocar', 'Trocar'], ['mercado', 'Mercado'], ['opcoes', 'Taxas']];
  const PRAZOS = [[30, '1 mês'], [62, '2 meses'], [90, '3 meses'], [180, '6 meses'], [365, '1 ano'], [730, '2 anos']];
  const seletorPrazo = rot => `<label class="campo"><span>${rot}</span><select data-m="prazo">${PRAZOS.map(p => `<option value="${p[0]}"${E.cfg.prazo === p[0] ? ' selected' : ''}>${p[1]}</option>`).join('')}</select></label>`;
  const RESSALVA = '<p class="rodape estreita">São contas com as taxas cadastradas, não recomendação de investimento. Confirme a taxa no app do banco antes de mover.</p>';
  function telaComparar() {
    const corpo = { simular: subSimular, novo: subNovo, trocar: subTrocar, mercado: subMercado, opcoes: subOpcoes }[E.sub] || subSimular;
    return `<div class="cab estreita"><h2>Comparar</h2></div>
    <div class="seg estreita" role="group" aria-label="O que comparar">${SUBS.map(s => `<button type="button" data-a="comparar" data-v="${s[0]}" aria-pressed="${E.sub === s[0]}">${s[1]}</button>`).join('')}</div>
    ${corpo()}`;
  }
  /* ============ Simular: quanto um depósito vira no vencimento ============ */
  const LIQ_SIM = [['vencimento', 'Só no vencimento'], ['diaria', 'A qualquer hora'], ['mercado', 'Vende antes pelo preço do dia (Tesouro)'], ['carencia', 'A qualquer hora depois da carência']];
  const PRAZOS_SIM = [[91, '3 meses'], [182, '6 meses'], [365, '1 ano'], [730, '2 anos'], [1095, '3 anos']];
  const selSim = (k, val, ops) => `<select data-s="${k}">${ops.map(x => `<option value="${esc(x[0])}"${String(x[0]) === String(val) ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select>`;
  function estadoSim() {
    if (!E.sim) E.sim = { valor: E.valorNovo || 1000, base: '', idx: 'CDI', taxa: 100, venc: C.soma(E.hj, 365), ir: 'tabela', liq: 'vencimento', garantia: 'fgc' };
    return E.sim;
  }
  function lerSim(el) {
    const s = estadoSim(), k = el.dataset.s;
    if (k === 'valor') { const v = C.lerNumero(el.value); s.valor = v >= 0 ? v : null; return; }
    if (k === 'taxa' || k === 'idx') {
      s[k] = k === 'taxa' ? C.lerTaxa(el.value) : el.value;
      Object.assign(s, { base: '', regra: null, teto: null, nomeBase: '' });
      const b = $('[data-s="base"]'); if (b) b.value = '';
      return;
    }
    s[k] = el.value;
  }
  /* preenche a simulação com uma taxa salva, um título do Tesouro ou uma oferta do mercado */
  function aplicarBase(v) {
    const s = estadoSim(), tipo = v.slice(0, 1), id = v.slice(2);
    Object.assign(s, { base: v, regra: null, teto: null, nomeBase: '' });
    if (tipo === 'o') {
      const o = E.ofertas.find(x => x.id === id);
      if (!o) return;
      Object.assign(s, { idx: o.idx, taxa: o.taxa, ir: o.letra ? 'letra' : o.isento ? 'isento' : 'tabela', liq: o.liquidez, garantia: C.garantiaDe(o).tipo || 'fgc', regra: C.regraOferta(o), teto: o.teto, nomeBase: o.banco + ' · ' + o.produto });
      if (o.prazoDias) s.venc = C.soma(E.hj, o.prazoDias);
    } else if (tipo === 't') {
      const t = ((E.mercado.tesouro || {}).titulos || []).find(x => x.nome === id);
      if (!t) return;
      Object.assign(s, taxaTesouro(t), { ir: 'tabela', liq: t.idx === 'SELIC' ? 'diaria' : 'mercado', garantia: 'tesouro', nomeBase: t.nome + ', já sem a custódia' });
      if (t.idx !== 'SELIC') s.venc = t.venc;
    } else if (tipo === 'm') {
      const o = E.mercado.ofertas.find(x => x.id === id);
      if (!o) return;
      Object.assign(s, { idx: o.idx, taxa: C.taxaReal(o), ir: o.tipo[0] === 'L' ? 'letra' : 'tabela', liq: o.resgate === 'diaria' ? 'diaria' : o.resgate === 'carencia' ? 'carencia' : 'vencimento', garantia: 'fgc', nomeBase: o.banco + ' · ' + o.tipo + (o.tipica != null ? ' (taxa típica, Open Finance)' : ' (Open Finance)') });
      if (o.resgate !== 'diaria') s.venc = C.soma(E.hj, { ate1: 360, '1a3': 720, '3mais': 1440 }[o.prazo] || 365);
    }
  }
  function subSimular() {
    const s = estadoSim();
    const grupo = (rot, l) => l.length ? `<optgroup label="${esc(rot)}">${l.map(x => `<option value="${esc(x[0])}"${s.base === x[0] ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</optgroup>` : '';
    const suas = E.ofertas.filter(o => o.disponivel !== false).map(o => ['o:' + o.id, o.banco + ' · ' + o.produto + ' · ' + taxaTxt(o)]);
    const td = ((E.mercado.tesouro || {}).titulos || []).filter(t => !t.juros).map(t => ['t:' + t.nome, t.nome + ' · ' + textoTitulo(t)]);
    /* do mercado, as que mais rendem em qualquer banco (aqui é para explorar), avisando onde você não tem conta */
    const merc = E.mercado.ofertas.filter(o => !o.promo && !C.soMaxima(o)).map(o => C.candMercado(o, E.ctx, E.hj)).sort((a, b) => b.pct - a.pct).slice(0, 20)
      .map(c => ['m:' + c.id, c.nome + (meuBanco(c.banco) ? '' : ' (sem conta)')]);
    return `<section class="cartao estreita"><form class="form" data-f="nada">
        <label class="campo largo grande"><span>Quanto você vai depositar? (R$)</span><input data-s="valor" inputmode="decimal" autocomplete="off" placeholder="1.000,00" value="${s.valor ? C.fix(s.valor, 2) : ''}"></label>
        <label class="campo largo"><span>Usar uma taxa (ou digite abaixo)</span><select data-s="base"><option value="">Digitar a taxa</option>${grupo('Suas taxas', suas)}${grupo('Tesouro Direto', td)}${grupo('Mercado, as que mais rendem', merc)}</select></label>
        <label class="campo"><span>Rende</span>${selSim('idx', s.idx, IDX)}</label>
        <label class="campo"><span>Taxa</span><input data-s="taxa" inputmode="decimal" autocomplete="off" placeholder="110" value="${s.taxa > 0 ? C.num(s.taxa, 3) : ''}"></label>
        <label class="campo largo"><span>Vencimento</span><input type="date" data-s="venc" value="${esc(s.venc || '')}"></label>
        <div class="fichas largo" role="group" aria-label="Prazo">${PRAZOS_SIM.map(p => `<button type="button" class="ficha" data-a="simPrazo" data-v="${p[0]}" aria-pressed="${s.venc === C.soma(E.hj, p[0])}">${p[1]}</button>`).join('')}</div>
        <label class="campo largo"><span>Imposto de renda</span>${selSim('ir', s.ir, IRS_OFERTA)}</label>
        <label class="campo"><span>Resgate</span>${selSim('liq', s.liq, LIQ_SIM)}</label>
        <label class="campo"><span>Garantia</span>${selSim('garantia', s.garantia, GARANTIAS.filter(x => x[0]))}</label>
      </form></section>
      <div id="res-sim" class="estreita">${resultadoSim()}</div>${RESSALVA}`;
  }
  function resultadoSim() {
    const s = estadoSim(), v = s.valor, ate = s.venc;
    const aviso = t => `<section class="cartao"><p class="dica">${t}</p></section>`;
    if (!(v >= 1)) return aviso('Digite quanto vai depositar.');
    if (!(s.taxa > 0)) return aviso('Digite a taxa, ou escolha uma acima.');
    if (!C.dataValida(ate) || ate <= E.hj) return aviso('Escolha um vencimento depois de hoje.');
    const d = C.dias(E.hj, ate);
    const ir = s.ir === 'letra' ? C.irOferta({ letra: true }, E.hj) : { isento: s.ir === 'isento', fixo: null };
    const sim = C.simular(Object.assign({ valor: v, regra: s.regra || { idx: s.idx, taxa: s.taxa }, de: E.hj, ate }, ir), E.ctx);
    const im = C.impostos(sim.bruto - v, d, ir.isento, ir.fixo);
    const ganho = sim.liquido - v, aaLiq = (Math.pow(sim.liquido / v, 365 / d) - 1) * 100;
    const classe = s.liq === 'diaria' ? 'diaria' : C.classeDias(d);
    const pct = C.pctComparavel(C.anual(s.idx, s.taxa, E.ctxHoje), ir, E.ctxHoje, classe);
    const nt = C.notas({ pct, classe, liquidez: s.liq, dias: d, garantia: { tipo: s.garantia, estimada: false } }, cands(), v);
    /* as mesmas contas, no mesmo prazo, com outras opções */
    const comp = [], ref = (nome, regra, irx) => comp.push({ nome, liq: C.simular(Object.assign({ valor: v, regra, de: E.hj, ate }, irx || {}), E.ctx).liquido });
    ref('CDB 100% do CDI', { idx: 'CDI', taxa: 100 });
    const ts = ((E.mercado.tesouro || {}).titulos || []).find(t => t.idx === 'SELIC');
    if (ts) ref(ts.nome + ' (sai a qualquer hora)', taxaTesouro(ts));
    if (nt.melhor && nt.melhor.pct > pct + 0.5) ref('Melhor com o mesmo resgate: ' + nt.melhor.nome, nt.melhor.regra, nt.melhor.ir);
    const textoIR = ir.isento ? (s.ir === 'letra' ? 'isenta: aplicada até 31/12/2026' : 'isento') : ir.fixo ? '5% do rendimento (LCI e LCA de 2027 em diante)' : C.num(C.aliqIR(d)) + '% do rendimento, por ficar ' + d + ' dias';
    return `<section class="cartao"><h2>${brl(v)} até ${C.dataBR(ate)}</h2>
      <p class="dica">${plural(d, 'dia', 'dias')}${s.nomeBase ? ' · ' + esc(s.nomeBase) : ''}. ${cenarioTexto(ate)}</p>
      <div class="duo"><div><p class="dica">Bruto no vencimento</p><p class="grandao">${brl(sim.bruto)}</p></div><div><p class="dica">Líquido, sem IR e IOF</p><p class="grandao">${brl(sim.liquido)}</p></div></div>
      ${chips(nt)}
      <dl class="fatos">
        <div><dt>Rende</dt><dd><b>+${brl(ganho)}</b><small>${C.pct(ganho / v * 100)} no período · ${C.pct(aaLiq)} ao ano, líquido</small></dd></div>
        <div><dt>Imposto de renda</dt><dd>${im.ir >= 0.005 ? '−' + brl(im.ir) : 'nada'}<small>${textoIR}</small></dd></div>
        ${im.iof >= 0.005 ? `<div><dt>IOF</dt><dd>−${brl(im.iof)}<small>resgate antes de 30 dias</small></dd></div>` : ''}
        <div><dt>Equivale a</dt><dd>${C.num(pct, 0)}% do CDI<small>num CDB com o mesmo resgate, pelo CDI de hoje</small></dd></div>
      </dl>
      ${s.teto && v > s.teto ? `<p class="nota">Essa taxa vale até ${brl0(s.teto)}; acima disso o banco pode pagar menos.</p>` : ''}
      ${s.liq === 'mercado' ? '<p class="nota">A taxa só é garantida até o vencimento; vender antes sai pelo preço do dia, que pode dar ganho ou perda.</p>' : ''}
      <h3 class="sub">No mesmo prazo</h3>
      <ul class="linhas">${comp.map(x => `<li><div class="linha"><span></span><span class="meio"><b>${esc(x.nome)}</b></span><span class="fim"><b>${brl(x.liq)}</b><small>${x.liq >= sim.liquido ? brl(x.liq - sim.liquido) + ' a mais' : brl(sim.liquido - x.liq) + ' a menos'}</small></span></div></li>`).join('')}</ul>
      ${blocoNotas(nt)}
    </section>`;
  }

  function subNovo() {
    return `<section class="cartao estreita"><form class="form" data-f="nada">
        <label class="campo largo grande"><span>Quanto você tem para aplicar? (R$)</span><input id="valor-novo" inputmode="decimal" autocomplete="off" placeholder="1.000,00" value="${E.valorNovo ? C.fix(E.valorNovo, 2) : ''}"></label>
        <div class="largo">${seletorPrazo('Vou precisar dele em')}</div></form></section>
      <div id="res-novo" class="estreita">${resultadoNovo()}</div>${RESSALVA}`;
  }
  function resultadoNovo() {
    const v = E.valorNovo || 1000, ate = C.soma(E.hj, E.cfg.prazo);
    if (!E.ofertas.length) return `<section class="cartao"><p class="dica">Cadastre em <b>Taxas</b> as opções que você tem nos bancos, ou traga da aba <b>Mercado</b>.</p></section>`;
    const l = C.ranquear(v, ate, E, E.hj);
    const bons = l.filter(x => !x.impede), fora = l.filter(x => x.impede);
    const div = C.repartir(v, ate, E, E.hj);
    const linha = x => `<li><button type="button" class="linha ${x.impede ? 'apagada' : ''}" data-a="${x.impede ? 'oferta' : 'registrar'}" data-v="${esc(x.o.id)}" data-q="${x.cabe}">${selo(x.o.banco)}
      <span class="meio"><b>${esc(x.o.produto)}</b><small>${esc(x.o.banco)} · ${taxaTxt(x.o)}${x.impede ? ' · ' + x.impede : x.venc && x.o.liquidez === 'vencimento' ? ' · preso até ' + C.dataBR(x.venc) : ' · resgate a qualquer hora'}</small>${!x.impede && x.cabe < v ? `<small>cabem ${brl(x.cabe)} (teto)</small>` : ''}</span>
      <span class="fim">${x.impede ? '' : `<b class="mais-val">+${brl(x.ganho)}</b><small>${C.pct(x.rende)} líquido</small>`}</span></button></li>`;
    return `<section class="cartao"><h2>${brl(v)} até ${C.dataBR(ate)}</h2>
      <p class="dica">Quanto sobra já sem IR e IOF.${E.valorNovo ? '' : ' Exemplo com R$ 1.000,00.'}</p>
      ${bons.length ? `<ul class="linhas">${bons.map(linha).join('')}</ul>` : '<p class="dica">Nenhuma das suas opções serve para esse prazo e valor.</p>'}
      ${div.partes.length > 1 ? `<p class="nota">Repartindo pelos tetos: ${div.partes.map(x => `<b>${brl(x.valor)}</b> em ${esc(x.o.banco)} ${esc(x.o.produto)}`).join(' + ')} rende <b>${brl(div.ganho)}</b>.</p>` : ''}
      ${fora.length ? `<details><summary>${plural(fora.length, 'opção fora', 'opções fora')} desta conta</summary><ul class="linhas">${fora.map(linha).join('')}</ul></details>` : ''}
    </section>`;
  }
  function subTrocar() {
    const ate = C.soma(E.hj, E.cfg.prazo);
    const t = C.trocas(E, ate, E.hj);
    const presas = t.presas.reduce((x, y) => x + y.s.valor, 0);
    const destinos = [...new Set(t.lista.map(x => x.o))];
    const item = x => `<li><button type="button" class="linha" data-a="abrir" data-v="${esc(x.p.id)}">${selo(x.p.banco)}
      <span class="meio"><b>${brl(x.s.valor)}</b><small>${esc(x.p.banco)} · ${taxaTxt(x.p)}${x.p.vencimento ? ', ' + (x.s.campanha ? 'até ' : 'vence ') + C.dataBR(x.p.vencimento).slice(0, 5) : ''}</small></span>
      <span class="fim"><b class="mais-val">+${brl(x.ganho)}</b><small>${x.custo == null ? 'fora o imposto' : 'imposto ' + brl(x.custo)}</small></span></button></li>`;
    return `<section class="cartao estreita"><form class="form" data-f="nada"><div class="largo">${seletorPrazo('Comparar daqui a')}</div></form></section>
    <section class="cartao estreita">
      ${t.lista.length ? `<h2>Trocar tudo daria ${brl(t.total)} a mais</h2><p class="dica">Até ${C.dataBR(ate)}, já pagando IR e IOF de sair hoje. Depois do prazo de cada opção, a conta supõe ${C.DEPOIS}% do CDI.</p>
      ${destinos.map(o => { const l = t.lista.filter(x => x.o === o); return `<p class="grupo">Para ${esc(o.banco)}, ${taxaTxt(o)}<span>+${brl(l.reduce((x, y) => x + y.ganho, 0))}</span></p>
      <p class="dica">${esc(o.produto)}${l[0].venc && o.liquidez === 'vencimento' ? ', preso até ' + C.dataBR(l[0].venc) : ', resgate a qualquer hora'}</p>
      <ul class="linhas">${l.map(item).join('')}</ul>`; }).join('')}`
        : `<h2>Nenhuma troca compensa hoje</h2><p class="dica">Nenhuma das suas opções com vaga rende mais, já descontado o imposto de sair.</p>`}
      ${t.presas.length ? `<p class="nota">${brl(presas)} em ${plural(t.presas.length, 'aplicação que só sai', 'aplicações que só saem')} no vencimento ficaram fora da conta.</p>` : ''}
    </section>${RESSALVA}`;
  }
  const FILTROS = [['diaria', 'Resgate diário'], ['ate1', 'Até 1 ano'], ['1a3', '1 a 3 anos'], ['3mais', 'Mais de 3 anos'], ['tesouro', 'Tesouro Direto']];
  const fichasMercado = () => `<div class="fichas estreita" role="group" aria-label="Prazo">${FILTROS.map(f => `<button type="button" class="ficha" data-a="filtroMercado" data-v="${f[0]}" aria-pressed="${E.filtroMercado === f[0]}">${f[1]}</button>`).join('')}</div>`;
  const textoLetra = () => C.letraIsenta(E.hj) ? ' sem IR (aplicando até 31/12/2026)' : ' IR de 5%';
  function subMercado() {
    if (E.filtroMercado === 'tesouro') return subTesouro();
    const m = E.mercado;
    let l = m.ofertas.filter(o => E.filtroMercado === 'diaria' ? o.resgate === 'diaria' : o.resgate !== 'diaria' && o.prazo === E.filtroMercado);
    const promo = l.filter(o => o.promo).length;
    if (!E.verPromo) l = l.filter(o => !o.promo);
    if (E.soMeus) l = l.filter(o => meuBanco(o.banco));
    /* quem só informou a máxima vai para o fim: não dá para saber quanto é comum conseguir */
    l = l.map(o => ({ o, aa: A.aaMercado(o, E.ctx, E.hj) })).sort((a, b) => C.soMaxima(a.o) - C.soMaxima(b.o) || b.aa - a.aa);
    const ok = m.fontes.filter(f => f.ok && f.qtd).length;
    return `
    ${fichasMercado()}
    <section class="cartao estreita">
      <h2>O que os bancos estão pagando</h2>
      <p class="dica">${m.geradoEm ? `Dados oficiais do Open Finance, de ${plural(ok, 'banco', 'bancos')}, lidos em ${C.dataBR(m.geradoEm.slice(0, 10))}.` : 'Ainda sem dados do mercado: toque em atualizar, no alto.'} <b>Típica</b> é a taxa do meio do que os clientes conseguiram de fato, segundo o próprio banco. “Até” é só a máxima: o banco não informou quanto é comum.</p>
      <div class="marcas"><label class="marca"><input type="checkbox" data-m="soMeus"${E.soMeus ? ' checked' : ''}> Só meus bancos</label>${promo ? `<label class="marca"><input type="checkbox" data-m="verPromo"${E.verPromo ? ' checked' : ''}> Mostrar taxas promocionais (${promo})</label>` : ''}</div>
      ${l.length ? `<ul class="linhas">${l.slice(0, E.quantos).map(({ o, aa }) => `<li><button type="button" class="linha" data-a="doMercado" data-v="${esc(o.id)}">${selo(o.banco)}
        <span class="meio"><b>${esc(o.banco)} · ${C.textoOferta(o)}</b>${o.tipica != null ? `<small>taxa típica; a máxima é ${C.textoTaxa(o.idx, o.taxa)}</small>` : ''}<small>${o.tipo}${o.tipo[0] === 'L' ? textoLetra() : ''}${o.emissor ? ' · ' + esc(o.emissor) : ''}${o.aplicMin ? ' · mín. ' + brl0(o.aplicMin) : ''}${o.em && m.geradoEm && o.em < m.geradoEm.slice(0, 10) ? ' · visto em ' + C.dataBR(o.em).slice(0, 5) : ''}${o.resgate === 'carencia' ? ' · resgate após carência' : ''}${o.promo ? ' · promoção' : ''}</small></span>
        <span class="fim"><b>${C.soMaxima(o) ? 'até ' : ''}${C.num(C.emCDI(aa, E.ctx), 0)}%</b><small>do CDI</small></span>${chips(ntCand(C.candMercado(o, E.ctx, E.hj), o.aplicMin), C.soMaxima(o))}</button></li>`).join('')}</ul>
        ${l.length > E.quantos ? `<button type="button" class="lk" data-a="maisMercado">Mostrar mais (${l.length - E.quantos})</button>` : ''}`
        : '<p class="dica">Nada neste filtro.</p>'}
    </section>
    <p class="rodape estreita">À direita, tudo na mesma régua: % do CDI antes do imposto; LCI e LCA já ajustadas pelo IR menor (isentas se aplicadas até 31/12/2026, 5% de 2027 em diante, Lei 15.588/2026). Toque numa linha para guardar em Taxas. ${LEGENDA}</p>`;
  }

  /* ============ Tesouro Direto ============ */
  const CUSTODIA = C.CUSTODIA;
  const textoTitulo = t => t.idx === 'SELIC' ? 'Selic ' + (t.taxa < 0 ? '− ' : '+ ') + C.num(Math.abs(t.taxa), 2) + '%' : C.textoTaxa(t.idx, t.taxa);
  const taxaTesouro = t => C.taxaTesouro(t, E.ctxHoje);
  function subTesouro() {
    const td = E.mercado.tesouro;
    const linha = t => {
      const x = taxaTesouro(t), aa = C.anual(x.idx, x.taxa, E.ctxHoje);
      /* prefixado e IPCA+: contra o CDI que o Focus espera até o vencimento */
      const medio = t.idx === 'SELIC' ? null : C.cdiMedio(E.ctx, E.hj, t.venc);
      const contra = medio ? (Math.pow(1 + aa / 100, 1 / 252) - 1) / (Math.pow(1 + medio / 100, 1 / 252) - 1) * 100 : null;
      return `<li><button type="button" class="linha" data-a="doTesouro" data-v="${esc(t.nome)}">${selo('Tesouro Direto', true)}
        <span class="meio"><b>${esc(t.nome)}</b><small>${textoTitulo(t)} · vence ${C.dataBR(t.venc)}${t.juros ? ' · paga juros a cada 6 meses' : ''}</small>${contra ? `<small>Se o CDI seguir ${E.cfg.cenario === 'atual' ? 'parado' : 'o Focus'} até lá: ${C.num(contra, 0)}% do CDI</small>` : ''}</span>
        <span class="fim"><b>${C.num(C.emCDI(aa, E.ctxHoje), 0)}%</b><small>do CDI</small></span>${chips(ntCand(C.candTesouro(t, E.ctx, E.hj)))}</button></li>`;
    };
    return `${fichasMercado()}
    <section class="cartao estreita"><h2>Tesouro Direto</h2>
      ${td && td.titulos && td.titulos.length ? `<p class="dica">Taxas de compra de ${C.dataBR(td.data)} (Tesouro Transparente), já sem a custódia da B3 (${C.fix(CUSTODIA, 2)}% ao ano; no Tesouro Selic, só sobre o que passa de R$ 10 mil). IR e IOF iguais aos do CDB; a garantia é do governo, não do FGC. No IPCA+, a conta supõe a inflação dos últimos 12 meses (${C.pct(E.ind.ipca12 == null ? 4.5 : E.ind.ipca12)}).</p>
      <ul class="linhas">${td.titulos.map(linha).join('')}</ul>` : '<p class="dica">Ainda sem as taxas do Tesouro: toque em atualizar, no alto.</p>'}
    </section>
    <p class="rodape estreita">À direita, a mesma régua da lista dos bancos: % do CDI de hoje, antes do imposto. Prefixado e IPCA+ só garantem a taxa até o vencimento: vender antes sai pelo preço do dia, que pode dar ganho ou perda. Confira no site do Tesouro Direto se o título está à venda. ${LEGENDA}</p>`;
  }
  function subOpcoes() {
    const l = ofertasOrdenadas();
    return `<section class="cartao estreita"><div class="cab"><h2 style="font-size:17px">Taxas ao seu alcance</h2><button type="button" class="bt sec" data-a="novaOferta">${ico('soma', 'p')}Taxa</button></div>
      <p class="dica">São as que entram nas contas de Aplicar e Trocar.</p>
      ${l.length ? `<ul class="linhas">${l.map(o => {
        const livre = C.vaga(o, E.posicoes, E.ctx, E.hj), morta = o.disponivel === false;
        const det = [taxaTxt(o), o.teto ? 'teto ' + brl0(o.teto) + (livre < 1 ? ' (cheio)' : livre < o.teto ? ' (cabem ' + brl0(livre) + ')' : '') : '', o.prazoDias ? o.prazoDias + ' dias' : '', o.fim ? 'até ' + C.dataBR(o.fim) : ''].filter(Boolean).join(' · ');
        return `<li><button type="button" class="linha ${morta ? 'apagada' : ''}" data-a="oferta" data-v="${esc(o.id)}">${selo(o.banco)}<span class="meio"><b>${esc(o.produto)}</b><small>${esc(o.banco)} · ${det}</small>${morta ? '<small>fora das contas</small>' : ''}</span><span class="fim"><b>${C.pct(C.anual(o.idx, o.taxa, E.ctx))}</b><small>ao ano</small></span></button></li>`;
      }).join('')}</ul>` : '<p class="dica">Nenhuma taxa cadastrada.</p>'}</section>`;
  }

  /* ============ Mais ============ */
  function telaMais() {
    const m = E.mercado, fora = m.fontes.filter(f => !f.ok || !f.qtd);
    const quando = E.ind.lidoEm ? new Date(E.ind.lidoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca';
    return `<div class="cab estreita"><h2>Mais</h2></div>
    <section class="cartao estreita"><h2>Backup</h2><ul class="ajustes">
      <li><p class="dica">Os dados só existem neste aparelho. ${E.cfg.ultimoBackup ? 'Último backup em ' + C.dataBR(E.cfg.ultimoBackup) + '.' : 'Ainda sem backup.'}${E.protegido === false ? ' O navegador pode apagá-los se faltar espaço.' : ''}</p>
        <div class="bts"><button type="button" class="bt" data-a="exportar">${ico('baixar', 'p')}Salvar</button>${podeCompartilhar() ? '<button type="button" class="bt sec" data-a="compartilhar">Enviar</button>' : ''}<button type="button" class="bt neutro" data-a="importar">Importar</button></div></li></ul></section>
    <section class="cartao estreita"><h2>Avisos</h2><ul class="ajustes">
      <li><div class="fila"><label for="dias">Avisar quantos dias antes</label><select id="dias" data-m="diasAviso">${[7, 10, 15, 20, 30].map(n => `<option${E.cfg.diasAviso === n ? ' selected' : ''}>${n}</option>`).join('')}</select></div></li>
      <li><div class="fila"><div>Vencimentos no calendário<p class="dica">O calendário avisa mesmo com o app fechado.</p></div><button type="button" class="bt sec" data-a="calendario">Gerar</button></div></li>
      <li><div class="fila"><label for="avisar">Notificações neste aparelho<span class="dica" style="display:block">${E.cfg.avisar ? (E.fundo ? 'O sistema confere sozinho cerca de uma vez por dia.' : 'Este navegador só confere quando o app é aberto. Use também o calendário.') : 'Desligadas.'}</span></label><input type="checkbox" class="chave" id="avisar" data-m="avisar"${E.cfg.avisar ? ' checked' : ''}></div></li></ul></section>
    <section class="cartao estreita"><h2>Taxas</h2><ul class="ajustes">
      <li><dl class="fatos">
        <div><dt>CDI</dt><dd>${C.pct(E.ind.cdiAno)} ao ano<small>${C.fix(E.ind.cdiDia, 6)}% por dia útil, em ${C.dataBR(E.ind.cdiAte)}</small></dd></div>
        <div><dt>Selic</dt><dd>${E.ind.selic ? C.pct(E.ind.selic) : '?'}${proxCopom() ? `<small>Copom ${C.dataBR(proxCopom().data)}${A.esperado(E, proxCopom()) ? ': ' + A.esperado(E, proxCopom()) : ''}</small>` : ''}</dd></div>
        <div><dt>IPCA em 12 meses</dt><dd>${E.ind.ipca12 != null ? C.pct(E.ind.ipca12) : '?'}</dd></div>
        <div><dt>Lido em</dt><dd>${quando}<small>Banco Central</small></dd></div>
        <div><dt>Mercado</dt><dd>${m.ofertas.length ? plural(m.ofertas.length, 'taxa', 'taxas') : 'sem dados'}<small>${m.geradoEm ? 'Open Finance, ' + C.dataBR(m.geradoEm.slice(0, 10)) : ''}</small></dd></div></dl>
        ${fora.length ? `<details><summary>${plural(fora.length, 'banco sem taxa', 'bancos sem taxa')} hoje</summary><p class="dica">${esc(fora.map(f => f.banco + (f.ok ? ' (publicou a lista sem taxas)' : ' (não respondeu)')).join(', '))}</p></details>` : ''}
        <div class="bts"><button type="button" class="bt sec" data-a="atualizar">${ico('girar', 'p')}Atualizar agora</button><button type="button" class="bt neutro" data-a="copom">Selic e Copom</button></div></li>
      <li><div class="fila"><label for="cenario">Projeções e comparações<span class="dica" style="display:block">${E.cfg.cenario === 'atual' ? 'Supõem o CDI de hoje até o fim.' : 'O CDI segue a Selic esperada pelo mercado (Boletim Focus).'}</span></label>
        <select id="cenario" data-m="cenario"><option value="focus"${E.cfg.cenario !== 'atual' ? ' selected' : ''}>Focus</option><option value="atual"${E.cfg.cenario === 'atual' ? ' selected' : ''}>CDI parado</option></select></div></li>
      <li><div class="fila"><label for="comparar-com">“Tem coisa melhor” compara com<span class="dica" style="display:block">${E.cfg.compararCom === 'todos' ? 'Todos os bancos do Open Finance, inclusive onde você não tem conta.' : 'Só os bancos onde você já tem dinheiro ou taxa salva, e o Tesouro.'}</span></label>
        <select id="comparar-com" data-m="compararCom"><option value="meus"${E.cfg.compararCom !== 'todos' ? ' selected' : ''}>Meus bancos</option><option value="todos"${E.cfg.compararCom === 'todos' ? ' selected' : ''}>Todos</option></select></div></li>
      ${(E.cfg.bancosFora || []).length ? `<li><p class="dica">Fora das comparações:</p><div class="bts">${E.cfg.bancosFora.map(b => `<button type="button" class="bt neutro" data-a="voltarBanco" data-v="${esc(b)}">${esc(b)} ✕</button>`).join('')}</div></li>` : ''}</ul></section>
    <section class="cartao estreita"><h2>Sobre</h2><ul class="ajustes">
      <li><p class="dica">As contas usam o CDI de cada dia útil, o IR regressivo (22,5% a 15%), os 5% das LCI e LCA de 2027 em diante (Lei 15.588/2026) e o IOF dos primeiros 30 dias. Daqui para a frente, o CDI segue a Selic esperada pelo Focus, ou fica parado, se você escolher acima. O app só mostra e compara: quem move o dinheiro é você, no banco. Não é recomendação de investimento.</p></li>
      <li><div class="bts"><button type="button" class="bt perigo" data-a="apagarTudo">Apagar tudo deste aparelho</button></div></li></ul></section>`;
  }

  /* ============ Selic e Copom ============ */
  const proxCopom = () => A.reunioes(E).find(r => r.data >= E.hj && !r.estimada);
  function folhaCopom() {
    const l = A.reunioes(E).filter(r => r.data >= E.hj), m = E.mercado.copom;
    let antes = E.ind.selic;
    const linhas = l.map(r => {
      const d = r.selic > 0 && antes > 0 ? r.selic - antes : null;
      if (r.selic > 0) antes = r.selic;
      return `<div><dt>${C.dataBR(r.data)}${r.estimada ? '<small>data estimada</small>' : ''}</dt><dd>${r.selic > 0 ? C.pct(r.selic) : '—'}<small>${d == null ? '' : Math.abs(d) < 0.01 ? 'mantém' : (d < 0 ? 'corta ' : 'sobe ') + C.num(Math.abs(d), 2) + ' ponto'}</small></dd></div>`;
    }).join('');
    folha('Selic e Copom', `<p class="dica">A Selic está em <b>${C.pct(E.ind.selic)}</b> e o CDI em ${C.pct(E.ind.cdiAno)}. O Copom decide a Selic oito vezes por ano; o resultado sai à noite e o CDI muda no dia útil seguinte.</p>
      ${l.length ? `<dl class="fatos">${linhas}</dl>` : '<p class="dica">Sem o calendário: toque em atualizar, com internet.</p>'}
      <p class="nota">Selic esperada pelo mercado: mediana do Boletim Focus${m && m.focusEm ? ' de ' + C.dataBR(m.focusEm) : ''}. É previsão, não promessa. ${E.cfg.cenario === 'atual' ? 'As projeções do app estão usando o CDI de hoje, parado (troque em Mais).' : 'As projeções e comparações do app seguem esse caminho.'}</p>
      <p class="dica">Quando a Selic mudar, o app avisa na tela inicial${E.cfg.avisar ? ' e por notificação' : '; ligue as notificações em Mais para saber com o app fechado'}. No calendário do celular, as reuniões entram pelo botão da Agenda.</p>`);
  }

  /* ============ Desenho e navegação ============ */
  const ABAS = { inicio: ['Início', 'casa', telaInicio], carteira: ['Carteira', 'carteira', telaCarteira], agenda: ['Agenda', 'agenda', telaAgenda], comparar: ['Comparar', 'comparar', telaComparar], mais: ['Mais', 'mais', telaMais] };
  function desenhar(manter) {
    E.hj = C.hoje();
    E.cand = null; E.notas = null;
    const y = window.scrollY;
    $('#tela').innerHTML = mascarar(ABAS[E.aba][2]());
    const urgente = E.posicoes.length && A.alertas(E, E.hj).some(a => a.nivel === 'critico' || a.nivel === 'serio');
    $('#abas').innerHTML = Object.keys(ABAS).map(k => `<a href="#${k}"${k === E.aba ? ' aria-current="page"' : ''}>${ico(ABAS[k][1])}<span>${ABAS[k][0]}</span>${k === 'inicio' && urgente ? '<i class="ponto" title="precisa de atenção"></i>' : ''}</a>`).join('');
    $('#bt-olho').innerHTML = ico(E.cfg.oculto ? 'olhoNao' : 'olho');
    $('#bt-olho').setAttribute('aria-label', E.cfg.oculto ? 'Mostrar valores' : 'Esconder valores');
    $('#bt-atualizar').innerHTML = ico('girar');
    $('#bt-atualizar').classList.toggle('girando', E.buscando);
    window.scrollTo(0, manter ? y : 0);
    if (navigator.setAppBadge) (urgente ? navigator.setAppBadge() : navigator.clearAppBadge()).catch(() => {});
  }
  function rota() {
    const [a, b] = location.hash.slice(1).split('/');
    E.aba = ABAS[a] ? a : 'inicio';
    if (E.aba === 'comparar' && SUBS.some(s => s[0] === b)) E.sub = b;
    desenhar();
    if (E.aba === 'comparar' && E.sub === 'mercado' && E.mercado.ofertas.length) salvarCfg({ vistas: E.mercado.ofertas.map(o => o.id) });
  }
  const irPara = h => { if (location.hash === '#' + h) rota(); else location.hash = h; };
  async function recarregar() {
    Object.assign(E, await D.tudo());
    desenhar(true);
  }

  /* recado no pé da tela */
  let relogioRecado = null;
  function recado(texto, acao) {
    const r = $('#recado');
    r.innerHTML = `<span>${esc(texto)}</span>${acao ? `<button type="button">${esc(acao.t)}</button>` : ''}`;
    const some = () => { r.classList.remove('on'); if (r.hidePopover && r.matches(':popover-open')) r.hidePopover(); };
    some();
    r.classList.add('on');
    if (r.showPopover) r.showPopover();
    if (acao) $('button', r).onclick = () => { some(); acao.f(); };
    clearTimeout(relogioRecado);
    relogioRecado = setTimeout(some, acao ? 9000 : 4500);
  }
  /* faz a mudança e oferece desfazer */
  async function comDesfazer(msg, fn) {
    const foto = JSON.parse(JSON.stringify({ posicoes: E.posicoes, ofertas: E.ofertas, lembretes: E.lembretes }));
    await fn();
    await fecharFolha();
    await recarregar();
    recado(msg, { t: 'Desfazer', f: async () => { await D.importar(foto, 'trocar', E.cfg); await recarregar(); recado('Desfeito.'); } });
  }

  /* ============ Folha ============ */
  const dlg = $('#folha');
  let voltando = false;            // há um history.back() em andamento
  function folha(titulo, corpo, semMascara) {
    if (voltando) return setTimeout(() => folha(titulo, corpo, semMascara), 60);
    dlg.innerHTML = `<div class="folha-cab"><h2 id="folha-titulo">${esc(titulo)}</h2><button type="button" class="redondo" data-a="fechar" aria-label="Fechar">${ico('x')}</button></div><div class="folha-corpo">${semMascara ? corpo : mascarar(corpo)}</div>`;
    if (!dlg.open) {
      dlg.showModal();
      if (!(history.state && history.state.folha)) history.pushState({ folha: 1 }, '');
    }
    dlg.scrollTop = 0;
    $$('form', dlg).forEach(ajustarForm);
    const f = $('[autofocus]', dlg);
    if (f) { f.focus(); if (f.select) f.select(); } else dlg.focus();
  }
  /* abrir a folha cria um passo no histórico, para o "voltar" do celular fechá-la; aqui esse passo é desfeito */
  function limparFolha() {
    if (dlg.open) return Promise.resolve();
    dlg.innerHTML = '';
    if (voltando || !(history.state && history.state.folha)) return Promise.resolve();
    voltando = true;
    return new Promise(ok => {
      const fim = () => { window.removeEventListener('popstate', fim); clearTimeout(t); voltando = false; ok(); };
      const t = setTimeout(fim, 500);
      window.addEventListener('popstate', fim);
      history.back();
    });
  }
  function fecharFolha() {
    if (dlg.open) dlg.close();
    return limparFolha();
  }
  dlg.addEventListener('close', limparFolha);       // Esc e gesto de voltar
  dlg.addEventListener('click', e => { if (e.target === dlg) fecharFolha(); });
  window.addEventListener('popstate', () => { if (dlg.open) { dlg.close(); limparFolha(); } });

  /* ============ Campos ============ */
  function campo(rot, nome, val, o) {
    o = o || {};
    const at = (o.tipo ? ` type="${o.tipo}"` : '') + (o.num ? ' inputmode="decimal"' : '') + (o.lista ? ` list="${o.lista}"` : '') + (o.ph ? ` placeholder="${esc(o.ph)}"` : '') + (o.foco ? ' autofocus' : '') + (o.max ? ` maxlength="${o.max}"` : '');
    return `<label class="campo${o.largo ? ' largo' : ''}${o.grande ? ' grande' : ''}"><span>${rot}</span><input name="${nome}" value="${esc(val == null ? '' : val)}" autocomplete="off"${at}>${o.dica ? `<small>${o.dica}</small>` : ''}</label>`;
  }
  const seletor = (rot, nome, val, ops, largo) => `<label class="campo${largo ? ' largo' : ''}"><span>${rot}</span><select name="${nome}">${ops.map(x => `<option value="${esc(x[0])}"${String(x[0]) === String(val) ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label>`;
  const din = n => n == null || isNaN(n) ? '' : C.fix(n, 2);
  const tx = n => n == null || isNaN(n) ? '' : C.num(n, 3);
  const IDX = [['CDI', '% do CDI'], ['PRE', '% ao ano (prefixado)'], ['IPCA', 'IPCA + %']];
  const IRS_POSICAO = [['tabela', 'Tabela de 22,5% a 15% (CDB, Tesouro, conta)'], ['isento', 'Isento (LCI e LCA até 31/12/2026, poupança)'], ['fixo', '5% (LCI e LCA de 2027 em diante)']];
  const IRS_OFERTA = [['tabela', 'Tabela de 22,5% a 15% (CDB, Tesouro, conta)'], ['letra', 'LCI, LCA, CRI ou CRA: isenta até 31/12/2026, 5% depois'], ['isento', 'Isento sempre (poupança)']];
  const LETRA = /\b(LCI|LCA|CRI|CRA|LIG)\b/i;
  const GARANTIAS = [['', 'Descobrir pelo nome'], ['fgc', 'FGC (CDB, LCI, LCA, RDB)'], ['tesouro', 'Tesouro Nacional'], ['conta', 'Conta de pagamento (sem FGC)'], ['sem', 'Sem garantia (CRI, CRA, debênture, fundo)']];
  const BANCOS = ['99Pay', 'Banco do Brasil', 'Banco Neon', 'BMG', 'Bradesco', 'BTG Pactual', 'BV', 'C6 Bank', 'Caixa', 'Daycoval', 'Digio', 'Inter', 'Itaú', 'Mercado Pago', 'Nubank', 'PagBank', 'PAN', 'PicPay', 'RecargaPay', 'Rico', 'Santander', 'Sofisa', 'Tesouro Direto', 'Will Bank', 'XP'];
  const listaBancos = () => `<datalist id="bancos">${[...new Set(E.posicoes.map(p => p.banco).concat(E.ofertas.map(o => o.banco), BANCOS))].map(b => `<option value="${esc(b)}">`).join('')}</datalist>`;

  /* liga e desliga campos conforme a escolha */
  function ajustarForm(f) {
    if (f.dataset.f === 'posicao') {
      const prazo = f.tipoVenc.value;
      f.vencimento.disabled = prazo === 'nao';
      f.taxaDepois.disabled = prazo !== 'campanha';
      f.taxaAcima.disabled = !f.teto.value.trim();
    }
    const ano = $('[data-ano]', f);
    if (ano) {
      const t = C.lerTaxa(f.taxa.value);
      ano.textContent = t > 0 ? 'dá ' + C.pct(C.anual(f.idx.value, t, E.ctx)) + ' ao ano' : '';
    }
  }
  function erroForm(f, msg) {
    let p = $('.erro', f);
    if (!p) { p = document.createElement('p'); p.className = 'erro'; p.setAttribute('role', 'alert'); f.append(p); }
    p.textContent = msg;
    p.scrollIntoView({ block: 'nearest' });
  }

  /* ============ Aplicação: ver ============ */
  function folhaPosicao(id) {
    const p = pos(id);
    if (!p) return;
    const s = sit(p), c = C.conferirTaxa(p, E.ctx);
    const l = [];
    const fato = (r, v, m) => l.push(`<div><dt>${r}</dt><dd>${v}${m ? `<small>${m}</small>` : ''}</dd></div>`);
    fato('Taxa', taxaTxt(p), s.vencida && !s.campanha ? 'vencida: parou de render' : C.pct(s.aa) + ' ao ano · ' + brl(s.porDia) + ' por dia útil');
    if (p.vencimento) fato(s.campanha ? 'Taxa vale até' : 'Vencimento', C.dataBR(p.vencimento), C.semana(p.vencimento) + ', ' + C.falta(s.diasVenc) + (C.notaData(p.vencimento) ? ' · ' + C.notaData(p.vencimento) : ''));
    fato('Resgate', s.presa ? 'só no vencimento' : 'a qualquer hora');
    if (p.dataAplicacao) fato('Aplicado em', C.dataBR(p.dataAplicacao), (p.valorAplicado ? brl(p.valorAplicado) + ' · ' : '') + 'há ' + plural(s.diasAplic, 'dia', 'dias'));
    if (s.rendimento != null) {
      fato('Rendeu até hoje', brl(s.rendimento), 'antes do imposto');
      if (p.vencimento && !s.campanha && s.diasVenc > 0) {
        const f = C.simular({ valor: s.valor, base: p.valorAplicado, aplic: p.dataAplicacao, isento: p.isento, fixo: p.irFixo, regra: C.regraDe(p), de: E.hj, ate: p.vencimento }, E.ctx);
        fato('No vencimento', brl(f.liquido), 'líquido; bruto ' + brl(f.bruto) + ' · ' + (E.cfg.cenario === 'atual' || !E.ctx.futuro.length ? 'se o CDI ficar igual' : 'com o CDI do Focus'));
      }
    }
    if (s.faixa && !s.vencida && !s.presa) fato('Próxima faixa de IR', C.num(s.faixa.para) + '% em ' + C.dataBR(s.faixa.data), C.falta(s.faixa.emDias) + (s.faixa.economia > 0.5 ? ' · economiza ' + brl(s.faixa.economia) : ''));
    if (p.teto) fato('Teto da taxa', brl(p.teto), s.excesso >= 0.01 ? 'passou ' + brl(s.excesso) + (p.taxaAcima != null ? ', que rende ' + C.textoTaxa(p.idx, p.taxaAcima) : '') : 'ainda cabem ' + brl(p.teto - s.valor));
    if (p.emissor) fato('Emissor', esc(p.emissor));
    if (p.dataSaldo < E.hj) fato('Saldo informado', brl(p.valor), 'em ' + C.dataBR(p.dataSaldo));
    folha(p.produto, `
      <div><p class="dica">${esc(p.banco)}</p>
        <div class="duo"><div><p class="dica">Bruto hoje</p><p class="grandao">${brl(s.valor)}</p></div>
          <div><p class="dica">Líquido se sacar hoje</p><p class="grandao">${brl(s.saque.liquido)}</p></div></div>
        <p class="dica">${textoImposto(s.saque.ir, s.saque.iof)}${s.presa ? ' Só sai em ' + C.dataBR(p.vencimento) + '.' : ''}</p>${etiquetas(p, s)}</div>
      ${s.saque.estimado && s.valor >= 10 ? `<p class="nota">O líquido é estimado: falta a data ou o valor da aplicação. <button type="button" class="lk" data-a="completar" data-v="${esc(p.id)}">Completar</button></p>` : ''}
      ${c ? `<div class="nota"><b>A taxa não bate.</b> Está anotado ${C.num(c.cadastrada, 1)}% do CDI, mas pelo saldo rende ${C.num(c.medida, 1)}% (${plural(c.dias, 'dia útil', 'dias úteis')}). A ${C.num(c.cadastrada, 1)}% o saldo seria ${brl(c.esperado)}. <button type="button" class="lk" data-a="conferirTaxas">Corrigir</button></div>` : ''}
      ${s.iofPct > 0 && !s.presa ? `<div class="alerta-forte"><b>Resgatar agora paga IOF de ${s.iofPct}% do rendimento.</b><span>Zera em ${C.dataBR(s.iofAte)}.</span></div>` : ''}
      ${caixaMelhor(ntPos(p), s)}
      <dl class="fatos">${l.join('')}</dl>
      ${blocoNotas(ntPos(p))}
      ${p.obs ? `<p class="nota">${esc(p.obs)}</p>` : ''}
      <div class="bts"><button type="button" class="bt" data-a="saldo" data-v="${esc(p.id)}">Atualizar saldo</button><button type="button" class="bt sec" data-a="transferir" data-v="${esc(p.id)}">Resgatar ou transferir</button></div>
      <div class="bts"><button type="button" class="bt neutro" data-a="editar" data-v="${esc(p.id)}">Editar</button><button type="button" class="bt perigo" data-a="excluir" data-v="${esc(p.id)}">Excluir</button></div>`);
  }

  /* aviso colorido quando dá para levar o dinheiro para algo melhor, com o mesmo resgate */
  function caixaMelhor(nt, s) {
    if (!nt || (nt.cor !== 'vermelho' && nt.cor !== 'amarelo')) return '';
    const m = nt.melhor, onde = m.fonte === 'taxas' ? 'trocar' : 'mercado';
    const espera = s && s.faixa && s.faixa.emDias <= 30 && s.faixa.economia >= 1 ? `<span>Se der para esperar até ${C.dataBR(s.faixa.data)}, o IR cai para ${C.num(s.faixa.para)}% e você economiza ${brl(s.faixa.economia)}.</span>` : '';
    return `<div class="caixa-melhor ${nt.cor}"><b>${nt.cor === 'vermelho' ? 'Rende bem abaixo do mercado' : 'Tem melhor no mercado'}</b>
      <span>${esc(m.nome)} rende como ${C.num(m.pct, 0)}% do CDI, contra ${C.num(nt.pct, 0)}% aqui, com o mesmo resgate. Trocar hoje daria <b>+${brl(nt.ganho)}</b> até ${C.dataBR(nt.ate)}, já pagando o IR e o IOF de sair.</span>
      ${espera}<span>${m.fonte === 'mercado' ? (m.precisaConta ? `Precisa ter conta no ${esc(m.banco)}. ` : '') + 'Taxa publicada pelo próprio banco no Open Finance; as condições (prazo, valor, ser cliente novo) só o app do banco confirma.' : m.fonte === 'tesouro' ? 'Taxa do Tesouro Direto de hoje.' : 'Uma das suas taxas salvas.'}</span>
      <div class="bts">${m.fonte === 'mercado' ? `<button type="button" class="bt sec" data-a="doMercado" data-v="${esc(m.id)}">Conferi no banco: salvar</button><button type="button" class="bt neutro" data-a="foraBanco" data-v="${esc(m.banco)}">Não uso esse banco</button>`
        : `<button type="button" class="bt sec" data-a="irDaFolha" data-v="comparar/${onde}">Ver ${onde === 'trocar' ? 'a troca' : 'no mercado'}</button>`}</div></div>`;
  }

  /* ============ Aplicação: cadastrar e editar ============ */
  function formPosicao(p, o) {
    o = o || {};
    const extra = p.dataAplicacao || p.valorAplicado || p.teto || p.isento || p.irFixo || p.obs;
    folha(o.titulo || (p.id ? 'Editar aplicação' : 'Nova aplicação'), `${o.aviso ? `<p class="nota">${o.aviso}</p>` : ''}
      <form class="form" data-f="posicao" data-id="${esc(p.id || '')}" data-oferta="${esc(p.ofertaId || '')}" data-origem="${esc(o.origem ? JSON.stringify(o.origem) : '')}" novalidate>${listaBancos()}
        ${campo('Banco', 'banco', p.banco, { lista: 'bancos', largo: 1, max: 40, foco: !p.id && !p.banco })}
        ${campo('Produto', 'produto', p.produto, { largo: 1, ph: 'CDB, cofrinho, conta…', max: 60 })}
        ${campo('Valor (R$)', 'valor', din(p.valor), { num: 1 })}
        ${campo('Valor visto em', 'dataSaldo', p.dataSaldo || E.hj, { tipo: 'date' })}
        ${seletor('Rende', 'idx', p.idx || 'CDI', IDX)}
        ${campo('Taxa', 'taxa', tx(p.taxa), { num: 1, ph: '107', dica: '<span data-ano></span>', foco: o.focoTaxa })}
        ${seletor('Prazo', 'tipoVenc', p.vencimento ? p.tipoVenc : 'nao', [['nao', 'Sem prazo'], ['vencimento', 'Vence em'], ['campanha', 'Taxa vale até']])}
        ${campo('Data', 'vencimento', p.vencimento, { tipo: 'date' })}
        ${seletor('Resgate', 'liquidez', p.liquidez || 'diaria', [['diaria', 'A qualquer hora'], ['vencimento', 'Só no vencimento']], 1)}
        <details${extra || o.abrir ? ' open' : ''}><summary>Imposto, teto e observação</summary><div class="form">
          ${campo('Aplicado em', 'dataAplicacao', p.dataAplicacao, { tipo: 'date', dica: 'para o IR e o IOF', foco: o.focoData })}
          ${campo('Valor aplicado (R$)', 'valorAplicado', din(p.valorAplicado), { num: 1 })}
          ${campo('Teto da taxa (R$)', 'teto', din(p.teto), { num: 1 })}
          ${campo('Taxa acima do teto', 'taxaAcima', tx(p.taxaAcima), { num: 1 })}
          ${campo('Taxa depois da data', 'taxaDepois', tx(p.taxaDepois), { num: 1, dica: 'se a taxa é de campanha' })}
          ${campo('Emissor', 'emissor', p.emissor, { max: 60 })}
          ${seletor('Imposto de renda', 'ir', p.isento ? 'isento' : p.irFixo ? 'fixo' : 'tabela', IRS_POSICAO, 1)}
          ${seletor('Garantia', 'garantia', p.garantia || '', GARANTIAS, 1)}
          <label class="campo largo"><span>Observação</span><textarea name="obs" rows="2" maxlength="400">${esc(p.obs || '')}</textarea></label>
        </div></details>
        <div class="bts largo"><button class="bt">Salvar</button></div>
      </form>`, true);
  }
  async function salvarPosicao(f) {
    const d = Object.fromEntries(new FormData(f)), velha = pos(f.dataset.id);
    const v = C.lerNumero(d.valor), t = C.lerTaxa(d.taxa);
    if (!d.banco.trim()) return erroForm(f, 'Diga em qual banco está.');
    if (!d.produto.trim()) return erroForm(f, 'Dê um nome ao produto, por exemplo CDB.');
    if (!(v >= 0)) return erroForm(f, 'Confira o valor.');
    if (!(t > 0 && t < 1000)) return erroForm(f, 'Confira a taxa.');
    if (d.tipoVenc !== 'nao' && !C.dataValida(d.vencimento)) return erroForm(f, 'Falta a data do prazo.');
    if (d.tipoVenc === 'nao' && d.liquidez === 'vencimento') return erroForm(f, 'Se só resgata no vencimento, informe a data.');
    if (C.dataValida(d.dataAplicacao) && d.dataAplicacao > E.hj) return erroForm(f, 'A data da aplicação está no futuro.');
    if (d.ir === 'isento' && C.dataValida(d.dataAplicacao) && !C.letraIsenta(d.dataAplicacao) && LETRA.test(d.produto))
      return erroForm(f, 'LCI, LCA, CRI e CRA aplicadas a partir de 01/01/2027 pagam 5% de IR (Lei 15.588/2026). Escolha “5%” em Imposto de renda.');
    let dataSaldo = C.dataValida(d.dataSaldo) && d.dataSaldo <= E.hj ? d.dataSaldo : E.hj;
    const mudouValor = velha && Math.abs(v - velha.valor) > 0.004;
    if (mudouValor && dataSaldo === velha.dataSaldo) dataSaldo = E.hj;
    const nova = D.limparPosicao({
      id: f.dataset.id, banco: d.banco, emissor: d.emissor, produto: d.produto, idx: d.idx, taxa: t, valor: Math.round(v * 100) / 100, dataSaldo,
      valorAplicado: C.lerNumero(d.valorAplicado), dataAplicacao: d.dataAplicacao, vencimento: d.tipoVenc === 'nao' ? null : d.vencimento, tipoVenc: d.tipoVenc,
      liquidez: d.liquidez, teto: C.lerNumero(d.teto), taxaAcima: d.teto ? C.lerTaxa(d.taxaAcima) : null, taxaDepois: C.lerTaxa(d.taxaDepois),
      isento: d.ir === 'isento', irFixo: d.ir === 'fixo' ? C.IR_LETRAS : null, garantia: d.garantia, ofertaId: f.dataset.oferta, obs: d.obs
    });
    if (velha && velha.conferencia && !mudouValor && t === velha.taxa) nova.conferencia = velha.conferencia;
    if (velha && velha.ignorarTaxa && t === velha.taxa) nova.ignorarTaxa = true;
    if (velha && !(nova.valorAplicado > 0)) {
      const est = sit(velha).valor;
      nova.base = novaBase(velha, v, Math.abs(v - est) > Math.max(1, est * 0.02));
    }
    const origem = f.dataset.origem ? JSON.parse(f.dataset.origem) : null;
    await comDesfazer(velha ? 'Aplicação atualizada.' : 'Aplicação cadastrada.', async () => {
      if (origem) await tirar(origem.id, origem.valor);
      await D.salvar('posicoes', nova);
    });
    protegerDados();
  }
  /* custo de quem não tem "valor aplicado": começa no primeiro saldo informado e só muda quando entra ou sai dinheiro */
  function novaBase(p, v, mexeu) {
    const b = p.base || { valor: p.valor, data: p.dataSaldo };
    if (!mexeu) return b;
    const tem = sit(p).valor;
    return { valor: Math.round((v >= tem ? b.valor + (v - tem) : b.valor * v / tem) * 100) / 100, data: b.data };
  }
  /* tira um valor de uma aplicação; se zerar, ela sai da carteira */
  async function tirar(id, valor) {
    const p = pos(id);
    if (!p) return;
    const s = sit(p), resto = Math.round((s.valor - valor) * 100) / 100;
    if (resto < 0.01) return D.apagar('posicoes', id);
    const n = Object.assign({}, p, { valor: resto, dataSaldo: E.hj });
    if (p.valorAplicado) n.valorAplicado = Math.round(p.valorAplicado * resto / s.valor * 100) / 100;
    else n.base = novaBase(p, resto, true);
    delete n.conferencia;
    return D.salvar('posicoes', n);
  }

  /* ============ Saldos ============ */
  function folhaSaldo(id) {
    const p = pos(id), s = sit(p);
    folha('Atualizar saldo', `<p class="dica">${esc(p.banco)} · ${esc(p.produto)}. O app estima <b>${brl(s.valor)}</b> hoje.</p>
      <form class="form" data-f="saldo" data-id="${esc(id)}" novalidate>
        ${campo('Saldo que o banco mostra (R$)', 'valor', din(s.valor), { num: 1, largo: 1, grande: 1, foco: 1 })}
        <fieldset class="largo"><legend>O que mudou?</legend>
          <label class="marca"><input type="radio" name="motivo" value="rendeu" checked> Só rendeu</label>
          <label class="marca"><input type="radio" name="motivo" value="mexi"> Coloquei ou tirei dinheiro</label></fieldset>
        <div class="bts largo"><button class="bt">Salvar</button></div></form>`, true);
  }
  function comSaldo(p, v, mexeu) {
    const s = sit(p), n = Object.assign({}, p, { valor: Math.round(v * 100) / 100, dataSaldo: E.hj });
    if (!p.valorAplicado) n.base = novaBase(p, v, mexeu);
    if (mexeu) {
      delete n.conferencia;
      if (p.valorAplicado) n.valorAplicado = Math.round((v >= s.valor ? p.valorAplicado + (v - s.valor) : p.valorAplicado * v / s.valor) * 100) / 100;
    } else if (C.uteis(p.dataSaldo, E.hj) >= 5) n.conferencia = { valorDe: p.valor, de: p.dataSaldo };
    delete n.ignorarTaxa;
    return n;
  }
  async function salvarSaldo(f) {
    const p = pos(f.dataset.id), v = C.lerNumero(f.valor.value);
    if (!(v >= 0)) return erroForm(f, 'Confira o valor.');
    const n = comSaldo(p, v, f.motivo.value === 'mexi');
    const c = C.conferirTaxa(n, E.ctx);
    await comDesfazer(c ? `Salvo. Atenção: pelo saldo, rende ${C.num(c.sugerida, 1)}% do CDI, não ${C.num(c.cadastrada, 1)}%.` : 'Saldo atualizado.', () => D.salvar('posicoes', n));
  }
  function folhaSaldos() {
    const bancos = [...new Set(E.posicoes.map(p => p.banco))].sort((a, b) => (cor(a) || 99) - (cor(b) || 99));
    folha('Atualizar saldos', `<p class="dica">Mude só o que estiver diferente no app do banco. Serve para quando só rendeu; se entrou ou saiu dinheiro, use “Atualizar saldo” dentro da aplicação.</p>
      <form class="form" data-f="saldos" novalidate>${bancos.map(b => `<h3 class="largo" style="font-size:16px">${esc(b)}</h3>` + E.posicoes.filter(p => p.banco === b).sort((x, y) => (x.vencimento || '9') < (y.vencimento || '9') ? -1 : 1).map(p => campo(esc(p.produto) + (p.vencimento ? ' · ' + C.dataBR(p.vencimento) : ''), 'v_' + esc(p.id), din(sit(p).valor), { num: 1, largo: 1 })).join('')).join('')}
        <div class="bts largo"><button class="bt">Salvar</button></div></form>`, true);
  }
  async function salvarSaldos(f) {
    const muda = [];
    for (const p of E.posicoes) {
      const cx = f.elements['v_' + p.id];
      if (!cx || cx.value === cx.defaultValue) continue;
      const v = C.lerNumero(cx.value);
      if (!(v >= 0)) { cx.focus(); return erroForm(f, 'Confira o valor de ' + p.banco + ' · ' + p.produto + '.'); }
      muda.push(comSaldo(p, v, false));
    }
    if (!muda.length) { fecharFolha(); return recado('Nada mudou.'); }
    await comDesfazer(plural(muda.length, 'saldo atualizado.', 'saldos atualizados.'), async () => { for (const n of muda) await D.salvar('posicoes', n); });
  }

  /* ============ Resgatar ou transferir ============ */
  function folhaTransferir(id) {
    const p = pos(id), s = sit(p);
    const somar = E.posicoes.filter(x => x.id !== id && !(x.vencimento && !C.ehCampanha(x)));
    const ofs = ofertasOrdenadas().filter(o => o.disponivel !== false);
    const trava = s.presa ? `Esta aplicação só resgata no vencimento, ${C.dataBR(p.vencimento)}.` : s.iofPct > 0 ? `Sair agora perde ${s.iofPct}% do rendimento em IOF${s.iof ? ' (' + brl(s.iof) + ')' : ''}. Zera em ${C.dataBR(s.iofAte)}.` : '';
    folha('Resgatar ou transferir', `
      <p class="dica">${esc(p.banco)} · ${esc(p.produto)} · ${brl(s.valor)}. O app só anota: a transferência você faz no banco.</p>
      <form class="form" data-f="transferir" data-id="${esc(id)}" novalidate>
        ${trava ? `<div class="alerta-forte"><b>${trava}</b><label class="marca"><input type="checkbox" name="ciente"> Entendi, anotar mesmo assim</label></div>` : ''}
        ${s.faixa && !s.presa && s.faixa.economia >= 1 && s.faixa.emDias <= 45 ? `<p class="nota">Esperando até ${C.dataBR(s.faixa.data)} (${C.falta(s.faixa.emDias)}) o IR cai para ${C.num(s.faixa.para)}% e sobram ${brl(s.faixa.economia)} a mais.</p>` : ''}
        ${campo('Quanto sai (R$)', 'valor', din(s.valor), { num: 1, largo: 1, grande: 1 })}
        <label class="campo largo"><span>Para onde vai</span><select name="destino">
          <option value="fora">Saiu da carteira (usei ou saquei)</option>
          <option value="nova">Outra aplicação (preencher)</option>
          ${ofs.length ? `<optgroup label="Minhas taxas">${ofs.map(o => `<option value="of:${esc(o.id)}">${esc(o.banco)} · ${esc(o.produto)} · ${taxaTxt(o)}</option>`).join('')}</optgroup>` : ''}
          ${somar.length ? `<optgroup label="Somar a uma que já tenho">${somar.map(x => `<option value="po:${esc(x.id)}">${esc(x.banco)} · ${esc(x.produto)} · ${taxaTxt(x)}</option>`).join('')}</optgroup>` : ''}
        </select></label>
        <p class="nota largo" data-conta></p>
        <div class="bts largo"><button class="bt">Anotar</button></div></form>`, true);
    contaTransferir($('form', dlg));
  }
  function liquidoDe(p, v) {
    const s = sit(p);
    return s.liquido == null ? { liq: v, imp: null } : { liq: v - (s.valor - s.liquido) * Math.min(1, v / s.valor), imp: (s.valor - s.liquido) * Math.min(1, v / s.valor) };
  }
  function contaTransferir(f) {
    const p = pos(f.dataset.id), v = C.lerNumero(f.valor.value), q = liquidoDe(p, v || 0);
    $('[data-conta]', f).textContent = q.imp == null ? 'Sem a data da aplicação, o app não calcula o imposto deste resgate.' : `Imposto: ${brl(q.imp)}. Chega na conta: ${brl(q.liq)}.`;
  }
  async function salvarTransferir(f) {
    const p = pos(f.dataset.id), s = sit(p), v = Math.round(C.lerNumero(f.valor.value) * 100) / 100;
    if (!(v > 0)) return erroForm(f, 'Confira o valor.');
    if (v > s.valor + 0.02) return erroForm(f, 'Nesta aplicação há ' + brl(s.valor) + '.');
    if (f.ciente && !f.ciente.checked) return erroForm(f, 'Marque que entendeu o aviso em vermelho.');
    const liq = Math.round(liquidoDe(p, v).liq * 100) / 100, dest = f.destino.value;
    if (dest === 'nova') return formPosicao({ valor: liq, dataSaldo: E.hj, dataAplicacao: E.hj, valorAplicado: liq }, { titulo: 'Para onde foi', origem: { id: p.id, valor: v }, abrir: 1 });
    if (dest.startsWith('of:')) return formPosicao(daOferta(E.ofertas.find(o => o.id === dest.slice(3)), liq), { titulo: 'Para onde foi', origem: { id: p.id, valor: v }, aviso: 'Confira a taxa e a data com o que o banco mostrou.' });
    await comDesfazer('Anotado.', async () => {
      await tirar(p.id, v);
      if (dest.startsWith('po:')) {
        const d = pos(dest.slice(3));
        const novo = Math.round((sit(d).valor + liq) * 100) / 100;
        const n = Object.assign({}, d, { valor: novo, dataSaldo: E.hj });
        if (d.valorAplicado) n.valorAplicado = Math.round((d.valorAplicado + liq) * 100) / 100;
        else n.base = novaBase(d, novo, true);
        delete n.conferencia;
        await D.salvar('posicoes', n);
      }
    });
  }
  /* rascunho de aplicação a partir de uma taxa cadastrada */
  function daOferta(o, valor) {
    const venc = C.vencOferta(o, E.hj), ir = C.irOferta(o, E.hj);
    return {
      banco: o.banco, produto: o.produto, idx: o.idx, taxa: o.taxa, valor, dataSaldo: E.hj, ofertaId: o.id, teto: o.teto, isento: ir.isento, irFixo: ir.fixo, garantia: o.garantia,
      dataAplicacao: E.hj, valorAplicado: valor, liquidez: o.liquidez, vencimento: venc || o.fim || null, tipoVenc: venc ? 'vencimento' : o.fim ? 'campanha' : 'nao', taxaDepois: o.taxaDepois
    };
  }

  /* ============ Vencida: o que aconteceu ============ */
  function folhaResolver(ids) {
    const l = ids.map(pos).filter(Boolean);
    if (!l.length) return fecharFolha();
    folha('O que aconteceu com o dinheiro?', l.map(p => {
      const s = sit(p);
      return `<section class="cartao"><p><b>${esc(p.banco)} · ${esc(p.produto)}</b></p><p class="dica">${brl(s.valor)} · ${taxaTxt(p)} · ${s.campanha ? (s.vencida ? 'campanha acabou' : 'campanha acaba') : s.vencida ? 'venceu' : 'vence'} em ${C.dataBR(p.vencimento)}</p>
        <div class="bts" style="margin-top:10px">${s.campanha
          ? `<button type="button" class="bt" data-a="taxaNova" data-v="${esc(p.id)}">Ficou, com outra taxa</button>`
          : `<button type="button" class="bt" data-a="reaplicou" data-v="${esc(p.id)}">O banco reaplicou</button>`}
          <button type="button" class="bt sec" data-a="transferir" data-v="${esc(p.id)}">Foi para outro lugar</button></div></section>`;
    }).join(''));
  }

  /* ============ Corrigir taxas ============ */
  function folhaTaxas() {
    const l = E.posicoes.map(p => ({ p, c: C.conferirTaxa(p, E.ctx) })).filter(x => x.c);
    if (!l.length) return fecharFolha();
    folha('Taxa diferente da anotada', `<p class="dica">O app comparou o saldo do banco com o CDI de cada dia. Marque as que devem ser corrigidas.</p>
      <form class="form" data-f="taxas"><ul class="linhas largo">${l.map(({ p, c }) => `<li><label class="linha"><input type="checkbox" name="id" value="${esc(p.id)}" checked style="width:22px;height:22px;accent-color:var(--marca)">
        <span class="meio"><b>${esc(p.produto)}</b><small>${esc(p.banco)} · ${brl(p.valor)} · medido em ${plural(c.dias, 'dia útil', 'dias úteis')}</small></span><span class="fim"><b>${C.num(c.sugerida, 1)}%</b><small>anotado ${C.num(c.cadastrada, 1)}%</small></span></label></li>`).join('')}</ul>
        <div class="bts largo"><button class="bt">Usar a taxa medida</button><button type="button" class="bt neutro" data-a="ignorarTaxas">Manter a anotada</button></div></form>`);
  }
  async function salvarTaxas(f) {
    const ids = new FormData(f).getAll('id');
    await comDesfazer(plural(ids.length, 'taxa corrigida.', 'taxas corrigidas.'), async () => {
      for (const id of ids) { const p = pos(id), c = C.conferirTaxa(p, E.ctx); if (c) await D.salvar('posicoes', Object.assign({}, p, { taxa: c.sugerida })); }
    });
  }

  /* ============ Minhas taxas ============ */
  function formOferta(o) {
    folha(o.id ? 'Editar taxa' : 'Nova taxa', `<form class="form" data-f="oferta" data-id="${esc(o.id || '')}" novalidate>${listaBancos()}
      ${campo('Banco', 'banco', o.banco, { lista: 'bancos', largo: 1, max: 40, foco: !o.banco })}
      ${campo('Produto', 'produto', o.produto, { largo: 1, max: 60 })}
      ${seletor('Rende', 'idx', o.idx || 'CDI', IDX)}
      ${campo('Taxa', 'taxa', tx(o.taxa), { num: 1, dica: '<span data-ano></span>' })}
      ${seletor('Resgate', 'liquidez', o.liquidez || 'diaria', [['diaria', 'A qualquer hora'], ['vencimento', 'Só no vencimento']])}
      ${campo('Prazo em dias', 'prazoDias', o.prazoDias, { num: 1, dica: 'se tiver vencimento' })}
      ${campo('Teto (R$)', 'teto', din(o.teto), { num: 1 })}
      ${campo('Mínimo (R$)', 'minimo', din(o.minimo), { num: 1 })}
      ${campo('A taxa vale até', 'fim', o.fim, { tipo: 'date', dica: 'fim da campanha' })}
      ${campo('Dá para aplicar até', 'abreAte', o.abreAte, { tipo: 'date' })}
      ${seletor('Imposto de renda', 'ir', o.letra ? 'letra' : o.isento ? 'isento' : 'tabela', IRS_OFERTA, 1)}
      ${seletor('Garantia', 'garantia', o.garantia || '', GARANTIAS, 1)}
      <label class="marca largo"><input type="checkbox" name="disponivel"${o.disponivel === false ? '' : ' checked'}> Posso usar hoje (entra nas contas)</label>
      <label class="campo largo"><span>Observação</span><textarea name="obs" rows="2" maxlength="400">${esc(o.obs || '')}</textarea></label>
      <p class="dica largo">${o.verificadaEm ? 'Conferida em ' + C.dataBR(o.verificadaEm) + '. ' : ''}Ao salvar, vale como conferida hoje.</p>
      <div class="bts largo"><button class="bt">Salvar</button>${o.id ? `<button type="button" class="bt perigo" data-a="excluirOferta" data-v="${esc(o.id)}">Excluir</button>` : ''}</div></form>`, true);
  }
  async function salvarOferta(f) {
    const d = Object.fromEntries(new FormData(f)), t = C.lerTaxa(d.taxa);
    if (!d.banco.trim() || !d.produto.trim()) return erroForm(f, 'Preencha banco e produto.');
    if (!(t > 0 && t < 1000)) return erroForm(f, 'Confira a taxa.');
    const prazo = Math.round(C.lerNumero(d.prazoDias));
    const o = D.limparOferta({ id: f.dataset.id, banco: d.banco, produto: d.produto, idx: d.idx, taxa: t, teto: C.lerNumero(d.teto), minimo: C.lerNumero(d.minimo), prazoDias: prazo > 0 ? prazo : null, fim: d.fim, abreAte: d.abreAte, liquidez: d.liquidez, letra: d.ir === 'letra', isento: d.ir === 'isento', garantia: d.garantia, disponivel: d.disponivel === 'on', obs: d.obs, verificadaEm: E.hj });
    if (o.liquidez === 'vencimento' && !o.prazoDias) return erroForm(f, 'Se só resgata no vencimento, informe o prazo em dias.');
    await comDesfazer('Taxa salva.', () => D.salvar('ofertas', o));
  }

  /* ============ Lembretes ============ */
  function formLembrete(l) {
    folha(l.id ? 'Lembrete' : 'Novo lembrete', `<form class="form" data-f="lembrete" data-id="${esc(l.id || '')}" novalidate>
      <label class="campo largo"><span>O que lembrar</span><textarea name="texto" rows="3" maxlength="200"${l.id ? '' : ' autofocus'}>${esc(l.texto || '')}</textarea></label>
      ${campo('Até quando', 'data', l.data, { tipo: 'date', largo: 1, dica: 'deixe em branco se não tem data' })}
      <div class="bts largo"><button class="bt">Salvar</button>${l.id ? `<button type="button" class="bt sec" data-a="feito" data-v="${esc(l.id)}">${l.feito ? 'Reabrir' : 'Feito'}</button><button type="button" class="bt perigo" data-a="excluirLembrete" data-v="${esc(l.id)}">Excluir</button>` : ''}</div></form>`, true);
  }
  async function salvarLembrete(f) {
    const texto = f.texto.value.trim();
    if (!texto) return erroForm(f, 'Escreva o lembrete.');
    const velho = E.lembretes.find(l => l.id === f.dataset.id) || {};
    await comDesfazer('Lembrete salvo.', () => D.salvar('lembretes', D.limparLembrete(Object.assign({}, velho, { texto, data: f.data.value }))));
  }

  /* ============ Backup e calendário ============ */
  function baixar(nome, texto, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nome;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const textoBackup = () => JSON.stringify(D.montarBackup(E), null, 1);
  const arquivoTxt = () => new File([textoBackup()], 'carteira-backup-' + E.hj + '.txt', { type: 'text/plain' });
  function podeCompartilhar() { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['a'], 'a.txt', { type: 'text/plain' })] })); } catch (e) { return false; } }
  async function exportar() {
    baixar('carteira-backup-' + E.hj + '.json', textoBackup(), 'application/json');
    await salvarCfg({ ultimoBackup: E.hj });
    desenhar(true);
    recado('Backup salvo na pasta de downloads.');
  }
  async function compartilhar() {
    try {
      await navigator.share({ files: [arquivoTxt()], title: 'Backup da carteira' });
      await salvarCfg({ ultimoBackup: E.hj });
      desenhar(true);
    } catch (e) { if (e.name !== 'AbortError') recado('Não deu para enviar. Use Salvar.'); }
  }
  function folhaImportar() {
    folha('Importar backup', `<form class="form" data-f="importar" novalidate>
      <label class="campo largo"><span>Arquivo do backup</span><input type="file" name="arq" accept=".json,.txt,application/json,text/plain"></label>
      <details class="largo"><summary>Ou colar o texto</summary><label class="campo"><span class="so-leitor">Texto do backup</span><textarea name="texto" rows="5" spellcheck="false"></textarea></label></details>
      <div class="bts largo"><button class="bt">Continuar</button></div></form>`, true);
  }
  async function lerImportar(f) {
    const arq = f.arq.files[0];
    const t = arq ? await arq.text() : f.texto.value;
    if (!t.trim()) return erroForm(f, 'Escolha o arquivo ou cole o texto.');
    let d;
    try { d = D.lerBackup(t); } catch (e) { return erroForm(f, e.message); }
    confirmarImportar(d);
  }
  function confirmarImportar(d) {
    E.importando = d;
    const tem = E.posicoes.length;
    folha('Conferir antes de importar', `<div><p class="grandao">${brl(d.total)}</p><p class="dica">${[plural(d.posicoes.length, 'aplicação', 'aplicações'), plural(d.ofertas.length, 'taxa', 'taxas'), plural(d.lembretes.length, 'lembrete', 'lembretes')].join(' · ')}</p></div>
      ${d.ruins ? `<p class="nota">${plural(d.ruins, 'item incompleto será ignorado', 'itens incompletos serão ignorados')}.</p>` : ''}
      ${tem ? `<p class="nota">Aqui já há ${plural(tem, 'aplicação', 'aplicações')} (${brl(C.resumo(E.posicoes, E.ctx, E.hj).total)}).</p>` : ''}
      <div class="bts"><button type="button" class="bt" data-a="importarJa" data-v="trocar">${tem ? 'Substituir tudo' : 'Importar'}</button>${tem ? '<button type="button" class="bt sec" data-a="importarJa" data-v="juntar">Juntar ao que já tem</button>' : ''}</div>`);
  }
  async function importarJa(modo) {
    const d = E.importando;
    if (!d) return;
    E.importando = null;
    const cfg = Object.assign({}, E.cfg, d.cfg, { ultimoBackup: E.hj });
    cfg.cores = Object.assign({}, E.cfg.cores, d.cfg.cores);
    const fazer = () => D.importar(d, modo, cfg);
    if (E.posicoes.length) await comDesfazer('Importado.', fazer);
    else { await fazer(); await fecharFolha(); await recarregar(); recado(plural(d.posicoes.length, 'aplicação importada.', 'aplicações importadas.')); }
    irPara('inicio');
    protegerDados();
  }
  function folhaCalendario() {
    const n = new Set(A.eventos(E, E.hj).filter(e => e.dias >= 0).map(e => e.data)).size;
    folha('Pôr no calendário', `<p class="dica">Gera um arquivo com ${plural(n, 'data', 'datas')}. Abra-o no celular com o app Calendário (ou importe em calendar.google.com).</p>
      <form class="form" data-f="ics">
        <label class="marca largo"><input type="checkbox" name="antes"${E.cfg.icsAntes ? ' checked' : ''}> Avisar também ${E.cfg.diasAviso} dias antes</label>
        <label class="marca largo"><input type="checkbox" name="valores"${E.cfg.icsValores ? ' checked' : ''}> Escrever os valores em reais (bruto e líquido no dia)</label>
        <label class="marca largo"><input type="checkbox" name="copom"${E.cfg.icsCopom ? ' checked' : ''}> Incluir as reuniões do Copom (avisa às 19h, quando sai a Selic)</label>
        <p class="nota largo">Sem os valores, o calendário mostra só o banco e o produto. Desmarque se ele sincroniza com a nuvem e você prefere não expor.</p>
        <div class="bts largo"><button class="bt">Gerar arquivo</button></div></form>`, true);
  }
  async function salvarIcs(f) {
    const op = { antes: f.antes.checked, valores: f.valores.checked, copom: f.copom.checked };
    await salvarCfg({ icsAntes: op.antes, icsValores: op.valores, icsCopom: op.copom });
    const r = A.ics(E, E.hj, op);
    if (!r.qtd) return erroForm(f, 'Não há datas futuras.');
    baixar('vencimentos-' + E.hj + '.ics', r.texto, 'text/calendar');
    fecharFolha();
    recado(plural(r.qtd, 'evento gerado.', 'eventos gerados.') + ' Abra o arquivo no calendário.');
  }

  /* ============ Atualização das taxas ============ */
  async function atualizar(pedido) {
    if (E.buscando) return;
    E.buscando = true;
    $('#bt-atualizar').classList.add('girando');
    let r = null;
    try { r = await D.atualizarTaxas(); } catch (e) { /* tratado abaixo */ }
    E.buscando = false;
    await recarregar();
    if (r && r.cdiMudou) notificarSePreciso();
    if (r && r.mercado && E.cfg.vistas == null) await salvarCfg({ vistas: E.mercado.ofertas.map(o => o.id) });
    if (pedido) recado(!r || (!r.bancoCentral && !r.mercado) ? 'Sem conexão: seguem as últimas taxas.' : r.bancoCentral ? 'Taxas atualizadas. CDI ' + C.pct(E.ind.cdiAno) + '.' : 'O Banco Central não respondeu; tente mais tarde.');
  }
  async function atualizarSeVelho() {
    const u = await D.kv('ultimaBusca');
    if (!u || Date.now() - u.em > (u.ok ? 3 * 3600e3 : 10 * 60e3)) atualizar();
  }

  /* ============ Notificações, armazenamento ============ */
  async function verFundo() {
    E.fundo = false;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'periodicSync' in reg) E.fundo = (await reg.periodicSync.getTags()).includes('vencimentos');
    } catch (e) { /* sem suporte */ }
  }
  async function ligarAvisos(quer) {
    if (!quer) {
      await salvarCfg({ avisar: false });
      try { const reg = await navigator.serviceWorker.getRegistration(); await reg.periodicSync.unregister('vencimentos'); } catch (e) { /* sem suporte */ }
      await verFundo();
      desenhar(true);
      return recado('Notificações desligadas.');
    }
    if (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted') { desenhar(true); return recado('O aparelho não permitiu notificações. Use o calendário.'); }
    try { const reg = await navigator.serviceWorker.ready; await reg.periodicSync.register('vencimentos', { minInterval: 12 * 3600e3 }); } catch (e) { /* só no Chrome, com o app instalado */ }
    await verFundo();
    await salvarCfg({ avisar: true });
    desenhar(true);
    recado(E.fundo ? 'Notificações ligadas.' : 'Ligadas, mas aqui só funcionam ao abrir o app. Use também o calendário.');
  }
  async function notificarSePreciso() {
    if (!E.cfg.avisar || !('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    const l = A.notificacoes(E, E.hj), av = Object.assign({}, E.cfg.avisados);
    for (const n of l.slice(0, 5)) { await reg.showNotification(n.titulo, { body: n.corpo, tag: n.tag, icon: 'icones/icone-192.png', lang: 'pt-BR' }); av[n.chave] = E.hj; }
    if (l.length) await salvarCfg({ avisados: av });
  }
  async function protegerDados() {
    try { if (navigator.storage && navigator.storage.persist) E.protegido = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch (e) { /* sem suporte */ }
  }

  /* ============ Ações dos botões ============ */
  const acoes = {
    ir: v => irPara(v),
    irMes: v => { const e = document.getElementById(v); if (e) e.scrollIntoView({ behavior: 'smooth' }); },
    fechar: () => fecharFolha(),
    abrir: v => folhaPosicao(v),
    evento: v => { const ids = v.split(','); if (ids.length === 1 && pos(ids[0])) { const s = sit(pos(ids[0])); return s.vencida || s.diasVenc === 0 ? folhaResolver(ids) : folhaPosicao(ids[0]); } if (ids.some(i => pos(i) && sit(pos(i)).diasVenc <= 0)) return folhaResolver(ids); folha('Vencem juntas', `<ul class="linhas">${ids.map(pos).filter(Boolean).map(linhaPosicao).join('')}</ul>`); },
    resolver: v => folhaResolver(v.split(',')),
    reaplicou: v => { const p = pos(v), s = sit(p), val = Math.round((s.liquido == null ? s.valor : s.liquido) * 100) / 100; formPosicao(Object.assign({}, p, { valor: val, dataSaldo: E.hj, dataAplicacao: p.vencimento <= E.hj ? p.vencimento : E.hj, valorAplicado: val, vencimento: null, liquidez: 'diaria', taxa: null, ofertaId: null }), { titulo: 'Como ficou a reaplicação?', aviso: `Antes rendia <b>${taxaTxt(p)}</b>. Veja no banco a taxa e a data novas.${s.liquido == null ? '' : ' O valor já está sem o imposto estimado.'}`, focoTaxa: 1 }); },
    taxaNova: v => { const p = pos(v); formPosicao(Object.assign({}, p, { valor: Math.round(sit(p).valor * 100) / 100, dataSaldo: E.hj, vencimento: null, taxa: p.taxaDepois, taxaDepois: null, teto: null, taxaAcima: null, ofertaId: null }), { titulo: 'Qual é a taxa agora?', aviso: `Na campanha rendia <b>${taxaTxt(p)}</b>. Veja no banco quanto rende agora.`, focoTaxa: 1 }); },
    nova: () => formPosicao({}),
    editar: v => formPosicao(pos(v)),
    completar: v => formPosicao(pos(v), { abrir: 1, focoData: 1, aviso: 'Preencha <b>Aplicado em</b> e <b>Valor aplicado</b>. Se foram vários depósitos, use a data do último e a soma deles.' }),
    semData: () => folha('Falta a data da aplicação', `<p class="dica">Com a data e o valor aplicado, o app calcula o IR e o IOF certos. Toque em cada uma para completar.</p><ul class="linhas">${E.posicoes.filter(p => { const s = sit(p); return s.saque.estimado && s.valor >= 10; }).map(p => `<li><button type="button" class="linha" data-a="completar" data-v="${esc(p.id)}">${selo(p.banco)}<span class="meio"><b>${esc(p.produto)}</b><small>${esc(p.banco)}</small></span><span class="fim"><b>${brl(sit(p).valor)}</b></span></button></li>`).join('')}</ul>`),
    excluir: v => { const p = pos(v); comDesfazer(p.banco + ' · ' + p.produto + ' excluída.', () => D.apagar('posicoes', v)); },
    saldo: v => folhaSaldo(v),
    saldos: () => folhaSaldos(),
    transferir: v => folhaTransferir(v),
    conferirTaxas: () => folhaTaxas(),
    ignorarTaxas: async () => { const l = E.posicoes.filter(p => C.conferirTaxa(p, E.ctx)); await comDesfazer('Mantida a taxa anotada.', async () => { for (const p of l) await D.salvar('posicoes', Object.assign({}, p, { ignorarTaxa: true })); }); },
    verBanco: v => { E.filtroBanco = v; irPara('carteira'); },
    filtrarBanco: v => { E.filtroBanco = v; desenhar(true); },
    comparar: v => irPara('comparar/' + v),
    filtroMercado: v => { E.filtroMercado = v; E.quantos = 12; desenhar(true); },
    maisMercado: () => { E.quantos += 20; desenhar(true); },
    doMercado: v => { const o = E.mercado.ofertas.find(x => x.id === v); if (o) formOferta({ banco: o.banco, produto: o.tipo + (o.emissor ? ' ' + o.emissor : ''), idx: o.idx, taxa: C.taxaReal(o), minimo: o.aplicMin, liquidez: o.resgate === 'diaria' ? 'diaria' : 'vencimento', prazoDias: o.resgate === 'diaria' ? null : { ate1: 360, '1a3': 720, '3mais': 1440 }[o.prazo], letra: o.tipo[0] === 'L', garantia: 'fgc', obs: (o.tipica != null ? 'Taxa típica; a máxima é ' + C.textoTaxa(o.idx, o.taxa) + '. ' : o.min != null ? 'Taxa “até”. ' : '') + 'Vista no Open Finance em ' + C.dataBR(o.em || E.hj) + '. Confirmar taxa e prazo no banco.' }); },
    doTesouro: v => {
      const t = ((E.mercado.tesouro || {}).titulos || []).find(x => x.nome === v);
      if (!t) return;
      const x = taxaTesouro(t), selic = t.idx === 'SELIC';
      formOferta({ banco: 'Tesouro Direto', produto: t.nome, idx: x.idx, taxa: x.taxa, liquidez: selic ? 'diaria' : 'vencimento', prazoDias: selic ? null : C.dias(E.hj, t.venc), garantia: 'tesouro',
        obs: (selic ? textoTitulo(t) + ' ≈ ' + C.num(x.taxa, 1) + '% do CDI; custódia de ' + C.fix(CUSTODIA, 2) + '% ao ano só sobre o que passa de R$ 10 mil.'
          : textoTitulo(t) + ' na compra; aqui já sem a custódia de ' + C.fix(CUSTODIA, 2) + '% ao ano. Vender antes de ' + C.dataBR(t.venc) + ' sai pelo preço do dia.') +
          ' Taxa de ' + C.dataBR(E.mercado.tesouro.data) + ': confira no site do Tesouro Direto.' });
    },
    copom: () => folhaCopom(),
    irDaFolha: async v => { await fecharFolha(); irPara(v); },
    simPrazo: v => { estadoSim().venc = C.soma(E.hj, +v); desenhar(true); },
    verMelhores: async () => { await salvarCfg({ ordem: 'nota' }); E.filtroBanco = ''; irPara('carteira'); },
    foraBanco: async v => {
      await salvarCfg({ bancosFora: [...new Set((E.cfg.bancosFora || []).concat(v))] });
      await fecharFolha(); desenhar(true);
      recado(v + ' saiu das comparações.', { t: 'Desfazer', f: async () => { await salvarCfg({ bancosFora: (E.cfg.bancosFora || []).filter(b => b !== v) }); desenhar(true); } });
    },
    maisMeses: () => { E.mesesVer = Math.min(60, (E.mesesVer || 36) + 12); desenhar(true); },
    voltarBanco: async v => { await salvarCfg({ bancosFora: (E.cfg.bancosFora || []).filter(b => b !== v) }); desenhar(true); },
    verLiquido: async v => { await salvarCfg({ verLiquido: !!v }); desenhar(true); },
    oferta: v => formOferta(E.ofertas.find(o => o.id === v)),
    novaOferta: () => formOferta({}),
    excluirOferta: v => comDesfazer('Taxa excluída.', () => D.apagar('ofertas', v)),
    registrar: (v, b) => formPosicao(daOferta(E.ofertas.find(o => o.id === v), E.valorNovo ? Math.round(Number(b.dataset.q) * 100) / 100 : null), { titulo: 'Anotar esta aplicação', aviso: 'Faça a aplicação no banco e anote aqui. Confira a taxa e a data.' }),
    novoLembrete: () => formLembrete({}),
    lembrete: v => formLembrete(E.lembretes.find(l => l.id === v)),
    feito: v => { const l = E.lembretes.find(x => x.id === v); comDesfazer(l.feito ? 'Lembrete reaberto.' : 'Lembrete feito.', () => D.salvar('lembretes', Object.assign({}, l, { feito: !l.feito }))); },
    feitos: () => folha('Lembretes feitos', `<ul class="linhas">${E.lembretes.filter(l => l.feito).map(l => `<li><button type="button" class="linha" data-a="lembrete" data-v="${esc(l.id)}"><span class="al-ico">${ico('certo')}</span><span class="meio"><b>${esc(l.texto)}</b><small>${l.data ? C.dataBR(l.data) : 'sem data'}</small></span><span></span></button></li>`).join('')}</ul>`),
    excluirLembrete: v => comDesfazer('Lembrete excluído.', () => D.apagar('lembretes', v)),
    todosAvisos: () => { E.todosAvisos = true; desenhar(true); },
    dispensar: async v => { await salvarCfg({ dispensados: Object.assign({}, E.cfg.dispensados, { [v]: E.hj }) }); if (v.startsWith('merc|')) await salvarCfg({ vistas: E.mercado.ofertas.map(o => o.id) }); desenhar(true); },
    olho: async () => { await salvarCfg({ oculto: !E.cfg.oculto }); desenhar(true); },
    atualizar: () => atualizar(true),
    exportar: () => exportar(),
    compartilhar: () => compartilhar(),
    importar: () => folhaImportar(),
    importarJa: v => importarJa(v),
    carregarLocal: () => confirmarImportar(E.local),
    calendario: () => folhaCalendario(),
    apagarTudo: () => folha('Apagar tudo?', `<p>Somem deste aparelho ${plural(E.posicoes.length, 'aplicação', 'aplicações')}, ${plural(E.ofertas.length, 'taxa', 'taxas')} e ${plural(E.lembretes.length, 'lembrete', 'lembretes')}. Não dá para desfazer.</p><div class="bts"><button type="button" class="bt neutro" data-a="exportar">Salvar backup antes</button><button type="button" class="bt perigo" data-a="apagarJa">Apagar tudo</button></div>`),
    apagarJa: async () => { await D.apagarTudo(); await fecharFolha(); await recarregar(); await verLocal(); irPara('inicio'); recado('Tudo apagado deste aparelho.'); atualizar(); }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || !acoes[b.dataset.a]) return;
    if (b.tagName === 'A') e.preventDefault();
    acoes[b.dataset.a](b.dataset.v || '', b);
  });

  const envios = { posicao: salvarPosicao, saldo: salvarSaldo, saldos: salvarSaldos, transferir: salvarTransferir, taxas: salvarTaxas, oferta: salvarOferta, lembrete: salvarLembrete, importar: lerImportar, ics: salvarIcs };
  document.addEventListener('submit', async e => {
    e.preventDefault();
    const fn = envios[e.target.dataset.f];
    if (!fn) return;
    const bt = $('button.bt:not([type=button])', e.target);
    if (bt) bt.disabled = true;
    try { await fn(e.target); } catch (er) { console.error(er); erroForm(e.target, 'Não deu para salvar: ' + (er && er.message || er)); } finally { if (bt) bt.disabled = false; }
  });

  /* escolhas fora de formulário */
  const mudancas = {
    ordem: el => salvarCfg({ ordem: el.value }),
    prazo: el => salvarCfg({ prazo: +el.value }),
    diasAviso: el => salvarCfg({ diasAviso: +el.value }),
    cenario: async el => { await salvarCfg({ cenario: el.value === 'atual' ? 'atual' : 'focus' }); Object.assign(E, await D.tudo()); },
    compararCom: el => salvarCfg({ compararCom: el.value === 'todos' ? 'todos' : 'meus' }),
    soMeus: el => { E.soMeus = el.checked; },
    verPromo: el => { E.verPromo = el.checked; }
  };
  document.addEventListener('change', async e => {
    const el = e.target, f = el.closest('form[data-f]');
    if (el.dataset.s) {                       // simulação
      if (el.dataset.s === 'base') { aplicarBase(el.value); return desenhar(true); }
      lerSim(el);
      if (el.dataset.s === 'venc') return desenhar(true);
      $('#res-sim').innerHTML = mascarar(resultadoSim());
      return;
    }
    if (f && dlg.contains(f)) ajustarForm(f);
    if (el.dataset.m === 'avisar') return ligarAvisos(el.checked);
    if (mudancas[el.dataset.m]) { await mudancas[el.dataset.m](el); desenhar(true); }
  });
  document.addEventListener('input', e => {
    const f = e.target.closest('form[data-f]');
    if (e.target.dataset.s === 'valor' || e.target.dataset.s === 'taxa') {
      lerSim(e.target);
      $('#res-sim').innerHTML = mascarar(resultadoSim());
    } else if (e.target.id === 'valor-novo') {
      const v = C.lerNumero(e.target.value);
      E.valorNovo = v >= 1 ? v : null;
      $('#res-novo').innerHTML = mascarar(resultadoNovo());
    } else if (f && f.dataset.f === 'transferir') contaTransferir(f);
    else if (f && dlg.contains(f)) ajustarForm(f);
  });

  /* ============ Partida ============ */
  async function verLocal() {
    E.local = null;
    if (E.posicoes.length || !['localhost', '127.0.0.1'].includes(location.hostname)) return;
    try {
      const r = await fetch('meus-dados/carteira_inicial.json', { cache: 'no-store' });
      if (r.ok) E.local = D.lerBackup(await r.text());
    } catch (e) { /* não é o computador do dono */ }
  }
  async function partir() {
    const q = new URLSearchParams(location.search).get('hoje');
    if (q) C.fixarHoje(q);
    try { Object.assign(E, await D.tudo()); } catch (e) {
      $('#tela').innerHTML = '<p class="carregando">O navegador não deixou guardar dados neste aparelho. Abra fora do modo anônimo.</p>';
      return;
    }
    await verLocal();
    window.addEventListener('hashchange', rota);
    rota();
    atualizarSeVelho();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (E.hj !== C.hoje()) desenhar(true); atualizarSeVelho(); } });
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(x => { E.protegido = x; }, () => {});
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'versao-nova') recado('O app foi atualizado.', { t: 'Recarregar', f: () => location.reload() }); });
      try { await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn('sem modo offline:', e); }
      await verFundo();
      notificarSePreciso();
    }
  }
  partir();
})();
