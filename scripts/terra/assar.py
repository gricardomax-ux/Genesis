"""
Transforma dados reais da Terra nos arquivos que o jogo baixa (public/terra).

Uso: python3 scripts/terra/assar.py <pasta com os dados> [passos...]
Precisa de numpy, scipy e pillow. A pasta de dados tem:
  land.json, isl.json, lakes.json, rivers.json  Natural Earth 1:10m (domínio público)
  z5/<x>-<y>.png    relevo "terrarium" zoom 5, 32 x 32 (Terrain Tiles, registro de dados abertos da AWS)
  Beck_KG_V1_present_0p083.tif  clima de Köppen-Geiger (Beck et al., 2018, CC BY 4.0)
  img/earth-blue-marble.jpg     Blue Marble (NASA, domínio público)

Mapa: longitude pela latitude em linhas retas, emenda em 30° O (só corta a Groenlândia).
1 m no jogo = 1/40000 da volta da Terra, cerca de 1 km real.
"""
import gzip, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
D = sys.argv[1]
SAIDA = os.path.join(os.path.dirname(__file__), '../../public/terra')
LON0 = -30.0
W, H = 8192, 4096          # contorno: 4,88 m por ponto
S = 2                      # rasteriza com o dobro da resolução
METRO = 40000 / (W * S)    # metros do jogo por ponto rasterizado
W2, H2 = 4096, 2048        # relevo, clima e cor: 9,77 m por ponto


def ler(nome):
    return json.load(open(f'{D}/{nome}'))['features']


def poligonos(g):
    if g['type'] == 'Polygon':
        yield g['coordinates']
    elif g['type'] == 'MultiPolygon':
        yield from g['coordinates']


def px(coords):
    """Pontos na imagem grande, sem quebrar na emenda; devolve cópias deslocadas que cabem nela."""
    a = np.asarray([c[:2] for c in coords], dtype=np.float64)
    x = (a[:, 0] - LON0) / 360 * W * S
    y = (90 - a[:, 1]) / 180 * H * S
    for d in (0, W * S, -W * S):
        if x.max() + d >= 0 and x.min() + d <= W * S:
            yield list(zip((x + d).tolist(), y.tolist()))


def pintar(desenho, feicoes, cor, furo):
    for f in feicoes:
        for aneis in poligonos(f['geometry']):
            for p in px(aneis[0]):
                desenho.polygon(p, fill=cor)
            for r in aneis[1:]:
                for p in px(r):
                    desenho.polygon(p, fill=furo)


def distancia(mascara, alisa=1.2):
    """Distância com sinal até a borda, em metros do jogo (positiva dentro), já em W x H."""
    m = 40
    larga = np.concatenate([mascara[:, -m:], mascara, mascara[:, :m]], 1)
    d = nd.distance_transform_edt(larga).astype(np.float32)
    d -= nd.distance_transform_edt(~larga).astype(np.float32)
    d -= np.sign(d) * 0.5
    d = np.clip(d, -20, 20)
    d = nd.gaussian_filter(d, alisa)[:, m:-m]
    return d.reshape(H, S, W, S).mean((1, 3)) * METRO


