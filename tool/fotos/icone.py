"""Gera todos os ícones do Blyse a partir do ícone glossy rosa e roxo (PNG com cantos transparentes).
Uso: python3 -I icone.py <icone.png> <raiz do repositório>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

origem, raiz = sys.argv[1:3]
tile = Image.open(origem).convert('RGBA')
tile = tile.crop(tile.split()[-1].getbbox())
lado = max(tile.size)
q = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
q.alpha_composite(tile, ((lado - tile.width) // 2, (lado - tile.height) // 2))
tile = q

def salvar(im, caminho, tam):
    im.resize((tam, tam), Image.LANCZOS).save(f'{raiz}/{caminho}')

# 1) logo (cantos arredondados transparentes): app, ícone antigo do Android, site
for c in ['assets/logo.png', 'assets/logo_vertical.png', 'assets/logo_vertical_claro.png']:
    salvar(tile, c, 1024)
salvar(tile, 'site/logo.png', 512)
salvar(tile, 'site/favicon.png', 128)

# 2) fundo em degradê (rosa no canto de cima à esquerda → roxo), igual ao do ícone
N = 1024
y, x = np.mgrid[0:N, 0:N] / (N - 1)
t = np.clip((x + y) / 2 * 1.25 - 0.05, 0, 1)[..., None]
rosa = np.array([246, 46, 177], float)
meio = np.array([128, 4, 108], float)
roxo = np.array([74, 3, 98], float)
cor = np.where(t < .45, rosa + (meio - rosa) * (t / .45), meio + (roxo - meio) * ((t - .45) / .55))
fundo = Image.fromarray(cor.astype(np.uint8), 'RGB')
fundo.save(f'{raiz}/assets/icone_fundo.png')

# 3) ícone da Google Play (512, quadrado cheio: a loja arredonda sozinha)
play = fundo.convert('RGBA')
g = round(N * 1.08)  # a borda brilhante encosta na beira; a loja corta os cantos
play.alpha_composite(tile.resize((g, g), Image.LANCZOS), ((N - g) // 2, (N - g) // 2))
play.resize((512, 512), Image.LANCZOS).save(f'{raiz}/site/play/icone-512.png')  # PNG 32 bits (a Play exige)

# 4) ícone adaptável do Android: só a palavra "Blyse" branca (com sombra suave) no centro
a = np.asarray(tile.resize((N, N), Image.LANCZOS)).astype(float)
branco = a[..., :3].min(axis=2)
alfa = np.clip((branco - 150) / (235 - 150), 0, 1) * (a[..., 3] / 255)
caixa = np.zeros_like(alfa)
caixa[int(N * .30):int(N * .72), int(N * .06):int(N * .94)] = 1  # região do texto
alfa *= caixa
m = Image.fromarray((alfa * 255).astype(np.uint8), 'L')
bb = m.getbbox()
texto = Image.new('RGBA', (N, N), (255, 255, 255, 0))
texto.putalpha(m)
texto = texto.crop(bb)
sombra_a = texto.split()[-1].filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * .45))
larg = 570  # folga dentro da área visível do círculo (66%)
k = larg / texto.width
texto = texto.resize((larg, round(texto.height * k)), Image.LANCZOS)
sombra = Image.new('RGBA', texto.size, (40, 0, 30, 0))
sombra.putalpha(sombra_a.resize(texto.size, Image.LANCZOS))
fg = Image.new('RGBA', (N, N), (0, 0, 0, 0))
px, py = (N - texto.width) // 2, (N - texto.height) // 2
fg.alpha_composite(sombra, (px + 6, py + 12))
fg.alpha_composite(texto, (px, py))
fg.save(f'{raiz}/assets/logo_foreground.png')
print('ícones gerados', bb, texto.size)
