from pathlib import Path
import hashlib,sys
root=Path(__file__).resolve().parent.parent
count=0
for line in (root/'08_INVENTORY/SHA256SUMS.txt').read_text(encoding='utf-8').splitlines():
 expected,name=line.split('  ',1);p=(root/name).resolve()
 if not p.is_relative_to(root.resolve()) or not p.is_file():raise SystemExit('Missing/invalid: '+name)
 h=hashlib.sha256()
 with p.open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 if h.hexdigest()!=expected:raise SystemExit('Mismatch: '+name)
 count+=1
print(str(count)+' files verified successfully.')
