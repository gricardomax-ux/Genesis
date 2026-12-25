"""Confere a cadeia: nada falta, nada anda em círculo e tudo se alcança a partir da natureza."""
import json, pathlib, sys, unicodedata
TRACOS = '''abertura conscienciosidade extroversão amabilidade neuroticismo egoísmo agressividade inveja crueldade
manipulação narcisismo ganância desonestidade rancor preguiça coragem curiosidade fé ambição empatia lealdade
conformismo teimosia inteligência criatividade paciência desconfiança tradição'''.split()
aqui = pathlib.Path(__file__).parent
itens, area, erros = {}, '', []
for n, l in enumerate((aqui / 'cadeia.txt').read_text().splitlines(), 1):
    l = l.strip()
    if not l or l[0] == '#': continue
    if l[0] == '@': area = l[2:]; continue
    novos = [(x.strip(), [], None) for x in l.split(',')] if area == 'Natureza' else None
    if novos is None:
        corpo, *resto = [x.strip() for x in l.split('|')]
        nome, _, pre = corpo.partition(' < ')
        if resto and len(resto) != 3: erros.append(f'linha {n}: costume incompleto')
        if (area == 'Convivência') != bool(resto): erros.append(f'linha {n}: personalidade no lugar errado')
        for t in ', '.join(resto[:2]).split(', ') if resto else []:
            if t not in TRACOS: erros.append(f'linha {n}: traço "{t}" não existe')
        novos = [(nome.strip(), [[a.strip() for a in g.split(' / ')] for g in pre.split(';')], resto or None)]
    for nome, pre, extra in novos:
        if nome in itens: erros.append(f'linha {n}: "{nome}" repetido')
        itens[nome] = dict(nome=nome, area=area, pre=pre, extra=extra)
for i in itens.values():
    for g in i['pre']:
        for a in g:
            if a not in itens: erros.append(f'"{i["nome"]}" pede "{a}", que não existe')
nivel = {k: 0 for k, i in itens.items() if not i['pre']}
while True:  # cada volta só usa o que as voltas anteriores já alcançaram
    novos = {k: 1 + max(min(nivel[a] for a in g if a in nivel) for g in i['pre'])
             for k, i in itens.items() if k not in nivel and all(any(a in nivel for a in g) for g in i['pre'])}
    if not novos: break
    nivel.update(novos)
erros += [f'"{k}" nunca é alcançado; trava em: ' + '; '.join('/'.join(g) for g in itens[k]['pre'] if not any(a in nivel for a in g)) for k in itens if k not in nivel]
usados = {a for i in itens.values() for g in i['pre'] for a in g}
print('sem uso na natureza:', [k for k, i in itens.items() if not i['pre'] and k not in usados])
print('\n'.join(erros) or 'cadeia inteira, sem furo')
for i in itens.values(): i['nivel'] = nivel.get(i['nome'], -1)
if len(sys.argv) > 1: pathlib.Path(sys.argv[1]).write_text(json.dumps(list(itens.values()), ensure_ascii=False))
from collections import Counter
print(len(itens), dict(Counter(i['area'] for i in itens.values())), 'nível máx', max(nivel.items(), key=lambda x: x[1]))
sys.exit(bool(erros))
