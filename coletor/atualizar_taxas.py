#!/usr/bin/env python3
"""Atualiza o taxas.json do aplicativo.

Fontes (públicas, gratuitas, sem login):
  - Banco Central (SGS): CDI diário, meta Selic e IPCA em 12 meses.
  - Banco Central (Focus): mediana do mercado para a Selic em cada reunião do Copom.
  - Open Finance Brasil, dados abertos: CDB, RDB, LCI e LCA publicados pelos bancos.
  - Tesouro Transparente, dados abertos: taxas de compra do Tesouro Direto.

Só usa a biblioteca padrão do Python. Nenhum dado pessoal entra nem sai daqui.
Uso:  python atualizar_taxas.py [caminho/do/taxas.json]
"""
import concurrent.futures
import datetime as dt
import hashlib
import json
import os
import re
import ssl
import sys
import time
import unicodedata
import urllib.error
import urllib.request

DIRETORIO = "https://data.directory.openbankingbrasil.org.br/participants"
FAMILIA = "opendata-investments_bank-fixed-incomes"
SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.%d/dados%s"
FOCUS = ("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoSelic"
         "?$top=80&$orderby=Data%20desc&$format=json&$filter=baseCalculo%20eq%200&$select=Data,Reuniao,Mediana")
TESOURO = ("https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3"
           "/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv")
# Dia da decisão (2º dia) de cada reunião do Copom. 2027: Comunicado BCB 45.452, de 23/06/2026.
# Em junho de 2027 sai o calendário de 2028: acrescentar aqui. Sem ele, 2028 é estimado (mesma semana do ano).
COPOM = {"R1/2027": "2027-01-27", "R2/2027": "2027-03-17", "R3/2027": "2027-04-28", "R4/2027": "2027-06-16",
         "R5/2027": "2027-08-04", "R6/2027": "2027-09-22", "R7/2027": "2027-10-27", "R8/2027": "2027-12-08"}
# Títulos do Tesouro Direto que entram na comparação (Renda+, Educa+ e IGP-M ficam de fora).
TIPO_TD = {"Tesouro Selic": "SELIC", "Tesouro Prefixado": "PRE", "Tesouro Prefixado com Juros Semestrais": "PRE",
           "Tesouro IPCA+": "IPCA", "Tesouro IPCA+ com Juros Semestrais": "IPCA"}
CABECALHO = {"User-Agent": "Mozilla/5.0 (atualizador de taxas)", "Accept": "application/json"}
# Raiz SSL da ICP-Brasil (v10, do ITI): Inter, Caixa, Bradesco e outros usam, e o Python não traz.
# Só entra quando o certificado comum falha, e só se o arquivo tiver esta impressão digital.
RAIZ_BR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icp-brasil-v10.pem")
RAIZ_BR_SHA256 = "6e0bff069a26994c15de2c4888cc54af84882e5495b7fbf66be9ccffec7489f6"
TEMPO = 20                # segundos por consulta
PAGINAS = 12              # no máximo, por banco
GUARDAR_DIAS = 20         # oferta de banco que não respondeu some depois disso
POR_GRUPO = 18            # ofertas por grupo (indexador + resgate + prazo)

# Marcas que não servem para pessoa física comum ou que repetem outra marca.
FORA = re.compile(r"empresas|corporate|jur[ií]dica|\bciti|citibank|\buber\b|\bwhg\b|azimut|monte bravo|modalmais|\basa\b", re.I)
# Bancos sempre mantidos por inteiro na lista (nomes públicos, só para não serem cortados).
PRIORITARIOS = ("neon", "mercado pago", "recargapay", "99pay")

