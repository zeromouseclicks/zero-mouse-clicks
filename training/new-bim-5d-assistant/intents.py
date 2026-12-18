"""What the New BIM 5D assistant model learns: the intents (one per routine of docs/apps/new-bim-5d/assist.js)
and the ways people ask for each one, in English and Spanish. gen.py turns these templates into training phrases.

Slots in braces are filled by gen.py: {cat} model category, {lvl} level, {date} calendar date, {when} a moment of
the schedule, {fmt} file format (also sets the format label), {rep} nothing (kept for readability).
A template may hold alternatives as (a|b|c); gen.py picks one at random. Empty alternatives are allowed: (please |).
"""

# The format head: what file the person wants, when they say it.
FORMATS = ['none', 'xlsx', 'pdf', 'doc', 'png']
FMT_WORDS = {
    'xlsx': {'en': ['excel', 'xlsx', 'a spreadsheet', 'spreadsheet', 'an excel file', 'excel sheet', 'xls', 'a sheet'],
             'es': ['excel', 'xlsx', 'hoja de calculo', 'una hoja de cálculo', 'un excel', 'archivo de excel', 'xls', 'planilla']},
    'pdf': {'en': ['pdf', 'a pdf', 'pdf file', 'printable pdf'], 'es': ['pdf', 'un pdf', 'archivo pdf', 'pdf para imprimir']},
    'doc': {'en': ['word', 'a word document', 'docx', 'word file', 'doc'], 'es': ['word', 'un documento de word', 'docx', 'archivo de word', 'doc']},
    'png': {'en': ['png', 'an image', 'a picture', 'a screenshot', 'jpg'], 'es': ['png', 'una imagen', 'una foto', 'una captura', 'jpg']},
}

# slot values the generator mixes in
CATS = {
    'en': ['walls', 'wall', 'doors', 'door', 'windows', 'columns', 'beams', 'slabs', 'floors', 'roofs', 'roof', 'ceilings', 'foundations', 'footings',
           'piles', 'stairs', 'ramps', 'railings', 'furniture', 'plumbing fixtures', 'toilets', 'pipes', 'pipe fittings', 'ducts', 'lights',
           'curtain walls', 'mullions', 'glass panels', 'elevators', 'rooms', 'framing', 'sinks', 'steel beams', 'concrete columns'],
    'es': ['muros', 'muro', 'paredes', 'puertas', 'puerta', 'ventanas', 'columnas', 'vigas', 'losas', 'placas', 'entrepisos', 'cubiertas', 'techos',
           'cielos rasos', 'cielorrasos', 'zapatas', 'cimentaciones', 'pilotes', 'escaleras', 'rampas', 'barandas', 'muebles', 'aparatos sanitarios',
           'inodoros', 'lavamanos', 'tuberías', 'tubos', 'accesorios', 'ductos', 'luminarias', 'muros cortina', 'fachadas de vidrio', 'perfiles',
           'vidrios', 'ascensores', 'espacios', 'recintos', 'tabiques', 'vigas de acero', 'columnas de concreto'],
}
TYPES = {  # free names, for find
    'en': ['W12x26', 'the 200 mm walls', 'gypsum board', 'type A doors', 'the 600x600 columns', 'concrete 4000 psi', 'brick', 'CMU', 'storefront', 'the red ones'],
    'es': ['W12x26', 'los muros de 20 cm', 'drywall', 'puertas tipo A', 'las columnas de 60x60', 'concreto de 3000 psi', 'ladrillo', 'bloque', 'mampostería', 'las rojas'],
}
LEVELS = {
    'en': ['level 1', 'level 2', 'level 3', 'level 5', 'level 10', 'L2', 'L4', 'floor 3', 'the 2nd floor', 'the third floor', 'ground floor', 'the roof',
           'basement', 'level P1', 'parking level', 'floor 7', 'level 01', 'level 12'],
    'es': ['nivel 1', 'nivel 2', 'nivel 3', 'nivel 5', 'nivel 10', 'piso 2', 'piso 4', 'el piso 3', 'el segundo piso', 'el tercer piso', 'planta baja',
           'la cubierta', 'el sótano', 'nivel P1', 'el parqueadero', 'piso 7', 'nivel 01', 'el nivel 12'],
}
DATES = {
    'en': ['2027-03-01', '2027-05-15', '2026-12-01', 'march 2027', 'may 2027', 'june 1 2027', '1 april 2027', '15 june 2027', 'october 2027',
           'jan 2028', '03/15/2027', '2027-9-1', 'today', 'february 2027', '10 sep 2027'],
    'es': ['2027-03-01', '2027-05-15', '2026-12-01', 'marzo 2027', 'mayo de 2027', '1 de junio de 2027', '15 de abril de 2027', 'octubre de 2027',
           'enero 2028', '15/03/2027', '2027-9-1', 'hoy', 'febrero de 2027', '10 de septiembre de 2027', 'diciembre 2027'],
}
WHEN = {
    'en': ['day 40', 'day 10', 'day 120', 'week 12', 'week 3', 'month 4', 'month 2', '50%', '25%', '80%', 'halfway', 'the middle', 'the end',
           'the start', 'march 2027', '2027-06-01', 'today', 'week 20', 'day 200'],
    'es': ['el día 40', 'día 10', 'dia 120', 'la semana 12', 'semana 3', 'el mes 4', 'mes 2', '50%', '25%', 'el 80%', 'la mitad', 'el medio', 'el final',
           'el inicio', 'marzo 2027', '2027-06-01', 'hoy', 'la semana 20', 'el día 200'],
}

