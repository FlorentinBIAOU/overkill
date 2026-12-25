# suggest-complementary-products — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | quatre commandes : rien ; cinq : les filtres | démontrée | test_point_de_rupture_un_produit_vu_dans_quatre_commandes… |
| 2 | N0 breaking_point | deux articles de décembre appariés sur l'année, pas sur décembre | démontrée | test_point_de_rupture_deux_articles_de_decembre… |
| 3 | N0 docstring | lift contre le sac, minimum contre la paire rare | démontrée | …le_sac_present_partout…, …une_paire_vue_trop_peu… |
| 4 | N0 docstring | hors catalogue, indisponible, même groupe, doublon, paniers d'un article | démontrée | tests du même nom |
| 5 | N1 raison | les voisinages rapprochent deux substituts | démontrée | test_la_substitution_n_est_pas_proposee… |
| 6 | N1, N2 raisons, verdict | mesures sur Online Retail II | mesurées hors tests (corpus non versé au dépôt), dites en toutes lettres | script ci-dessous |
| 7 | scenario | champ saisi à la main chez Shopify et WooCommerce | lu à la source | — |
| 8 | N3 | idées d'un modèle pour un produit neuf | non testable : aucun modèle appelé | — |

## Dix entrées ordinaires

Boutique fabriquée pour le relevé (script `ten.py` plus bas), donc moins probante que le corpus public.

| Entrée | Consulté | Sortie |
|---|---|---|
| achats ordinaires | coffee | filtres (30, lift 2.486), sucre (8, 2.9) |
| sens inverse | filters | café (30, 2.486) |
| sac présent partout | mug | « no companion reaches min_lift » |
| produit neuf | grinder | « fewer orders than min_together hold this product » |
| identifiants accentués et espacés | café | filtre (6, 4.333) |
| paire vue deux fois | grinder | « no other product shares min_together orders with it » |
| produit retiré | coffee | filtres, sucre ; le retiré absent |
| deux références du même produit | filters | café seul |
| article en double | coffee | filtres (5, 3.0) |
| référence inconnue / casse différente | kettle, Coffee | « not in the catalogue » |
| petite boutique, sept commandes | coffee | « fewer orders than min_together hold this product » |

## Mesures sur corpus public

