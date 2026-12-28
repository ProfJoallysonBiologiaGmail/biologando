# Mascote simétrico: a metade direita do desenho original (ferramentas/mascote-original.svg)
# é espelhada para a esquerda, no eixo que passa pelo meio do rosto.
import re, os
_s = open(os.path.join(os.path.dirname(__file__), 'mascote-original.svg')).read()
PATHS = re.findall(r'<path[^>]*/>', _s)
D = [re.search(r' d="([^"]+)"', p).group(1) for p in PATHS]
CORES = [re.search(r'fill="([^"]+)"', p).group(1) for p in PATHS]
EIXO = 404.5
VB = '20 28 769 743'           # caixa simétrica em volta do eixo
_ESP = f'translate({2 * EIXO} 0) scale(-1 1)'

def defs(pref='ms'):
    # metade direita, com 1,5 de sobra para não aparecer emenda no meio
    return f'<clipPath id="{pref}"><rect x="{EIXO - 1.5}" y="0" width="1000" height="1000"/></clipPath>'

def simetrico(d, fill, pref='ms'):
    p = f'<path fill="{fill}" fill-rule="evenodd" d="{d}"/>'
    return f'<g clip-path="url(#{pref})">{p}</g><g transform="{_ESP}"><g clip-path="url(#{pref})">{p}</g></g>'

def colorido(pref='ms'):
    corpo = ''.join(simetrico(D[i], CORES[i], pref) for i in range(3))   # contorno, corpo e luz
    rosto = ''.join(PATHS[3:6])                                          # brilho, rosto e olhos (já centrados)
    return f'<defs>{defs(pref)}</defs>{corpo}{rosto}'

def svg_mascote():
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB}">{colorido()}</svg>'

if __name__ == '__main__':
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    open(os.path.join(raiz, 'img', 'mascote.svg'), 'w').write(svg_mascote())
