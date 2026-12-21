from pathlib import Path
from zipfile import ZipFile, is_zipfile
from flask import Flask, send_from_directory, abort, Response
import pymupdf
import hashlib
import json
from pipeline import prepare
from subprocess import SubprocessError

app = Flask(__name__, static_folder="dist", static_url_path="")
root = Path(__file__).resolve().parent / "Resource"
formats = {".gp", ".gp3", ".gp4", ".gp5", ".gpx"}
audio = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}

def relative(p):
    return p.relative_to(root).as_posix()

@app.get("/")
def index():
    return app.send_static_file("index.html")

@app.get("/at/<path:name>")
def assets(name):
    return send_from_directory("node_modules/@coderline/alphatab/dist", name)

@app.get("/files/<path:name>")
def files(name):
    if not (root/name).resolve().is_relative_to(root) or Path(name).suffix.lower() not in formats | audio | {".pdf"}:
        abort(404)
    return send_from_directory(root, name, conditional=True)

@app.get("/page/<int:n>/<path:name>")
def page(n, name):
    path = (root/name).resolve()
    if not path.is_relative_to(root) or path.suffix.lower() != ".pdf":
        abort(404)
    with pymupdf.open(path) as doc:
        if n >= len(doc):
            abort(404)
        return Response(doc[n].get_pixmap(dpi=180).tobytes(), mimetype="image/png")

@app.get("/library")
def library():
    songs = []
    for p in sorted(root.rglob("*")):
        if p.suffix.lower()==".pdf" and not any(p.with_suffix(ext).exists() for ext in formats):
            pass
        elif p.suffix.lower() not in formats:
            continue
        if not p.is_file() or not p.resolve().is_relative_to(root):
            continue
        locked = p.suffix.lower()==".pdf"
        if is_zipfile(p):
            with ZipFile(p) as z:
                locked = "editLocked" in z.namelist()
        tracks = sorted((relative(t) for t in p.parent.iterdir() if t.suffix.lower() in audio),
                        key=lambda t: (p.stem not in t, "伴奏" not in t, t))
        pdf = p.with_suffix(".pdf")
        pages = 0
        if pdf.is_file() and pdf.resolve().is_relative_to(root):
            try:
                with pymupdf.open(pdf) as doc:
                    pages = len(doc)
            except RuntimeError:
                pass
        board_file=pdf.parent/".fretflow"/"fretboard.json"
        songs.append(dict(title=p.stem, analyzed=board_file.parent.is_dir(), file=relative(p), locked=locked, tracks=tracks,
                          pdf=relative(pdf), pages=pages, version=str((board_file.stat().st_mtime_ns if board_file.is_file() else 0,p.stat().st_mtime_ns,pdf.stat().st_mtime_ns if pages else 0,[(root/t).stat().st_mtime_ns for t in tracks]))))
    return songs

@app.get("/board/<path:name>")
def board(name):
    pdf=(root/name).resolve()
    if not pdf.is_relative_to(root) or pdf.suffix.lower()!='.pdf' or not pdf.is_file():
        abort(404)
    cache=(pdf.parent/'.fretflow'/'fretboard.json').resolve()
    if not cache.is_relative_to(root) or not cache.is_file():
        return dict(status="missing")
    try:
        data=json.loads(cache.read_text())
        if data['pdf']!=name or data['digest']!=hashlib.sha256(pdf.read_bytes()).hexdigest():
            return dict(status="stale")
        if name=='422-星降る海/星降る海.pdf':
            from hands import suggestions
            try:
                data['hands']=suggestions(data['digest'])
            except (AssertionError,IndexError,StopIteration,ValueError):
                app.logger.warning("Fingerings do not match this edition")
        return data
    except (ValueError, KeyError, OSError, TypeError):
        return dict(status="stale")

@app.get("/analysis/<path:name>")
def analysis(name):
    pdf=(root/name).resolve()
    if not pdf.is_relative_to(root) or pdf.suffix.lower()!='.pdf' or not pdf.is_file():
        abort(404)
    tracks=sorted((t for t in pdf.parent.iterdir() if t.suffix.lower() in audio
                   and t.is_file() and t.resolve().is_relative_to(root)),
                  key=lambda t:(pdf.stem not in t.name,"伴奏" not in t.name,t.name))
    backing=next((t for t in tracks if '片段' not in t.name and '示范' not in t.name),None)
    if not backing:
        return dict(error='缺少完整伴奏')
    try:
        result=prepare(pdf,backing,' '.join(t.name for t in tracks),
                       (pdf.stat().st_mtime_ns,backing.stat().st_mtime_ns))
        calibration=(pdf.parent/'.fretflow'/'timing.json').resolve()
        if calibration.is_relative_to(root) and calibration.is_file():
            try:
                saved=json.loads(calibration.read_text())
                if (saved['audio']==hashlib.sha256(backing.read_bytes()).hexdigest()
                        and 30<=saved['bpm']<=300 and -60<=saved['offset']<=60):
                    return dict(result, bpm=saved['bpm'], offset=saved['offset'], uncertain=False)
            except (KeyError, TypeError, ValueError, OSError):
                pass
        return result
    except (ValueError,RuntimeError,OSError,SubprocessError):
        return dict(error='请检查 PDF 版式、伴奏及 FFmpeg')

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8765)
