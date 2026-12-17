"""Corretor do curso.  Uso:
    python3 verificar.py         -> progresso de todas as lições
    python3 verificar.py 3       -> detalhes da lição 03
"""
import importlib.util
import os
import sys
import tempfile
import traceback

AQUI = os.path.dirname(os.path.abspath(__file__))
CSV = os.path.join(AQUI, "dados", "ops_exemplo.csv")
if sys.stdout.isatty():
    VERDE, VERMELHO, AMARELO, FIM = "\033[32m", "\033[31m", "\033[33m", "\033[0m"
else:
    VERDE = VERMELHO = AMARELO = FIM = ""


def carregar(numero):
    pasta = os.path.join(AQUI, "licoes")
    nome = next(f for f in sorted(os.listdir(pasta)) if f.startswith(f"{numero:02d}_"))
    spec = importlib.util.spec_from_file_location(nome[:-3], os.path.join(pasta, nome))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return nome, mod


def levanta(erro, func, *args):
    try:
        func(*args)
    except erro:
        return True
    return False


def _arquivo_salvo(m):
    with tempfile.TemporaryDirectory() as d:
        caminho = os.path.join(d, "rel.txt")
        m.salvar_relatorio(caminho, ["linha 1", "linha 2"])
        with open(caminho, encoding="utf-8") as f:
            return f.read().splitlines()


def _op(m, regs=()):
    op = m.OrdemProducao(7, "Bermuda", 100)
    for r in regs:
        op.registrar(r)
    return op


def _fila(m):
    fila = m.Fila()
    a, b = m.OrdemProducao(1, "A", 10), m.OrdemProducao(2, "B", 20)
    a.registrar(10)
    b.registrar(5)
    fila.adicionar(a)
    fila.adicionar(b)
    return fila


OPS = [
    {"numero": 1, "setor": "corte", "produto": "Bermuda", "qtd": 10},
    {"numero": 2, "setor": "costura", "produto": "Camiseta", "qtd": 5},
    {"numero": 3, "setor": "corte", "produto": "Camiseta", "qtd": 8},
]

