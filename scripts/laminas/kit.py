"""Kit de láminas de apuntes-sdk: figuras de estudio con calidad de libro de texto.

El estándar (qué se dibuja, cómo se revisa, cómo se integra) está en
docs/SKILL-ilustrar.md. Esto es solo la herramienta: pone el marco común,
fotografía la página y avisa de lo que puede medir.

Dos composiciones de cada lámina, medidas sobre la ficha del SDK:
  'h'  1600 x 1000        escritorio: se ve a ~860 px (x0,54). Mínimo 20 px.
  'v'  640 x alto libre   móvil: se ve a ~287 px (x0,45). Mínimo 25 px.

Uso desde el generador de una lámina:

    import sys; sys.path.insert(0, r'<app>/node_modules/apuntes-sdk/scripts/laminas')
    import kit
    informe = kit.exportar(carpeta, 'mi-lamina', fmt='h', num='3.2',
                           titulo='...', subtitulo='...', cuerpo='<svg ...>',
                           pie='<b>Para el examen:</b> ...')

titulo, subtitulo, cuerpo, pie y nota son HTML: escribe &lt; y &amp;.

Escribe mi-lamina-h.html / .png / .webp y devuelve el informe. informe['avisos']
reúne todo lo encontrado (vacío = nada medible): textos que se solapan o
cortados, letra por debajo del mínimo, dibujos que se salen de su hueco, guías
(class="guia") que atraviesan un rótulo, vertical demasiado alta y peso.
NO ve texto tapado por un dibujo, dibujos que no se reconocen ni datos falsos:
hay que abrir el PNG.

    kit.guia((120, 80), (260, 40), 'cubierta')   # punto en la pieza + línea + rótulo
    kit.comparar(informe_h, informe_v)           # palabras que solo están en una

Desde la línea de órdenes:

    python kit.py miniatura  lamina-v.png               # como se ve en el móvil
    python kit.py hoja       carpeta_webp hoja.png      # hoja de contactos
    python kit.py manifiesto carpeta_webp alts.json laminas.js

Necesita Pillow y Edge, Chrome o Chromium. Si no los encuentra, apunta la
variable LAMINAS_NAVEGADOR al ejecutable.
"""
import glob
import html as _html
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

# Paleta y tipografía. Se pueden cambiar antes de exportar: kit.C['acento'] = '#...'
C = dict(fondo="#FBFAF7", tinta="#1B1F24", gris="#5B626B", linea="#8A9099",
         acento="#2D6A8A", suave="#E6EFF3", borde="#D9D6CE", rojo="#B23A2E",
         verde="#2E7D4F", naranja="#E07B1F", azul="#2F5FB3", marron="#7A4A2A",
         ambar="#C98A12", violeta="#6B4E9E")
SERIF = "Georgia, 'Times New Roman', serif"
SANS = "'Segoe UI', system-ui, sans-serif"
ROTULO = "Figura"

H_ANCHO, H_ALTO, MIN_H = 1600, 1000, 20
V_ANCHO, MIN_V, V_ALTO_IDEAL, V_ALTO_MAX = 640, 25, 1500, 1900
WEBP_H, WEBP_V = 1440, 800          # ancho del fichero final
VISTO_H, VISTO_V = 860, 287         # ancho al que se ve en la ficha
PESO_ORIENTATIVO = 130_000

