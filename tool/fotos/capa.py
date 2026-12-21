"""Recorta as fotos da capa (boas-vindas e destaque do início) das folhas geradas com IA.
Uso: python3 -I capa.py <folha_loiras_1.png> <folha_loiras_2.png> <folha_sem_legendas.png> <pasta assets/entrada>
"""
import sys
from PIL import Image, ImageFilter

loiras1, loiras2, morenas, dest = sys.argv[1:5]
A = Image.open(loiras1).convert('RGB')
B = Image.open(loiras2).convert('RGB')
C = Image.open(morenas).convert('RGB')
# (folha, caixa da foto sem a legenda, posição horizontal do rosto 0..1)
fotos = [
    (A, (949, 926, 1265, 1172), .52),   # loira de coque
    (A, (333, 322, 627, 550), .52),     # loira ondulada
    (C, (1284, 664, 1527, 1012), .5),   # morena de coque
    (A, (649, 627, 944, 850), .52),     # loira com volume
    (B, (776, 14, 1009, 244), .55),     # loira de cabelo longo
    (A, (523, 14, 755, 244), .5),       # loira na altura dos ombros
]
for i, (im, (x0, y0, x1, y1), cx) in enumerate(fotos, 1):
    f = im.crop((x0, y0, x1, y1))
    w = min(f.width, round(f.height * .8))  # retrato 4:5
    meio = round(f.width * cx)
    esq = max(0, min(f.width - w, meio - w // 2))
    f = f.crop((esq, 0, esq + w, f.height))
    f = f.resize((round(640 * .8), 640), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.4, 70, 2))
    f.save(f'{dest}/capa_{i}.jpg', quality=90)
print(len(fotos), 'fotos da capa')
