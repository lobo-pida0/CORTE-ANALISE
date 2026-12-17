# =====================================================================
# LIÇÃO 07 — Lendo arquivos e CSV
# =====================================================================
# Ler um arquivo texto inteiro:
#     with open("arquivo.txt", encoding="utf-8") as f:
#         conteudo = f.read()
#
# Ler linha a linha:
#     with open("arquivo.txt", encoding="utf-8") as f:
#         for linha in f:
#             print(linha.strip())
#
# CSV (planilha em texto) — o módulo csv já vem com o Python:
#     import csv
#     with open("ops.csv", encoding="utf-8", newline="") as f:
#         for linha in csv.DictReader(f, delimiter=";"):
#             print(linha["produto"], linha["qtd"])
#
# Cada linha do DictReader é um dicionário, e TODO valor vem como
# texto: converta com int() / float() antes de fazer contas.
#
# Existe um arquivo de exemplo em dados/ops_exemplo.csv para testar.
# =====================================================================
import csv


def ler_ops(caminho):
    """Leia o CSV (separador ";") e devolva uma lista de dicionários
    com as chaves "op" (int), "produto" (str), "setor" (str) e "qtd" (int)."""
    raise NotImplementedError


def resumo(caminho):
    """Use ler_ops e devolva um dicionário:
       {"total_ops": <quantas linhas>,
        "total_pecas": <soma das qtd>,
        "maior_op": <número da op com maior qtd>}"""
    raise NotImplementedError


def salvar_relatorio(caminho_saida, linhas):
    """Escreva cada texto da lista 'linhas' em uma linha do arquivo.
    Dica: open(caminho_saida, "w", encoding="utf-8") e f.write(texto + "\\n")"""
    raise NotImplementedError
