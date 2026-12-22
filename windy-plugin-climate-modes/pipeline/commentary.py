"""Expert commentary that agencies publish and keep updating, tagged with the plugin's mode ids.

* NOAA CPC ENSO Diagnostic Discussion (monthly, public domain)
* Bureau of Meteorology Climate Driver Update (fortnightly; ENSO, IOD, SAM; CC BY 4.0)
* NOAA CPC Monthly Ocean Briefing (monthly PDF; one or more bullets on many ocean modes)

Each item: {id, source, title, url, issued (YYYY-MM-DD), cadenceDays, license, modes: [ids],
paragraphs: [str]} (the briefing gives one item per mode). Every fetch is optional.
"""
from __future__ import annotations

import datetime as dt
import html as htmllib
import re
from pathlib import Path

from common import BROWSER_HEADERS, download, http_get, log

CPC_ENSO_URL = 'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml'
BOM_URL = 'https://www.bom.gov.au/climate/enso/'
CPC_BRIEFING_PDF = 'https://www.cpc.ncep.noaa.gov/products/GODAS/ocean_briefing_gif/global_ocean_monitoring_current.pdf'
CPC_BRIEFING_PAGE = 'https://www.cpc.ncep.noaa.gov/products/GODAS/ocean_briefing.shtml'

NOAA_LICENSE = 'U.S. government work, public domain'
BOM_LICENSE = 'Bureau of Meteorology, © Commonwealth of Australia, CC BY 4.0'

MONTHS = {m: i for i, m in enumerate(
    ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
     'november', 'december'], 1)}


def _text(fragment: str) -> str:
    t = htmllib.unescape(re.sub(r'<[^>]+>', ' ', fragment)).replace('\ufeff', '').replace('\xa0', ' ')
    t = re.sub(r'\s*\[\s*Figs?\.[^\]]*\]', '', t)  # "[Fig. 3]" links of the CPC text
    t = re.sub(r'\s+', ' ', t).strip()
    return re.sub(r'\s+([.,;:)])', r'\1', t)


def _date(text: str) -> str | None:
    """'10 December 2026' / 'December 10, 2026' -> '2026-12-10'"""
    m = re.search(r'(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})', text)
    if m and m.group(2).lower() in MONTHS:
        return dt.date(int(m.group(3)), MONTHS[m.group(2).lower()], int(m.group(1))).isoformat()
    m = re.search(r'([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})', text)
    if m and m.group(1).lower() in MONTHS:
        return dt.date(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2))).isoformat()
    return None


# ------------------------------------------------------------------ CPC ENSO discussion
def cpc_enso() -> list[dict]:
    page = http_get(CPC_ENSO_URL, timeout=60, tries=3).content.decode('latin-1')
    head, _, rest = page.partition('Synopsis')
    if not rest:
        raise ValueError('no synopsis')
    issued = _date(_text(head[-3000:]))
    status = re.search(r'ENSO Alert System Status:(.*?)</a>', page, re.S)
    synopsis, _, body = rest.partition('</p>')
    paras = [_text(synopsis).lstrip(': ').strip()]
    for chunk in re.findall(r'<p[^>]*>(.*?)</p>', body, re.S):
        t = _text(chunk)
        if not t or t.startswith('This discussion is a consolidated effort'):
            break
        paras.append(t)
    nxt = re.search(r'next ENSO Diagnostics? Discussion is scheduled for ([^.<]+)', page)
    log(f'CPC ENSO discussion issued {issued}')
    return [{
        'id': 'cpc-enso',
        'source': 'NOAA CPC',
        'title': 'ENSO Diagnostic Discussion',
        'status': _text(status.group(1)) if status else None,
        'url': CPC_ENSO_URL,
        'issued': issued,
        'next': _date(nxt.group(1)) if nxt else None,
        'cadenceDays': 31,
        'license': NOAA_LICENSE,
        'modes': ['enso'],
        'paragraphs': [p for p in paras if p],
    }]


# ------------------------------------------------------------------ BoM Climate Driver Update
BOM_TAGS = [
    ('enso', r'\bEl Ni[ñn]o|\bLa Ni[ñn]a|\bENSO\b|Ni[ñn]o ?3|Southern Oscillation|Pacific trade winds'),
    ('iod', r'Indian Ocean Dipole|\bIOD\b'),
    ('sam', r'Southern Annular Mode|\bSAM\b'),
    ('mjo', r'Madden|\bMJO\b'),
]


