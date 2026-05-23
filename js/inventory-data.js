/**
 * =============================================================================
 * INVENTORY DATA - Gestión de Datos de Inventario
 * =============================================================================
 * 
 * Clase para manejar la carga, búsqueda y gestión de datos de inventario.
 * Proporciona métodos para cargar archivos JSON, buscar productos por código
 * de barras, registrar escaneos y generar reportes.
 * 
 * @author Sistema Inventory Checker
 * @version 1.0.0
 */

class InventoryData {
    /**
     * Constructor - Inicializa las estructuras de datos
     */
    constructor() {
        // Map para almacenar productos indexados por código de barras
        // Esto permite búsquedas O(1) por código
        this.products = new Map();

        // Map para almacenar productos escaneados durante la sesión
        // Clave: código de barras, Valor: objeto con datos del escaneo
        this.scannedRecords = new Map();

        // Metadatos del archivo cargado
        this.fileInfo = {
            name: null,
            loadedAt: null,
            totalProducts: 0
        };

        // Intentar cargar sesión guardada desde localStorage
        this._loadFromLocalStorage();
    }

    /**
     * Carga datos desde un archivo Excel (.xls, .xlsx) o JSON
     * @param {File} file - Archivo seleccionado por el usuario
     * @returns {Promise} Promesa que resuelve con los datos cargados
     */
    loadFromFile(file) {
        return new Promise((resolve, reject) => {
            const fileName = file.name.toLowerCase();

            // Determinar tipo de archivo
            const isExcel = fileName.endsWith('.xls') || fileName.endsWith('.xlsx');
            const isJSON = fileName.endsWith('.json');

            if (!isExcel && !isJSON) {
                reject(new Error('Formato no soportado. Use archivos .xls, .xlsx o .json'));
                return;
            }

            const reader = new FileReader();

            reader.onload = (event) => {
                try {
                    let data;

                    if (isExcel) {
                        // Procesar archivo Excel con SheetJS
                        data = this._parseExcelFile(event.target.result);
                    } else {
                        // Procesar archivo JSON
                        data = JSON.parse(event.target.result);
                    }

                    // Validar que sea un array
                    if (!Array.isArray(data)) {
                        reject(new Error('El archivo debe contener un array/tabla de productos'));
                        return;
                    }

                    // Cargar productos al Map
                    this.loadProducts(data);

                    // Guardar información del archivo
                    this.fileInfo = {
                        name: file.name,
                        loadedAt: new Date().toISOString(),
                        totalProducts: this.products.size,
                        fileType: isExcel ? 'Excel' : 'JSON'
                    };

                    // Persistir en localStorage
                    this._saveToLocalStorage();

                    resolve({
                        success: true,
                        fileName: file.name,
                        totalProducts: this.products.size,
                        fileType: isExcel ? 'Excel' : 'JSON'
                    });

                } catch (error) {
                    reject(new Error('Error al procesar el archivo: ' + error.message));
                }
            };

            reader.onerror = () => {
                reject(new Error('Error al leer el archivo'));
            };

            // Leer archivo según tipo
            if (isExcel) {
                reader.readAsArrayBuffer(file);  // Excel necesita ArrayBuffer
            } else {
                reader.readAsText(file);  // JSON como texto
            }
        });
    }