PRE = {
    'en': ['', '', '', '', 'please ', 'can you ', 'could you ', 'i want to ', 'i need to ', 'i would like to ', 'help me ', 'hey ', 'ok ', 'now ',
           'quickly ', 'can i ', 'how do i ', 'i want you to ', 'pls '],
    'es': ['', '', '', '', 'por favor ', 'puedes ', 'podrías ', 'quiero ', 'necesito ', 'me gustaría ', 'ayúdame a ', 'oye ', 'ok ', 'ahora ',
           'rápido ', 'cómo puedo ', 'quisiera ', 'me ayudas a ', 'porfa '],
}
POST = {'en': ['', '', '', '', ' please', ' thanks', ' now', ' for me', ' asap', '?'], 'es': ['', '', '', '', ' por favor', ' gracias', ' ya', ' porfa', ' ahora', '?']}

# Each intent: templates per language. A template without the PRE/POST wrapper starts with '!'.
I = {}

I['help'] = {
    'en': ['help', 'what can you do', 'what do you do', 'how does this work', 'how do you work', 'what are you able to do', 'options', 'menu',
           'show me the commands', 'what can i ask you', 'what can i ask', 'instructions', 'how do i use this app', 'how to use the assistant',
           '!hi', '!hello', '!hey there', '!good morning', '!hello assistant', 'what are your functions', 'list of commands', 'what should i type',
           '!i am lost', "!i don't know what to do", 'guide me', 'what is this', 'who are you'],
    'es': ['ayuda', 'qué puedes hacer', 'qué sabes hacer', 'cómo funciona esto', 'cómo funcionas', 'opciones', 'menú', 'muéstrame los comandos',
           'qué te puedo pedir', 'qué te puedo preguntar', 'instrucciones', 'cómo uso esta app', 'cómo se usa el asistente', '!hola', '!buenas',
           '!buenos días', '!hola asistente', 'cuáles son tus funciones', 'lista de comandos', 'qué escribo', '!estoy perdido', '!no sé qué hacer',
           'guíame', 'qué es esto', 'quién eres', 'para qué sirves'],
}
I['contact'] = {
    'en': ['i have a suggestion', 'send feedback', 'how do i contact you', 'contact', 'i want custom work', 'can you make a tailored version for my company',
           'i want to hire you', 'talk to a person', 'save my project online', 'share my project', 'email the developers', 'who made this',
           'report a bug', 'i found a bug', 'request a feature', 'consulting services', 'i need a custom tool'],
    'es': ['tengo una sugerencia', 'enviar comentarios', 'cómo los contacto', 'contacto', 'quiero un trabajo a la medida', 'pueden hacer una versión para mi empresa',
           'quiero contratarlos', 'hablar con una persona', 'guardar mi proyecto en línea', 'compartir mi proyecto', 'escribirle a los desarrolladores',
           'quién hizo esto', 'reportar un error', 'encontré un error', 'pedir una función nueva', 'servicio de consultoría', 'necesito una herramienta a la medida'],
}
I['lang_es'] = {
    'en': ['spanish', 'switch to spanish', 'change the language to spanish', 'in spanish please', 'spanish version', 'set language spanish'],
    'es': ['español', 'en español', 'cambia a español', 'pon la app en español', 'idioma español', 'habla en español', 'cambiar idioma a español', 'castellano'],
}
I['lang_en'] = {
    'en': ['english', 'switch to english', 'change the language to english', 'in english please', 'english version', 'set language english'],
    'es': ['inglés', 'en inglés', 'cambia a inglés', 'pon la app en inglés', 'idioma inglés', 'cambiar idioma a inglés'],
}
I['tour'] = {
    'en': ['start the tour', 'guided tour', 'tour', 'show me around', 'tutorial', 'walk me through the app', 'give me a tour', 'how does the app work step by step', 'onboarding'],
    'es': ['inicia el recorrido', 'recorrido guiado', 'recorrido', 'muéstrame la app', 'tutorial', 'explícame la app paso a paso', 'dame un recorrido', 'tour', 'enséñame a usar la app'],
}
I['template'] = {
    'en': ['download the price template', 'template', 'give me the excel template', 'where is the template for my prices', 'price template',
           'blank price base', 'i want to fill in my own prices', 'get the template to enter my costs', 'download the base to fill in'],
    'es': ['descarga la plantilla de precios', 'plantilla', 'dame la plantilla de excel', 'dónde está la plantilla para mis precios', 'plantilla de precios',
           'formato de precios', 'quiero llenar mis propios precios', 'bájame la plantilla para poner mis costos', 'el formato para llenar'],
}
I['upload_prices'] = {
    'en': ['upload my prices', 'load my price base', 'import my prices from excel', 'use my own prices', 'upload the filled template', 'load my costs',
           'import my durations', 'upload my excel', 'i filled the template, load it', 'replace the sample prices with mine'],
    'es': ['subir mis precios', 'carga mi base de precios', 'importa mis precios de excel', 'usar mis propios precios', 'sube la plantilla llena', 'cargar mis costos',
           'importar mis rendimientos', 'subir mi excel', 'ya llené la plantilla, cárgala', 'reemplaza los precios de muestra por los míos'],
}
I['add_model'] = {
    'en': ['add the structure model', 'add another model', 'federate a second model', 'join the mep model', 'add the plumbing model', 'combine with another rvt',
           'add a discipline', 'merge another ifc', 'add the structural file too', 'load a second model'],
    'es': ['agrega el modelo de estructura', 'añadir otro modelo', 'federar un segundo modelo', 'une el modelo de instalaciones', 'agrega el modelo hidráulico',
           'combinar con otro rvt', 'agregar una disciplina', 'unir otro ifc', 'añade también el estructural', 'cargar un segundo modelo'],
}
I['open_sample'] = {
    'en': ['open the sample', 'try the sample model', 'demo', 'load the example', 'show me an example building', "i don't have a model, show me one",
           'open snowdon', 'use the sample', 'try it', 'test with the example', 'open a demo project'],
    'es': ['abre el ejemplo', 'probar el modelo de ejemplo', 'demo', 'carga el ejemplo', 'muéstrame un edificio de ejemplo', 'no tengo modelo, muéstrame uno',
           'abre snowdon', 'usar la muestra', 'probar', 'probar con el ejemplo', 'abre un proyecto de prueba'],
}
I['open_file'] = {
    'en': ['open my model', 'open a file', 'load my rvt', 'open my ifc', 'upload my revit model', 'open', 'i want to open my building', 'choose a file',
           'import my model', 'browse for my file', 'load my project file'],
    'es': ['abrir mi modelo', 'abrir un archivo', 'carga mi rvt', 'abre mi ifc', 'subir mi modelo de revit', 'abrir', 'quiero abrir mi edificio', 'elegir un archivo',
           'importar mi modelo', 'buscar mi archivo', 'cargar el archivo de mi proyecto'],
}

