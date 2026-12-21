# =====================================================================
# LIÇÃO 01 — Variáveis, tipos e contas
# =====================================================================
# Uma VARIÁVEL é um nome que guarda um valor:
#
#     pecas = 120           # int   (número inteiro)
#     largura = 1.60        # float (número com casa decimal)
#     tecido = "Malha"      # str   (texto, sempre entre aspas)
#     urgente = True        # bool  (True ou False)
#
# Contas:  +  -  *  /   (divisão "normal", dá float: 7 / 2 = 3.5)
#          //           (divisão inteira:            7 // 2 = 3)
#          %            (resto da divisão:           7 % 2 = 1)
#          **           (potência:                   2 ** 3 = 8)
#
# Para ver um valor, use print():   print(pecas)
#
# Uma FUNÇÃO recebe valores (parâmetros) e devolve um resultado com
# "return". Você vai preencher funções já criadas — troque o
# "raise NotImplementedError" pelo seu código.
# =====================================================================


def total_pecas(camadas, pecas_por_camada):
    """Um enfesto tem 'camadas' de tecido e cada camada rende
    'pecas_por_camada' peças. Devolva o total de peças.
    Ex.: total_pecas(40, 6) -> 240"""
    return camadas*pecas_por_camada


def metros_de_tecido(camadas, comprimento_risco):
    """Cada camada gasta 'comprimento_risco' metros.
    Devolva o total de metros, arredondado para 2 casas (use round(valor, 2)).
    Ex.: metros_de_tecido(40, 2.35) -> 94.0"""
    return camadas*comprimento_risco
    round (metros_de_tecido,2)


def caixas_cheias(pecas, pecas_por_caixa):
    """Quantas caixas ficam COMPLETAMENTE cheias? (dica: //)
    Ex.: caixas_cheias(250, 30) -> 8"""
    raise NotImplementedError


def sobra(pecas, pecas_por_caixa):
    """Quantas peças sobram fora das caixas cheias? (dica: %)
    Ex.: sobra(250, 30) -> 10"""
    raise NotImplementedError


if __name__ == "__main__":
    # Rascunho: rode "python3 licoes/01_variaveis.py" para testar à mão.
    # Tire o # da linha abaixo depois de fazer o exercício:
    # print(total_pecas(40, 6))
    pass
