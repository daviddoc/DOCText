#!/usr/bin/env python3
"""Publicación de una versión (lo llama .github/workflows/publicar.yml).

    publicar.py subir <archivo> <plataforma> <arquitectura> <tag>
        Copia el archivo con su nombre de versión (DOCText-0.2.1-linux-x86_64),
        escribe su .json (DOCText-linux-x86_64.json) y sube los dos a la
        release <tag>, que debe estar en borrador: una release ya publicada no
        cambia sus archivos.

    publicar.py comprobar <tag>
        Comprueba que la release tiene los archivos y .json de las tres
        plataformas y que sus datos cuadran.

    publicar.py transicion <tag>
        Para las instalaciones de antes de las versiones (leían la release
        «ultima»): sube a «ultima» esta versión con los nombres y el formato de
        entonces, para que se actualicen una vez y pasen al sistema nuevo.

Necesita GH_TOKEN con permiso de escritura y el programa gh.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import version as V  # noqa: E402

NOMBRE = "DOCText"
PLATAFORMAS = {  # plataforma: (arquitectura, extensión)
    "linux": ("x86_64", ""),
    "windows": ("x64", ".exe"),
    "android": ("universal", ".apk"),
}
# Cómo se llamaban en la release «ultima» (actualizador de antes de las versiones).
ANTIGUOS = {"linux": "DOCText-linux", "windows": "DOCText.exe", "android": "DOCText.apk"}


def gh(*args, salida=False):
    r = subprocess.run(["gh", *args], check=True, capture_output=salida, text=True)
    return r.stdout if salida else None


def release(tag):
    return json.loads(gh("release", "view", tag, "--json", "isDraft,assets", salida=True))


def sha256(ruta):
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for trozo in iter(lambda: f.read(1 << 20), b""):
            h.update(trozo)
    return h.hexdigest()


def commit():
    """Commit corto de lo que se compila (la etiqueta). GITHUB_SHA no vale: desde
    «Publicar versión» es el commit de antes del cambio de versión."""
    return subprocess.run(["git", "rev-parse", "--short=7", "HEAD"], capture_output=True,
                          text=True, check=True).stdout.strip()


def manifiesto(ruta, version, plataforma, arquitectura, tag):
    datos = {
        "version": version,
        "compilacion": int(os.environ.get("GITHUB_RUN_NUMBER", "0")),
        "commit": commit(),
        "fecha": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "plataforma": plataforma,
        "arquitectura": arquitectura,
        "canal": "estable",
        "archivo": ruta.name,
        "tamano": ruta.stat().st_size,
        "sha256": sha256(ruta),
        "tag": tag,
    }
    if plataforma == "android":
        datos["version_code"] = V.codigo_android(version)
    return datos


def subir(origen, plataforma, arquitectura, tag):
    version = tag.removeprefix("v")
    if version != V.actual():
        sys.exit(f"La etiqueta {tag} no coincide con la versión del programa ({V.actual()}).")
    if PLATAFORMAS[plataforma][0] != arquitectura:
        sys.exit(f"Arquitectura inesperada para {plataforma}: {arquitectura}")
    if not release(tag)["isDraft"]:
        sys.exit(f"La release {tag} ya está publicada: no se cambian sus archivos. Publica una versión nueva.")
    origen = Path(origen)
    destino = origen.with_name(f"{NOMBRE}-{version}-{plataforma}-{arquitectura}{PLATAFORMAS[plataforma][1]}")
    shutil.copyfile(origen, destino)
    datos = manifiesto(destino, version, plataforma, arquitectura, tag)
    js = origen.with_name(f"{NOMBRE}-{plataforma}-{arquitectura}.json")
    js.write_text(json.dumps(datos, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(js.read_text(encoding="utf-8"))
    gh("release", "upload", tag, str(destino), str(js), "--clobber")


def comprobar(tag):
    version = tag.removeprefix("v")
    nombres = {a["name"]: a for a in release(tag)["assets"]}
    faltan = []
    with tempfile.TemporaryDirectory() as d:
        for plataforma, (arq, ext) in PLATAFORMAS.items():
            binario, js = f"{NOMBRE}-{version}-{plataforma}-{arq}{ext}", f"{NOMBRE}-{plataforma}-{arq}.json"
            if binario not in nombres or js not in nombres:
                faltan.append(plataforma)
                continue
            gh("release", "download", tag, "--pattern", js, "--dir", d, "--clobber")
            m = json.loads(Path(d, js).read_text(encoding="utf-8"))
            if m["tag"] != tag or m["version"] != version:
                sys.exit(f"{js}: versión o etiqueta distintas")
            if m["archivo"] != binario or m["tamano"] != nombres[binario]["size"]:
                sys.exit(f"{js}: archivo o tamaño distintos")
    if faltan:
        sys.exit(f"Faltan archivos de: {', '.join(faltan)}")
    print(f"{tag}: las tres plataformas están completas.")


def transicion(tag):
    """Sube esta versión a «ultima» con el formato antiguo, si «ultima» existe."""
    if subprocess.run(["gh", "release", "view", "ultima"], capture_output=True).returncode != 0:
        print("No hay release «ultima»: nada que hacer.")
        return
    version = tag.removeprefix("v")
    with tempfile.TemporaryDirectory() as d:
        subidas = []
        for plataforma, (arq, ext) in PLATAFORMAS.items():
            binario = f"{NOMBRE}-{version}-{plataforma}-{arq}{ext}"
            gh("release", "download", tag, "--pattern", binario, "--dir", d, "--clobber")
            antiguo = Path(d, ANTIGUOS[plataforma])
            shutil.move(Path(d, binario), antiguo)
            # Compilación muy alta: las instalaciones antiguas comparan solo ese número.
            datos = {"plataforma": plataforma, "version": version, "compilacion": 1_000_000,
                     "commit": commit(), "archivo": antiguo.name,
                     "tamano": antiguo.stat().st_size, "sha256": sha256(antiguo)}
            js = Path(d, f"{NOMBRE}-{plataforma}.json")
            js.write_text(json.dumps(datos, indent=2) + "\n")
            subidas += [str(antiguo), str(js)]
        gh("release", "upload", "ultima", *subidas, "--clobber")
    print(f"«ultima» lleva ahora la {version}: las instalaciones antiguas pasarán a las versiones.")


if __name__ == "__main__":
    orden, *args = sys.argv[1:] or ["?"]
    {"subir": subir, "comprobar": comprobar, "transicion": transicion}.get(orden, lambda *_: sys.exit(__doc__))(*args)
