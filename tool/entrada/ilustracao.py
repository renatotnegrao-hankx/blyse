"""Ilustração da tela de boas-vindas do Blyse (desenho plano, não foto).

Mulher de olhos fechados, coque no alto, sobre ondas rosadas, no mesmo estilo das
ilustrações do simulador de cabelo.
Uso: python3 ilustracao.py <arquivo de saída .png>
"""
import math
import sys

import cairocffi as cairo

W, H = 720, 600
PELE = (0.97, 0.83, 0.74)
PELE_SOMBRA = (0.91, 0.72, 0.63)
CABELO = (0.30, 0.17, 0.12)
CABELO_LUZ = (0.50, 0.30, 0.20)
ROSA = (0.82, 0.0, 0.45)
ROSA_CLARO = (0.98, 0.80, 0.89)
ROSA_MEDIO = (0.95, 0.62, 0.78)


def onda(c, y, amp, cor, alfa=1.0, fase=0.0):
    c.set_source_rgba(*cor, alfa)
    c.move_to(0, H)
    c.line_to(0, y)
    passos = 60
    for i in range(passos + 1):
        x = W * i / passos
        c.line_to(x, y + amp * math.sin(i / passos * math.pi * 1.6 + fase))
    c.line_to(W, H)
    c.close_path()
    c.fill()


def brilho(c, x, y, r, alfa=1.0):
    c.set_source_rgba(1, 1, 1, alfa)
    c.move_to(x, y - r)
    c.curve_to(x + r * .15, y - r * .15, x + r * .15, y - r * .15, x + r, y)
    c.curve_to(x + r * .15, y + r * .15, x + r * .15, y + r * .15, x, y + r)
    c.curve_to(x - r * .15, y + r * .15, x - r * .15, y + r * .15, x - r, y)
    c.curve_to(x - r * .15, y - r * .15, x - r * .15, y - r * .15, x, y - r)
    c.fill()


