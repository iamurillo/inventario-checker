/**
 * =============================================================================
 * APP.JS - Lógica Principal de la Aplicación
 * =============================================================================
 * 
 * Módulo principal que coordina todos los componentes del sistema de
 * revisión de inventarios. Maneja la inicialización, flujo de trabajo
 * del escaneo, actualización de UI y exportación de reportes.
 * 
 * @author Sistema Inventory Checker
 * @version 1.0.0
 */

// =============================================================================
// VARIABLES GLOBALES
// =============================================================================

// Instancias de los módulos
let inventoryData = null;  // Gestión de datos de inventario
let barcodeScanner = null; // Manejador del scanner

// Estado de la aplicación
let appState = {
    isReady: false,
    sessionStartTime: null,
    currentProduct: null,      // Producto actualmente en revisión
    isConfirmPending: false,   // Esperando confirmación de cantidad
    isDarkMode: true,          // Tema actual
    currentFilter: 'all',      // Filtro activo
    currentSort: 'time-desc',  // Ordenamiento activo
    searchTerm: '',            // Término de búsqueda
    soundEnabled: true         // Sonidos activados
};

// Timers
let clockInterval = null;
let sessionInterval = null;
let countDisplayTimeout = null;

// Contexto de audio para sonidos
let audioContext = null;

// =============================================================================
// INICIALIZACIÓN DE LA APLICACIÓN
// =============================================================================

/**
 * Inicializa toda la aplicación cuando el DOM está listo
 */
function initApp() {
    console.log('[INIT] Iniciando Inventory Checker...');

    // Inicializar módulo de datos
    inventoryData = new InventoryData();

    // Configurar reloj y timer de sesión
    initClock();
    initSessionTimer();

    // Configurar cargador de archivos
    initFileLoader();

    // Inicializar scanner de códigos de barras
    initBarcodeScanner();

    // Configurar eventos de UI
    initUIEvents();

    // Inicializar nuevas funcionalidades
    initThemeToggle();
    initSearchAndFilters();
    initKeyboardShortcuts();
    initAudioContext();

    // Actualizar estadísticas iniciales
    updateStats();

    // Restaurar tabla de registros si hay datos guardados
    if (inventoryData.hasData()) {
        restoreRecordsTable();
        updateStats();
        showNotification('Sesión anterior restaurada', 'info');
    }

    // Marcar aplicación como lista
    appState.isReady = true;
    console.log('[OK] Inventory Checker listo');
}


// =============================================================================
// RELOJ Y TIMER DE SESIÓN
// =============================================================================

/**
 * Inicializa el reloj que muestra la hora actual
 */
function initClock() {
    const clockElement = document.getElementById('currentTime');

    function updateClock() {
        const now = new Date();
        const options = {
            weekday: 'short',
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        };
        clockElement.textContent = now.toLocaleDateString('es-MX', options);
    }

    // Actualizar inmediatamente y cada segundo
    updateClock();
    clockInterval = setInterval(updateClock, 1000);
}

/**
 * Inicializa el timer de duración de sesión
 */
