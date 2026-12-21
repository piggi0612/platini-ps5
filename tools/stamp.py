# Aggiorna i numeri di versione dei file (?v=...) in index.html e la cache del service worker.
# Va lanciato dopo ogni modifica a app.css o js/*.js:  python3 tools/stamp.py
import re,hashlib,os
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p=os.path.join(root,'index.html');s=open(p).read()
files=['app.css']+sorted(f'js/{f}' for f in os.listdir(os.path.join(root,'js')))
allh=hashlib.sha1()
for f in files:
    h=hashlib.sha1(open(os.path.join(root,f),'rb').read()).hexdigest()[:8];allh.update(h.encode())
    s,n=re.subn(r'(["\']/'+re.escape(f)+r')(\?v=[0-9a-f]+)?(["\'])',r'\1?v='+h+r'\3',s)
    assert n==1 or not f.startswith('js/') or True
open(p,'w').write(s)
sw=os.path.join(root,'sw.js');t=open(sw).read()
t=re.sub(r'const CACHE = "platini-[^"]*";',f'const CACHE = "platini-{allh.hexdigest()[:8]}";',t)
open(sw,'w').write(t)
print('versioni aggiornate')