def main(saida):
    sup = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(sup)

    # mancha rosada atrás (forma orgânica)
    c.save()
    c.translate(W / 2 + 30, H / 2 + 10)
    g = cairo.RadialGradient(0, 0, 40, 0, 0, 330)
    g.add_color_stop_rgba(0, 0.99, 0.86, 0.93, 1)
    g.add_color_stop_rgba(1, 0.97, 0.74, 0.86, 1)
    c.set_source(g)
    c.move_to(-300, 40)
    c.curve_to(-320, -150, -150, -270, 30, -250)
    c.curve_to(230, -230, 330, -110, 310, 40)
    c.curve_to(290, 200, 120, 290, -40, 280)
    c.curve_to(-200, 270, -285, 190, -300, 40)
    c.fill()
    c.restore()

    cx, cy = W / 2 + 20, 268  # centro do rosto

    # cabelo de trás (volume da nuca)
    c.set_source_rgb(*CABELO)
    c.move_to(cx - 128, cy + 10)
    c.curve_to(cx - 150, cy - 110, cx - 60, cy - 165, cx + 10, cy - 160)
    c.curve_to(cx + 110, cy - 155, cx + 160, cy - 80, cx + 138, cy + 30)
    c.curve_to(cx + 128, cy + 80, cx + 90, cy + 96, cx + 50, cy + 92)
    c.curve_to(cx + 10, cy + 120, cx - 60, cy + 110, cx - 92, cy + 82)
    c.curve_to(cx - 118, cy + 66, cx - 130, cy + 40, cx - 128, cy + 10)
    c.fill()

    # coque no alto
    c.arc(cx + 30, cy - 175, 70, 0, 2 * math.pi)
    c.fill()
    c.set_source_rgba(*CABELO_LUZ, .9)
    c.set_line_width(5)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    for a0, a1, r in [(3.4, 5.2, 48), (3.7, 5.6, 30), (0.3, 1.6, 52)]:
        c.arc(cx + 30, cy - 175, r, a0, a1)
        c.stroke()
    # mecha solta
    c.set_source_rgb(*CABELO)
    c.set_line_width(6)
    c.move_to(cx - 110, cy - 30)
    c.curve_to(cx - 150, cy + 30, cx - 120, cy + 90, cx - 140, cy + 140)
    c.stroke()

    # pescoço
    c.set_source_rgb(*PELE_SOMBRA)
    c.rectangle(cx - 40, cy + 70, 76, 120)
    c.fill()

    # ombros / roupa
    c.set_source_rgb(*ROSA)
    c.move_to(cx - 230, H)
    c.curve_to(cx - 220, cy + 200, cx - 110, cy + 170, cx - 30, cy + 175)
    c.curve_to(cx - 5, cy + 205, cx + 30, cy + 205, cx + 45, cy + 175)
    c.curve_to(cx + 130, cy + 170, cx + 230, cy + 200, cx + 240, H)
    c.close_path()
    c.fill()
    # decote de pele
    c.set_source_rgb(*PELE)
    c.move_to(cx - 32, cy + 172)
    c.curve_to(cx - 15, cy + 215, cx + 25, cy + 215, cx + 44, cy + 172)
    c.close_path()
    c.fill()

    # rosto (levemente inclinado)
    c.save()
    c.translate(cx, cy)
    c.rotate(-0.12)
    c.set_source_rgb(*PELE)
    c.move_to(-95, -40)
    c.curve_to(-100, -120, -40, -140, 5, -138)
    c.curve_to(60, -136, 102, -105, 98, -35)
    c.curve_to(95, 40, 55, 100, 0, 104)
    c.curve_to(-55, 100, -92, 45, -95, -40)
    c.fill()
    # orelha
    c.arc(-96, -10, 18, 0, 2 * math.pi)
    c.fill()

    # franja / cabelo da frente
    c.set_source_rgb(*CABELO)
    c.move_to(-104, -20)
    c.curve_to(-112, -120, -30, -160, 20, -150)
    c.curve_to(80, -140, 112, -95, 104, -40)
    c.curve_to(70, -100, 10, -112, -30, -100)
    c.curve_to(-60, -92, -85, -60, -104, -20)
    c.fill()

    # olhos fechados
    c.set_source_rgb(*CABELO)
    c.set_line_width(5)
    for ex in (-40, 40):
        c.arc(ex, -12, 18, 0.25, math.pi - 0.25)
        c.stroke()
        # cílios
        c.set_line_width(3)
        for t in (0.5, 1.2, 1.9):
            x0 = ex + 18 * math.cos(t + 0.25)
            y0 = -12 + 18 * math.sin(t + 0.25)
            c.move_to(x0, y0)
            c.line_to(x0 + 6 * math.cos(t + 0.25), y0 + 6 * math.sin(t + 0.25))
            c.stroke()
        c.set_line_width(5)
    # sobrancelhas
    c.set_line_width(4.5)
    for ex in (-40, 40):
        c.move_to(ex - 22, -46)
        c.curve_to(ex - 8, -56, ex + 8, -56, ex + 22, -48)
        c.stroke()
    # bochechas
    c.set_source_rgba(0.95, 0.45, 0.60, .35)
    for ex in (-58, 58):
        c.arc(ex, 30, 20, 0, 2 * math.pi)
        c.fill()
    # nariz
    c.set_source_rgb(*PELE_SOMBRA)
    c.set_line_width(4)
    c.move_to(2, 0)
    c.curve_to(-4, 22, 0, 30, 10, 30)
    c.stroke()
    # boca sorrindo
    c.set_source_rgb(0.86, 0.32, 0.45)
    c.move_to(-24, 54)
    c.curve_to(-10, 74, 14, 74, 28, 54)
    c.curve_to(12, 62, -8, 62, -24, 54)
    c.fill()
    c.restore()

    # ondas na base
    onda(c, H - 120, 18, ROSA_CLARO, .95, 0.2)
    onda(c, H - 80, 14, ROSA_MEDIO, .55, 1.6)

    # brilhos
    brilho(c, 150, 130, 18, .95)
    brilho(c, 600, 120, 12, .9)
    brilho(c, 640, 330, 16, .85)
    brilho(c, 110, 300, 10, .8)

    sup.write_to_png(saida)


if __name__ == '__main__':
    main(sys.argv[1])
