"""Ilustrações do Simulador Visual de Cabelo (Blyse).

São desenhos ilustrativos (não fotos) para a cliente identificar comprimento, volume, espessura e
textura. A profissional pode trocar cada um por fotos reais no painel (Simulador visual).
Uso: python3 ilustracoes.py <pasta de saída>
"""
import math
import os
import random
import sys

import cairocffi as cairo

W, H = 300, 360
FUNDO = (0.99, 0.95, 0.97)
PELE = (0.96, 0.82, 0.72)
PELE_SOMBRA = (0.90, 0.72, 0.62)
CABELO = (0.36, 0.20, 0.14)
CABELO_LUZ = (0.55, 0.33, 0.22)
ROSA = (0.82, 0.0, 0.45)

COMPRIMENTO = {'muito_curto': 120, 'curto': 165, 'medio': 215, 'longo': 275, 'extra_longo': 345}
VOLUME = {'pouco': 0.9, 'medio': 1.12, 'alto': 1.38, 'muito_alto': 1.68}


def fundo(c):
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, *FUNDO)
    g.add_color_stop_rgb(1, 0.97, 0.89, 0.93)
    c.set_source(g)
    c.paint()


def corpo(c):
    cx = W / 2
    # ombros e colo
    c.set_source_rgb(*ROSA)
    c.move_to(cx - 125, H)
    c.curve_to(cx - 120, 268, cx - 60, 252, cx, 252)
    c.curve_to(cx + 60, 252, cx + 120, 268, cx + 125, H)
    c.close_path()
    c.fill()
    # pescoço
    c.set_source_rgb(*PELE_SOMBRA)
    c.rectangle(cx - 20, 150, 40, 110)
    c.fill()
    c.set_source_rgb(*PELE)
    c.move_to(cx - 34, 252)
    c.curve_to(cx - 20, 268, cx + 20, 268, cx + 34, 252)
    c.line_to(cx + 20, 230)
    c.line_to(cx - 20, 230)
    c.close_path()
    c.fill()


def rosto(c):
    cx = W / 2
    c.save()
    c.translate(cx, 112)
    c.scale(44, 56)
    c.arc(0, 0, 1, 0, 2 * math.pi)
    c.restore()
    c.set_source_rgb(*PELE)
    c.fill()
    # traços simples
    c.set_source_rgb(0.35, 0.22, 0.2)
    c.set_line_width(2.4)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    for dx in (-16, 16):
        c.move_to(cx + dx - 6, 108)
        c.curve_to(cx + dx - 2, 104, cx + dx + 2, 104, cx + dx + 6, 108)
        c.stroke()
    c.set_source_rgb(0.85, 0.36, 0.45)
    c.move_to(cx - 9, 140)
    c.curve_to(cx - 3, 145, cx + 3, 145, cx + 9, 140)
    c.stroke()


def contorno_cabelo(c, comprimento, vol):
    """Massa do cabelo atrás do rosto."""
    cx = W / 2
    topo = 44
    larg = 62 * vol
    fundo_y = comprimento
    c.move_to(cx, topo - 6 * vol)
    c.curve_to(cx + larg * 1.15, topo - 4, cx + larg * 1.2, 110, cx + larg, min(fundo_y, 150))
    if fundo_y > 150:
        c.curve_to(cx + larg * 1.05, fundo_y - 40, cx + larg * 0.95, fundo_y - 10, cx + larg * 0.7, fundo_y)
    c.curve_to(cx + larg * 0.3, fundo_y + 8, cx - larg * 0.3, fundo_y + 8, cx - larg * 0.7, fundo_y)
    if fundo_y > 150:
        c.curve_to(cx - larg * 0.95, fundo_y - 10, cx - larg * 1.05, fundo_y - 40, cx - larg, min(fundo_y, 150))
    c.curve_to(cx - larg * 1.2, 110, cx - larg * 1.15, topo - 4, cx, topo - 6 * vol)
    c.close_path()


def franja(c, vol):
    cx = W / 2
    c.move_to(cx - 46, 100)
    c.curve_to(cx - 50 * vol, 40, cx + 50 * vol, 36, cx + 47, 100)
    c.curve_to(cx + 30, 70, cx - 10, 62, cx - 46, 100)
    c.close_path()


