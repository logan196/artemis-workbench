import json,re,ast,os
P='portals/'; O='web/public/data/'
def lim(n):
    s=open(P+n+'/index.html').read(); m=re.search(r'lim\.innerHTML=\s*(\[.*?\])\s*\.map',s,re.S); return ast.literal_eval(m.group(1))
def j(n): return json.load(open(P+n+'/data.json'))
out={}
# generic cluster portals (stroma, colony, cephalon, lumen)
for n in ['stroma','colony','cephalon','lumen']:
    d=j(n); gs=sorted({c[3] for c in d['cells']}); GC=['#8ab4ff','#3cc0ad','#e0a84a','#d77aa8','#9bd16b','#c792ea']
    out[n]={'id':n,'type':'map','page':d['page'],'title':d['title'],'acc':d['acc'],'org':d['org'],'sub':'%s cells shown of %s'%(format(d['n'],','),format(d['total'],',')),
     'stats':[[d['n'],'cells shown']]+([[d['pur'][0],'cluster kNN purity (shuffled %s)'%d['pur'][1]]]),
     'modes':[{'name':'Cluster (mine, unnamed)','labels':[[l['name'],l['color']] for l in d['labs']]},{'name':d['grouplabel'],'labels':[[g,GC[i%6]] for i,g in enumerate(gs)]}],
     'cells':[[c[0],c[1],c[2],gs.index(c[3])] for c in d['cells']],
     'table':{'head':['Cluster','Cells','Detail'],'rows':[[l['name'],format(l['n'],','),' · '.join(l['markers'])] for l in d['labs']],'colors':[l['color'] for l in d['labs']]},
     'results':d.get('results'),'lim':d['lim']}
d=j('chronos'); SC=['#8ab4ff','#3cc0ad','#e0a84a','#d77aa8']
out['chronos']={'id':'chronos','type':'map','page':'CHRONOS','title':d['title'],'acc':d['acc'],'org':'Strongylocentrotus purpuratus','sub':'%s cells, stages %s'%(format(d['n'],','),', '.join(d['stages'])),
 'stats':[[d['n'],'cells (4 stages)'],[d['shared'],'shared genes'],[d['pur'][0],'label kNN purity (shuffled %s)'%d['pur'][1]],[d['pur'][2],'stage kNN purity (shuffled %s)'%d['pur'][3]]],
 'modes':[{'name':'Author cell-type label','labels':[[l['name'],l['color']] for l in d['labs']]},{'name':'Stage (hpf)','labels':[[s,SC[i]] for i,s in enumerate(d['stages'])]}],
 'cells':[[c[0],c[1],c[2],c[3]] for c in d['cells']],
 'table':{'head':['Author label','Cells per stage','kNN purity'],'rows':[[l['name'],' / '.join(map(str,l['counts'])),'%.2f'%l['purity']] for l in d['labs']],'colors':[l['color'] for l in d['labs']]},'lim':lim('chronos')}
d=j('genesis')
out['genesis']={'id':'genesis','type':'map','page':'GENESIS','title':d['title'],'acc':d['acc'],'org':'Nematostella vectensis','sub':'%s cells'%format(d['n'],','),
 'stats':[[d['n'],'cells'],[d['genes'],'genes (>=10 cells)'],[d['mg'],'median genes / cell'],[d['purity'][0],'kNN purity (shuffled %s)'%d['purity'][1]]],
 'modes':[{'name':'Cluster','labels':[[c['name'],c['color']] for c in d['clusters']]},{'name':'Reporter line','labels':[['FoxL2','#3cc0ad'],['SoxC','#e0a84a'],['Elav','#b79cf5']]},{'name':'Day post photoconversion','labels':[['2 days','#8ab4ff'],['4 days','#e0a84a'],['7 days','#d77aa8']]},{'name':'Reporter color','labels':[['green (new)','#6fd36f'],['orange','#e0a84a'],['red (photoconverted)','#e0584a'],['no call','#555d5b']]}],
 'cells':[[c[0],c[1],c[2],c[3],c[4],c[5]] for c in d['cells']],
 'table':{'head':['Cluster','Cells','Photoconversion state (green / orange / red %)'],'rows':[[c['name'],format(c['n'],','),'%d / %d / %d%%  (kNN purity %.2f)'%(round(c['green']*100),round(c['orange']*100),round(c['red']*100),c['purity'])] for c in d['clusters']],'colors':[c['color'] for c in d['clusters']]},'lim':lim('genesis')}
d=j('cardia')
out['cardia']={'id':'cardia','type':'volcano','page':'CARDIA','title':d['title'],'acc':d['acc'],'org':'human iPSC-cardiomyocytes','sub':'18 libraries · 3 patients',
 'stats':[[d['n']['genes'],'genes tested'],[d['n']['fdr'],'FDR < 0.05'],[d['n']['strict'],'FDR, |LFC|>1, 3/3 patients'],[d['n']['null'],'beat permutation null']],'pts':d['pts'],'bench':d['bench'],'lim':d['lim']}
for k,v in out.items(): json.dump(v,open(O+k+'.json','w'),separators=(',',':'))
json.dump([{'id':k,'page':v['page'],'acc':v['acc'],'title':v['title'],'org':v['org']} for k,v in out.items()],open(O+'index.json','w'))
print({k:os.path.getsize(O+k+'.json')//1024 for k in out})
