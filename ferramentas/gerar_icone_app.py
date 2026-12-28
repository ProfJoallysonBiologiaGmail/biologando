# Gera os SVGs do ícone do aplicativo a partir do mascote simétrico (ferramentas/mascote.py).
# Uso: python3 ferramentas/gerar_icone_app.py  (depois exporte para PNG nos tamanhos do manifesto)
import mascote
fundo = '<radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d4f3e1"/></radialGradient>'
def icone(rx, escala):
    lado = 512 * escala; x = (512 - lado) / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>{fundo}</defs>'
            f'<rect width="512" height="512" rx="{rx}" fill="url(#g)"/>'
            f'<svg x="{x}" y="{x + 6}" width="{lado}" height="{lado}" viewBox="{mascote.VB}">{mascote.colorido()}</svg></svg>')
open('img/icone.svg', 'w').write(icone(112, 0.86))          # normal (cantos arredondados)
open('img/icone-maskable.svg', 'w').write(icone(0, 0.66))   # Android recorta em círculo/forma própria
open('img/icone-quadrado.svg', 'w').write(icone(0, 0.82))   # iPhone (sem transparência)