    /**
     * Parsea un archivo Excel usando SheetJS
     * @private
     * @param {ArrayBuffer} arrayBuffer - Contenido del archivo Excel
     * @returns {Array} Array de objetos con los datos
     */
    _parseExcelFile(arrayBuffer) {
        // Verificar que SheetJS esté disponible
        if (typeof XLSX === 'undefined') {
            throw new Error('Librería XLSX no disponible. Verifique que xlsx.full.min.js esté cargado.');
        }

        // Leer el workbook
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });

        // Obtener la primera hoja
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        if (!worksheet) {
            throw new Error('El archivo Excel no contiene hojas de cálculo');
        }

        // Convertir a JSON (array de objetos)
        const data = XLSX.utils.sheet_to_json(worksheet, {
            raw: false,  // Convertir todo a strings
            defval: ''   // Valor por defecto para celdas vacías
        });

        if (data.length === 0) {
            throw new Error('El archivo Excel está vacío o no tiene datos válidos');
        }

        console.log(`[DATA] Excel parseado: ${data.length} filas de "${firstSheetName}"`);

        return data;
    }

    /**
     * Carga productos desde un array de datos al Map interno
     * @param {Array} data - Array de objetos de productos
     */
    loadProducts(data) {
        // Limpiar productos existentes
        this.products.clear();

        data.forEach((item, index) => {
            // Validar que el producto tenga código de barras
            if (!item.CODIGOBARRAS) {
                console.warn(`Producto en índice ${index} no tiene código de barras, omitiendo...`);
                return;
            }

            // Normalizar el código de barras (quitar espacios, convertir a string)
            const barcode = String(item.CODIGOBARRAS).trim();

            // Crear objeto de producto normalizado
            const product = {
                barcode: barcode,
                branchCode: item.CODIGOSUCURSAL || '',
                productCode: item.CODIGOPRODUCTO || '',
                name: item.NOMBREPRODUCTO || 'Sin nombre',
                expectedQuantity: parseInt(item.EXISTENCIA, 10) || 0,
                // Guardar datos originales por si se necesitan
                originalData: item
            };

            // Agregar al Map usando el código de barras como clave
            this.products.set(barcode, product);
        });

        console.log(`[OK] Cargados ${this.products.size} productos`);
    }

    /**
     * Busca un producto por su código de barras
     * @param {string} barcode - Código de barras a buscar
     * @returns {Object|null} Producto encontrado o null si no existe
     */
    findProduct(barcode) {
        // Normalizar el código de barras de entrada
        const normalizedBarcode = String(barcode).trim();

        // Buscar en el Map (O(1))
        const product = this.products.get(normalizedBarcode);

        if (product) {
            return { ...product }; // Retornar copia para evitar mutaciones
        }

        return null;
    }

    /**
     * Registra un escaneo de producto
     * @param {string} barcode - Código de barras escaneado
     * @param {number} countedQuantity - Cantidad contada físicamente
     * @param {string} notes - Notas o comentarios opcionales
     * @returns {Object} Registro del escaneo con diferencia calculada
     */
    registerScan(barcode, countedQuantity, notes = '') {
        const normalizedBarcode = String(barcode).trim();
        const product = this.findProduct(normalizedBarcode);

        if (!product) {
            throw new Error(`Producto con código ${normalizedBarcode} no encontrado`);
        }

        // Calcular diferencia (positivo = sobrante, negativo = faltante)
        const counted = parseInt(countedQuantity, 10) || 0;
        const expected = product.expectedQuantity;
        const difference = counted - expected;

        // Determinar estado basado en la diferencia
        let status;
        if (difference === 0) {
            status = 'exact';      // Inventario exacto
        } else if (difference > 0) {
            status = 'surplus';    // Sobrante
        } else {
            status = 'shortage';   // Faltante
        }

        // Crear registro del escaneo
        const record = {
            id: this._generateId(),
            timestamp: new Date().toISOString(),
            barcode: normalizedBarcode,
            productCode: product.productCode,
            productName: product.name,
            branchCode: product.branchCode,
            expectedQuantity: expected,
            countedQuantity: counted,
            difference: difference,
            status: status,
            notes: notes
        };

        // Guardar en el Map de registros (permite re-escanear y actualizar)
        this.scannedRecords.set(normalizedBarcode, record);

        // Persistir en localStorage
        this._saveToLocalStorage();

        return record;
    }


    /**
     * Verifica si un producto ya fue escaneado
     * @param {string} barcode - Código de barras a verificar
     * @returns {boolean} true si ya fue escaneado
     */
    isProductScanned(barcode) {
        const normalizedBarcode = String(barcode).trim();
        return this.scannedRecords.has(normalizedBarcode);
    }

    /**
     * Obtiene el registro de escaneo de un producto
     * @param {string} barcode - Código de barras
     * @returns {Object|null} Registro de escaneo o null
     */
    getScannedRecord(barcode) {
        const normalizedBarcode = String(barcode).trim();
        return this.scannedRecords.get(normalizedBarcode) || null;
    }

    /**
     * Obtiene los productos que no han sido escaneados
     * @returns {Array} Array de productos pendientes
     */
    getPendingProducts() {
        const pending = [];
        this.products.forEach((product, barcode) => {
            if (!this.scannedRecords.has(barcode)) {
                pending.push(product);
            }
        });
        return pending;
    }


    /**
     * Calcula y retorna estadísticas de la sesión actual
     * @returns {Object} Objeto con estadísticas
     */
    getStats() {
        const stats = {
            totalProducts: this.products.size,
            scannedCount: this.scannedRecords.size,
            exactCount: 0,
            surplusCount: 0,
            shortageCount: 0,
            pendingCount: 0,
            totalDifference: 0,
            progress: 0
        };

        // Contar por estado
        this.scannedRecords.forEach(record => {
            switch (record.status) {
                case 'exact':
                    stats.exactCount++;
                    break;
                case 'surplus':
                    stats.surplusCount++;
                    stats.totalDifference += record.difference;
                    break;
                case 'shortage':
                    stats.shortageCount++;
                    stats.totalDifference += record.difference;
                    break;
            }
        });

        // Calcular pendientes y progreso
        stats.pendingCount = stats.totalProducts - stats.scannedCount;
        stats.progress = stats.totalProducts > 0
            ? Math.round((stats.scannedCount / stats.totalProducts) * 100)
            : 0;

        return stats;
    }

    /**
     * Retorna todos los registros escaneados como array ordenado por timestamp
     * @returns {Array} Array de registros ordenados (más reciente primero)
     */
    getAllScannedRecords() {
        const records = Array.from(this.scannedRecords.values());

        // Ordenar por timestamp descendente (más reciente primero)
        records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        return records;
    }

    /**
     * Exporta los datos de la sesión a formato JSON para reporte
     * @returns {Object} Objeto con datos completos del reporte
     */
    exportToJSON() {
        const stats = this.getStats();
        const records = this.getAllScannedRecords();

        const report = {
            meta: {
                generatedAt: new Date().toISOString(),
                sourceFile: this.fileInfo.name,
                fileLoadedAt: this.fileInfo.loadedAt,
                systemVersion: '1.0.0'
            },
            summary: {
                totalProducts: stats.totalProducts,
                scannedProducts: stats.scannedCount,
                pendingProducts: stats.pendingCount,
                progress: `${stats.progress}%`,
                exact: stats.exactCount,
                surplus: stats.surplusCount,
                shortage: stats.shortageCount,
                totalDifference: stats.totalDifference
            },
            records: records.map(record => ({
                timestamp: record.timestamp,
                barcode: record.barcode,
                productCode: record.productCode,
                productName: record.productName,
                branchCode: record.branchCode,
                expected: record.expectedQuantity,
                counted: record.countedQuantity,
                difference: record.difference,
                status: record.status
            }))
        };

        return report;
    }

    /**
     * Descarga el reporte como archivo Excel (.xlsx)
     * Utiliza SheetJS para generar el archivo
     */
    downloadReport() {
        // Verificar que SheetJS esté disponible
        if (typeof XLSX === 'undefined') {
            throw new Error('Librería XLSX no disponible para exportar Excel');
        }

        const stats = this.getStats();
        const records = this.getAllScannedRecords();

        // ===== HOJA 1: RESUMEN =====
        const summaryData = [
            ['REPORTE DE REVISIÓN DE INVENTARIO'],
            [''],
            ['Archivo origen:', this.fileInfo.name || 'N/A'],
            ['Fecha de reporte:', new Date().toLocaleString('es-MX')],
            [''],
            ['RESUMEN DE INVENTARIO'],
            ['Total de productos:', stats.totalProducts],
            ['Productos escaneados:', stats.scannedCount],
            ['Productos pendientes:', stats.pendingCount],
            ['Progreso:', `${stats.progress}%`],
            [''],
            ['RESULTADOS'],
            ['Exactos:', stats.exactCount],
            ['Sobrantes (+):', stats.surplusCount],
            ['Faltantes (-):', stats.shortageCount],
            ['Diferencia total:', stats.totalDifference]
        ];

        // ===== HOJA 2: DETALLE DE REGISTROS =====
        const recordsHeader = [
            'Fecha/Hora',
            'Código de Barras',
            'Código Producto',
            'Nombre Producto',
            'Sucursal',
            'Esperado',
            'Contado',
            'Diferencia',
            'Estado',
            'Notas'
        ];

        const statusLabels = {
            'exact': 'EXACTO',
            'surplus': 'SOBRANTE',
            'shortage': 'FALTANTE'
        };

        const recordsData = [recordsHeader];
        records.forEach(record => {
            recordsData.push([
                new Date(record.timestamp).toLocaleString('es-MX'),
                record.barcode,
                record.productCode,
                record.productName,
                record.branchCode,
                record.expectedQuantity,
                record.countedQuantity,
                record.difference,
                statusLabels[record.status] || record.status,
                record.notes || ''
            ]);
        });


        // Crear workbook
        const workbook = XLSX.utils.book_new();

        // Crear hoja de resumen
        const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
        // Ajustar ancho de columnas
        summarySheet['!cols'] = [{ wch: 25 }, { wch: 40 }];
        XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen');

        // Crear hoja de registros
        const recordsSheet = XLSX.utils.aoa_to_sheet(recordsData);
        // Ajustar ancho de columnas para registros
        recordsSheet['!cols'] = [
            { wch: 20 },  // Fecha
            { wch: 18 },  // Código barras
            { wch: 15 },  // Código producto
            { wch: 40 },  // Nombre
            { wch: 10 },  // Sucursal
            { wch: 10 },  // Esperado
            { wch: 10 },  // Contado
            { wch: 12 },  // Diferencia
            { wch: 12 },  // Estado
            { wch: 30 }   // Notas
        ];

        XLSX.utils.book_append_sheet(workbook, recordsSheet, 'Registros');

        // Generar nombre de archivo con fecha
        const date = new Date().toISOString().split('T')[0];
        const time = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
        const fileName = `reporte-inventario-${date}_${time}.xlsx`;

        // Descargar archivo
        XLSX.writeFile(workbook, fileName);

        return fileName;
    }


    /**
     * Limpia todos los registros escaneados (nueva sesión)
     */
    clearScannedRecords() {
        this.scannedRecords.clear();
        this._saveToLocalStorage();
    }

    /**
     * Reinicia completamente el sistema (productos y registros)
     */
    reset() {
        this.products.clear();
        this.scannedRecords.clear();
        this.fileInfo = {
            name: null,
            loadedAt: null,
            totalProducts: 0
        };
        localStorage.removeItem('inventoryChecker_data');
    }

    /**
     * Genera un ID único para registros
     * @private
     * @returns {string} ID único
     */
    _generateId() {
        return `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * Guarda el estado actual en localStorage para persistencia
     * @private
     */
    _saveToLocalStorage() {
        try {
            const data = {
                fileInfo: this.fileInfo,
                products: Array.from(this.products.entries()),
                scannedRecords: Array.from(this.scannedRecords.entries()),
                savedAt: new Date().toISOString()
            };
            localStorage.setItem('inventoryChecker_data', JSON.stringify(data));
        } catch (error) {
            console.warn('No se pudo guardar en localStorage:', error.message);
        }
    }

    /**
     * Carga datos guardados desde localStorage
     * @private
     */
    _loadFromLocalStorage() {
        try {
            const savedData = localStorage.getItem('inventoryChecker_data');

            if (savedData) {
                const data = JSON.parse(savedData);

                this.fileInfo = data.fileInfo || this.fileInfo;
                this.products = new Map(data.products || []);
                this.scannedRecords = new Map(data.scannedRecords || []);

                if (this.products.size > 0) {
                    console.log(`[LOAD] Sesión restaurada: ${this.products.size} productos, ${this.scannedRecords.size} escaneados`);
                }
            }
        } catch (error) {
            console.warn('No se pudo cargar desde localStorage:', error.message);
        }
    }

    /**
     * Obtiene información del archivo cargado
     * @returns {Object} Información del archivo
     */
    getFileInfo() {
        return { ...this.fileInfo };
    }

    /**
     * Verifica si hay datos cargados
     * @returns {boolean} true si hay productos cargados
     */
    hasData() {
        return this.products.size > 0;
    }

    /**
     * Obtiene la cantidad total de productos cargados
     * @returns {number} Cantidad de productos
     */
    getTotalProducts() {
        return this.products.size;
    }
}

// Exportar para uso en otros módulos (si se usa ES6 modules)
// export default InventoryData;