E_VERB = {'en': ['export', 'download', 'save', 'give me', 'generate', 'send me', 'print', 'i want', 'get me', 'make'],
          'es': ['exporta', 'descarga', 'guarda', 'dame', 'genera', 'pásame', 'imprime', 'quiero', 'sácame', 'bájame', 'hazme']}
EXPORTS = {
    'export_full': {'en': ['the full report', 'the complete report', 'a report', 'everything', 'the general report', 'a full report', 'the whole report'],
                    'es': ['el informe completo', 'el reporte completo', 'un informe', 'todo', 'el informe general', 'un reporte', 'todo el informe']},
    'export_budget': {'en': ['the budget', 'the cost estimate', 'the 5d budget', 'the estimate', 'the costs', 'the unit prices', 'the apu', 'the bill of quantities with prices'],
                      'es': ['el presupuesto', 'la estimación de costos', 'el presupuesto 5d', 'los costos', 'los precios unitarios', 'el apu', 'el presupuesto de obra']},
    'export_sched': {'en': ['the schedule', 'the gantt', 'the 4d schedule', 'the programme', 'the activities', 'the timeline', 'the construction schedule'],
                     'es': ['la programación', 'el gantt', 'el cronograma', 'la programación 4d', 'las actividades', 'el programa de obra', 'el diagrama de gantt']},
    'export_control': {'en': ['the control report', 'the earned value', 'the progress report', 'the evm', 'the cost control', 'the spi and cpi'],
                       'es': ['el control', 'el valor ganado', 'el informe de avance', 'el control de costos', 'el spi y cpi', 'el reporte de avance']},
    'export_qty': {'en': ['the quantities', 'the takeoff', 'the quantity takeoff', 'the bill of quantities', 'the measurements', 'the boq'],
                   'es': ['las cantidades', 'las cantidades de obra', 'el cuadro de cantidades', 'las mediciones', 'los metrados']},
    'export_pic': {'en': ['a picture of the model', 'a screenshot', 'an image of the 3d', 'a picture of the view', 'the 3d view as an image'],
                   'es': ['una imagen del modelo', 'una captura', 'una foto del 3d', 'una imagen de la vista', 'la vista 3d como imagen']},
}
I['export_menu'] = {
    'en': ['export', 'download', 'reports', 'what can i export', 'export something', 'which reports are there', 'download a file', 'export options'],
    'es': ['exportar', 'descargar', 'informes', 'qué puedo exportar', 'exportar algo', 'qué informes hay', 'descargar un archivo', 'opciones de exportación'],
}