# (descrição, função que recebe o módulo e devolve o resultado, valor esperado)
TESTES = {
    1: [
        ("total_pecas(40, 6)", lambda m: m.total_pecas(40, 6), 240),
        ("total_pecas(0, 6)", lambda m: m.total_pecas(0, 6), 0),
        ("metros_de_tecido(40, 2.35)", lambda m: m.metros_de_tecido(40, 2.35), 94.0),
        ("metros_de_tecido(3, 1.111)", lambda m: m.metros_de_tecido(3, 1.111), 3.33),
        ("caixas_cheias(250, 30)", lambda m: m.caixas_cheias(250, 30), 8),
        ("caixas_cheias(20, 30)", lambda m: m.caixas_cheias(20, 30), 0),
        ("sobra(250, 30)", lambda m: m.sobra(250, 30), 10),
        ("sobra(90, 30)", lambda m: m.sobra(90, 30), 0),
    ],
    2: [
        ("etiqueta(1234, 'bermuda', 80)", lambda m: m.etiqueta(1234, "bermuda", 80), "OP 1234 | BERMUDA | 80 pçs"),
        ("limpar_codigo('  ref-0042 ')", lambda m: m.limpar_codigo("  ref-0042 "), "REF-0042"),
        ("numero_da_op('OP-5521')", lambda m: m.numero_da_op("OP-5521"), 5521),
        ("numero_da_op('OP-7')", lambda m: m.numero_da_op("OP-7"), 7),
        ("formatar_metros(94)", lambda m: m.formatar_metros(94), "94.00 m"),
        ("formatar_metros(1.234)", lambda m: m.formatar_metros(1.234), "1.23 m"),
    ],
    3: [
        ("status_prazo(10)", lambda m: m.status_prazo(10), "crítico"),
        ("status_prazo(5)", lambda m: m.status_prazo(5), "atrasado"),
        ("status_prazo(1)", lambda m: m.status_prazo(1), "atrasado"),
        ("status_prazo(0)", lambda m: m.status_prazo(0), "em dia"),
        ("status_prazo(-3)", lambda m: m.status_prazo(-3), "em dia"),
        ("tamanho_valido('gg')", lambda m: m.tamanho_valido("gg"), True),
        ("tamanho_valido('XG')", lambda m: m.tamanho_valido("XG"), False),
        ("pode_cortar(True, True, False)", lambda m: m.pode_cortar(True, True, False), True),
        ("pode_cortar(True, False, False)", lambda m: m.pode_cortar(True, False, False), False),
        ("pode_cortar(True, True, True)", lambda m: m.pode_cortar(True, True, True), False),
        ("prioridade(2, True)", lambda m: m.prioridade(2, True), 1),
        ("prioridade(3, False)", lambda m: m.prioridade(3, False), 2),
        ("prioridade(10, True)", lambda m: m.prioridade(10, True), 3),
        ("prioridade(10, False)", lambda m: m.prioridade(10, False), 4),
    ],
    4: [
        ("total_do_dia([10, 20, 5])", lambda m: m.total_do_dia([10, 20, 5]), 35),
        ("total_do_dia([])", lambda m: m.total_do_dia([]), 0),
        ("ops_grandes([10, 200, 50, 300], 100)", lambda m: m.ops_grandes([10, 200, 50, 300], 100), [200, 300]),
        ("ops_grandes([100], 100)", lambda m: m.ops_grandes([100], 100), []),
        ("media([10, 20, 30])", lambda m: m.media([10, 20, 30]), 20),
        ("media([])", lambda m: m.media([]), 0),
        ("grade(['P', 'M'], 10)", lambda m: m.grade(["P", "M"], 10), ["P:10", "M:10"]),
    ],
    5: [
        ("pecas_por_cor(['Azul','Preto','Azul'])", lambda m: m.pecas_por_cor(["Azul", "Preto", "Azul"]), {"Azul": 2, "Preto": 1}),
        ("pecas_por_cor([])", lambda m: m.pecas_por_cor([]), {}),
        ("total_por_setor(OPS)", lambda m: m.total_por_setor(OPS), {"corte": 18, "costura": 5}),
        ("buscar_op(OPS, 2)['produto']", lambda m: m.buscar_op(OPS, 2)["produto"], "Camiseta"),
        ("buscar_op(OPS, 99)", lambda m: m.buscar_op(OPS, 99), None),
        ("produto_mais_produzido(OPS)", lambda m: m.produto_mais_produzido(OPS), "Camiseta"),
    ],
    6: [
        ("eficiencia(45, 60)", lambda m: m.eficiencia(45, 60), 75.0),
        ("eficiencia(1, 3, casas=2)", lambda m: m.eficiencia(1, 3, casas=2), 33.33),
        ("eficiencia(10, 0) levanta ValueError", lambda m: levanta(ValueError, m.eficiencia, 10, 0), True),
        ("converter_tempo(135)", lambda m: m.converter_tempo(135), (2, 15)),
        ("descricao_tempo(135)", lambda m: m.descricao_tempo(135), "2h 15min"),
        ("descricao_tempo(65)", lambda m: m.descricao_tempo(65), "1h 05min"),
        ("aplicar_perda(100)", lambda m: m.aplicar_perda(100), 103.0),
        ("aplicar_perda(50, 10)", lambda m: m.aplicar_perda(50, 10), 55.0),
    ],
    7: [
        ("ler_ops(...) tem 5 linhas", lambda m: len(m.ler_ops(CSV)), 5),
        ("ler_ops(...)[0]", lambda m: m.ler_ops(CSV)[0],
         {"op": 1001, "produto": "Bermuda Sarja", "setor": "corte", "qtd": 120}),
        ("resumo(...)", lambda m: m.resumo(CSV), {"total_ops": 5, "total_pecas": 755, "maior_op": 1002}),
        ("salvar_relatorio grava as linhas", _arquivo_salvo, ["linha 1", "linha 2"]),
    ],
    8: [
        ("OP nova: produzido == 0", lambda m: _op(m).produzido, 0),
        ("registrar(30) e (20) -> faltam() == 50", lambda m: _op(m, [30, 20]).faltam(), 50),
        ("percentual() após 33 pçs", lambda m: _op(m, [33]).percentual(), 33.0),
        ("concluida() com 100/100", lambda m: _op(m, [100]).concluida(), True),
        ("concluida() com 99/100", lambda m: _op(m, [99]).concluida(), False),
        ("registrar(0) levanta ValueError", lambda m: levanta(ValueError, _op(m).registrar, 0), True),
        ("registrar além da qtd levanta ValueError", lambda m: levanta(ValueError, _op(m, [90]).registrar, 20), True),
        ("Fila().proxima() vazia", lambda m: m.Fila().proxima(), None),
        ("Fila pula OP concluída", lambda m: _fila(m).proxima().numero, 2),
        ("Fila.total_pendente()", lambda m: _fila(m).total_pendente(), 15),
    ],
}


def rodar(numero, detalhado):
    try:
        nome, mod = carregar(numero)
    except StopIteration:
        print(f"Lição {numero:02d} não existe.")
        return 0, 0
    except Exception:
        print(f"{VERMELHO}✗ Lição {numero:02d}: o arquivo tem erro e nem abriu:{FIM}")
        traceback.print_exc(limit=-1)
        return 0, len(TESTES[numero])

    acertos = 0
    for desc, func, esperado in TESTES[numero]:
        try:
            obtido = func(mod)
            ok = obtido == esperado
            erro = None
        except NotImplementedError:
            ok, obtido, erro = False, None, "ainda não feito"
        except Exception as e:  # noqa: BLE001
            ok, obtido, erro = False, None, f"{type(e).__name__}: {e}"
        acertos += ok
        if detalhado:
            if ok:
                print(f"  {VERDE}✓{FIM} {desc}")
            elif erro:
                print(f"  {AMARELO}…{FIM} {desc}  ->  {erro}")
            else:
                print(f"  {VERMELHO}✗{FIM} {desc}  ->  esperado {esperado!r}, veio {obtido!r}")
    return acertos, len(TESTES[numero])


def main():
    if len(sys.argv) > 1:
        n = int(sys.argv[1])
        print(f"Lição {n:02d}")
        a, t = rodar(n, detalhado=True)
        print(f"\n{a}/{t} testes passando." + ("  🎉 Lição concluída!" if a == t else ""))
        return
    print("Progresso do curso\n")
    for n in TESTES:
        a, t = rodar(n, detalhado=False)
        barra = "█" * a + "░" * (t - a)
        cor = VERDE if a == t else (AMARELO if a else "")
        print(f"  {cor}Lição {n:02d}  {barra}  {a}/{t}{FIM}")
    print("\nDetalhes de uma lição:  python3 verificar.py <número>")


if __name__ == "__main__":
    main()
