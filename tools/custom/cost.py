"""python tools/custom/cost.py <helper log .jsonl> ... : tokens and API price of each helper."""
import json,sys
P={'opus':(4,20,.2,5),'sonnet':(2,10,.1,2.5)}
for f in sys.argv[1:]:
    u={}
    for l in open(f,encoding='utf8',errors='ignore'):
        try:m=json.loads(l).get('message')
        except Exception: continue
        if isinstance(m,dict) and m.get('usage'): u[m.get('id')]=(m.get('model'),m['usage'])
    k=('input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens')
    t=[sum(x.get(i) or 0 for _,x in u.values()) for i in k]
    print(f[-24:],{m for m,_ in u.values()},'calls',len(u),dict(zip(('in','out','cache_read','cache_write'),t)),{n:round(sum(a*b for a,b in zip(t,p))/1e6,2) for n,p in P.items()})