I['cost_total'] = {
    'en': ['how much does it cost', 'how much does the building cost', 'total cost', "what's the total", 'what does it cost', 'cost per square foot',
           'cost per m2', 'what is the budget', 'how expensive is it', 'how much money', 'give me the total budget', 'what is the price of the project',
           'how much will it cost to build', 'price per sf', 'total budget'],
    'es': ['cuánto cuesta', 'cuánto cuesta el edificio', 'costo total', 'cuál es el total', 'cuánto vale', 'costo por metro cuadrado', 'costo por m2',
           'cuál es el presupuesto', 'qué tan caro es', 'cuánta plata', 'dame el presupuesto total', 'cuál es el precio del proyecto',
           'cuánto sale construirlo', 'valor total', 'cuánto cuesta la obra'],
}
I['duration'] = {
    'en': ['how long does it take', 'how long will construction take', 'duration', 'when does it finish', 'finish date', 'how many days', 'when will it be done',
           'how many months to build it', 'what is the project duration', 'end date', 'how long is the schedule', 'when do we finish'],
    'es': ['cuánto dura', 'cuánto tarda la obra', 'duración', 'cuándo termina', 'fecha de terminación', 'cuántos días', 'cuándo estará lista',
           'cuántos meses toma construirlo', 'cuál es el plazo', 'fecha de fin', 'cuánto dura la programación', 'cuándo terminamos', 'en cuánto tiempo se hace'],
}
I['most_expensive'] = {
    'en': ['most expensive items', 'what costs the most', 'top items', 'biggest costs', 'which items are the most expensive', 'the largest costs',
           'top 5 costs', 'where does the money go', 'cost drivers', 'main cost items'],
    'es': ['ítems más costosos', 'qué cuesta más', 'los ítems principales', 'los mayores costos', 'cuáles son los ítems más caros', 'lo más caro',
           'top 5 de costos', 'en qué se va la plata', 'qué es lo más costoso', 'principales ítems de costo'],
}
I['evm_status'] = {
    'en': ['how is the project going', 'spi and cpi', 'earned value', 'are we behind schedule', 'are we over budget', 'project status', 'how is the site going',
           'what is the spi', 'what is the cpi', 'performance indices', 'are we on track'],
    'es': ['cómo va la obra', 'spi y cpi', 'valor ganado', 'estamos atrasados', 'estamos en sobrecosto', 'estado del proyecto', 'cómo va el proyecto',
           'cuál es el spi', 'cuál es el cpi', 'índices de desempeño', 'vamos al día'],
}
I['sample_progress'] = {
    'en': ['example progress', 'fill in sample progress', 'load example progress', 'put some test progress', 'simulate progress', 'demo progress'],
    'es': ['avance de ejemplo', 'llena un avance de ejemplo', 'carga avance de prueba', 'pon un avance de muestra', 'simula el avance', 'progreso de ejemplo'],
}
I['cutoff'] = {
    'en': ['cut-off on {date}', 'set the cutoff to {date}', 'cut off date {date}', 'measure progress at {date}', 'cutoff {date}', 'control at {date}'],
    'es': ['corte al {date}', 'pon el corte en {date}', 'fecha de corte {date}', 'medir avance al {date}', 'corte {date}', 'control con corte {date}'],
}
I['start_date'] = {
    'en': ['start on {date}', 'the work starts {date}', 'set the start date to {date}', 'we begin {date}', 'construction starts on {date}', 'start date {date}',
           'move the start to {date}'],
    'es': ['iniciar el {date}', 'la obra empieza el {date}', 'pon la fecha de inicio en {date}', 'arrancamos en {date}', 'la construcción comienza el {date}',
           'fecha de inicio {date}', 'mueve el inicio al {date}'],
}
I['critical_on'] = {
    'en': ['critical path', 'show the critical path', 'which activities are critical', 'critical activities', 'what drives the finish date', 'only critical'],
    'es': ['ruta crítica', 'muestra la ruta crítica', 'qué actividades son críticas', 'actividades críticas', 'qué define la fecha final', 'solo las críticas', 'camino crítico'],
}
I['critical_off'] = {
    'en': ['hide the critical path', 'critical off', 'show all activities', 'remove the critical filter', 'not only critical'],
    'es': ['quita la ruta crítica', 'ocultar ruta crítica', 'mostrar todas las actividades', 'quita el filtro de críticas', 'no solo las críticas'],
}
I['play'] = {
    'en': ['play the 4d', 'play', 'animate the construction', 'simulate the construction', 'show me how it is built', 'watch it being built', 'pause',
           'run the 4d simulation', 'build it', 'start the animation', 'play the sequence'],
    'es': ['reproduce el 4d', 'reproducir', 'anima la construcción', 'simula la construcción', 'muéstrame cómo se construye', 'ver cómo se construye', 'pausa',
           'corre la simulación 4d', 'construir el edificio', 'inicia la animación', 'reproduce la secuencia'],
}
I['go_day'] = {
    'en': ['show the model on {when}', 'go to {when}', 'what is built at {when}', 'model at {when}', 'how does it look at {when}', '4d at {when}',
           'what will be done by {when}', 'jump to {when}', 'show {when}'],
    'es': ['muestra el modelo en {when}', 've a {when}', 'qué está construido en {when}', 'modelo en {when}', 'cómo se ve en {when}', '4d en {when}',
           'qué estará hecho para {when}', 'salta a {when}', 'ver {when}'],
}
I['how_many'] = {
    'en': ['how many {cat}', 'how many {cat} are there', 'count the {cat}', 'number of {cat}', 'how many {cat} does the model have', 'total {cat} count'],
    'es': ['cuántas {cat}', 'cuántos {cat} hay', 'cuenta los {cat}', 'número de {cat}', 'cuántas {cat} tiene el modelo', 'cantidad de {cat}'],
}
I['find'] = {
    'en': ['show me the {cat}', 'find the {cat}', 'where are the {cat}', 'select the {cat}', 'highlight the {cat}', 'isolate the {cat}', '{cat}', 'only the {cat}',
           'find {type}', 'search {type}', 'where is {type}', 'show me {type}'],
    'es': ['muéstrame las {cat}', 'busca los {cat}', 'dónde están las {cat}', 'selecciona los {cat}', 'resalta las {cat}', 'aísla los {cat}', '{cat}', 'solo las {cat}',
           'busca {type}', 'encuentra {type}', 'dónde está {type}', 'muéstrame {type}'],
}
I['show_all'] = {
    'en': ['show all', 'show everything', 'reset the view', 'clear the filter', 'show the whole model', 'back to everything', 'remove the selection', 'unhide all'],
    'es': ['mostrar todo', 'muestra todo', 'ver todo', 'todo el modelo', 'quita el filtro', 'limpiar', 'volver a todo', 'quita la selección', 'mostrar todo el modelo'],
}
I['plan_level'] = {
    'en': ['plan of {lvl}', 'show the plan of {lvl}', 'floor plan {lvl}', 'cut the model at {lvl}', '{lvl} plan', 'section at {lvl}', 'go to {lvl}', 'plan view of {lvl}'],
    'es': ['planta de {lvl}', 'muestra la planta de {lvl}', 'planta {lvl}', 'corta el modelo en {lvl}', 'planta del {lvl}', 'corte en {lvl}', 've a {lvl}', 'vista en planta de {lvl}'],
}
I['xray_on'] = {'en': ['x-ray', 'xray on', 'make it transparent', 'transparent view', 'see through the walls', 'ghost mode'],
                'es': ['rayos x', 'activa rayos x', 'hazlo transparente', 'vista transparente', 'ver a través de los muros', 'modo fantasma']}
