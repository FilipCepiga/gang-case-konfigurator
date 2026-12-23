"""Składa aplikację z katalogu src/ w jeden plik index.html dla strony. Strona nie zawiera żadnych danych firmy.
Użycie: python3 build.py
Wersja na komputer, z danymi i bez logowania: python3 build.py wynik.html katalog
(w katalogu: dane-startowe.json i zdjęcia w img/). Jej wyniku nie wolno wgrywać na stronę.
Wersja dla CRM, bez logowania GitHub: python3 build.py --crm wynik.html"""
import re,json,base64,sys
import os
CRM='--crm' in sys.argv
if CRM: sys.argv.remove('--crm')
if CRM and len(sys.argv)!=2: sys.exit('Podaj plik wynikowy: python3 build.py --crm wynik.html')
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'src',''); r=lambda f:open(A+f,encoding='utf8').read()
import glob
T={'.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2'}
F={}
P=os.path.join(sys.argv[2],'') if len(sys.argv)>2 else None
if P:
    for f in sorted(glob.glob(P+'img/*.jpg')): F['img/'+os.path.basename(f)]='data:image/jpeg;base64,'+base64.b64encode(open(f,'rb').read()).decode()
for f in sorted(glob.glob(A+'img/*')+glob.glob(A+'fonts/*.ttf')+glob.glob(A+'fonts/*.woff2')):
    F[f[len(A):]]=f"data:{T[os.path.splitext(f)[1]]};base64,"+base64.b64encode(open(f,'rb').read()).decode()
seed=json.load(open(P+'dane-startowe.json',encoding='utf8')) if P else None
js=lambda t:re.sub(r'</(script)',r'<\\/\1',t,flags=re.I).replace('<!--','<\\!--')
h=r('index.html'); css=re.sub(r'url\((fonts/[^)]+)\)',lambda m:f'url({F[m[1]]})',r('style.css'))
h=re.sub(r'<meta name="claude:search"[^>]*>\n','',h)
h=h.replace('<meta name="viewport"','<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'self\' https://api.github.com">\n<meta name="viewport"',1)
if CRM: h=h.replace(' https://api.github.com','',1); css+=r('crm.css')
h=h.replace('<link rel="stylesheet" href="style.css">',f'<link rel="icon" href="{F["img/logo.png"]}">\n<style>\n{css}\n</style>')
h=re.sub(r'src="(img/logo[^"]*)"',lambda m:f'src="{F[m[1]]}"',h)
F.pop('img/logo-dark.png'); [F.pop(k) for k in list(F) if k.endswith('.woff2')]
U='https://filipcepiga.github.io/gang-case-konfigurator/'; T='Gang Case Konfigurator'; O='Aplikacja Fabryki Dźwięku. Wejście po zalogowaniu.'
h=h.replace('<meta name="viewport"',f'<meta name="robots" content="noindex">\n<meta name="description" content="{O}">\n<meta property="og:title" content="{T}">\n<meta property="og:description" content="{O}">\n<meta property="og:url" content="{U}">\n<meta name="viewport"',1)
first='<script src="vendor/jspdf.umd.min.js" defer></script>'
out=['<script>window.LOCAL='+json.dumps({'files':F,**({'seed':seed} if P else {}),**({'crm':True} if CRM else {})},ensure_ascii=False).replace('</','<\\/').replace('<!--','<\\!--')+'</script>']
for f in ['vendor/jspdf.umd.min.js','draw.js','brain.js','xlsx.js','local.js','crm.js' if CRM else 'cloud.js','app.js']: out.append('<script>\n'+js(r(f))+'\n</script>')
i=h.index(first); j=h.index('</body>'); h=h[:i]+'\n'.join(out)+'\n'+h[j:]
o=sys.argv[1] if len(sys.argv)>1 else os.path.join(A,'..','index.html'); os.makedirs(os.path.dirname(o),exist_ok=True)
open(o,'w',encoding='utf8').write(h); print(o,len(h.encode()))
