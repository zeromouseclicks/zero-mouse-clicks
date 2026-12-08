"""Builds the sample construction schedule used by the Gantt -> Last Planner app.

A conventional Gantt of an 8-storey residential building, the way it is usually
drawn in MS Project: phases, trades, one task per floor, finish-to-start links,
uneven durations per trade (so crews do not flow at the same pace).

Writes, in docs/apps/lean-planner/samples/:
  sample-es.xml / sample-en.xml   MS Project XML (MSPDI)
  sample-es.csv / sample-en.csv   the same plan as a flat table (Project "Save as Excel" style)
  sample-es.xlsx                  Excel version (needs openpyxl)

Run:  python examples/lean-planner/make_sample.py
"""
import csv
import datetime as dt
import os
from xml.sax.saxutils import escape

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "docs", "apps", "lean-planner", "samples")
START = dt.date(2027, 2, 1)  # a Monday
FLOORS = 8

T = {
    "es": {
        "project": "Torre residencial de 8 pisos (ejemplo)",
        "floor": "Piso {n}",
        "pre": "Preliminares", "survey": "Replanteo y localización", "site": "Campamento y cerramiento",
        "exc": "Excavación y movimiento de tierras",
        "found": "Cimentación", "piles": "Pilotes", "caps": "Dados y vigas de cimentación", "slab0": "Placa de contrapiso",
        "struct": "Estructura", "struct_t": "Estructura (columnas y losa)", "struct_done": "Estructura terminada",
        "grey": "Obra gris", "mason": "Mampostería", "mep": "Instalaciones hidrosanitarias y eléctricas",
        "fin": "Acabados", "plaster": "Pañete", "tile": "Enchapes", "paint": "Estuco y pintura",
        "carp": "Carpintería de madera y cocinas", "fixt": "Aparatos y acabados finales",
        "env": "Fachada y equipos", "facade": "Fachada y ventanería", "lift": "Ascensor", "ext": "Redes exteriores y urbanismo",
        "hand": "Entrega", "clean": "Aseo final y revisión", "punch": "Pendientes y entrega a propietarios", "done": "Entrega del proyecto",
        "crew": "Cuadrilla de {t}", "gc": "Constructor",
        "cols": ["Id", "Nombre de tarea", "Duración", "Comienzo", "Fin", "Predecesoras", "Nivel de esquema", "Nombres de los recursos", "% completado"],
        "day": "días", "link": {"FS": "", "SS": "CC", "FF": "FF", "SF": "CF"},
    },
    "en": {
        "project": "8-storey residential tower (sample)",
        "floor": "Floor {n}",
        "pre": "Preliminaries", "survey": "Setting out", "site": "Site set-up and hoarding",
        "exc": "Excavation and earthworks",
        "found": "Foundations", "piles": "Piles", "caps": "Pile caps and grade beams", "slab0": "Slab on grade",
        "struct": "Structure", "struct_t": "Structure (columns and slab)", "struct_done": "Structure complete",
        "grey": "Shell and core", "mason": "Masonry walls", "mep": "Plumbing and electrical rough-in",
        "fin": "Finishes", "plaster": "Plastering", "tile": "Tiling", "paint": "Skim coat and painting",
        "carp": "Doors, joinery and kitchens", "fixt": "Fixtures and final finishes",
        "env": "Envelope and equipment", "facade": "Facade and windows", "lift": "Elevator", "ext": "Site utilities and landscaping",
        "hand": "Handover", "clean": "Final cleaning and inspection", "punch": "Punch list and handover to owners", "done": "Project handover",
        "crew": "{t} crew", "gc": "General contractor",
        "cols": ["ID", "Name", "Duration", "Start", "Finish", "Predecessors", "Outline Level", "Resource Names", "% Complete"],
        "day": "days", "link": {"FS": "", "SS": "SS", "FF": "FF", "SF": "SF"},
    },
}