I['xray_off'] = {'en': ['x-ray off', 'turn off xray', 'no transparency', 'solid view', 'disable x-ray'],
                 'es': ['quita rayos x', 'apaga los rayos x', 'sin transparencia', 'vista sólida', 'desactiva rayos x']}
I['color_cost'] = {'en': ['colour by cost', 'color by cost', 'heat map of cost', 'paint the elements by cost', 'show costs in colours', 'cost heatmap'],
                   'es': ['colorear por costo', 'colorea por costo', 'mapa de calor de costos', 'pinta los elementos por costo', 'muestra los costos en colores']}
I['color_chapter'] = {'en': ['colour by chapter', 'color by trade', 'colours by budget chapter', 'paint by trade'],
                      'es': ['colorear por capítulo', 'colorea por oficio', 'colores por capítulo del presupuesto', 'pinta por capítulo']}
I['color_priced'] = {'en': ['colour what is priced', 'color priced and not priced', 'show unpriced in grey', 'paint priced elements'],
                     'es': ['colorear lo que tiene precio', 'colorea con precio y sin precio', 'pinta lo que tiene precio']}
I['color_model'] = {'en': ['original colours', 'back to model colors', 'normal colours', 'reset colors', 'remove the colours'],
                    'es': ['colores originales', 'volver a los colores del modelo', 'colores normales', 'quita los colores']}
I['cam_top'] = {'en': ['top view', 'view from above', 'plan view', 'look from the top', "bird's eye view"],
                'es': ['vista superior', 'vista desde arriba', 'vista en planta', 'mirar desde arriba', 'vista de pájaro']}
I['cam_front'] = {'en': ['front view', 'elevation', 'show the facade', 'look from the front', 'front elevation'],
                  'es': ['vista frontal', 'alzado', 'muestra la fachada', 'mirar de frente', 'fachada principal']}
I['cam_fit'] = {'en': ['zoom to fit', 'fit', 'zoom out', 'center the model', 'fit to screen', 'i lost the model', 'frame everything'],
                'es': ['encuadrar', 'ajustar a la pantalla', 'aleja la cámara', 'centra el modelo', 'perdí el modelo', 'encuadra todo']}
I['cam_iso'] = {'en': ['isometric view', 'iso', '3d perspective', 'perspective view', 'axonometric'],
                'es': ['vista isométrica', 'iso', 'perspectiva 3d', 'vista en perspectiva', 'axonometría']}
