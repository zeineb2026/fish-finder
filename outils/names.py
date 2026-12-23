import json,urllib.request,urllib.parse,time
q="Ċirkewwa|Marfa|Ahrax Point|Mellieħa Bay|St. Paul's Island|Qawra Point|Għallis Tower|Qrejten Point|Sliema|St. Julian's|Dragut Point|Żonqor Point|Marsaskala|Delimara Point|Munxar, Marsaskala|Benghisa|Blue Grotto, Malta|Għar Lapsi|Dingli Cliffs|Fomm ir-Riħ|Ras il-Wahx|Golden Bay|Ras il-Qammieħ|Filfla|Comino|Mġarr Harbour, Gozo|Ħondoq ir-Rummien|Xlendi|Dwejra, Gozo|San Dimitri Point|Marsalforn|Reqqa Point|Ramla Bay|Daħlet Qorrot|Ta' Ċenċ".split('|')
for n in q:
    u="https://nominatim.openstreetmap.org/search?"+urllib.parse.urlencode(dict(q=n,format='json',limit=1,viewbox='14.1,36.15,14.7,35.7',bounded=1))
    try:
        r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'fishfinder-dev/0.1'}),timeout=6))
        print(n,'|',*( (r[0]['lat'][:7],r[0]['lon'][:7],r[0]['display_name'][:50]) if r else ('-',)),flush=True)
    except Exception as e: print(n,'ERR',e,flush=True)
    time.sleep(1)
