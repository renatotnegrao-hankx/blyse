"""Recorta as 17 fotos (geradas com IA pelo dono do Blyse) da folha-catálogo sem legendas.
Uso: python3 -I recortar.py <folha.png> <pasta assets/orc> <pasta assets/entrada>
"""
import sys
from PIL import Image, ImageFilter

folha, dest_orc, dest_entrada = sys.argv[1:4]
im = Image.open(folha).convert('RGB')
# (x0, x1) de cada foto por linha e (y0, y1) da linha, medidos na folha 1536x1024
linhas = [
    ((2, 339), [(0, 306), (310, 613), (617, 920), (924, 1227), (1231, 1536)]),
    ((346, 649), [(3, 260), (264, 514), (519, 768), (772, 1021), (1025, 1275), (1279, 1536)]),
    ((655, 1021), [(4, 259), (264, 515), (520, 765), (770, 1018), (1022, 1270), (1275, 1536)]),
]
nomes = [
    'comprimento_muito_curto', 'comprimento_curto', 'comprimento_medio', 'comprimento_longo', 'comprimento_extra_longo',
    'textura_liso', 'textura_ondulado', 'textura_cacheado', 'textura_crespo', 'volume_pouco', 'volume_medio',
    'volume_alto', 'volume_muito_alto', 'espessura_fino', 'espessura_medio', 'espessura_grosso', 'boas_vindas',
]
i = 0
for (y0, y1), cols in linhas:
    for x0, x1 in cols:
        m = 9  # tira os cantos arredondados e a borda clara
        f = im.crop((x0 + m, y0 + m, x1 - m, y1 - m))
        alvo = 640 if nomes[i] == 'boas_vindas' else 420
        f = f.resize((round(f.width * alvo / f.height), alvo), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
        pasta = dest_entrada if nomes[i] == 'boas_vindas' else dest_orc
        f.save(f'{pasta}/{nomes[i]}.jpg', quality=88)
        i += 1
print(i, 'fotos')
