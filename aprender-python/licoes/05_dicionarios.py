# =====================================================================
# LIÇÃO 05 — Dicionários (chave -> valor)
# =====================================================================
#     op = {"numero": 1234, "produto": "Bermuda", "qtd": 80}
#     op["produto"]             -> "Bermuda"
#     op["qtd"] = 90            (altera)
#     op["cor"] = "Azul"        (cria chave nova)
#     op.get("tecido", "-")     -> "-"   (valor padrão se não existir)
#     "qtd" in op               -> True
#
#     for chave, valor in op.items():
#         print(chave, valor)
#
# Contagem (padrão muito útil):
#     contagem = {}
#     for cor in ["Azul", "Preto", "Azul"]:
#         contagem[cor] = contagem.get(cor, 0) + 1
#     # {"Azul": 2, "Preto": 1}
#
# Lista de dicionários = uma "planilha" em memória:
#     ops = [{"numero": 1, "qtd": 50}, {"numero": 2, "qtd": 70}]
# =====================================================================


def pecas_por_cor(cores):
    """Recebe uma lista de cores (uma por peça) e devolve um dicionário
    cor -> quantidade. Ex.: ["Azul", "Preto", "Azul"] -> {"Azul": 2, "Preto": 1}"""
    raise NotImplementedError


def total_por_setor(ops):
    """Cada op é um dicionário com "setor" e "qtd".
    Devolva um dicionário setor -> soma das qtd.
    Ex.: [{"setor": "corte", "qtd": 10}, {"setor": "costura", "qtd": 5},
          {"setor": "corte", "qtd": 3}] -> {"corte": 13, "costura": 5}"""
    raise NotImplementedError


def buscar_op(ops, numero):
    """Devolva o dicionário cuja chave "numero" seja igual a 'numero'.
    Se não achar, devolva None."""
    raise NotImplementedError


def produto_mais_produzido(ops):
    """Cada op tem "produto" e "qtd". Some por produto e devolva o NOME
    do produto com maior total. (Dica: reaproveite a ideia de cima e
    depois max(d, key=d.get))"""
    raise NotImplementedError
