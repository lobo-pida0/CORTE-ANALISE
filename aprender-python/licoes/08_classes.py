# =====================================================================
# LIÇÃO 08 — Classes (programação orientada a objetos)
# =====================================================================
# Uma CLASSE é um molde; cada OBJETO criado com ela tem seus próprios
# dados (atributos) e ações (métodos).
#
#     class Maquina:
#         def __init__(self, nome):     # roda ao criar o objeto
#             self.nome = nome
#             self.ligada = False
#
#         def ligar(self):
#             self.ligada = True
#
#     m = Maquina("Overloque 3")
#     m.ligar()
#     m.ligada   -> True
#
# "self" é o próprio objeto — todo método recebe ele primeiro.
# =====================================================================


class OrdemProducao:
    """Representa uma OP.

    OrdemProducao(numero, produto, qtd) deve guardar:
        self.numero, self.produto, self.qtd
        self.produzido = 0   (começa zerado)

    Métodos:
        registrar(pecas)  -> soma 'pecas' em self.produzido.
                             Se pecas <= 0, levante ValueError.
                             Não deixe passar de qtd: se passar,
                             levante ValueError também.
        faltam()          -> quantas peças ainda faltam
        concluida()       -> True quando produzido == qtd
        percentual()      -> produzido/qtd*100 arredondado em 1 casa
    """

    def __init__(self, numero, produto, qtd):
        raise NotImplementedError


class Fila:
    """Uma fila de OPs para o corte.

    Fila() começa vazia (self.ops = []).
        adicionar(op)    -> coloca a OrdemProducao no fim
        proxima()        -> devolve a primeira OP NÃO concluída
                            (ou None se não houver)
        total_pendente() -> soma de faltam() de todas as OPs
    """

    def __init__(self):
        raise NotImplementedError