def fios(c, comprimento, vol, textura, espessura=2.0, seed=1):
    rnd = random.Random(seed)
    cx = W / 2
    larg = 62 * vol
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    n = 22
    for i in range(n):
        t = (i + 0.5) / n
        x0 = cx - larg * 0.95 + 2 * larg * 0.95 * t
        y0 = 60 + abs(t - 0.5) * 50
        y1 = comprimento - 6 - abs(t - 0.5) * 18
        if y1 <= y0 + 10:
            continue
        c.set_source_rgba(*(CABELO_LUZ if i % 3 else (0.25, 0.13, 0.09)), 0.85)
        c.set_line_width(espessura)
        c.move_to(x0, y0)
        passos = 40
        for k in range(1, passos + 1):
            f = k / passos
            y = y0 + (y1 - y0) * f
            if textura == 'liso':
                x = x0 + (t - 0.5) * 10 * f
            elif textura == 'ondulado':
                x = x0 + math.sin(f * 9 + i * 0.3) * 6
            elif textura == 'cacheado':
                x = x0 + math.sin(f * 22 + i) * 7
            else:  # crespo
                x = x0 + math.sin(f * 40 + i) * 5 + rnd.uniform(-2, 2)
            c.line_to(x, y)
        c.stroke()
    if textura in ('cacheado', 'crespo'):
        raio = 5 if textura == 'cacheado' else 3
        for _ in range(140 if textura == 'cacheado' else 320):
            x = cx + rnd.uniform(-larg, larg)
            y = rnd.uniform(40, comprimento)
            # só dentro do contorno aproximado
            lim = larg * (1.0 if y > 120 else 0.6 + y / 300)
            if abs(x - cx) > lim:
                continue
            c.set_source_rgba(*CABELO_LUZ, 0.7)
            c.set_line_width(1.4)
            c.arc(x, y, raio, 0, 2 * math.pi * 0.8)
            c.stroke()


def mechas_frente(c, comprimento, vol):
    cx = W / 2
    for lado in (-1, 1):
        c.move_to(cx + lado * 40, 120)
        c.curve_to(cx + lado * 70 * vol, 200, cx + lado * 60 * vol, comprimento - 40, cx + lado * 62 * vol, comprimento)
        c.line_to(cx + lado * 34, comprimento - 20)
        c.curve_to(cx + lado * 34, 220, cx + lado * 32, 170, cx + lado * 30, 130)
        c.close_path()


def massa(c, forma, comprimento, vol, textura, espessura):
    c.set_source_rgb(*CABELO)
    forma()
    c.fill()
    c.save()
    forma()
    c.clip()
    fios(c, comprimento, vol, textura, espessura)
    c.restore()


def figura(caminho, comprimento=215, vol=1.12, textura='liso', espessura=2.0):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    fundo(c)
    atras = lambda: contorno_cabelo(c, comprimento, vol)
    if comprimento > 200:  # cabelo comprido: massa atrás do corpo e mechas por cima dos ombros
        massa(c, atras, comprimento, vol, textura, espessura)
        corpo(c)
        frente = lambda: (c.save(), atras(), c.clip(), mechas_frente(c, comprimento, vol), c.restore())
        def forma_frente():
            mechas_frente(c, comprimento, vol)
        c.save()
        atras()
        c.clip()
        massa(c, forma_frente, comprimento, vol, textura, espessura)
        c.restore()
    else:
        corpo(c)
        massa(c, atras, comprimento, vol, textura, espessura)
    rosto(c)
    c.set_source_rgb(*CABELO)
    franja(c, vol)
    c.fill()
    s.write_to_png(caminho)


def espessura_img(caminho, largura):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    fundo(c)
    # lupa: círculo com fios ampliados
    cx, cy, r = W / 2, H / 2 - 10, 118
    c.arc(cx, cy, r, 0, 2 * math.pi)
    c.set_source_rgb(1, 1, 1)
    c.fill_preserve()
    c.save()
    c.clip()
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    n = {1.6: 26, 4.0: 16, 8.0: 10}[largura]
    for i in range(n):
        x = cx - r + (i + 0.5) * 2 * r / n
        c.set_source_rgb(*(CABELO if i % 2 else CABELO_LUZ))
        c.set_line_width(largura)
        c.move_to(x - 20, cy - r)
        c.curve_to(x + 10, cy - 30, x - 10, cy + 30, x + 20, cy + r)
        c.stroke()
    c.restore()
    c.arc(cx, cy, r, 0, 2 * math.pi)
    c.set_source_rgb(*ROSA)
    c.set_line_width(8)
    c.stroke()
    c.move_to(cx + r * 0.72, cy + r * 0.72)
    c.line_to(cx + r * 1.05, cy + r * 1.12)
    c.set_line_width(16)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.stroke()
    s.write_to_png(caminho)


def main(saida):
    os.makedirs(saida, exist_ok=True)
    for k, y in COMPRIMENTO.items():
        figura(os.path.join(saida, f'comprimento_{k}.png'), comprimento=y)
    for k, v in VOLUME.items():
        figura(os.path.join(saida, f'volume_{k}.png'), comprimento=245, vol=v)
    for k in ('liso', 'ondulado', 'cacheado', 'crespo'):
        vol = {'liso': 1.0, 'ondulado': 1.15, 'cacheado': 1.35, 'crespo': 1.55}[k]
        figura(os.path.join(saida, f'textura_{k}.png'), comprimento=250 if k != 'crespo' else 190, vol=vol, textura=k)
    for k, l in {'fino': 1.6, 'medio': 4.0, 'grosso': 8.0}.items():
        espessura_img(os.path.join(saida, f'espessura_{k}.png'), l)


if __name__ == '__main__':
    main(sys.argv[1])
