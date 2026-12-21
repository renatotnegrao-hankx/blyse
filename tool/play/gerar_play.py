"""Imagens da página da Google Play (ícone 512, gráfico de destaque 1024x500 e capturas 1080x1920).
As capturas são telas reais (telas-reais/claro, salão de demonstração).
Uso: python3 tool/play/gerar_play.py  → site/play/
"""
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = os.path.join(RAIZ, 'site', 'play')
TELAS = os.path.join(RAIZ, 'telas-reais', 'claro')
FONTE = os.path.join(RAIZ, 'assets', 'fonts', 'PlusJakartaSans_800ExtraBold.ttf')
FONTE_M = os.path.join(RAIZ, 'assets', 'fonts', 'PlusJakartaSans_600SemiBold.ttf')
MAG, VINHO = (208, 0, 114), (118, 0, 63)


def gradiente(w, h, a=MAG, b=VINHO):
    g = Image.new('RGB', (w, h))
    px = g.load()
    for y in range(h):
        for x in range(0, w):
            t = (x / w * 0.35 + y / h * 0.65)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return g


def cantos(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], r, fill=255)
    out = Image.new('RGBA', im.size)
    out.paste(im, (0, 0), m)
    return out


def texto_centro(d, y, t, fonte, w, cor=(255, 255, 255)):
    bw = d.textlength(t, font=fonte)
    d.text(((w - bw) / 2, y), t, font=fonte, fill=cor)


def tela(arquivo, titulo, sub, nome):
    W, H = 1080, 1920
    bg = gradiente(W, H)
    d = ImageDraw.Draw(bg)
    texto_centro(d, 92, titulo, ImageFont.truetype(FONTE, 76), W)
    texto_centro(d, 192, sub, ImageFont.truetype(FONTE_M, 40), W, (255, 220, 238))
    shot = Image.open(os.path.join(TELAS, arquivo)).convert('RGB')
    alvo_h = 1560
    shot = shot.resize((int(shot.width * alvo_h / shot.height), alvo_h), Image.LANCZOS)
    shot = cantos(shot, 44)
    x = (W - shot.width) // 2
    sombra = Image.new('RGBA', (shot.width + 80, shot.height + 80), (0, 0, 0, 0))
    ImageDraw.Draw(sombra).rounded_rectangle([40, 50, shot.width + 40, shot.height + 40], 44, fill=(40, 0, 20, 120))
    sombra = sombra.filter(ImageFilter.GaussianBlur(22))
    bg.paste(sombra, (x - 40, 300 - 40), sombra)
    bg.paste(shot, (x, 300), shot)
    bg.save(os.path.join(SAIDA, nome), quality=92)


def main():
    os.makedirs(SAIDA, exist_ok=True)
    Image.open(os.path.join(RAIZ, 'assets', 'logo.png')).convert('RGBA').resize((512, 512), Image.LANCZOS).save(os.path.join(SAIDA, 'icone-512.png'))

    # gráfico de destaque 1024x500
    g = gradiente(1024, 500)
    logo = Image.open(os.path.join(RAIZ, 'assets', 'logo_horizontal_claro.png')).convert('RGBA')
    logo.thumbnail((470, 190))
    g.paste(logo, (60, 120), logo)
    d = ImageDraw.Draw(g)
    d.text((66, 330), 'Agenda, clientes e financeiro', font=ImageFont.truetype(FONTE, 36), fill='white')
    d.text((66, 378), 'para salões e profissionais da beleza', font=ImageFont.truetype(FONTE_M, 28), fill=(255, 220, 238))
    cel = Image.open(os.path.join(TELAS, '02-inicio.png')).convert('RGB')
    cel = cel.resize((int(cel.width * 430 / cel.height), 430), Image.LANCZOS)
    g.paste(cantos(cel, 22), (1024 - cel.width - 70, 35), cantos(cel, 22))
    g.save(os.path.join(SAIDA, 'destaque-1024x500.png'))

    disponiveis = set(os.listdir(TELAS))
    lista = [
        ('02-inicio.png', 'Seu salão na palma da mão', 'Agenda do dia e equipe em um toque'),
        ('03-agenda-dia.png', 'Agenda da equipe', 'Horários de cada profissional, sem conflito'),
        ('04-agenda-semana.png', 'Visão da semana', 'Organize os atendimentos com antecedência'),
        ('09-clientes.png', 'Suas clientes', 'Cadastro, histórico e contato rápido'),
        ('10-servicos.png', 'Serviços e preços', 'Duração, valores e materiais usados'),
        ('12-financeiro.png', 'Financeiro completo', 'Entradas, saídas e saldo do mês'),
        ('13-fluxo-calendario.png', 'Calendário financeiro', 'Veja o que entra e sai em cada dia'),
        ('08-menu.png', 'Tudo em um só app', 'Pacotes, estoque, comissões e mais'),
    ]
    n = 0
    for arq, t, s in lista:
        if arq in disponiveis:
            n += 1
            tela(arq, t, s, f'celular-{n}.jpg')
    print('ok', n, 'capturas')


if __name__ == '__main__':
    main()
