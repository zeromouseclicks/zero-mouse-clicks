"""What people ask the move-in assistant of New CAD, and how they say it. Each key is one answer of movein-say.js.
{p} a piece, {s} a size, {r} a room, {b} the building. (a|b) picks one. A leading ! means: no greeting or courtesy around it."""
FORMATS = ['none']
P = {
    'en': ['sofa', 'couch', 'sectional', 'sofa bed', 'loveseat', 'fridge', 'refrigerator', 'freezer', 'bed', 'queen bed', 'king bed', 'king size mattress', 'mattress', 'single bed', 'wardrobe',
           'closet', 'washer', 'washing machine', 'dryer', 'dishwasher', 'stove', 'oven', 'desk', 'dining table', 'table', 'coffee table', 'bookcase', 'bookshelf', 'piano', 'dresser', 'chest of drawers',
           'armchair', 'recliner', 'chair', 'tv', 'tv unit', 'treadmill', 'bike', 'mirror', 'nightstand', 'crib', 'box'],
    'es': ['sofa', 'sofá', 'sofá cama', 'sofa en L', 'nevera', 'refrigerador', 'nevecón', 'congelador', 'cama', 'cama doble', 'cama queen', 'cama king', 'colchón', 'cama sencilla', 'armario', 'clóset',
           'ropero', 'lavadora', 'secadora', 'lavavajillas', 'estufa', 'horno', 'escritorio', 'mesa de comedor', 'comedor', 'mesa', 'mesa de centro', 'biblioteca', 'estantería', 'piano', 'cómoda',
           'cajonera', 'sillón', 'poltrona', 'silla', 'televisor', 'mueble del tv', 'caminadora', 'bicicleta', 'espejo', 'mesa de noche', 'cuna', 'caja'],
}
S = {
    'en': ['220 x 90 x 85', '84 x 36 x 34 in', '80 cm', '32 inches', '7 feet', "7'6\"", '2.4 m', '240', '160x200', '36 inch', '200 by 90', '30 inches wide', '70 inches tall', '95 cm deep', '150 x 60'],
    'es': ['220 x 90 x 85', '80', '80 cm', '2,40', '2.40 m', '240', '160x200', '200 por 90', '70 de ancho', '180 de alto', '95 de fondo', '3 puestos', '2 metros', '60 x 60 x 85', '150 por 60 por 210'],
}
RM = {
    'en': ['bedroom', 'bedroom 2', 'the main bedroom', 'the living room', 'the kitchen', 'the bathroom', 'my room', 'bedroom 1', 'the study', 'the second bedroom'],
    'es': ['la alcoba', 'la alcoba 2', 'el cuarto principal', 'la sala', 'la cocina', 'el baño', 'mi cuarto', 'la habitación 1', 'el estudio', 'el segundo cuarto', 'el dormitorio'],
}
BL = {
    'en': ['the elevator', 'the lift', 'the stairs', 'the staircase', 'the hallway', 'the hall of the building', 'the service elevator'],
    'es': ['el ascensor', 'la escalera', 'las escaleras', 'el pasillo', 'el corredor del edificio', 'el elevador', 'el ascensor de carga'],
}
PRE = {
    'en': ['', '', '', '', '', '', 'hi, ', 'hey ', 'hello, ', 'please ', 'one question: ', 'quick question, ', 'so ', 'ok, ', 'i am moving next week, ', "i'm moving, ", 'and '],
    'es': ['', '', '', '', '', '', 'hola, ', 'oye ', 'buenas, ', 'por favor ', 'una pregunta: ', 'una duda, ', 'bueno, ', 'me mudo la otra semana, ', 'me estoy mudando, ', 'y ', 'disculpa, ', 'qué pena, '],
}
POST = {
    'en': ['', '', '', '', '', '?', '?', ' please', ' thanks', '?', ', please?'],
    'es': ['', '', '', '', '', '?', '?', ' por favor', ' gracias', '?', ', por favor?'],
}
I = {
    'how_in': {
        'en': ['how do i turn my {p} (to get it in|so it fits|through the door|)', 'how (do|can|should) i (get|bring|move|carry|take) (the|my) {p} (in|inside|into the apartment|through the door|in the house|up to {r})',
               'how (should|do|can) (i|we) (rotate|tilt|pivot|flip|angle|turn) (the|my) {p}', '(which|what) way (do i|should i) turn (the|my) {p}', 'steps to (get|bring|move) (the|my) {p} in', 'what is the best way to (get|bring|move) (the|my) {p} (in|inside)',
               'do i carry the {p} (upright|on its side|on its end|standing up|lying down)', 'how to move a {p} (in|through a narrow door|around the corner)', 'show me the steps for the {p}', 'explain how the {p} goes in', 'how does the {p} (get in|go in|go through the door)',
               'what is the trick to get the {p} in', 'should i tilt the {p}', 'can you guide me to bring the {p} in', 'how do i get it in', 'how do i turn it', 'how do we do it', 'on which side does the {p} go through the door', '{p} how do i get it in',
               'how do i get the {p} around the corner', 'instructions to bring in the {p}', 'my {p} is {s}, how do i turn it', 'how do i bring in a {p} of {s}'],
        'es': ['c[oó]mo (giro|volteo|roto|inclino|muevo|acomodo) (mi|el|la) {p} (para que entre|para que quepa|para que pase|para que entre al apartamento|en la puerta|)', 'c[oó]mo (entro|meto|paso|subo|llevo) (mi|el|la) {p} (al apartamento|a la casa|por la puerta|a {r}|)',
               'c[oó]mo hago para (meter|entrar|pasar|girar|voltear) (mi|el|la) {p}', 'hacia d[oó]nde giro (el|la|mi) {p}', 'pasos para (meter|entrar|pasar) (el|la|mi) {p}', 'cu[aá]l es la mejor (forma|manera) de (meter|entrar|pasar) (el|la|mi) {p}',
               '(el|la) {p} la llevo (parada|acostada|de lado|de pie)', '(el|la) {p} entra (de lado|parado|acostado|de punta)', 'c[oó]mo se (mete|entra|gira|pasa) (el|la|un|una) {p}', 'c[oó]mo (debo|tengo que|puedo|deber[ií]a) (girar|meter|entrar|voltear|pasar|inclinar) (el|la|mi) {p}',
               'mu[eé]strame los pasos para (el|la) {p}', 'expl[ií]came c[oó]mo entra (el|la) {p}', 'cu[aá]l es el truco para meter (el|la) {p}', 'hay que inclinar (el|la) {p}', 'me ayudas a meter (el|la|mi) {p}', 'c[oó]mo lo entro', 'c[oó]mo la meto', 'c[oó]mo lo giro', 'y c[oó]mo se hace',
               'de qu[eé] lado paso (el|la) {p} por la puerta', '(el|la) {p} c[oó]mo lo entro', 'c[oó]mo doy la vuelta con (el|la) {p}', 'instrucciones para entrar (el|la) {p}', 'mi {p} mide {s}, c[oó]mo lo giro', 'c[oó]mo meto un {p} de {s}', 'para qu[eé] lado volteo (el|la) {p}'],
    },
    'fits': {
        'en': ['(does|will|would|can) (my|the|a) {p} (fit|get in|go in|go through|go through the door|pass|fit in {r})', '(will|does) a {p} of {s} fit', 'does a {s} {p} fit', 'my {p} is {s}', '{p} {s}', 'i have a {p} of {s}, (does it fit|will it get in|)', 'is (my|the|a) {p} too (big|wide|tall|large|long)',
               '(can|could) i (have|put|buy|get) a {p} of {s}', 'can i put a {p} in {r}', 'i want to buy a {p} (of {s}|), (does|will) it fit', 'i want to buy a {s} {p}', 'check a {p} of {s}', 'does it fit', 'will it go through the door', 'would a {p} fit in {r}', 'and a {p} of {s}', 'and if it is {s}', 'what if it is {s}',
               'what about a {p}', 'and the {p}', 'try a {p} of {s}', 'the {p} measures {s}', 'does the {p} fit through (the front door|the door|{b})', 'is there room for a {p}', 'add a {p} of {s}', 'does {s} fit', 'the {p} is {s}, does it get in'],
        'es': ['(cabe|entra|pasa|quepa) (mi|el|la|un|una) {p}', '(mi|el|la) {p} (cabe|entra|pasa|s[ií] cabe|s[ií] entra) (en {r}|por la puerta|al apartamento|)', 'cabe (un|una) {p} de {s}', 'mi {p} mide {s}', '{p} {s}', '{p} de {s}', 'tengo (un|una) {p} de {s}, (cabe|entra|ser[aá] que cabe|)',
               '(el|la|mi) {p} es (muy|demasiado) (grande|ancho|alta|largo)', '(puedo|podr[ií]a) (poner|tener|comprar|meter) (un|una) {p} de {s}', 'puedo poner (un|una) {p} en {r}', 'quiero comprar (un|una) {p} (de {s}|), (cabe|me cabe|entra)', 'quiero comprar (un|una) {p} de {s}', 'revisa (un|una) {p} de {s}',
               'cabe', 's[ií] entra', 'pasa por la puerta', 'cabr[ií]a (un|una) {p} en {r}', 'y (un|una) {p} de {s}', 'y si mide {s}', 'y si es de {s}', 'qu[eé] tal (un|una) {p}', 'y (el|la) {p}', 'prueba con (un|una) {p} de {s}', '(el|la) {p} mide {s}', 'ser[aá] que (cabe|entra|pasa) (el|la|mi) {p}',
               'hay espacio para (un|una) {p}', 'agrega (un|una) {p} de {s}', 'me sirve (un|una) {p} de {s}', 'me cabe (un|una) {p} de {s}', 'cabe algo de {s}', 'alcanza a entrar (el|la|mi) {p}', '(el|la) {p} pasa por la puerta (de {r}|de entrada|)'],
    },
    'max_size': {
        'en': ['what is the (biggest|largest|longest|widest|tallest|maximum) {p} (that fits|that gets in|i can get in|i can have|i can buy|)', 'how (big|long|wide|large|tall) can (the|my|a) {p} be', 'how (big|long|wide|large) (of |)a {p} (fits|can i buy|can i get in|can i have)', 'max(imum|) (size|length|width) (for|of) (a|the) {p}',
               'up to what size {p} (fits|gets in)', 'what size {p} (should i buy|can i buy|fits|do i need|would fit)', 'the largest {p} that goes in', 'what is the biggest one that fits', 'what is the limit for the {p}', 'which {p} size fits', 'what is the largest that gets in', 'how long can it be'],
        'es': ['cu[aá]l es (el|la) {p} m[aá]s (grande|larga|largo|ancha|alto) que (cabe|entra|puedo meter|puedo comprar|pasa)', 'qu[eé] tan (grande|largo|ancha|alto) puede ser (el|la|mi|un) {p}', 'de qu[eé] tama[nñ]o (puede ser|compro|puedo comprar|cabe) (el|la|un|una) {p}', 'tama[nñ]o m[aá]ximo (de|del|para el|para la) {p}',
               'hasta qu[eé] (tama[nñ]o|medida) de {p} (cabe|entra)', 'hasta cu[aá]nto puede medir (el|la|mi) {p}', 'qu[eé] (medida|tama[nñ]o) de {p} (me sirve|cabe|compro|entra|deber[ií]a comprar)', '(el|la) {p} m[aá]s grande que entra', 'cu[aá]l es el m[aá]s grande que (cabe|entra)', 'cu[aá]l es el l[ií]mite para (el|la) {p}',
               'cu[aá]nto puede medir (como m[aá]ximo|m[aá]ximo|) (un|una|el|la) {p}', 'de cu[aá]ntos puestos puede ser (el|la) {p}', 'medida m[aá]xima de {p}', 'cu[aá]nto m[aá]ximo puede medir'],
    },
    'why_not': {
        'en': ["why (doesn't|does not|won't|can't|wont|doesnt) (the|my) {p} (fit|get in|go in|pass|go through)", 'why (not|is that|does it say no)', 'where does (the|my) {p} get stuck', 'where does it get stuck', 'what stops the {p}', 'what is the problem with the {p}', 'by how much does the {p} not fit',
               'how much is the {p} over', 'why is the {p} (red|marked red|a problem)', 'why can i not get the {p} in', "why doesn't it fit", 'what is blocking the {p}', 'how many cm too big is the {p}', 'where does the {p} hit', 'the {p} does not fit, why'],
        'es': ['por ?qu[eé] no (cabe|entra|pasa) (el|la|mi|) {p}', '(el|la) {p} por ?qu[eé] no (cabe|entra|pasa)', 'por ?qu[eé] no (entra|cabe|pasa)', 'd[oó]nde se (atasca|atora|traba|queda) (el|la|mi) {p}', 'd[oó]nde se (atasca|atora|traba)', 'qu[eé] problema tiene (el|la) {p}', 'cu[aá]l es el problema con (el|la) {p}',
               'por cu[aá]nto no (cabe|entra) (el|la) {p}', 'cu[aá]nto le sobra (al|a la) {p}', 'por ?qu[eé] (el|la) {p} sale en rojo', 'qu[eé] no deja pasar (el|la) {p}', 'por ?qu[eé] no puedo meter (el|la) {p}', 'contra qu[eé] choca (el|la) {p}', '(el|la) {p} no cabe, por ?qu[eé]', 'cu[aá]ntos cent[ií]metros le sobran (al|a la) {p}'],
    },
    'where': {
        'en': ['where does (the|my) {p} go', 'where (should|do|can) i put (the|my|a) {p}', 'where would the {p} (go|be|stand)', 'which room (does the {p} go in|is best for the {p})', 'where is the {p} (placed|going|)', 'best place for (the|my) {p}', 'where do i place it', 'on which wall does the {p} go', 'where does it go', 'where did you put the {p}', 'is there space in front of the {p} (to use it|to open it)'],
        'es': ['d[oó]nde (va|queda|pongo|ubico|coloco|quedar[ií]a|puedo poner) (el|la|mi|un|una) {p}', 'en qu[eé] (cuarto|parte|lugar|pared|espacio) (va|queda|pongo) (el|la) {p}', 'cu[aá]l es el mejor (lugar|sitio) para (el|la|mi) {p}', '(el|la) {p} d[oó]nde (va|queda|lo pongo)', 'd[oó]nde lo pongo', 'd[oó]nde queda', 'contra qu[eé] pared va (el|la) {p}',
               'd[oó]nde pusiste (el|la) {p}', 'queda espacio al frente (del|de la) {p}', 'se puede abrir (el|la) {p} donde queda'],
    },
    'other_spot': {
        'en': ['(put|place|move|try) the {p} (somewhere else|in another spot|in another place|on another wall|elsewhere)', 'another (spot|place|position|wall) for the {p}', 'can the {p} go (somewhere else|in another place)', "i don't like it there", 'try another spot', 'different place for the {p}', 'change the {p} to another place', 'move it to another wall', 'i do not want the {p} there', 'other options to place the {p}'],
        'es': ['(pon|ponga|mueve|coloca|prueba|cambia) (el|la) {p} (en otro lugar|en otra parte|en otro lado|en otra pared|de lugar|de sitio)', 'otro (lugar|sitio|lado) para (el|la) {p}', 'puede ir (el|la) {p} en otro (lugar|lado)', 'no me gusta ah[ií]', 'prueba en otro lugar', 'no quiero (el|la) {p} ah[ií]', 'mu[eé]vel[oa] a otra pared',
               'otras opciones para ubicar (el|la) {p}', 'c[aá]mbial[oa] de (lugar|sitio)', 'ponl[oa] en otra parte'],
    },
    'take_apart': {
        'en': ['(do i|should i|do we) (need to|have to) (take apart|disassemble|dismantle) (the|my) {p}', 'what do i (have|need) to take apart', '(do i|should i) (take|remove) the legs off (the|my) {p}', 'do i need to remove the (door|legs|doors)', 'does the {p} have to be disassembled', 'which pieces (come apart|need to be taken apart|do i dismantle)', 'what needs to be disassembled', 'does it fit without the legs',
               'does the {p} go in whole', 'can i take the {p} in one piece', 'should i take the door off its hinges', 'what if i take the legs off', 'do i need tools to take things apart'],
        'es': ['(tengo que|hay que|debo|toca|necesito) (desarmar|desmontar) (el|la|mi) {p}', 'qu[eé] (tengo que|hay que|debo|toca) (desarmar|desmontar)', '(le quito|hay que quitarle|debo quitarle) las patas (al|a la) {p}', 'hay que quitar la puerta', 'toca quitar las puertas', '(el|la) {p} (se desarma|entra enter[oa]|entra armad[oa]|pasa sin desarmar)', 'qu[eé] muebles (se desarman|toca desarmar|desarmo)',
               'cabe sin las patas', 'puedo entrar (el|la) {p} sin desarmar', 'saco la puerta de las bisagras', 'y si le quito las patas', 'qu[eé] desarmo', 'necesito desmontar algo'],
    },
    'measure': {
        'en': ['what (do i|should i|must i) measure (first|before moving|before buying|before i buy a {p}|)', 'how do i measure (my|the|a) (door|{p}|elevator|stairs|apartment)', 'which measurements do (i|you) need', 'what sizes do i need (to know|to take|)', 'what measurements should i take', 'what do i need to know before (buying a {p}|moving)', 'how to measure a doorway', 'what should i check before moving day',
               'i am going to visit the apartment, what do i measure', 'measuring tips', 'give me a list of what to measure', 'how accurate are the measurements'],
        'es': ['qu[eé] (mido|debo medir|tengo que medir|hay que medir|toca medir) (antes|antes de comprar|antes de mudarme|antes de comprar (un|una) {p}|primero|)', 'c[oó]mo (mido|se mide|debo medir) (la puerta|el ascensor|la escalera|mi {p}|un {p}|el apartamento)', 'qu[eé] medidas (necesito|necesitas|tomo|debo tomar|hay que tomar)', 'qu[eé] medidas me hacen falta',
               'qu[eé] debo saber antes de (comprar (un|una) {p}|mudarme)', 'qu[eé] reviso antes de la mudanza', 'voy a visitar el apartamento, qu[eé] mido', 'consejos para medir', 'dame una lista de lo que hay que medir', 'qu[eé] tan exactas son las medidas', 'lista de medidas'],
    },
    'way_up': {
        'en': ['does (the|my) {p} (fit in|go in|go up|go up in) {b}', 'does everything (fit in|go up in) {b}', '{b} (is|are) {s} (wide|)', 'will the {p} make it up the stairs', 'can i use {b}', 'does it fit in {b}', 'do i take the {p} up {b}', 'my building has (no elevator|a small elevator|narrow stairs)', 'how do i add {b}', '{b} is narrow', 'what goes up the stairs', 'which things do not fit in {b}', 'where do i enter the size of {b}', 'i live on the 5th floor without elevator', 'can the {p} go around the turn of the stairs'],
        'es': ['(cabe|entra|sube) (el|la|mi) {p} (en|por) {b}', '(cabe|sube) todo (en|por) {b}', '{b} mide {s}', '{b} (es|tiene) {s} de ancho', '(el|la) {p} sube por la escalera', 'puedo usar {b}', 'cabe en {b}', 'subo (el|la) {p} por {b}', 'mi edificio (no tiene ascensor|tiene un ascensor peque[nñ]o|tiene escaleras angostas)', 'c[oó]mo agrego {b}', '{b} es (angosto|estrecha|peque[nñ]o)',
               'qu[eé] sube por la escalera', 'qu[eé] cosas no caben en {b}', 'd[oó]nde pongo las medidas (del ascensor|de la escalera|del pasillo)', 'vivo en un quinto piso sin ascensor', '(el|la) {p} da la vuelta en la escalera', 'por d[oó]nde subo (el|la) {p}'],
    },
    'door_size': {
        'en': ['how (wide|tall|big) is the (front door|door|entrance|door to {r}|bedroom door|bathroom door)', 'what is the (width|size|height) of the (front door|door|doors|door to {r})', 'how (wide|big) are the doors', 'door (sizes|widths|width|size)', 'size of the front door', 'what are the door measurements', 'which is the narrowest door', 'how much clear space does the door leave', 'what is the smallest door'],
        'es': ['cu[aá]nto (mide|miden|tiene de ancho) (la puerta|las puertas|la puerta de entrada|la puerta principal|la puerta de {r}|la puerta del ba[nñ]o)', 'qu[eé] (ancho|medida|alto) (tiene|tienen) (la puerta|las puertas|la puerta de entrada|la puerta de {r})', 'medidas de las puertas', 'ancho de la puerta (de entrada|)', 'cu[aá]l es la puerta m[aá]s (angosta|estrecha|peque[nñ]a)',
               'de cu[aá]nto es la puerta (de entrada|)', 'cu[aá]nto espacio libre deja la puerta', 'qu[eé] tan ancha es la puerta'],
    },
    'room_size': {
        'en': ['how (big|large) is ({r}|the apartment|each room)', 'what is the (size|area) of ({r}|the apartment)', 'how many (square meters|square feet|sq ft) is ({r}|the apartment)', 'room (sizes|dimensions)', 'dimensions of {r}', 'what are the measurements of {r}', 'how (wide|long) is {r}', 'size of the rooms', 'area of {r}'],
        'es': ['cu[aá]nto mide ({r}|el apartamento|cada cuarto)', 'qu[eé] (tama[nñ]o|[aá]rea|medidas) tiene ({r}|el apartamento)', 'cu[aá]ntos metros (cuadrados |)(tiene|mide|son) ({r}|el apartamento)', 'medidas de ({r}|los cuartos|los espacios)', 'qu[eé] tan grande es ({r}|el apartamento)', '[aá]rea de {r}', 'de cu[aá]nto es {r}', 'dimensiones de {r}', 'tama[nñ]o de los cuartos'],
    },
    'order': {
        'en': ['in (what|which) order (do i|should i|do we) (bring|move|carry) (things|everything|the furniture) in', 'what goes in first', 'what do i (bring|move) in first', 'which piece goes first', 'what should i load last', 'order to bring everything in', 'do i bring the {p} or the {p} first', 'does the {p} go in (first|before the {p}|last)', 'plan the moving order', 'what goes last', 'sequence of the move'],
        'es': ['en qu[eé] orden (entro|meto|subo|muevo|entran) (las cosas|todo|los muebles|)', 'qu[eé] (entro|meto|subo|va|entra) primero', 'cu[aá]l (mueble|cosa) (va|entra) primero', 'qu[eé] dejo de [uú]ltimo', 'orden para (entrar|meter) todo', 'meto primero (el|la) {p} o (el|la) {p}', '(el|la) {p} va (primero|antes que (el|la) {p}|de [uú]ltimo)', 'cu[aá]l es el orden de la mudanza', 'qu[eé] cargo de [uú]ltimo en el cami[oó]n', 'secuencia de la mudanza'],
    },
    'summary': {
        'en': ['does everything (fit|get in)', 'will all my (things|furniture|stuff) (fit|get in)', 'what (does not|doesn\'t|won\'t) (fit|get in)', 'which things (do not|don\'t) (fit|get in)', 'give me a summary', 'summary of the move', 'what fits and what does not', 'how many things get in', 'does it all go in', 'what gets in', 'result of the move', 'check all my things', 'what problems (are there|do i have)'],
        'es': ['(cabe|entra) todo', '(caben|entran) todas (mis|las) cosas', '(caben|entran) todos (mis|los) muebles', 'qu[eé] no (cabe|entra)', 'qu[eé] cosas no (caben|entran)', 'dame un resumen', 'resumen de la mudanza', 'qu[eé] cabe y qu[eé] no', 'cu[aá]ntas cosas entran', 'ser[aá] que entra todo', 'qu[eé] s[ií] entra', 'revisa todas mis cosas', 'qu[eé] problemas hay', 'todo cabe', 'me cabe todo'],
    },
    'made': {
        'en': ['(make|build|design) (a|the|my) {p} to (measure|size)', 'custom {p}', 'can you design a {p} that fits', 'i want a {p} made to measure', 'cut list for the {p}', 'plans to build a {p}', 'can a carpenter make a {p} that gets in', 'make it to measure', 'design one that fits', 'panels to build the {p} inside'],
        'es': ['(haz|hazme|dise[nñ]a|dise[nñ]ame|hacer) (un|una|el|la) {p} a (la |)medida', '{p} a (la |)medida', 'puedes dise[nñ]ar (un|una) {p} que (quepa|entre)', 'quiero (un|una) {p} a la medida', 'lista de cortes (del|de la|para el) {p}', 'planos para (hacer|construir) (un|una) {p}', 'un carpintero me puede hacer (un|una) {p} que entre', 'hacerlo a la medida', 'dise[nñ]a uno que quepa', 'mandar a hacer (un|una) {p}'],
    },
    'play': {
        'en': ['(show|play) (me |)(the|my) {p} (again|in 3d|going in|)', 'show me (the video|the animation|in 3d)', 'play it again', 'replay the {p}', 'i want to see how the {p} gets in in 3d', 'show it again', 'see it in 3d', 'animate the {p}', 'let me see the {p} move'],
        'es': ['(muestra|mu[eé]strame|reproduce|repite) (el|la) {p} (otra vez|en 3d|entrando|)', 'mu[eé]strame (el video|la animaci[oó]n|en 3d)', 'rep[ií]tel[oa]', 'quiero ver (el|la) {p} en 3d', 'ver la animaci[oó]n (del|de la) {p}', 'mu[eé]stralo otra vez', 'verlo en 3d', 'ponlo otra vez', 'd[eé]jame ver c[oó]mo se mueve (el|la) {p} en el 3d'],
    },
    'own_plan': {
        'en': ['how do i use my own (plan|apartment|brochure|floor plan)', 'i want to (use|upload|add) my (apartment|plan|floor plan|brochure)', 'is this my apartment', 'whose apartment is this', 'how do i upload my (plan|floor plan|brochure)', 'can i check it in my (apartment|house|home)', 'this is not my apartment', 'change the plan', 'load my floor plan', 'where do i put the picture of my plan', 'can i use a photo of the plan'],
        'es': ['c[oó]mo (uso|subo|cargo|pongo) mi (propio |)(plano|apartamento|folleto|casa)', 'quiero (usar|subir|poner) mi (plano|apartamento|folleto)', 'este es mi apartamento', 'de qui[eé]n es este apartamento', 'puedo revisarlo en mi (apartamento|casa)', 'este no es mi apartamento', 'cambiar el plano', 'carga mi plano', 'd[oó]nde pongo la imagen de mi plano', 'puedo usar una foto del plano', 'subir el folleto'],
    },
    'remove': {
        'en': ['(remove|delete|take out|take off|drop) the {p} (from the list|)', "i (don't|do not|won't) (have|bring|need) the {p} (anymore|)", 'i sold the {p}', 'without the {p}', 'forget the {p}', 'the {p} is not coming', 'erase the {p}', 'remove it'],
        'es': ['(quita|quite|elimina|borra|saca) (el|la) {p} (de la lista|)', '(ya |)no (tengo|llevo|voy a llevar|quiero llevar) (el|la) {p}', 'vend[ií] (el|la) {p}', 'sin (el|la) {p}', 'olvida (el|la) {p}', '(el|la) {p} no va', 'b[oó]rral[oa]', 'qu[ií]tal[oa] de la lista'],
    },
    'help': {
        'en': ['!help', '!hi', '!hello', '!hey there', 'what can you do', 'what can i ask', 'how does this work', 'who are you', 'how can you help me', 'what is this for', 'i need help with my move', 'help me with the move', 'what do you do', '!good morning', 'examples of questions'],
        'es': ['!ayuda', '!hola', '!buenas', '!buenos d[ií]as', 'qu[eé] puedes hacer', 'qu[eé] te puedo preguntar', 'c[oó]mo funciona (esto|)', 'qui[eé]n eres', 'c[oó]mo me puedes ayudar', 'para qu[eé] sirve esto', 'necesito ayuda con mi mudanza', 'ay[uú]dame con la mudanza', 'qu[eé] haces', 'ejemplos de preguntas'],
    },
    'none': {
        'en': ['what is the weather today', 'tell me a joke', 'who won the game', 'how much does the apartment cost', 'what is the rent', 'write me an email', 'what is the capital of france', 'i love you', 'recommend a movie', 'how much does a moving company charge', 'what time is it', 'can you hire movers for me', 'translate this', 'what color should i paint the wall', 'is the neighborhood safe',
               'how much is a new {p}', 'where can i buy a {p}', 'what brand of {p} is good', 'sell my {p}', 'how do i clean my {p}', 'fix my {p}', 'my {p} is broken', 'call the landlord', 'are pets allowed', 'write a poem', 'what is 2 plus 2', '!thanks', '!thank you', '!ok', '!yes', '!no', '!great', 'budget of the building', 'how much electricity does a {p} use'],
        'es': ['qu[eé] clima hace hoy', 'cu[eé]ntame un chiste', 'qui[eé]n gan[oó] el partido', 'cu[aá]nto cuesta el apartamento', 'cu[aá]nto es el arriendo', 'escr[ií]beme un correo', 'cu[aá]l es la capital de francia', 'te quiero', 'recomi[eé]ndame una pel[ií]cula', 'cu[aá]nto cobra una empresa de mudanzas', 'qu[eé] hora es', 'cons[ií]gueme un cami[oó]n de trasteo', 'traduce esto', 'de qu[eé] color pinto la pared',
               'el barrio es seguro', 'cu[aá]nto vale (un|una) {p} (nuevo|nueva)', 'd[oó]nde compro (un|una) {p}', 'qu[eé] marca de {p} es buena', 'vende mi {p}', 'c[oó]mo limpio (el|la|mi) {p}', 'arregla mi {p}', 'se da[nñ][oó] (el|la) {p}', 'llama al administrador', 'se permiten mascotas', 'escribe un poema', 'cu[aá]nto es 2 m[aá]s 2', '!gracias', '!muchas gracias', '!ok', '!s[ií]', '!no', '!listo', 'presupuesto del edificio', 'cu[aá]nta luz gasta (el|la|una) {p}'],
    },
}
# second round: families of phrasing the first held-out set showed were missing (heldout.tsv is a development set since then)
MORE = {
    'how_in': {
        'en': ['(guide|talk|take|walk) (me|us) through (moving|bringing|carrying|getting) the {p} (in|inside|upstairs|to {r})', '(tell|show) me how to (get|bring|move|fit|squeeze|maneuver) (the|my) {p} (in|inside|through)', "the {p} (won't|will not) go (straight|flat), how do (i|we) (turn|angle|twist|tilt) it", 'step by step (for|to bring in) the {p}', '(movers|we|two people) (are|is) bringing the {p}, how (do|should) (we|they) carry it', 'at what angle does the {p} go in'],
        'es': ['(dime|expl[ií]came|ens[eé][nñ]ame|gu[ií]ame) (paso a paso |)c[oó]mo (meter|entrar|pasar|subir|girar|acomodar) (el|la|mi) {p}', 'c[oó]mo (le hago|hacemos|hago) para que (el|la|mi) {p} (pase|entre|quepa)', '(el|la) {p} se (entra|mete|lleva|pasa) (parad[oa]|acostad[oa]|de lado|de pie|derech[oa])', 'de qu[eé] (forma|manera|modo) (paso|entro|meto|giro) (el|la) {p} (por la puerta|a {r}|)', 'la puerta es (angosta|estrecha), c[oó]mo (paso|volteo|giro|meto) (el|la) {p}', 'en qu[eé] [aá]ngulo entra (el|la) {p}'],
    },
    'fits': {
        'en': ["i('m| am) (thinking of|looking at|considering|eyeing) a {s} {p}, (ok|good|fine|will it work) (here|for this place|for {r}|)", '(would|will|could) a {s} {p} (make it|work|go in|get past the door)', 'is a {p} of {s} (ok|too much|too big)', '{p} in {r}', 'any chance the {p} fits', 'is there a way a {p} fits in {r}'],
        'es': ['(estoy pensando en|voy a|pienso|me gustar[ií]a) comprar (un|una) {p} de {s}, (me cabe|cabe|entra|pasa|sirve)', 'ser[aá] que (un|una) {p} de {s} (pasa|cabe|entra)', '(el|la) {p} me (entra|cabe) (en {r}|)', '(un|una) {p} (cabr[ií]a|entrar[ií]a|pasar[ií]a) (en {r}|por la puerta|)', 'vi (un|una) {p} de {s}, (me sirve|cabe)'],
    },
    'max_size': {
        'en': ["(what is|what's|tell me) the (widest|longest|biggest|tallest|largest|deepest) {p} (i|we) (could|can) (buy|get|fit|bring in|order)", '(biggest|largest|longest|widest) {p} (possible|allowed|i can fit|for this place|for this door)', 'how (long|wide|big) a {p} (can|could) i (buy|get|get away with|fit)', '(maximum|max|largest possible) {p} (size|length|width|) (here|for this apartment|for {r}|)', 'the {p} can be up to how (long|wide|big)'],
        'es': ['(el|la) {p} m[aá]s (grande|ancha|larga|alto|largo) (posible|que puedo comprar|que me cabe)', 'hasta (cu[aá]ntos cent[ií]metros|qu[eé] largo|qu[eé] ancho) puedo comprar (el|la|un|una) {p}', 'cu[aá]l ser[ií]a el (largo|ancho|alto|tama[nñ]o) m[aá]ximo de (un|una) {p}', 'qu[eé] {p} me recomiendas por tama[nñ]o'],
    },
    'why_not': {
        'en': ['how (far|much|close) (off |over |)is the {p} (from fitting|from getting in|to fitting)', 'why is there (an x|a red x|a red mark) on the {p}', "what('s| is) (wrong|the matter|the issue|up) with the {p}", 'what (part|side) of the {p} (hits|gets stuck|does not pass)', 'at what point does the {p} (stop|get stuck|jam)', 'what is the reason the {p} stays out', 'how (many|much) (inches|cm) (is it|is the {p}) over'],
        'es': ['en qu[eé] (parte|punto|momento|puerta) se (queda pegad[oa]|atasca|traba|atora|frena) (el|la) {p}', 'por ?qu[eé] (me |)(dice|sale|muestra|aparece) que (el|la) {p} no (entra|cabe|pasa)', 'expl[ií]came (por ?qu[eé]|qu[eé] pasa con) (el|la) {p}', '(el|la) {p} (sale|aparece|tiene) (con |)una equis', 'qu[eé] (parte|lado) (del|de la) {p} (choca|pega|no pasa)', 'cu[aá]nto le falta (al|a la) {p} para (entrar|caber|pasar)', 'por qu[eé] raz[oó]n se queda afuera (el|la) {p}'],
    },
    'where': {
        'en': ['(which|what) room did the {p} (end up in|go to|land in)', "where('s| is) the {p} (supposed|meant|going) to (go|be|stand)", 'where (did|will) the {p} (end up|be)', 'whereabouts in {r} does the {p} go', 'on which side of {r} is the {p}'],
        'es': ['en qu[eé] (lado|parte|rinc[oó]n|esquina) de {r} (queda|va|est[aá]|pongo) (el|la) {p}', 'd[oó]nde me conviene (poner|ubicar|dejar) (el|la|mi) {p}', 'en qu[eé] cuarto (qued[oó]|pongo|va) (el|la) {p}', 'd[oó]nde (termina|qued[oó]) (el|la) {p}'],
    },
    'other_spot': {
        'en': ['(can we|could you|let us) (try|see|put|move) the {p} (on the opposite wall|on the other side|in a different spot|at another place|in another position)', 'i would (rather|prefer to) have the {p} (somewhere else|on the other wall)', 'shift the {p} to the other (side|wall|corner)'],
        'es': ['(no, |)mejor (pon|deja|mueve) (el|la) {p} (contra la otra pared|en el otro lado|en otra esquina)', '(busca|dame|quiero|prefiero) otra (ubicaci[oó]n|posici[oó]n|esquina) para (el|la) {p}', '(me gustar[ií]a|quiero) ver (el|la) {p} en otr[oa] (posici[oó]n|lugar|lado|pared)', 'pasa (el|la) {p} (al otro lado|a la otra pared)'],
    },
    'take_apart': {
        'en': ['what (has|needs) to (be unscrewed|be dismantled|be taken apart|come off) (before the move|for the move|)', '(do|should) the ({p}|table|desk|sofa) legs (need to come off|come off|have to be removed)', '(can|does) the {p} (go|come|get) in (assembled|fully assembled|as it is|built)', 'do i need a screwdriver', 'which things should i dismantle beforehand'],
        'es': ['(me |)(toca|tengo que|debo) (desbaratar|desarmar|desatornillar) (el|la|mi|algo de la) {p}', '(el|la) {p} (entra|pasa|cabe) (sin quitarle nada|tal como est[aá]|armad[oa]|complet[oa])', 'hay que (sacar|quitar|bajar) la puerta (del marco|de las bisagras|)', 'qu[eé] (toca|debo|hay que) desatornillar (antes|)', 'necesito (destornillador|herramientas)'],
    },
    'measure': {
        'en': ['what (should|do) i (take|bring|use) a tape measure (for|to)', '(which|what) (dimensions|measurements|numbers) (matter|are important|count) (before i order a {p}|)', 'how (do|should) i measure a (door|doorway|stairwell|{p}) (properly|correctly|)', 'what should i write down when i visit the (apartment|place)', 'with a tape measure, what do i check'],
        'es': ['(con (la |una |)cinta( m[eé]trica|)|con el metro|con el fl[eé]xometro),? qu[eé] (mido|reviso|tomo|debo medir)', 'qu[eé] (datos|medidas|n[uú]meros) (debo|tengo que|conviene) (tomar|anotar|llevar) (cuando visite el apartamento|a la tienda|)', 'antes de ir a la tienda,? qu[eé] (mido|reviso|anoto)', 'cu[aá]les medidas (importan|son importantes)'],
    },
    'way_up': {
        'en': ['the (stairwell|staircase|stairs|hallway|corridor|elevator|lift|landing) (is|are|measures) {s} (wide|)', "there('s| is) no (elevator|lift) (in my building|)", 'will the {p} (fit|go) inside the (elevator|lift)', 'the (stairs|stairwell|hallway) (is|are) (really |very |)(narrow|tight)', '(is|are) the (stairs|elevator|hallway) (ok|big enough|wide enough) for the {p}'],
        'es': ['(la escalera|el pasillo|el corredor|el ascensor) (tiene|es de|mide) {s}', '(pasillo|escalera|escaleras|corredor) de {s}', '(el ascensor|el elevador) es (chiquito|peque[nñ]o|muy angosto), (ah[ií] |)(cabe|entra) (el|la) {p}', 'qu[eé] (cosas |)(toca|hay que|me toca) subir por (la escalera|las escaleras)', 'no hay ascensor'],
    },
    'door_size': {
        'en': ['(front door|bathroom door|bedroom door|entrance|kitchen door) (width|dimensions|size|clearance)', 'how much (clearance|room|space) (does|do) the (front door|doors|bathroom door) (have|leave|give)'],
        'es': ['(dime|dame) (el ancho|las medidas|la medida) de (las puertas|la puerta|la entrada)', 'de qu[eé] ancho (es|son) (la entrada|la puerta|las puertas)', 'cu[aá]nto (tiene|hay en|deja) la puerta (del ba[nñ]o|de entrada|de {r}|)'],
    },
    'room_size': {
        'en': ['(bedroom|living room|kitchen|bathroom|bedroom 2) (dimensions|size|area|measurements)', 'is {r} (big|small|large)', 'how many square (feet|meters) (is|does) {r} (have|)'],
        'es': ['qu[eé] dimensiones tiene {r}', '{r} (es grande|es peque[nñ]a|cu[aá]nto mide|qu[eé] [aá]rea tiene)', 'cu[aá]ntos metros (tiene|mide) {r}'],
    },
    'order': {
        'en': ['what should (the movers|we|i) (carry|bring|take|move) in (first|last)', '(which|what) one (goes|comes) in (first|last)', 'what do (we|i) start with', 'best sequence for the furniture'],
        'es': ['(con|por) (cu[aá]l|qu[eé]) (mueble |cosa |)(empiezo|empezamos|arranco|comienzo)', 'qu[eé] (se debe|debo|conviene) (entrar|meter|subir) (antes|primero|de [uú]ltimo)', '(cu[aá]l|qu[eé]) (va|entra) (antes|primero),? (el|la) {p} o (el|la) {p}', 'cu[aá]l es (el orden correcto|la secuencia|el mejor orden)'],
    },
    'summary': {
        'en': ['(quick |short |)(recap|overview|summary|rundown)( please|)', "(so |)what('s| is) (not going to fit|staying out|left out|the verdict)", 'is (all of it|everything|all my stuff) (going in|ok|fine)', 'how did it go', 'anything that does not fit'],
        'es': ['(entonces |)qu[eé] (se queda|queda|quedan|se quedan) (afuera|por fuera|sin entrar)', '(todo lo que tengo|todo lo m[ií]o|todas mis cosas|todos mis muebles) (entra|cabe|caben|entran)', 'c[oó]mo (qued[oó]|sali[oó]|va) (la revisi[oó]n|todo|la mudanza)', 'entra todo o no', 'hay algo que no (entre|quepa|entra)'],
    },
    'made': {'en': ["i('d| would) like a (custom|made to measure|custom-made|bespoke) {p}", '(could|can) (i|someone) build a {p} that (fits|gets in) (instead|)', 'a {p} in parts that fits'], 'es': ['(necesito|quiero) (un|una) {p} por (partes|m[oó]dulos|piezas)', 'me pueden hacer (un|una) {p} que s[ií] (entre|quepa)', 'dise[nñ]o a la medida para (el|la) {p}']},
    'play': {'en': ['(let me|i want to) (watch|see) the {p} (again|once more|go in again)', '!replay', '(run|play) the animation (of the {p}|again|)'], 'es': ['(quiero|d[eé]jame) (volver a |)ver (el|la) {p} (entrando|otra vez|de nuevo)', '(pon|corre|pasa) la animaci[oó]n (del {p}|de la {p}|otra vez|)', 'otra vez']},
    'own_plan': {'en': ['(can i|how do i) (try|do|run) this with my own (floor plan|plan|apartment)', 'where do i (add|drop|paste|put) my (brochure|plan|floor plan)', 'i have (a different|another) apartment, how do i (add|load) it'], 'es': ['(yo |)tengo (otro|un) apartamento( distinto|),? c[oó]mo lo (pongo|cargo|subo|agrego)', 'c[oó]mo hago esto con (el plano de |)mi (apto|apartamento|casa)', 'esto (sirve|funciona) con mi (plano|apartamento)']},
    'remove': {'en': ["(in the end |)i('m| am) not (taking|bringing) the {p}", 'take the {p} off (the list|)', 'skip the {p}'], 'es': ['(al final |)(ya |)no (me |)(llevo|voy a llevar|traigo) (el|la) {p}', 'saca (el|la) {p} de la lista', '(el|la) {p} (se queda|lo vend[ií]|lo regal[eé])']},
}
for _i, _l in MORE.items():
    for _k, _v in _l.items():
        I[_i][_k] += _v
INTENTS = list(I)
