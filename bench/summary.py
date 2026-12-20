"""Run after bench.cjs, or use --read to check the published CSV alone."""
import csv
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

file = Path('results.csv')
if '--read' not in sys.argv:
    output = []
    for split in ('dev', 'test'):
        for r in json.loads(Path(split + '.json').read_text()):
            row = dict(split=split, frame=r['name'], group=r['g'], choice=r['key'],
                       ground=int(r['road']), vp=int(r['vp']), wall=int(r['facade']),
                       count=r['auto']['count'])
            for method in ('old', 'local', 'auto'):
                for key in ('sharp', 'fixed', 'share', 'area', 'p85'):
                    row[method + '_' + key] = round(r[method][key], 6)
            output.append(row)
    with file.open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=output[0], lineterminator='\n')
        writer.writeheader()
        writer.writerows(output)

with file.open() as f:
    rows = list(csv.DictReader(f))
assert len({r['frame'] for r in rows}) == 548
groups = {s: {r['group'] for r in rows if r['split'] == s} for s in ('dev', 'test')}
assert not groups['dev'] & groups['test']
for split in groups:
    sample = [r for r in rows if r['split'] == split]
    print(split, len(sample), 'groups', len(groups[split]))
    for key in ('sharp', 'fixed'):
        paired = defaultdict(list)
        for r in sample:
            paired[r['group']].append(int(int(r['auto_'+key]) > 0) - int(int(r['old_'+key]) > 0))
        pairs = [(len(g), sum(g)) for g in paired.values()]
        changes = [v for g in paired.values() for v in g]
        rng = random.Random(311)
        draws = []
        for _ in range(10000):
            grab = rng.choices(pairs, k=len(pairs))
            draws.append(100*sum(d for n,d in grab)/sum(n for n,d in grab))
        draws.sort()
        print(key, 'old / local / auto', *(sum(int(r[m+'_'+key]) > 0 for r in sample)
                                             for m in ('old','local','auto')))
        print('wins', changes.count(1), 'losses', changes.count(-1),
              'pp %.2f [%.2f, %.2f]' % (100*sum(changes)/len(changes),draws[249],draws[9749]))