def build(lang):
    L = T[lang]
    tasks = []  # dict(name, level, dur, preds=[(idx, type, lag)], summary, res)

    def add(name, level, dur=0, preds=(), summary=False, res=None, milestone=False):
        tasks.append(dict(name=name, level=level, dur=dur, preds=list(preds), summary=summary,
                          res=res, milestone=milestone))
        return len(tasks) - 1

    fl = lambda n: L["floor"].format(n=n)
    crew = lambda t: L["crew"].format(t=t.lower() if lang == "es" else t)

    add(L["pre"], 1, summary=True)
    survey = add(L["survey"], 2, 5, res=L["gc"])
    site = add(L["site"], 2, 10, [(survey, "SS", 2)], res=L["gc"])
    exc = add(L["exc"], 2, 15, [(survey, "FS", 0)], res=L["gc"])

    add(L["found"], 1, summary=True)
    piles = add(L["piles"], 2, 20, [(exc, "SS", 5)], res=crew(L["piles"]))
    caps = add(L["caps"], 2, 15, [(piles, "FS", 0)], res=crew(L["struct"]))
    slab0 = add(L["slab0"], 2, 8, [(caps, "FS", 0)], res=crew(L["struct"]))

    add(L["struct"], 1, summary=True)
    sdur = [11, 10, 9, 9, 8, 8, 8, 8]
    struct = {}
    prev = slab0
    for n in range(1, FLOORS + 1):
        struct[n] = add(f"{L['struct_t']} {fl(n).lower() if lang == 'es' else fl(n)}", 2, sdur[n - 1], [(prev, "FS", 0)],
                        res=crew(L["struct"]))
        prev = struct[n]
    sdone = add(L["struct_done"], 2, 0, [(struct[FLOORS], "FS", 0)], milestone=True)

    # Trades by floor. durations per floor deliberately uneven, like most real Gantts.
    trades = [
        ("grey", "mason", [10, 10, 9, 9, 9, 9, 9, 10]),
        ("grey", "mep", [6, 6, 6, 6, 6, 6, 6, 7]),
        ("fin", "plaster", [8, 8, 8, 8, 7, 7, 7, 8]),
        ("fin", "tile", [6, 6, 6, 6, 6, 6, 6, 6]),
        ("fin", "paint", [7, 7, 6, 6, 6, 6, 6, 7]),
        ("fin", "carp", [4, 4, 4, 4, 4, 4, 4, 4]),
        ("fin", "fixt", [3, 3, 3, 3, 3, 3, 3, 4]),
    ]
    by_trade = {}
    cur_phase = None
    for phase, key, durs in trades:
        if phase != cur_phase:
            add(L[phase], 1, summary=True)
            cur_phase = phase
        add(L[key], 2, summary=True)
        by_trade[key] = {}
        for n in range(1, FLOORS + 1):
            preds = []
            if n > 1:
                preds.append((by_trade[key][n - 1], "FS", 0))  # same crew moves floor by floor
            if key == "mason":
                # needs the slab two floors up poured (shoring removed)
                preds.append((struct[min(n + 2, FLOORS)], "FS", 0))
            elif key == "mep":
                preds.append((by_trade["mason"][n], "SS", 4))  # starts before masonry is done: space clash
            elif key == "plaster":
                preds.append((by_trade["mep"][n], "FS", 0))
            elif key == "tile":
                preds.append((by_trade["plaster"][n], "FS", 2))
            elif key == "paint":
                preds.append((by_trade["tile"][n], "SS", 3))  # painters squeezed in with tilers
            elif key == "carp":
                preds.append((by_trade["paint"][n], "FS", 0))
            elif key == "fixt":
                preds.append((by_trade["carp"][n], "FS", 0))
            by_trade[key][n] = add(fl(n), 3, durs[n - 1], preds, res=crew(L[key]))

    add(L["env"], 1, summary=True)
    facade = add(L["facade"], 2, 55, [(sdone, "FS", 5)], res=crew(L["facade"]))
    lift = add(L["lift"], 2, 30, [(sdone, "FS", 15)], res=crew(L["lift"]))
    ext = add(L["ext"], 2, 25, [(facade, "SS", 20)], res=L["gc"])

    add(L["hand"], 1, summary=True)
    clean = add(L["clean"], 2, 10, [(by_trade["fixt"][FLOORS], "FS", 0), (facade, "FS", 0), (lift, "FS", 0), (ext, "FS", 0)],
                res=L["gc"])
    punch = add(L["punch"], 2, 10, [(clean, "FS", 0)], res=L["gc"])
    add(L["done"], 2, 0, [(punch, "FS", 0)], milestone=True)

    # ---- forward pass in working days (Mon-Fri) ----
    es, ef = {}, {}
    for i, t in enumerate(tasks):
        if t["summary"]:
            continue
        s = 0
        for p, typ, lag in t["preds"]:
            if typ == "FS":
                s = max(s, ef[p] + lag)
            elif typ == "SS":
                s = max(s, es[p] + lag)
            elif typ == "FF":
                s = max(s, ef[p] + lag - t["dur"])
        es[i], ef[i] = s, s + t["dur"]
    # summaries: span of children
    for i, t in enumerate(tasks):
        if not t["summary"]:
            continue
        kids = []
        for j in range(i + 1, len(tasks)):
            if tasks[j]["level"] <= t["level"]:
                break
            if not tasks[j]["summary"]:
                kids.append(j)
        es[i] = min(es[k] for k in kids)
        ef[i] = max(ef[k] for k in kids)
        t["dur"] = ef[i] - es[i]

    def wd(n):  # working-day index -> date
        d = START
        while d.weekday() >= 5:
            d += dt.timedelta(days=1)
        k = 0
        while k < n:
            d += dt.timedelta(days=1)
            if d.weekday() < 5:
                k += 1
        return d

    for i, t in enumerate(tasks):
        t["start"] = wd(es[i])
        t["finish"] = wd(max(es[i], ef[i] - 1)) if t["dur"] > 0 else wd(es[i])
    return L, tasks


def outline_numbers(tasks):
    counters = []
    out = []
    for t in tasks:
        lv = t["level"]
        while len(counters) < lv:
            counters.append(0)
        counters = counters[:lv]
        counters[-1] += 1
        out.append(".".join(map(str, counters)))
    return out


