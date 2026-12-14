#!/usr/bin/env python3
"""Build a downloadable NGSL deck from attributed open datasets.
Never invent a second sense or an example just to meet a numeric target.
"""
from pathlib import Path
import bz2, csv, hashlib, html, io, json, re, sys, tempfile, time, urllib.request, zipfile, sqlite3
from collections import defaultdict, Counter
import genanki

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"decks"/"ngsl"
OUT=Path(sys.argv[1] if len(sys.argv)>1 else ROOT/"dist"/"ngsl")
OUT.mkdir(parents=True,exist_ok=True)
CACHE=Path(tempfile.gettempdir())/"wf-ngsl-sources"
CACHE.mkdir(exist_ok=True)
WORDSET="4503bfafbe4556361a296b9d368c18168dfb56c3"
BASE=f"https://raw.githubusercontent.com/wordset/wordset-dictionary/{WORDSET}/data/"
OFFICIAL="https://www.newgeneralservicelist.com/s/NGSL_12_with_English_definitions.xlsx"
TATOEBA="https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2"

def download(url,name):
    dest=CACHE/name
    if not dest.exists():
        for attempt in range(3):
            try:
                req=urllib.request.Request(url,headers={"User-Agent":"WordFlow NGSL deck builder/1.0"})
                with urllib.request.urlopen(req,timeout=120) as r, dest.with_suffix(dest.suffix+".tmp").open("wb") as f:
                    while True:
                        block=r.read(1024*1024)
                        if not block: break
                        f.write(block)
                dest.with_suffix(dest.suffix+".tmp").replace(dest)
                break
            except Exception:
                if attempt==2: raise
                time.sleep(2**attempt)
    return dest

def clean(s):
    return re.sub(r"\s+"," ",str(s or "")).strip()

def rx(word):
    return re.compile(r"(?<![A-Za-z])"+re.escape(word)+r"(?![A-Za-z])",0 if word=="I" else re.I)

bad_label=re.compile(r"\b(?:archaic|obsolete|derogatory|offensive|vulgar|slang|rare|dated)\b",re.I)
bad_content=re.compile(r"\b(?:fuck\w*|shit\w*|bitch\w*|whore\w*|slut\w*|nigger\w*|faggot\w*|rape\w*|suicide\w*|porn\w*|nazi\w*|murder\w*|kill\w*|drug\w*|terrorist\w*)\b",re.I)
pos_labels={"noun":"noun","verb":"verb","adjective":"adjective","adverb":"adverb","pronoun":"pronoun","preposition":"preposition","conjunction":"conjunction","interjection":"interjection","article":"article","determiner":"determiner"}

def load_official():
    # The official easy-English sheet is preferred; it is optional because the
    # publisher may change the URL. No proprietary dictionary is scraped.
    try:
        import openpyxl
        file=download(OFFICIAL,"ngsl-definitions.xlsx")
        sheet=openpyxl.load_workbook(file,read_only=True,data_only=True).active
        result={}
        for row in sheet.iter_rows(values_only=True):
            if len(row)<2 or not isinstance(row[0],str) or not isinstance(row[1],str): continue
            word,definition=clean(row[0]),clean(row[1])
            if word.lower() in {"word","lemma","term"}: continue
            if re.fullmatch(r"[A-Za-z][A-Za-z'-]*",word) and len(definition)>4:
                result[word.lower()]=definition
        if len(result)<2500: raise ValueError(f"Unexpected official sheet size: {len(result)}")
        print("Official definition sheet:",len(result))
        return result
    except Exception as e:
        print("Official definition workbook unavailable; using Wordset plus original entries:",e)
        return {}

def source_records():
    with (DATA/"NGSL_1.2_stats.csv").open(encoding="utf-8-sig",newline="") as f:
        rows=[(int(r["SFI Rank"]),r["Lemma"].strip()) for r in csv.DictReader(f)]
    assert len(rows)==2809 and [r for r,w in rows]==list(range(1,2810))
    assert len({w.lower() for r,w in rows})==2809
    return rows

