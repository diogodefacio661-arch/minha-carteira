/* Vencimentos, avisos e arquivo de calendário. Roda na página e no service worker. */
(function (g) {
  'use strict';
  const C = g.Calc;
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

  /* ============ Eventos: vencimentos agrupados por data e banco, mais os lembretes ============ */
  function eventos(est, hj) {
    const mapa = new Map();
    for (const p of est.posicoes) {
      if (!p.vencimento) continue;
      const tipo = C.ehCampanha(p) ? 'campanha' : 'vencimento';
      const id = p.vencimento + '|' + p.banco + '|' + tipo;
      const e = mapa.get(id) || { id, data: p.vencimento, tipo, banco: p.banco, itens: [], valor: 0, bruto: 0, liquido: 0, estimado: false };
      const s = C.situacao(p, est.ctx, hj);
      /* no dia: quanto haverá antes e depois do imposto (o que já venceu fica como está) */
      const n = p.vencimento > hj ? C.situacao(p, est.ctx, p.vencimento) : s;
      e.itens.push({ p, s });
      e.valor += s.valor; e.bruto += n.valor; e.liquido += n.saque.liquido; e.estimado = e.estimado || n.saque.estimado;
      mapa.set(id, e);
    }
    const lista = [...mapa.values()];
    for (const e of lista) {
      const prods = [...new Set(e.itens.map(x => x.p.produto))];
      const taxas = [...new Set(e.itens.map(x => C.textoTaxa(x.p.idx, x.p.taxa)))];
      e.produto = prods.length === 1 ? prods[0] : plural(e.itens.length, 'aplicação', 'aplicações');
      if (prods.length === 1 && e.itens.length > 1) e.produto += ' (' + e.itens.length + ')';
      e.taxa = taxas.length <= 2 ? taxas.join(' e ') : taxas.length + ' taxas diferentes';
    }
    for (const l of est.lembretes) if (l.data && !l.feito) lista.push({ id: 'l|' + l.id + '|' + l.data, data: l.data, tipo: 'lembrete', texto: l.texto, lembrete: l, itens: [], valor: 0, bruto: 0, liquido: 0 });
    for (const r of reunioes(est)) if (!r.estimada && r.data >= hj)
      lista.push({ id: 'copom|' + r.data, data: r.data, tipo: 'copom', texto: 'Copom decide a Selic', selic: r.selic, itens: [], valor: 0, bruto: 0, liquido: 0 });
    for (const e of lista) e.dias = C.dias(hj, e.data);
    return lista.sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : b.valor - a.valor);
  }

  /* ============ Copom ============ */
  const reunioes = est => { const c = est.mercado && est.mercado.copom; return c && Array.isArray(c.reunioes) ? c.reunioes.filter(r => C.dataValida(r.data)) : []; };
  /* o que o mercado espera para uma reunião, comparado com a Selic de hoje */
  function esperado(est, r) {
    if (!(r.selic > 0) || !(est.ind.selic > 0)) return '';
    const d = r.selic - est.ind.selic;
    return Math.abs(d) < 0.01 ? 'o mercado espera manter' : 'o mercado espera ' + (d < 0 ? 'cortar' : 'subir') + ' para ' + C.pct(r.selic);
  }
  const mudouSelic = m => m.selicDe > 0 && m.selicPara > 0 && Math.abs(m.selicDe - m.selicPara) >= 0.01;
  const textoMudou = m => mudouSelic(m)
    ? 'A Selic ' + (m.selicPara < m.selicDe ? 'caiu' : 'subiu') + ' de ' + C.pct(m.selicDe) + ' para ' + C.pct(m.selicPara)
    : 'O CDI ' + (m.para < m.de ? 'caiu' : 'subiu') + ' de ' + C.pct(m.de) + ' para ' + C.pct(m.para);

  /* janela de até 3 dias em que muito dinheiro vence junto */
  function dataCritica(lista, total, hj) {
    const fut = lista.filter(e => e.valor > 0 && e.dias >= 0 && e.dias <= 150);
    let melhor = null;
    for (const ini of fut) {
      const dentro = fut.filter(e => e.dias >= ini.dias && e.dias <= ini.dias + 2);
      const valor = dentro.reduce((s, e) => s + e.valor, 0);
      if (!melhor || valor > melhor.valor + 0.01) melhor = { de: ini.data, ate: dentro[dentro.length - 1].data, valor, eventos: dentro };
    }
    if (!melhor || !total || melhor.valor / total < 0.25 || melhor.eventos.length < 2) return null;
    melhor.fatia = melhor.valor / total;
    melhor.dias = C.dias(hj, melhor.de);
    return melhor;
  }
  const textoDatas = (de, ate) => de === ate ? C.dataBR(de)
    : (de.slice(0, 7) === ate.slice(0, 7) ? de.slice(8, 10) : C.dataBR(de)) + ' e ' + C.dataBR(ate);

  /* ============ Avisos da tela inicial ============ */
  const ORDEM = { critico: 0, serio: 1, aviso: 2, info: 3 };

  function textoTaxasErradas(erradas) {
    const g = new Map();
    for (const x of erradas) {
      const k = x.p.banco + ': anotado ' + C.num(x.c.cadastrada, 1) + '% do CDI, pelo saldo rende ';
      if (!g.has(k)) g.set(k, new Set());
      g.get(k).add(x.c.sugerida);
    }
    return [...g].map(([k, v]) => k + [...v].sort((a, b) => a - b).map(n => C.num(n, 1) + '%').join(' ou ')).join('. ') + '.';
  }

  function alertas(est, hj) {
    const A = [];
    const add = (id, nivel, titulo, texto, acao, dispensa) => A.push({ id, nivel, titulo, texto, acao, dispensa: !!dispensa });
    const cfg = est.cfg, limite = cfg.diasAviso || 15;
    const evs = eventos(est, hj);
    const r = C.resumo(est.posicoes, est.ctx, hj);

    for (const e of evs) {
      if (e.tipo === 'copom') {
        if (e.dias <= 7) add('copom|' + e.data, 'info', 'Copom decide a Selic ' + C.falta(e.dias) + ' (' + C.dataBR(e.data).slice(0, 5) + ')',
          'Hoje a Selic está em ' + C.pct(est.ind.selic) + (esperado(est, e) ? '; ' + esperado(est, e) : '') + '. O resultado sai à noite e o CDI muda no dia útil seguinte.', { a: 'copom', t: 'Ver' }, true);
        continue;
      }
      if (e.tipo === 'lembrete') {
        if (e.dias <= limite) add('lem|' + e.id, e.dias < 0 ? 'serio' : 'aviso', e.texto, (e.dias < 0 ? 'Era para ' : 'Até ') + C.dataBR(e.data) + ' · ' + C.falta(e.dias), { a: 'lembrete', v: e.lembrete.id, t: 'Ver' });
        continue;
      }
      if (e.dias > limite) continue;
      const camp = e.tipo === 'campanha';
      const oque = C.brl(e.valor) + ' · ' + e.produto + ' · ' + e.taxa;
      const nota = C.notaData(e.data);
      if (e.dias < 0) {
        add('ven|' + e.id, 'critico', (camp ? 'Campanha acabou ' : 'Venceu ') + C.falta(e.dias) + ': ' + e.banco,
          oque + '. ' + (camp ? 'A taxa pode ter caído: confira no banco.' : 'Confira no banco se reaplicou sozinho e a que taxa.'), { a: 'resolver', v: e.itens.map(x => x.p.id).join(','), t: 'Resolver' });
      } else {
        add('ven|' + e.id + (e.dias === 0 ? '|h' : ''), e.dias <= 3 ? 'critico' : 'serio', (camp ? 'Campanha acaba ' : 'Vence ') + C.falta(e.dias) + ': ' + e.banco,
          oque + ' · ' + C.semana(e.data) + ', ' + C.dataBR(e.data) + (nota ? ' (' + nota + ')' : ''), { a: 'evento', v: e.itens.map(x => x.p.id).join(','), t: 'Ver' });
      }
    }

    /* a taxa anotada não bate com o que o saldo rendeu */
    const erradas = est.posicoes.map(p => ({ p, c: C.conferirTaxa(p, est.ctx) })).filter(x => x.c);
    if (erradas.length) {
      const menos = erradas.filter(x => x.c.medida < x.c.cadastrada).length;
      add('taxa|' + erradas.map(x => x.p.id).sort().join(','), 'serio',
        plural(erradas.length, 'aplicação rende', 'aplicações rendem') + (menos === erradas.length ? ' menos que o anotado' : ' diferente do anotado'),
        textoTaxasErradas(erradas),
        { a: 'conferirTaxas', t: 'Corrigir' });
    }

    const crit = dataCritica(evs, r.total, hj);
    if (crit && crit.dias > limite) {
      add('crit|' + crit.de + '|' + crit.ate, 'aviso', C.brl0(crit.valor) + ' vencem juntos ' + C.falta(crit.dias),
        Math.round(crit.fatia * 100) + '% da carteira muda de regra entre ' + textoDatas(crit.de, crit.ate) + '.', { a: 'ir', v: 'agenda', t: 'Ver' }, true);
    }

    for (const p of est.posicoes) {
      if (!p.teto) continue;
      const s = C.situacao(p, est.ctx, hj);
      const pesa = s.perdaTeto != null ? s.perdaTeto >= 5 : s.excesso >= Math.max(50, p.teto * 0.01);
      if (pesa) add('teto|' + p.id, 'aviso', 'Passou do teto: ' + p.banco, p.produto + ' tem ' + C.brl(s.excesso) + ' acima de ' + C.brl0(p.teto) +
        (p.taxaAcima != null ? ', que rendem só ' + C.textoTaxa(p.idx, p.taxaAcima) + ' (menos ' + C.brl(s.perdaTeto) + ' por ano).' : '.'), { a: 'abrir', v: p.id, t: 'Ver' });
    }

    /* tem coisa melhor no mercado ou nas suas taxas, com o mesmo resgate e já pagando o IR e o IOF de sair */
    if (r.total > 0) {
      const ate = C.soma(hj, 365), cands = C.candidatos(est, hj);
      const ruins = est.posicoes.map(p => ({ p, nt: C.notasPosicao(p, est, hj, cands) })).filter(x => x.nt && (x.nt.cor === 'vermelho' || x.nt.cor === 'amarelo'))
        .sort((a, b) => b.nt.ganho - a.nt.ganho);
      if (ruins.length) {
        const ganho = ruins.reduce((t, x) => t + x.nt.ganho, 0), x = ruins[0];
        add('melhor|' + ruins.map(y => y.p.id).sort().join(','), ruins.some(y => y.nt.cor === 'vermelho') ? 'aviso' : 'info',
          'Tem coisa melhor no mercado para ' + plural(ruins.length, 'aplicação', 'aplicações'),
          'Trocar daria até ' + C.brl(ganho) + ' a mais até ' + C.dataBR(ate) + ', já sem IR e IOF. Maior diferença: ' + x.p.banco + ' ' + C.textoTaxa(x.p.idx, x.p.taxa) + ' → ' + x.nt.melhor.nome + '.',
          { a: 'verMelhores', t: 'Ver na carteira' }, true);
      }
    }

    const ir = est.posicoes.map(p => ({ p, s: C.situacao(p, est.ctx, hj) }))
      .filter(x => x.s.faixa && !x.s.vencida && x.s.faixa.emDias <= 30 && x.s.faixa.economia >= 5)
      .sort((a, b) => a.s.faixa.emDias - b.s.faixa.emDias);
    for (const x of ir.slice(0, 2)) {
      add('ir|' + x.p.id + '|' + x.s.faixa.data, 'info', 'IR cai de ' + C.num(x.s.faixa.de) + '% para ' + C.num(x.s.faixa.para) + '% ' + C.falta(x.s.faixa.emDias),
        x.p.banco + ' · ' + C.brl(x.s.valor) + ': resgatar só a partir de ' + C.dataBR(x.s.faixa.data) + ' economiza ' + C.brl(x.s.faixa.economia) + '.', { a: 'abrir', v: x.p.id, t: 'Ver' }, true);
    }

    const semData = est.posicoes.filter(p => { const s = C.situacao(p, est.ctx, hj); return s.saque.estimado && s.valor >= 10; });
    if (semData.length) add('semdata|' + semData.map(p => p.id).sort().join(','), 'info', 'Falta a data de ' + plural(semData.length, 'aplicação', 'aplicações'),
      [...new Set(semData.map(p => p.banco))].join(' e ') + ': sem ela, o líquido de hoje é estimado.', { a: 'semData', t: 'Completar' }, true);

    if (est.cdiMudou && C.dias(est.cdiMudou.em, hj) <= 10) {
      const m = est.cdiMudou;
      add('cdi|' + m.em, 'aviso', textoMudou(m), (mudouSelic(m) ? 'O CDI foi de ' + C.pct(m.de) + ' para ' + C.pct(m.para) + '. ' : '') +
        'A carteira passa a render ' + C.brl0(r.ano) + ' por ano, antes do IR. As contas do app já usam a taxa nova.', { a: 'comparar', v: 'mercado', t: 'Ver o mercado' }, true);
    }
    if (hj <= '2027-01-31') add('lei15588', 'info', 'LCI e LCA novas pagam 5% de IR a partir de 2027',
      'Lei 15.588/2026: as aplicadas até 31/12/2026 seguem isentas até o vencimento; as de 2027 em diante retêm 5% do rendimento. As contas do app já seguem essa regra.', { a: 'comparar', v: 'mercado', t: 'Ver o mercado' }, true);
    const novas = novasNoMercado(est, r, hj);
    if (novas.length) add('merc|' + novas[0].id + '|' + novas.length, 'info', plural(novas.length, 'taxa nova', 'taxas novas') + ' no mercado acima da sua média',
      novas.slice(0, 2).map(o => o.banco + ' ' + (o.min != null ? 'até ' : '') + C.textoTaxa(o.idx, o.taxa)).join(' · '), { a: 'comparar', v: 'mercado', t: 'Ver' }, true);

    for (const b of r.bancos) {
      if (b.total > 250000) add('fgc|' + b.banco, 'aviso', b.banco + ' passou do limite do FGC', 'São ' + C.brl0(b.total) + '; a garantia cobre R$ 250 mil por CPF em cada instituição.', { a: 'verBanco', v: b.banco, t: 'Ver' });
      else if (r.bancos.length > 1 && b.fatia > 0.5 && r.total > 10000) add('conc|' + b.banco, 'info', b.banco + ' concentra ' + Math.round(b.fatia * 100) + '% do dinheiro', 'Dentro do limite do FGC (R$ 250 mil por instituição).', null, true);
    }

    const velhas = est.ofertas.filter(o => o.disponivel !== false && o.verificadaEm && C.dias(o.verificadaEm, hj) > 30);
    if (velhas.length) add('ofv|' + velhas.length + '|' + hj.slice(0, 7), 'info', plural(velhas.length, 'taxa sua foi conferida', 'taxas suas foram conferidas') + ' há mais de 30 dias', 'Confira no app do banco se ainda valem.', { a: 'comparar', v: 'opcoes', t: 'Conferir' }, true);

    if (est.ind.cdiAte && C.uteis(est.ind.cdiAte, hj) > 6) add('cdiv|' + est.ind.cdiAte, 'aviso', 'CDI sem atualizar desde ' + C.dataBR(est.ind.cdiAte), 'Abra o app com internet para buscar no Banco Central.', { a: 'atualizar', t: 'Atualizar' });

    if (est.posicoes.length && (!cfg.ultimoBackup || C.dias(cfg.ultimoBackup, hj) > 30)) {
      add('backup|' + hj.slice(0, 7), 'aviso', 'Faça um backup', cfg.ultimoBackup ? 'O último foi em ' + C.dataBR(cfg.ultimoBackup) + '. Os dados só existem neste aparelho.' : 'Os dados só existem neste aparelho.', { a: 'exportar', t: 'Salvar' }, true);
    }

    const disp = cfg.dispensados || {};
    return A.filter(a => !(a.dispensa && disp[a.id] && C.dias(disp[a.id], hj) < 30)).sort((a, b) => ORDEM[a.nivel] - ORDEM[b.nivel]);
  }

  /* ofertas do mercado que ainda não foram vistas e rendem mais que a média da carteira */
  function novasNoMercado(est, r, hj) {
    const v = est.cfg.vistas;
    if (!Array.isArray(v) || !r.total) return [];
    const visto = new Set(v);
    return est.mercado.ofertas.filter(o => !visto.has(o.id) && !o.promo && C.emCDI(aaMercado(o, est.ctx, hj), est.ctx) > Math.max(105, r.cdi))
      .sort((a, b) => aaMercado(b, est.ctx, hj) - aaMercado(a, est.ctx, hj));
  }
  /* taxa anual comparável: LCI e LCA, que pagam menos IR, entram como se pagassem a tabela.
     Até 31/12/2026 não pagam nada; de 2027 em diante, 5% (Lei 15.588/2026) */
  const IR_PRAZO = { ate1: 0.2, '1a3': 0.175, '3mais': 0.15 };
  function aaMercado(o, ctx, hj) {
    const aa = C.anual(o.idx, o.taxa, ctx);
    if (o.tipo !== 'LCI' && o.tipo !== 'LCA') return aa;
    const fica = C.letraIsenta(hj || C.hoje()) ? 1 : 1 - C.IR_LETRAS / 100;
    return aa * fica / (1 - (IR_PRAZO[o.prazo] || 0.175));
  }

  /* ============ Notificações do aparelho ============ */
  /* o que merece notificação hoje; 'chave' evita repetir a mesma */
  function notificacoes(est, hj) {
    const marcos = [...new Set([0, 1, 3, 7, est.cfg.diasAviso || 15])].sort((a, b) => a - b);
    const ja = est.cfg.avisados || {};
    const saida = [];
    const m = est.cdiMudou;
    if (m && C.dias(m.em, hj) <= 5 && !ja['cdi|' + m.em])
      saida.push({ chave: 'cdi|' + m.em, titulo: textoMudou(m), corpo: (mudouSelic(m) ? 'O CDI foi de ' + C.pct(m.de) + ' para ' + C.pct(m.para) + '. ' : '') + 'As contas do app já usam a taxa nova.', tag: 'cdi' });
    for (const e of eventos(est, hj)) {
      if (e.tipo === 'copom') {
        if (e.dias === 0 && !ja[e.id]) saida.push({ chave: e.id, titulo: 'Copom decide a Selic hoje', corpo: 'Selic em ' + C.pct(est.ind.selic) + (esperado(est, e) ? '; ' + esperado(est, e) : '') + '. O resultado sai à noite.', tag: e.id });
        continue;
      }
      if (e.dias < -5) continue;
      const marco = e.dias < 0 ? -1 : marcos.find(m => e.dias <= m);
      if (marco == null) continue;
      const chave = e.id + '|' + marco;
      if (ja[chave]) continue;
      const quando = C.falta(e.dias);
      const titulo = e.tipo === 'lembrete' ? e.texto
        : e.tipo === 'campanha' ? (e.dias < 0 ? 'Campanha acabou ' : 'Campanha acaba ') + quando + ': ' + e.banco
          : (e.dias < 0 ? 'Venceu ' : 'Vence ') + quando + ': ' + e.banco;
      const corpo = e.tipo === 'lembrete' ? 'Até ' + C.dataBR(e.data) + ' (' + quando + ')'
        : (est.cfg.oculto ? '' : C.brl(e.valor) + ' · ') + e.produto + (e.dias >= 0 ? ' · ' + C.dataBR(e.data) : e.tipo === 'campanha' ? '. A taxa pode ter caído: confira no banco.' : '. Confira se o banco reaplicou e a que taxa.');
      saida.push({ chave, titulo, corpo, tag: e.id });
    }
    return saida;
  }

  /* ============ Arquivo .ics ============ */
  const escIcs = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function dobrar(linha) {            // no máximo 75 bytes por linha, sem partir letra acentuada
    const enc = new TextEncoder();
    const partes = [];
    let atual = '', tam = 0;
    for (const ch of linha) {
      const n = enc.encode(ch).length;
      if (tam + n > (partes.length ? 74 : 75)) { partes.push(atual); atual = ''; tam = 0; }
      atual += ch; tam += n;
    }
    partes.push(atual);
    return partes.join('\r\n ');
  }
  function ics(est, hj, op) {
    const porData = new Map();
    for (const e of eventos(est, hj)) {
      if (e.dias < 0 || (e.tipo === 'copom' && !op.copom)) continue;
      if (!porData.has(e.data)) porData.set(e.data, []);
      porData.get(e.data).push(e);
    }
    const carimbo = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Minha Carteira//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Vencimentos da carteira'];
    let qtd = 0;
    const evento = (uid, data, resumo, desc, alarmes) => {
      qtd++;
      L.push('BEGIN:VEVENT', 'UID:' + uid + '@minha-carteira', 'DTSTAMP:' + carimbo,
        'DTSTART;VALUE=DATE:' + data.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + C.soma(data, 1).replace(/-/g, ''),
        'SUMMARY:' + escIcs(resumo), 'DESCRIPTION:' + escIcs(desc), 'TRANSP:TRANSPARENT');
      for (const a of alarmes) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + a, 'DESCRIPTION:' + escIcs(resumo), 'END:VALARM');
      L.push('END:VEVENT');
    };
    const antes = est.cfg.diasAviso || 15;
    const r$ = v => C.brl(v).replace(/\u00a0/g, ' ');
    for (const [data, es] of porData) {
      const comValor = es.filter(e => e.valor > 0);
      const bancos = [...new Set(comValor.map(e => e.banco))].join(' e ');
      const soma = comValor.reduce((s, e) => s + e.bruto, 0);
      const val = op.valores && soma ? ' (' + r$(soma) + ')' : '';
      const so = es.filter(e => e.tipo === 'lembrete' || e.tipo === 'copom').map(e => e.texto);
      const nucleo = bancos ? bancos + val : so.join(' · ');
      const linhas = es.map(e => e.tipo === 'lembrete' ? '• ' + e.texto
        : e.tipo === 'copom' ? '• ' + e.texto + ' (hoje ' + C.pct(est.ind.selic) + (esperado(est, e) ? '; ' + esperado(est, e) : '') + '). O resultado sai à noite.'
          : '• ' + e.banco + ' · ' + e.produto + ' · ' + e.taxa + (op.valores ? ' · ' + r$(e.bruto) + ' bruto, ' + (e.estimado ? '≈ ' : '') + r$(e.liquido) + ' líquido' : '') + (e.tipo === 'campanha' ? ' (fim da campanha)' : ''));
      const nota = C.notaData(data);
      const desc = linhas.join('\n') + (nota && bancos ? '\n' + nota : '') + (bancos ? '\nAntes da data: decidir para onde vai, para o banco não reaplicar a uma taxa menor.' : '');
      const verbo = comValor.some(e => e.tipo === 'vencimento') ? 'Vence' : 'Campanha acaba';
      const soCopom = es.every(e => e.tipo === 'copom');
      evento('dia-' + data, data, bancos ? verbo + ' hoje: ' + nucleo : nucleo, desc, soCopom ? ['PT19H'] : ['-PT15H', 'PT9H']);
      const prev = C.soma(data, -antes);
      if (op.antes && bancos && prev > hj) evento('antes-' + data, prev, verbo + ' em ' + antes + ' dias: ' + nucleo, C.dataBR(data) + '\n' + desc, ['PT9H']);
    }
    L.push('END:VCALENDAR');
    return { texto: L.map(dobrar).join('\r\n') + '\r\n', qtd, datas: porData.size };
  }

  g.Agenda = { eventos, dataCritica, textoDatas, alertas, novasNoMercado, aaMercado, notificacoes, ics, plural, reunioes, esperado, textoMudou };
})(typeof self !== 'undefined' ? self : this);