# Nome curto de quem publica com nome comprido.
APELIDO = {
    "banco xp s.a.": "XP", "banco xp s.a. (rico)": "Rico", "banco bmg s.a": "BMG", "banco santander pessoa fisica": "Santander",
    "banco do nordeste do brasil s.a.": "Banco do Nordeste", "banco inter pf": "Inter", "midway s.a.": "Midway", "btg banking": "BTG",
    "btg investimentos": "BTG", "bradesco pessoa fisica": "Bradesco", "banco digio": "Digio", "banco safra": "Safra", "banco pan": "PAN",
    "banco mercantil": "Mercantil", "banco guanabara": "Guanabara", "banco brb": "BRB", "banco bv": "BV", "clear corretora": "Clear",
    "sisprime do brasil": "Sisprime", "stone e ton": "Stone",
}
# Emissor que é o próprio banco com outro nome: não precisa aparecer.
PROPRIO = re.compile(r"safrabm|^nu |^confed|cooperativo sicr|picpay|digio|^stone|mercado cr|santander|^neon|^xp$", re.I)

INDEXADOR = {"CDI": "CDI", "DI": "CDI", "PRE_FIXADO": "PRE", "IPCA": "IPCA"}
RESGATE = {"DIARIA": "diaria", "DIARIA_PRAZO_CARENCIA": "carencia", "DATA_VENCIMENTO": "vencimento"}
PRAZO = {"1_360": "ate1", "361_1080": "1a3", "1081+": "3mais"}
# Faixa aceitável da taxa já em %, por indexador: o que cair fora é erro de cadastro do banco.
FAIXA = {"CDI": (85.0, 250.0), "PRE": (6.0, 22.0), "IPCA": (3.0, 14.0)}


def contexto_br():
    """Conexão segura que também aceita a raiz da ICP-Brasil, conferida pela impressão digital."""
    with open(RAIZ_BR, encoding="ascii") as f:
        pem = f.read()
    pem = pem[pem.index("-----BEGIN"):]
    if hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).hexdigest() != RAIZ_BR_SHA256:
        raise RuntimeError("raiz da ICP-Brasil não confere")
    ctx = ssl.create_default_context()
    ctx.load_verify_locations(cadata=pem)
    return ctx


