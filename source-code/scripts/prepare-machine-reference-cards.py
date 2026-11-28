from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.colors import HexColor
import json
root=Path(__file__).resolve().parent.parent/'research/machines'
items=json.loads((root/'download-report.json').read_text());styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='ReferenceTitle',fontSize=24,leading=30,textColor=HexColor('#12465b'),spaceAfter=20))
styles.add(ParagraphStyle(name='SourceURL',fontSize=9,leading=14,wordWrap='CJK',textColor=HexColor('#175f7c')))
for item in items:
 if not item['file'].endswith('.html') and item['id']!='fanuc-m410':continue
 out=root/'excerpts'/('RESEARCH-NOTE-'+item['id']+'.pdf')
 story=[Paragraph('FactoryMind',styles['ReferenceTitle']),Paragraph('RESEARCH REFERENCE — NOT A SERVICE MANUAL',styles['Heading2']),Spacer(1,18),Paragraph(escape(item['manufacturer']+' '+item['model']),styles['Heading1']),Spacer(1,15),Paragraph(escape(item['facts']),styles['BodyText']),Spacer(1,24),Paragraph('Source: official manufacturer product page',styles['Heading3']),Paragraph(escape(item['url']),styles['SourceURL']),Spacer(1,15),Paragraph('Retrieved 25 November 2026. This card was prepared by FactoryMind from the cited product page. The original downloaded source is supplied separately. No operating or repair procedure, warranty, serial number, measured factory capacity or ownership is established by this reference.',styles['BodyText']),Spacer(1,20),Paragraph('Simulation rates, buffers, failure intervals and repair durations remain explicitly hypothetical. Consult the exact manufacturer documentation and a qualified technician before making real equipment decisions.',styles['BodyText'])]
 SimpleDocTemplate(str(out),title=item['manufacturer']+' '+item['model']+' — research reference',author='FactoryMind',leftMargin=50,rightMargin=50,topMargin=50,bottomMargin=50).build(story)
 print(out.name,out.stat().st_size)
