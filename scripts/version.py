#!/usr/bin/env python3
"""Versión de DOCText. La única fuente es `version` en windows/src-tauri/Cargo.toml;
de ahí la leen Tauri, Android (app/build.gradle), la app y los scripts.

    python3 scripts/version.py actual            → 0.7.0
    python3 scripts/version.py subir parche      → 0.7.1 (o menor → 0.8.0, mayor → 1.0.0)
    python3 scripts/version.py notas 0.7.1       → notas de esa versión en CHANGELOG.md
    python3 scripts/version.py codigo 0.7.1      → versionCode de Android (70100)

`subir` cambia Cargo.toml y Cargo.lock y, en CHANGELOG.md, convierte
«## [Sin publicar]» en «## [X.Y.Z] - fecha» (dejando un «Sin publicar» vacío
encima). Escribe `version=` y `tag=` para $GITHUB_OUTPUT.
"""
import datetime
import re
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CARGO = RAIZ / "windows/src-tauri/Cargo.toml"
LOCK = RAIZ / "windows/src-tauri/Cargo.lock"
CHANGELOG = RAIZ / "CHANGELOG.md"
SEMVER = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$")
SIN_PUBLICAR = "## [Sin publicar]"


def actual():
    m = re.search(r'(?m)^version\s*=\s*"([^"]+)"', CARGO.read_text(encoding="utf-8"))
    if not m or not SEMVER.match(m[1]):
        sys.exit(f"Versión no válida en {CARGO}")
    return m[1]


def siguiente(version, tipo):
    mayor, menor, parche = map(int, SEMVER.match(version).groups()[:3])
    if tipo == "mayor":
        return f"{mayor + 1}.0.0"
    if tipo == "menor":
        return f"{mayor}.{menor + 1}.0"
    if tipo == "parche":
        return f"{mayor}.{menor}.{parche + 1}"
    sys.exit(f"Tipo desconocido: {tipo} (parche, menor o mayor)")


def codigo_android(version):
    """Siempre crece entre versiones: 0.7.1 → 70100 (las compilaciones de prueba
    de la misma versión comparten código, y Android deja instalar encima)."""
    mayor, menor, parche = map(int, SEMVER.match(version).groups()[:3])
    return mayor * 1_000_000 + menor * 10_000 + parche * 100


def subir(tipo):
    vieja = actual()
    nueva = siguiente(vieja, tipo)
    CARGO.write_text(re.sub(r'(?m)^version\s*=\s*"[^"]+"', f'version = "{nueva}"', CARGO.read_text(encoding="utf-8"), count=1), encoding="utf-8")
    if LOCK.exists():
        LOCK.write_text(re.sub(r'(name = "doctext"\nversion = )"[^"]+"', rf'\g<1>"{nueva}"', LOCK.read_text(encoding="utf-8")), encoding="utf-8")
    if CHANGELOG.exists():
        hoy = datetime.date.today().isoformat()
        texto = CHANGELOG.read_text(encoding="utf-8")
        if SIN_PUBLICAR in texto:
            texto = texto.replace(SIN_PUBLICAR, f"{SIN_PUBLICAR}\n\n## [{nueva}] - {hoy}", 1)
        CHANGELOG.write_text(texto, encoding="utf-8")
    print(f"version={nueva}")
    print(f"tag=v{nueva}")


def notas(version):
    """El apartado «## [version]» de CHANGELOG.md, sin la cabecera; si está vacío,
    los commits desde la etiqueta anterior."""
    texto = CHANGELOG.read_text(encoding="utf-8") if CHANGELOG.exists() else ""
    m = re.search(rf"(?ms)^## \[{re.escape(version)}\][^\n]*\n(.*?)(?=^## \[|\Z)", texto)
    if m and m[1].strip():
        return m[1].strip()

    def git(*args):
        return subprocess.run(["git", *args], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8").stdout.strip()

    etiquetas = [t for t in git("tag", "--list", "v*", "--sort=-v:refname").splitlines() if t != f"v{version}"]
    rango = f"{etiquetas[0]}..HEAD" if etiquetas else "HEAD"
    commits = [c for c in git("log", "--format=%s", "-n", "50", rango).splitlines() if not c.startswith("Versión ")]
    return "Cambios:\n\n" + "\n".join(f"- {c}" for c in commits)


if __name__ == "__main__":
    orden = sys.argv[1] if len(sys.argv) > 1 else "actual"
    if orden == "actual":
        print(actual())
    elif orden == "subir":
        subir(sys.argv[2] if len(sys.argv) > 2 else "parche")
    elif orden == "notas":
        print(notas(sys.argv[2]))
    elif orden == "codigo":
        print(codigo_android(sys.argv[2]))
    else:
        sys.exit(__doc__)