I['region_co'] = {'en': ['prices in colombia', 'use colombian prices', 'colombia', 'pesos', 'cop', 'price it in bogota'],
                  'es': ['precios de colombia', 'usa precios colombianos', 'colombia', 'en pesos', 'pesos colombianos', 'precios de bogotá']}
I['region_us'] = {'en': ['prices in the united states', 'us prices', 'usd', 'dollars', 'american prices', 'price it in the usa'],
                  'es': ['precios de estados unidos', 'precios en dólares', 'dólares', 'usd', 'precios de eeuu', 'precios americanos']}
I['units_imperial'] = {'en': ['imperial units', 'feet', 'use square feet', 'us units', 'show it in feet and inches', 'sf'],
                       'es': ['unidades imperiales', 'en pies', 'usa pies cuadrados', 'unidades de eeuu', 'en pies y pulgadas']}
I['units_metric'] = {'en': ['metric units', 'meters', 'use square meters', 'metric', 'si units'],
                     'es': ['unidades métricas', 'en metros', 'usa metros cuadrados', 'sistema métrico', 'métrico']}
I['view_unpriced'] = {'en': ['what is not priced', 'items without price', 'unpriced items', 'missing prices', 'which types have no price'],
                      'es': ['qué no tiene precio', 'ítems sin precio', 'faltan precios', 'qué tipos no tienen valor', 'lo que está sin precio']}
I['view_apu'] = {'en': ['unit price analysis', 'show the apu', 'breakdown of a unit price', 'materials labour and equipment of each price', 'cost breakdown per item'],
                 'es': ['análisis de precios unitarios', 'muestra el apu', 'desglose del precio unitario', 'materiales mano de obra y equipo de cada precio', 'apus']}
I['view_dash'] = {'en': ['dashboard', "owner's dashboard", 's-curve', 'show the indicators', 'kpis', 'summary for the owner'],
                  'es': ['tablero', 'tablero del propietario', 'curva s', 'muestra los indicadores', 'resumen para el dueño', 'indicadores']}
I['view_base'] = {'en': ['price base', 'show the prices', 'the price list', 'productivity rates', 'durations base', 'where are the prices'],
                  'es': ['base de precios', 'muestra los precios', 'la lista de precios', 'rendimientos', 'base de duraciones', 'dónde están los precios']}
I['view_qty'] = {'en': ['quantities', 'show the quantities', 'takeoff', 'quantity takeoff', 'measured quantities', 'the bill of quantities'],
                 'es': ['cantidades', 'muestra las cantidades', 'cantidades de obra', 'medición', 'cuadro de cantidades', 'metrados']}
I['view_control'] = {'en': ['cost control', 'progress', 'go to control', 'enter progress', 'record progress', 'type the progress'],
                     'es': ['control de costos', 'avance', 've al control', 'registrar avance', 'ingresar avance', 'escribir el avance']}
I['view_budget'] = {'en': ['budget', 'show the budget', 'open the 5d budget', 'go to the budget', 'the estimate', 'costs'],
                    'es': ['presupuesto', 'muestra el presupuesto', 'abre el presupuesto 5d', 've al presupuesto', 'costos', 'la estimación']}
I['view_gantt'] = {'en': ['schedule', 'show the gantt', 'open the 4d schedule', 'gantt chart', 'go to the schedule', 'the timeline'],
                   'es': ['programación', 'muestra el gantt', 'abre la programación 4d', 'diagrama de gantt', 've a la programación', 'cronograma']}
I['view_rfi'] = {'en': ['rfis', 'raise an rfi', 'request for information', 'technical questions', 'new rfi', 'rfi log'],
                 'es': ['rfis', 'crear una rfi', 'solicitud de información', 'consultas técnicas', 'nueva rfi', 'registro de rfi']}
I['view_model'] = {'en': ['3d model', 'show the model', 'back to 3d', 'open the viewer', 'the 3d view', 'go to the model'],
                   'es': ['modelo 3d', 'muestra el modelo', 'volver al 3d', 'abre el visor', 'la vista 3d', 've al modelo']}
I['view_help'] = {'en': ['open the help page', 'faq', 'help page', 'frequently asked questions', 'show the help section'],
                  'es': ['abre la ayuda', 'preguntas frecuentes', 'página de ayuda', 'muestra la sección de ayuda']}