def write_xml(lang, L, tasks):
    nums = outline_numbers(tasks)
    finish = max(t["finish"] for t in tasks)
    res_names = sorted({t["res"] for t in tasks if t["res"]})
    rid = {r: k + 1 for k, r in enumerate(res_names)}
    code = {"FF": 0, "FS": 1, "SF": 2, "SS": 3}
    x = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
         '<Project xmlns="http://schemas.microsoft.com/project">',
         f"<Name>{escape(L['project'])}</Name><Title>{escape(L['project'])}</Title>",
         f"<StartDate>{START.isoformat()}T08:00:00</StartDate><FinishDate>{finish.isoformat()}T17:00:00</FinishDate>",
         "<MinutesPerDay>480</MinutesPerDay><MinutesPerWeek>2400</MinutesPerWeek><DaysPerMonth>20</DaysPerMonth>",
         "<Tasks>",
         f"<Task><UID>0</UID><ID>0</ID><Name>{escape(L['project'])}</Name><OutlineLevel>0</OutlineLevel><OutlineNumber>0</OutlineNumber>"
         f"<Start>{START.isoformat()}T08:00:00</Start><Finish>{finish.isoformat()}T17:00:00</Finish><Summary>1</Summary></Task>"]
    for i, t in enumerate(tasks):
        uid = i + 1
        hours = t["dur"] * 8
        links = "".join(
            f"<PredecessorLink><PredecessorUID>{p + 1}</PredecessorUID><Type>{code[typ]}</Type>"
            f"<LinkLag>{lag * 4800}</LinkLag><LagFormat>7</LagFormat></PredecessorLink>"
            for p, typ, lag in t["preds"])
        x.append(
            f"<Task><UID>{uid}</UID><ID>{uid}</ID><Name>{escape(t['name'])}</Name>"
            f"<OutlineNumber>{nums[i]}</OutlineNumber><OutlineLevel>{t['level']}</OutlineLevel>"
            f"<Start>{t['start'].isoformat()}T08:00:00</Start><Finish>{t['finish'].isoformat()}T17:00:00</Finish>"
            f"<Duration>PT{hours}H0M0S</Duration><DurationFormat>7</DurationFormat>"
            f"<Milestone>{1 if t['milestone'] else 0}</Milestone><Summary>{1 if t['summary'] else 0}</Summary>"
            f"<PercentComplete>0</PercentComplete>{links}</Task>")
    x.append("</Tasks><Resources>")
    for r, k in rid.items():
        x.append(f"<Resource><UID>{k}</UID><ID>{k}</ID><Name>{escape(r)}</Name><Type>1</Type></Resource>")
    x.append("</Resources><Assignments>")
    a = 1
    for i, t in enumerate(tasks):
        if t["res"] and not t["summary"]:
            x.append(f"<Assignment><UID>{a}</UID><TaskUID>{i + 1}</TaskUID><ResourceUID>{rid[t['res']]}</ResourceUID><Units>1</Units></Assignment>")
            a += 1
    x.append("</Assignments></Project>")
    with open(os.path.join(OUT, f"sample-{lang}.xml"), "w", encoding="utf-8") as f:
        f.write("\n".join(x) + "\n")


def rows(L, tasks):
    out = [L["cols"]]
    for i, t in enumerate(tasks):
        def link(p, typ, lag):
            if typ == "FS" and not lag:
                return str(p + 1)
            code = L["link"][typ] or ("FC" if lang_is_es(L) else "FS")
            return f"{p + 1}{code}" + (f"+{lag} {L['day']}" if lag else "")
        preds = ";".join(link(*l) for l in t["preds"])
        out.append([i + 1, t["name"], f"{t['dur']} {L['day']}", t["start"].isoformat(), t["finish"].isoformat(),
                    preds, t["level"], t["res"] or "", "0%"])
    return out


def lang_is_es(L):
    return L["day"] == "días"


def write_csv(lang, L, tasks):
    with open(os.path.join(OUT, f"sample-{lang}.csv"), "w", encoding="utf-8", newline="") as f:
        csv.writer(f).writerows(rows(L, tasks))


def write_xlsx(lang, L, tasks):
    try:
        import openpyxl
    except ImportError:
        return
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Tareas" if lang == "es" else "Tasks"
    for r in rows(L, tasks):
        ws.append(r)
    for row in ws.iter_rows(min_row=2):  # real dates in Excel, not text
        row[3].value = dt.date.fromisoformat(row[3].value)
        row[4].value = dt.date.fromisoformat(row[4].value)
        row[3].number_format = row[4].number_format = "dd/mm/yyyy" if lang == "es" else "mm/dd/yyyy"
    wb.save(os.path.join(OUT, f"sample-{lang}.xlsx"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for lang in ("es", "en"):
        L, tasks = build(lang)
        write_xml(lang, L, tasks)
        write_csv(lang, L, tasks)
        write_xlsx(lang, L, tasks)
        print(lang, len(tasks), "tasks, finish", max(t["finish"] for t in tasks))
