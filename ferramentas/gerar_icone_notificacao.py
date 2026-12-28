# Gera img/notificacao.svg: ícone colorido da notificação (mascote simétrico com sino).
import mascote
# sino em coordenadas 0..100, centro (50,50)
SINO_CORPO = 'M50 14c-16 0-27 12-27 29v17l-9 12.5c-1 1.6 0 3.5 2 3.5h68c2 0 3-1.9 2-3.5L77 60V43c0-17-11-29-27-29z'
def colorido():
    figura = f'<clipPath id="t"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#t)"><svg x="0" y="20" width="512" height="512" viewBox="56 62 697 697">{mascote.colorido("nt")}</svg></g>'
    sino = f'''<circle cx="398" cy="118" r="104" fill="#fff"/>
    <g transform="translate(398 122) rotate(14) scale(1.45) translate(-50 -50)">
      <path d="{SINO_CORPO}" fill="#fff" stroke="#fff" stroke-width="18" stroke-linejoin="round"/>
      <circle cx="50" cy="84" r="10" fill="#fff" stroke="#fff" stroke-width="14"/>
      <circle cx="50" cy="10" r="6" fill="#c98f00"/>
      <circle cx="50" cy="83" r="9" fill="#c98f00"/>
      <path d="{SINO_CORPO}" fill="#f7c719" stroke="#a06f00" stroke-width="5" stroke-linejoin="round"/>
      <path d="M36 44c0-9 5-16 12-18" stroke="#fff6cf" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M19 69h62" stroke="#a06f00" stroke-width="5" stroke-linecap="round"/>
    </g>
    <g stroke="#f0b400" stroke-width="10" fill="none" stroke-linecap="round">
      <path d="M466 66q22 24 20 56"/><path d="M332 50q-20 14-26 38"/></g>'''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#fff"/>{figura}{sino}</svg>'
open('img/notificacao.svg', 'w').write(colorido())
