"""Download named public manufacturer documents, preserving originals and checksums."""
import hashlib,json,pathlib,urllib.request,ssl,certifi
root=pathlib.Path(__file__).resolve().parent.parent/'research/machines'
records=json.loads((root/'sources.json').read_text())
for source in records:
 try:
  request=urllib.request.Request(source['url'],headers={'User-Agent':'Mozilla/5.0 (FactoryMind educational research)'})
  with urllib.request.urlopen(request,timeout=40,context=ssl.create_default_context(cafile=certifi.where())) as response:
   content=response.read(15000001)
   if len(content)>15000000:raise ValueError('File exceeds 15 MB research limit')
   if source['file'].endswith('.pdf') and not content.startswith(b'%PDF-'):raise ValueError('Response is not a PDF')
   (root/source['file']).write_bytes(content)
   source.update(downloaded=True,bytes=len(content),sha256=hashlib.sha256(content).hexdigest(),retrieved='2026-11-25',resolvedUrl=response.url)
 except Exception as error:source.update(downloaded=False,error=str(error))
 print(source['id'],source['downloaded'],source.get('bytes',source.get('error')))
(root/'download-report.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