rows=source_records()
custom=json.loads((DATA/"original-definitions.json").read_text())
original_examples=json.loads((DATA/"original-examples.json").read_text())
official=load_official()
records=[]
letters=defaultdict(list)
for rank,word in rows: letters[word[0].lower()].append((rank,word))
for letter,group in sorted(letters.items()):
    print("Wordset",letter,flush=True)
    data=json.loads(download(BASE+letter+".json",letter+".json").read_text(encoding="utf-8"))
    by_lower={key.lower():value for key,value in data.items()}
    for rank,word in group:
        pattern=rx(word)
        entry=data.get(word) or by_lower.get(word.lower()) or {}
        definitions=[]; used=set(); chosen=[]; examples=[]
        def add_def(definition,pos="",source="Wordset",sense=""):
            text=clean(definition)
            if not text or len(text)>330 or pattern.search(text) or text.lower() in used: return False
            # Do not let a POS label accidentally reveal the headword.
            if pos and pattern.search(pos): pos=""
            used.add(text.lower())
            definitions.append({"text":text,"pos":pos,"source":source,"sense":sense})
            return True
        for d in custom.get(word,custom.get(word.lower(),[])):
            add_def(d,source="Original")
        if word.lower() in official:
            # Treat semicolon-separated explanations as independent senses only
            # when they are long enough to make sense on their own.
            d=official[word.lower()]
            parts=[clean(x) for x in re.split(r";(?=\s+\w)",d)]
            for p in parts[:3]:
                if len(definitions)>=3: break
                if len(p)>12: add_def(p,source="NGSL easy English")
        meanings=[m for m in entry.get("meanings",[]) if m.get("def") and not any(bad_label.search(str(label.get("name",""))) for label in m.get("labels",[]))]
        candidates=[]
        for i,m in enumerate(meanings):
            d=clean(m["def"]);ex=clean(m.get("example"));pos=pos_labels.get(m.get("speech_part",""),"")
            if pattern.search(d) or bad_label.search(d[:32]) or bad_content.search(d): continue
            score=(5 if len(d)<=140 else 0)+(4 if ex and pattern.search(ex) else 0)-i*.2-(3 if len(d)>230 else 0)
            candidates.append((score,m,pos))
        candidates.sort(key=lambda x:x[0],reverse=True)
        for _,m,pos in candidates:
            if len(definitions)>=3: break
            if add_def(m["def"],pos,source="Wordset",sense=m.get("id","")): chosen.append(m)
        def add_example(text,source,sense="",sid=""):
            text=clean(text)
            if len(text)<15 or len(text)>160 or len(text.split())<4 or not pattern.search(text) or (source!="Original" and bad_content.search(text)): return False
            if not re.match(r"[A-Z\"']",text): text=text[0].upper()+text[1:]
            if not re.search(r'[.!?]["'+"'"+r']?$',text): text+="."
            if any(x["text"].lower()==text.lower() for x in examples): return False
            examples.append({"text":text,"source":source,"sense":sense,"id":sid})
            return True
        for example in original_examples.get(word,original_examples.get(word.lower(),[])):
            if len(examples)>=2: break
            add_example(example,"Original")
        for m in chosen+meanings:
            if len(examples)>=2: break
            add_example(m.get("example"),"Wordset",m.get("id",""))
        records.append({"rank":rank,"word":word,"definitions":definitions,"examples":examples})
    del data,by_lower
records.sort(key=lambda x:x["rank"])
missing_defs=[r["word"] for r in records if not r["definitions"]]
print("Missing definitions:",len(missing_defs),missing_defs[:100],flush=True)

# Match missing examples in a corpus of openly licensed sentences.
# Use an exact headword to keep WordFlow's cloze masking reliable.
needed={r["word"].lower():r for r in records if len(r["examples"])<2}
if needed:
    print("Corpus examples needed:",len(needed),flush=True)
    corpus=download(TATOEBA,"eng_sentences.tsv.bz2")
    best=defaultdict(list)
    stop={"the","and","for","that","with","from","this","used","something","someone","person","thing","have","into","such","other","about","when","which","where"}
    keywords={}
    for word,r in needed.items():
        keywords[word]=set(re.findall(r"[a-z]{4,}", " ".join(d["text"].lower() for d in r["definitions"]))) - stop - {word}
    with bz2.open(corpus,"rt",encoding="utf-8",errors="replace") as f:
        for line in f:
            fields=line.rstrip("\n").split("\t",2)
            if len(fields)!=3 or fields[1]!="eng": continue
            sid,_,sentence=fields
            if len(sentence)<18 or len(sentence)>100 or not sentence[0].isupper() or sentence[-1] not in ".!?": continue
            tokens=re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",sentence)
            if not 5<=len(tokens)<=15: continue
            lowered={x.lower() for x in tokens}
            matches=lowered.intersection(needed)
            if not matches or bad_content.search(sentence) or re.search(r"https?://|\b(?:www|Wikipedia|Tatoeba)\b|[\[\]{}<>]",sentence): continue
            for word in matches:
                r=needed[word]
                if r["word"]=="I" and "I" not in tokens: continue
                if any(e["text"].lower()==sentence.lower() for e in r["examples"]): continue
                overlap=len(lowered & keywords[word])
                score=overlap*4-abs(len(tokens)-8)*.5+(1 if sentence.endswith(".") else 0)
                bucket=best[word]
                if len(bucket)<12 or score>bucket[-1][0]:
                    if not any(x[2].lower()==sentence.lower() for x in bucket):
                        bucket.append((score,sid,sentence))
                        bucket.sort(key=lambda x:(-x[0],len(x[2]),x[1]));del bucket[12:]
    use=Counter()
    for word,r in needed.items():
        for score,sid,sentence in sorted(best[word],key=lambda x:(use[x[1]],-x[0],len(x[2]))):
            if len(r["examples"])>=2: break
            if any(e["text"].lower()==sentence.lower() for e in r["examples"]): continue
            r["examples"].append({"text":sentence,"source":"Tatoeba","id":sid,"sense":""})
            use[sid]+=1

