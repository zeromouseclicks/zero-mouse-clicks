# Zero Mouse Clicks

**De la imagen de una planta de mercadeo a un juego de planos arquitectónicos. Sin API en la nube y sin tokens.**

[Read in English](README.md)

Las constructoras y los portales inmobiliarios publican las plantas de los apartamentos como imágenes de colores: muebles, pisos de madera, sombras, nombres de los espacios y algunas medidas. Zero Mouse Clicks lee una de esas imágenes y dibuja el juego de planos que haría un arquitecto: muros, puertas y ventanas, ejes, cotas en cadena, la función y el área de cada espacio y las cantidades para cotizar una remodelación (áreas de pisos, muros y cielos rasos, guardaescobas, puertas y ventanas), además de acabados de piso y una propuesta eléctrica esquemática.

Todo corre en tu propio computador: tres modelos de segmentación muy pequeños (ONNX, de 0,8 a 1,3 MB) más reglas explícitas. Los modelos se entrenaron **solo con plantas sintéticas** que genera el código de este repositorio, así que sobre los pesos no pesa ninguna licencia de bases de datos de terceros.

> **Estado: prototipo de investigación (v0.6, beta).** Con algunas plantas funciona bien y con otras mal. En esta beta los muebles, aparatos, mesones y clósets **no se dibujan**: se leían mal con demasiada frecuencia (un cuarto de ropas leído como baño, aparatos fuera de sitio), así que los planos se quedan con lo que necesita una cotización hasta que se puedan leer bien (`SHOW_OBJECTS` en `zmc/drawing.py` los vuelve a encender). Cada lámina lleva la nota *«Drawn from marketing plan — verify dimensions on site»* (dibujado a partir de una planta de mercadeo; verificar medidas en obra), y va en serio.

## Uso rápido

```bash
git clone https://github.com/zeromouseclicks/zero-mouse-clicks.git
cd zero-mouse-clicks
pip install -e .

# área privada (interior neta) en m², la que trae el folleto
zmc examples/synthetic_54m2.png --area 54.4 -o planos.pdf --debug

# o que la lea de la imagen (requiere Tesseract)
zmc mi_planta.jpg
```

Entre 8 y 35 segundos por planta en CPU, según el equipo y el tamaño de la imagen. No necesita GPU.

