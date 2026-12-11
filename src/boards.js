// Tableros precargados. Viven aparte para que el script de prerender (SEO) también los pueda leer.
// --- LIBRERÍA DE TABLEROS PRECARGADOS ---
export const PRELOADED_BOARDS = [
  {
    id: "board-historia",
    slug: "historia-de-la-arquitectura",
    topic: "Historia de la arquitectura",
    intro: "Preguntas de trivia sobre arquitectos famosos, obras maestras, estilos y épocas, y arquitectura mexicana. Ideal para repasar Historia de la Arquitectura o Teoría en clase.",
    title: "Historia y Fundamentos",
    description: "Grandes maestros, obras icónicas y estilos arquitectónicos.",
    color: "#ffe600",
    categories: [
      {
        name: "Arquitectos Famosos",
        questions: [
          { id: "c1q1", points: 100, q: "¿Qué arquitecto catalán diseñó la Sagrada Familia?", a: "Antoni Gaudí", answered: false },
          { id: "c1q2", points: 200, q: "¿Quién es el autor de la famosa frase 'Menos es más'?", a: "Ludwig Mies van der Rohe", answered: false },
          { id: "c1q3", points: 300, q: "¿Arquitecto suizo-francés que propuso los 'Cinco puntos de la nueva arquitectura'?", a: "Le Corbusier", answered: false },
          { id: "c1q4", points: 400, q: "¿Primera mujer en la historia en ganar el Premio Pritzker de Arquitectura?", a: "Zaha Hadid", answered: false },
          { id: "c1q5", points: 500, q: "¿Arquitecto renacentista que diseñó la inmensa cúpula de Santa María del Fiore en Florencia?", a: "Filippo Brunelleschi", answered: false },
        ]
      },
      {
        name: "Obras Maestras",
        questions: [
          { id: "c2q1", points: 100, q: "Templo griego dedicado a la diosa Atenea, situado en la Acrópolis de Atenas.", a: "El Partenón", answered: false },
          { id: "c2q2", points: 200, q: "Anfiteatro de la época del Imperio romano, construido en el siglo I en el centro de Roma.", a: "El Coliseo Romano", answered: false },
          { id: "c2q3", points: 300, q: "Casa icónica diseñada por Frank Lloyd Wright, construida parcialmente sobre la caída de un río.", a: "Casa de la Cascada (Fallingwater)", answered: false },
          { id: "c2q4", points: 400, q: "Museo en España mundialmente conocido por su diseño de titanio curvo, obra de Frank Gehry.", a: "Museo Guggenheim Bilbao", answered: false },
          { id: "c2q5", points: 500, q: "Edificio en Sídney, Australia, famoso por su techo en forma de conchas superpuestas, diseñado por Jørn Utzon.", a: "Ópera de Sídney", answered: false },
        ]
      },
      {
        name: "Estilos y Épocas",
        questions: [
          { id: "c3q1", points: 100, q: "Estilo caracterizado por el uso del arco apuntado, la bóveda de crucería y los vitrales.", a: "Gótico", answered: false },
          { id: "c3q2", points: 200, q: "Estilo que revivió los ideales clásicos de simetría y proporción de Grecia y Roma (s. XV y XVI).", a: "Renacentista", answered: false },
          { id: "c3q3", points: 300, q: "Escuela de arquitectura, diseño y arte fundada en 1919 por Walter Gropius en Alemania.", a: "La Bauhaus", answered: false },
          { id: "c3q4", points: 400, q: "Estilo ornamental de finales del s. XIX inspirado en la naturaleza.", a: "Art Nouveau / Modernismo", answered: false },
          { id: "c3q5", points: 500, q: "Corriente que muestra las estructuras y materiales 'en crudo' (hormigón), popular en los 50s-70s.", a: "Brutalismo", answered: false },
        ]
      },
      {
        name: "Arquitectura Mexicana",
        questions: [
          { id: "c4q1", points: 100, q: "Arquitecto mexicano ganador del Premio Pritzker, famoso por su maestría en el uso del color, la luz y el agua.", a: "Luis Barragán", answered: false },
          { id: "c4q2", points: 200, q: "Antigua ciudad prehispánica conocida por su Calzada de los Muertos y las Pirámides del Sol y la Luna.", a: "Teotihuacán", answered: false },
          { id: "c4q3", points: 300, q: "Arquitecto que diseñó el Museo Nacional de Antropología y la Nueva Basílica de Guadalupe en CDMX.", a: "Pedro Ramírez Vázquez", answered: false },
          { id: "c4q4", points: 400, q: "Edificio colonial en el centro de la CDMX, reconocible por su fachada cubierta de talavera poblana.", a: "La Casa de los Azulejos", answered: false },
          { id: "c4q5", points: 500, q: "Ciudad universitaria declarada Patrimonio de la Humanidad, cuyo plan maestro fue dirigido por Mario Pani.", a: "Campus Central CU (UNAM)", answered: false },
        ]
      }
    ]
  },
  {
    id: "board-estructuras",
    slug: "sistemas-estructurales",
    topic: "Sistemas estructurales",
    intro: "Preguntas de trivia sobre tipos de cargas, esfuerzos, elementos estructurales y materiales. Para repasar Estructuras o Sistemas Constructivos jugando en equipos.",
    title: "Sistemas Estructurales",
    description: "Fuerzas, cargas, materiales y cómo evitar que el edificio se caiga.",
    color: "#ff3366",
    categories: [
      {
        name: "Tipos de Cargas",
        questions: [
          { id: "e1q1", points: 100, q: "Peso propio del edificio y todos los elementos fijos que no cambian de posición.", a: "Carga Muerta", answered: false },
          { id: "e1q2", points: 200, q: "Fuerza generada por el peso de las personas, muebles y elementos móviles.", a: "Carga Viva", answered: false },
          { id: "e1q3", points: 300, q: "Fuerza lateral impredecible causada por movimientos tectónicos.", a: "Carga Sísmica", answered: false },
          { id: "e1q4", points: 400, q: "Fuerza lateral que puede causar succión o empuje, especialmente en edificios altos.", a: "Carga de Viento", answered: false },
          { id: "e1q5", points: 500, q: "Carga repentina y de corta duración, como una explosión o el impacto de un vehículo.", a: "Carga de Impacto", answered: false },
        ]
      },
      {
        name: "Esfuerzos Físicos",
        questions: [
          { id: "e2q1", points: 100, q: "Esfuerzo que tiende a aplastar o acortar un material.", a: "Compresión", answered: false },
          { id: "e2q2", points: 200, q: "Esfuerzo que tiende a estirar o alargar un material.", a: "Tensión (o Tracción)", answered: false },
          { id: "e2q3", points: 300, q: "Combinación de tensión y compresión que ocurre cuando una viga se dobla.", a: "Flexión", answered: false },
          { id: "e2q4", points: 400, q: "Fuerza que tiende a cortar un material desplazando secciones adyacentes en direcciones opuestas.", a: "Cortante (Cizalladura)", answered: false },
          { id: "e2q5", points: 500, q: "Esfuerzo que se produce cuando se aplica un momento de giro sobre el eje longitudinal de un elemento.", a: "Torsión", answered: false },
        ]
      },
      {
        name: "Elementos Estructurales",
        questions: [
          { id: "e3q1", points: 100, q: "Elemento vertical que soporta principalmente esfuerzos de compresión.", a: "Columna", answered: false },
          { id: "e3q2", points: 200, q: "Elemento horizontal que soporta cargas transversales y trabaja a flexión.", a: "Viga", answered: false },
          { id: "e3q3", points: 300, q: "Parte de la estructura que transmite las cargas directamente al terreno.", a: "Cimentación (o Zapata)", answered: false },
          { id: "e3q4", points: 400, q: "Muro diseñado para resistir cargas horizontales paralelas a su plano (ej. sismos).", a: "Muro de Cortante (o Muro de Rigidez)", answered: false },
          { id: "e3q5", points: 500, q: "Estructura reticular formada por barras rectas interconectadas en nodos (triángulos).", a: "Armadura (o Cercha)", answered: false },
        ]
      },
      {
        name: "Materiales",
        questions: [
          { id: "e4q1", points: 100, q: "Material que es excelente para resistir compresión pero muy malo para resistir tensión.", a: "Concreto (u Hormigón)", answered: false },
          { id: "e4q2", points: 200, q: "Aleación de hierro y carbono, excelente tanto para tensión como para compresión.", a: "Acero", answered: false },
          { id: "e4q3", points: 300, q: "Material orgánico cuyas fibras resisten bien la tensión paralela al grano.", a: "Madera", answered: false },
          { id: "e4q4", points: 400, q: "Sistema compuesto donde el acero absorbe la tensión y el cemento la compresión.", a: "Concreto Armado (Hormigón Armado)", answered: false },
          { id: "e4q5", points: 500, q: "Concreto al que se le aplican esfuerzos de compresión internos antes de someterlo a cargas externas.", a: "Concreto Presforzado (Pretensado o Postensado)", answered: false },
        ]
      }
    ]
  },
  {
    id: "board-diseno",
    slug: "teoria-del-diseno",
    topic: "Teoría del diseño",
    intro: "Preguntas de trivia sobre principios ordenadores, elementos visuales, proporción, escala, color y luz. Para Taller de Diseño, Composición o Fundamentos del Diseño.",
    title: "Teoría del Diseño",
    description: "Composición, proporción, color y los principios básicos del espacio.",
    color: "#00d0ff",
    categories: [
      {
        name: "Principios Ordenadores",
        questions: [
          { id: "d1q1", points: 100, q: "Distribución equilibrada de elementos equivalentes a ambos lados de un eje.", a: "Simetría", answered: false },
          { id: "d1q2", points: 200, q: "Repetición regular y armónica de líneas, formas o colores.", a: "Ritmo", answered: false },
          { id: "d1q3", points: 300, q: "Articulación de la importancia de una forma por su tamaño, forma o ubicación relativa.", a: "Jerarquía", answered: false },
          { id: "d1q4", points: 400, q: "Línea definida por dos puntos en el espacio en torno a la cual se pueden organizar formas.", a: "Eje", answered: false },
          { id: "d1q5", points: 500, q: "Superficie, plano o volumen de referencia que vincula y organiza a los demás elementos.", a: "Pauta", answered: false },
        ]
      },
      {
        name: "Elementos Visuales",
        questions: [
          { id: "d2q1", points: 100, q: "Indica posición en el espacio. No tiene largo, ancho ni profundidad.", a: "El Punto", answered: false },
          { id: "d2q2", points: 200, q: "Prolongación de un punto; tiene longitud, dirección y posición.", a: "La Línea", answered: false },
          { id: "d2q3", points: 300, q: "Superficie de dos dimensiones (largo y ancho) con posición y dirección.", a: "El Plano", answered: false },
          { id: "d2q4", points: 400, q: "Forma de tres dimensiones (largo, ancho y profundidad).", a: "El Volumen", answered: false },
          { id: "d2q5", points: 500, q: "Cualidad visual y táctil de la superficie de un material.", a: "La Textura", answered: false },
        ]
      },
      {
        name: "Proporción y Escala",
        questions: [
          { id: "d3q1", points: 100, q: "Relación del tamaño de un edificio o espacio respecto al tamaño del cuerpo humano.", a: "Escala Humana", answered: false },
          { id: "d3q2", points: 200, q: "Proporción matemática famosa (1.618) utilizada desde la antigua Grecia hasta hoy.", a: "Proporción Áurea / Sección Áurea", answered: false },
          { id: "d3q3", points: 300, q: "Sistema de medidas basado en las proporciones humanas, creado por Le Corbusier.", a: "El Modulor", answered: false },
          { id: "d3q4", points: 400, q: "Sucesión matemática donde cada número es la suma de los dos anteriores (1, 1, 2, 3, 5, 8...).", a: "Sucesión de Fibonacci", answered: false },
          { id: "d3q5", points: 500, q: "Estudio de las medidas y proporciones del cuerpo humano.", a: "Antropometría", answered: false },
        ]
      },
      {
        name: "Color y Luz",
        questions: [
          { id: "d4q1", points: 100, q: "Los tres colores pigmento primarios tradicionales.", a: "Rojo, Azul y Amarillo", answered: false },
          { id: "d4q2", points: 200, q: "Iluminación que proviene de una abertura en el techo.", a: "Luz Cenital", answered: false },
          { id: "d4q3", points: 300, q: "Cualidad de los colores que nos hace percibirlos como 'cálidos' o 'fríos'.", a: "Temperatura del color", answered: false },
          { id: "d4q4", points: 400, q: "Colores que se encuentran opuestos en el círculo cromático (ej. Rojo y Verde).", a: "Colores Complementarios", answered: false },
          { id: "d4q5", points: 500, q: "Efecto donde un color parece cambiar dependiendo de los colores que lo rodean.", a: "Contraste Simultáneo", answered: false },
        ]
      }
    ]
  },
  {
    id: "board-urbanismo",
    slug: "urbanismo",
    topic: "Urbanismo",
    intro: "Preguntas de trivia sobre trazas urbanas, Kevin Lynch, movilidad y uso de suelo. Para repasar Urbanismo, Diseño Urbano o Planeación en clase.",
    title: "Urbanismo",
    description: "La ciudad, la calle, la movilidad y cómo organizamos nuestro hábitat.",
    color: "#00ff66",
    categories: [
      {
        name: "Trazas Urbanas",
        questions: [
          { id: "u1q1", points: 100, q: "Traza urbana donde las calles se cruzan en ángulos rectos, como un tablero de ajedrez.", a: "Retícula (Ortogonal o Hipodámica)", answered: false },
          { id: "u1q2", points: 200, q: "Traza que crece desde un centro hacia afuera, como las vías de una rueda de bicicleta.", a: "Radial o Concéntrica", answered: false },
          { id: "u1q3", points: 300, q: "Traza irregular típica de ciudades medievales, a menudo llamada 'plato roto'.", a: "Irregular u Orgánica", answered: false },
          { id: "u1q4", points: 400, q: "Ciudad planificada que se desarrolla a lo largo de un eje principal (río, carretera).", a: "Ciudad Lineal", answered: false },
          { id: "u1q5", points: 500, q: "Plano urbano impulsado por Georges-Eugène Haussmann que modernizó París en el siglo XIX.", a: "Plan Haussmann", answered: false },
        ]
      },
      {
        name: "Kevin Lynch",
        questions: [
          { id: "u2q1", points: 100, q: "Punto de referencia físico prominente, visible a la distancia (ej. una torre, montaña).", a: "Hito (Landmark)", answered: false },
          { id: "u2q2", points: 200, q: "Canales por donde el observador se mueve (calles, senderos, canales de tránsito).", a: "Sendas / Vías (Paths)", answered: false },
          { id: "u2q3", points: 300, q: "Puntos estratégicos o focos intensivos hacia los que uno viaja (cruces de calles, plazas).", a: "Nodos (Nodes)", answered: false },
          { id: "u2q4", points: 400, q: "Secciones de la ciudad de tamaño medio, reconocibles por un carácter común (barrios).", a: "Barrios / Distritos (Districts)", answered: false },
          { id: "u2q5", points: 500, q: "Límites lineales o rupturas en la continuidad (ríos, vías de tren, muros).", a: "Bordes (Edges)", answered: false },
        ]
      },
      {
        name: "Movilidad",
        questions: [
          { id: "u3q1", points: 100, q: "El usuario más vulnerable y el que debería tener máxima prioridad en la pirámide de movilidad.", a: "El Peatón", answered: false },
          { id: "u3q2", points: 200, q: "Carril exclusivo diseñado específicamente para el tránsito seguro de bicicletas.", a: "Ciclovía (o Carril Bici)", answered: false },
          { id: "u3q3", points: 300, q: "Fenómeno donde construir más carriles vehiculares resulta en un aumento proporcional del tráfico.", a: "Tránsito Inducido", answered: false },
          { id: "u3q4", points: 400, q: "Acrónimo de Transit-Oriented Development (Desarrollo Orientado al Transporte Público).", a: "TOD / DOT", answered: false },
          { id: "u3q5", points: 500, q: "Concepto de urbanismo que promueve que las necesidades diarias estén a 15 minutos caminando.", a: "La ciudad de los 15 minutos", answered: false },
        ]
      },
      {
        name: "Uso de Suelo",
        questions: [
          { id: "u4q1", points: 100, q: "División del territorio de una ciudad en áreas con usos específicos permitidos (residencial, comercial...).", a: "Zonificación", answered: false },
          { id: "u4q2", points: 200, q: "Acrónimo de 'Coeficiente de Uso de Suelo' (indica cuántos metros cuadrados se pueden construir).", a: "CUS", answered: false },
          { id: "u4q3", points: 300, q: "Acrónimo de 'Coeficiente de Ocupación del Suelo' (qué porcentaje del terreno puede tener huella construida).", a: "COS", answered: false },
          { id: "u4q4", points: 400, q: "Proceso por el cual un barrio se revaloriza, desplazando a sus habitantes originales por clases de mayor poder adquisitivo.", a: "Gentrificación", answered: false },
          { id: "u4q5", points: 500, q: "Restricción que define qué tanto un edificio debe separarse de la calle o de sus vecinos.", a: "Restricción Frontal / Remetimiento (Setback)", answered: false },
        ]
      }
    ]
  },
  {
    id: "board-sustentabilidad",
    slug: "sustentabilidad-y-bioclimatica",
    topic: "Sustentabilidad y arquitectura bioclimática",
    intro: "Preguntas de trivia sobre clima y asoleamiento, estrategias pasivas, materiales ecológicos y certificaciones como LEED. Para Arquitectura Bioclimática o Sustentabilidad.",
    title: "Sustentabilidad y Bioclimática",
    description: "Asoleamiento, eficiencia energética y arquitectura respetuosa con el medio ambiente.",
    color: "#ff8c00",
    categories: [
      {
        name: "Clima y Sol",
        questions: [
          { id: "s1q1", points: 100, q: "Estudio de las trayectorias del sol para optimizar la luz y el calor en un edificio.", a: "Asoleamiento", answered: false },
          { id: "s1q2", points: 200, q: "Orientación geográfica ideal en el hemisferio norte para captar calor en invierno sin sobrecalentarse en verano.", a: "Orientación Sur", answered: false },
          { id: "s1q3", points: 300, q: "Elemento arquitectónico que bloquea el sol de verano pero permite la entrada del sol bajo de invierno.", a: "Alero (o Parasol horizontal)", answered: false },
          { id: "s1q4", points: 400, q: "Fenómeno térmico donde la temperatura en el centro de la ciudad es mayor que en sus afueras.", a: "Isla de Calor Urbana", answered: false },
          { id: "s1q5", points: 500, q: "Fenómeno donde el calor del sol entra por el vidrio pero no puede escapar, calentando el interior.", a: "Efecto Invernadero", answered: false },
        ]
      },
      {
        name: "Estrategias Pasivas",
        questions: [
          { id: "s2q1", points: 100, q: "Aberturas en fachadas opuestas que permiten que el aire circule y enfríe el espacio de manera natural.", a: "Ventilación Cruzada", answered: false },
          { id: "s2q2", points: 200, q: "Capacidad de un material (como concreto o piedra) de absorber, almacenar y liberar calor lentamente.", a: "Masa Térmica / Inercia Térmica", answered: false },
          { id: "s2q3", points: 300, q: "Sistema pasivo de calefacción solar que usa un muro oscuro pintado detrás de un vidrio orientado al sol.", a: "Muro Trombe", answered: false },
          { id: "s2q4", points: 400, q: "Ventilación que aprovecha que el aire caliente es más ligero y sube, escapando por la parte alta del edificio.", a: "Efecto Chimenea / Ventilación Termosifónica", answered: false },
          { id: "s2q5", points: 500, q: "Enfriamiento del aire al hacerlo pasar por agua, agua pulverizada o vegetación húmeda.", a: "Enfriamiento Evaporativo", answered: false },
        ]
      },
      {
        name: "Materiales Eco",
        questions: [
          { id: "s3q1", points: 100, q: "Sistema constructivo que utiliza tierra húmeda apisonada en cimbras.", a: "Tapial (Tierra Compactada)", answered: false },
          { id: "s3q2", points: 200, q: "Material vegetal de rápido crecimiento, alta resistencia a la tensión y hueco en su interior.", a: "Bambú", answered: false },
          { id: "s3q3", points: 300, q: "Medida de la cantidad total de gases de efecto invernadero emitidos para producir un material.", a: "Huella de Carbono", answered: false },
          { id: "s3q4", points: 400, q: "Energía total consumida en la extracción, fabricación y transporte de un material hasta la obra.", a: "Energía Incorporada (Embodied Energy)", answered: false },
          { id: "s3q5", points: 500, q: "Metodología para evaluar los impactos ambientales de un producto de 'la cuna a la tumba'.", a: "Análisis de Ciclo de Vida (ACV / LCA)", answered: false },
        ]
      },
      {
        name: "Certificaciones",
        questions: [
          { id: "s4q1", points: 100, q: "Certificación originada en EE.UU. para edificios verdes (Leadership in Energy and Environmental Design).", a: "LEED", answered: false },
          { id: "s4q2", points: 200, q: "Certificación enfocada en la salud y el bienestar humano en los espacios interiores.", a: "WELL Building Standard", answered: false },
          { id: "s4q3", points: 300, q: "Estándar alemán que exige un consumo de energía ultrabajo y hermeticidad extrema.", a: "Passivhaus", answered: false },
          { id: "s4q4", points: 400, q: "Certificación más antigua del mundo (origen británico) para evaluación de sostenibilidad en edificios.", a: "BREEAM", answered: false },
          { id: "s4q5", points: 500, q: "Certificación del IFC centrada en reducciones del 20% en energía, agua y energía incorporada en materiales.", a: "EDGE", answered: false },
        ]
      }
    ]
  }
];

export const boardBySlug = (slug) => PRELOADED_BOARDS.find((b) => b.slug === slug);
export const countQuestions = (board) => board.categories.reduce((n, c) => n + c.questions.length, 0);