# Strict quality gates: no empty notes, no duplicate examples, no headword leakage.
# Report missing items instead of filling with meaningless templates.
missing_examples=[r["word"] for r in records if len(r["examples"])<2]
print("Missing examples:",len(missing_examples),missing_examples[:100],flush=True)
audit={"total":len(records),"multiple_definitions":sum(len(r["definitions"])>=2 for r in records),"three_definitions":sum(len(r["definitions"])>=3 for r in records),"missing_definitions":missing_defs,"missing_examples":missing_examples,"source":"NGSL 1.2, Wordset, Tatoeba, original function-word definitions","editorial_review":"Automatically selected meanings and examples; not manually verified one by one."}
(OUT/"audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding="utf-8")

# Include all fully usable rows; if any are incomplete the deck is explicitly
# labelled a draft and the release reports the exact gaps.
valid=[r for r in records if r["definitions"] and len(r["examples"])==2]
for r in valid:
    assert all(not rx(r["word"]).search(d["text"]) for d in r["definitions"]),r["word"]
    assert all(rx(r["word"]).search(e["text"]) for e in r["examples"]),r["word"]
    assert r["examples"][0]["text"].lower()!=r["examples"][1]["text"].lower()
model=genanki.Model(1961270031,"WordFlow NGSL 1.2",
 fields=[{"name":x} for x in ["Word","Definition","Example","Example2","Sources"]],
 templates=[{"name":"Recall","qfmt":"<div class='definition'>{{Definition}}</div>","afmt":"{{FrontSide}}<hr id=answer><h1>{{Word}}</h1><p>{{Example}}</p><p>{{Example2}}</p><small>{{Sources}}</small>"}],
 css=".card {font-family:Arial,sans-serif;font-size:19px;text-align:left;color:#222;background:#fff}.definition{white-space:pre-wrap}small{font-size:11px;color:#666}")
decks=[]
for start in range(1,2810,500):
    end=min(start+499,2809)
    deck=genanki.Deck(1961271000+start,f"NGSL 1.2::{start:04d}–{end:04d}")
    deck.description="New General Service List 1.2; separate licensed data, CC BY-SA 4.0. Automatically selected dictionary senses and examples. See source notices."
    for r in valid:
        if not start<=r["rank"]<=end: continue
        defstr=" || ".join((f'({d["pos"]}) ' if d["pos"] else "")+d["text"] for d in r["definitions"])
        src=["NGSL 1.2 — Browne, Culligan & Phillips, CC BY-SA 4.0","Wordset, Inc. / Princeton WordNet 3.0 — CC BY-SA 4.0 / WordNet license"]
        for e in r["examples"]:
            if e["source"]=="Tatoeba": src.append(f'Tatoeba contributors, CC BY 2.0 FR: https://tatoeba.org/en/sentences/show/{e["id"]}')
        note=genanki.Note(model=model,fields=[html.escape(r["word"]),html.escape(defstr),html.escape(r["examples"][0]["text"]),html.escape(r["examples"][1]["text"]),html.escape(" · ".join(src))],guid=genanki.guid_for("WF-NGSL-1.2",r["rank"],r["word"]),tags=["NGSL_1_2","CC_BY_SA_4_0","auto_selected"])
        deck.add_note(note)
    decks.append(deck)
path=OUT/"WordFlow-NGSL-1.2.apkg"
genanki.Package(decks).write_to_file(str(path))
# Verify actual Anki note count, unique ranks, 2 examples and subdeck sizes.
with zipfile.ZipFile(path) as z, tempfile.TemporaryDirectory() as d:
    name="collection.anki2";z.extract(name,d)
    db=sqlite3.connect(str(Path(d)/name))
    n=db.execute("select count(*) from notes").fetchone()[0]
    assert n==len(valid)
    sizes=db.execute("select did,count(*) from cards group by did order by did").fetchall()
    assert sum(x[1] for x in sizes)==n and all(x[1]<=500 for x in sizes)
    if n==2809: assert [x[1] for x in sizes]==[500,500,500,500,500,309]
    db.close()
audit.update({"cards":len(valid),"subdecks":[x[1] for x in sizes],"apkg_bytes":path.stat().st_size,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"status":"complete" if len(valid)==2809 else "draft"})
(OUT/"audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding="utf-8")
(OUT/"README.txt").write_text((DATA/"README.md").read_text()+"\n\n"+(DATA/"WORDSET-LICENSE.txt").read_text()+"\n\nAudit:\n"+json.dumps(audit,ensure_ascii=False,indent=2),encoding="utf-8")
# Preserve per-card provenance even when another app ignores the Sources field.
with (OUT/"NGSL-sources.tsv").open("w",encoding="utf-8",newline="") as f:
    w=csv.writer(f,delimiter="\t");w.writerow(["rank","word","definitions","examples"])
    for r in records:w.writerow([r["rank"],r["word"],json.dumps(r["definitions"],ensure_ascii=False),json.dumps(r["examples"],ensure_ascii=False)])
print(json.dumps(audit,ensure_ascii=False),flush=True)
