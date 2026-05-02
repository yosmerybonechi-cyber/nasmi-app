try {
    console.log("JS INICIANDO");
    console.log("ESTADO ACTUAL LOCALSTORAGE:", localStorage);

    // --- VARIABLES GLOBALES ---
    let idiomaActual = 'es';
    let fechaActual = new Date(); // Para navegación del calendario (Mes/Año)
    let fechaContexto = (() => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().split('T')[0]; })(); // FECHA CLAVE SELECCIONADA (YYYY-MM-DD)
    let diaSeleccionado = new Date().getDate();

    // MEMORIA PERSISTENTE
    let misionesCache = {}; // Cache temporal en memoria desde el backend
    let nasmi_misiones_local = JSON.parse(localStorage.getItem('nasmi_misiones_local')) || {}; // Fallback local
    let saludMemoria = JSON.parse(localStorage.getItem('nasmi_salud')) || {
        ultimaRegla: null,
        duracionCiclo: 28,
        duracionRegla: 5
    };

    // VARIABLES VIDA PERSONAL (ESTADO TEMPORAL)
    let currentEmotion = null;
    let currentHealthRating = 0;
    let currentMeds = [];
    let currentActivities = [];

    // --- FUNCIONES INTL GLOBALES ---
    window.formatoMoneda = function(val) {
        const idioma = localStorage.getItem("idioma") || "es";
        const curr = (idioma === "it") ? "EUR" : "USD";
        return new Intl.NumberFormat(idioma, {
            style: 'currency',
            currency: curr
        }).format(val);
    };

    window.formatoFecha = function(date = new Date()) {
        const idioma = localStorage.getItem("idioma") || "es";
        return new Intl.DateTimeFormat(idioma, {
            day: 'numeric', month: 'long', year: 'numeric'
        }).format(date);
    };

    document.addEventListener("DOMContentLoaded", function () {
        console.log("DOM CARGADO");

        // Restaurar idioma desde localStorage para el selector (si existe)
        const selectorIdioma = document.getElementById('lang-selector');
        const idiomaGuardado = localStorage.getItem("idioma");
        if (selectorIdioma && idiomaGuardado) {
            selectorIdioma.value = idiomaGuardado;
        }

        aplicarIdioma(); // Ejecutar traducción al cargar
        iniciarApp();
    });

    function iniciarApp() {
        console.log("APP INICIADA");
        try {


            conectarBotones();
            initFinanzas();
            if (window.sincronizarMisiones) window.sincronizarMisiones();
            generarCalendario();
            actualizarPanelCiclo();
            verificarAlertasCiclo();
            actualizarFechasUI();
            verificarMedicamentos(); // Check meds on start
            setInterval(verificarMedicamentos, 60000); // Check every minute

        } catch (e) {
            console.error("Error en iniciarApp:", e);
        }
    }

    function conectarBotones() {
        const btnAgenda = document.getElementById('btn-ir-agenda');
        const btnFinanzas = document.getElementById('btn-ir-finanzas');
        const btnPersonal = document.getElementById('btn-ir-personal');
        const btnProductividad = document.getElementById('btn-ir-productividad');
        const btnDeporte = document.getElementById('btn-ir-deporte');
        const btnCompras = document.getElementById('btn-ir-compras');
        const btnNotas = document.getElementById('btn-ir-notas');
        const btnEntrar = document.getElementById('btn-entrar');

        if (btnAgenda) btnAgenda.onclick = () => mostrarFase('fase3');
        if (btnFinanzas) btnFinanzas.onclick = () => mostrarFase('fase4');
        if (btnPersonal) btnPersonal.onclick = () => mostrarFase('fase5');
        if (btnProductividad) btnProductividad.onclick = () => mostrarFase('fase7');
        if (btnDeporte) btnDeporte.onclick = () => mostrarFase('fase8');
        if (btnCompras) btnCompras.onclick = () => { mostrarFase('fase9'); if (window.cargarListaCompra) window.cargarListaCompra(); };
        if (btnNotas) btnNotas.onclick = () => mostrarFase('fase10');
        const btnTurnos = document.getElementById('btn-ir-turnos');
        if (btnTurnos) btnTurnos.onclick = () => mostrarFase('fase_turnos');

        if (btnEntrar) btnEntrar.onclick = manejarLogin;
    }

    // --- NOTIFICACIONES CAPACITOR (WRAPPER) ---
    const NotificacionesSeguras = {
        async programar(titulo, cuerpo, fechaIso, hora) {
            try {
                // Si la app está empaquetada con Capacitor y LocalNotifications existe
                if (typeof Capacitor !== 'undefined' && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications) {
                    const { LocalNotifications } = Capacitor.Plugins;
                    await LocalNotifications.requestPermissions();

                    // Convertir fechaIso "YYYY-MM-DD" y hora "HH:MM" a Date object
                    const [year, month, day] = fechaIso.split('-');
                    const [hours, minutes] = hora.split(':');
                    const scheduleDate = new Date(year, month - 1, day, hours, minutes, 0);

                    if (scheduleDate > new Date()) {
                        await LocalNotifications.schedule({
                            notifications: [
                                {
                                    title: titulo,
                                    body: cuerpo,
                                    id: Math.floor(Math.random() * 100000),
                                    schedule: { at: scheduleDate },
                                    sound: null,
                                    attachments: null,
                                    actionTypeId: "",
                                    extra: null
                                }
                            ]
                        });
                        console.log(`[NASMI] Notificación programada: ${titulo} a las ${hora}`);
                    }
                } else {
                    console.log(`[NASMI - WEB] Notificación simulada(Capacitor no detectado): ${titulo} a las ${hora}`);
                }
            } catch (e) {
                console.error("Error programando notificación:", e);
            }
        }
    };

    // --- SISTEMA DE FECHA DINÁMICA ---
    window.obtenerFechaClave = function (date = new Date()) {
        const d = new Date(date);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().split('T')[0];
    };

    // --- SISTEMA DE TRADUCCIÓN UNIFICADO ---
    const traducciones = {
        es: {
            entrar: "ENTRAR",
            finanzas: "Finanzas",
            agenda: "Agenda",
            vida: "Vida personal",
            productividad: "Productividad",
            deporte: "Deporte",
            compras: "Compras",
            notas: "Notas",
            turnos: "Turnos",
            ciclo: "Mi ciclo",
            resumen: "RESUMEN DE HOY",
            gastos: "GASTOS",
            animo: "ÁNIMO",
            actividad: "ACTIVIDAD",
            misiones: "MISIONES",
            recomendacion: "RECOMENDACIÓN DEL DÍA",
            historial: "VER HISTORIAL",
            crecimiento: "CRECIMIENTO",
            guardar: "GUARDAR",
            cargar_copia: "CARGAR COPIA",
            // --- Textos Dinámicos (window.t) ---
            fase_folicular: "Fase Folicular", fase_lutea: "Fase Lútea", fase_menstrual: "Fase Menstrual", ovulacion: "Ovulación",
            gasto_reg: "Gasto registrado ✨", mision_cump: "Misión cumplida ✨", idea_reg: "Idea registrada ✨",
            bienvenido_fin: "¡Bienvenido! Tu imperio financiero comienza aquí.",
            sin_mision: "Asigna una misión para dominar tu día.",
            gasto_alto: "Día de gasto alto. Evita más salidas hoy.",
            ahorro_genial: "¡Excelente! El ahorro de hoy es el imperio de mañana.",
            energia_alta: "Día de alta energía. Ideal para tareas complejas.",
            energia_baja: "Día de descanso activo recomendado. No te satures.",
            ingresos: "Ingresos", ahorro: "Ahorro", deudas: "Deudas", otros: "Otros",
            detalle: "Detalle (ej. Comida, Sueldo...)", btn_ahorrar: "Monto a ahorrar:",
            hola: "Hola",
            recom_0: "Planifica tu día para maximizar tu poder. 🚀",
            recom_1: "Hoy evita gastos innecesarios, mantén tu disciplina financiera. 💸",
            recom_2: "Tómate un momento para respirar profundo y reducir el estrés acumulado. 🧘",
            recom_3: "Realiza una actividad ligera hoy (caminar, gym) para reactivar tu energía. 🚶",
            recom_4: "Buen trabajo hoy, intenta ahorrar una parte de tu balance actual. 💰",
            nombre_input: 'Tu nombre...', mision_principal: '¿Cuál es tu misión principal hoy?', mision_hacer: '¿Qué hay que hacer?', monto_ph: 'Monto ($)', detalle_ph: 'Detalle (ej. Comida, Sueldo...)', nombre_med: 'Nombre...', respuesta: 'Tu respuesta...', input_estudio: '¿Qué estás estudiando?', input_dia: '¿Qué hiciste hoy?', idea: 'Idea / Proyecto', accion: '¿Qué hiciste hoy para avanzar?', compra_ph: 'Añadir producto...', nota_ph: 'Escribe una nueva nota...', analisis_comportamiento: 'ANÁLISIS DE COMPORTAMIENTO', analisis_inteligente: 'ANÁLISIS INTELIGENTE', centro_misiones: 'Centro de Misiones', configurar: '⚙️ CONFIGURAR', proxima_regla: 'Próxima Regla', ovulacion_dia: 'Ovulación', asignar_mision: 'Asignar Misión', asignar: 'ASIGNAR', abortar: 'ABORTAR', balance_disponible: 'Balance disponible', comida: 'COMIDA', viajes: 'VIAJES', ocio: 'OCIO', distribucion_financiera: 'DISTRIBUCIÓN FINANCIERA', deuda: 'DEUDA', resumen_financiero: 'RESUMEN FINANCIERO', ingreso: 'INGRESO', movimientos_recientes: 'Movimientos Recientes', reiniciar_finanzas: '🔄 REINICIAR FINANZAS', config_salud: 'Configuración de Salud', ultimo_periodo: 'Primer día de última regla:', duracion_ciclo: 'Duración del ciclo (días):', duracion_regla: 'Duración de regla (días):', cerrar: 'CERRAR', registrar_movimiento: 'REGISTRAR MOVIMIENTO', cancelar: 'CANCELAR', estado_emocional: 'Estado Emocional', feliz: 'Feliz', tranquilo: 'Tranquilo', ansiedad: 'Ansiedad', depresion: 'Depresión', sueno: 'Sueño', inhala: 'Inhala... Sostén... Exhala', salud_fisica: 'Salud Física', como_te_sientes: '¿Cómo te sientes hoy? (1-5)', medicacion: 'Medicación', actividad_fisica: 'Actividad Física', otro: 'Otro', estado_sentimental: 'Estado Sentimental', seleccionar: 'Seleccionar...', soltero: 'Soltero/a', en_relacion: 'En relación', complicado: 'Complicado', buscando: 'Buscando', guardar_registro: 'GUARDAR REGISTRO', ahorrar: 'Ahorrar', progreso: 'PROGRESO', inicio: 'Inicio', en_progreso: 'En progreso', activo: 'Activo', vida_personal: 'Vida Personal', estudios: '📚 ESTUDIOS', emprendimiento: '💼 EMPRENDIMIENTO', guardar_progreso: 'GUARDAR PROGRESO',
            dash_poder: 'DASHBOARD DE PODER', sis_adaptativo: 'SISTEMA ADAPTATIVO', prod_diaria: 'PRODUCTIVIDAD DIARIA', act_fisica_small: 'ACTIVIDAD FÍSICA', gestion_diaria: 'GESTIÓN DIARIA', ideas_record: 'IDEAS Y RECORDATORIOS', reg_diarios: 'REGISTROS DIARIOS', gym: 'Gym', caminar: 'Caminar', padel: 'Pádel', tenis: 'Tenis', run: 'Run',
            fb_ansiedad: "😰 He detectado un pico de tensión. Iniciando protocolo de respiración 4-4-4.",
            fb_depresion: "😔 Haz una pequeña acción hoy. Empieza por algo simple: bebe agua o estira un poco.",
            fb_sueno: "😴 Prioriza descansar hoy. Reduce estímulos digitales 1 hora antes de dormir.",
            fb_feliz: "😊 ¡Energía en niveles óptimos! Aprovecha este estado para tus misiones críticas.",
            fb_equilibrado: "😌 Estado equilibrado. Mantén este centro.",
            turno_hoy: "TURNO DE HOY:",
            mensaje_dia: "Cada pequeña acción hoy construye tu versión más fuerte.",
            turno_manana: "Mañana",
            turno_tarde: "Tarde",
            turno_noche: "Noche",
            turno_libre: "Libre",
            sin_turno: "Sin turno"
        },
        en: {
            entrar: "ENTER",
            finanzas: "Finances",
            agenda: "Agenda",
            vida: "Personal Life",
            productividad: "Productivity",
            deporte: "Sport",
            compras: "Shopping",
            notas: "Notes",
            turnos: "Shifts",
            ciclo: "My Cycle",
            resumen: "TODAY SUMMARY",
            gastos: "EXPENSES",
            animo: "MOOD",
            actividad: "ACTIVITY",
            misiones: "MISSIONS",
            recomendacion: "DAILY RECOMMENDATION",
            historial: "VIEW HISTORY",
            crecimiento: "GROWTH",
            guardar: "SAVE",
            cargar_copia: "LOAD BACKUP",
            // --- Textos Dinámicos (window.t) ---
            fase_folicular: "Follicular Phase", fase_lutea: "Luteal Phase", fase_menstrual: "Menstrual Phase", ovulacion: "Ovulation",
            gasto_reg: "Expense recorded ✨", mision_cump: "Mission accomplished ✨", idea_reg: "Idea recorded ✨",
            bienvenido_fin: "Welcome! Your financial empire starts here.",
            sin_mision: "Assign a mission to master your day.",
            gasto_alto: "High spending day. Avoid further outings today.",
            ahorro_genial: "Excellent! Today's savings is tomorrow's empire.",
            energia_alta: "High energy day. Ideal for complex tasks.",
            energia_baja: "Active rest day recommended. Do not saturate yourself.",
            ingresos: "Income", ahorro: "Savings", deudas: "Debts", otros: "Other",
            detalle: "Detail (e.g. Food, Salary...)", btn_ahorrar: "Amount to save:",
            hola: "Hello",
            recom_0: "Plan your day to maximize your power. 🚀",
            recom_1: "Avoid unnecessary expenses today, keep your financial discipline. 💸",
            recom_2: "Take a moment to take a deep breath and reduce accumulated stress. 🧘",
            recom_3: "Do a light activity today (walk, gym) to reactivate your energy. 🚶",
            recom_4: "Good job today, try to save a part of your current balance. 💰",
            nombre_input: 'Your name...', mision_principal: 'What is your main mission today?', mision_hacer: 'What needs to be done?', monto_ph: 'Amount ($)', detalle_ph: 'Detail (e.g. Food, Salary...)', nombre_med: 'Name...', respuesta: 'Your answer...', input_estudio: 'What are you studying?', input_dia: 'What did you do today?', idea: 'Idea / Project', accion: 'What did you do today to progress?', compra_ph: 'Add product...', nota_ph: 'Write a new note...', analisis_comportamiento: 'BEHAVIOR ANALYSIS', analisis_inteligente: 'SMART ANALYSIS', centro_misiones: 'Mission Center', configurar: '⚙️ CONFIGURE', proxima_regla: 'Next Period', ovulacion_dia: 'Ovulation', asignar_mision: 'Assign Mission', asignar: 'ASSIGN', abortar: 'ABORT', balance_disponible: 'Available balance', comida: 'FOOD', viajes: 'TRAVEL', ocio: 'LEISURE', distribucion_financiera: 'FINANCIAL DISTRIBUTION', deuda: 'DEBT', resumen_financiero: 'FINANCIAL SUMMARY', ingreso: 'INCOME', movimientos_recientes: 'Recent Movements', reiniciar_finanzas: '🔄 RESET FINANCES', config_salud: 'Health Configuration', ultimo_periodo: 'First day of last period:', duracion_ciclo: 'Cycle duration (days):', duracion_regla: 'Period duration (days):', cerrar: 'CLOSE', registrar_movimiento: 'REGISTER MOVEMENT', cancelar: 'CANCEL', estado_emocional: 'Emotional State', feliz: 'Happy', tranquilo: 'Calm', ansiedad: 'Anxiety', depresion: 'Depression', sueno: 'Sleep', inhala: 'Inhale... Hold... Exhale', salud_fisica: 'Physical Health', como_te_sientes: 'How are you feeling today? (1-5)', medicacion: 'Medication', actividad_fisica: 'Physical Activity', otro: 'Other', estado_sentimental: 'Sentimental Status', seleccionar: 'Select...', soltero: 'Single', en_relacion: 'In a relationship', complicado: 'Complicated', buscando: 'Looking', guardar_registro: 'SAVE RECORD', ahorrar: 'Save', progreso: 'PROGRESS', inicio: 'Start', en_progreso: 'In progress', activo: 'Active', vida_personal: 'Personal Life', estudios: '📚 STUDIES', emprendimiento: '💼 ENTREPRENEURSHIP', guardar_progreso: 'SAVE PROGRESS',
            dash_poder: 'POWER DASHBOARD', sis_adaptativo: 'ADAPTIVE SYSTEM', prod_diaria: 'DAILY PRODUCTIVITY', act_fisica_small: 'PHYSICAL ACTIVITY', gestion_diaria: 'DAILY MANAGEMENT', ideas_record: 'IDEAS AND REMINDERS', reg_diarios: 'DAILY RECORDS', gym: 'Gym', caminar: 'Walk', padel: 'Padel', tenis: 'Tennis', run: 'Run',
            fb_ansiedad: "😰 Tension peak detected. Initiating 4-4-4 breathing protocol.",
            fb_depresion: "😔 Take a small action today. Start with something simple: drink water or stretch a little.",
            fb_sueno: "😴 Prioritize resting today. Reduce digital stimuli 1 hour before sleeping.",
            fb_feliz: "😊 Energy at optimal levels! Use this state for your critical missions.",
            fb_equilibrado: "😌 Balanced state. Maintain this center.",
            turno_hoy: "TODAY'S SHIFT:",
            mensaje_dia: "Every small action today builds your strongest version.",
            turno_manana: "Morning",
            turno_tarde: "Afternoon",
            turno_noche: "Night",
            turno_libre: "Free",
            sin_turno: "No shift"
        },
        it: {
            entrar: "ENTRARE",
            finanzas: "Finanze",
            agenda: "Agenda",
            vida: "Vita Personale",
            productividad: "Produttività",
            deporte: "Sport",
            compras: "Acquisti",
            notas: "Appunti",
            turnos: "Turni",
            ciclo: "Il Mio Ciclo",
            resumen: "RIEPILOGO DI OGGI",
            gastos: "SPESE",
            animo: "UMORE",
            actividad: "ATTIVITÀ",
            misiones: "MISSIONI",
            recomendacion: "RACCOMANDAZIONE DEL GIORNO",
            historial: "VEDI CRONOLOGIA",
            crecimiento: "CRESCITA",
            guardar: "SALVA",
            cargar_copia: "CARICA COPIA",
            // --- Textos Dinámicos (window.t) ---
            fase_folicular: "Fase Follicolare", fase_lutea: "Fase Luteale", fase_menstrual: "Fase Mestruale", ovulacion: "Ovulazione",
            gasto_reg: "Spesa registrata ✨", mision_cump: "Missione compiuta ✨", idea_reg: "Idea registrata ✨",
            bienvenido_fin: "Benvenuto! Il tuo impero finanziario inizia qui.",
            sin_mision: "Assegna una missione per dominare la tua giornata.",
            gasto_alto: "Giornata di spese alte. Evita altre uscite oggi.",
            ahorro_genial: "Eccellente! Il risparmio di oggi è l'impero di domani.",
            energia_alta: "Giornata ad alta energia. Ideale per compiti complessi.",
            energia_baja: "Si consiglia riposo attivo. Non ti saturare.",
            ingresos: "Entrate", ahorro: "Risparmi", deudas: "Debiti", otros: "Altro",
            detalle: "Dettaglio (es. Cibo, Stipendio...)", btn_ahorrar: "Importo da risparmiare:",
            hola: "Ciao",
            recom_0: "Pianifica la tua giornata per massimizzare il tuo potere. 🚀",
            recom_1: "Oggi evita spese inutili, mantieni la tua disciplina finanziaria. 💸",
            recom_2: "Prenditi un momento per fare un respiro profondo e ridurre lo stress accumulato. 🧘",
            recom_3: "Fai un'attività leggera oggi (camminata, palestra) per riattivare la tua energia. 🚶",
            recom_4: "Buon lavoro oggi, cerca di risparmiare una parte del tuo saldo attuale. 💰",
            nombre_input: 'Il tuo nome...', mision_principal: 'Qual è la tua missione principale oggi?', mision_hacer: 'Cosa c\'è da fare?', monto_ph: 'Importo ($)', detalle_ph: 'Dettaglio (es. Cibo, Stipendio...)', nombre_med: 'Nome...', respuesta: 'La tua risposta...', input_estudio: 'Cosa stai studiando?', input_dia: 'Cosa hai fatto oggi?', idea: 'Idea / Progetto', accion: 'Cosa hai fatto oggi per avanzare?', compra_ph: 'Aggiungi prodotto...', nota_ph: 'Scrivi una nuova nota...', analisis_comportamiento: 'ANALISI COMPORTAMENTALE', analisis_inteligente: 'ANALISI INTELLIGENTE', centro_misiones: 'Centro Missioni', configurar: '⚙️ CONFIGURA', proxima_regla: 'Prossima Mestruazione', ovulacion_dia: 'Ovulazione', asignar_mision: 'Assegna Missione', asignar: 'ASSEGNA', abortar: 'ANNULLA', balance_disponible: 'Saldo disponibile', comida: 'CIBO', viajes: 'VIAGGI', ocio: 'SVAGO', distribucion_financiera: 'DISTRIBUZIONE FINANZIARIA', deuda: 'DEBITO', resumen_financiero: 'RIEPILOGO FINANZIARIO', ingreso: 'ENTRATE', movimientos_recientes: 'Movimenti Recenti', reiniciar_finanzas: '🔄 RESETTA FINANZE', config_salud: 'Configurazione Salute', ultimo_periodo: 'Primo giorno dell\'ultimo ciclo:', duracion_ciclo: 'Durata del ciclo (giorni):', duracion_regla: 'Durata delle mestruazioni (giorni):', cerrar: 'CHIUDI', registrar_movimiento: 'REGISTRA MOVIMENTO', cancelar: 'ANNULLA', estado_emocional: 'Stato Emozionale', feliz: 'Felice', tranquilo: 'Tranquillo', ansiedad: 'Ansia', depresion: 'Depressione', sueno: 'Sonno', inhala: 'Inspira... Trattieni... Espira', salud_fisica: 'Salute Fisica', como_te_sientes: 'Come ti senti oggi? (1-5)', medicacion: 'Farmaci', actividad_fisica: 'Attività Fisica', otro: 'Altro', estado_sentimental: 'Stato Sentimentale', seleccionar: 'Seleziona...', soltero: 'Single', en_relacion: 'In una relazione', complicado: 'Complicato', buscando: 'In cerca', guardar_registro: 'SALVA REGISTRO', ahorrar: 'Risparmia', progreso: 'PROGRESSO', inicio: 'Inizio', en_progreso: 'In corso', activo: 'Attivo', vida_personal: 'Vita Personale', estudios: '📚 STUDI', emprendimiento: '💼 IMPRENDITORIA', guardar_progreso: 'SALVA PROGRESSO',
            dash_poder: 'DASHBOARD DI POTERE', sis_adaptativo: 'SISTEMA ADATTIVO', prod_diaria: 'PRODUTTIVITÀ GIORNALIERA', act_fisica_small: 'ATTIVITÀ FISICA', gestion_diaria: 'GESTIONE GIORNALIERA', ideas_record: 'IDEE E PROMEMORIA', reg_diarios: 'REGISTRI GIORNALIERI', gym: 'Palestra', caminar: 'Camminare', padel: 'Padel', tenis: 'Tennis', run: 'Corsa',
            fb_ansiedad: "😰 Picco di tensione rilevato. Avvio protocollo di respirazione 4-4-4.",
            fb_depresion: "😔 Fai una piccola azione oggi. Inizia con qualcosa di semplice: bevi acqua o fai un po' di stretching.",
            fb_sueno: "😴 Dai priorità al riposo oggi. Riduci gli stimoli digitali 1 ora prima di dormire.",
            fb_feliz: "😊 Energia a livelli ottimali! Sfrutta questo stato per le tue missioni critiche.",
            fb_equilibrado: "😌 Stato equilibrato. Mantieni questo centro.",
            turno_hoy: "TURNO DI OGGI:",
            mensaje_dia: "Ogni piccola azione oggi costruisce la tua versione più forte.",
            turno_manana: "Mattina",
            turno_tarde: "Pomeriggio",
            turno_noche: "Notte",
            turno_libre: "Libero",
            sin_turno: "Nessun turno"
        }
    };

    window.t = function (clave) {
        const idioma = localStorage.getItem("idioma") || "es";
        return (traducciones[idioma] && traducciones[idioma][clave]) ? traducciones[idioma][clave] : (traducciones["es"][clave] || clave);
    };

    window.aplicarIdioma = function () {
        try {
            const idiomaGuardado = localStorage.getItem("idioma") || "es";
            const idioma = traducciones[idiomaGuardado] ? idiomaGuardado : "es"; // Fallback seguro
            
            document.documentElement.lang = idioma;

            document.querySelectorAll("[data-i18n]").forEach(el => {
                const key = el.getAttribute("data-i18n");
                const trad = traducciones[idioma][key] || traducciones["es"][key] || key;
                if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
                    el.placeholder = trad;
                } else {
                    el.textContent = trad;
                }
            });
        } catch (e) {
            console.error("Error al aplicar idioma:", e);
        }
    };

    window.cambiarIdioma = function () {
        const selector = document.getElementById('lang-selector');
        if (selector) {
            localStorage.setItem("idioma", selector.value);
            aplicarIdioma();
        }
    };

    window.obtenerFechaActual = function (date = new Date()) {
        return formatoFecha(date);
    };

    window.actualizarFechasUI = function () {
        const d = new Date(fechaContexto + 'T12:00:00'); // Evitar problemas de zona horaria
        const dateStr = obtenerFechaActual(d);
        const elD = document.getElementById('current-date');
        const elA = document.getElementById('mission-date');
        const elF = document.getElementById('fecha-finanzas');
        const elL = document.getElementById('resumen-fecha-label');

        if (elD) elD.innerText = dateStr;
        if (elA) elA.innerText = dateStr;
        if (elF) elF.innerText = dateStr;
        if (elL) elL.innerText = dateStr.toUpperCase();
    };

    window.actualizarContextoGlobal = function () {
        actualizarFechasUI();
        if (window.actualizarUIFinanzas) actualizarUIFinanzas();
        if (window.actualizarResumenDiario) actualizarResumenDiario();
        if (window.cargarEstadoVidaPersonal) cargarEstadoVidaPersonal();
        if (window.renderListaMisiones) {
            renderListaMisiones(fechaContexto);
        }

        // --- LOGICA INTELIGENTE DE TURNOS ---
        const turnoActual = window.analizarTurnoHoy ? window.analizarTurnoHoy() : null;

        // Fase 2: Dashboard Visual
        const turnoCard = document.getElementById("turno-dashboard-card");
        const turnoTipo = document.getElementById("turno-dashboard-tipo");
        const turnoMsg = document.getElementById("turno-dashboard-msg");

        if (turnoCard && turnoTipo && turnoMsg) {
            if (turnoActual) {
                turnoCard.style.display = "block";
                turnoTipo.innerText = turnoActual.toUpperCase();

                if (turnoActual === "mañana") turnoMsg.innerText = "Hoy tu prioridad es ejecutar temprano.";
                if (turnoActual === "tarde") turnoMsg.innerText = "Prepara el terreno y ejecuta con fuerza esta tarde.";
                if (turnoActual === "noche") turnoMsg.innerText = "Hoy tu prioridad es mantener equilibrio y no sobrecargarte.";
                if (turnoActual === "libre") turnoMsg.innerText = "Recarga tu energía para los próximos desafíos.";
            } else {
                turnoCard.style.display = "none";
            }
        }

        // Fase 3: Misiones Placeholder
        const misionInput = document.getElementById("mision-texto");
        if (misionInput) {
            if (turnoActual === "noche") {
                misionInput.placeholder = "Sugiero tareas ligeras (estudio suave, planificación)...";
            } else if (turnoActual === "mañana") {
                misionInput.placeholder = "Sugiero tareas exigentes y críticas...";
            } else {
                misionInput.placeholder = "¿Qué hay que hacer?";
            }
        }
    };

    // --- NAVEGACIÓN ---
    window.mostrarFase = function (id) {
        document.querySelectorAll('section').forEach(s => s.classList.remove('active'));
        const fase = document.getElementById(id);

        // Control del footer de finanzas
        const footerFinanzas = document.getElementById('finanzas-footer');
        if (footerFinanzas) {
            footerFinanzas.style.display = (id === 'fase4') ? 'block' : 'none';
        }

        if (id === 'fase2') {
            if (window.analizarPatrones) window.analizarPatrones();
            if (window.actualizarResumenDiario) window.actualizarResumenDiario();
        }

        if (fase) {
            fase.classList.add('active');
            if (id === 'fase4' && window.actualizarVistaFinanzas) window.actualizarVistaFinanzas();
            if (id === 'fase3') {
                generarCalendario();
                actualizarPanelCiclo();
                actualizarContextoGlobal();
            }
            if (id === 'fase5' && window.cargarEstadoVidaPersonal) window.cargarEstadoVidaPersonal();
            if (id === 'fase7' && window.cargarProductividad) window.cargarProductividad();
            if (id === 'fase8' && window.cargarSportData) window.cargarSportData();
            if (id === 'fase9' && window.cargarCompras) window.cargarCompras();
            if (id === 'fase10' && window.renderNotas) window.renderNotas();
            if (id === 'fase_turnos' && window.cargarTurnoUI) window.cargarTurnoUI();
            actualizarFechasUI();
            window.scrollTo(0, 0);
        }
    };

    // --- LOGIN ---
    function manejarLogin() {
        const nombre = document.getElementById('user-name').value.trim();
        const generoObj = document.querySelector('input[name="gender"]:checked');

        if (nombre && generoObj) {
            // Eliminar mensaje de error si existía
            const errorMsg = document.getElementById('login-error-msg');
            if (errorMsg) errorMsg.remove();

            const genero = generoObj.value;
            idiomaActual = document.getElementById('lang-selector').value;
            localStorage.setItem("idioma", idiomaActual); // Guardar idioma al entrar

            document.getElementById('display-name').innerText = `Hoy decides quién quieres ser, ${nombre}`;

            const btnCiclo = document.getElementById('btn-ciclo');
            if (btnCiclo) {
                btnCiclo.style.display = (genero === 'F') ? 'block' : 'none';
                btnCiclo.onclick = () => {
                    mostrarFase('fase3');
                    if (!saludMemoria.ultimaRegla) {
                        abrirConfigCiclo();
                    }
                };
            }

            actualizarFechasUI();
            mostrarFase('fase2');
        } else {
            // Mostrar error visual y alert de respaldo
            let errorMsg = document.getElementById('login-error-msg');
            if (!errorMsg) {
                errorMsg = document.createElement('div');
                errorMsg.id = 'login-error-msg';
                errorMsg.style.color = '#ff4444';
                errorMsg.style.marginTop = '15px';
                errorMsg.style.fontSize = '0.9rem';
                errorMsg.style.fontWeight = 'bold';
                errorMsg.style.textAlign = 'center';
                document.getElementById('btn-entrar').insertAdjacentElement('beforebegin', errorMsg);
            }
            const msg = "⚠️ Ingresa tu nombre y selecciona tu género para entrar.";
            errorMsg.innerText = msg;
            alert(msg);
        }
    }

    // --- AGENDA & CALENDARIO ---
    window.sincronizarMisiones = function () {
        fetch(`/api/misiones`)
            .then(res => res.json())
            .then(data => {
                misionesCache = {};
                data.forEach(m => {
                    if (!misionesCache[m.fecha]) misionesCache[m.fecha] = [];
                    misionesCache[m.fecha].push(m);
                });
                generarCalendario();
            })
            .catch(err => {
                // Falla silenciosa, usamos fallback local para los puntitos del calendario
                generarCalendario();
            });
    };

    window.generarCalendario = function () {
        const grid = document.getElementById('calendar-grid');
        if (!grid) return;
        grid.innerHTML = '';

        const mes = fechaActual.getMonth();
        const anio = fechaActual.getFullYear();
        
        if (document.getElementById('calendar-month-year')) {
            const idioma = localStorage.getItem("idioma") || "es";
            const nombreMes = new Intl.DateTimeFormat(idioma, { month: 'long' }).format(fechaActual);
            document.getElementById('calendar-month-year').innerText = `${nombreMes.toUpperCase()} ${anio}`;
        }

        const totalDias = new Date(anio, mes + 1, 0).getDate();
        const primerDia = new Date(anio, mes, 1).getDay();
        const desfase = (primerDia === 0) ? 6 : primerDia - 1;

        for (let i = 0; i < desfase; i++) {
            const d = document.createElement('div');
            d.className = 'calendar-day empty';
            grid.appendChild(d);
        }

        for (let dia = 1; dia <= totalDias; dia++) {
            const hoyStr = window.obtenerFechaClave(new Date());
            const esteDiaStr = obtenerFechaClave(new Date(anio, mes, dia));

            const d = document.createElement('div');
            const hasMission = (misionesCache[esteDiaStr]?.length > 0) || (nasmi_misiones_local[esteDiaStr]?.length > 0);
            d.className = 'calendar-day' + (hasMission ? ' has-event' : '');
            d.innerText = dia;

            if (esteDiaStr === fechaContexto) {
                d.classList.add('selected');
            }
            if (esteDiaStr === hoyStr) {
                d.classList.add('today-active');
            }

            const infoCiclo = getEstadoCiclo(new Date(anio, mes, dia));
            if (infoCiclo.fase) {
                d.classList.add(`cycle-${infoCiclo.fase}`);
                if (infoCiclo.icon) {
                    const iconSpan = document.createElement('span');
                    iconSpan.className = 'day-icon';
                    iconSpan.innerText = infoCiclo.icon;
                    d.appendChild(iconSpan);
                }
            }

            d.onclick = () => abrirDia(dia);
            grid.appendChild(d);
        }


    };

    window.cambiarMes = function (delta) {
        fechaActual.setMonth(fechaActual.getMonth() + delta);
        generarCalendario();
    };

    // --- ENGINE DE CICLO ---
    function getEstadoCiclo(fecha) {
        if (!saludMemoria.ultimaRegla) return { fase: null, icon: null };
        const inicioBase = new Date(saludMemoria.ultimaRegla + 'T00:00:00');
        fecha.setHours(0, 0, 0, 0);
        const milisegundosPorDia = 24 * 60 * 60 * 1000;
        const diffTotal = Math.floor((fecha - inicioBase) / milisegundosPorDia);
        const numCiclos = Math.floor(diffTotal / saludMemoria.duracionCiclo);
        const inicioCicloActual = new Date(inicioBase);
        inicioCicloActual.setDate(inicioBase.getDate() + (numCiclos * saludMemoria.duracionCiclo));
        const diaDelCiclo = Math.floor((fecha - inicioCicloActual) / milisegundosPorDia) + 1;
        if (diaDelCiclo >= 1 && diaDelCiclo <= saludMemoria.duracionRegla) return { fase: 'period', icon: '🩸' };
        const ovulacion = Math.floor(saludMemoria.duracionCiclo / 2);
        if (diaDelCiclo === ovulacion) return { fase: 'ovulation', icon: '⭐' };
        if (diaDelCiclo >= ovulacion - 3 && diaDelCiclo <= ovulacion + 2) return { fase: 'fertile', icon: '🌿' };
        return { fase: null, icon: null };
    }

    window.actualizarPanelCiclo = function () {
        const panel = document.getElementById('cycle-status-panel');
        if (!panel) return;
        const generoObj = document.querySelector('input[name="gender"]:checked');
        const genero = generoObj ? generoObj.value : 'O';
        if (genero !== 'F') { panel.style.display = 'none'; return; }
        panel.style.display = 'block';
        if (!saludMemoria.ultimaRegla) {
            document.getElementById('fase-actual').innerText = 'Sin Configurar';
            document.getElementById('fase-actual').className = 'fase-badge';
            document.getElementById('label-proxima-regla').innerText = '--';
            document.getElementById('label-proxima-ovulacion').innerText = '--';
            return;
        }
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        const inicioBase = new Date(saludMemoria.ultimaRegla + 'T00:00:00');
        const diffTotal = Math.floor((hoy - inicioBase) / (24 * 60 * 60 * 1000));
        const numCiclos = Math.floor(diffTotal / saludMemoria.duracionCiclo);
        const inicioCicloActual = new Date(inicioBase);
        inicioCicloActual.setDate(inicioBase.getDate() + (numCiclos * saludMemoria.duracionCiclo));
        const diaActual = Math.floor((hoy - inicioCicloActual) / (24 * 60 * 60 * 1000)) + 1;
        const proximaRegla = new Date(inicioCicloActual);
        proximaRegla.setDate(inicioCicloActual.getDate() + saludMemoria.duracionCiclo);
        const diasParaRegla = Math.ceil((proximaRegla - hoy) / (24 * 60 * 60 * 1000));
        const ovulacion = new Date(inicioCicloActual);
        ovulacion.setDate(inicioCicloActual.getDate() + Math.floor(saludMemoria.duracionCiclo / 2));
        let diasParaOvulacion = Math.ceil((ovulacion - hoy) / (24 * 60 * 60 * 1000));
        if (diasParaOvulacion < 0) diasParaOvulacion += saludMemoria.duracionCiclo;
        document.getElementById('label-proxima-regla').innerText = `${diasParaRegla} días`;
        document.getElementById('label-proxima-ovulacion').innerText = `${diasParaOvulacion} días`;
        const faseBadge = document.getElementById('fase-actual');
        faseBadge.className = 'fase-badge';
        if (diaActual <= saludMemoria.duracionRegla) {
            faseBadge.innerText = t('fase_menstrual'); faseBadge.classList.add('badge-menstruacion');
        } else if (diaActual < Math.floor(saludMemoria.duracionCiclo / 2) - 1) {
            faseBadge.innerText = t('fase_folicular'); faseBadge.classList.add('badge-folicular');
        } else if (diaActual <= Math.floor(saludMemoria.duracionCiclo / 2) + 1) {
            faseBadge.innerText = t('ovulacion'); faseBadge.classList.add('badge-ovulatoria');
        } else {
            faseBadge.innerText = t('fase_lutea'); faseBadge.classList.add('badge-lutea');
        }
    };

    window.abrirConfigCiclo = function () {
        const modal = document.getElementById('modal-ciclo');
        if (modal) {
            modal.style.display = 'flex';
            document.getElementById('config-ultimo-periodo').value = saludMemoria.ultimaRegla || "";
            document.getElementById('config-duracion-ciclo').value = saludMemoria.duracionCiclo;
            document.getElementById('config-duracion-regla').value = saludMemoria.duracionRegla;
        }
    };

    window.cerrarConfigCiclo = function () {
        const modal = document.getElementById('modal-ciclo');
        if (modal) modal.style.display = 'none';
    };

    window.guardarConfigSalud = function () {
        const fecha = document.getElementById('config-ultimo-periodo').value;
        const dur = parseInt(document.getElementById('config-duracion-ciclo').value);
        const reg = parseInt(document.getElementById('config-duracion-regla').value);
        if (!fecha || isNaN(dur) || isNaN(reg)) return;
        saludMemoria = { ultimaRegla: fecha, duracionCiclo: dur, duracionRegla: reg };
        localStorage.setItem('nasmi_salud', JSON.stringify(saludMemoria));
        cerrarConfigCiclo(); generarCalendario(); actualizarPanelCiclo();
    };

    window.verificarAlertasCiclo = function () {
        if (!saludMemoria.ultimaRegla) return;
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        const inicioBase = new Date(saludMemoria.ultimaRegla + 'T00:00:00');
        const diffTotal = Math.floor((hoy - inicioBase) / (24 * 60 * 60 * 1000));
        const numCiclos = Math.floor(diffTotal / saludMemoria.duracionCiclo);
        const inicioSiguiente = new Date(inicioBase);
        inicioSiguiente.setDate(inicioBase.getDate() + ((numCiclos + 1) * saludMemoria.duracionCiclo));
        const diffSiguiente = Math.ceil((inicioSiguiente - hoy) / (24 * 60 * 60 * 1000));
        if (diffSiguiente === 2) alert("🩸 NASMI Health: Tu ciclo se acerca (2 días restantes). Prepárate.");
        const ovHoy = Math.floor(saludMemoria.duracionCiclo / 2);
        const inicioActual = new Date(inicioBase);
        inicioActual.setDate(inicioBase.getDate() + (numCiclos * saludMemoria.duracionCiclo));
        const diaActual = Math.floor((hoy - inicioActual) / (24 * 60 * 60 * 1000)) + 1;
        if (diaActual === ovHoy) alert("⭐ NASMI Health: Hoy es tu día de ovulación. Potencial máximo de fertilidad.");
    };

    window.abrirDia = function (dia) {
        diaSeleccionado = dia;

        const d = new Date(fechaActual.getFullYear(), fechaActual.getMonth(), dia);
        fechaContexto = obtenerFechaClave(d);

        // ✅ AHORA SÍ
        if (window.cargarMisiones) window.cargarMisiones(fechaContexto);

        actualizarContextoGlobal();
        generarCalendario();

        if (window.renderListaMisiones) window.renderListaMisiones(fechaContexto);

        const form = document.getElementById('form-mision');
        if (form) {
            form.style.display = "block";
            document.getElementById('form-mision-titulo').innerText = `Misión: Día ${dia}`;
        }
    };

    window.registrarMision = function () {
        const texto = document.getElementById('mision-texto').value; const hora = document.getElementById('mision-hora').value;
        if (!texto) return;

        fetch(`/api/misiones`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fecha: fechaContexto, texto: texto, hora: hora })
        })
            .then(res => res.json())
            .then(data => {
                console.log("Guardado en backend:", data);
                if (window.sincronizarMisiones) window.sincronizarMisiones();
                if (window.cargarMisiones) window.cargarMisiones(fechaContexto);
            })
            .catch(err => {
                // Silenciamos el error para que la app fluya en modo local sin quejas
                if (!nasmi_misiones_local[fechaContexto]) nasmi_misiones_local[fechaContexto] = [];
                const newId = Date.now();
                nasmi_misiones_local[fechaContexto].push({ id: newId, texto: texto, hora: hora, completada: false });
                localStorage.setItem('nasmi_misiones_local', JSON.stringify(nasmi_misiones_local));
                if (window.renderListaMisiones) window.renderListaMisiones(fechaContexto);
                generarCalendario();
            });

        // Programar notificación
        if (hora) {
            NotificacionesSeguras.programar("Misión NASMI", texto, fechaContexto, hora);
        }

        cerrarFormMision();
    };

    window.cerrarFormMision = function () { if (document.getElementById('form-mision')) document.getElementById('form-mision').style.display = "none"; };

    window.renderListaMisiones = function (dateKey) {
        const contenedor = document.getElementById('lista-misiones'); if (!contenedor) return;
        
        // --- INYECCIÓN DE RUTINAS BASE ---
        // Si no existe, está vacío o tiene IDs corruptos (Date.now() > 1000), forzamos reinicio.
        if (!nasmi_misiones_local[dateKey] || nasmi_misiones_local[dateKey].length === 0 || (nasmi_misiones_local[dateKey][0] && nasmi_misiones_local[dateKey][0].id > 1000)) {
            const rutinasBase = [
                { id: 1, texto: "Despertar", hora: "06:00", completada: false },
                { id: 2, texto: "Beber agua", hora: "06:05", completada: false },
                { id: 3, texto: "Tender la cama", hora: "06:10", completada: false },
                { id: 4, texto: "Movimiento / estiramiento", hora: "06:15", completada: false },
                { id: 5, texto: "Ducha rápida", hora: "06:30", completada: false },
                { id: 6, texto: "Desayunar", hora: "07:00", completada: false },
                { id: 7, texto: "Plan del día", hora: "07:15", completada: false },
                { id: 8, texto: "Trabajo / estudio profundo", hora: "08:00", completada: false },
                { id: 9, texto: "Seguir tareas importantes", hora: "10:30", completada: false },
                { id: 10, texto: "Pausa breve", hora: "11:30", completada: false },
                { id: 11, texto: "Almorzar", hora: "13:00", completada: false },
                { id: 12, texto: "Descanso corto", hora: "13:30", completada: false },
                { id: 13, texto: "Retomar trabajo / estudio", hora: "14:00", completada: false },
                { id: 14, texto: "Resolver pendientes", hora: "16:30", completada: false },
                { id: 15, texto: "Actividad física / caminar", hora: "18:00", completada: false },
                { id: 16, texto: "Ducha / relajarse", hora: "18:45", completada: false },
                { id: 17, texto: "Cena ligera", hora: "19:30", completada: false },
                { id: 18, texto: "Tiempo personal / familia", hora: "20:00", completada: false },
                { id: 19, texto: "Reflexión del día", hora: "21:00", completada: false },
                { id: 20, texto: "Preparar mañana", hora: "21:30", completada: false },
                { id: 21, texto: "Dormir", hora: "22:00", completada: false }
            ];
            nasmi_misiones_local[dateKey] = rutinasBase;
            localStorage.setItem('nasmi_misiones_local', JSON.stringify(nasmi_misiones_local));
            
            // Si el backend estaba dominando la vista pero estaba vacío o con ids raros, lo limpiamos para forzar lo local
            if (misionesCache[dateKey]) {
                misionesCache[dateKey] = []; 
            }
            if (window.actualizarResumenDiario) actualizarResumenDiario();
        }

        // Priorizar cache de backend, luego fallback local
        const misiones = (misionesCache[dateKey] && misionesCache[dateKey].length > 0) ? misionesCache[dateKey] : nasmi_misiones_local[dateKey] || [];
        contenedor.innerHTML = "";
        misiones.forEach(m => {
            contenedor.innerHTML += `<div class="mission-card ${m.completada ? 'completed' : ''}">
                <div class="mission-check" onclick="alternarMisionBackend(${m.id})"></div>
                <div class="mission-info"><span class="mission-title">${m.texto}</span><span class="mission-time">🕒 ${m.hora}</span></div>
                <button onclick="borrarMisionBackend(${m.id})" style="background:none; border:none; cursor:pointer;">🗑️</button></div>`;
        });
    };

    window.alternarMisionBackend = function (id) {
        // Toggle local optimista para respuesta inmediata
        const m = nasmi_misiones_local[fechaContexto]?.find(x => x.id === id);
        if (m) {
            m.completada = !m.completada;
            localStorage.setItem('nasmi_misiones_local', JSON.stringify(nasmi_misiones_local));
            renderListaMisiones(fechaContexto);
            if (window.actualizarResumenDiario) actualizarResumenDiario();
        }

        fetch(`/api/misiones/${id}/toggle`, { method: "PUT" })
            .catch(() => { /* Silencioso, ya manejado localmente */ });
    };

    window.borrarMisionBackend = function (id) {
        // Borrado local optimista
        if (nasmi_misiones_local[fechaContexto]) {
            nasmi_misiones_local[fechaContexto] = nasmi_misiones_local[fechaContexto].filter(x => x.id !== id);
            localStorage.setItem('nasmi_misiones_local', JSON.stringify(nasmi_misiones_local));
            if (window.generarCalendario) generarCalendario();
            renderListaMisiones(fechaContexto);
            if (window.actualizarResumenDiario) actualizarResumenDiario();
        }

        fetch(`/api/misiones/${id}`, { method: "DELETE" })
            .catch(() => { /* Silencioso */ });
    };

    // --- MÓDULO FINANZAS ---
    const cargarFinanzas = (key) => {
        try {
            const data = JSON.parse(localStorage.getItem(key));
            return Array.isArray(data) ? data : [];
        } catch (e) { return []; }
    };

    window.gastoRapido = function (categoria) {
        const monto = prompt(`¿Cuánto gastaste en ${categoria} ?`);
        if (!monto || isNaN(monto)) return;

        let gastos = cargarFinanzas("finanzas_gastos");
        gastos.push({
            monto: Number(monto),
            categoria: categoria,
            descripcion: "Gasto Rápido",
            fecha: new Date(fechaContexto + 'T12:00:00').toLocaleDateString(),
            fechaRaw: Date.now(),
            fechaClave: fechaContexto
        });

        localStorage.setItem("finanzas_gastos", JSON.stringify(gastos));
        mostrarNotificacion(t("gasto_reg"));
        if (window.actualizarUIFinanzas) window.actualizarUIFinanzas();
    };

    window.mostrarNotificacion = function (mensaje) {
        const toast = document.getElementById('nasmi-toast');
        if (toast) {
            toast.innerText = mensaje;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2500);
        }
    };

    window.agregarIngreso = function () {
        const monto = prompt(t("ingresos"));
        if (!monto || isNaN(monto)) return;
        const cat = prompt(t("otros"), t("otros"));
        const desc = prompt(t("detalle"), t("ingresos"));

        let ingresos = cargarFinanzas("finanzas_ingresos");
        ingresos.push({
            monto: Number(monto),
            categoria: cat || t("otros"),
            descripcion: desc || t("ingresos"),
            fecha: formatoFecha(new Date(fechaContexto + 'T12:00:00')),
            fechaRaw: Date.now(),
            fechaClave: fechaContexto
        });

        localStorage.setItem("finanzas_ingresos", JSON.stringify(ingresos));
        mostrarNotificacion("¡Ingreso registrado! +💰");
        if (window.actualizarUIFinanzas) window.actualizarUIFinanzas();
    };

    window.agregarGasto = function () {
        const monto = prompt(t("gastos"));
        if (!monto || isNaN(monto)) return;
        const cat = prompt("Categoría (Comida, Transporte, Salud, Ocio, Otros):", "Comida");
        const desc = prompt(t("detalle"), t("gastos"));

        let gastos = cargarFinanzas("finanzas_gastos");
        gastos.push({
            monto: Number(monto),
            categoria: cat || t("otros"),
            descripcion: desc || t("gastos"),
            fecha: formatoFecha(new Date(fechaContexto + 'T12:00:00')),
            fechaRaw: Date.now(),
            fechaClave: fechaContexto
        });

        localStorage.setItem("finanzas_gastos", JSON.stringify(gastos));
        mostrarNotificacion("Gasto registrado -💸");
        if (window.actualizarUIFinanzas) window.actualizarUIFinanzas();
    };

    window.agregarAhorro = function () {
        const monto = prompt(t("btn_ahorrar"));
        if (!monto || isNaN(monto)) return;
        const desc = prompt(t("detalle"), t("ahorro"));

        let ahorros = cargarFinanzas("finanzas_ahorros");
        ahorros.push({
            monto: Number(monto),
            categoria: t("ahorro"),
            descripcion: desc || t("ahorro"),
            fecha: formatoFecha(new Date(fechaContexto + 'T12:00:00')),
            fechaRaw: Date.now(),
            fechaClave: fechaContexto
        });

        localStorage.setItem("finanzas_ahorros", JSON.stringify(ahorros));
        mostrarNotificacion("Ahorro guardado 💰");
        if (window.actualizarUIFinanzas) window.actualizarUIFinanzas();
    };

    window.agregarDeuda = function () {
        const monto = prompt(t("deudas"));
        if (!monto || isNaN(monto)) return;
        const desc = prompt(t("detalle"), t("deudas"));

        let deudas = cargarFinanzas("finanzas_deudas");
        deudas.push({
            monto: Number(monto),
            categoria: t("deudas"),
            descripcion: desc || t("deudas"),
            fecha: formatoFecha(new Date(fechaContexto + 'T12:00:00')),
            fechaRaw: Date.now(),
            fechaClave: fechaContexto
        });

        localStorage.setItem("finanzas_deudas", JSON.stringify(deudas));
        if (window.actualizarUIFinanzas) window.actualizarUIFinanzas();
    };

    function initFinanzas() {
        window.actualizarUIFinanzas = function () {
            const ingresos = cargarFinanzas('finanzas_ingresos').filter(i => i.fechaClave === fechaContexto);
            const gastos = cargarFinanzas('finanzas_gastos').filter(g => g.fechaClave === fechaContexto);
            const ahorros = cargarFinanzas('finanzas_ahorros').filter(a => a.fechaClave === fechaContexto);
            const deudas = cargarFinanzas('finanzas_deudas').filter(d => d.fechaClave === fechaContexto);

            const sumar = (arr) => arr.reduce((acc, curr) => acc + (typeof curr === 'number' ? curr : (curr.monto || 0)), 0);

            const totalI = sumar(ingresos);
            const totalG = sumar(gastos);
            const totalA = sumar(ahorros);
            const totalD = sumar(deudas);
            const balance = totalI - totalG - totalA - totalD;

            // UI
            const elB = document.getElementById('total-balance');
            if (elB) {
                const prevBalance = parseFloat(elB.innerText.replace(/[^0-9.-]+/g, '')) || 0;
                const balanceStr = formatoMoneda(balance);

                if (elB.innerText !== balanceStr) {
                    elB.innerText = balanceStr;
                    const flashClass = balance >= prevBalance ? 'update-flash' : 'update-flash-neg';
                    elB.classList.add(flashClass);
                    setTimeout(() => elB.classList.remove('update-flash', 'update-flash-neg'), 800);
                }
                elB.style.color = balance < 0 ? "var(--danger)" : "var(--emerald)";
            }

            const setVal = (id, val, prefix = "") => {
                const el = document.getElementById(id);
                if (el) el.innerText = `${prefix}${formatoMoneda(val)}`;
            };

            setVal('gauge-value', balance);
            setVal('dist-ingresos', totalI, "+");
            setVal('dist-gastos', totalG, "-");
            setVal('dist-deuda', totalD, "-");
            setVal('pyramid-display', balance);
            setVal('res-ingresos', totalI);
            setVal('res-gastos', totalG, "-");
            setVal('res-ahorro', totalA, "-");

            const lista = document.getElementById('lista-movimientos');
            if (lista) {
                const todos = [
                    ...ingresos.map(m => ({ ...m, tipo: 'ingreso' })),
                    ...gastos.map(m => ({ ...m, tipo: 'gasto' })),
                    ...ahorros.map(m => ({ ...m, tipo: 'ahorro' })),
                    ...deudas.map(m => ({ ...m, tipo: 'deuda' }))
                ].sort((a, b) => (b.fechaRaw || 0) - (a.fechaRaw || 0)).slice(0, 5);

                    lista.innerHTML = todos.length === 0 ? `<p style="font-size:0.6rem; color:#444; text-align:center;">Sin movimientos</p>` :
                        todos.map(m => `
                            <div class="move-item">
                                <div class="move-info">
                                    <div class="move-dot ${m.tipo === 'ingreso' ? '' : 'neg'}"></div>
                                    <div>
                                        <div class="move-date">${m.fecha || 'Hoy'} • <span style="color:var(--emerald); opacity:0.8;">${m.categoria || 'Gral'}</span></div>
                                        <div class="move-desc">${m.descripcion || 'Sin descripción'}</div>
                                    </div>
                                </div>
                                <div class="move-amt ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">
                                    ${m.tipo === 'ingreso' ? '+' : '-'} ${formatoMoneda(m.monto || 0)}
                                </div>
                            </div>`
                        ).join('');
            }

            const progress = document.getElementById('balance-progress');
            const thumb = document.getElementById('balance-thumb');
            if (progress && thumb) {
                const max = Math.max(totalI, 1);
                const pct = Math.max(Math.min((balance / max) * 100, 100), 0);
                progress.style.width = `${pct}%`;
                thumb.style.left = `${pct}%`;
            }
            const gaugeFill = document.getElementById('gauge-fill');
            if (gaugeFill) {
                const max = Math.max(totalI, 1);
                const ratio = Math.max(Math.min(balance / max, 1), 0);
                gaugeFill.style.strokeDashoffset = 125.6 * (1 - ratio);
            }

            const text = document.getElementById('nasmi-message-text');
            const box = document.getElementById('nasmi-message-box');
            if (text && box) {
                document.getElementById('nasmi-message-text').innerText = t("bienvenido_fin");
                if (balance >= 0) { box.classList.remove('warning'); }
                else { box.classList.add('warning'); }
            }
            if (window.analizarPatrones) window.analizarPatrones();
            if (window.actualizarResumenDiario) window.actualizarResumenDiario();
        };

        window.actualizarVistaFinanzas = window.actualizarUIFinanzas;
        window.actualizarUIFinanzas();
    }

    window.reiniciarFinanzas = function () {
        if (confirm("¿Reiniciar todas las finanzas?")) {
            localStorage.setItem('finanzas_ingresos', "[]");
            localStorage.setItem('finanzas_gastos', "[]");
            localStorage.setItem('finanzas_ahorros', "[]");
            localStorage.setItem('finanzas_deudas', "[]");
            window.actualizarUIFinanzas();
        }
    };

    // --- VIDA PERSONAL: SISTEMA INTELIGENTE ---
    window.selectEmotion = function (emotion, icon) {
        currentEmotion = emotion;
        document.querySelectorAll('.emotion-btn').forEach(btn => btn.classList.remove('active'));
        if (event && event.currentTarget) event.currentTarget.classList.add('active');

        const feedback = document.getElementById('emotion-feedback');
        const breathing = document.getElementById('breathing-exercise');
        if (!feedback) return;
        feedback.style.display = 'block';
        if (breathing) breathing.style.display = 'none';

        if (emotion === 'Ansiedad') {
            feedback.innerText = t("fb_ansiedad");
            if (breathing) breathing.style.display = 'block';
        } else if (emotion === 'Depresión') {
            feedback.innerText = t("fb_depresion");
        } else if (emotion === 'Falta de Sueño') {
            feedback.innerText = t("fb_sueno");
        } else if (emotion === 'Feliz') {
            feedback.innerText = t("fb_feliz");
        } else {
            feedback.innerText = t("fb_equilibrado");
        }

        const turnoActual = window.analizarTurnoHoy ? window.analizarTurnoHoy() : null;
        if (turnoActual === 'noche' && (emotion === 'Ansiedad' || emotion === 'Depresión')) {
            feedback.innerHTML += "<br><span style='color:var(--gold); display:block; margin-top:8px;'>⚠️ Tu turno nocturno puede estar afectando tu estado. Prioriza descanso.</span>";
        }
    };

    window.analizarTurnoHoy = function () {
        const fecha = fechaContexto;
        const turnoData = JSON.parse(localStorage.getItem("nasmi_turnos")) || {};
        const turnoObj = turnoData[fecha];
        if (!turnoObj) return null;
        return turnoObj.turno;
    };

    window.setHealthRating = function (rating) {
        currentHealthRating = rating;
        document.querySelectorAll('.rating-dot').forEach((dot, idx) => {
            dot.classList.toggle('active', idx < rating);
        });
    };

    window.addMedication = function () {
        const name = document.getElementById('med-name').value;
        const time = document.getElementById('med-time').value;
        if (!name || !time) return;

        currentMeds.push({ name, time, notified: false });

        // Programar notificación
        NotificacionesSeguras.programar("Medicamento NASMI", `Es hora de tomar: ${name}`, fechaContexto, time);

        renderMeds();
        document.getElementById('med-name').value = "";
        document.getElementById('med-time').value = "";
    };

    function renderMeds() {
        const list = document.getElementById('meds-list');
        if (!list) return;
        list.innerHTML = currentMeds.map((m, idx) => `
            <div class="med-tag">
                💊 ${m.name} (${m.time})
                <span onclick="removeMed(${idx})" style="cursor:pointer; font-weight:bold;">×</span>
            </div>`
        ).join('');
    }

    window.removeMed = function (idx) {
        currentMeds.splice(idx, 1);
        renderMeds();
    };

    window.toggleActivity = function (activity) {
        const idx = currentActivities.indexOf(activity);
        if (idx > -1) currentActivities.splice(idx, 1);
        else currentActivities.push(activity);
        if (event && event.currentTarget) event.currentTarget.classList.toggle('active');
    };

    window.updateSentimentalQuestion = function (status) {
        const q = document.getElementById('sentimental-question');
        const a = document.getElementById('sentimental-answer');
        if (!q || !a) return;
        q.style.display = status ? 'block' : 'none';
        a.style.display = status ? 'block' : 'none';

        if (status === 'Soltero') q.innerText = "¿Estás enfocado en ti mismo hoy?";
        else if (status === 'En relación') q.innerText = "¿Qué te hace feliz en tu relación hoy?";
        else if (status === 'Complicado') q.innerText = "¿Qué es lo que más te preocupa de esta situación?";
        else if (status === 'Buscando') q.innerText = "¿Qué estás buscando realmente en alguien?";
    };

    window.savePersonalData = function () {
        const data = {
            fecha: formatoFecha(new Date(fechaContexto + 'T12:00:00')),
            emocion: currentEmotion,
            salud: currentHealthRating,
            medicamentos: currentMeds,
            actividades: currentActivities,
            sentimental: {
                estado: document.getElementById('sentimental-status') ? document.getElementById('sentimental-status').value : '',
                respuesta: document.getElementById('sentimental-answer') ? document.getElementById('sentimental-answer').value : ''
            }
        };

        let historia = JSON.parse(localStorage.getItem('vida_personal')) || {};
        historia[fechaContexto] = data;
        localStorage.setItem('vida_personal', JSON.stringify(historia));
        localStorage.setItem('nasmi_meds', JSON.stringify(currentMeds)); // Keep meds for persistence

        const feedback = document.getElementById('sentimental-feedback');
        if (feedback) {
            feedback.innerText = "✅ Guardado correctamente";
            feedback.style.display = "block";
        }
        analizarPatrones();
    };

    window.actualizarResumenDiario = function () {
        const sumGastos = document.getElementById('sum-gastos');
        const sumAnimo = document.getElementById('sum-animo');
        const sumActividad = document.getElementById('sum-actividad');
        const sumMisiones = document.getElementById('sum-misiones');
        const sumCrecimiento = document.getElementById('sum-crecimiento');
        if (!sumGastos) return;

        // Gastos y Finanzas
        const ingresosData = cargarFinanzas('finanzas_ingresos').filter(i => i.fechaClave === fechaContexto);
        const gastosData = cargarFinanzas('finanzas_gastos').filter(g => g.fechaClave === fechaContexto);
        const ahorrosData = cargarFinanzas('finanzas_ahorros').filter(a => a.fechaClave === fechaContexto);
        const deudasData = cargarFinanzas('finanzas_deudas').filter(d => d.fechaClave === fechaContexto);

        const sumar = (arr) => arr.reduce((acc, curr) => acc + (typeof curr === 'number' ? curr : (curr.monto || 0)), 0);

        const totalI = sumar(ingresosData);
        const totalG = sumar(gastosData);
        const totalA = sumar(ahorrosData);
        const totalD = sumar(deudasData);
        const balance = totalI - totalG - totalA - totalD;

        sumGastos.innerText = formatoMoneda(totalG);

        // Vida Personal y Deporte
        const vidaData = JSON.parse(localStorage.getItem('vida_personal')) || {};
        const hoyPersonal = vidaData[fechaContexto];
        const deporteData = JSON.parse(localStorage.getItem('nasmi_deporte')) || [];
        const hoyDeporte = deporteData.find(d => d.fecha === fechaContexto);

        let emocion = "--";
        let actividad = "--";

        if (hoyDeporte) {
            actividad = hoyDeporte.tipo;
        } else if (hoyPersonal && hoyPersonal.actividades && hoyPersonal.actividades.length > 0) {
            actividad = hoyPersonal.actividades.join(', ');
        }

        if (hoyPersonal) emocion = hoyPersonal.emocion || "--";

        sumAnimo.innerText = emocion;
        sumActividad.innerText = actividad;

        // Tareas y misiones (si se requiere texto global, aunque el UI no lo usa directamente)
        let tareasStr = "";

        // GUARDADO AUTOMÁTICO
        guardarResumenDiario({
            fecha: fechaContexto,
            gastos: totalG,
            ingresos: totalI,
            ahorro: totalA,
            balance: balance,
            estado_emocional: emocion,
            actividad: actividad,
            tareas: tareasStr
        });
    };

    window.cargarMisiones = function (fecha) {
        fetch(`/api/misiones/${fecha}`)
            .then(res => res.json())
            .then(data => {
                misionesCache[fecha] = data; // Guardamos en memoria local para sincronizar
                if (window.renderListaMisiones) window.renderListaMisiones(fecha);
            })
            .catch(() => {
                // Fallback: load from local storage
                if (window.renderListaMisiones) window.renderListaMisiones(fecha);
            });
    };

    window.guardarResumenDiario = function (resumen) {
        let historial = JSON.parse(localStorage.getItem("historial_diario")) || [];
        // eliminar duplicado del mismo día
        historial = historial.filter(item => item.fecha !== resumen.fecha);
        // agregar nuevo resumen
        historial.push(resumen);
        localStorage.setItem("historial_diario", JSON.stringify(historial));
        console.log("NASMI: Historial guardado automáticamente para", resumen.fecha);
    };

    window.verHistorial = function () {
        mostrarFase('fase6');
        renderHistorial();
        renderGraficoHistorial();
    };

    window.renderGraficoHistorial = function () {
        const wrapper = document.getElementById('historial-chart-wrapper');
        const path = document.getElementById('chart-path');
        const pointsGroup = document.getElementById('chart-points');
        const labelsGroup = document.getElementById('chart-labels');
        if (!wrapper || !path) return;

        const historial = JSON.parse(localStorage.getItem('historial_diario')) || [];
        if (historial.length < 2) {
            wrapper.style.display = 'none';
            return;
        }
        wrapper.style.display = 'block';

        // Ordenar por fecha (antiguo a reciente)
        const data = [...historial].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

        const balances = data.map(h => h.balance || 0);
        const minB = Math.min(...balances);
        const maxB = Math.max(...balances);
        const range = maxB - minB || 1;

        const coords = data.map((h, i) => ({
            x: (i / (data.length - 1)) * 100,
            y: 40 - ((h.balance - minB) / range) * 30 - 5
        }));

        // CURVA SUAVE (BEZIER)
        let d = `M ${coords[0].x}, ${coords[0].y}`;
        for (let i = 0; i < coords.length - 1; i++) {
            const curr = coords[i];
            const next = coords[i + 1];
            const mx = (curr.x + next.x) / 2;
            d += ` C ${mx},${curr.y} ${mx},${next.y} ${next.x},${next.y}`;
        }
        path.setAttribute('d', d);

        // ANIMACIÓN DE DIBUJO
        const length = path.getTotalLength();
        path.style.strokeDasharray = length;
        path.style.strokeDashoffset = length;
        path.getBoundingClientRect(); // trigger reflow
        path.style.transition = 'stroke-dashoffset 2s ease-in-out';
        path.style.strokeDashoffset = '0';

        // PUNTOS Y ETIQUETAS
        pointsGroup.innerHTML = "";
        labelsGroup.innerHTML = "";

        coords.forEach((c, i) => {
            const h = data[i];
            // Punto (Data Point)
            const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circle.setAttribute("cx", c.x);
            circle.setAttribute("cy", c.y);
            circle.setAttribute("r", "1.2");
            circle.setAttribute("fill", h.balance >= 0 ? "#00ff99" : "#ff4d4d");
            circle.setAttribute("stroke", "#fff");
            circle.setAttribute("stroke-width", "0.2");
            circle.style.cursor = "pointer";
            circle.style.transition = "all 0.3s";

            // Interacción: Ver valor
            circle.onmouseover = () => {
                circle.setAttribute("r", "2.5");
                circle.setAttribute("stroke-width", "0.5");
            };
            circle.onmouseout = () => {
                circle.setAttribute("r", "1.2");
                circle.setAttribute("stroke-width", "0.2");
            };

            const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
            title.textContent = `${h.fecha}: ${formatoMoneda(h.balance)}`;
            circle.appendChild(title);
            pointsGroup.appendChild(circle);

            // Etiquetas eje X (Fechas)
            if (i % Math.ceil(data.length / 4) === 0 || i === data.length - 1) {
                const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
                text.setAttribute("x", c.x);
                text.setAttribute("y", "45");
                text.setAttribute("text-anchor", i === 0 ? "start" : (i === data.length - 1 ? "end" : "middle"));
                text.setAttribute("fill", "#888");
                text.setAttribute("font-size", "2.5");
                text.style.fontFamily = "'Outfit', sans-serif";
                text.style.fontWeight = "600";

                const f = new Date(h.fecha + 'T12:00:00');
                const idioma = localStorage.getItem("idioma") || "es";
                const mesCorto = new Intl.DateTimeFormat(idioma, { month: 'short' }).format(f);
                text.textContent = `${f.getDate()} ${mesCorto}`;
                labelsGroup.appendChild(text);
            }
        });

        // Color según tendencia (último vs primero)
        const first = balances[0];
        const last = balances[balances.length - 1];
        path.setAttribute('stroke', last >= first ? '#00ff99' : '#ff4d4d');

        renderPrediccionFinanciera(data);
    };

    window.renderPrediccionFinanciera = function (data) {
        const container = document.getElementById('historial-prediccion');
        if (!container) return;

        if (data.length < 2) {
            container.style.display = 'none';
            return;
        }
        container.style.display = 'block';

        const last = data[data.length - 1].balance;
        const prev = data[data.length - 2].balance;
        const trend = last - prev;

        let msg = "";
        let color = "#00ff99";

        if (last < 0) {
            // SITUACIÓN CRÍTICA
            msg = "🚨 Atención: estás en negativo, revisa tus finanzas urgentemente";
            color = "#ff4d4d";
        } else if (trend < 0) {
            // BAJANDO PERO POSITIVO
            msg = "⚠️ Tu balance está bajando, controla tus gastos recientes";
            color = "var(--gold)";
        } else if (trend > 0) {
            // MEJORANDO
            msg = "✨ Tu situación está mejorando, ¡sigue así!";
            color = "#00ff99";
        } else {
            // ESTABLE
            msg = "😌 Tu situación financiera se mantiene estable.";
            color = "var(--gold)";
        }

        container.innerHTML = `<p style="color:${color}; font-size:0.75rem; font-style:italic; text-align:center; font-weight:600; line-height:1.4;">${msg}</p>`;
    };

    window.renderHistorial = function () {
        const contenedor = document.getElementById('historial-lista');
        if (!contenedor) return;

        const historial = JSON.parse(localStorage.getItem('historial_diario')) || [];
        // Ordenar del más reciente al más antiguo
        historial.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

        contenedor.innerHTML = "";

        if (historial.length === 0) {
            contenedor.innerHTML = `<p style="text-align:center; color:#555; margin-top:50px;">No hay registros históricos aún.</p>`;
            return;
        }

        const moodIcons = {
            'Feliz': '😊',
            'Tranquilo': '😌',
            'Ansiedad': '😰',
            'Depresión': '😔',
            'Falta de Sueño': '😴'
        };

        historial.forEach(h => {
            const fechaObj = new Date(h.fecha + 'T12:00:00');
            const fechaStr = formatoFecha(fechaObj);

            const isNegative = h.balance < 0;
            const icon = moodIcons[h.estado_emocional] || '✨';

            contenedor.innerHTML += `
                <div class="historial-card">
                    <div class="h-card-header">
                        <span class="h-card-date">${fechaStr}</span>
                        <div class="h-card-mood">
                            <span>${icon}</span>
                            <span>${t(h.estado_emocional.toLowerCase().replace(/ /g, '_')) || h.estado_emocional || '--'}</span>
                        </div>
                    </div>
                    <div class="h-card-body">
                        <div class="h-stat-group">
                            <span class="h-stat-label" data-i18n="gastos">${t("gastos")}</span>
                            <span class="h-stat-value expense">${formatoMoneda(h.gastos || 0)}</span>
                        </div>
                        <div class="h-stat-group" style="text-align: right;">
                            <span class="h-stat-label" data-i18n="balance_disponible">Balance</span>
                            <span class="h-stat-value ${isNegative ? 'balance-neg' : 'balance-pos'}">
                                ${isNegative ? '-' : '+'} ${formatoMoneda(Math.abs(h.balance || 0))}
                            </span>
                        </div>
                    </div>
                </div>`;
        });
    };

    window.generarRecomendacion = function () {
        const content = document.getElementById('recommendation-content');
        if (!content) return;

        const historial = JSON.parse(localStorage.getItem('historial_diario')) || [];
        // Datos de hoy (o del último registro)
        const data = [...historial].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        const hoy = data[0] || {};

        // Promedio de gastos para contexto
        const totalGastos = historial.reduce((acc, curr) => acc + (curr.gastos || 0), 0);
        const promedioGastos = historial.length > 0 ? totalGastos / historial.length : 0;

        let recomendacion = t("recom_0") || "Planifica tu día para maximizar tu poder. 🚀";

        const turnoActual = window.analizarTurnoHoy ? window.analizarTurnoHoy() : null;

        if (turnoActual === "mañana") {
            recomendacion = "Empieza fuerte. Prioriza tareas importantes temprano.";
        } else if (turnoActual === "tarde") {
            recomendacion = "Organiza tu mañana y ejecuta en la tarde.";
        } else if (turnoActual === "noche") {
            recomendacion = "Protege tu energía. Prioriza descanso y tareas ligeras.";
        } else if (turnoActual === "libre") {
            recomendacion = "Día libre. Invierte en ti, crecimiento o descanso.";
        } else {
            // Jerarquía de reglas (priorizando urgencia) si no hay turno o no sobreescribe
            if (hoy.gastos > promedioGastos * 1.5) {
                recomendacion = t("recom_1") || "Hoy evita gastos innecesarios, mantén tu disciplina financiera. 💸";
            } else if (hoy.estado_emocional === 'Ansiedad' || hoy.estado_emocional === 'Depresión' || hoy.estado_emocional === 'Falta de Sueño') {
                recomendacion = t("recom_2") || "Tómate un momento para respirar profundo y reducir el estrés acumulado. 🧘";
            } else if (hoy.actividad === "--") {
                recomendacion = t("recom_3") || "Realiza una actividad ligera hoy (caminar, gym) para reactivar tu energía. 🚶";
            } else if ((hoy.balance || 0) > 0) {
                recomendacion = t("recom_4") || "Buen trabajo hoy, intenta ahorrar una parte de tu balance actual. 💰";
            }
        }

        content.innerText = recomendacion;
    };

    window.analizarComportamiento = function () {
        generarRecomendacion(); // Actualizar recomendación diaria
        const card = document.getElementById('behavior-card');
        const content = document.getElementById('behavior-content');
        if (!card || !content) return;

        const historial = JSON.parse(localStorage.getItem('historial_diario')) || [];
        if (historial.length === 0) {
            card.style.display = 'none';
            return;
        }

        let insights = [];

        // Obtenemos el registro más reciente para las reglas
        const data = [...historial].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        const hoy = data[0];

        // Definimos "gastos altos" como 20% por encima del promedio histórico
        const totalGastos = historial.reduce((acc, curr) => acc + (curr.gastos || 0), 0);
        const promedioGastos = totalGastos / historial.length;
        const esGastoAlto = hoy.gastos > (promedioGastos * 1.2);
        const esGastoBajo = hoy.gastos < (promedioGastos * 0.8);

        // Regla 1: Ansiedad y Gastos Altos
        if (hoy.estado_emocional === 'Ansiedad' && esGastoAlto) {
            insights.push("⚠️ <b>Patrón detectado:</b> Estás gastando más en momentos de ansiedad. Intenta una pausa de respiración antes de comprar.");
        }

        // Regla 2: Feliz y Gastos Bajos
        if (hoy.estado_emocional === 'Feliz' && esGastoBajo) {
            insights.push("✨ <b>¡Excelente!</b> Tus emociones positivas te ayudan a mantener un mejor control de tus gastos hoy.");
        }

        // Regla 3: Inactividad y Gastos Altos
        if (hoy.actividad === "--" && esGastoAlto) {
            insights.push("🛋️ <b>Aviso:</b> Los días sin actividad física tiendes a gastar más. ¡Activa tu cuerpo para activar tu control!");
        }

        // Regla 4: Actividad y Balance Mejora
        if (hoy.actividad !== "--" && (hoy.balance || 0) > 0) {
            insights.push("💪 <b>Correlación:</b> La actividad física de hoy está mejorando notablemente tu control financiero.");
        }

        if (insights.length > 0) {
            card.style.display = 'block';
            content.innerHTML = insights.slice(0, 2).map(i => `<p style="margin-bottom:8px;">${i}</p>`).join('');
        } else {
            card.style.display = 'none';
        }
    };

    window.analizarPatrones = function () {
        analizarComportamiento(); // Integrar el nuevo análisis
        const card = document.getElementById('insight-card');
        const content = document.getElementById('insight-content');
        if (!card || !content) return;

        const gastos = cargarFinanzas("finanzas_gastos");
        const ingresos = cargarFinanzas("finanzas_ingresos");
        const vidaData = JSON.parse(localStorage.getItem('vida_personal')) || {};
        const hoyPersonal = vidaData[fechaContexto];

        let insights = [];

        // Regla 1: Ansiedad y Gastos Altos (más de 2 gastos hoy)
        const gastosHoy = gastos.filter(g => g.fecha === new Date().toLocaleDateString());
        if (hoyPersonal && hoyPersonal.emocion === 'Ansiedad' && gastosHoy.length > 2) {
            insights.push("⚠️ <b>Patrón detectado:</b> Estás gastando más en momentos de ansiedad. Intenta una pausa de respiración antes de comprar.");
        }

        // Regla 2: Gym y Emoción Positiva
        if (hoyPersonal && hoyPersonal.actividades && hoyPersonal.actividades.includes('Gym') && hoyPersonal.emocion === 'Feliz') {
            insights.push("✨ <b>¡Sigue así!</b> El ejercicio está mejorando notablemente tu estado emocional hoy.");
        }

        // Regla 3: Energía Baja y Gastos
        if (hoyPersonal && hoyPersonal.salud <= 2 && gastosHoy.length > 0) {
            insights.push("🚨 <b>Aviso:</b> Estás tomando decisiones financieras con baja energía. Podrías arrepentirte mañana.");
        }

        // Regla 4: Ahorro Positivo
        const ahorros = cargarFinanzas("finanzas_ahorros");
        if (ahorros.length > 0) {
            const totalAhorro = ahorros.reduce((acc, curr) => acc + (curr.monto || 0), 0);
            if (totalAhorro > 0) {
                insights.push("📈 <b>Progreso:</b> Estás construyendo una base de estabilidad financiera sólida.");
            }
        }

        if (insights.length > 0) {
            card.style.display = 'block';
            content.innerHTML = insights.map(i => `<p style="margin-bottom:8px;">${i}</p>`).join('');
        } else {
            card.style.display = 'none';
        }
    };

    function cargarEstadoVidaPersonal() {
        const historia = JSON.parse(localStorage.getItem('vida_personal')) || {};
        const data = historia[fechaContexto];

        currentMeds = JSON.parse(localStorage.getItem('nasmi_meds')) || [];
        renderMeds();

        if (data) {
            if (data.emocion) selectEmotion(data.emocion);
            if (data.salud) setHealthRating(data.salud);
            if (data.sentimental) {
                const estado = data.sentimental.estado;
                const respuesta = data.sentimental.respuesta;

                const select = document.getElementById('sentimental-status');
                const input = document.getElementById('sentimental-answer');

                if (select) select.value = estado;

                updateSentimentalQuestion(estado);

                if (input) input.value = respuesta || "";

                const feedback = document.getElementById('sentimental-feedback');
                if (feedback && respuesta) {
                    feedback.innerText = "💬 Respuesta guardada: " + respuesta;
                    feedback.style.display = "block";
                }
            }
        }
    }

    function verificarMedicamentos() {
        const ahora = new Date();
        const horaActual = ahora.getHours().toString().padStart(2, '0') + ":" + ahora.getMinutes().toString().padStart(2, '0');

        currentMeds.forEach(m => {
            if (m.time === horaActual && !m.notified) {
                alert(`⚠️ RECORDATORIO NASMI: Es hora de tu medicamento: ${m.name}`);
                m.notified = true;
                localStorage.setItem('nasmi_meds', JSON.stringify(currentMeds));
            }
        });
    }

    // --- AUXILIARES GLOBALES ---
    window.respaldarDatos = function () {
        if (window.cargarMisiones) window.cargarMisiones(fechaContexto);
        const backup = {
            salud: saludMemoria,
            vida_personal: localStorage.getItem('vida_personal'),
            meds: localStorage.getItem('nasmi_meds'),
            finanzas: {
                ingresos: localStorage.getItem('finanzas_ingresos'),
                gastos: localStorage.getItem('finanzas_gastos'),
                ahorros: localStorage.getItem('finanzas_ahorros'),
                deudas: localStorage.getItem('finanzas_deudas')
            }
        };
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup));
        const dl = document.createElement('a');
        dl.setAttribute("href", dataStr);
        dl.setAttribute("download", "NASMI_Respaldo_Completo.json");
        dl.click();
    };

    window.restaurarDatos = function () {
        const input = document.createElement('input');
        input.type = 'file';
        input.onchange = e => {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onload = event => {
                try {
                    const data = JSON.parse(event.target.result);
                    if (data.agenda) localStorage.setItem('nasmi_agenda', JSON.stringify(data.agenda));
                    if (data.salud) localStorage.setItem('nasmi_salud', JSON.stringify(data.salud));
                    if (data.vida_personal) localStorage.setItem('vida_personal', data.vida_personal);
                    if (data.meds) localStorage.setItem('nasmi_meds', data.meds);
                    if (data.finanzas) {
                        if (data.finanzas.ingresos) localStorage.setItem('finanzas_ingresos', data.finanzas.ingresos);
                        if (data.finanzas.gastos) localStorage.setItem('finanzas_gastos', data.finanzas.gastos);
                        if (data.finanzas.ahorros) localStorage.setItem('finanzas_ahorros', data.finanzas.ahorros);
                        if (data.finanzas.deudas) localStorage.setItem('finanzas_deudas', data.finanzas.deudas);
                    }
                    alert("Datos restaurados correctamente. Recargando...");
                    location.reload();
                } catch (err) {
                    alert("Error al procesar el archivo");
                }
            };
            reader.readAsText(file);
        };
        input.click();
    };

    window.saveProductivityData = function () {
        const estudio = document.getElementById('estudioInput').value.trim();
        const actividad_estudio = document.getElementById('actividadEstudio').value.trim();
        const progreso = document.getElementById('progreso').value;
        const idea_emprendimiento = document.getElementById('idea').value.trim();
        const estado = document.getElementById('estado').value;
        const accion = document.getElementById('accion').value.trim();

        const data = {
            fecha: fechaContexto,
            estudio: { tema: estudio, actividad: actividad_estudio, progreso: progreso },
            emprendimiento: { idea: idea_emprendimiento, estado: estado, accion: accion }
        };

        let registros = JSON.parse(localStorage.getItem("productividad")) || [];
        // Eliminar duplicado del mismo día
        registros = registros.filter(item => item.fecha !== data.fecha);
        // Añadir nuevo
        registros.push(data);
        localStorage.setItem("productividad", JSON.stringify(registros));

        alert("🚀 Progreso de productividad guardado.");
        mostrarResumenProductividad(data);
        actualizarResumenDiario();

        // Limpiar campos para una experiencia limpia
        document.getElementById("estudioInput").value = "";
        document.getElementById("actividadEstudio").value = "";
        document.getElementById("progreso").value = 0;
        document.getElementById("estudio-progreso-val").innerText = "0%";
        document.getElementById("idea").value = "";
        document.getElementById("estado").value = "Inicio";
        document.getElementById("accion").value = "";
    };

    window.mostrarResumenProductividad = function (data) {
        const contenedor = document.getElementById("resumenProductividad");
        if (!contenedor) return;

        contenedor.innerHTML = `
            <div class="card-resumen" style="background: linear-gradient(145deg, #0f0f0f, #1a1a1a); border-radius: 16px; padding: 20px; border: 1px solid rgba(0, 255, 136, 0.2); box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
                <h3 style="color: var(--gold); font-size: 0.75rem; letter-spacing: 2px; margin-bottom: 15px; text-transform: uppercase;">Resumen de hoy</h3>

                <div style="margin-bottom: 20px;">
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                        <span style="font-size: 1.1rem;">📚</span>
                        <span style="font-weight: 700; color: #fff; font-size: 0.9rem;">${data.estudio.tema || "Estudios"}</span>
                    </div>
                    <p style="font-size: 0.8rem; color: #aaa; line-height: 1.4; margin-bottom: 8px;">${data.estudio.actividad || "Sin actividad registrada"}</p>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="flex: 1; height: 4px; background: rgba(255,255,255,0.05); border-radius: 10px; overflow: hidden;">
                            <div style="width: ${data.estudio.progreso}%; height: 100%; background: var(--emerald);"></div>
                        </div>
                        <span style="font-size: 0.7rem; color: var(--emerald); font-weight: 700;">${data.estudio.progreso}%</span>
                    </div>
                </div>

                <div style="border-top: 1px solid rgba(255,255,255,0.05); padding-top: 15px;">
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                        <span style="font-size: 1.1rem;">💡</span>
                        <span style="font-weight: 700; color: #fff; font-size: 0.9rem;">${data.emprendimiento.idea || "Emprendimiento"}</span>
                    </div>
                    <p style="font-size: 0.8rem; color: var(--gold); font-weight: 600; margin-bottom: 4px;">Estado: ${data.emprendimiento.estado}</p>
                    <p style="font-size: 0.8rem; color: #aaa; line-height: 1.4;">${data.emprendimiento.accion || "Sin acción registrada hoy"}</p>
                </div>
            </div>`;
    };

    window.cargarProductividad = function () {
        let registros = JSON.parse(localStorage.getItem("productividad")) || [];
        // Usamos fechaContexto para que funcione con la navegación del Planner
        const data = registros.find(item => item.fecha === fechaContexto);

        if (data) {
            document.getElementById('estudioInput').value = data.estudio?.tema || "";
            document.getElementById('actividadEstudio').value = data.estudio?.actividad || "";
            document.getElementById('progreso').value = data.estudio?.progreso || 0;
            document.getElementById('estudio-progreso-val').innerText = (data.estudio?.progreso || 0) + "%";
            document.getElementById('idea').value = data.emprendimiento?.idea || "";
            document.getElementById('estado').value = data.emprendimiento?.estado || "Inicio";
            document.getElementById('accion').value = data.emprendimiento?.accion || "";
            mostrarResumenProductividad(data);
        } else {
            // Limpiar campos si no hay datos
            document.getElementById("estudioInput").value = "";
            document.getElementById("actividadEstudio").value = "";
            document.getElementById("progreso").value = 0;
            document.getElementById("estudio-progreso-val").innerText = "0%";
            document.getElementById("idea").value = "";
            document.getElementById("estado").value = "Inicio";
            document.getElementById("accion").value = "";
            const resProd = document.getElementById("resumenProductividad");
            if (resProd) resProd.innerHTML = "";
        }
    };

    window.onload = function () {
        cargarProductividad();
    };

    let selectedSportType = null;

    window.selectSport = function (btn, type) {
        document.querySelectorAll('.actividad-btn').forEach(b => b.classList.remove('activo'));
        btn.classList.add('activo');
        selectedSportType = type;
    };

    window.saveSportData = function () {
        if (!selectedSportType) {
            alert("Selecciona una actividad primero 🏃");
            return;
        }

        const data = {
            fecha: fechaContexto,
            tipo: selectedSportType
        };

        let registros = JSON.parse(localStorage.getItem("nasmi_deporte")) || [];
        registros = registros.filter(item => item.fecha !== data.fecha);
        registros.push(data);
        localStorage.setItem("nasmi_deporte", JSON.stringify(registros));

        alert("🏃 Actividad deportiva guardada.");
        mostrarResumenDeporte(data);
        actualizarResumenDiario();

        // Limpiar selección para feedback de "completado"
        document.querySelectorAll('.actividad-btn').forEach(b => b.classList.remove('activo'));
        selectedSportType = null;
    };

    window.mostrarResumenDeporte = function (data) {
        const contenedor = document.getElementById("resumenDeporte");
        if (!contenedor) return;

        const icons = {
            'Gym': '🏋️',
            'Caminar': '🚶',
            'Pádel': '🎾',
            'Tenis': '🏸',
            'Run': '🏃',
            'Otro': '✨'
        };

        contenedor.innerHTML = `
            <div class="card-resumen" style="background: linear-gradient(145deg, #0f0f0f, #1a1a1a); border-radius: 16px; padding: 20px; border: 1px solid rgba(0, 255, 136, 0.2); box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <div style="background: rgba(0,255,153,0.1); width: 45px; height: 45px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.5rem;">
                        ${icons[data.tipo] || '🏃'}
                    </div>
                    <div>
                        <h3 style="color: var(--gold); font-size: 0.7rem; letter-spacing: 2px; margin: 0; text-transform: uppercase;">Actividad de hoy</h3>
                        <p style="color: #fff; font-size: 1.1rem; font-weight: 700; margin: 4px 0 0 0;">${data.tipo}</p>
                    </div>
                </div>
            </div>`;
    };

    window.cargarSportData = function () {
        const registros = JSON.parse(localStorage.getItem("nasmi_deporte")) || [];
        const data = registros.find(item => item.fecha === fechaContexto);

        document.querySelectorAll('.actividad-btn').forEach(b => b.classList.remove('activo'));
        selectedSportType = null;

        if (data) {
            const btns = document.querySelectorAll('.actividad-btn');
            btns.forEach(b => {
                if (b.innerText.includes(data.tipo)) {
                    b.classList.add('activo');
                    selectedSportType = data.tipo;
                }
            });
            mostrarResumenDeporte(data);
        } else {
            const resDep = document.getElementById("resumenDeporte");
            if (resDep) resDep.innerHTML = "";
        }
    };

    // --- GESTIÓN DE TURNOS ---
    function guardarTurno(fecha, turno, inicio, fin) {
        let turnos = JSON.parse(localStorage.getItem("nasmi_turnos")) || {};
        turnos[fecha] = {
            turno: turno,
            inicio: inicio,
            fin: fin
        };
        localStorage.setItem("nasmi_turnos", JSON.stringify(turnos));
    }

    function cargarTurno(fecha) {
        let turnos = JSON.parse(localStorage.getItem("nasmi_turnos")) || {};
        return turnos[fecha] || null;
    }

    window.UI_guardarTurno = function () {
        const turno = document.getElementById("turno-tipo").value;
        const inicio = document.getElementById("turno-inicio").value;
        const fin = document.getElementById("turno-fin").value;

        guardarTurno(fechaContexto, turno, inicio, fin);

        const feedback = document.getElementById("turno-feedback");
        if (feedback) {
            feedback.innerText = "✅ Turno guardado correctamente";
            feedback.style.display = "block";
            setTimeout(() => { feedback.style.display = "none"; }, 3000);
        }

        if (window.renderSemanaTurnos) renderSemanaTurnos();
    };

    window.cargarTurnoUI = function () {
        const data = cargarTurno(fechaContexto);
        const selTurno = document.getElementById("turno-tipo");
        const inpInicio = document.getElementById("turno-inicio");
        const inpFin = document.getElementById("turno-fin");
        const feedback = document.getElementById("turno-feedback");

        if (feedback) feedback.style.display = "none";

        if (data) {
            if (selTurno) selTurno.value = data.turno || "mañana";
            if (inpInicio) inpInicio.value = data.inicio || "";
            if (inpFin) inpFin.value = data.fin || "";
        } else {
            if (selTurno) selTurno.value = "mañana";
            if (inpInicio) inpInicio.value = "";
            if (inpFin) inpFin.value = "";
        }

        if (window.renderSemanaTurnos) renderSemanaTurnos();
    };

    window.renderSemanaTurnos = function () {
        const contenedor = document.getElementById("lista-turnos-semana");
        if (!contenedor) return;
        contenedor.innerHTML = "";

        const turnos = JSON.parse(localStorage.getItem("nasmi_turnos")) || {};
        const baseDate = new Date(fechaContexto + 'T12:00:00');

        // Nombres locales por defecto si no existen en window.t
        const diasNombres = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
        const diasSemana = diasNombres.map(d => window.t ? (t(d.toLowerCase()) === d.toLowerCase() ? d : t(d.toLowerCase())) : d);
        const mesesNombres = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
        const meses = mesesNombres.map(m => window.t ? t(m) : m);

        for (let i = 0; i < 7; i++) {
            const tempDate = new Date(baseDate);
            tempDate.setDate(baseDate.getDate() + i);
            const dateStr = obtenerFechaClave(tempDate);

            const turnoData = turnos[dateStr];

            let htmlTurno = `<span style="color:#888; font-size:0.8rem;">Sin turno</span>`;
            if (turnoData) {
                if (turnoData.turno === "libre") {
                    htmlTurno = `<span style="color:var(--emerald); font-weight:bold; font-size:0.8rem;">Libre</span>`;
                } else {
                    htmlTurno = `<span style="color:var(--gold); font-weight:bold; font-size:0.8rem; text-transform:uppercase;">${turnoData.turno}</span> <span style="font-size:0.75rem; color:#aaa;">(${turnoData.inicio || '--:--'} - ${turnoData.fin || '--:--'})</span>`;
                }
            }

            const isToday = (i === 0);
            // Fallback por si la traducción de "de" no está
            const txtDe = window.t ? t("de") : "de";
            const fechaVisual = `${diasSemana[tempDate.getDay()] || diasNombres[tempDate.getDay()]} ${tempDate.getDate()} ${txtDe} ${meses[tempDate.getMonth()] || mesesNombres[tempDate.getMonth()]}`;

            contenedor.innerHTML += `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 10px; border-bottom:1px solid rgba(255,255,255,0.05); ${isToday ? 'background:rgba(0,255,136,0.05); border-radius:8px;' : ''}">
                    <span style="font-size:0.85rem; color:${isToday ? 'var(--emerald)' : '#ddd'}; font-weight:${isToday ? 'bold' : 'normal'};">${fechaVisual} ${isToday ? '(Seleccionado)' : ''}</span>
                    <div style="text-align:right;">${htmlTurno}</div>
                </div>
            `;
        }
    };

    // --- LISTA DE LA COMPRA ---
    let lista_compra = [];

    window.cargarListaCompra = function () {
        fetch(`/api/compras`)
            .then(res => res.json())
            .then(data => {
                lista_compra = data;
                renderListaCompra();
            });
    };

    window.renderListaCompra = function () {
        const container = document.getElementById('lista-compra-container');
        if (!container) return;

        container.innerHTML = "";

        lista_compra.forEach((item) => {
            const div = document.createElement('div');
            div.className = `compra-item ${item.comprado ? 'comprado' : ''}`;

            div.innerHTML = `
                <div class="compra-item-left">
                    <button class="compra-check-btn" onclick="marcarComprado(${item.id})">
                        ${item.comprado ? '✓' : ''}
                    </button>
                    <span class="compra-texto">${item.texto}</span>
                </div>
                <button class="compra-delete-btn" onclick="eliminarProducto(${item.id})">🗑️</button>
            `;
            container.appendChild(div);
        });
    };

    window.anadirProducto = function () {
        const input = document.getElementById('compra-input');
        const texto = input.value.trim();

        if (!texto) return;

        fetch(`/api/compras`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texto })
        }).then(() => {
            input.value = "";
            cargarListaCompra();
        });
    };

    window.marcarComprado = function (id) {
        fetch(`/api/compras/${id}`, {
            method: "PUT"
        }).then(cargarListaCompra);
    };

    window.eliminarProducto = function (id) {
        fetch(`/api/compras/${id}`, {
            method: "DELETE"
        }).then(cargarListaCompra);
    };



    // --- NOTAS SUELTAS ---
    let notas = JSON.parse(localStorage.getItem('notas')) || [];

    function guardarNotas() {
        localStorage.setItem('notas', JSON.stringify(notas));
    }

    window.renderNotas = function () {
        const container = document.getElementById('lista-notas-container');
        if (!container) return;

        container.innerHTML = "";

        notas.forEach((nota, index) => {
            const div = document.createElement('div');
            div.className = 'compra-item'; // Reutilizamos el estilo de las tarjetas

            div.innerHTML = `
                <div class="nota-item-content">
                    <span class="nota-texto">${nota.texto}</span>
                    <span class="nota-fecha">${nota.fecha}</span>
                </div>
                <button class="compra-delete-btn" onclick="eliminarNota(${index})">🗑️</button>
            `;
            container.appendChild(div);
        });
    };

    window.anadirNota = function () {
        const input = document.getElementById('nota-input');
        const texto = input.value.trim();

        if (texto) {
            notas.unshift({ texto: texto, fecha: fechaContexto }); // unshift para poner la más nueva arriba
            guardarNotas();
            input.value = "";
            renderNotas();
        }
    };

    window.eliminarNota = function (index) {
        notas.splice(index, 1);
        guardarNotas();
        renderNotas();
    };

    // --- LISTA DE LA COMPRA ---
    const listaID = "familia123";
    let compras = [];

    window.cargarCompras = function () {
        fetch(`/api/compras/${listaID}`)
            .then(res => res.json())
            .then(data => {
                compras = data;
                renderListaCompra();
            })
            .catch(err => console.error("Error al cargar compras:", err));
    };

    function guardarCompras() {
        fetch(`/api/compras/${listaID}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ lista: compras })
        }).catch(err => console.error("Error al guardar compras:", err));
    }

    window.cargarListaCompra = function () {
        cargarCompras();
    };

    window.anadirProducto = function () {
        const input = document.getElementById('compra-input');
        const texto = input.value.trim();

        if (!texto) return;

        compras.unshift({ texto: texto, comprado: false });
        guardarCompras();
        input.value = "";
        renderListaCompra();
    };

    window.eliminarProducto = function (index) {
        compras.splice(index, 1);
        guardarCompras();
        renderListaCompra();
    };

    window.marcarComprado = function(index) {
        compras[index].comprado = !compras[index].comprado;
        guardarCompras();
        renderListaCompra();
    };

    window.renderListaCompra = function () {
        const container = document.getElementById('lista-compra-container');
        if (!container) return;

        container.innerHTML = "";

        compras.forEach((item, index) => {
            const textStyle = item.comprado ? 'text-decoration: line-through; opacity: 0.5; color: #aaa;' : 'color: #fff;';
            container.innerHTML += `
                <div style="display:flex; justify-content:space-between; margin-bottom:10px; background:rgba(255,255,255,0.05); padding:10px; border-radius:8px; align-items:center;">
                    <div style="display:flex; align-items:center; gap:10px; cursor:pointer;" onclick="marcarComprado(${index})">
                        <input type="checkbox" ${item.comprado ? 'checked' : ''} style="cursor:pointer;" onclick="event.stopPropagation(); marcarComprado(${index})">
                        <span style="${textStyle}">${item.texto}</span>
                    </div>
                    <button onclick="eliminarProducto(${index})" style="background:transparent; border:none; color:#ff4444; cursor:pointer; font-size:1.1rem; padding:0 5px;">🗑️</button>
                </div>
            `;
        });
    };

    window.vaciarListaCompra = function() {
        if(confirm("¿Estás seguro de vaciar toda la lista?")) {
            compras = [];
            guardarCompras();
            renderListaCompra();
        }
    };

    // --- Carga Inicial de Splash Screen (Segura) ---
    // window.addEventListener("load", () => {
    //     setTimeout(() => {
    //         const splash = document.getElementById("splash-screen");
    //         if (splash) {
    //             splash.style.opacity = "0";
    //             setTimeout(() => {
    //                 splash.style.display = "none";
    //             }, 500);
    //         }
    //     }, 1500);
    // });

    document.addEventListener("DOMContentLoaded", () => {
        const splash = document.getElementById("splash-screen");
        if (splash) splash.style.display = "none";
    });

} catch (error) {
    console.error("ERROR CRÍTICO EN NASMI:", error);
}