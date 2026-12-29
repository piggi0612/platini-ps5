# Rifà games.json (nomi per la ricerca), plus.json (copia di riserva del catalogo Plus) e lib/ids.js (nome → codici PlayStation).
# uso: python -X utf8 tools/catalogo.py <cartella con le liste scaricate>
#   *-list.json  da www.playstation.com/bin/imagic/gameslist?locale=it-it&categoryList=…   wd-*.tsv  da Wikidata (CC0): giochi per console e PC
import json,re,unicodedata,glob,os,sys
D=sys.argv[1];R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def key(s):  # come catKey in lib/catalog.js
    s=re.sub('[™®©]','',s);s=re.sub('[\u0300-\u036f]','',unicodedata.normalize('NFD',s)).lower();s=re.sub('[^a-z0-9]+',' ',s).strip()
    s=re.sub(r'\b(ps ?[45]|playstation ?[45])( edition)?\b',' ',s);s=re.sub(r'^(trofei|trophies)( di| per| of)? ','',s)
    return re.sub(' +',' ',s).strip()[:120]
def nice(s):
    s=re.sub('[™®©]','',s).replace('’',"'")
    s=re.sub(r'\s*[-–:(\[]?\s*\bPS4\b\s*(&|e|and|/|\+)\s*\bPS5\b[)\]]?\s*$','',s,flags=re.I);s=re.sub(r'\s*\(?\b(for|per)?\s*PS[45]\)?\s*$','',s,flags=re.I)
    return re.sub(r'\s+',' ',s).strip()
L={}
for p in glob.glob(D+'/*-list.json'):
    try:L[os.path.basename(p)[:-5]]=[g for k in json.load(open(p,encoding='utf8')) for g in k['games']]
    except (ValueError,KeyError,TypeError):pass
names={}
def add(n):
    n=nice(n);k=key(n)
    if k and n and not re.fullmatch(r'Q\d+',n):names.setdefault(k,n)
for n in json.load(open(R+'/games.json',encoding='utf8')):add(n)
for l in L.values():
    for g in l:add(g['name'])
for p in sorted(glob.glob(D+'/wd-*.tsv')):
    for r in open(p,encoding='utf8').read().split('\n')[1:]:
        m=re.match(r'<[^>]+>\t"(.*)"@(?:en|mul)\t',r)
        if m:add(re.sub(r'\\(.)',r'\1',m.group(1)))
out=sorted(names.values(),key=lambda s:s.lower())
open(R+'/games.json','w',encoding='utf8',newline='').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
ids={}
for l in L.values():
    for g in l:
        m=re.search(r'(?:CUSA|PPSA)\d{5}_00',g.get('productId') or '') or re.search(r'(?:CUSA|PPSA)\d{5}_00',g.get('imageUrl') or '')
        k=key(nice(g['name']))
        if m and k:ids.setdefault(k,[]);m[0][:-3] in ids[k] or ids[k].append(m[0][:-3])
open(R+'/lib/ids.js','w',encoding='utf8',newline='').write('// Nome del gioco → codici PlayStation. File creato da tools/catalogo.py: non si modifica a mano.\nexport default `'+'\n'.join(k+'|'+','.join(v[:4]) for k,v in sorted(ids.items()))+'`;\n')
T={}
for c,t in [('plus-games-list','e'),('ubisoft-classics-list','e'),('plus-classics-list','p'),('plus-monthly-games-list','m')]:
    for g in L[c]:
        n=nice(g['name']);k=key(n);x=T.setdefault(k,[n,'',''.join(sorted({d[-1] for d in g.get('device') or [] if d in('PS4','PS5')})),sorted(set(g.get('genre') or []))[:3],g['imageUrl']])
        if t not in x[1]:x[1]+=t
open(R+'/plus.json','w',encoding='utf8',newline='').write(json.dumps({'at':sys.argv[2],'games':sorted(T.values(),key=lambda x:x[0].lower())},ensure_ascii=False,separators=(',',':')))
print(len(out),'nomi,',len(ids),'con codice,',len(T),'nel Plus',{t:sum(t in x[1] for x in T.values()) for t in 'epm'})