_CSS_BASE = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:%(fondo)s;color:%(tinta)s;font-family:%(sans)s}
body{width:%(ancho)dpx}
.lam{width:%(ancho)dpx;%(alto)s display:flex;flex-direction:column;padding:%(pad)s}
.num{font:600 %(num)dpx %(sans)s;letter-spacing:.14em;color:%(acento)s;text-transform:uppercase}
h1{font:400 %(h1)dpx/1.15 %(serif)s;margin-top:6px}
.sub{font-size:%(sub)dpx;line-height:1.35;color:%(gris)s;margin-top:8px}
.cuerpo{%(cuerpo)s position:relative;margin-top:%(gap)dpx;min-height:0}
.cuerpo>svg{display:block;width:100%%;height:auto}
.pie{border-top:2px solid %(borde)s;padding-top:%(piepad)dpx;margin-top:%(gap)dpx;font-size:%(pie)dpx;line-height:1.4}
.pie b{color:%(acento)s}
.nota{font-size:%(nota)dpx;color:%(gris)s;margin-top:6px;line-height:1.35}
svg text{font-family:%(sans)s;fill:%(tinta)s}
"""

# data-solape en un elemento = "este cruce es a propósito, no lo cuentes".
_CHECK_JS = r"""
<script>
window.addEventListener('load', function(){ document.fonts.ready.then(function(){
  var W = %(ancho)d, MIN = %(min)d;
  var cajas = [];
  function sube(el){ while(el && el.nodeType===1){ if(el.hasAttribute('data-solape')) return true; el = el.parentNode; } return false; }
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  var n;
  while((n = walker.nextNode())){
    var t = n.textContent.trim(); if(!t) continue;
    var p = n.parentNode; if(!p || p.closest('script,style,title,desc')) continue;
    var r = document.createRange(); r.selectNodeContents(n);
    var rects = Array.prototype.slice.call(r.getClientRects());
    if(!rects.length) continue;
    var fs = parseFloat(getComputedStyle(p).fontSize);
    var svg = p.closest('svg');
    if(svg && p.getScreenCTM){ var m = p.getScreenCTM(); if(m) fs *= Math.sqrt(m.a*m.a + m.b*m.b); }
    if(/^(SUB|SUP)$/.test(p.tagName) || p.hasAttribute('data-mini') || p.getAttribute('baseline-shift')) fs = Math.max(fs, MIN);
    rects.forEach(function(b){
      if(b.width < 1 || b.height < 1) return;
      cajas.push({tn:t, t:t.slice(0,40), x:b.left, y:b.top + window.scrollY, w:b.width, h:b.height, fs:fs, el:p, libre:sube(p)});
    });
  }
  var solapes = [], fuera = [], pequenas = [], sobresale = [], cruzadas = [];
  var alto = document.querySelector('.lam').getBoundingClientRect().height;
  // Un degradado que se desvanece a transparente es una sombra: puede asomar.
  function esSombra(fill){
    var m = /url\(["']?#([^"')]+)/.exec(fill || ''); var g = m && document.getElementById(m[1]);
    return !!g && Array.prototype.some.call(g.querySelectorAll('stop'), function(s){ return parseFloat(getComputedStyle(s).stopOpacity) < 0.1; });
  }
  // En horizontal el alto es fijo: lo que no cabe en el hueco tapa el pie. Hasta
  // 36 px cae en el margen que separa el cuerpo del texto del pie.
  var hueco = document.querySelector('.lam.h .cuerpo');
  if(hueco){
    var hb = hueco.getBoundingClientRect();
    Array.prototype.forEach.call(hueco.children, function(el){
      var b = el.getBoundingClientRect();
      var de = Math.max(b.bottom - hb.bottom, b.right - hb.right);
      if(de > 36) sobresale.push(el.tagName.toLowerCase() + ' del cuerpo: se pasa ' + Math.round(de) + ' px de su hueco');
    });
  }
  // Lo que se sale de su SVG se recorta sin avisar, sea texto o dibujo. Márgenes:
  // la caja de una letra es más alta que su trazo, y una sombra puede asomar.
  Array.prototype.forEach.call(document.querySelectorAll('.lam svg'), function(svg){
    if(svg.parentNode.closest('svg') || getComputedStyle(svg).overflow === 'visible') return;
    var s = svg.getBoundingClientRect();
    function asoma(b, mx, my){ return Math.max(s.left - b.left, b.right - s.right) > mx || Math.max(s.top - b.top, b.bottom - s.bottom) > my; }
    Array.prototype.forEach.call(svg.querySelectorAll('text,path,rect,circle,ellipse,line,polyline,polygon'), function(el){
      if(el.closest('defs,clipPath,mask,pattern,marker,symbol') || el.closest('[data-solape],[clip-path]')) return;
      var b = el.getBoundingClientRect();
      if(!b.width && !b.height) return;
      if(el.tagName === 'text'){
        if(asoma(b, 3, b.height * 0.3)) fuera.push('«' + el.textContent.trim().slice(0,40) + '» (cortado por su svg)');
        return;
      }
      var estilo = getComputedStyle(el);
      if(el.hasAttribute('filter') || parseFloat(estilo.opacity) < 0.5 || parseFloat(estilo.fillOpacity) < 0.5 || esSombra(estilo.fill)) return;
      if(asoma(b, 8, 8)) sobresale.push(el.tagName + ' en ' + Math.round(b.left) + ',' + Math.round(b.top));
    });
  });
  // Guías: se recorren punto a punto y se mira si pisan un rótulo ajeno.
  Array.prototype.forEach.call(document.querySelectorAll('.guia'), function(g){
    if(!g.getTotalLength) return;
    var L = g.getTotalLength(), m = g.getScreenCTM(); if(!L || !m) return;
    var vistos = Object.create(null);
    for(var d = 6; d < L - 6; d += 3){
      var p = g.getPointAtLength(d);
      var x = m.a*p.x + m.c*p.y + m.e, y = m.b*p.x + m.d*p.y + m.f + window.scrollY;
      cajas.forEach(function(c){
        if(!vistos[c.t] && x > c.x + 2 && x < c.x + c.w - 2 && y > c.y + c.h*0.2 && y < c.y + c.h*0.8){ vistos[c.t] = 1; cruzadas.push(c.t); }
      });
    }
  });
  cajas.forEach(function(a,i){
    if(a.x < 2 || a.x + a.w > W - 2 || a.y < 0 || a.y + a.h > alto + 1) fuera.push(a.t);
    if(a.fs < MIN - 0.4) pequenas.push(a.t + ' (' + a.fs.toFixed(1) + 'px)');
    for(var j=i+1;j<cajas.length;j++){
      var b = cajas[j];
      if(a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || a.libre || b.libre) continue;
      var ix = Math.min(a.x+a.w, b.x+b.w) - Math.max(a.x, b.x);
      var iy = Math.min(a.y+a.h, b.y+b.h) - Math.max(a.y, b.y);
      if(ix > 3 && iy > Math.min(a.h,b.h)*0.28) solapes.push(a.t + '  <>  ' + b.t);
    }
  });
  var pre = document.createElement('pre'); pre.id = '__check'; pre.style.display = 'none';
  pre.textContent = JSON.stringify({alto: Math.ceil(alto), solapes: solapes.slice(0,25), fuera: fuera.slice(0,25), pequenas: pequenas.slice(0,25),
    sobresale: sobresale.slice(0,25), cruzadas: cruzadas.slice(0,25),
    textos: cajas.map(function(c){ return c.tn; }),
    scrollW: document.documentElement.scrollWidth});
  document.body.appendChild(pre);
}); });
</script>
"""


def navegador():
    """Ejecutable de un navegador basado en Chromium."""
    propio = os.environ.get("LAMINAS_NAVEGADOR")
    if propio:
        return propio
    fijos = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]
    for ruta in fijos:
        if os.path.exists(ruta):
            return ruta
    for nombre in ("msedge", "google-chrome", "chromium", "chromium-browser", "chrome"):
        ruta = shutil.which(nombre)
        if ruta:
            return ruta
    raise RuntimeError("No encuentro Edge ni Chrome: define LAMINAS_NAVEGADOR con la ruta del ejecutable.")


def pagina(fmt, num, titulo, subtitulo, cuerpo, pie, nota=None, css=""):
    h = fmt == "h"
    ancho = H_ANCHO if h else V_ANCHO
    base = _CSS_BASE % dict(
        fondo=C["fondo"], tinta=C["tinta"], gris=C["gris"], acento=C["acento"], borde=C["borde"],
        sans=SANS, serif=SERIF, ancho=ancho,
        alto=("height:%dpx;" % H_ALTO) if h else "",
        pad="52px 72px 40px" if h else "30px 24px 30px",
        num=21 if h else 25, h1=46 if h else 40, sub=24 if h else 27,
        cuerpo="flex:1;" if h else "", gap=22 if h else 26,
        piepad=14 if h else 18, pie=23 if h else 28, nota=20 if h else 25)
    partes = [
        "<!doctype html><html lang='es'><head><meta charset='utf-8'><style>", base, css, "</style></head><body>",
        "<div class='lam %s'>" % fmt,
        "<header><div class='num'>%s %s</div><h1>%s</h1>" % (ROTULO, num, titulo),
        ("<div class='sub'>%s</div>" % subtitulo) if subtitulo else "",
        "</header><div class='cuerpo'>", cuerpo, "</div>",
        ("<footer class='pie'>%s%s</footer>" % (pie, ("<div class='nota'>%s</div>" % nota) if nota else "")) if pie else "",
        "</div>",
        _CHECK_JS % dict(ancho=ancho, min=MIN_H if h else MIN_V),
        "</body></html>",
    ]
    return "".join(partes)


def _lanzar(perfil, args, escala):
    cmd = [navegador(), "--headless=new", "--disable-gpu", "--hide-scrollbars",
           "--allow-file-access-from-files", "--no-first-run",
           "--user-data-dir=" + perfil, "--force-device-scale-factor=%s" % escala]
    return subprocess.run(cmd + args, capture_output=True, timeout=180)


def _revisar_y_capturar(ruta_html, ruta_png, ancho, alto_fijo, escala):
    if not os.path.isfile(ruta_html):
        raise FileNotFoundError(ruta_html)
    url = pathlib.Path(os.path.abspath(ruta_html)).as_uri()
    perfil = tempfile.mkdtemp(prefix="laminas-")   # uno por llamada: permite exportar en paralelo
    try:
        r = _lanzar(perfil, ["--window-size=%d,%d" % (ancho, (alto_fijo or 4000) + 200),
                             "--virtual-time-budget=4000", "--dump-dom", url], 1)
        dom = r.stdout.decode("utf-8", "replace")
        m = re.search(r'<pre id="__check"[^>]*>(.*?)</pre>', dom, re.S)
        if not m:
            raise RuntimeError("No se pudo medir %s: ¿el HTML conserva la clase .lam y el script de pagina()?" % ruta_html)
        informe = json.loads(_html.unescape(m.group(1)))
        alto = alto_fijo or informe["alto"]
        if os.path.exists(ruta_png):
            os.remove(ruta_png)     # que un fallo de captura no deje la imagen anterior
        _lanzar(perfil, ["--window-size=%d,%d" % (ancho, alto + 200), "--virtual-time-budget=4000",
                         "--screenshot=" + os.path.abspath(ruta_png), url], escala)
        im = Image.open(ruta_png).convert("RGB")
        im.crop((0, 0, int(round(ancho * escala)), int(round(alto * escala)))).save(ruta_png)
        return informe
    finally:
        shutil.rmtree(perfil, ignore_errors=True)


def _a_webp(ruta_png, ruta_webp, ancho_final, calidad):
    im = Image.open(ruta_png).convert("RGB")
    if im.width != ancho_final:
        im = im.resize((ancho_final, int(round(im.height * ancho_final / im.width))), Image.LANCZOS)
    im.save(ruta_webp, "WEBP", quality=calidad, method=6)
    return os.path.getsize(ruta_webp)


def exportar(carpeta, nombre, fmt, num, titulo, subtitulo, cuerpo, pie, nota=None, css="", calidad=76):
    os.makedirs(carpeta, exist_ok=True)
    base = os.path.join(carpeta, "%s-%s" % (nombre, fmt))
    with open(base + ".html", "w", encoding="utf-8") as f:
        f.write(pagina(fmt, num, titulo, subtitulo, cuerpo, pie, nota, css))
    return exportar_html(base + ".html", fmt, calidad)


def exportar_html(ruta_html, fmt, calidad=76):
    """Para un HTML ya escrito que conserve la clase .lam y el script de revisión de pagina()."""
    base = os.path.splitext(ruta_html)[0]
    h = fmt == "h"
    informe = _revisar_y_capturar(ruta_html, base + ".png", H_ANCHO if h else V_ANCHO,
                                  H_ALTO if h else None, 1 if h else 1.25)
    informe["webp_bytes"] = _a_webp(base + ".png", base + ".webp", WEBP_H if h else WEBP_V, calidad)
    informe["png"] = base + ".png"
    informe["webp"] = base + ".webp"
    avisos = ["%s: %s" % (que, "; ".join(informe[clave][:6])) for clave, que in (
        ("solapes", "textos que se pisan"), ("fuera", "texto cortado"), ("pequenas", "letra por debajo del mínimo"),
        ("sobresale", "dibujo que se sale"), ("cruzadas", "guía sobre un rótulo")) if informe[clave]]
    if not h and informe["alto"] > V_ALTO_MAX:
        avisos.append("vertical de %d px de lienzo (máximo %d): parte la lámina en dos" % (informe["alto"], V_ALTO_MAX))
    elif not h and informe["alto"] > V_ALTO_IDEAL:
        avisos.append("vertical de %d px de lienzo (ideal hasta %d): pártela o justifícalo" % (informe["alto"], V_ALTO_IDEAL))
    if informe["webp_bytes"] > PESO_ORIENTATIVO:
        avisos.append("pesa %d KB (orientativo %d): baja calidad= o simplifica" % (
            informe["webp_bytes"] // 1000, PESO_ORIENTATIVO // 1000))
    informe["avisos"] = avisos
    return informe


def guia(destino, ancla, texto, tam=26, color=None):
    """Rótulo con línea de guía: punto sobre la pieza y línea hasta el texto.

    destino: (x, y) de la pieza. ancla: (x, y) donde acaba la línea y empieza el
    rótulo; el texto crece hacia el lado contrario a la pieza, así nunca queda
    un hueco entre la línea y su nombre. Va dentro de un <svg>.
    """
    (px, py), (ax, ay) = destino, ancla
    derecha = ax >= px
    codo = ax - (18 if derecha else -18)
    if (codo - px) * (ax - px) <= 0:
        codo = ax
    return (
        '<path class="guia" d="M%s %s L%s %s L%s %s" fill="none" stroke="%s" stroke-width="1.6"/>'
        % (px, py, codo, ay, ax, ay, C["linea"])
        + '<circle cx="%s" cy="%s" r="4" fill="%s"/>' % (px, py, C["tinta"])
        + '<text x="%s" y="%s" font-size="%s" text-anchor="%s"%s>%s</text>'
        % (ax + (7 if derecha else -7), ay + tam * 0.34, tam, "start" if derecha else "end",
           (' style="fill:%s"' % color) if color else "", _html.escape(texto, quote=False)))


def comparar(informe_h, informe_v):
    """Palabras y cifras que aparecen en una composición y no en la otra."""
    def palabras(informe):
        return set(re.findall(r"\d+(?:[.,]\d+)?|[^\W\d_]{3,}", " ".join(informe["textos"]).lower()))
    h, v = palabras(informe_h), palabras(informe_v)
    return {"solo_h": sorted(h - v), "solo_v": sorted(v - h)}


def miniatura(ruta, salida=None):
    """La imagen reducida al ancho real al que se ve en la ficha. Ábrela y léela."""
    im = Image.open(ruta).convert("RGB")
    ancho = VISTO_V if im.width <= WEBP_V else VISTO_H      # una vertical mide 800 px
    im = im.resize((ancho, int(round(im.height * ancho / im.width))), Image.LANCZOS)
    salida = salida or os.path.splitext(ruta)[0] + "-mini.png"
    im.save(salida)
    return salida


def hoja(carpeta, salida, sufijo="-h", columnas=4, ancho_celda=480):
    """Hoja de contactos de todas las láminas: para ver el conjunto de una vez."""
    ficheros = sorted(glob.glob(os.path.join(glob.escape(carpeta), "*%s.webp" % sufijo)))
    if not ficheros:
        raise SystemExit("No hay *%s.webp en %s" % (sufijo, carpeta))
    celdas = []
    for f in ficheros:
        im = Image.open(f).convert("RGB")
        celdas.append((os.path.basename(f),
                       im.resize((ancho_celda, int(round(im.height * ancho_celda / im.width))), Image.LANCZOS)))
    filas = [celdas[i:i + columnas] for i in range(0, len(celdas), columnas)]
    alto = sum(max(c.height for _, c in fila) + 18 for fila in filas)
    lienzo = Image.new("RGB", (ancho_celda * columnas, alto), "#888888")
    d = ImageDraw.Draw(lienzo)
    y = 0
    for fila in filas:
        for i, (nombre, im) in enumerate(fila):
            d.text((i * ancho_celda + 4, y + 4), nombre, fill="white")
            lienzo.paste(im, (i * ancho_celda, y + 18))
        y += max(c.height for _, c in fila) + 18
    lienzo.save(salida)
    return salida


def manifiesto(carpeta, ruta_alts, salida):
    """laminas.js: medidas reales y texto alternativo de cada lámina.

    ruta_alts: JSON {"slug": "Figura 3.2. Qué muestra...", ...} en orden de aparición.
    Falla si a una lámina le falta una de las dos composiciones, o si hay
    ficheros sin texto alternativo: las dos cosas pasan sin que nada las delate.
    """
    with open(ruta_alts, encoding="utf-8") as f:
        alts = json.load(f)
    en_disco = {re.sub(r"-[hv]\.webp$", "", os.path.basename(p))
                for p in glob.glob(os.path.join(glob.escape(carpeta), "*.webp"))}
    errores = ["sin texto alternativo: " + s for s in sorted(en_disco - set(alts))]
    lineas = ["/* Generado con kit.py manifiesto: medidas y texto alternativo de cada lámina. */",
              "export const LAMINAS = {"]
    for slug, alt in alts.items():
        medidas = {}
        for fmt in "hv":
            ruta = os.path.join(carpeta, "%s-%s.webp" % (slug, fmt))
            if os.path.exists(ruta):
                medidas[fmt] = list(Image.open(ruta).size)
            else:
                errores.append("falta " + os.path.basename(ruta))
        if len(medidas) == 2:
            lineas.append("  %s: { h: %s, v: %s, alt: %s }," % (
                json.dumps(slug), medidas["h"], medidas["v"], json.dumps(alt, ensure_ascii=False)))
    if errores:
        raise SystemExit("\n".join(errores))
    with open(salida, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lineas + ["};", ""]))
    return len(alts)


if __name__ == "__main__":
    orden, resto = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ("", [])
    if orden == "miniatura" and len(resto) in (1, 2):
        print(miniatura(*resto))
    elif orden == "hoja" and len(resto) in (2, 3):
        print(hoja(*resto))
    elif orden == "manifiesto" and len(resto) == 3:
        print(manifiesto(*resto), "láminas")
    else:
        print(__doc__)
        raise SystemExit(2)
