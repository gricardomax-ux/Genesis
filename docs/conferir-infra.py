"""Confere a infraestrutura: tudo tem lugar onde se faz, e nenhum lugar depende do que só ele produz."""
import json, pathlib, re, subprocess, sys, tempfile
aqui = pathlib.Path(__file__).parent
with tempfile.NamedTemporaryFile(suffix='.json') as f:
    subprocess.run([sys.executable, aqui / 'conferir-cadeia.py', f.name], check=True, stdout=subprocess.DEVNULL)
    itens = {i['nome']: i for i in json.load(open(f.name))}
fam, lug, erros = [], {}, []
for n, l in enumerate((aqui / 'infraestrutura.txt').read_text().splitlines(), 1):
    l = l.strip()
    if not l or l[0] == '#': continue
    if l.startswith('=='): fam.append([x.strip() for x in l[2:].split('|')]); continue
    m = re.match(r'(\d)\. (.*)', l); c = [x.strip() for x in m[2].split('|')]
    if len(c) != 4: erros.append(f'linha {n}: {len(c)} campos'); continue
    nome, _, pre = c[0].partition(' < ')
    if nome in lug: erros.append(f'linha {n}: lugar repetido {nome}')
    lug[nome] = dict(nome=nome, nivel=int(m[1]), fam=len(fam) - 1, gente=int(c[1]), onde=c[2],
        pre=[[a.strip() for a in g.split(' / ')] for g in pre.split(';')] if pre else [],
        faz=[a.strip() for a in c[3].split(',') if a.strip()])
# Às vezes o invento É o lugar (a ponte, o aeroporto): para levantar o primeiro bastam as peças dele.
for l in lug.values():
    pre = []
    for g in l['pre']:
        pre += itens[g[0]]['pre'] if len(g) == 1 and g[0] in l['faz'] else [g]
    l['pre'] = [g for i, g in enumerate(pre) if g not in pre[:i]]
feito = {}
for l in lug.values():
    for a in l['faz']:
        if a not in itens: erros.append(f'{l["nome"]} faz "{a}", que não existe')
        feito.setdefault(a, []).append(l['nome'])
    for g in l['pre']:
        for a in g:
            if (a[1:] not in lug) if a[0] == '*' else (a not in itens): erros.append(f'{l["nome"]} pede "{a}", que não existe')
isentos = {'raio', 'vento', 'rio', 'mar', 'sol', 'céu estrelado', 'vulcão'} | {k for k, i in itens.items() if i['extra']}
falta = [k for k in itens if k not in feito and k not in isentos]
if falta: erros.append('sem lugar: ' + ', '.join(falta))
erros += [f'"{k}" em mais de um lugar: {v}' for k, v in feito.items() if len(v) > 1]
# Só existe o que tem as peças E o lugar; o lugar só existe quando dá para levantar.
tem, volta = {k for k in isentos if not itens[k]['pre']}, 0
rodada = dict.fromkeys(tem, 0)
ok = lambda pre: all(any(a in tem for a in g) for g in pre)
while True:
    volta += 1
    novos = {'*' + k for k, l in lug.items() if '*' + k not in tem and ok(l['pre'])}
    novos |= {k for k, i in itens.items() if k not in tem and ok(i['pre']) and (k in isentos or any('*' + p in tem for p in feito.get(k, [])))}
    if not novos: break
    rodada.update(dict.fromkeys(novos, volta))
    tem |= novos
preso = [k for k in [*itens, *('*' + x for x in lug)] if k not in tem]
def motivo(k):
    pre = lug[k[1:]]['pre'] if k[0] == '*' else itens[k]['pre'] + ([] if k in isentos else [['*' + p for p in feito.get(k, ['?'])]])
    return [' / '.join(g) for g in pre if not any(a in tem for a in g)]
def nos():  # segue as faltas até fechar a volta: mostra só a raiz do problema
    vistos, voltas = set(), {}
    for k in preso:
        cam = [k]
        while cam[-1] not in cam[:-1] and cam[-1] not in vistos:
            m = motivo(cam[-1]); cam.append(m[0].split(' / ')[0] if m else '?')
            if cam[-1] not in itens and cam[-1][1:] not in lug: break
        vistos |= set(cam)
        if cam[-1] in cam[:-1]: v = cam[cam.index(cam[-1]):]; voltas[frozenset(v)] = v
    return voltas.values()
erros += ['volta sem saída: ' + ' <- '.join(v) for v in nos()]
if preso: erros.append(f'{len(preso)} presos')
print('\n'.join(erros) or 'infraestrutura inteira: tudo tem lugar e nada se trava')
print(len(fam), 'famílias', len(lug), 'lugares', volta, 'voltas')
if len(sys.argv) > 1: json.dump(dict(fam=fam, lug=list(lug.values()), feito={k: v[0] for k, v in feito.items()}, rodada=rodada), open(sys.argv[1], 'w'), ensure_ascii=False)
sys.exit(bool(erros))
