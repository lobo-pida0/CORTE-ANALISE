# =====================================================================
# LIÇÃO 06 — Funções de verdade
# =====================================================================
# Parâmetro com valor padrão:
#     def aproveitamento(usado, total, casas=1):
#         return round(usado / total * 100, casas)
#
#     aproveitamento(80, 100)          -> 80.0
#     aproveitamento(80, 100, casas=0) -> 80.0
#
# Devolver mais de um valor (vira uma tupla):
#     def minmax(xs):
#         return min(xs), max(xs)
#     menor, maior = minmax([3, 9, 1])
#
# Uma função pode chamar outra — divida problemas grandes em pedaços.
#
# Erros: para recusar um valor inválido, "levante" uma exceção:
#     if total <= 0:
#         raise ValueError("total precisa ser positivo")
# =====================================================================


def eficiencia(produzido, meta, casas=1):
    """Percentual produzido/meta*100, arredondado em 'casas' casas.
    Se meta <= 0, levante ValueError.
    Ex.: eficiencia(45, 60) -> 75.0"""
    raise NotImplementedError


def converter_tempo(minutos):
    """Devolva (horas, minutos_restantes).
    Ex.: converter_tempo(135) -> (2, 15)"""
    raise NotImplementedError


def descricao_tempo(minutos):
    """Use converter_tempo para montar "Xh YYmin" (minutos com 2 dígitos).
    Ex.: descricao_tempo(135) -> "2h 15min";  descricao_tempo(65) -> "1h 05min"
    Dica: f"{m:02d}" """
    raise NotImplementedError


def aplicar_perda(metros, perda_percentual=3):
    """Acrescente a perda percentual aos metros e arredonde em 2 casas.
    Ex.: aplicar_perda(100) -> 103.0;  aplicar_perda(50, 10) -> 55.0"""
    raise NotImplementedError
