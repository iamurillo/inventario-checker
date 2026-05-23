/**
 * =============================================================================
 * ANTIBIOTICOS DATA — Gestión de Datos de Antibióticos con Lotes y Caducidades
 * =============================================================================
 *
 * Clase para manejar inventario de antibióticos con control de lotes y fechas
 * de caducidad. Soporta múltiples lotes por código de barras.
 *
 * @version 1.0.0
 */

class AntibioticosData {
    constructor() {
        // Map: barcode -> { product info, lots: [{lot, expiry, expectedQty}] }
        this.products = new Map();

        // Map: compositeKey (barcode__lot) -> scan record
        this.scannedRecords = new Map();

        this.fileInfo = {
            name: null,
            loadedAt: null,
            totalProducts: 0
        };

        this._loadFromLocalStorage();
    }

    // =========================================================================
    // FILE LOADING
    // =========================================================================

    /**
     * Load data from Excel or JSON file
     * @param {File} file
     * @returns {Promise}
     */
    loadFromFile(file) {
        return new Promise((resolve, reject) => {
            const fileName = file.name.toLowerCase();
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
                        data = this._parseExcelFile(event.target.result);
                    } else {
                        data = JSON.parse(event.target.result);
                    }

                    if (!Array.isArray(data)) {
                        reject(new Error('El archivo debe contener un array/tabla de productos'));
                        return;
                    }

                    this.loadProducts(data);

                    this.fileInfo = {
                        name: file.name,
                        loadedAt: new Date().toISOString(),
                        totalProducts: this.products.size,
                        fileType: isExcel ? 'Excel' : 'JSON'
                    };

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

            reader.onerror = () => reject(new Error('Error al leer el archivo'));

            if (isExcel) {
                reader.readAsArrayBuffer(file);
            } else {
                reader.readAsText(file);
            }
        });
    }

    _parseExcelFile(arrayBuffer) {
        if (typeof XLSX === 'undefined') {
            throw new Error('Librería XLSX no disponible.');
        }

        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        if (!worksheet) {
            throw new Error('El archivo Excel no contiene hojas de cálculo');
        }

        const data = XLSX.utils.sheet_to_json(worksheet, {
            raw: false,
            defval: ''
        });

        if (data.length === 0) {
            throw new Error('El archivo Excel está vacío');
        }

        return data;
    }

    /**
     * Load products from array, grouping by barcode with lots
     * @param {Array} data - Array of row objects
     */
    loadProducts(data) {
        this.products.clear();

        data.forEach((rawItem, index) => {
            // Normalizar las llaves a mayúsculas para evitar problemas de case-sensitivity
            const item = {};
            for (let key in rawItem) {
                if (Object.prototype.hasOwnProperty.call(rawItem, key)) {
                    item[key.toUpperCase().trim()] = rawItem[key];
                }
            }

            if (!item.CODIGOBARRAS) {
                console.warn(`[ANTIBIOTICOS] Fila ${index} sin código de barras, omitiendo...`);
                return;
            }

            const barcode = String(item.CODIGOBARRAS).trim();
            const lot = String(item.LOTE || '').trim();
            const expiry = String(item.CADUCIDAD || '').trim();
            const expectedQty = parseInt(item.EXISTENCIA, 10) || 0;

            if (this.products.has(barcode)) {
                // Add lot to existing product
                const product = this.products.get(barcode);
                if (lot) {
                    product.lots.push({
                        lot: lot,
                        expiry: expiry,
                        expectedQty: expectedQty
                    });
                }
                product.expectedQuantity += expectedQty;
            } else {
                // Create new product entry
                const product = {
                    barcode: barcode,
                    branchCode: item.CODIGOSUCURSAL || '',
                    productCode: item.CODIGOPRODUCTO || '',
                    name: item.NOMBREPRODUCTO || 'Sin nombre',
                    expectedQuantity: expectedQty,
                    lots: lot ? [{
                        lot: lot,
                        expiry: expiry,
                        expectedQty: expectedQty
                    }] : [],
                    originalData: item
                };
                this.products.set(barcode, product);
            }
        });

        console.log(`[ANTIBIOTICOS] Cargados ${this.products.size} productos con lotes`);
    }

    // =========================================================================
    // PRODUCT LOOKUP
    // =========================================================================

    findProduct(barcode) {
        const normalized = String(barcode).trim();
        const product = this.products.get(normalized);
        if (product) {
            return {
                ...product,
                lots: [...product.lots] // copy lots array
            };
        }
        return null;
    }

    /**
     * Search products by barcode, productCode or name
     */
    searchProducts(query) {
        if (!query) return [];
        const q = String(query).toLowerCase().trim();
        const results = [];
        this.products.forEach((product, barcode) => {
            if (barcode.toLowerCase().includes(q) || 
                (product.productCode && product.productCode.toString().toLowerCase().includes(q)) ||
                (product.name && product.name.toLowerCase().includes(q))) {
                results.push(product);
            }
        });
        return results;
    }

    /**
     * Find a specific lot entry for a barcode
     */
    findLotEntry(barcode, lot) {
        const product = this.findProduct(barcode);
        if (!product) return null;
        return product.lots.find(l => l.lot === lot) || null;
    }

    // =========================================================================
    // SCAN REGISTRATION
    // =========================================================================

    /**
     * Register a scan with lot and expiry information
     * @param {string} barcode
     * @param {number} countedQuantity
     * @param {string} lot - Lot number
     * @param {string} expiryDate - Expiry date string
     * @param {string} notes
     * @returns {Object} Scan record
     */
    registerScan(barcode, countedQuantity, lot, expiryDate, notes = '') {
        const normalizedBarcode = String(barcode).trim();
        const normalizedLot = String(lot).trim();
        const product = this.findProduct(normalizedBarcode);

        if (!product) {
            throw new Error(`Producto con código ${normalizedBarcode} no encontrado`);
        }

        const counted = parseInt(countedQuantity, 10) || 0;

        // Find expected quantity for this specific lot
        const lotEntry = product.lots.find(l => l.lot === normalizedLot);
        const expected = lotEntry ? lotEntry.expectedQty : 0;
        const difference = counted - expected;

        let status;
        if (difference === 0) {
            status = 'exact';
        } else if (difference > 0) {
            status = 'surplus';
        } else {
            status = 'shortage';
        }

        // Determine expiry status
        const expiryStatus = this.getExpiryStatus(expiryDate);

        // Create composite key for this barcode + lot
        const compositeKey = `${normalizedBarcode}__${normalizedLot}`;

        const record = {
            id: this._generateId(),
            timestamp: new Date().toISOString(),
            compositeKey: compositeKey,
            barcode: normalizedBarcode,
            productCode: product.productCode,
            productName: product.name,
            branchCode: product.branchCode,
            lot: normalizedLot,
            expiryDate: expiryDate,
            expiryStatus: expiryStatus,
            expectedQuantity: expected,
            countedQuantity: counted,
            difference: difference,
            status: status,
            notes: notes
        };

        this.scannedRecords.set(compositeKey, record);
        this._saveToLocalStorage();

        return record;
    }

    // =========================================================================
    // EXPIRY STATUS
    // =========================================================================

    /**
     * Determine expiry status for a date
     * @param {string} dateStr - Date string (yyyy-mm-dd or dd/mm/yyyy)
     * @returns {'expired'|'expiring-soon'|'valid'}
     */
    getExpiryStatus(dateStr) {
        if (!dateStr) return 'valid';

        let expiryDate;

        // Try yyyy-mm-dd
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
            expiryDate = new Date(dateStr + 'T00:00:00');
        }
        // Try dd/mm/yyyy
        else if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
            const parts = dateStr.split('/');
            expiryDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
        }
        // Try other formats
        else {
            expiryDate = new Date(dateStr);
        }

        if (isNaN(expiryDate.getTime())) return 'valid';

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const diffMs = expiryDate.getTime() - today.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);

        if (diffDays < 0) return 'expired';
        if (diffDays <= 90) return 'expiring-soon';
        return 'valid';
    }

    /**
     * Format expiry date for display
     */
    formatExpiryDate(dateStr) {
        if (!dateStr) return '—';
        let d;
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
            d = new Date(dateStr + 'T00:00:00');
        } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
            const parts = dateStr.split('/');
            d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
        } else {
            d = new Date(dateStr);
        }
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    // =========================================================================
    // QUERIES
    // =========================================================================

    isProductScanned(barcode) {
        const normalized = String(barcode).trim();
        for (const [key] of this.scannedRecords) {
            if (key.startsWith(normalized + '__')) return true;
        }
        return false;
    }

    getScannedRecord(compositeKey) {
        return this.scannedRecords.get(compositeKey) || null;
    }

    getScannedRecordsByBarcode(barcode) {
        const normalized = String(barcode).trim();
        const records = [];
        this.scannedRecords.forEach((record, key) => {
            if (key.startsWith(normalized + '__')) {
                records.push(record);
            }
        });
        return records;
    }

    getPendingProducts() {
        const pending = [];
        this.products.forEach((product, barcode) => {
            if (!this.isProductScanned(barcode)) {
                pending.push(product);
            }
        });
        return pending;
    }

    // =========================================================================
    // STATISTICS
    // =========================================================================

    getStats() {
        const stats = {
            totalProducts: this.products.size,
            scannedCount: 0,
            recordCount: this.scannedRecords.size,
            exactCount: 0,
            surplusCount: 0,
            shortageCount: 0,
            expiredCount: 0,
            expiringSoonCount: 0,
            validCount: 0,
            pendingCount: 0,
            progress: 0
        };

        // Count unique barcodes scanned
        const scannedBarcodes = new Set();
        this.scannedRecords.forEach(record => {
            scannedBarcodes.add(record.barcode);

            switch (record.status) {
                case 'exact': stats.exactCount++; break;
                case 'surplus': stats.surplusCount++; break;
                case 'shortage': stats.shortageCount++; break;
            }

            switch (record.expiryStatus) {
                case 'expired': stats.expiredCount++; break;
                case 'expiring-soon': stats.expiringSoonCount++; break;
                case 'valid': stats.validCount++; break;
            }
        });

        stats.scannedCount = scannedBarcodes.size;
        stats.pendingCount = stats.totalProducts - stats.scannedCount;
        stats.progress = stats.totalProducts > 0
            ? Math.round((stats.scannedCount / stats.totalProducts) * 100)
            : 0;

        return stats;
    }

    getAllScannedRecords() {
        const records = Array.from(this.scannedRecords.values());
        records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        return records;
    }

    // =========================================================================
    // EXPORT
    // =========================================================================

    downloadReport() {
        if (typeof XLSX === 'undefined') {
            throw new Error('Librería XLSX no disponible para exportar');
        }

        const stats = this.getStats();
        const records = this.getAllScannedRecords();

        // SHEET 1: RESUMEN
        const summaryData = [
            ['REPORTE DE ANTIBIÓTICOS — CONTROL DE LOTES Y CADUCIDADES'],
            [''],
            ['Archivo origen:', this.fileInfo.name || 'N/A'],
            ['Fecha de reporte:', new Date().toLocaleString('es-MX')],
            [''],
            ['RESUMEN DE INVENTARIO'],
            ['Total de productos:', stats.totalProducts],
            ['Productos escaneados:', stats.scannedCount],
            ['Registros de lotes:', stats.recordCount],
            ['Pendientes:', stats.pendingCount],
            ['Progreso:', `${stats.progress}%`],
            [''],
            ['RESULTADOS DE CONTEO'],
            ['Exactos:', stats.exactCount],
            ['Sobrantes (+):', stats.surplusCount],
            ['Faltantes (-):', stats.shortageCount],
            [''],
            ['CONTROL DE CADUCIDAD'],
            ['Caducados:', stats.expiredCount],
            ['Próximos a caducar (< 90 días):', stats.expiringSoonCount],
            ['Vigentes:', stats.validCount]
        ];

        // SHEET 2: TODOS LOS REGISTROS
        const allHeader = [
            'Código Barras', 'Nombre Producto', 'Sucursal',
            'Lote', 'Caducidad', 'Estado Caducidad',
            'Esperado', 'Contado', 'Diferencia', 'Estado',
            'Notas', 'Fecha/Hora'
        ];

        const statusLabels = { exact: 'EXACTO', surplus: 'SOBRANTE', shortage: 'FALTANTE' };
        const expiryLabels = { expired: 'CADUCADO', 'expiring-soon': 'PRÓXIMO', valid: 'VIGENTE' };

        const allData = [allHeader];
        records.forEach(r => {
            allData.push([
                r.barcode, r.productName, r.branchCode,
                r.lot, r.expiryDate, expiryLabels[r.expiryStatus] || r.expiryStatus,
                r.expectedQuantity, r.countedQuantity, r.difference,
                statusLabels[r.status] || r.status,
                r.notes || '',
                new Date(r.timestamp).toLocaleString('es-MX')
            ]);
        });

        // SHEET 3: CONTROL DE CADUCIDAD (sorted by expiry date)
        const expiryHeader = [
            'Código Barras', 'Nombre Producto', 'Lote',
            'Caducidad', 'Estado Caducidad', 'Contado', 'Observaciones'
        ];
        const expiryData = [expiryHeader];

        // Sort by expiry date ascending (soonest first)
        const sortedRecords = [...records].sort((a, b) => {
            const dateA = new Date(a.expiryDate || '9999-12-31');
            const dateB = new Date(b.expiryDate || '9999-12-31');
            return dateA - dateB;
        });

        sortedRecords.forEach(r => {
            const obs = r.expiryStatus === 'expired' ? '⚠️ RETIRAR DEL INVENTARIO' :
                        r.expiryStatus === 'expiring-soon' ? '⚡ PRIORIZAR VENTA' : '';
            expiryData.push([
                r.barcode, r.productName, r.lot,
                r.expiryDate, expiryLabels[r.expiryStatus] || '',
                r.countedQuantity, obs
            ]);
        });

        // BUILD WORKBOOK
        const wb = XLSX.utils.book_new();

        const ws1 = XLSX.utils.aoa_to_sheet(summaryData);
        ws1['!cols'] = [{ wch: 35 }, { wch: 40 }];
        XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');

        const ws2 = XLSX.utils.aoa_to_sheet(allData);
        ws2['!cols'] = [
            { wch: 16 }, { wch: 40 }, { wch: 10 },
            { wch: 16 }, { wch: 14 }, { wch: 16 },
            { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
            { wch: 25 }, { wch: 20 }
        ];
        XLSX.utils.book_append_sheet(wb, ws2, 'Registros');

        const ws3 = XLSX.utils.aoa_to_sheet(expiryData);
        ws3['!cols'] = [
            { wch: 16 }, { wch: 40 }, { wch: 16 },
            { wch: 14 }, { wch: 16 }, { wch: 10 }, { wch: 30 }
        ];
        XLSX.utils.book_append_sheet(wb, ws3, 'Control Caducidad');

        // DOWNLOAD
        const date = new Date().toISOString().split('T')[0];
        const time = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
        const fileName = `antibioticos-${date}_${time}.xlsx`;
        XLSX.writeFile(wb, fileName);

        return fileName;
    }

    // =========================================================================
    // SESSION MANAGEMENT
    // =========================================================================

    clearScannedRecords() {
        this.scannedRecords.clear();
        this._saveToLocalStorage();
    }

    reset() {
        this.products.clear();
        this.scannedRecords.clear();
        this.fileInfo = { name: null, loadedAt: null, totalProducts: 0 };
        localStorage.removeItem('antibioticosChecker_data');
    }

    hasData() {
        return this.products.size > 0;
    }

    getFileInfo() {
        return { ...this.fileInfo };
    }

    // =========================================================================
    // PERSISTENCE
    // =========================================================================

    _generateId() {
        return `abx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    _saveToLocalStorage() {
        try {
            const data = {
                fileInfo: this.fileInfo,
                products: Array.from(this.products.entries()),
                scannedRecords: Array.from(this.scannedRecords.entries()),
                savedAt: new Date().toISOString()
            };
            localStorage.setItem('antibioticosChecker_data', JSON.stringify(data));
        } catch (error) {
            console.warn('[ANTIBIOTICOS] No se pudo guardar en localStorage:', error.message);
        }
    }

    _loadFromLocalStorage() {
        try {
            const savedData = localStorage.getItem('antibioticosChecker_data');
            if (savedData) {
                const data = JSON.parse(savedData);
                this.fileInfo = data.fileInfo || this.fileInfo;
                this.products = new Map(data.products || []);
                this.scannedRecords = new Map(data.scannedRecords || []);

                if (this.products.size > 0) {
                    console.log(`[ANTIBIOTICOS] Sesión restaurada: ${this.products.size} productos, ${this.scannedRecords.size} registros`);
                }
            }
        } catch (error) {
            console.warn('[ANTIBIOTICOS] No se pudo cargar desde localStorage:', error.message);
        }
    }
}