def ler(url, tentativas=2, texto=False, tempo=TEMPO):
    erro, contexto, feitas = None, None, 0
    while feitas < tentativas:
        feitas += 1
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=CABECALHO), timeout=tempo, context=contexto) as r:
                bruto = r.read()
                return bruto.decode("latin-1") if texto else json.loads(bruto.decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            erro = e
            if e.code in (401, 403, 404):
                break
        except Exception as e:  # rede fora, certificado, JSON ruim
            erro = e
            if contexto is None and isinstance(getattr(e, "reason", None), ssl.SSLCertVerificationError):
                contexto, feitas = contexto_br(), feitas - 1      # banco com certificado da ICP-Brasil: tenta de novo com a raiz dela
                continue
        time.sleep(1)
    raise RuntimeError(str(erro)[:120])


def data_br(txt):
    d, m, a = txt.split("/")
    return "%s-%s-%s" % (a, m, d)


def sem_acento(txt):
    return "".join(c for c in unicodedata.normalize("NFD", txt or "") if unicodedata.category(c) != "Mn").lower().strip()


def indices(hoje):
    br = lambda d: d.strftime("%d/%m/%Y")
    serie = ler(SGS % (12, "?formato=json&dataInicial=%s&dataFinal=%s" % (br(hoje - dt.timedelta(days=420)), br(hoje))))
    mud, anterior = [], None
    for x in serie:
        v = float(x["valor"])
        if v != anterior:
            mud.append([data_br(x["data"]), v])
            anterior = v
    if not mud or not 0 < anterior < 0.2:
        raise RuntimeError("CDI fora do esperado")
    saida = {
        "cdiDia": anterior,
        "cdiAno": round(((1 + anterior / 100) ** 252 - 1) * 100, 2),
        "cdiMudancas": mud,
        "cdiAte": data_br(serie[-1]["data"]),
    }
    try:
        s = ler(SGS % (432, "?formato=json&dataInicial=%s&dataFinal=%s" % (br(hoje - dt.timedelta(days=7)), br(hoje))))
        saida["selic"] = float(s[-1]["valor"])
    except Exception as e:
        print("  aviso: Selic não veio (%s)" % e)
    try:
        i = ler(SGS % (13522, "/ultimos/1?formato=json"))
        saida["ipca12"] = float(i[-1]["valor"])
        saida["ipcaRef"] = data_br(i[-1]["data"])[:7]
    except Exception as e:
        print("  aviso: IPCA não veio (%s)" % e)
    return saida


def copom(hoje):
    """Próximas reuniões do Copom com a mediana do Focus para a Selic. Sem Focus, só as datas."""
    focus, em = {}, None
    try:
        v = ler(FOCUS).get("value") or []
        em = v[0]["Data"] if v else None
        focus = {x["Reuniao"]: float(x["Mediana"]) for x in v if x["Data"] == em and x.get("Mediana")}
    except Exception as e:
        print("  aviso: Focus não veio (%s)" % e)
    datas = dict(COPOM)
    for r in focus:                       # reunião sem data oficial: mesma semana do ano anterior
        if r not in datas:
            n, ano = r[1:].split("/")
            antes = COPOM.get("R%s/%d" % (n, int(ano) - 1))
            if antes:
                datas[r] = (dt.date.fromisoformat(antes) + dt.timedelta(days=364)).isoformat()
    lista = []
    for r, d in datas.items():
        if d < hoje.isoformat():
            continue
        x = {"reuniao": r, "data": d}
        if r in focus:
            x["selic"] = focus[r]
        if r not in COPOM:
            x["estimada"] = 1
        lista.append(x)
    lista.sort(key=lambda x: x["data"])
    return {"focusEm": em, "reunioes": lista}


def tesouro(hoje):
    """Taxas de compra do Tesouro Direto no último dia publicado."""
    linhas = [l.split(";") for l in ler(TESOURO, texto=True, tempo=90).splitlines()[1:]]
    linhas = [l for l in linhas if len(l) >= 6 and l[0].strip() in TIPO_TD]
    if not linhas:
        raise RuntimeError("arquivo sem títulos")
    data = max(data_br(l[2].strip()) for l in linhas)
    corte = (dt.date.fromisoformat(data) + dt.timedelta(days=365)).isoformat()
    titulos = []
    for l in linhas:
        if data_br(l[2].strip()) != data:
            continue
        venc = data_br(l[1].strip())
        taxa, pu = numero(l[3].replace(",", ".")), numero(l[5].replace(",", "."))
        if venc < corte or taxa is None or not pu:   # perto do vencimento costuma estar só para resgate
            continue
        nome = l[0].strip()
        t = {"nome": nome + " " + venc[:4], "idx": TIPO_TD[nome], "venc": venc, "taxa": taxa, "pu": pu}
        if "Juros Semestrais" in nome:
            t["juros"] = 1
        titulos.append(t)
    ordem = {"SELIC": 0, "PRE": 1, "IPCA": 2}
    titulos.sort(key=lambda t: (ordem[t["idx"]], "juros" in t, t["venc"]))
    if not titulos:
        raise RuntimeError("nenhum título à venda")
    return {"data": data, "titulos": titulos}


def enderecos():
    """Endereço da lista de renda fixa de cada banco, pelo diretório oficial."""
    achados = {}
    for org in ler(DIRETORIO, 3):
        for s in org.get("AuthorisationServers") or []:
            nome = (s.get("CustomerFriendlyName") or org.get("OrganisationName") or "").strip()
            if not nome or FORA.search(nome):
                continue
            nome = APELIDO.get(sem_acento(nome), nome)
            for a in s.get("ApiResources") or []:
                if a.get("ApiFamilyType") != FAMILIA:
                    continue
                for e in a.get("ApiDiscoveryEndpoints") or []:
                    u = e.get("ApiEndpoint") or ""
                    if u.startswith("https://"):
                        achados.setdefault(u, nome)
    return achados


def numero(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def limpar_emissor(txt):
    txt = re.sub(r"\s+", " ", (txt or "").strip())
    txt = re.sub(r"\s*[-–]?\s*(cr[eé]dito,? financiamento e investimento|sociedade de cr[eé]d.*|sociedad.*|banco m[uú]ltipl.*|soc\.? ?cr[eé]d.*)\b.*$", "", txt, flags=re.I)
    txt = re.sub(r"\s+(s\.?/?a\.?|ltda\.?)$", "", txt, flags=re.I).strip(" -.,")
    if txt.isupper():
        txt = " ".join(p.lower() if p in ("DE", "DA", "DO", "DAS", "DOS", "E") else p if len(p) <= 3 else p.capitalize() for p in txt.split())
    return txt[:40]


def taxa_tipica(r, lo, hi):
    """A taxa do meio do que os clientes conseguiram de fato. O banco publica 4 faixas, cada uma com
    a mediana (value) e o percentual das operações (operationRate); None se ele não preencheu direito."""
    fx = [(v * 100, q) for v, q in ((numero(p.get("value")), numero(p.get("operationRate"))) for p in r.get("prices") or []) if v is not None and q]
    total = sum(q for _, q in fx)
    if not 0.9 <= total <= 1.15:
        return None
    acum = 0
    for v, q in sorted(fx):
        acum += q
        if acum >= total / 2:
            return round(v, 2) if lo <= v <= hi else None


def taxa_real(o):
    return o.get("tipica", o["taxa"])


def normalizar(nome, reg):
    tipo = reg.get("investmentType")
    ind = reg.get("index") or {}
    idx = INDEXADOR.get(ind.get("indexer"))
    cond = reg.get("investmentConditions") or {}
    if tipo not in ("CDB", "RDB", "LCI", "LCA") or not idx:
        return None
    if reg.get("targetAudience") == "PESSOA_JURIDICA":
        return None
    r = ind.get("issueRemunerationRate") or {}
    mn, mx = numero(r.get("minimum")), numero(r.get("maximum"))
    if mx is None or mx <= 0:
        return None
    mx = round(mx * 100, 3)
    mn = round(mn * 100, 3) if mn else None
    lo, hi = FAIXA[idx]
    if not lo <= mx <= hi:
        return None
    if mn is not None and (mn < lo or mn > mx):
        mn = None
    o = {
        "banco": nome,
        "emissor": limpar_emissor(reg.get("issuerInstitutionName")),
        "tipo": tipo,
        "idx": idx,
        "taxa": mx,
        "resgate": RESGATE.get(cond.get("redemptionTerm"), "vencimento"),
        "prazo": PRAZO.get(cond.get("expirationPeriod"), "1a3"),
    }
    # taxa única = o banco publicou mínimo e máximo iguais; senão é "até"
    if mn is not None and mn < mx:
        o["min"] = mn
    elif mn is None:
        o["min"] = 0
    # quando é "até", guarda também a taxa típica
    t = taxa_tipica(r, lo, hi) if "min" in o else None
    if t is not None and t <= mx + 0.01:
        o["tipica"] = t
    # taxa muito alta, ou faixa larga demais sem a típica: costuma ser promoção ou caso negociado
    if idx == "CDI" and (taxa_real(o) > 130 or (t is None and mx > 115 and "min" in o and mx - o["min"] >= 30)):
        o["promo"] = 1
    ap = numero(cond.get("minimumAmount"))
    if ap and ap > 1:
        o["aplicMin"] = round(ap, 2)
    if not o["emissor"] or PROPRIO.search(o["emissor"]) or sem_acento(nome).split()[0] in sem_acento(o["emissor"]):
        o.pop("emissor")
    chave = "|".join(str(o.get(k, "")) for k in ("banco", "emissor", "tipo", "idx", "taxa", "resgate", "prazo"))
    o["id"] = hashlib.sha1(chave.encode()).hexdigest()[:10]
    return o


def ofertas_do_banco(url, nome):
    sep = "&" if "?" in url else "?"
    lista, total = {}, 1
    pagina = 1
    while pagina <= min(total, PAGINAS):
        j = ler("%s%spage=%d&page-size=1000" % (url, sep, pagina), 1)
        for reg in j.get("data") or []:
            o = normalizar(nome, reg)
            if not o:
                continue
            velha = lista.get(o["id"])
            if not velha or o.get("aplicMin", 0) < velha.get("aplicMin", 0):
                lista[o["id"]] = o
        total = int((j.get("meta") or {}).get("totalPages") or 1)
        pagina += 1
    return list(lista.values())


def valor_comparavel(o, ind):
    """Taxa anual bruta equivalente, só para ordenar e cortar a lista."""
    if o["idx"] == "CDI":
        aa = ((1 + ind["cdiDia"] / 100 * taxa_real(o) / 100) ** 252 - 1) * 100
    elif o["idx"] == "PRE":
        aa = taxa_real(o)
    else:
        aa = ((1 + ind.get("ipca12", 4.5) / 100) * (1 + taxa_real(o) / 100) - 1) * 100
    return aa / 0.825 if o["tipo"] in ("LCI", "LCA") else aa


def marcar_promo(todas, ind):
    """Prefixado ou IPCA+ que paga mais de 130% do CDI (antes do IR) também costuma ser promoção ou caso negociado."""
    teto = ind["cdiAno"] * 1.3
    for o in todas:
        if o["idx"] == "PRE":
            aa = taxa_real(o)
        elif o["idx"] == "IPCA":
            aa = ((1 + ind.get("ipca12", 4.5) / 100) * (1 + taxa_real(o) / 100) - 1) * 100
        else:
            continue
        if aa > teto:
            o["promo"] = 1


def enxugar(todas, ind):
    """Fica com a melhor de cada banco por grupo e com as POR_GRUPO melhores de cada grupo."""
    melhores = {}
    for o in todas:
        pri = sem_acento(o["banco"]) in PRIORITARIOS
        ch = (o["banco"], o["tipo"], o["idx"], o["resgate"], o["prazo"], o.get("promo", 0), o["taxa"] if pri else 0)
        if ch not in melhores or valor_comparavel(o, ind) > valor_comparavel(melhores[ch], ind):
            melhores[ch] = o
    grupos = {}
    for o in melhores.values():
        g = (o["idx"], o["tipo"] in ("LCI", "LCA"), o["resgate"] == "vencimento", o["prazo"])
        grupos.setdefault(g, []).append(o)
    fim = []
    for g in grupos.values():
        g.sort(key=lambda o: -valor_comparavel(o, ind))
        n = 0
        for o in g:
            pri = sem_acento(o["banco"]) in PRIORITARIOS
            if pri or n < POR_GRUPO:
                fim.append(o)
                n += 0 if pri else 1
    fim.sort(key=lambda o: (-valor_comparavel(o, ind), o["banco"], o["id"]))
    return fim


def main():
    aqui = os.path.dirname(os.path.abspath(__file__))
    saida = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(os.path.dirname(aqui), "taxas.json")
    agora = dt.datetime.now(dt.timezone(dt.timedelta(hours=-3)))
    hoje = agora.date()
    try:
        with open(saida, encoding="utf-8") as f:
            antigo = json.load(f)
    except Exception:
        antigo = {}

    try:
        ind = indices(hoje)
        print("Banco Central: CDI %.2f%% a.a., Selic %s%%, IPCA 12m %s%%" % (ind["cdiAno"], ind.get("selic"), ind.get("ipca12")))
        for k in ("selic", "ipca12", "ipcaRef"):
            if k not in ind and k in antigo.get("indices", {}):
                ind[k] = antigo["indices"][k]
    except Exception as e:
        ind = antigo.get("indices")
        print("Banco Central não respondeu (%s); mantido o que já havia." % e)
        if not ind:
            sys.exit("Sem CDI: nada foi gravado.")

    try:
        cop = copom(hoje)
        prox = [r for r in cop["reunioes"] if "selic" in r][:1]
        print("Copom: %d reuniões à frente; Focus de %s%s" % (len(cop["reunioes"]), cop["focusEm"],
              ", próxima %s → %s%%" % (prox[0]["data"], prox[0]["selic"]) if prox else ""))
    except Exception as e:
        cop = antigo.get("copom")
        print("Copom não montou (%s); mantido o que já havia." % e)
    try:
        td = tesouro(hoje)
        print("Tesouro Direto: %d títulos de %s" % (len(td["titulos"]), td["data"]))
    except Exception as e:
        td = antigo.get("tesouro")
        print("Tesouro Direto não respondeu (%s); mantido o que já havia." % e)

    novas, fontes = [], []
    try:
        ends = enderecos()
    except Exception as e:
        ends = {}
        print("Diretório do Open Finance não respondeu (%s)." % e)
    with concurrent.futures.ThreadPoolExecutor(10) as ex:
        futuros = {ex.submit(ofertas_do_banco, u, n): (u, n) for u, n in ends.items()}
        for fut in concurrent.futures.as_completed(futuros):
            nome = futuros[fut][1]
            try:
                lista = fut.result()
                novas += lista
                fontes.append({"banco": nome, "ok": True, "qtd": len(lista), "em": hoje.isoformat()})
            except Exception as e:
                fontes.append({"banco": nome, "ok": False, "qtd": 0, "em": hoje.isoformat(), "erro": str(e)[:60]})

    # banco que falhou hoje mantém o que tinha, por alguns dias
    vieram = {f["banco"] for f in fontes if f["ok"] and f["qtd"]}
    limite = (hoje - dt.timedelta(days=GUARDAR_DIAS)).isoformat()
    for o in novas:
        o["em"] = hoje.isoformat()
    sobra = [o for o in antigo.get("ofertas", []) if o["banco"] not in vieram and o.get("em", "") >= limite]
    marcar_promo(novas + sobra, ind)
    ofertas = enxugar(novas + sobra, ind)

    # duas marcas com o mesmo banco por trás (ex.: BTG) publicam a mesma lista
    vistos, unicas = set(), []
    for o in ofertas:
        k = (o["banco"].split()[0].lower(), o.get("emissor"), o["tipo"], o["idx"], o["taxa"], o["resgate"], o["prazo"])
        if k not in vistos:
            vistos.add(k)
            unicas.append(o)

    fontes.sort(key=lambda f: (not f["ok"], f["banco"].lower()))
    tmp = saida + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"versao":1,"geradoEm":%s,\n"indices":%s,\n"copom":%s,\n"tesouro":%s,\n"fontes":[\n%s\n],\n"ofertas":[\n%s\n]}\n' % (
            json.dumps(agora.isoformat(timespec="minutes")), json.dumps(ind, ensure_ascii=False),
            json.dumps(cop, ensure_ascii=False), json.dumps(td, ensure_ascii=False),
            ",\n".join(json.dumps(x, ensure_ascii=False) for x in fontes),
            ",\n".join(json.dumps(x, ensure_ascii=False) for x in unicas)))
    with open(tmp, encoding="utf-8") as f:
        json.load(f)  # só troca o arquivo se o novo estiver perfeito
    os.replace(tmp, saida)
    ok = sum(1 for f in fontes if f["ok"])
    print("Open Finance: %d de %d bancos responderam; %d taxas guardadas em %s" % (ok, len(fontes), len(unicas), os.path.basename(saida)))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()
