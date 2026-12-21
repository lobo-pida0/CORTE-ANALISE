# =====================================================================
# LIÇÃO 02 — Textos (strings)
# =====================================================================
#     nome = "camiseta básica"
#     nome.upper()        -> "CAMISETA BÁSICA"
#     nome.title()        -> "Camiseta Básica"
#     "  oi  ".strip()    -> "oi"            (tira espaços das pontas)
#     len(nome)           -> 15              (quantidade de caracteres)
#     nome[0]             -> "c"             (primeiro caractere)
#     nome[-1]            -> "a"             (último)
#     nome[0:8]           -> "camiseta"      (fatia: do 0 até ANTES do 8)
#     "a-b-c".split("-")  -> ["a", "b", "c"] (quebra em lista)
#     "OP" in "OP-123"    -> True
#
# f-string (o jeito moderno de montar textos):
#     op = 1234; qtd = 50
#     f"OP {op}: {qtd} peças"   -> "OP 1234: 50 peças"
#     f"{3.14159:.2f}"          -> "3.14"   (2 casas decimais)
# =====================================================================


def etiqueta(op, produto, qtd):
    """Monte o texto: "OP <op> | <PRODUTO EM MAIÚSCULAS> | <qtd> pçs"
    Ex.: etiqueta(1234, "bermuda", 80) -> "OP 1234 | BERMUDA | 80 pçs" """
    return f"OP {op} | {produto.upper()} | {qtd} pçs"


def limpar_codigo(codigo):
    """Códigos chegam da planilha com espaços e letras minúsculas.
    Tire os espaços das pontas e deixe em maiúsculas.
    Ex.: limpar_codigo("  ref-0042 ") -> "REF-0042" """
    return codigo.strip().upper()


def numero_da_op(texto):
    """O texto vem no formato "OP-<número>". Devolva só o número como int.
    Ex.: numero_da_op("OP-5521") -> 5521   (dica: split e int())"""
    return int(texto.split("-")[1])


def formatar_metros(valor):
    """Devolva o valor com 2 casas e a unidade "m".
    Ex.: formatar_metros(94) -> "94.00 m" """
    raise NotImplementedError
