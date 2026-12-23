/* Armazenamento no aparelho (IndexedDB), backup e atualização das taxas.
   Nada do que está aqui sai do aparelho: as únicas consultas são ao Banco Central e ao taxas.json do próprio app. */
(function (g) {
  'use strict';
  const C = g.Calc;
  const NOME = 'minha-carteira', VERSAO = 1;
  const LISTAS = ['posicoes', 'ofertas', 'lembretes'];

  /* ============ IndexedDB ============ */
  let conexao = null;
  function abrir() {
    if (!conexao) {
      conexao = new Promise((ok, erro) => {
        const r = indexedDB.open(NOME, VERSAO);
        r.onupgradeneeded = () => {
          for (const l of LISTAS) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' });
          if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv');
        };
        r.onsuccess = () => {
          r.result.onversionchange = () => { r.result.close(); conexao = null; };
          ok(r.result);
        };
        r.onerror = () => { conexao = null; erro(r.error); };
      });
    }
    return conexao;
  }
  async function transacao(lojas, modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
      const tx = db.transaction(lojas, modo);
      let saida;
      tx.oncomplete = () => ok(saida && 'result' in saida ? saida.result : undefined);
      tx.onerror = tx.onabort = () => erro(tx.error);
      saida = fn(tx);
    });
  }
  const todos = loja => transacao(loja, 'readonly', tx => tx.objectStore(loja).getAll());
  const salvar = (loja, obj) => transacao(loja, 'readwrite', tx => { tx.objectStore(loja).put(obj); });
  const apagar = (loja, id) => transacao(loja, 'readwrite', tx => { tx.objectStore(loja).delete(id); });
  const kv = chave => transacao('kv', 'readonly', tx => tx.objectStore('kv').get(chave));
  const guardar = (chave, valor) => transacao('kv', 'readwrite', tx => { tx.objectStore('kv').put(valor, chave); });

  const PADRAO = {
    diasAviso: 15, ordem: 'taxa', oculto: false, prazo: 90, ultimoBackup: null, dispensados: {},
    vistas: null, cores: {}, icsValores: true, icsAntes: true, icsCopom: true, avisar: false, avisados: {},
    cenario: 'focus', verLiquido: false, compararCom: 'meus', bancosFora: []
  };
  /* último recurso, só se não houver rede nem taxas.json: valores de 09/12/2026 */
  const INDICES = { cdiDia: 0.050788, cdiAno: 13.65, cdiMudancas: [['2026-09-17', 0.050788]], cdiAte: '2026-12-09', selic: 13.75, ipca12: 4.63 };

  async function tudo() {
    const [posicoes, ofertas, lembretes, cfg, ind, mercado, cdiMudou] = await Promise.all([
      todos('posicoes'), todos('ofertas'), todos('lembretes'), kv('cfg'), kv('indices'), kv('mercado'), kv('cdiMudou')]);
    const indices = ind || INDICES, config = Object.assign({}, PADRAO, cfg);
    const merc = Object.assign({ geradoEm: null, fontes: [], ofertas: [], tesouro: null, copom: null }, mercado);
    return {
      posicoes, ofertas: ofertas.map(o => limparOferta(o) || o), lembretes, cfg: config, ind: indices, mercado: merc, cdiMudou: cdiMudou || null,
      ctx: C.contexto(indices, merc.copom, config.cenario),          // projeções: CDI pelo Focus (ou parado)
      ctxHoje: C.contexto(indices, null, 'atual')                    // o mesmo, com o CDI parado no de hoje
    };
  }

  /* ============ Backup ============ */
  const novoId = () => g.crypto && g.crypto.randomUUID ? g.crypto.randomUUID().slice(0, 13) : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function montarBackup(est) {
    const cfg = Object.assign({}, est.cfg);
    delete cfg.avisados;
    return {
      app: 'minha-carteira', versao: 1, exportadoEm: new Date().toISOString(),
      posicoes: est.posicoes, ofertas: est.ofertas, lembretes: est.lembretes, config: cfg
    };
  }

  const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 120);
  const numOuNada = v => { const n = typeof v === 'string' ? C.lerNumero(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; };
  const dataOuNada = v => C.dataValida(v) ? v : null;
  const GARANTIAS = ['tesouro', 'fgc', 'conta', 'sem'];      // vazio = descobrir pelo nome

  function limparPosicao(p) {
    const idx = ['CDI', 'PRE', 'IPCA'].includes(p.idx) ? p.idx : 'CDI';
    const o = {
      id: txt(p.id, 40) || novoId(), banco: txt(p.banco, 40), emissor: txt(p.emissor, 60), produto: txt(p.produto, 60),
      idx, taxa: numOuNada(p.taxa), valor: numOuNada(p.valor), dataSaldo: dataOuNada(p.dataSaldo) || C.hoje(),
      valorAplicado: numOuNada(p.valorAplicado), dataAplicacao: dataOuNada(p.dataAplicacao),
      vencimento: dataOuNada(p.vencimento), tipoVenc: p.tipoVenc === 'campanha' ? 'campanha' : 'vencimento',
      liquidez: p.liquidez === 'vencimento' ? 'vencimento' : 'diaria',
      teto: numOuNada(p.teto), taxaAcima: numOuNada(p.taxaAcima), taxaDepois: numOuNada(p.taxaDepois),
      isento: !!p.isento, irFixo: !p.isento && numOuNada(p.irFixo) > 0 && numOuNada(p.irFixo) < 30 ? numOuNada(p.irFixo) : null,
      garantia: GARANTIAS.includes(p.garantia) ? p.garantia : '', ofertaId: txt(p.ofertaId, 40) || null, obs: txt(p.obs, 400)
    };
    if (p.conferencia && numOuNada(p.conferencia.valorDe) && dataOuNada(p.conferencia.de)) o.conferencia = { valorDe: p.conferencia.valorDe, de: p.conferencia.de };
    if (p.base && numOuNada(p.base.valor) > 0 && dataOuNada(p.base.data)) o.base = { valor: numOuNada(p.base.valor), data: p.base.data };
    if (p.ignorarTaxa) o.ignorarTaxa = true;
    return o.banco && o.produto && o.taxa != null && o.valor != null ? o : null;
  }
  function limparOferta(p) {
    const o = {
      id: txt(p.id, 40) || novoId(), banco: txt(p.banco, 40), produto: txt(p.produto, 60),
      idx: ['CDI', 'PRE', 'IPCA'].includes(p.idx) ? p.idx : 'CDI', taxa: numOuNada(p.taxa),
      teto: numOuNada(p.teto), minimo: numOuNada(p.minimo), prazoDias: numOuNada(p.prazoDias),
      fim: dataOuNada(p.fim), abreAte: dataOuNada(p.abreAte), taxaDepois: numOuNada(p.taxaDepois),
      liquidez: p.liquidez === 'vencimento' ? 'vencimento' : 'diaria',
      /* letra = LCI, LCA, CRI, CRA ou LIG: o IR depende da data da aplicação. Antes de existir o campo,
         "não paga IR" só servia para LCI e LCA: vira letra */
      letra: p.letra == null ? !!p.isento : !!p.letra, isento: p.letra == null ? false : !p.letra && !!p.isento,
      garantia: GARANTIAS.includes(p.garantia) ? p.garantia : '',
      disponivel: p.disponivel !== false, obs: txt(p.obs, 400), verificadaEm: dataOuNada(p.verificadaEm)
    };
    return o.banco && o.produto && o.taxa != null ? o : null;
  }
  function limparLembrete(p) {
    const o = { id: txt(p.id, 40) || novoId(), texto: txt(p.texto, 200), data: dataOuNada(p.data), feito: !!p.feito };
    return o.texto ? o : null;
  }

  /* confere um backup e devolve só o que presta; lança erro em português se não for um */
  function lerBackup(texto) {
    let j;
    try { j = JSON.parse(String(texto).replace(/^﻿/, '')); } catch (e) { throw new Error('O arquivo não é um backup deste app (não abriu como JSON).'); }
    if (!j || j.app !== 'minha-carteira' || !Array.isArray(j.posicoes)) throw new Error('O arquivo não é um backup deste app.');
    const pega = (lista, f) => (Array.isArray(lista) ? lista : []).map(x => x && typeof x === 'object' ? f(x) : null);
    const pos = pega(j.posicoes, limparPosicao), ofe = pega(j.ofertas, limparOferta), lem = pega(j.lembretes, limparLembrete);
    const bons = l => l.filter(Boolean);
    const cfg = {};
    if (j.config && typeof j.config === 'object') {
      for (const k of ['diasAviso', 'prazo']) if (numOuNada(j.config[k]) > 0) cfg[k] = numOuNada(j.config[k]);
      if (j.config.compararCom === 'todos' || j.config.compararCom === 'meus') cfg.compararCom = j.config.compararCom;
      if (j.config.cenario === 'atual' || j.config.cenario === 'focus') cfg.cenario = j.config.cenario;
      for (const k of ['verLiquido', 'icsCopom', 'icsValores', 'icsAntes']) if (typeof j.config[k] === 'boolean') cfg[k] = j.config[k];
      if (Array.isArray(j.config.bancosFora)) cfg.bancosFora = j.config.bancosFora.map(b => txt(b, 40)).filter(Boolean).slice(0, 50);
      if (j.config.cores && typeof j.config.cores === 'object') {
        cfg.cores = {};
        for (const k of Object.keys(j.config.cores)) { const n = numOuNada(j.config.cores[k]); if (n >= 0 && n <= 8) cfg.cores[C.norm(k)] = n; }
      }
    }
    return {
      posicoes: bons(pos), ofertas: bons(ofe), lembretes: bons(lem), cfg,
      ruins: [pos, ofe, lem].reduce((s, l) => s + l.filter(x => !x).length, 0),
      total: bons(pos).reduce((s, p) => s + p.valor, 0), exportadoEm: j.exportadoEm || null
    };
  }

  /* modo 'trocar' apaga o que havia; 'juntar' só acrescenta ou atualiza */
  function importar(dados, modo, cfg) {
    return transacao(LISTAS.concat('kv'), 'readwrite', tx => {
      for (const l of LISTAS) {
        const loja = tx.objectStore(l);
        if (modo === 'trocar') loja.clear();
        for (const o of dados[l]) loja.put(o);
      }
      tx.objectStore('kv').put(cfg, 'cfg');
    });
  }
  const apagarTudo = () => transacao(LISTAS.concat('kv'), 'readwrite', tx => { for (const l of LISTAS.concat('kv')) tx.objectStore(l).clear(); });

  /* ============ Taxas ============ */
  async function buscarJson(url, ms) {
    const c = new AbortController();
    const relogio = setTimeout(() => c.abort(), ms || 15000);
    try {
      const r = await fetch(url, { signal: c.signal, cache: 'no-store', credentials: 'omit' });
      if (!r.ok) throw new Error('resposta ' + r.status);
      return await r.json();
    } finally { clearTimeout(relogio); }
  }
  const sgs = (serie, fim) => 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + serie + '/dados' + fim;
  const iso = d => d.slice(6, 10) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2);

  async function doBancoCentral() {
    const hj = C.hoje();
    const de = C.dataBR(C.soma(hj, -430)), ate = C.dataBR(hj), recente = C.dataBR(C.soma(hj, -7));
    const [cdi, selic, ipca] = await Promise.allSettled([
      buscarJson(sgs(12, '?formato=json&dataInicial=' + de + '&dataFinal=' + ate)),
      buscarJson(sgs(432, '?formato=json&dataInicial=' + recente + '&dataFinal=' + ate)),
      buscarJson(sgs(13522, '/ultimos/1?formato=json'))
    ]);
    if (cdi.status !== 'fulfilled' || !Array.isArray(cdi.value) || !cdi.value.length) throw new Error('Banco Central não respondeu');
    const mud = [];
    let ultimo = null;
    for (const x of cdi.value) {
      const v = Number(x.valor);
      if (!(v > 0 && v < 0.2)) continue;
      if (v !== ultimo) { mud.push([iso(x.data), v]); ultimo = v; }
    }
    if (ultimo == null) throw new Error('CDI fora do esperado');
    const ind = { cdiDia: ultimo, cdiAno: Math.round((Math.pow(1 + ultimo / 100, 252) - 1) * 10000) / 100, cdiMudancas: mud, cdiAte: iso(cdi.value[cdi.value.length - 1].data) };
    if (selic.status === 'fulfilled' && selic.value.length) ind.selic = Number(selic.value[selic.value.length - 1].valor);
    if (ipca.status === 'fulfilled' && ipca.value.length) ind.ipca12 = Number(ipca.value[ipca.value.length - 1].valor);
    return ind;
  }

  /* busca o CDI no Banco Central e as ofertas no taxas.json. Devolve o que mudou. */
  async function atualizarTaxas() {
    const antes = await kv('indices');
    const [bc, tx] = await Promise.allSettled([doBancoCentral(), buscarJson('taxas.json', 20000)]);
    const res = { bancoCentral: bc.status === 'fulfilled', mercado: false, cdiMudou: null };
    const doArquivo = tx.status === 'fulfilled' && tx.value && tx.value.indices ? tx.value.indices : null;
    let ind = bc.status === 'fulfilled' ? bc.value : null;
    /* sem Banco Central: usa o arquivo, se for mais novo que o que já está no aparelho */
    if (!ind && doArquivo && (!antes || (doArquivo.cdiAte || '') > (antes.cdiAte || ''))) ind = doArquivo;
    if (ind) {
      const base = Object.assign({}, INDICES, doArquivo, antes);
      for (const k of ['selic', 'ipca12']) if (ind[k] == null) ind[k] = base[k];
      ind.lidoEm = new Date().toISOString();
      if (antes && antes.cdiAno && Math.abs(antes.cdiAno - ind.cdiAno) >= 0.01) {
        res.cdiMudou = { em: C.hoje(), de: antes.cdiAno, para: ind.cdiAno, selicDe: antes.selic, selicPara: ind.selic };
        await guardar('cdiMudou', res.cdiMudou);
      }
      await guardar('indices', ind);
    }
    if (tx.status === 'fulfilled' && Array.isArray(tx.value && tx.value.ofertas) && tx.value.ofertas.length) {
      const v = tx.value, velho = (await kv('mercado')) || {};
      await guardar('mercado', { geradoEm: v.geradoEm, fontes: v.fontes || [], ofertas: v.ofertas, tesouro: v.tesouro || velho.tesouro || null, copom: v.copom || velho.copom || null });
      res.mercado = true;
    }
    await guardar('ultimaBusca', { em: Date.now(), ok: res.bancoCentral });
    return res;
  }

  g.Dados = { tudo, salvar, apagar, kv, guardar, novoId, montarBackup, lerBackup, importar, apagarTudo, atualizarTaxas, limparPosicao, limparOferta, limparLembrete, PADRAO };
})(typeof self !== 'undefined' ? self : this);
