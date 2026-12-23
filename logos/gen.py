F="M165,0 C120,-82 -10,-104 -92,-24 L-160,-82 C-140,-28 -140,28 -160,82 L-92,24 C-10,104 120,82 165,0Z"
def svg(i,defs,body): open(f'logo-{i}.svg','w',encoding='utf8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>{defs}</defs>{body}</svg>')
def lg(i,a,b,x2=0,y2=1): return f'<linearGradient id="{i}" x1="0" y1="0" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
def bg(i): return f'<rect width="512" height="512" rx="116" fill="url(#{i})"/>'
# A : poisson fait d'ondes de sonar
cols=['#FFF3C4','#FFC93C','#FF9F2E','#FF6B4A','#F0407A','#A84BE0','#5B6CF5']
rings=''.join(f'<circle cx="100" cy="-14" r="{r}" fill="{c}"/>' for r,c in zip([330,235,192,150,108,66][:],['#5B6CF5','#A84BE0','#F0407A','#FF6B4A','#FF9F2E','#FFC93C']))
svg('A',lg('a','#0B2E6B','#041632')+f'<clipPath id="f"><path d="{F}"/></clipPath>',
 bg('a')+'<g fill="none" stroke="#2BD4D9" stroke-width="10" stroke-linecap="round" opacity=".55"><path d="M418,150 A190,190 0 0 1 418,362" opacity=".9"/><path d="M458,122 A250,250 0 0 1 458,390" opacity=".5"/></g>'
 +f'<g transform="translate(222,256) scale(1.12)"><g clip-path="url(#f)">{rings}</g><circle cx="100" cy="-14" r="15" fill="#041632"/><circle cx="105" cy="-19" r="5" fill="#fff"/></g>')
# B : épingle GPS et poisson
svg('B',lg('b','#19C9C9','#0A6FB8')+lg('p','#FF8A3D','#E8323C'),
 bg('b')+'<path d="M0,372 q43,-34 86,0 t86,0 t86,0 t86,0 t86,0 t86,0 V396 q0,116 -116,116 H116 Q0,512 0,396Z" fill="#075093" opacity=".75"/><path d="M0,418 q43,-30 86,0 t86,0 t86,0 t86,0 t86,0 t86,0 q-10,94 -116,94 H116 Q6,512 0,418Z" fill="#053A70"/>'
 +'<path d="M256,452 C210,368 110,300 110,200 A146,146 0 0 1 402,200 C402,300 302,368 256,452Z" fill="url(#p)"/><circle cx="256" cy="200" r="108" fill="#FFF8E7"/>'
 +f'<g transform="translate(256,200) scale(.56)"><path d="{F}" fill="#0A5FA8"/><path d="M40,-62 Q8,0 40,62" fill="none" stroke="#FFF8E7" stroke-width="13" stroke-linecap="round"/><circle cx="92" cy="-16" r="15" fill="#FFC93C"/></g>')
# C : le luzzu maltais, poisson à l'oeil d'Osiris
band=lambda y,h,c:f'<rect x="-170" y="{y}" width="340" height="{h}" fill="{c}"/>'
svg('C',lg('c','#FFD44D','#FFAE1F')+f'<clipPath id="f"><path d="{F}"/></clipPath>',
 bg('c')+f'<g transform="translate(250,250) scale(1.28)"><path d="{F}" fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><g clip-path="url(#f)">'
 +band(-110,220,'#1467C8')+band(-34,10,'#fff')+band(-24,34,'#E4362B')+band(10,10,'#fff')+band(20,100,'#17936A')+'<path d="M52,-110 Q4,0 52,110 H200 V-110Z" fill="#0C3F8F"/></g>'
 +'<g transform="translate(94,-10)"><path d="M-36,4 Q0,-36 40,4 Q0,34 -36,4Z" fill="#fff"/><path d="M-42,-14 Q-4,-50 38,-20" fill="none" stroke="#FFC21F" stroke-width="9" stroke-linecap="round"/><circle cx="2" cy="1" r="15" fill="#0B1F3F"/><circle cx="7" cy="-4" r="5" fill="#fff"/></g></g>'
 +'<path d="M60,440 q33,-26 66,0 t66,0 t66,0 t66,0 t66,0 t62,0" fill="none" stroke="#0C3F8F" stroke-width="16" stroke-linecap="round"/>')
# D : boussole dont l'aiguille est un poisson
import math
tick=''.join(f'<path d="M256,{74 if k%4 else 66} V{92 if k%4 else 106}" stroke="{"#7FF0E0" if k%4 else "#FFC93C"}" stroke-width="{8 if k%4 else 15}" stroke-linecap="round" transform="rotate({k*22.5} 256 256)"/>' for k in range(16))
svg('D',lg('d','#0E8F8A','#06405F',1,1)+f'<clipPath id="h"><rect x="-10" y="-120" width="220" height="240"/></clipPath>',
 bg('d')+'<circle cx="256" cy="256" r="206" fill="#052F4A"/><circle cx="256" cy="256" r="206" fill="none" stroke="#7FF0E0" stroke-width="8" opacity=".5"/>'+tick
 +f'<g transform="translate(256,256) rotate(-45) scale(.86)"><path d="{F}" fill="#F4FBFF"/><path d="{F}" fill="#FF5A4A" clip-path="url(#h)"/><circle cx="98" cy="-15" r="14" fill="#052F4A"/><circle cx="-10" cy="0" r="20" fill="#FFC93C" stroke="#052F4A" stroke-width="8"/></g>')