def bom_drivers() -> list[dict]:
    page = http_get(BOM_URL, timeout=60, tries=2).text
    m = re.search(r'Issued\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})', page)
    if not m:
        raise ValueError('no issue date')
    issued = _date(m.group(1))
    tail = page[m.end():]
    tail = tail.split('Product code', 1)[0]
    blocks = [_text(b) for b in re.findall(r'<(?:p|li|h2|h3)[^>]*>(.*?)</(?:p|li|h2|h3)>', tail, re.S)]
    blocks = [b for b in blocks if b]
    headline = blocks[0] if blocks and len(blocks[0]) < 120 and not re.search(r'[.!?]$', blocks[0]) else None
    items: dict[str, list[str]] = {}
    headline_tags = [k for k, rx in BOM_TAGS if headline and re.search(rx, headline, re.I)]
    current = headline_tags[0] if len(headline_tags) == 1 else None
    for b in blocks[1 if headline else 0:]:
        tags = [k for k, rx in BOM_TAGS if re.search(rx, b, re.I)]
        if tags:
            for tag in tags:
                items.setdefault(tag, []).append(b)
            # A comparison does not establish a topic for the next paragraph.
            current = tags[0] if len(tags) == 1 else None
            continue
        if re.search(r'Atlantic|Indian Ocean|Pacific Ocean', b, re.I):
            current = None
            continue
        if not current or len(b) < 60:
            continue
        if re.search(r'sea surface temperatures|SSTs', b, re.I) and current != 'enso':
            current = None  # paragraphs on Australian / global SSTs belong to no mode
            continue
        items.setdefault(current, []).append(b)
    log(f'BoM Climate Driver Update issued {issued}: {sorted(items)}')
    return [{
        'id': f'bom-{k}',
        'source': 'Bureau of Meteorology',
        'title': 'Climate Driver Update',
        'headline': headline if k in headline_tags else None,
        'url': BOM_URL,
        'issued': issued,
        'cadenceDays': 14,
        'license': BOM_LICENSE,
        'modes': [k],
        'paragraphs': v[:5],
    } for k, v in items.items()]


# ------------------------------------------------------------------ CPC Monthly Ocean Briefing
# a bullet goes to every mode whose pattern it matches
BRIEFING_TAGS = [
    ('nino12', r'Ni(ñ|n)o ?1\s*\+\s*2'),
    ('enso', r'\brNi[ñn]o|equatorial Pacific|eastern Pacific|tropical Pacific'),
    ('wwv', r'WWV|recharge|discharge|CTP'),
    ('kelvin', r'Kelvin|D20|thermocline|subsurface (warming|anomal|temperature)'),
    ('wwb', r'[Ww]esterly wind|WWB'),
    ('pdo', r'\bPDO'),
    ('iod', r'\bIOD\b|\bDMI\b|(?<!Subtropical )Indian Ocean Dipole'),
    ('iobm', r'\bIOBM\b|Indian Ocean Basin Mode'),
    ('atl', r'ATL ?3|Atl ?3|Atlantic Ni|thermocline in the (western|eastern|) ?\(?\w*\)? ?Atlantic|along eastern \(western\) thermocline in the Atlantic'),
    ('amm', r'north tropical At|tropical North (and South )?Atlantic|\bTNA\b|Meridional (Gradient|Mode)'),
    ('nao', r'\bNAO\b'),
    ('amo', r'\bAMO\b|Atlantic Multidecadal Oscillation'),
    ('cni', r'California|Mexico|Washington'),
    ('chile', r'South America|Peru|Chile'),
]
# bullets on these topics are not about the modes above even when a pattern matches
BRIEFING_SKIP = r'sea ice|hurricane|named storms|\bACE\b|wind shear|salinity|SSS'
# Explicit mode names remain meaningful in comparisons. Generic processes
# (e.g. thermocline changes) require compatible geographic context.
BASINS = {
    'pacific': r'\bPacific\b|Ni[ñn]o|\bENSO\b|\bPDO\b',
    'atlantic': r'\bAtlantic\b|\bATL ?3\b|\bAMM\b|\bAMO\b|\bTNA\b',
    'indian': r'\bIndian Ocean\b|\bIOD\b|\bDMI\b|\bIOBM\b',
}
EXPLICIT = {
    'enso': r'\bENSO\b|(?<!Atlantic )El Ni[ñn]o|La Ni[ñn]a|\br?Ni[ñn]o ?3',
    'wwv': r'\bWWV\b',
    'kelvin': r'Pacific Kelvin',
    'amm': r'\bAMM\b|Atlantic Meridional Mode|\bTNA\b',
}