function initSessionTimer() {
    appState.sessionStartTime = new Date();
    const timerElement = document.getElementById('sessionTime');

    function updateTimer() {
        const now = new Date();
        const elapsed = now - appState.sessionStartTime;

        const hours = Math.floor(elapsed / 3600000);
        const minutes = Math.floor((elapsed % 3600000) / 60000);
        const seconds = Math.floor((elapsed % 60000) / 1000);

        timerElement.textContent =
            `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    // Actualizar cada segundo
    updateTimer();
    sessionInterval = setInterval(updateTimer, 1000);
}

// =============================================================================
// CARGADOR DE ARCHIVOS JSON
// =============================================================================

/**
 * Inicializa el cargador de archivos
 */
function initFileLoader() {
    const fileInput = document.getElementById('fileInput');
    const fileName = document.getElementById('fileName');

    fileInput.addEventListener('change', async (event) => {
        const file = event.target.files[0];

        if (!file) return;

        // Mostrar nombre del archivo
        fileName.textContent = file.name;

        try {
            // Mostrar estado de carga
            showNotification('Cargando inventario...', 'info');

            // Cargar datos
            const result = await inventoryData.loadFromFile(file);

            // Actualizar UI
            updateStats();
            clearRecordsTable();

            // Notificar éxito
            showNotification(
                `[OK] Inventario cargado: ${result.totalProducts} productos`,
                'success'
            );

            // Habilitar scanner y dar foco
            barcodeScanner.enable();

        } catch (error) {
            showNotification(`[ERROR] Error: ${error.message}`, 'error');
            fileName.textContent = 'Error al cargar archivo';
        }
    });
}

// =============================================================================
// SCANNER DE CÓDIGOS DE BARRAS
// =============================================================================

/**
 * Inicializa el scanner de códigos de barras
 */
function initBarcodeScanner() {
    const inputElement = document.getElementById('barcodeInput');

    barcodeScanner = new BarcodeScanner({
        inputElement: inputElement,
        onScan: handleBarcodeScan,
        onError: (error) => showNotification(error, 'error'),
        minLength: 4,
        maxLength: 50,
        debounceMs: 300
    });

    // Deshabilitar si no hay datos cargados
    if (!inventoryData.hasData()) {
        barcodeScanner.disable();
    }
}

/**
 * Procesa un código de barras escaneado
 * MODO ACUMULATIVO: Cada escaneo suma +1 a la cantidad contada
 * @param {string} barcode - Código de barras escaneado
 */
function handleBarcodeScan(barcode) {
    console.log(`[SCAN] Procesando código: ${barcode}`);

    // Verificar que hay datos cargados
    if (!inventoryData.hasData()) {
        showNotification('Por favor carga un archivo de inventario primero', 'warning');
        return;
    }

    // Buscar el producto
    const product = inventoryData.findProduct(barcode);

    if (!product) {
        showNotification(`[!] Producto no encontrado: ${barcode}`, 'warning');
        updateStatusIndicator('error');
        setTimeout(() => updateStatusIndicator('ready'), 2000);
        return;
    }

    // Verificar si es el mismo producto que estamos contando actualmente
    if (appState.currentProduct && appState.currentProduct.barcode === barcode) {
        // MISMO PRODUCTO: Incrementar contador +1
        incrementCurrentCount();
        return;
    }

    // PRODUCTO DIFERENTE: Si había un producto anterior, guardarlo automaticamente
    if (appState.currentProduct && appState.isConfirmPending) {
        autoSaveCurrentProduct();
    }

    // Obtener cantidad previamente contada (si existe)
    let previousCount = 0;
    if (inventoryData.isProductScanned(barcode)) {
        const existingRecord = inventoryData.getScannedRecord(barcode);
        previousCount = existingRecord.countedQuantity;
        showNotification(
            `[INFO] Continuando conteo de: ${product.name.substring(0, 25)}... (actual: ${previousCount})`,
            'info'
        );
    }

    // Mostrar producto y comenzar conteo con +1
    displayScanResult(product, previousCount + 1);
}

/**
 * Incrementa el contador del producto actual en +1
 */
function incrementCurrentCount() {
    const countedInput = document.getElementById('countedQty');
    let currentCount = parseInt(countedInput.value, 10) || 0;
    currentCount += 1;
    countedInput.value = currentCount;

    // Actualizar diferencia visual
    updateDifference();

    // Feedback visual y sonoro
    flashScanFeedback();
    showNotification(`+1 → Total: ${currentCount}`, 'success', 1500);
}

/**
 * Incrementa la cantidad usando el botón +
 */
function incrementQuantity() {
    if (!appState.currentProduct) return;

    const countedInput = document.getElementById('countedQty');
    let currentCount = parseInt(countedInput.value, 10) || 0;
    currentCount += 1;
    countedInput.value = currentCount;

    updateDifference();
    flashScanFeedback();
    playSound('success');
    showCountDisplay(currentCount);
}

/**
 * Decrementa la cantidad usando el botón -
 */
function decrementQuantity() {
    if (!appState.currentProduct) return;

    const countedInput = document.getElementById('countedQty');
    let currentCount = parseInt(countedInput.value, 10) || 0;

    if (currentCount > 0) {
        currentCount -= 1;
        countedInput.value = currentCount;

        updateDifference();
        playSound('click');
        showCountDisplay(currentCount);
    }
}


/**
 * Guarda automáticamente el producto actual antes de cambiar a otro
 */
function autoSaveCurrentProduct() {
    const countedInput = document.getElementById('countedQty');
    const counted = parseInt(countedInput.value, 10) || 0;

    if (counted > 0 && appState.currentProduct) {
        try {
            // Obtener notas si hay
            const notes = getNotes();

            const record = inventoryData.registerScan(
                appState.currentProduct.barcode,
                counted,
                notes
            );
            addRecordToTable(record);
            updateStats();

            // Reproducir sonido según estado
            playSound(record.status === 'exact' ? 'success' : (record.status === 'surplus' ? 'warning' : 'error'));

            console.log(`[SAVE] Auto-guardado: ${record.productName} = ${counted}`);

            // Limpiar notas para el siguiente producto
            clearNotes();
        } catch (error) {
            console.error('Error en auto-guardado:', error);
            playSound('error');
        }
    }
}


/**
 * Efecto visual de feedback al escanear
 */
function flashScanFeedback() {
    const countedInput = document.getElementById('countedQty');
    countedInput.classList.add('scan-flash');
    setTimeout(() => countedInput.classList.remove('scan-flash'), 200);
}

/**
 * Muestra el resultado del escaneo en el panel
 * @param {Object} product - Datos del producto
 * @param {number} initialCount - Cantidad inicial (default: 1)
 */
function displayScanResult(product, initialCount = 1) {
    // Guardar producto actual en estado
    appState.currentProduct = product;
    appState.isConfirmPending = true;

    // Ocultar placeholder y mostrar contenido
    const placeholder = document.getElementById('resultPlaceholder');
    const content = document.getElementById('resultContent');
    placeholder.classList.add('hidden');
    content.classList.add('active');

    // Llenar información del producto
    document.getElementById('productName').textContent = product.name;
    document.getElementById('productBarcode').textContent = product.barcode;
    document.getElementById('productCode').textContent = product.productCode;
    document.getElementById('productBranch').textContent = product.branchCode;
    document.getElementById('expectedQty').textContent = product.expectedQuantity;

    // Establecer cantidad inicial (1 o cantidad previa + 1)
    const countedInput = document.getElementById('countedQty');
    countedInput.value = initialCount;

    // Actualizar diferencia inmediatamente
    updateDifference();

    // Feedback visual
    flashScanFeedback();

    // IMPORTANTE: Mantener scanner activo para conteo continuo
    // NO deshabilitar el scanner
    barcodeScanner.enable();

    // Habilitar botones
    document.getElementById('btnConfirm').disabled = false;
    document.getElementById('btnCancel').disabled = false;
    document.getElementById('btnPlus').disabled = false;
    document.getElementById('btnMinus').disabled = false;


    // Notificar inicio de conteo
    showNotification(
        `[SCAN] Escaneando: ${product.name.substring(0, 30)}... (${initialCount})`,
        'success',
        2000
    );
}


/**
 * Actualiza la visualización de diferencia basada en cantidad ingresada
 */
function updateDifference() {
    const countedInput = document.getElementById('countedQty');
    const counted = parseInt(countedInput.value, 10);

    // Si no hay valor válido, resetear
    if (isNaN(counted) || countedInput.value === '') {
        resetDifferenceDisplay();
        return;
    }

    const expected = appState.currentProduct.expectedQuantity;
    const difference = counted - expected;

    // Actualizar valor de diferencia
    const diffValueEl = document.getElementById('differenceValue');
    const diffStatusEl = document.getElementById('differenceStatus');
    const diffDisplayEl = document.getElementById('differenceDisplay');

    // Formatear diferencia con signo
    let diffText = difference.toString();
    if (difference > 0) diffText = '+' + diffText;

    diffValueEl.textContent = diffText;

    // Remover clases de estado previas
    diffDisplayEl.classList.remove('status-exact', 'status-surplus', 'status-shortage');

    // Aplicar clase según diferencia
    if (difference === 0) {
        diffDisplayEl.classList.add('status-exact');
        diffStatusEl.textContent = 'EXACTO';
    } else if (difference > 0) {
        diffDisplayEl.classList.add('status-surplus');
        diffStatusEl.textContent = 'SOBRANTE (+)';
    } else {
        diffDisplayEl.classList.add('status-shortage');
        diffStatusEl.textContent = 'FALTANTE (-)';
    }
}

/**
 * Resetea la visualización de diferencia al estado inicial
 */
function resetDifferenceDisplay() {
    const diffValueEl = document.getElementById('differenceValue');
    const diffStatusEl = document.getElementById('differenceStatus');
    const diffDisplayEl = document.getElementById('differenceDisplay');

    diffValueEl.textContent = '—';
    diffStatusEl.textContent = 'Ingresa cantidad';
    diffDisplayEl.classList.remove('status-exact', 'status-surplus', 'status-shortage');
}

/**
 * Confirma el escaneo y registra el producto
 */
function confirmScan() {
    const countedInput = document.getElementById('countedQty');
    const counted = parseInt(countedInput.value, 10);

    // Validar que haya cantidad ingresada
    if (isNaN(counted) || countedInput.value === '') {
        showNotification('Por favor ingresa la cantidad contada', 'warning');
        // countedInput.focus(); // NUCLEAR FIX
        return;
    }

    // Validar que sea un número válido
    if (counted < 0) {
        showNotification('La cantidad no puede ser negativa', 'error');
        // countedInput.focus(); // NUCLEAR FIX
        return;
    }

    try {
        // Obtener notas
        const notes = getNotes();

        // Registrar escaneo con notas
        const record = inventoryData.registerScan(
            appState.currentProduct.barcode,
            counted,
            notes
        );

        // Agregar a tabla
        addRecordToTable(record);

        // Actualizar estadísticas
        updateStats();

        // Reproducir sonido según estado
        const statusText = {
            'exact': 'EXACTO',
            'surplus': 'SOBRANTE',
            'shortage': 'FALTANTE'
        };
        playSound(record.status === 'exact' ? 'success' : (record.status === 'surplus' ? 'warning' : 'error'));

        showNotification(
            `[OK] Registrado: ${record.productName.substring(0, 30)}... → ${statusText[record.status]}`,
            record.status === 'exact' ? 'success' : (record.status === 'surplus' ? 'warning' : 'error')
        );

        // Limpiar y volver a estado de escaneo
        cancelScan();

    } catch (error) {
        showNotification(`Error al registrar: ${error.message}`, 'error');
    }
}

/**
 * Cancela el escaneo actual y vuelve al estado inicial
 */
function cancelScan() {
    // Limpiar estado
    appState.currentProduct = null;
    appState.isConfirmPending = false;

    // Ocultar contenido y mostrar placeholder
    const placeholder = document.getElementById('resultPlaceholder');
    const content = document.getElementById('resultContent');
    placeholder.classList.remove('hidden');
    content.classList.remove('active');

    // Limpiar campos
    document.getElementById('countedQty').value = '';
    clearNotes();
    resetDifferenceDisplay();

    // Deshabilitar botones
    document.getElementById('btnConfirm').disabled = true;
    document.getElementById('btnCancel').disabled = true;
    document.getElementById('btnPlus').disabled = true;
    document.getElementById('btnMinus').disabled = true;


    // Rehabilitar scanner
    barcodeScanner.enable();
}

/**
 * Guarda el conteo parcial sin cambiar de producto
 * Permite "checkpoints" durante el conteo
 */
function savePartial() {
    const countedInput = document.getElementById('countedQty');
    const counted = parseInt(countedInput.value, 10) || 0;

    if (counted === 0) {
        showNotification('Ingresa una cantidad para guardar', 'warning');
        return;
    }

    if (!appState.currentProduct) {
        showNotification('No hay producto activo', 'error');
        return;
    }

    try {
        const notes = getNotes();
        const record = inventoryData.registerScan(
            appState.currentProduct.barcode,
            counted,
            notes
        );

        addRecordToTable(record);
        updateStats();

        playSound('success');
        showNotification(`[SAVE] Guardado: ${counted} unidades`, 'success');

        console.log(`[SAVE] Guardado parcial: ${record.productName} = ${counted}`);

    } catch (error) {
        showNotification(`Error al guardar: ${error.message}`, 'error');
        playSound('error');
    }
}

// =============================================================================
// GESTIÓN DE LA TABLA DE REGISTROS
// =============================================================================

/**
 * Agrega un registro a la tabla de productos escaneados
 * @param {Object} record - Registro del escaneo
 */
function addRecordToTable(record) {
    const tbody = document.getElementById('recordsBody');
    const emptyRow = tbody.querySelector('.empty-table');

    // Remover mensaje de tabla vacía si existe
    if (emptyRow) {
        emptyRow.remove();
    }

    // Verificar si ya existe una fila para este código (actualización)
    const existingRow = document.querySelector(`tr[data-barcode="${record.barcode}"]`);
    if (existingRow) {
        existingRow.remove();
    }

    // Crear nueva fila con data attributes para ordenamiento
    const row = document.createElement('tr');
    row.setAttribute('data-barcode', record.barcode);
    row.setAttribute('data-timestamp', new Date(record.timestamp).getTime());
    row.setAttribute('data-difference', record.difference);
    row.setAttribute('data-status', record.status);

    // Formatear timestamp
    const timestamp = new Date(record.timestamp);
    const timeStr = timestamp.toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    // Formatear diferencia con signo
    let diffText = record.difference.toString();
    if (record.difference > 0) diffText = '+' + diffText;

    // Traducir estado
    const statusLabels = {
        'exact': 'EXACTO',
        'surplus': 'SOBRANTE',
        'shortage': 'FALTANTE'
    };

    // Indicador de notas
    const notesIndicator = record.notes ?
        `<span class="has-notes" title="${record.notes}">[Nota]</span>` : '';

    row.innerHTML = `
        <td class="timestamp">${timeStr}</td>
        <td class="barcode">${record.barcode} ${notesIndicator}</td>
        <td class="product" title="${record.productName}">${record.productName}</td>
        <td class="number">${record.expectedQuantity}</td>
        <td class="number">${record.countedQuantity}</td>
        <td class="number">${diffText}</td>
        <td class="status">
            <span class="status-badge ${record.status}">${statusLabels[record.status]}</span>
        </td>
    `;

    // Insertar al inicio de la tabla (más reciente primero)
    tbody.insertBefore(row, tbody.firstChild);

    // Scroll hacia arriba para mostrar el nuevo registro
    const tableContainer = document.querySelector('.table-container');
    tableContainer.scrollTop = 0;
}


/**
 * Restaura la tabla de registros desde datos guardados
 */
function restoreRecordsTable() {
    const records = inventoryData.getAllScannedRecords();

    // Limpiar tabla
    clearRecordsTable();

    // Agregar cada registro (ya vienen ordenados por timestamp desc)
    records.forEach(record => {
        addRecordToTable(record);
    });
}

/**
 * Limpia la tabla de registros
 */
function clearRecordsTable() {
    const tbody = document.getElementById('recordsBody');
    tbody.innerHTML = `
        <tr class="empty-table">
            <td colspan="7">No hay productos escaneados aún. Escanea un código de barras para comenzar.</td>
        </tr>
    `;
}

// =============================================================================
// ESTADÍSTICAS
// =============================================================================

/**
 * Actualiza las tarjetas de estadísticas
 */
function updateStats() {
    const stats = inventoryData.getStats();

    document.getElementById('statTotal').textContent = stats.totalProducts;
    document.getElementById('statScanned').textContent = stats.scannedCount;
    document.getElementById('statExact').textContent = stats.exactCount;
    document.getElementById('statSurplus').textContent = stats.surplusCount;
    document.getElementById('statShortage').textContent = stats.shortageCount;

    // Actualizar progreso en footer
    const progressEl = document.getElementById('progress');
    if (progressEl) {
        progressEl.textContent = `${stats.progress}%`;
    }
}

// =============================================================================
// EXPORTACIÓN Y LIMPIEZA
// =============================================================================

/**
 * Exporta el reporte de la sesión como archivo JSON
 */
function exportReport() {
    if (inventoryData.scannedRecords.size === 0) {
        showNotification('No hay registros para exportar', 'warning');
        return;
    }

    try {
        const fileName = inventoryData.downloadReport();
        showNotification(`[OK] Reporte exportado: ${fileName}`, 'success');
    } catch (error) {
        showNotification(`Error al exportar: ${error.message}`, 'error');
    }
}

/**
 * Limpia la sesión actual (con confirmación)
 */
function clearSession() {
    showConfirmModal(
        '¿Limpiar sesión?',
        'Esta acción eliminará todos los registros escaneados. El inventario cargado se mantendrá.',
        () => {
            // Limpiar registros
            inventoryData.clearScannedRecords();

            // Limpiar tabla
            clearRecordsTable();

            // Actualizar estadísticas
            updateStats();

            // Reiniciar timer de sesión
            appState.sessionStartTime = new Date();

            // Cancelar escaneo en curso si hay uno
            if (appState.isConfirmPending) {
                cancelScan();
            }

            showNotification('Sesión limpiada correctamente', 'success');
        }
    );
}

/**
 * Guarda la sesión completa en un archivo JSON para poder continuar después
 */
function saveSession() {
    const records = inventoryData.getAllScannedRecords();

    if (records.length === 0) {
        showNotification('No hay registros para guardar', 'warning');
        playSound('warning');
        return;
    }

    // Crear objeto de sesión con toda la información necesaria
    const sessionData = {
        version: '1.0',
        savedAt: new Date().toISOString(),
        sessionDuration: document.getElementById('sessionTime').textContent,
        totalProducts: inventoryData.getTotalProducts(),
        records: records
    };

    // Convertir a JSON
    const jsonContent = JSON.stringify(sessionData, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    // Generar nombre de archivo con fecha
    const date = new Date().toISOString().split('T')[0];
    const time = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
    const fileName = `sesion-inventario-${date}_${time}.json`;

    // Crear link y descargar
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    playSound('success');
    showNotification(`💾 Sesión guardada: ${fileName}`, 'success');
}

// =============================================================================
// PRODUCTOS PENDIENTES (NO ESCANEADOS)
// =============================================================================

/**
 * Muestra el modal con los productos que no han sido escaneados
 */
function showPendingProducts() {
    const pending = inventoryData.getPendingProducts();
    const modal = document.getElementById('pendingModalOverlay');
    const list = document.getElementById('pendingList');
    const countEl = document.getElementById('pendingCount');
    const searchInput = document.getElementById('pendingSearchInput');

    // Store pending data for filtering
    window._pendingProducts = pending;

    // Reset search
    searchInput.value = '';

    // Actualizar contador
    countEl.textContent = pending.length;

    // Render list
    renderPendingList(pending);

    // Wire up search
    searchInput.oninput = function () {
        filterPendingProducts(this.value);
    };

    // Mostrar modal
    modal.classList.add('active');
    playSound('click');

    // Focus search after a brief delay for the modal animation
    setTimeout(() => searchInput.focus(), 200);
}

/**
 * Renderiza la lista de productos pendientes
 * @param {Array} items - Array de productos a mostrar
 */
function renderPendingList(items) {
    const list = document.getElementById('pendingList');

    if (items.length === 0) {
        const allPending = window._pendingProducts || [];
        if (allPending.length === 0) {
            list.innerHTML = '<div class="pending-empty">🎉 ¡Todos los productos han sido escaneados!</div>';
        } else {
            list.innerHTML = '<div class="pending-empty">No se encontraron resultados</div>';
        }
        document.getElementById('btnMarkAllZero').disabled = (allPending.length === 0);
    } else {
        list.innerHTML = items.map(p => `
            <div class="pending-item">
                <span class="pending-item-name" title="${p.name}">${p.name}</span>
                <span class="pending-item-code">${p.barcode}</span>
                <span class="pending-item-expected">Esp: ${p.expectedQuantity}</span>
            </div>
        `).join('');
        document.getElementById('btnMarkAllZero').disabled = false;
    }
}

/**
 * Filtra los productos pendientes según el término de búsqueda
 * @param {string} term - Término de búsqueda
 */
function filterPendingProducts(term) {
    const pending = window._pendingProducts || [];
    const normalized = term.toLowerCase().trim();

    if (!normalized) {
        renderPendingList(pending);
        return;
    }

    const filtered = pending.filter(p =>
        p.name.toLowerCase().includes(normalized) ||
        p.barcode.toLowerCase().includes(normalized)
    );

    renderPendingList(filtered);
}


/**
 * Cierra el modal de productos pendientes
 */
function closePendingModal() {
    const modal = document.getElementById('pendingModalOverlay');
    modal.classList.remove('active');
}

/**
 * Marca todos los productos pendientes como 0 (faltantes totales)
 */
function markAllPendingAsZero() {
    const pending = inventoryData.getPendingProducts();

    if (pending.length === 0) {
        showNotification('No hay productos pendientes', 'warning');
        return;
    }

    showConfirmModal(
        '⚠️ Marcar todos como CERO',
        `¿Estás seguro de marcar ${pending.length} productos como 0? Esto los registrará como FALTANTES TOTALES.`,
        () => {
            let count = 0;
            pending.forEach(product => {
                try {
                    const record = inventoryData.registerScan(product.barcode, 0, 'Marcado como 0 automáticamente');
                    addRecordToTable(record);
                    count++;
                } catch (e) {
                    console.error('Error marcando producto:', e);
                }
            });

            updateStats();
            closePendingModal();
            playSound('success');
            showNotification(`✓ ${count} productos marcados como 0`, 'success');
        }
    );
}

// =============================================================================
// SISTEMA DE NOTIFICACIONES
// =============================================================================

/**
 * Muestra una notificación tipo toast
 * @param {string} message - Mensaje a mostrar
 * @param {string} type - Tipo: 'success', 'warning', 'error', 'info'
 * @param {number} duration - Duración en ms (default: 4000)
 */
function showNotification(message, type = 'info', duration = 4000) {
    const container = document.getElementById('notificationContainer');

    // Crear elemento de notificación
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;

    // Agregar al contenedor
    container.appendChild(notification);

    // Remover después de la duración
    setTimeout(() => {
        notification.classList.add('hiding');
        setTimeout(() => notification.remove(), 300);
    }, duration);
}

// =============================================================================
// MODAL DE CONFIRMACIÓN
// =============================================================================

/**
 * Muestra un modal de confirmación
 * @param {string} title - Título del modal
 * @param {string} message - Mensaje del modal
 * @param {Function} onConfirm - Callback al confirmar
 */
function showConfirmModal(title, message, onConfirm) {
    const overlay = document.getElementById('modalOverlay');
    const modalTitle = document.getElementById('modalTitle');
    const modalMessage = document.getElementById('modalMessage');
    const btnConfirmModal = document.getElementById('btnConfirmModal');
    const btnCancelModal = document.getElementById('btnCancelModal');

    modalTitle.textContent = title;
    modalMessage.textContent = message;

    // Mostrar modal
    overlay.classList.add('active');

    // Handler de confirmación
    const handleConfirm = () => {
        overlay.classList.remove('active');
        cleanup();
        onConfirm();
    };

    // Handler de cancelación
    const handleCancel = () => {
        overlay.classList.remove('active');
        cleanup();
    };

    // Limpiar listeners anteriores
    function cleanup() {
        btnConfirmModal.removeEventListener('click', handleConfirm);
        btnCancelModal.removeEventListener('click', handleCancel);
    }

    btnConfirmModal.addEventListener('click', handleConfirm);
    btnCancelModal.addEventListener('click', handleCancel);
}

// =============================================================================
// UTILIDADES DE UI
// =============================================================================

/**
 * Actualiza el indicador de estado del scanner
 * @param {string} status - Estado: 'ready', 'processing', 'error'
 */
function updateStatusIndicator(status) {
    const indicator = document.querySelector('.status-indicator');
    if (indicator) {
        indicator.className = 'status-indicator ' + status;
    }
}

/**
 * Inicializa todos los eventos de la UI
 */
function initUIEvents() {
    // Input de cantidad - actualizar diferencia en tiempo real
    const countedInput = document.getElementById('countedQty');
    countedInput.addEventListener('input', updateDifference);
    countedInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            confirmScan();
        } else if (e.key === 'Escape') {
            cancelScan();
        }
    });

    // Botones de acción del scanner
    document.getElementById('btnConfirm').addEventListener('click', confirmScan);
    document.getElementById('btnCancel').addEventListener('click', cancelScan);

    // Botones de +/- para cantidad
    document.getElementById('btnPlus').addEventListener('click', incrementQuantity);
    document.getElementById('btnMinus').addEventListener('click', decrementQuantity);

    // Botones de exportar y limpiar
    document.getElementById('btnExport').addEventListener('click', exportReport);
    document.getElementById('btnClear').addEventListener('click', clearSession);
    document.getElementById('btnSaveSession').addEventListener('click', saveSession);

    // Botones de productos pendientes
    document.getElementById('btnPending').addEventListener('click', showPendingProducts);
    document.getElementById('btnClosePending').addEventListener('click', closePendingModal);
    document.getElementById('btnClosePendingBottom').addEventListener('click', closePendingModal);
    document.getElementById('btnMarkAllZero').addEventListener('click', markAllPendingAsZero);


    // Deshabilitar botones de confirmación inicialmente
    document.getElementById('btnConfirm').disabled = true;
    document.getElementById('btnCancel').disabled = true;
    document.getElementById('btnPlus').disabled = true;
    document.getElementById('btnMinus').disabled = true;


    // Atajo de teclado global: F2 para enfocar scanner
    document.addEventListener('keydown', (e) => {
        if (e.key === 'F2' && !appState.isConfirmPending) {
            barcodeScanner.focus();
        }
    });

    // Botón de ayuda
    document.getElementById('btnHelp').addEventListener('click', () => {
        const panel = document.getElementById('keyboardHelp');
        if (panel) {
            panel.classList.toggle('hidden');
            playSound('click');
        }
    });
}



// =============================================================================
// INICIAR APLICACIÓN CUANDO EL DOM ESTÉ LISTO
// =============================================================================

document.addEventListener('DOMContentLoaded', () => {
    // SALVAGUARDA: Eliminar cualquier bloqueo visual al inicio
    const overlays = document.querySelectorAll('.modal-overlay');
    overlays.forEach(el => {
        el.classList.remove('active');
        el.style.display = ''; // Limpiar inline styles si los hubiera
    });

    initApp();
});

// Limpiar intervalos al cerrar la página
window.addEventListener('beforeunload', () => {
    if (clockInterval) clearInterval(clockInterval);
    if (sessionInterval) clearInterval(sessionInterval);
});

// =============================================================================
// MODO OSCURO/CLARO
// =============================================================================

/**
 * Inicializa el toggle de tema
 */
function initThemeToggle() {
    const themeToggle = document.getElementById('themeToggle');

    // Cargar tema guardado
    const savedTheme = localStorage.getItem('inventoryChecker_theme');
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
        appState.isDarkMode = false;
    }

    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        appState.isDarkMode = !document.body.classList.contains('light-mode');
        localStorage.setItem('inventoryChecker_theme', appState.isDarkMode ? 'dark' : 'light');
        playSound(appState.isDarkMode ? 'click' : 'click');
    });
}

// =============================================================================
// BÚSQUEDA Y FILTROS
// =============================================================================

/**
 * Inicializa búsqueda y filtros de la tabla
 */
function initSearchAndFilters() {
    const searchInput = document.getElementById('searchInput');
    const filterBtns = document.querySelectorAll('.filter-btn');
    const sortSelect = document.getElementById('sortSelect');

    // Búsqueda en tiempo real
    searchInput.addEventListener('input', (e) => {
        appState.searchTerm = e.target.value.toLowerCase();
        applyFiltersAndSort();
    });

    // Filtros por estado
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            appState.currentFilter = btn.dataset.filter;
            applyFiltersAndSort();
            playSound('click');
        });
    });

    // Ordenamiento
    sortSelect.addEventListener('change', (e) => {
        appState.currentSort = e.target.value;
        applyFiltersAndSort();
    });
}

/**
 * Aplica filtros, búsqueda y ordenamiento a la tabla
 */
function applyFiltersAndSort() {
    const rows = document.querySelectorAll('#recordsBody tr:not(.empty-table)');

    rows.forEach(row => {
        const barcode = row.querySelector('.barcode')?.textContent?.toLowerCase() || '';
        const product = row.querySelector('.product')?.textContent?.toLowerCase() || '';
        const status = row.dataset?.status || row.querySelector('.status-badge')?.classList[1] || '';

        // Aplicar búsqueda
        const matchesSearch = !appState.searchTerm ||
            barcode.includes(appState.searchTerm) ||
            product.includes(appState.searchTerm);

        // Aplicar filtro
        const matchesFilter = appState.currentFilter === 'all' ||
            status === appState.currentFilter;

        // Mostrar/ocultar fila
        row.style.display = (matchesSearch && matchesFilter) ? '' : 'none';
    });

    // Ordenar tabla
    sortTable();
}

/**
 * Ordena la tabla según el criterio seleccionado
 */
function sortTable() {
    const tbody = document.getElementById('recordsBody');
    const rows = Array.from(tbody.querySelectorAll('tr:not(.empty-table)'));

    if (rows.length === 0) return;

    rows.sort((a, b) => {
        switch (appState.currentSort) {
            case 'time-desc':
                return b.dataset.timestamp - a.dataset.timestamp || 0;
            case 'time-asc':
                return a.dataset.timestamp - b.dataset.timestamp || 0;
            case 'name-asc':
                return (a.querySelector('.product')?.textContent || '').localeCompare(
                    b.querySelector('.product')?.textContent || '');
            case 'name-desc':
                return (b.querySelector('.product')?.textContent || '').localeCompare(
                    a.querySelector('.product')?.textContent || '');
            case 'diff-desc':
                return Math.abs(parseInt(b.dataset.difference) || 0) -
                    Math.abs(parseInt(a.dataset.difference) || 0);
            case 'diff-asc':
                return Math.abs(parseInt(a.dataset.difference) || 0) -
                    Math.abs(parseInt(b.dataset.difference) || 0);
            default:
                return 0;
        }
    });

    // Reinsertar filas ordenadas
    rows.forEach(row => tbody.appendChild(row));
}

// =============================================================================
// ATAJOS DE TECLADO
// =============================================================================

/**
 * Inicializa atajos de teclado globales
 */
function initKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        // No procesar si está escribiendo en input (excepto teclas especiales)
        const isTyping = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);

        // F2 - Enfocar scanner
        if (e.key === 'F2') {
            e.preventDefault();
            barcodeScanner.focus();
            return;
        }

        // Ctrl+E - Exportar
        if (e.ctrlKey && e.key === 'e') {
            e.preventDefault();
            exportReport();
            return;
        }

        // ? - Toggle ayuda de teclado
        if (e.key === '?' && !isTyping) {
            toggleKeyboardHelp();
            return;
        }

        // Si hay producto activo
        if (appState.currentProduct && !isTyping) {
            const countedInput = document.getElementById('countedQty');
            let currentVal = parseInt(countedInput.value) || 0;

            // + o = - Incrementar cantidad
            if (e.key === '+' || e.key === '=') {
                e.preventDefault();
                countedInput.value = currentVal + 1;
                updateDifference();
                flashScanFeedback();
                playSound('success');
                showCountDisplay(currentVal + 1);
            }

            // - - Decrementar cantidad
            if (e.key === '-' && currentVal > 0) {
                e.preventDefault();
                countedInput.value = currentVal - 1;
                updateDifference();
                playSound('click');
                showCountDisplay(currentVal - 1);
            }
        }
    });
}

/**
 * Toggle del panel de ayuda de teclado
 */
function toggleKeyboardHelp() {
    const help = document.getElementById('keyboardHelp');
    help.classList.toggle('hidden');
}

/**
 * Muestra el contador flotante
 */
function showCountDisplay(count) {
    const display = document.getElementById('countDisplay');
    display.textContent = count;
    display.classList.add('show');

    if (countDisplayTimeout) clearTimeout(countDisplayTimeout);
    countDisplayTimeout = setTimeout(() => {
        display.classList.remove('show');
    }, 500);
}

// =============================================================================
// SISTEMA DE SONIDOS
// =============================================================================

/**
 * Inicializa el contexto de audio
 */
function initAudioContext() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
        console.warn('Audio no disponible:', e);
        appState.soundEnabled = false;
    }
}

/**
 * Reproduce un sonido de feedback
 * @param {string} type - Tipo: 'success', 'error', 'warning', 'click'
 */
function playSound(type = 'success') {
    if (!appState.soundEnabled || !audioContext) return;

    try {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        // Configurar sonido según tipo
        switch (type) {
            case 'success':
                oscillator.frequency.setValueAtTime(880, audioContext.currentTime); // A5
                oscillator.frequency.setValueAtTime(1100, audioContext.currentTime + 0.1); // C#6
                gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
                gainNode.gain.exponentialDecayTo = 0.01;
                oscillator.type = 'sine';
                break;
            case 'error':
                oscillator.frequency.setValueAtTime(200, audioContext.currentTime);
                oscillator.frequency.setValueAtTime(150, audioContext.currentTime + 0.1);
                gainNode.gain.setValueAtTime(0.4, audioContext.currentTime);
                oscillator.type = 'square';
                break;
            case 'warning':
                oscillator.frequency.setValueAtTime(440, audioContext.currentTime);
                oscillator.frequency.setValueAtTime(440, audioContext.currentTime + 0.1);
                gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
                oscillator.type = 'triangle';
                break;
            case 'click':
                oscillator.frequency.setValueAtTime(600, audioContext.currentTime);
                gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
                oscillator.type = 'sine';
                break;
        }

        // Fade out
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.15);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.15);

    } catch (e) {
        console.warn('Error reproduciendo sonido:', e);
    }
}

// =============================================================================
// NOTAS Y COMENTARIOS
// =============================================================================

/**
 * Obtiene las notas del campo de texto
 */
function getNotes() {
    const notesInput = document.getElementById('notesInput');
    return notesInput ? notesInput.value.trim() : '';
}

/**
 * Limpia el campo de notas
 */
function clearNotes() {
    const notesInput = document.getElementById('notesInput');
    if (notesInput) notesInput.value = '';
}

