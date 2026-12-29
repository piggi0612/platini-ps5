# Rifà games.json (nomi per la ricerca) e plus.json (copia di riserva del catalogo Plus).
# uso: python -X utf8 tools/catalogo.py <cartella con le liste scaricate>
#   t4.tsv t5.tsv  da github.com/andshrew/PlayStation-Titles (MIT): titoli PS4 e PS5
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
# titoli PS4 e PS5: un nome per ogni gioco ("concept"), solo se nessuno dei suoi nomi c'è già; via demo, beta, temi e contenuti extra
BAD=re.compile(r"\b(demos?|beta|alpha|trial|prologue|test|themes?|avatars?|soundtrack|ost|artbook|dlc|season pass|expansion|add[- ]?on|upgrade|bundle|pack|skin|costume|preorder|pre-order|pre-purchase|starter|early access|playtest|preview|teaser|sampler|free version|versione di prova|supporter|companion|media player|filmskat|network test|not for sale|press|review|kiosk|dev kit|debug|sample|e3|gamescom|tgs|edition|collection'?s? upgrade)\b",re.I)
APP=re.compile(r"^(9now|7plus|10 ?play|sbs on demand|abc iview|stan|binge|kayo.*|foxtel.*|mediaset.*|raiplay|now ?tv|now|sky .*(go|store|tv).*|timvision|infinity.*|dazn|netflix|hulu.*|youtube.*|twitch|spotify.*|disney ?\+?|disney plus|(amazon )?prime video|apple tv.*|crunchyroll|funimation.*|plex|vudu|tubi.*|pluto ?tv|paramount.*|peacock.*|(hbo )?max|hbo.*|espn.*|nba (app|league pass)|nhl\.?tv|mlb\.?tv|ufc fight pass|wwe network|rakuten.*|chili|viki(:.*)?|wuaki.*|bbc .*|itvx?|itv hub|all ?4|my5|channel 4|movistar.*|canal ?\+?.*|mycanal|molotov.*|arte|zdf.*|ard .*|tvnow|rtl\+?|joyn|maxdome|viaplay|cmore|globoplay|claro.*|telecine.*|crackle|qello.*|vevo|redbull tv|red bull tv|deezer|tidal|web browser|internet browser|wallet credits?.*|playstation (now|plus|store|vue|video|app).*|ps (plus|store|now).*|live from playstation|blu-?ray.*)$|\b(e2e|smoke test|smoke|placeholder|do not use|internal|qa|certification)\b",re.I)
con={}
for p in ('t4.tsv','t5.tsv'):
    if not os.path.exists(D+'/'+p):continue
    for r in open(D+'/'+p,encoding='utf8').read().split('\n')[1:]:
        c=r.split('\t')
        if len(c)>2 and c[2].strip():con.setdefault(c[1] or c[0],[]).append((0 if len(c)>4 and re.match('EP|EU',c[4] or c[3] or '') else 1 if len(c)>3 and c[3][:2]=='EP' else 2 if len(c)>3 and c[3][:2]=='UP' else 3,c[2].strip()))
small=0
for L4 in con.values():
    if any(key(nice(n)) in names for _,n in L4):continue
    ok=[(q,n) for q,n in L4 if not BAD.search(n) and not APP.search(nice(n)) and not re.search(r'[A-Z]{2}\d{4}-|CUSA\d|PPSA\d',n) and re.search('[A-Za-z]',n) and not re.search(r'[^\u0000-\u024f\u2000-\u22ff\u2600-\u27bf]',n) and 2<len(nice(n))<=70]
    if ok:
        b=len(names);add(min(ok,key=lambda x:x[0])[1]);small+=len(names)-b
print('titoli piccoli aggiunti',small)
out=sorted(names.values(),key=lambda s:s.lower())
open(R+'/games.json','w',encoding='utf8',newline='').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
T={}
for c,t in [('plus-games-list','e'),('ubisoft-classics-list','e'),('plus-classics-list','p'),('plus-monthly-games-list','m')]:
    for g in L[c]:
        n=nice(g['name']);k=key(n);x=T.setdefault(k,[n,'',''.join(sorted({d[-1] for d in g.get('device') or [] if d in('PS4','PS5')})),sorted(set(g.get('genre') or []))[:3],g['imageUrl']])
        if t not in x[1]:x[1]+=t
open(R+'/plus.json','w',encoding='utf8',newline='').write(json.dumps({'at':sys.argv[2],'games':sorted(T.values(),key=lambda x:x[0].lower())},ensure_ascii=False,separators=(',',':')))
print(len(out),'nomi,',len(T),'nel Plus',{t:sum(t in x[1] for x in T.values()) for t in 'epm'})