def briefing_tags(text: str) -> set[str]:
    tags = set()
    for clause in re.split(r'[;.!?]\s+|\s+(?:while|whereas)\s+', text, flags=re.I):
        basins = {key for key, rx in BASINS.items() if re.search(rx, clause, re.I)}
        for mode, rx in BRIEFING_TAGS:
            if mode in EXPLICIT and re.search(EXPLICIT[mode], clause, re.I):
                tags.add(mode)
                continue
            if not re.search(rx, clause, re.I):
                continue
            if mode in {'enso', 'kelvin', 'wwb', 'wwv'}:
                if basins - {'pacific'} or re.search(r'North Pacific|South Pacific', clause, re.I):
                    continue
            if mode == 'amm' and basins != {'atlantic'}:
                continue
            tags.add(mode)
    return tags


def _similar(a: str, b: str) -> bool:
    wa, wb = set(re.findall(r'\w+', a.lower())), set(re.findall(r'\w+', b.lower()))
    return len(wa & wb) / max(1, min(len(wa), len(wb))) > 0.7


def _bullets(page_text: str) -> list[str]:
    out, cur = [], None
    for raw in page_text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if re.match(r'^[-–•]\s*\S', line):
            if cur:
                out.append(cur)
            cur = re.sub(r'^[-–•]\s*', '', line)
        elif cur is not None and not re.search(r'[.!?]\s*$', cur):
            cur += ' ' + line
        elif cur is not None:
            out.append(cur)
            cur = None
    if cur:
        out.append(cur)
    clean = []
    for b in out:
        b = re.sub(r'\s+', ' ', b).replace(' ,', ',').strip()
        b = re.sub(r'(\d)\s?o\s?C\b', r'\1 °C', b).replace('⁰C', ' °C').replace('⁰', '°')
        b = re.sub(r'\boC\b', '°C', b)
        if 'Ã' in b or 'Â' in b:
            try:
                b = b.encode('latin-1').decode('utf-8')
            except UnicodeError:
                b = b.replace('Ã±', 'ñ').replace('Â', '')
        if len(b) > 25 and b.endswith('.'):
            clean.append(b)
    return clean


def cpc_briefing(cache: Path) -> list[dict]:
    import pypdf

    pdf = download(CPC_BRIEFING_PDF, cache / 'commentary' / 'ocean_briefing.pdf', max_age_hours=20)
    reader = pypdf.PdfReader(str(pdf))
    pages = [(p.extract_text() or '') for p in reader.pages]
    issued = _date(pages[0])
    per_mode: dict[str, list[str]] = {}
    for i, text in enumerate(pages[2:], start=3):
        if re.search(r'Backup Slides|Acknowledgement', text):
            break  # appendix
        for b in _bullets(text):
            if re.search(BRIEFING_SKIP, b, re.I) or (i == 3 and len(b) < 40):
                continue
            for mode in sorted(briefing_tags(b)):
                have = per_mode.setdefault(mode, [])
                if not any(_similar(b, x) for x in have):
                    have.append(b)
    log(f'CPC Ocean Briefing {issued}: {", ".join(f"{k} {len(v)}" for k, v in per_mode.items() if v)}')
    return [{
        'id': f'cpc-briefing-{k}',
        'source': 'NOAA CPC',
        'title': 'Monthly Ocean Briefing',
        'url': CPC_BRIEFING_PAGE,
        'issued': issued,
        'cadenceDays': 31,
        'license': NOAA_LICENSE,
        'modes': [k],
        'paragraphs': v[:6],
        'bullets': True,
    } for k, v in per_mode.items() if v]


def build(cache: Path) -> list[dict]:
    items: list[dict] = []
    for name, fn, args in (
        ('CPC ENSO discussion', cpc_enso, ()),
        ('BoM Climate Driver Update', bom_drivers, ()),
        ('CPC Ocean Briefing', cpc_briefing, (cache,)),
    ):
        try:
            items += fn(*args)
        except Exception as e:  # commentary is optional
            log(f'{name} not available: {e}')
    return items


if __name__ == '__main__':
    import json
    import sys

    sys.stdout.reconfigure(encoding='utf-8')
    print(json.dumps(build(Path(sys.argv[1] if len(sys.argv) > 1 else '.cache')), indent=1, ensure_ascii=False))