def gravar(nome, a):
    """Diferença para o ponto da esquerda, que comprime bem melhor."""
    a = a.astype(np.uint8)
    b = a.copy()
    b[:, 1:] = a[:, 1:] - a[:, :-1]
    dados = gzip.compress(b.tobytes(), 9, mtime=0)
    open(f'{SAIDA}/{nome}', 'wb').write(dados)
    print(nome, a.shape, len(dados) // 1024, 'KB', flush=True)


def codificar(d):
    # Um quarto de metro por passo, 128 = bem na borda.
    return np.clip(np.round(d * 4) + 128, 0, 255)


def contorno():
    im = Image.new('L', (W * S, H * S), 0)
    p = ImageDraw.Draw(im)
    pintar(p, ler('land.json') + ler('isl.json'), 1, 0)
    pintar(p, ler('lakes.json'), 0, 1)
    d = distancia(np.asarray(im) > 0)
    np.save(f'{D}/costa.npy', d)
    gravar('costa.bin', codificar(d))


def rios():
    im = Image.new('L', (W * S, H * S), 0)
    p = ImageDraw.Draw(im)
    for f in ler('rivers.json'):
        g = f['geometry']
        r = f['properties'].get('scalerank', 9)
        if not g or r > 8:
            continue
        larg = 5 if r <= 3 else 4 if r <= 6 else 3
        for linha in [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']:
            for q in px(linha):
                p.line(q, fill=1, width=larg, joint='curve')
    gravar('rios.bin', codificar(distancia(np.asarray(im) > 0, 0.6)))


def relevo():
    lado = 32 * 256
    merc = np.empty((lado, lado), np.float32)
    for x in range(32):
        for y in range(32):
            t = np.asarray(Image.open(f'{D}/z5/{x}-{y}.png').convert('RGB')).astype(np.float32)
            merc[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = (
                t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768)
    # Média de 3 x 3 amostras por ponto do mapa.
    soma = np.zeros((H2, W2), np.float32)
    for sy in (-1 / 3, 0, 1 / 3):
        for sx in (-1 / 3, 0, 1 / 3):
            lat = np.radians(90 - (np.arange(H2) + 0.5 + sy) / H2 * 180)
            my = np.log(np.tan(np.pi / 4 + np.clip(lat, -1.4844, 1.4844) / 2))
            v = (0.5 - my / (2 * np.pi)) * lado - 0.5
            u = (((np.arange(W2) + 0.5 + sx) / W2 + (LON0 + 180) / 360) % 1) * lado - 0.5
            soma += nd.map_coordinates(merc, np.meshgrid(v, u, indexing='ij'), order=1, mode='grid-wrap')
    h = soma / 9
    # A base para em 85 graus e traz a rocha sob o gelo: rumo ao Polo Sul, sobe aos poucos ao planalto de gelo, de uns 2800 m.
    lat = 90 - (np.arange(H2) + 0.5) / H2 * 180
    t = np.clip((-lat - 73) / 12, 0, 1)[:, None]
    t = t * t * (3 - 2 * t)
    h = h * (1 - t) + 2800 * t
    # Lagos: a superfície inteira na mesma altura.
    im = Image.new('I', (W2, H2), 0)
    p = ImageDraw.Draw(im)
    lagos = ler('lakes.json')
    for k, f in enumerate(lagos):
        for aneis in poligonos(f['geometry']):
            for q in px(aneis[0]):
                p.polygon([(a / (W * S) * W2, b / (H * S) * H2) for a, b in q], fill=k + 1)
    ids = np.asarray(im)
    # O nível sai da margem: em alguns lagos (Vitória, Superior) a base traz o fundo, não a água.
    longe, (iy, ix) = nd.distance_transform_edt(ids == 0, return_indices=True)
    anel = np.where((longe >= 1) & (longe <= 2.5), ids[iy, ix], 0)
    med = nd.labeled_comprehension(h, anel, np.arange(1, len(lagos) + 1),
                                   lambda v: np.percentile(v, 20), np.float32, 0)
    med = np.concatenate([[0], np.nan_to_num(med)]).astype(np.float32)
    h = np.where(ids > 0, med[ids], h)
    # Nível dos lagos (com uma margem em volta), para a água ficar lisa e na altura certa.
    nivel = np.where(longe <= 5, np.maximum(0, np.round(h[iy, ix] / 5)), 0).astype(np.uint16)
    dados = gzip.compress((nivel >> 8).astype(np.uint8).tobytes() + (nivel & 255).astype(np.uint8).tobytes(), 9, mtime=0)
    open(f'{SAIDA}/lagos.bin', 'wb').write(dados)
    print('lagos.bin', len(dados) // 1024, 'KB')
    print('altura', h.min(), h.max())
    np.save(f'{D}/relevo.npy', h)
    # Passos de 5 m reais em terra; no mar, só de 100 em 100 (serve para a cor da água).
    q = np.where(h > -100, np.round(h / 5), np.round(h / 100) * 20).astype(np.int32) + 2400
    dif = q.copy()
    dif[:, 1:] = q[:, 1:] - q[:, :-1]
    dif = ((dif << 1) ^ (dif >> 31)).astype(np.uint16)  # zigue-zague
    dados = gzip.compress((dif >> 8).astype(np.uint8).tobytes() + (dif & 255).astype(np.uint8).tobytes(), 9, mtime=0)
    open(f'{SAIDA}/relevo.bin', 'wb').write(dados)
    print('relevo.bin', len(dados) // 1024, 'KB', flush=True)


def terra_pura():
    im = Image.new('L', (W2 * 2, H2 * 2), 0)
    p = ImageDraw.Draw(im)
    esc = lambda q: [(a / S, b / S) for a, b in q]
    for f in ler('land.json') + ler('isl.json'):
        for aneis in poligonos(f['geometry']):
            for q in px(aneis[0]):
                p.polygon(esc(q), fill=1)
    for f in ler('lakes.json'):
        for aneis in poligonos(f['geometry']):
            for q in px(aneis[0]):
                p.polygon(esc(q), fill=0)
    return np.asarray(im).reshape(H2, 2, W2, 2).min((1, 3)) > 0


def cor():
    im = Image.open(f'{D}/img/earth-blue-marble.jpg').convert('RGB')
    a = np.asarray(im).astype(np.float32)
    u = ((np.arange(W2) + 0.5) / W2 + (LON0 + 180) / 360) % 1 * W2 - 0.5
    i0 = np.floor(u).astype(int)
    t = (u - i0)[None, :, None]
    a = a[:, i0 % W2] * (1 - t) + a[:, (i0 + 1) % W2] * t
    # A foto é de janeiro: tira a neve de inverno e deixa só o gelo que fica o ano todo.
    k, h = koppen(), np.load(f'{D}/relevo.npy')
    tom = np.full((31, 3), (74, 76, 44), np.float32)
    tom[[19, 20, 23, 24, 27, 28]] = (38, 52, 30)  # taiga
    tom[[17, 18, 21, 22, 25, 26]] = (62, 74, 36)
    tom[[4, 5, 6, 7]] = (128, 108, 74)
    tom[29] = (100, 96, 76)  # tundra
    tom = nd.gaussian_filter(tom[k], (6, 6, 0), mode=('nearest', 'wrap', 'nearest'))
    claro = a.min(2)
    # Terra e capim têm bem mais vermelho e verde que azul; neve não.
    neve = np.clip((claro - 45) / 50, 0, 1) * np.clip((a[..., 2] / (a[..., 0] + 1) - 0.72) / 0.13, 0, 1)
    fica = (k == 30) | (h > 3200) | ((k == 29) & (h > 1500))
    neve = np.where(nd.gaussian_filter(fica.astype(np.float32), 1.5) > 0.5, 0, neve)[..., None]
    a = a * (1 - neve) + tom * (0.88 + 0.24 * (claro[..., None] / 255)) * neve
    # O azul do mar vazaria para a praia: onde não é terra firme, repete a terra mais próxima.
    terra = terra_pura() & ((a[..., 2] <= a[..., 1] * 1.04) | (claro > 150))
    _, (iy, ix) = nd.distance_transform_edt(~terra, return_indices=True)
    a = a[iy, ix]
    s = nd.gaussian_filter(a, (3, 3, 0))
    a = np.where(terra[..., None], a, s)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{SAIDA}/cor.webp', quality=84, method=6)
    print('cor.webp', os.path.getsize(f'{SAIDA}/cor.webp') // 1024, 'KB')


def koppen():
    k = np.asarray(Image.open(f'{D}/Beck_KG_V1_present_0p083.tif'))
    hh, ww = k.shape
    y = ((np.arange(H2) + 0.5) / H2 * hh).astype(int)
    x = ((((np.arange(W2) + 0.5) / W2 + (LON0 + 180) / 360) % 1) * ww).astype(int)
    k = k[np.ix_(y, x)]
    _, (iy, ix) = nd.distance_transform_edt(k == 0, return_indices=True)
    return k[iy, ix]


def clima():
    gravar('clima.bin', koppen())


for passo in sys.argv[2:] or ['contorno', 'rios', 'relevo', 'cor', 'clima']:  # cor precisa do relevo
    globals()[passo]()
