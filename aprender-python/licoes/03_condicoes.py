# =====================================================================
# LIÇÃO 03 — Decisões: if / elif / else
# =====================================================================
#     if atraso > 5:
#         status = "crítico"
#     elif atraso > 0:
#         status = "atrasado"
#     else:
#         status = "em dia"
#
# Comparações:  ==  !=  >  <  >=  <=
# Combinar:     and   or   not
#     if qtd > 0 and not cancelada: ...
#
# ATENÇÃO: o que fica "dentro" do if é definido pela INDENTAÇÃO
# (4 espaços). Python é rígido com isso.
# =====================================================================


def status_prazo(dias_de_atraso):
    """Mais de 5 dias -> "crítico"; de 1 a 5 -> "atrasado";
    0 ou negativo -> "em dia"."""
    raise NotImplementedError


def tamanho_valido(tamanho):
    """Devolva True se o tamanho for um destes: P, M, G, GG
    (aceite minúsculas também). Senão, False.
    Dica: tamanho.upper() in ("P", "M", "G", "GG")"""
    raise NotImplementedError


def pode_cortar(tem_tecido, tem_risco, op_cancelada):
    """A OP pode ir para o corte se tiver tecido E risco
    E NÃO estiver cancelada."""
    raise NotImplementedError


def prioridade(dias_para_entrega, cliente_vip):
    """Regras, nesta ordem:
       - cliente VIP e entrega em até 3 dias -> 1
       - entrega em até 3 dias                -> 2
       - cliente VIP                          -> 3
       - qualquer outro caso                  -> 4"""
    raise NotImplementedError
