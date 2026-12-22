VERDEPACK · PAPER PACKAGING DEMO

ALL CSV RECORDS ARE SYNTHETIC. These are illustrative FactoryMind fixtures, not measurements from VerdePack or Bosch.

40 synthetic shifts (20 per period) and 160 synthetic events (80 per period). The dates, losses, quantities and improvements are generated assumptions. Each CSV row carries DataOrigin=synthetic and FactoryId=verde-pack.

Factory profile: factory.verde-pack.json. Its stage names, capacities and SVG visual types configure the app. The CSV schemas are compatible with the FactoryMind OEE and downtime importers. CSV durations are minutes; shift time fields are seconds; quantities are individual pieces. OEE factors are fractions.

Reproduce with Python standard library: python3 scripts/generate_verde_demo.py
Synthetic fixtures are released under CC0-1.0. The real Zenodo datasets elsewhere retain their original CC BY 4.0 attribution.