# Out of scope: the model must learn to say it does not know.
I['none'] = {
    'en': ['!what is the weather today', '!write me a poem', '!who won the world cup', '!tell me a joke', '!what is bim', '!how do i pour concrete',
           '!what is the capital of france', '!asdf', '!qwerty', '!lol', '!translate this to german', '!what time is it', '!recommend a movie',
           '!how much is a bitcoin', '!what is the best cement brand', '!book a flight', '!order pizza', '!write an email to my boss',
           '!who is the president', '!what is love', '!how tall is the eiffel tower', '!explain quantum physics', '!play music', '!thanks', '!ok',
           '!cool', '!nice', '!what is revit', '!how do i become an architect', '!design a house for me', '!calculate the rebar for a beam',
           '!is this building safe', '!what is the soil bearing capacity', '!blah blah', '!123', '!.', '!?', '!can you code in python'],
    'es': ['!qué clima hace hoy', '!escríbeme un poema', '!quién ganó el mundial', '!cuéntame un chiste', '!qué es bim', '!cómo vacío concreto',
           '!cuál es la capital de francia', '!asdf', '!jajaja', '!traduce esto al alemán', '!qué hora es', '!recomiéndame una película',
           '!cuánto vale un bitcoin', '!cuál es la mejor marca de cemento', '!reserva un vuelo', '!pide una pizza', '!escribe un correo a mi jefe',
           '!quién es el presidente', '!qué es el amor', '!cuánto mide la torre eiffel', '!explícame física cuántica', '!pon música', '!gracias', '!ok',
           '!chévere', '!qué es revit', '!cómo me vuelvo arquitecto', '!diséñame una casa', '!calcula el acero de una viga', '!este edificio es seguro',
           '!cuál es la capacidad portante del suelo', '!bla bla', '!sabes programar en python'],
}

INTENTS = list(I.keys())[:list(I.keys()).index('export_menu')] + list(EXPORTS.keys()) + [k for k in list(I.keys())[list(I.keys()).index('export_menu'):]]

# ---- round 2: wider coverage (written after the first held-out test, without copying its phrases) ----
I['cost_total']['en'] += ['how much money do i need', "what's the damage", 'the price tag', 'how much will this run me', 'what is this going to cost me',
                          'total price of the building', 'what is the total investment', 'grand total', 'construction cost', 'overall cost']
I['cost_total']['es'] += ['cuánto dinero necesito', 'cuánto es todo', 'el valor de la obra', 'cuánto me va a costar', 'valor del edificio completo',
                          'cuál es la inversión total', 'el gran total', 'costo de construcción', 'cuánto cuesta todo el proyecto', 'precio de la obra']
I['most_expensive']['en'] += ['priciest items', 'highest cost items', 'the costliest parts', 'items that cost the most', 'rank items by cost', 'top cost lines']
I['most_expensive']['es'] += ['partidas más costosas', 'las partidas más caras', 'ítems de mayor costo', 'lo que más pesa en el presupuesto', 'ordena por costo', 'los capítulos más caros']
I['go_day']['en'] += ['what will it look like in {when}', 'how will the building be at {when}', 'state of the works at {when}', 'progress expected by {when}',
                      'what will the site look like on {date}', 'show the model on {date}']
I['go_day']['es'] += ['cómo se verá en {when}', 'cómo va a estar el edificio en {when}', 'estado de la obra en {when}', 'cómo estará la obra para {when}',
                      'cómo se verá la obra el {date}', 'muestra el modelo el {date}']
I['sample_progress']['en'] += ['fake progress', 'dummy progress to test', 'made up progress', 'test data for progress', 'pretend some work is done']
I['sample_progress']['es'] += ['avance ficticio', 'avance inventado para probar', 'datos de prueba de avance', 'llena el avance con datos falsos', 'simula que ya se hizo algo']
I['template']['en'] += ['where do i get the excel to fill', 'the excel file to fill in my costs', 'download the empty price sheet', 'how do i enter my own prices']
I['template']['es'] += ['dónde consigo el excel para llenar', 'el archivo de excel para poner mis costos', 'descarga la hoja de precios vacía', 'cómo meto mis propios precios']
I['view_control']['en'] += ['enter progress for this week', 'log the progress', 'update the progress', 'percent complete per activity']
I['view_control']['es'] += ['ingresar el avance de esta semana', 'actualizar el avance', 'porcentaje de avance por actividad', 'cargar el avance de obra']
I['view_rfi']['en'] += ['i have a question for the designer about this element', 'ask the architect about this wall', 'query to the engineer', 'clarification request']
I['view_rfi']['es'] += ['tengo una pregunta para el diseñador sobre este elemento', 'preguntarle al arquitecto por este muro', 'consulta al ingeniero', 'solicitud de aclaración']
CITIES = ['bogotá', 'medellín', 'miami', 'new york', 'madrid', 'london', 'lima', 'mexico']
I['none']['en'] += ['!what is the weather in ' + c for c in CITIES] + ['!how do i design a {x}'.replace('{x}', x) for x in ['foundation', 'beam', 'slab', 'roof', 'staircase']] \
    + ['!how do i calculate a ' + x for x in ['column', 'footing', 'retaining wall']] + ['!what is the best ' + x for x in ['software', 'laptop', 'concrete mix', 'university']] \
    + ['!news about ' + c for c in CITIES[:4]]
I['none']['es'] += ['!qué clima hace en ' + c for c in CITIES] + ['!cómo diseño una ' + x for x in ['cimentación', 'viga', 'losa', 'cubierta', 'escalera']] \
    + ['!cómo calculo una ' + x for x in ['columna', 'zapata', 'muro de contención']] + ['!cuál es el mejor ' + x for x in ['software', 'computador', 'concreto', 'equipo de fútbol']] \
    + ['!noticias de ' + c for c in CITIES[:4]]