**Opcional, recomendado: [Tesseract OCR](https://tesseract-ocr.github.io/tessdoc/Installation.html).** Con él se leen los nombres de los espacios (en español e inglés), las áreas declaradas y las medidas impresas de los espacios («2.69 x 2.20», «12'4" x 11'0"»), que fijan la escala. Sin él, todo funciona igual y el tipo de cada espacio se deduce por reglas.

## En el navegador

[zeromouseclicks.com](https://zeromouseclicks.com) corre este mismo pipeline en el navegador del visitante: Pyodide corre el paquete `zmc`, onnxruntime-web los tres modelos y tesseract.js lee los textos. No se sube nada y no hay servidor. La página carga `docs/app/`, que se arma desde `zmc/` y `web/` con `python web/build.py` (volver a correrlo cuando cambie el paquete).

**Revisar la cotización de un contratista** (0.7). Después del juego de planos, la página recibe la cotización (Excel, CSV, PDF con texto, una foto o captura, o renglones pegados) y compara cada ítem con las cantidades del plano: piso, guardaescoba, muros netos de vanos, cielos, enchapes (como máximo los muros del baño o la cocina), puertas y ventanas, y sus retiros. Reconoce los ítems en español, inglés y francés, por espacio cuando el ítem lo nombra («piso laminado alcobas»), en m², pies², m, pies o unidades. Lo que pasa del plano más allá del desperdicio normal (+10 % pisos y guardaescobas, +12 % enchapes, +8 % pintura y cielos) se marca con lo que cuesta ese exceso al precio unitario del propio contratista; los globales y lo que no es cantidad del plano quedan como no revisados. Todo en `web/quote.js`, en el navegador, sin el motor de Python.

## Qué entrega

Un PDF A3 con seis láminas: G-001 portada con cifras, imagen de origen e índice; A-101 planta, con la función de cada espacio en letra grande y su área aproximada; A-102 cantidades y vanos (por espacio: piso, cielo raso, perímetro, muros brutos, vanos, muros netos y guardaescobas, con totales; cuadro de puertas y ventanas con ancho, alto, área y los espacios que une cada vano); A-103 acabados de piso; A-104 muros y cielos rasos; A-105 eléctrico esquemático. Cada lámina lleva marco ISO 5457 con zonas, columna de rótulo (panel propio, plano llave, notas, revisiones, número grande) y cuadros de cantidades en el espacio libre.

Los muros se miden como el perímetro de cada espacio × una altura libre supuesta de 2,45 m, menos sus puertas (2,10 m de alto) y ventanas (1,20 m de alto); cada cara de un muro divisorio se cuenta en el espacio al que mira, para cotizar pintura y enchapes espacio por espacio. El cielo raso se toma plano, igual al área de piso. El guardaescobas es el perímetro menos los anchos de puerta. Las alturas y los puntos eléctricos son supuestos, no información leída de la imagen.

## Limitaciones conocidas

- Se probó con **9 plantas reales** de constructoras colombianas (no se incluyen porque son de sus dueños) y con plantas sintéticas. Las de otros países, los dibujos en blanco y negro y las fotos de planos en papel están casi sin probar.
- Algunos espacios salen con el tipo equivocado, sobre todo sin OCR (por ejemplo, un cuarto de ropas leído como baño). Desde la 0.5 un aparato cuadrado y lleno (lavadora o secadora) ya no cuenta como sanitario, lo que quita la confusión más común entre ropas y baño.
- Las imágenes de baja resolución (menos de ~800 px) pierden muros.
- Los acabados de piso se adivinan por la textura y fallan con frecuencia.
- Los muebles, aparatos, mesones y clósets no se dibujan en la beta 0.5. Cuando se vuelvan a encender, los muebles solo aparecen donde el modelo vio algo, y el tipo sale de reglas: en el banco de muebles (`bench/`, 92 piezas marcadas a mano en 4 plantas) el 47 % sale con el tipo correcto y el 90 % de esas mira hacia el lado correcto; en plantas reales de constructoras es cerca del 30 %. El siguiente paso es un modelo entrenado con tipos de mueble.
- No hay escaleras, apartamentos de dos niveles ni muros curvos.
- Las plantas de mercadeo no vienen a escala. Si el folleto trae las medidas de los espacios, la escala sale de ellas (votación entre todas, X e Y por separado; corrige imágenes estiradas) y luego las medidas que cuadran también fijan su propio espacio: cada línea de muro se corre unos píxeles (las dos caras juntas) para que la luz quede como está impresa (en el banco de medidas: ~1 cm de mediana en los espacios con medida, áreas de espacio ~0,6 %). Las medidas que contradicen el dibujo se informan y no se fuerzan.
- La lectura de las medidas impresas (OCR) sigue siendo el eslabón débil: en el banco se leen cerca de dos tercios (0.6; la mitad en la 0.5), las de pies y pulgadas cerca de un tercio (antes ninguna), y las letras muy delgadas y claras fallan. Desde la 0.6 las fotos de celular de un folleto impreso se enderezan (perspectiva y giro) cuando se ven los bordes de la hoja; si la foto corta la hoja, solo se corrige el giro. Sin medidas impresas, la escala sale del área declarada según su definición (privada ≈ espacios netos + media partición; construida o pies² ≈ huella con muros): escribe el área privada cuando puedas.
- Los comentarios del código están en español.

## Contribuir

Los reportes y aportes son bienvenidos, sobre todo los casos en que falla. **Comparte solo plantas que sean tuyas o que tengas derecho a compartir**: los folletos de las constructoras tienen derechos de autor.

## Licencia

[Apache 2.0](LICENSE), para el código y los pesos de los modelos. Puedes usarlo, modificarlo y redistribuirlo, también con fines comerciales, conservando la licencia y el [NOTICE](NOTICE). Se entrega «tal cual», sin garantías: verifica siempre las medidas en obra. La licencia no autoriza el uso del nombre «Zero Mouse Clicks».

Hecho por quienes contribuyen a Zero Mouse Clicks. Preguntas o ideas: abre un issue o escribe desde [zeromouseclicks.com](https://zeromouseclicks.com/#contact).
