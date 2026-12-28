# Gera img/notificacao-mono.svg: ícone de uma cor (branco, fundo transparente) para a barra de status do Android.
# Usa o contorno exato do mascote simétrico com o rosto vazado.
import mascote
x, y, w, h = map(float, mascote.VB.split())
lado = max(w, h); x -= (lado - w) / 2; y -= (lado - h) / 2   # quadrado, mascote centralizado
caixa = f'x="{x:.1f}" y="{y:.1f}" width="{lado:.1f}" height="{lado:.1f}"'
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:.1f} {y:.1f} {lado:.1f} {lado:.1f}">'
       f'<defs>{mascote.defs("mb")}<mask id="m" maskUnits="userSpaceOnUse" {caixa}>'
       f'{mascote.simetrico(mascote.D[0], "#fff", "mb")}<path fill="#000" d="{mascote.D[4]}"/><path fill="#fff" d="{mascote.D[5]}"/></mask></defs>'
       f'<rect {caixa} fill="#fff" mask="url(#m)"/></svg>')
open('img/notificacao-mono.svg', 'w').write(svg)
