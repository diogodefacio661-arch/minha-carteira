#!/usr/bin/env python3
"""Atualiza o taxas.json do aplicativo.

Fontes (públicas, gratuitas, sem login):
  - Banco Central (SGS): CDI diário, meta Selic e IPCA em 12 meses.
  - Open Finance Brasil, dados abertos: CDB, RDB, LCI e LCA publicados pelos bancos.

Só usa a biblioteca padrão do Python. Nenhum dado pessoal entra nem sai daqui.
Uso:  python atualizar_taxas.py [caminho/do/taxas.json]
"""
import concurrent.futures
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request

DIRETORIO = "https://data.directory.openbankingbrasil.org.br/participants"
FAMILIA = "opendata-investments_bank-fixed-incomes"
SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.%d/dados%s"
CABECALHO = {"User-Agent": "Mozilla/5.0 (atualizador de taxas)", "Accept": "application/json"}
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


def ler(url, tentativas=2):
    erro = None
    for _ in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=CABECALHO), timeout=TEMPO) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            erro = e
            if e.code in (401, 403, 404):
                break
        except Exception as e:  # rede fora, certificado, JSON ruim
            erro = e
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
    # taxa muito alta, ou faixa larga demais: costuma ser promoção ou caso negociado
    if idx == "CDI" and (mx > 130 or (mx > 115 and "min" in o and mx - o["min"] >= 30)):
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
        aa = ((1 + ind["cdiDia"] / 100 * o["taxa"] / 100) ** 252 - 1) * 100
    elif o["idx"] == "PRE":
        aa = o["taxa"]
    else:
        aa = ((1 + ind.get("ipca12", 4.5) / 100) * (1 + o["taxa"] / 100) - 1) * 100
    return aa / 0.825 if o["tipo"] in ("LCI", "LCA") else aa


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
    ofertas = enxugar(novas + sobra, ind)

    # duas marcas com o mesmo banco por trás (ex.: BTG) publicam a mesma lista
    vistos, unicas = set(), []
    for o in ofertas:
        k = (o["banco"].split()[0].lower(), o.get("emissor"), o["tipo"], o["idx"], o["taxa"], o["resgate"], o["prazo"])
        if k not in vistos:
            vistos.add(k)
            unicas.append(o)

    fontes.sort(key=lambda f: (not f["ok"], f["banco"].lower()))
    dados = {"versao": 1, "geradoEm": agora.isoformat(timespec="minutes"), "indices": ind, "fontes": fontes, "ofertas": unicas}
    tmp = saida + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"versao":1,"geradoEm":%s,\n"indices":%s,\n"fontes":[\n%s\n],\n"ofertas":[\n%s\n]}\n' % (
            json.dumps(dados["geradoEm"]), json.dumps(ind, ensure_ascii=False),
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
