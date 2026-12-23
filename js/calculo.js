/* Contas do aplicativo: datas, dias úteis, taxas, IR, IOF e simulações.
   Não mexe na tela nem no armazenamento. Roda na página e no service worker. */
(function (g) {
  'use strict';

  const MS = 86400000;
  const p2 = x => String(x).padStart(2, '0');

  /* ============ Datas: texto 'AAAA-MM-DD' por fora, número de dias por dentro ============ */
  const dn = s => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / MS);
  const dt = k => new Date(k * MS).toISOString().slice(0, 10);
  const dataValida = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && dt(dn(s)) === s;
  let dataFixa = null;                       // só para simular outro dia (?hoje=AAAA-MM-DD)
  const fixarHoje = s => { dataFixa = dataValida(s) ? s : null; };
  const hoje = () => {
    if (dataFixa) return dataFixa;
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  };
  const soma = (s, n) => dt(dn(s) + n);
  const dias = (a, b) => dn(b) - dn(a);

  function pascoa(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), h1 = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - h1 + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return dn(ano + '-' + p2(mes) + '-' + p2(dia));
  }

  const FERIADO = new Map(), CINZAS = new Set();
  for (let a = 2020; a <= 2060; a++) {
    const p = pascoa(a);
    FERIADO.set(p - 48, 'Carnaval').set(p - 47, 'Carnaval').set(p - 2, 'Sexta-feira Santa').set(p + 60, 'Corpus Christi');
    CINZAS.add(p - 46);
    [['01-01', 'Ano-Novo'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência'],
     ['10-12', 'N. Sra. Aparecida'], ['11-02', 'Finados'], ['11-15', 'República'], ['12-25', 'Natal']]
      .forEach(f => FERIADO.set(dn(a + '-' + f[0]), f[1]));
    if (a >= 2024) FERIADO.set(dn(a + '-11-20'), 'Consciência Negra');
  }
  const diaSemana = k => ((k + 4) % 7 + 7) % 7;          // 0 = domingo
  const util = k => { const w = diaSemana(k); return w > 0 && w < 6 && !FERIADO.has(k); };
  const ehUtil = s => util(dn(s));
  const proximoUtil = s => { let k = dn(s); while (!util(k)) k++; return dt(k); };
  /* dias úteis de a (inclusive) até b (exclusive): é quantas vezes o CDI rende no período */
  const uteis = (a, b) => { let q = 0; for (let k = dn(a), f = dn(b); k < f; k++) if (util(k)) q++; return q; };
  /* observação sobre a data de um vencimento, se houver */
  function notaData(s) {
    const k = dn(s);
    if (CINZAS.has(k)) return 'Quarta de Cinzas: banco abre ao meio-dia';
    if (util(k)) return '';
    const nome = FERIADO.get(k) || (diaSemana(k) === 0 ? 'domingo' : 'sábado');
    return 'cai em ' + (FERIADO.has(k) ? 'feriado (' + nome + ')' : nome) + ': o dinheiro sai em ' + dataBR(proximoUtil(s)).slice(0, 5);
  }

  /* ============ Formatos ============ */
  const N2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const N0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const sinal = v => (v < 0 ? '−' : '');
  const brl = v => { v = Math.round((v || 0) * 100) / 100; return sinal(v) + 'R$ ' + N2.format(Math.abs(v)); };
  const brl0 = v => { v = Math.round(v || 0); return sinal(v) + 'R$ ' + N0.format(Math.abs(v)); };
  const num = (v, casas) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casas == null ? 2 : casas }).format(v);
  const fix = (v, casas) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v);
  const pct = (v, casas) => fix(v, casas == null ? 2 : casas) + '%';
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dataBR = s => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
  const mesAno = s => MES[+s.slice(5, 7) - 1] + '/' + s.slice(2, 4);
  const mesLongo = s => MESL[+s.slice(5, 7) - 1] + ' de ' + s.slice(0, 4);
  const semana = s => SEM[diaSemana(dn(s))];
  const falta = n => n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 0 ? 'em ' + n + ' dias' : 'há ' + (-n) + ' dias';

  /* lê número digitado no jeito brasileiro: 3.698,97 · 3698,97 · R$ 1.234 · 1234.5 */
  function lerNumero(x) {
    if (typeof x === 'number') return x;
    let s = String(x == null ? '' : x).replace(/[^\d,.\-]/g, '');
    if (!/\d/.test(s)) return NaN;
    const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
    if (v >= 0 && p >= 0) s = v > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (v >= 0) s = s.replace(',', '.');
    else if (p >= 0 && (s.split('.').length > 2 || s.length - p === 4)) s = s.replace(/\./g, '');
    return Number(s);
  }
  /* taxas: ponto é sempre decimal (12.125), vírgula também */
  const lerTaxa = x => { const s = String(x == null ? '' : x).replace(/[^\d,.\-]/g, '').replace(',', '.'); return s ? Number(s) : NaN; };

  /* ============ Impostos ============ */
  const IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3, 0];
  const aliqIOF = d => d >= 30 ? 0 : IOF[Math.max(1, d) - 1];
  const aliqIR = d => d <= 180 ? 22.5 : d <= 360 ? 20 : d <= 720 ? 17.5 : 15;
  const proximaFaixa = d => d <= 180 ? { dia: 181, aliq: 20 } : d <= 360 ? { dia: 361, aliq: 17.5 } : d <= 720 ? { dia: 721, aliq: 15 } : null;
  /* fixo: alíquota única, sem IOF (LCI e LCA de 2027 em diante) */
  function impostos(rendimento, d, isento, fixo) {
    if (!(rendimento > 0) || isento) return { iof: 0, ir: 0, total: 0 };
    if (fixo > 0) { const ir = rendimento * fixo / 100; return { iof: 0, ir, total: ir }; }
    const iof = rendimento * aliqIOF(d) / 100;
    const ir = (rendimento - iof) * aliqIR(d) / 100;
    return { iof, ir, total: iof + ir };
  }
  /* Lei 15.588/2026 (arts. 36 e 38): LCI, LCA, CRI, CRA e LIG de pessoa física pagam 5% de IR na fonte;
     as emitidas e pagas até 31/12/2026 seguem isentas até o vencimento */
  const LETRAS_ISENTAS_ATE = '2026-12-31', IR_LETRAS = 5;
  const letraIsenta = aplic => aplic <= LETRAS_ISENTAS_ATE;
  /* imposto de uma taxa cadastrada, para dinheiro aplicado em 'aplic' */
  const irOferta = (o, aplic) => o.letra ? (letraIsenta(aplic) ? { isento: true, fixo: null } : { isento: false, fixo: IR_LETRAS })
    : { isento: !!o.isento, fixo: null };

  /* ============ Taxas ============ */
  /* ind = { cdiDia: 0.050788 (% ao dia útil), cdiMudancas: [['AAAA-MM-DD', % ao dia], ...], ipca12, selic }
     copom = { reunioes: [{ data, selic (mediana do Focus) }] }: com ele, o CDI futuro segue o Focus;
     sem ele (ou cenario 'atual'), fica parado no de hoje */
  function contexto(ind, copom, cenario) {
    const mud = (ind.cdiMudancas || []).map(m => [dn(m[0]), m[1] / 100]).sort((a, b) => a[0] - b[0]);
    const ctx = { cdi: ind.cdiDia / 100, mud, desde: mud.length ? mud[0][0] : Infinity, ipca: ind.ipca12 == null ? 4.5 : ind.ipca12, selic: ind.selic, futuro: [] };
    if (cenario === 'atual' || !copom || !Array.isArray(copom.reunioes) || !(ind.selic > 0) || !dataValida(ind.cdiAte)) return ctx;
    const cdiAno = (Math.pow(1 + ind.cdiDia / 100, 252) - 1) * 100;
    let dif = ind.selic - cdiAno;                          // o CDI anda uns 0,10 ponto abaixo da meta
    if (!(dif > -0.3 && dif < 0.5)) dif = 0.1;
    let ultimo = dn(ind.cdiAte), selic = ind.selic;
    for (const r of copom.reunioes.slice().sort((a, b) => a.data < b.data ? -1 : 1)) {
      if (!(r.selic > 0) || !dataValida(r.data)) continue;
      let k = dn(r.data) + 1;                              // a meta nova vale do dia útil seguinte
      while (!util(k)) k++;
      if (k <= ultimo || Math.abs(r.selic - selic) < 0.001) continue;
      const dia = Math.round((Math.pow(1 + (r.selic - dif) / 100, 1 / 252) - 1) * 1e8) / 1e8;   // 6 casas, como o Banco Central
      mud.push([k, dia]);
      ctx.futuro.push({ data: dt(k), selic: r.selic, de: selic });
      ultimo = k; selic = r.selic;
    }
    return ctx;
  }
  function cdiEm(ctx, k) {
    for (let i = ctx.mud.length - 1; i >= 0; i--) if (ctx.mud[i][0] <= k) return ctx.mud[i][1];
    return ctx.mud.length ? ctx.mud[0][1] : ctx.cdi;
  }
  function fator(idx, taxa, ctx, k) {
    if (idx === 'CDI') return 1 + cdiEm(ctx, k) * taxa / 100;
    if (idx === 'PRE') return Math.pow(1 + taxa / 100, 1 / 252);
    return Math.pow((1 + ctx.ipca / 100) * (1 + taxa / 100), 1 / 252);
  }
  const anual = (idx, taxa, ctx) =>
    idx === 'CDI' ? (Math.pow(1 + ctx.cdi * taxa / 100, 252) - 1) * 100
      : idx === 'PRE' ? taxa
        : ((1 + ctx.ipca / 100) * (1 + taxa / 100) - 1) * 100;
  const emCDI = (aa, ctx) => (Math.pow(1 + aa / 100, 1 / 252) - 1) / ctx.cdi * 100;
  const textoTaxa = (idx, taxa) => idx === 'CDI' ? num(taxa, 2) + '% do CDI' : idx === 'PRE' ? num(taxa, 2) + '% ao ano' : 'IPCA + ' + num(taxa, 2) + '%';

  /* valor depois de render de 'de' até 'ate'.
     r = { idx, taxa, teto, acima (taxa do que passa do teto), fim (data em que a campanha acaba), depois (taxa após o fim) } */
  function evoluir(valor, r, de, ate, ctx) {
    let v = valor;
    const fim = r.fim ? dn(r.fim) : Infinity;
    for (let k = dn(de), b = dn(ate); k < b; k++) {
      if (!util(k)) continue;
      const acabou = k >= fim && r.depois != null;
      const tx = acabou ? r.depois : r.taxa;
      if (!acabou && r.teto && r.acima != null && v > r.teto) v = r.teto * fator(r.idx, tx, ctx, k) + (v - r.teto) * fator(r.idx, r.acima, ctx, k);
      else v *= fator(r.idx, tx, ctx, k);
    }
    return v;
  }

  /* ============ Aplicações ============ */
  const ehCampanha = p => p.tipoVenc === 'campanha';
  const regraDe = p => ({
    idx: p.idx, taxa: p.taxa, teto: p.teto || null, acima: p.taxaAcima == null ? null : p.taxaAcima,
    fim: ehCampanha(p) ? p.vencimento : null, depois: p.taxaDepois == null ? null : p.taxaDepois
  });

  /* tudo o que dá para dizer de uma aplicação no dia hj */
  function situacao(p, ctx, hj) {
    const s = {};
    const temVenc = !!p.vencimento;
    s.campanha = temVenc && ehCampanha(p);
    s.diasVenc = temVenc ? dias(hj, p.vencimento) : null;
    s.vencida = temVenc && s.diasVenc < 0;
    /* CDB vencido para de render na data do vencimento */
    let ate = s.vencida && !s.campanha ? p.vencimento : hj;
    if (ate < p.dataSaldo) ate = p.dataSaldo;
    const r = regraDe(p);
    s.valor = evoluir(p.valor, r, p.dataSaldo, ate, ctx);

    const taxaHoje = s.campanha && s.vencida && r.depois != null ? r.depois : p.taxa;
    s.taxaHoje = taxaHoje;
    s.excesso = p.teto ? Math.max(0, s.valor - p.teto) : 0;
    s.aaTaxa = anual(p.idx, taxaHoje, ctx);              // taxa contratada, ao ano
    s.aa = s.aaTaxa;                                     // taxa de fato, contando o que passou do teto
    if (s.excesso > 0 && r.acima != null && s.valor > 0) {
      s.aa = (p.teto * s.aaTaxa + s.excesso * anual(p.idx, r.acima, ctx)) / s.valor;
      s.perdaTeto = s.excesso * (s.aaTaxa - anual(p.idx, r.acima, ctx)) / 100;   // R$ por ano
    }
    if (s.vencida && !s.campanha) s.aa = 0;
    s.cdi = p.idx === 'CDI' && !s.excesso ? (s.aa ? taxaHoje : 0) : emCDI(s.aa, ctx);
    s.porDia = s.valor * (Math.pow(1 + s.aa / 100, 1 / 252) - 1);
    s.presa = p.liquidez === 'vencimento' && temVenc && !s.campanha && s.diasVenc > 0;

    if (p.dataAplicacao) {
      const d = Math.max(0, dias(p.dataAplicacao, hj));
      /* vencido: o imposto é o do dia do vencimento */
      const dImp = s.vencida && !s.campanha ? Math.max(0, dias(p.dataAplicacao, p.vencimento)) : d;
      s.diasAplic = d;
      s.iofPct = p.isento || p.irFixo ? 0 : aliqIOF(dImp);
      s.irPct = p.isento ? 0 : p.irFixo || aliqIR(dImp);
      s.iofAte = soma(p.dataAplicacao, 30);
      if (p.valorAplicado > 0) {
        s.rendimento = Math.max(0, s.valor - p.valorAplicado);
        const im = impostos(s.rendimento, dImp, p.isento, p.irFixo);
        s.iof = im.iof; s.ir = im.ir; s.liquido = s.valor - im.total;
      }
      const px = p.isento || p.irFixo ? null : proximaFaixa(d);
      if (px) {
        const quando = soma(p.dataAplicacao, px.dia);
        if (!temVenc || s.campanha || quando <= p.vencimento) {
          s.faixa = { emDias: px.dia - d, data: quando, de: s.irPct, para: px.aliq };
          if (s.rendimento != null) s.faixa.economia = (s.rendimento - s.iof) * (s.irPct - px.aliq) / 100;
        }
      }
    }

    /* o que sobra se sacar hoje. Sem a data ou o valor da aplicação, supõe que o dinheiro entrou
       no dia do primeiro saldo informado: é o pior caso de IR e de IOF, e fica marcado como estimado */
    const custo = p.valorAplicado > 0 ? p.valorAplicado : p.base ? p.base.valor : p.valor;
    const desde = p.dataAplicacao || (p.base ? p.base.data : p.dataSaldo);
    const saida = s.vencida && !s.campanha ? p.vencimento : hj;
    const sq = impostos(s.valor - custo, Math.max(0, dias(desde, saida)), p.isento, p.irFixo);
    s.saque = { liquido: s.valor - sq.total, ir: sq.ir, iof: sq.iof, estimado: !p.isento && !(p.dataAplicacao && p.valorAplicado > 0) };
    return s;
  }

  /* % do CDI que faz v0 virar v1 entre duas datas; null se não dá para saber */
  function taxaImplicita(v0, v1, de, ate, ctx) {
    const a = dn(de), b = dn(ate);
    if (!(v0 > 0) || !(v1 > 0) || a < ctx.desde) return null;
    const cs = [];
    for (let k = a; k < b; k++) if (util(k)) cs.push(cdiEm(ctx, k));
    if (cs.length < 5) return null;
    const alvo = v1 / v0;
    let lo = -100, hi = 600;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      let f = 1;
      for (const c of cs) f *= 1 + c * m / 100;
      if (f < alvo) lo = m; else hi = m;
    }
    /* quanto 2 centavos de arredondamento mexem no resultado */
    const soma_ = cs.reduce((x, y) => x + y, 0);
    return { pct: (lo + hi) / 2, dias: cs.length, margem: 0.02 / (v0 * soma_) * 100 };
  }

  /* o saldo informado pelo banco bate com a taxa cadastrada? Devolve null quando bate ou não dá para saber */
  function conferirTaxa(p, ctx) {
    if (p.idx !== 'CDI' || p.ignorarTaxa) return null;
    const c = p.conferencia && p.conferencia.valorDe > 0
      ? { v: p.conferencia.valorDe, de: p.conferencia.de }
      /* cofrinho e conta recebem vários depósitos: neles só vale comparar saldo com saldo */
      : p.valorAplicado > 0 && p.dataAplicacao && p.vencimento && !ehCampanha(p) ? { v: p.valorAplicado, de: p.dataAplicacao } : null;
    if (!c || c.de >= p.dataSaldo) return null;
    const t = taxaImplicita(c.v, p.valor, c.de, p.dataSaldo, ctx);
    if (!t) return null;
    /* o esperado já conta a parte que passou do teto, que rende menos */
    const esperado = evoluir(c.v, regraDe(p), c.de, p.dataSaldo, ctx);
    const te = taxaImplicita(c.v, esperado, c.de, p.dataSaldo, ctx);
    const dif = t.pct - te.pct, medida = p.taxa + dif;
    /* diferença enorme não é taxa: é dinheiro que entrou ou saiu */
    if (Math.abs(dif) < 1.5 + t.margem || Math.abs(dif) > 60) return null;
    const sugerida = Math.abs(medida - Math.round(medida)) <= 0.35 ? Math.round(medida) : Math.round(medida * 10) / 10;
    return { medida, sugerida, cadastrada: p.taxa, esperado, dias: t.dias };
  }

  function resumo(posicoes, ctx, hj) {
    let total = 0, ano = 0, dia = 0, cdi = 0, liquido = 0, ir = 0, iof = 0, preso = 0;
    const b = new Map(), presoDatas = new Set();
    for (const p of posicoes) {
      const s = situacao(p, ctx, hj);
      total += s.valor; ano += s.valor * s.aa / 100; dia += s.porDia; cdi += s.valor * s.cdi;
      liquido += s.saque.liquido; ir += s.saque.ir; iof += s.saque.iof;
      if (s.presa) { preso += s.saque.liquido; presoDatas.add(p.vencimento); }
      const x = b.get(p.banco) || { banco: p.banco, total: 0, liquido: 0, ano: 0, qtd: 0 };
      x.total += s.valor; x.liquido += s.saque.liquido; x.ano += s.valor * s.aa / 100; x.qtd++;
      b.set(p.banco, x);
    }
    const bancos = [...b.values()].map(x => ({ banco: x.banco, total: x.total, liquido: x.liquido, qtd: x.qtd, aa: x.total ? x.ano / x.total * 100 : 0, fatia: total ? x.total / total : 0 }));
    return { total, liquido, ir, iof, preso, presoDatas: [...presoDatas].sort(), ano, dia, aa: total ? ano / total * 100 : 0, cdi: total ? cdi / total : 0, bancos, qtd: posicoes.length };
  }

  /* ============ Simulações ============ */
  const DEPOIS = 100;    // passado o prazo da aplicação, as contas supõem 100% do CDI

  /* quanto sobra, já sem imposto, em o.ate.
     o = { valor, base (custo), aplic (data da aplicação), regra, isento, fixo (IR único), venc, de, ate }
     bruto = valor no vencimento (ou em ate); fim = saldo em ate, antes do imposto de sacar */
  function simular(o, ctx) {
    const base = o.base == null ? o.valor : o.base;
    const aplic = o.aplic || o.de;
    const meio = o.venc && o.venc < o.ate ? (o.venc > o.de ? o.venc : o.de) : o.ate;
    const r = Object.assign({}, o.regra);
    if (r.fim && r.depois == null) r.depois = DEPOIS;
    const bruto = evoluir(o.valor, r, o.de, meio, ctx);
    const im = impostos(bruto - base, dias(aplic, meio), o.isento, o.fixo);
    let liquido = bruto - im.total, imposto = im.total, fim = bruto;
    if (meio < o.ate) {
      const v2 = evoluir(liquido, { idx: 'CDI', taxa: DEPOIS }, meio, o.ate, ctx);
      const ir = Math.max(0, v2 - liquido) * aliqIR(dias(meio, o.ate)) / 100;
      imposto += ir; fim = v2; liquido = v2 - ir;
    }
    return { bruto, liquido, imposto, fim };
  }

  /* quanto a carteira terá em 'ate' sem mexer em nada: o que vence é pago, com o IR retido, e fica a DEPOIS% do CDI */
  function projetar(posicoes, ctx, hj, ate) {
    let bruto = 0, liquido = 0, preso = 0;
    for (const p of posicoes) {
      const s = situacao(p, ctx, hj);
      if (!(s.valor >= 0.01)) continue;
      const parada = s.vencida && !s.campanha;              // venceu e ainda não foi resolvida
      const sim = parada
        ? simular({ valor: s.saque.liquido, regra: { idx: 'CDI', taxa: DEPOIS }, de: hj, ate }, ctx)
        : simular({
          valor: s.valor, base: p.valorAplicado > 0 ? p.valorAplicado : p.base ? p.base.valor : p.valor,
          aplic: p.dataAplicacao || (p.base ? p.base.data : p.dataSaldo), regra: regraDe(p), isento: p.isento, fixo: p.irFixo,
          venc: p.vencimento && !s.campanha ? p.vencimento : null, de: hj, ate
        }, ctx);
      bruto += sim.fim; liquido += sim.liquido;
      if (p.liquidez === 'vencimento' && p.vencimento > ate && !s.campanha) preso += sim.liquido;
    }
    return { bruto, liquido, preso };
  }

  /* CDI médio ao ano entre duas datas, no cenário do contexto */
  function cdiMedio(ctx, de, ate) {
    let f = 1, n = 0;
    for (let k = dn(de), b = dn(ate); k < b; k++) if (util(k)) { f *= 1 + cdiEm(ctx, k); n++; }
    return n ? (Math.pow(f, 252 / n) - 1) * 100 : anual('CDI', 100, ctx);
  }

  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(banco|bank|s\.?a\.?|pagamentos|financeira|pessoa fisica)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const mesmaMarca = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' ')); };

  const ligada = (p, o) => p.ofertaId ? p.ofertaId === o.id : mesmaMarca(p.banco, o.banco) && norm(p.produto) === norm(o.produto);
  /* quanto ainda cabe numa opção com teto */
  function vaga(o, posicoes, ctx, hj) {
    if (!o.teto) return Infinity;
    let usado = 0;
    for (const p of posicoes) if (ligada(p, o)) usado += situacao(p, ctx, hj).valor;
    return Math.max(0, o.teto - usado);
  }
  const regraOferta = o => ({ idx: o.idx, taxa: o.taxa, teto: null, acima: null, fim: o.fim || null, depois: o.taxaDepois == null ? null : o.taxaDepois });
  const vencOferta = (o, hj) => o.prazoDias > 0 ? soma(hj, o.prazoDias) : null;

  /* ordena as opções pelo que sobra, sem imposto, em 'ate' */
  function ranquear(valor, ate, est, hj) {
    const linhas = [];
    for (const o of est.ofertas) {
      if (o.disponivel === false || (o.abreAte && o.abreAte < hj) || (o.fim && o.fim <= hj)) continue;
      const venc = vencOferta(o, hj);
      const livre = vaga(o, est.posicoes, est.ctx, hj);
      const cabe = Math.min(valor, livre);
      let impede = '';
      if (o.liquidez === 'vencimento' && venc && venc > ate) impede = 'prende até ' + dataBR(venc);
      else if (cabe < 1) impede = 'teto já preenchido';
      else if (o.minimo && cabe < o.minimo) impede = 'mínimo de ' + brl(o.minimo);
      const v = cabe >= 1 ? cabe : valor;
      const sim = simular(Object.assign({ valor: v, regra: regraOferta(o), venc: o.liquidez === 'vencimento' ? venc : null, de: hj, ate }, irOferta(o, hj)), est.ctx);
      linhas.push({ o, cabe, livre, impede, venc, liquido: sim.liquido, ganho: sim.liquido - v, rende: (sim.liquido / v - 1) * 100 });
    }
    linhas.sort((a, b) => (a.impede ? 1 : 0) - (b.impede ? 1 : 0) || b.rende - a.rende);
    return linhas;
  }

  /* reparte um valor pelas opções que mais rendem, respeitando teto e mínimo */
  function repartir(valor, ate, est, hj) {
    let resto = valor;
    const partes = [];
    for (const l of ranquear(valor, ate, est, hj)) {
      if (l.impede || resto < 1) continue;
      const q = Math.min(resto, l.livre);
      if (q < 1 || (l.o.minimo && q < l.o.minimo)) continue;
      const sim = simular(Object.assign({ valor: q, regra: regraOferta(l.o), venc: l.o.liquidez === 'vencimento' ? l.venc : null, de: hj, ate }, irOferta(l.o, hj)), est.ctx);
      partes.push({ o: l.o, valor: q, liquido: sim.liquido });
      resto -= q;
    }
    const ref = simular({ valor: valor - resto, regra: { idx: 'CDI', taxa: DEPOIS }, de: hj, ate }, est.ctx);
    const liquido = partes.reduce((s, x) => s + x.liquido, 0);
    return { partes, resto, liquido, ganho: liquido - (valor - resto), contra100: liquido - ref.liquido };
  }

  /* compara deixar cada aplicação onde está com trocar hoje, pagando IR e IOF agora */
  function trocas(est, ate, hj) {
    const lista = [], presas = [];
    const livre = new Map();
    for (const o of est.ofertas) livre.set(o.id, vaga(o, est.posicoes, est.ctx, hj));
    const itens = est.posicoes.map(p => ({ p, s: situacao(p, est.ctx, hj) })).filter(x => x.s.valor >= 10)
      .sort((a, b) => a.s.aa - b.s.aa || b.s.valor - a.s.valor);
    for (const { p, s } of itens) {
      if (s.presa) { presas.push({ p, s }); continue; }
      const sai = s.liquido == null ? s.valor : s.liquido;
      const ficar = simular({
        valor: s.valor, base: p.valorAplicado > 0 ? p.valorAplicado : s.valor, aplic: p.dataAplicacao || hj,
        regra: s.vencida && !s.campanha ? { idx: 'CDI', taxa: 0 } : regraDe(p), isento: p.isento, fixo: p.irFixo,
        venc: p.vencimento && !s.campanha ? p.vencimento : null, de: hj, ate
      }, est.ctx);
      let melhor = null;
      for (const l of ranquear(sai, ate, est, hj)) {
        if (l.impede || ligada(p, l.o) || livre.get(l.o.id) < sai) continue;
        const mover = simular(Object.assign({ valor: sai, regra: regraOferta(l.o), venc: l.o.liquidez === 'vencimento' ? l.venc : null, de: hj, ate }, irOferta(l.o, hj)), est.ctx);
        const ganho = mover.liquido - ficar.liquido;
        if (!melhor || ganho > melhor.ganho) melhor = { o: l.o, venc: l.venc, ganho, mover: mover.liquido };
      }
      /* ganho de centavos não vale o trabalho; sem a data da aplicação o imposto é desconhecido, então exige mais folga */
      if (melhor && melhor.ganho >= (s.liquido == null ? 5 : 1)) {
        livre.set(melhor.o.id, livre.get(melhor.o.id) - sai);
        lista.push(Object.assign({ p, s, sai, ficar: ficar.liquido, custo: s.liquido == null ? null : s.valor - s.liquido }, melhor));
      }
    }
    lista.sort((a, b) => b.ganho - a.ganho);
    return { lista, presas, total: lista.reduce((x, y) => x + y.ganho, 0), valor: lista.reduce((x, y) => x + y.s.valor, 0) };
  }

  /* ============ Tesouro Direto ============ */
  const CUSTODIA = 0.2;     // B3, % ao ano; no Tesouro Selic só sobre o que passa de R$ 10 mil
  /* a taxa do título no formato das taxas do app, já sem a custódia */
  function taxaTesouro(t, ctx) {
    if (t.idx === 'SELIC') return { idx: 'CDI', taxa: Math.round(emCDI((Math.pow(1 + ctx.cdi, 252) * (1 + t.taxa / 100) - 1) * 100, ctx) * 10) / 10 };
    return { idx: t.idx, taxa: Math.round(((1 + t.taxa / 100) / (1 + CUSTODIA / 100) - 1) * 10000) / 100 };
  }

  /* ============ Notas de 0 a 10: rendimento (contra o mercado), segurança (garantia) e liquidez ============
     Regras fixas e explicadas na tela; não é recomendação de investimento. */
  const IR_CLASSE = { diaria: 20, ate1: 20, '1a3': 17.5, '3mais': 15 };
  const ORDEM_CLASSE = { diaria: 0, ate1: 1, '1a3': 2, '3mais': 3 };
  const classeDias = d => d == null ? 'diaria' : d <= 360 ? 'ate1' : d <= 1080 ? '1a3' : '3mais';
  /* % do CDI de um CDB que deixaria o mesmo líquido: LCI, LCA e poupança pagam menos IR, então valem mais */
  function pctComparavel(aa, ir, ctx, classe) {
    const t = (IR_CLASSE[classe] || 20) / 100;
    const fica = ir.isento ? 1 : ir.fixo ? 1 - ir.fixo / 100 : 1 - t;
    return emCDI(aa * fica / (1 - t), ctx);
  }
  const SEM_IR = { isento: false, fixo: null };
  const ehLetra = tipo => tipo === 'LCI' || tipo === 'LCA';
  /* taxa que conta numa oferta do mercado: a típica (a do meio do que os clientes conseguiram, publicada pelo banco);
     sem ela, a única ou a máxima ("até") */
  const taxaReal = o => o.tipica != null ? o.tipica : o.taxa;
  const soMaxima = o => o.min != null && o.tipica == null;
  const textoOferta = o => (soMaxima(o) ? 'até ' : '') + textoTaxa(o.idx, taxaReal(o));
  function candMercado(o, ctx, hj) {
    const classe = o.resgate === 'diaria' ? 'diaria' : o.prazo, ir = ehLetra(o.tipo) ? irOferta({ letra: true }, hj) : SEM_IR;
    return { fonte: 'mercado', id: o.id, classe, carencia: o.resgate === 'carencia', ir, regra: { idx: o.idx, taxa: taxaReal(o) }, minimo: o.aplicMin || 0, banco: o.banco, tipo: o.tipo,
      nome: o.banco + ' · ' + o.tipo + ' ' + textoOferta(o), pct: pctComparavel(anual(o.idx, taxaReal(o), ctx), ir, ctx, classe) };
  }
  function candTesouro(t, ctx, hj) {
    const x = taxaTesouro(t, ctx), classe = t.idx === 'SELIC' ? 'diaria' : classeDias(dias(hj, t.venc));
    return { fonte: 'tesouro', id: t.nome, classe, ir: SEM_IR, regra: x, minimo: 0, banco: 'Tesouro Direto', nome: t.nome, venc: t.venc, mercadoDiario: t.idx !== 'SELIC',
      pct: pctComparavel(anual(x.idx, x.taxa, ctx), SEM_IR, ctx, classe) };
  }
  /* tudo o que dá para aplicar hoje: mercado (taxa única ou típica, sem promoção, vista nos últimos 7 dias), as suas taxas
     com vaga e o Tesouro. cfg.compararCom 'meus' (padrão): do mercado, só bancos onde você já tem dinheiro ou taxa salva;
     cfg.bancosFora: bancos que você não quer usar */
  function candidatos(est, hj) {
    const l = [], ctx = est.ctx, m = est.mercado || {}, cfg = est.cfg || {};
    const meus = [...new Set((est.posicoes || []).map(p => p.banco).concat((est.ofertas || []).map(o => o.banco)))];
    const meu = b => meus.some(x => mesmaMarca(x, b)), fora = b => (cfg.bancosFora || []).some(x => mesmaMarca(x, b));
    for (const o of m.ofertas || []) {
      if (o.promo || soMaxima(o) || fora(o.banco) || (o.em && dias(o.em, hj) > 7)) continue;
      const proprio = meu(o.banco);
      if (!proprio && cfg.compararCom !== 'todos') continue;
      const c = candMercado(o, ctx, hj);
      c.precisaConta = !proprio;
      l.push(c);
    }
    for (const o of est.ofertas || []) {
      if (o.disponivel === false || (o.fim && o.fim <= hj) || (o.abreAte && o.abreAte < hj) || fora(o.banco)) continue;
      const livre = vaga(o, est.posicoes, ctx, hj);
      if (livre < 1) continue;
      const classe = o.liquidez === 'vencimento' ? classeDias(o.prazoDias) : 'diaria', ir = irOferta(o, hj);
      l.push({ fonte: 'taxas', id: o.id, classe, ir, regra: regraOferta(o), minimo: o.minimo || 0, livre, oferta: o, banco: o.banco, produto: o.produto, garantia: o.garantia,
        nome: o.banco + ' · ' + o.produto + ' ' + textoTaxa(o.idx, o.taxa), pct: pctComparavel(anual(o.idx, o.taxa, ctx), ir, ctx, classe) });
    }
    if (!fora('Tesouro Direto')) for (const t of (m.tesouro && m.tesouro.titulos) || []) l.push(candTesouro(t, ctx, hj));
    return l.sort((a, b) => b.pct - a.pct);
  }
  /* último dia do mês, n meses depois do mês de s */
  const fimDoMes = (s, n) => dt(Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) + (n || 0), 1) / MS) - 1);
  /* o que mais rende com resgate igual ou mais fácil, que aceite o valor */
  const melhorPara = (cands, classe, valor, pular) =>
    cands.find(c => ORDEM_CLASSE[c.classe] <= ORDEM_CLASSE[classe] && !(c.minimo > valor) && !(pular && pular(c))) || null;

  const GARANTIA = { tesouro: 'Tesouro Nacional', fgc: 'FGC', conta: 'conta de pagamento (sem FGC)', sem: 'sem garantia' };
  function garantiaDe(x) {
    if (GARANTIA[x.garantia]) return { tipo: x.garantia, estimada: false };
    const t = ' ' + norm([x.banco, x.produto, x.nome, x.tipo].filter(Boolean).join(' ')) + ' ';
    if (/ tesouro /.test(t)) return { tipo: 'tesouro', estimada: false };
    if (/ (cri|cra|debentures?|fundos?|fii|acoes|cripto) /.test(t)) return { tipo: 'sem', estimada: true };
    if (/ (cdb|rdb|lci|lca|lc|lig|poupanca) /.test(t)) return { tipo: 'fgc', estimada: false };
    if (/ (saldo|conta|carteira) /.test(t)) return { tipo: 'conta', estimada: true };
    if (/ (cofrinhos?|caixinhas?|reservas?|porquinhos?) /.test(t)) return { tipo: 'fgc', estimada: true };
    return { tipo: null, estimada: true };
  }
  function notaSeguranca(g, noBanco) {
    const conf = g.estimada ? ' (pelo nome; confira no banco)' : '';
    if (g.tipo === 'tesouro') return { n: 10, texto: 'Garantia do Tesouro Nacional.' };
    if (g.tipo === 'fgc') {
      const cob = noBanco > 250000 ? 250000 / noBanco : 1;
      return { n: Math.round(2 + 6 * cob), texto: 'FGC cobre até R$ 250 mil por CPF nesta instituição' + (cob < 1 ? ': você passou do limite' : '') + conf + '.' };
    }
    if (g.tipo === 'conta') return { n: 7, texto: 'Saldo em conta de pagamento: sem FGC, mas por lei o dinheiro fica separado do da empresa' + conf + '.' };
    if (g.tipo === 'sem') return { n: 3, texto: 'Sem FGC e sem garantia do governo: depende só de quem emitiu' + conf + '.' };
    return { n: 5, texto: 'Garantia não informada: confira no banco e anote em Editar.' };
  }
  function notaLiquidez(tipo, d) {
    if (tipo === 'diaria') return { n: 10, texto: 'Sai a qualquer hora, sem perder o rendimento.' };
    if (tipo === 'mercado') return { n: 6, texto: 'Vende em qualquer dia útil, mas pelo preço do dia: antes do vencimento pode ganhar ou perder.' };
    if (tipo === 'carencia') return { n: 7, texto: 'Sai a qualquer hora depois da carência.' };
    const n = d == null ? 5 : d <= 30 ? 8 : d <= 90 ? 7 : d <= 180 ? 6 : d <= 365 ? 5 : d <= 730 ? 3 : 1;
    return { n, texto: 'Só sai no vencimento' + (d > 0 ? ', daqui a ' + d + (d === 1 ? ' dia' : ' dias') : '') + '.' };
  }
  /* 90% do CDI ou menos = 0; o melhor com o mesmo resgate = 10 */
  function notaRendimento(pct, melhor) {
    const topo = Math.max(melhor ? melhor.pct : 100, pct, 100);
    return { n: Math.round(Math.max(0, Math.min(10, (pct - 90) / (topo - 90) * 10))),
      texto: 'Rende como ' + num(pct, 0) + '% do CDI num CDB' + (!melhor ? '' : melhor.pct > pct + 0.5 ? '. Melhor com o mesmo resgate: ' + melhor.nome + ', ' + num(melhor.pct, 0) + '%' : '. Nada rende mais com o mesmo resgate') + '.' };
  }
  /* x = { pct, classe, liquidez ('diaria' | 'mercado' | 'carencia' | 'vencimento'), dias, garantia (objeto de garantiaDe) } */
  function notas(x, cands, valor, noBanco, pular) {
    const melhor = melhorPara(cands, x.classe, valor || 1000, pular);
    return { pct: x.pct, melhor, rend: notaRendimento(x.pct, melhor), seg: notaSeguranca(x.garantia, noBanco || 0), liq: notaLiquidez(x.liquidez, x.dias) };
  }
  /* notas de uma aplicação sua e se há coisa melhor para onde levar o dinheiro (já com o IR e o IOF de sair).
     A troca é medida em 1 ano e só ganha cor se render pelo menos R$ 20 (ou 0,5% do valor) a mais */
  function notasPosicao(p, est, hj, cands) {
    const ctx = est.ctx, s = situacao(p, ctx, hj), ate = soma(hj, 365);
    if (s.vencida && !s.campanha) return null;
    const d = p.vencimento && !s.campanha ? dias(hj, p.vencimento) : null;
    const classe = s.presa ? classeDias(d) : 'diaria';
    let noBanco = 0;
    for (const x of est.posicoes) if (mesmaMarca(x.banco, p.banco)) noBanco += situacao(x, ctx, hj).valor;
    const r = notas({ pct: pctComparavel(s.aa, { isento: !!p.isento, fixo: p.irFixo || null }, ctx, classe), classe, liquidez: s.presa ? 'vencimento' : 'diaria', dias: d, garantia: garantiaDe(p) },
      cands, s.valor, noBanco, c => c.oferta && ligada(p, c.oferta));
    r.cor = null;
    if (!s.presa && r.melhor && r.melhor.pct - r.pct >= 3 && s.valor >= 10) {
      const sai = s.liquido == null ? s.valor : s.liquido;
      const ficar = simular({
        valor: s.valor, base: p.valorAplicado > 0 ? p.valorAplicado : s.valor, aplic: p.dataAplicacao || hj, regra: regraDe(p),
        isento: p.isento, fixo: p.irFixo, venc: p.vencimento && !s.campanha ? p.vencimento : null, de: hj, ate }, ctx);
      const mover = simular(Object.assign({ valor: sai, regra: r.melhor.regra, de: hj, ate }, r.melhor.ir), ctx);
      r.ganho = mover.liquido - ficar.liquido; r.ate = ate;
      if (r.ganho >= Math.max(20, s.valor * 0.005)) r.cor = r.melhor.pct - r.pct >= 10 ? 'vermelho' : 'amarelo';
    }
    if (!r.cor && r.rend.n >= 8) r.cor = 'verde';
    return r;
  }

  g.Calc = {
    dn, dt, dataValida, hoje, fixarHoje, soma, dias, uteis, ehUtil, proximoUtil, notaData,
    brl, brl0, num, pct, fix, dataBR, mesAno, mesLongo, semana, falta, lerNumero, lerTaxa,
    aliqIOF, aliqIR, proximaFaixa, impostos, letraIsenta, irOferta, LETRAS_ISENTAS_ATE, IR_LETRAS, contexto, cdiEm, anual, emCDI, textoTaxa, evoluir,
    situacao, taxaImplicita, conferirTaxa, resumo, simular, projetar, cdiMedio, vaga, ligada, vencOferta, ranquear, repartir, trocas,
    norm, mesmaMarca, ehCampanha, regraDe, regraOferta, DEPOIS,
    taxaReal, soMaxima, textoOferta, CUSTODIA, taxaTesouro, classeDias, pctComparavel, candMercado, candTesouro, candidatos, melhorPara, garantiaDe, GARANTIA, notas, notasPosicao, fimDoMes
  };
})(typeof self !== 'undefined' ? self : this);
