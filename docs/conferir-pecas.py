"""Confere as peças: cada lugar tem receita, e na hora de levantar já existe material para cada peça."""
import json, pathlib, re, subprocess, sys, tempfile
aqui = pathlib.Path(__file__).parent
with tempfile.NamedTemporaryFile(suffix='.json') as f:
    subprocess.run([sys.executable, aqui / 'conferir-infra.py', f.name], check=True, stdout=subprocess.DEVNULL)
    infra = json.load(open(f.name))
rod, lug, erros = infra['rodada'], {l['nome']: l for l in infra['lug']}, []
linhas = lambda n: [(i, l.strip()) for i, l in enumerate((aqui / n).read_text().splitlines(), 1) if l.strip() and l[0] != '#']
pec, grupo, rec = {}, '', {}
for n, l in linhas('pecas.txt'):
    if l[0] == '@': grupo = l[2:]; continue
    c = [x.strip() for x in l.split('|')]
    if len(c) != 4: erros.append(f'peças {n}: {len(c)} campos'); continue
    nome, _, saber = c[0].partition(' < ')
    p = dict(nome=nome, grupo=grupo, saber=[x.strip() for x in saber.split(' / ')] if saber else [], mat=[x.strip() for x in c[1].split(' / ')], faz=c[2], mais=c[3])
    for a in p['saber'] + p['mat']:
        if a not in rod and a != 'o próprio chão': erros.append(f'{nome} pede "{a}", que não existe')
    if nome in pec: erros.append(f'peça repetida {nome}')
    pec[nome] = p
if erros: sys.exit('\n'.join(erros))
for n, l in linhas('receitas.txt'):
    nome, _, r = l.partition(': ')
    if nome not in lug: erros.append(f'receitas {n}: "{nome}" não é lugar'); continue
    if nome in rec: erros.append(f'receita repetida {nome}')
    rec[nome] = []
    for x in r.split(','):
        m = re.fullmatch(r'(.+?)(?: (\d+))?', x.strip())
        if m[1] not in pec: erros.append(f'{nome} usa "{m[1]}", que não é peça'); continue
        p = pec[m[1]]; rec[nome].append([m[1], int(m[2] or 1)])
        sb = min((rod[a] for a in p['saber']), default=0)
        # Quem levanta o primeiro inventa a peça ali mesmo (o primeiro alto-forno).
        if sb > rod['*' + nome] and not set(p['saber']) & set(lug[nome]['faz']): erros.append(f'{nome}: a peça {m[1]} ainda não foi inventada ({"/".join(p["saber"])})')
        elif not any(rod.get(a, 0) <= rod['*' + nome] or a in lug[nome]['faz'] for a in p['mat']): erros.append(f'{nome}: não há material para {m[1]}')
erros += [f'sem receita: {k}' for k in lug if k not in rec]
usadas = {p for r in rec.values() for p, _ in r}
erros += [f'peça sem uso: {k}' for k in pec if k not in usadas]
print('\n'.join(erros) or 'peças inteiras: todo lugar tem receita e material')
print(len(pec), 'peças', sum(len(p['mat']) for p in pec.values()), 'com os materiais', len(rec), 'receitas')
if len(sys.argv) > 1: json.dump(dict(pec=list(pec.values()), rec=rec), open(sys.argv[1], 'w'), ensure_ascii=False)
sys.exit(bool(erros))
