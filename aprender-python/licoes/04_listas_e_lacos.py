# =====================================================================
# LIÇÃO 04 — Listas e laços (for / while)
# =====================================================================
#     qtds = [120, 80, 45]
#     qtds[0]          -> 120
#     qtds.append(30)  -> agora [120, 80, 45, 30]
#     len(qtds)        -> 4
#     sum(qtds), max(qtds), min(qtds), sorted(qtds)
#
#     for q in qtds:           # passa por cada item
#         print(q)
#
#     for i in range(3):       # 0, 1, 2
#         print(i)
#
# Montar uma lista nova filtrando:
#     grandes = []
#     for q in qtds:
#         if q > 50:
#             grandes.append(q)
#
# Atalho (list comprehension) — mesmo resultado:
#     grandes = [q for q in qtds if q > 50]
# =====================================================================


def total_do_dia(quantidades):
    """Soma de todas as quantidades. Faça com um for (sem usar sum())
    para treinar. Ex.: total_do_dia([10, 20, 5]) -> 35"""
    raise NotImplementedError


def ops_grandes(quantidades, limite):
    """Devolva uma lista só com as quantidades MAIORES que o limite,
    na mesma ordem. Ex.: ops_grandes([10, 200, 50, 300], 100) -> [200, 300]"""
    raise NotImplementedError


def media(quantidades):
    """Média das quantidades. Se a lista estiver vazia, devolva 0."""
    raise NotImplementedError


def grade(tamanhos, qtd_por_tamanho):
    """Monte uma lista de textos "<tam>:<qtd>" para cada tamanho.
    Ex.: grade(["P", "M"], 10) -> ["P:10", "M:10"]"""
    raise NotImplementedError