# Views: any "open / go to / show / see" verb with the name of the view.
V_VERB = {'en': ['open', 'go to', 'show', 'show me', 'see', 'take me to', 'switch to', 'display', 'view', 'i want to see'],
          'es': ['abre', 've a', 'muestra', 'muéstrame', 'ver', 'llévame a', 'cambia a', 'quiero ver', 'mira', 'abrir']}
V_NOUN = {
    'view_unpriced': {'en': ['the unpriced items', 'items with no price', 'the review of prices'], 'es': ['los ítems sin precio', 'lo que falta por precio', 'la revisión de precios']},
    'view_apu': {'en': ['the unit price analysis', 'the apus', 'the price breakdown'], 'es': ['el análisis de precios unitarios', 'los apu', 'el desglose de precios']},
    'view_dash': {'en': ['the dashboard', 'the owner dashboard', 'the s curve', 'the kpis'], 'es': ['el tablero', 'el tablero del dueño', 'la curva s', 'los indicadores']},
    'view_base': {'en': ['the price base', 'the prices', 'the price list', 'the productivities'], 'es': ['la base de precios', 'los precios', 'la lista de precios', 'los rendimientos']},
    'view_qty': {'en': ['the quantities', 'the quantities table', 'the takeoff', 'the measurements'], 'es': ['las cantidades', 'la tabla de cantidades', 'las mediciones', 'los metrados']},
    'view_control': {'en': ['the cost control', 'the progress', 'the control view', 'earned value view'], 'es': ['el control de costos', 'el avance', 'la vista de control', 'el control']},
    'view_budget': {'en': ['the budget', 'the estimate', 'the 5d', 'the costs table'], 'es': ['el presupuesto', 'la estimación', 'el 5d', 'la tabla de costos']},
    'view_gantt': {'en': ['the schedule', 'the gantt', 'the 4d', 'the timeline', 'the programme'], 'es': ['la programación', 'el gantt', 'el 4d', 'el cronograma']},
    'view_rfi': {'en': ['the rfis', 'the rfi log', 'the requests for information'], 'es': ['las rfi', 'el registro de rfi', 'las consultas técnicas']},
    'view_model': {'en': ['the model', 'the 3d', 'the viewer', 'the 3d model'], 'es': ['el modelo', 'el 3d', 'el visor', 'el modelo 3d']},
    'view_help': {'en': ['the help', 'the faq', 'the help page'], 'es': ['la ayuda', 'las preguntas frecuentes', 'la página de ayuda']},
}
for k, v in V_NOUN.items():
    for lg in ('en', 'es'):
        I[k][lg] += [f'{a} {b}' for a in V_VERB[lg] for b in v[lg]]

# ---- round 3: off-topic requests in many shapes, so the model says it does not know instead of guessing ----
_THINGS_EN = ['a book', 'a movie', 'a song', 'a restaurant', 'a hotel', 'a car', 'a phone', 'a recipe', 'a game', 'a series', 'a podcast', 'a gift']
_THINGS_ES = ['un libro', 'una película', 'una canción', 'un restaurante', 'un hotel', 'un carro', 'un celular', 'una receta', 'un juego', 'una serie', 'un podcast', 'un regalo']
_TOPICS_EN = ['history', 'the stock market', 'football', 'politics', 'cooking', 'dogs', 'the moon', 'medicine', 'taxes', 'my horoscope', 'chess', 'music theory']
_TOPICS_ES = ['historia', 'la bolsa', 'fútbol', 'política', 'cocina', 'perros', 'la luna', 'medicina', 'impuestos', 'mi horóscopo', 'ajedrez', 'teoría musical']
I['none']['en'] += ['!recommend me ' + x for x in _THINGS_EN] + ['!suggest ' + x for x in _THINGS_EN[:6]] + ['!tell me about ' + x for x in _TOPICS_EN] \
    + ['!what do you think about ' + x for x in _TOPICS_EN[:6]] + ['!i like ' + x for x in _TOPICS_EN[:6]] + ['!buy me ' + x for x in _THINGS_EN[:6]] \
    + ['!how are you', '!are you chatgpt', '!do you love me', '!good night', '!bye', '!what is your name', '!sing a song', '!help me with my homework']
I['none']['es'] += ['!recomiéndame ' + x for x in _THINGS_ES] + ['!sugiéreme ' + x for x in _THINGS_ES[:6]] + ['!háblame de ' + x for x in _TOPICS_ES] \
    + ['!qué opinas de ' + x for x in _TOPICS_ES[:6]] + ['!me gusta ' + x for x in _TOPICS_ES[:6]] + ['!cómprame ' + x for x in _THINGS_ES[:6]] \
    + ['!cómo estás', '!eres chatgpt', '!me quieres', '!buenas noches', '!chao', '!cómo te llamas', '!cántame una canción', '!ayúdame con mi tarea']
I['cost_total']['en'] += ['how much will it set me back', 'what will this set me back', 'how much are we talking', 'ballpark cost']
I['cost_total']['es'] += ['cuánto me sale todo', 'de cuánto estamos hablando', 'más o menos cuánto cuesta', 'cuánto toca invertir']