UCI Online Retail II (CC BY 4.0, https://archive.ics.uci.edu/dataset/502/online+retail+ii), converti du classeur en CSV (cinq premières colonnes). Écartées : annulations, quantités nulles ou négatives, codes sans cinq chiffres en tête.

- 41 353 commandes, 4 943 produits, médiane de 15 lignes, 378 commandes de plus de 200 produits écartées.
- Sans suggestion : 531 produits sous le minimum de commandes, 367 sans paire (près d'un sur cinq).
- Découpe chronologique (derniers 10 % en épreuve, 3 663 cas, graine 0), part des cas où les trois suggestions touchent la commande : meilleures ventes 0,201 ; N0 0,473 ; N0 sans seuil de lift 0,473 ; N0 minimum 1 sans lift 0,480 ; minimum 2 0,480 ; cosinus des colonnes 0,443 ; SVD 20/50/100/200 : 0,351 / 0,381 / 0,365 / 0,351 ; TF-IDF des libellés 0,336.
- Le corpus est celui d'un vendeur d'articles cadeaux avec des grossistes : pas de sac en caisse, coloris achetés ensemble (908 premières suggestions sur 4 045 partagent les deux derniers mots du libellé).
- Construction de la table : environ 12 s en Python, 5 s en JavaScript, mêmes sorties dans les deux langages sur tout le corpus. La latence `<1 ms` de la fiche est la lecture d'une ligne de la table.
- Non mesuré : tout encodeur neuronal, tout modèle généraliste.

## Choix écartés

mlxtend 0.25.0 (BSD 3-Clause) : non installé ; le comptage de paires tient dans la bibliothèque standard.

## Infirmé

Rien. Les seuils par défaut ne gagnent rien sur ce corpus (voir ci-dessus) ; la fiche le dit.

## Défauts de production

Aucun ouvert. Limite connue : mémoire et temps croissent avec le carré de la taille des commandes, d'où le plafond `max_products`.

## Scripts de mesure

`ten.py <dossier des extraits>` :

```python
import sys,json
sys.path.insert(0,sys.argv[1]); sys.dont_write_bytecode=True
from n0 import build_table, for_product
cat={s:{} for s in "coffee filters filters-4 mug bag grinder sugar descaler old".split()}
cat['filters']={'group':'paper'}; cat['filters-4']={'group':'paper'}; cat['old']={'available':False}
base=([["coffee","filters","bag"]]*30+[["coffee","sugar","bag"]]*8+[["mug","bag"]]*40+[["bag"]]*20+[["coffee"]]*12+[["filters"]]*5+[["mug"]]*30)
def show(name,orders,viewed,c=cat,**kw):
    r=for_product(build_table(orders,c,**kw),viewed)
    print(name,'|',viewed,'->',[(s['id'],s['together'],s['lift']) for s in r['suggestions']] or r['reason'])
show('ordinary',base,'coffee')
show('reverse',base,'filters')
show('popular bag only',base,'mug')
show('new product',base,'grinder')
show('accented/space ids',[[" café ","filtre"]]*6+[["thé"]]*20,'café',{'café':{},'filtre':{},'thé':{}})
show('pair seen twice',base+[["grinder","descaler"]]*2+[["grinder"]]*5,'grinder')
show('retired',base+[["coffee","old"]]*20,'coffee')
show('two refs',base+[["filters","filters-4"]]*20,'filters')
show('double line',[["coffee","coffee","filters"]]*5+[["mug"]]*10,'coffee')
show('unknown',base,'kettle')
show('case differs',base,'Coffee')
show('small shop',[["coffee","filters"]]*3+[["mug"]]*4,'coffee')
```

`eval.py lines.csv <dossier des extraits>` :

```python
import csv, sys, time, collections, statistics, random
sys.path.insert(0, sys.argv[2]); sys.dont_write_bytecode=True
import n0
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.decomposition import TruncatedSVD
inv=collections.defaultdict(list); date={}; desc={}
for r in csv.reader(open(sys.argv[1])):
    i,code,d,q,dt=r
    code=code.strip()
    if i.startswith('C') or not code[:5].isdigit() or float(q or 0)<=0: continue
    inv[i].append(code); date[i]=float(dt); desc[code]=d.strip()
ids=sorted(inv,key=lambda i:(date[i],i))
baskets=[inv[i] for i in ids]
sizes=[len(set(b)) for b in baskets]
cat={c:{} for c in desc}
print('orders',len(baskets),'products',len(cat),'median',statistics.median(sizes),'max',max(sizes),'single',sum(s==1 for s in sizes),'over200',sum(s>200 for s in sizes))
t=time.time(); rep=n0.build_table(baskets,cat); print('build s',time.time()-t)
print(collections.Counter(r['reason'] or 'ok' for r in rep['products'].values()), 'counted', rep['orders'], 'skipped', len(rep['skipped']))
freq=collections.Counter(x for b in baskets for x in set(b))
top=freq.most_common(5)
print('top',[(desc[c],n/len(baskets)) for c,n in top])
for c in [c for c,_ in top]+['22423','21232','85123A','22745','21080','22632','22960','48138']:
    if c in rep['products']:
        r=rep['products'][c]; print(c,desc[c],r['orders'],r['reason'],[(desc[s['id']],s['together'],s['confidence'],s['lift']) for s in r['suggestions']])
sib=tot=0
for a,r in rep['products'].items():
    if r['suggestions']:
        b=r['suggestions'][0]['id']; tot+=1
        x=desc[a].split(); y=desc[b].split()
        sib+= len(x)>2 and x[-2:]==y[-2:]
print('first suggestion sharing last two words',sib,tot)
cut=int(len(baskets)*0.9)
train=baskets[:cut]; test=[sorted(set(b)) for b in baskets[cut:]]; test=[b for b in test if 2<=len(b)<=200]
rng=random.Random(0)
cases=[(rng.choice(b),b) for b in test]
tc=collections.Counter(x for b in train for x in set(b))
known={c:{} for c in tc}
def ev(name,f):
    hit=shown=0
    for a,b in cases:
        s=f(a)[:3]; shown+=bool(s); hit+=bool(set(s)&set(b)-{a})
    print('%-18s shown %.3f hit %.3f hit_when_shown %.3f'%(name,shown/len(cases),hit/len(cases),hit/max(shown,1)))
print('cases',len(cases))
pop=[c for c,_ in tc.most_common(4)]
ev('popularity',lambda a:[c for c in pop if c!=a])
for name,kw in [('n0 default',{}),('n0 no lift',dict(min_lift=0)),('n0 min1 no lift',dict(min_lift=0,min_together=1)),('n0 min2',dict(min_together=2))]:
    T=n0.build_table(train,known,**kw)['products']
    ev(name,lambda a,T=T:[s['id'] for s in T.get(a,{'suggestions':[]})['suggestions']])
cols=sorted(tc); ix={c:i for i,c in enumerate(cols)}
rows=[];cc=[]
for r,b in enumerate(train):
    for x in set(b): rows.append(r);cc.append(ix[x])
M=csr_matrix((np.ones(len(rows)),(rows,cc)),shape=(len(train),len(cols)))
for dim in (20,50,100,200):
    V=TruncatedSVD(dim,random_state=0).fit(M).components_.T
    V/=np.linalg.norm(V,axis=1,keepdims=True)+1e-12
    def f(a,V=V):
        if a not in ix: return []
        s=V@V[ix[a]]; s[ix[a]]=-9
        return [cols[j] for j in np.argsort(-s)[:3]]
    ev('svd %d'%dim,f)
C=(M.T@M).toarray(); n=np.sqrt(np.diag(C)); Cn=C/np.outer(n,n); np.fill_diagonal(Cn,0)
ev('cosine',lambda a:[cols[j] for j in np.argsort(-Cn[ix[a]])[:3] if Cn[ix[a]][j]>0] if a in ix else [])
```

Comparaison par les libellés (suite de la même lecture et du même découpage, `baskets` et `desc` comme ci-dessus) :

```python
# text look-alikes, same holdout as eval.py
import random
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
cut=int(len(baskets)*0.9); train=baskets[:cut]
test=[b for b in (sorted(set(b)) for b in baskets[cut:]) if 2<=len(b)<=200]
rng=random.Random(0); cases=[(rng.choice(b),b) for b in test]
cols=sorted({x for b in train for x in b}); ix={c:i for i,c in enumerate(cols)}
X=TfidfVectorizer().fit_transform([desc[c] or c for c in cols])
hit=shown=0
for a,b in cases:
    if a not in ix: continue
    s=(X@X[ix[a]].T).toarray().ravel(); s[ix[a]]=-1
    out=[cols[j] for j in np.argsort(-s,kind='stable')[:3]]; shown+=1; hit+=bool(set(out)&set(b)-{a})
print('text shown',shown/len(cases),'hit',hit/len(cases))
```
