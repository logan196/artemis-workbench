import sys,tarfile,urllib.request,os
gsm,name=sys.argv[1],sys.argv[2]
u=f"https://ftp.ncbi.nlm.nih.gov/geo/samples/{gsm[:-3]}nnn/{gsm}/suppl/{gsm}_{name}.tar.gz"
want=('cell_feature_matrix.h5','cells.csv.gz','experiment.xenium','gene_panel.json','analysis_summary.html')
need=set(want[:4]);got=set()
t=tarfile.open(fileobj=urllib.request.urlopen(u),mode='r|gz')
for m in t:
    b=os.path.basename(m.name)
    if m.isfile() and b in want:
        d=f'/tmp/kat/{name}';os.makedirs(d,exist_ok=True)
        open(f'{d}/{b}','wb').write(t.extractfile(m).read());got.add(b);print(name,b,m.size,flush=True)
    if need<=got:break
