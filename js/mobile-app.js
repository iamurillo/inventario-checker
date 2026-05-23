/**
 * MOBILE APP — Inventory Checker Mobile with Camera Scanner
 * Uses html5-qrcode for camera barcode scanning
 * Reuses InventoryData from inventory-data.js
 */

// ============================================================================
// STATE
// ============================================================================
let mInventory = null;
let html5Qrcode = null;
let mState = {
    currentTab: 'setup',
    scanCount: 0,
    lastScanned: null,
    cameraRunning: false,
    filter: 'all',
    searchTerm: ''
};
let scanToastTimeout = null;

// ============================================================================
// INIT
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    mInventory = new InventoryData();
    initTabs();
    initSetup();
    initScannerControls();
    initScannerHudButtons();
    initListView();
    initSummaryView();

    // Restore session if data exists
    if (mInventory.hasData()) {
        showToast('Sesión anterior restaurada', 'info');
        switchTab('scanner');
        updateListView();
        updateSummaryView();
    }
});

// ============================================================================
// TAB NAVIGATION
// ============================================================================
function initTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            if (tab === 'scanner' && !mInventory.hasData()) {
                showToast('Carga un inventario primero', 'warning');
                return;
            }
            switchTab(tab);
        });
    });
}

function switchTab(tabName) {
    mState.currentTab = tabName;
    // Update buttons
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const activeBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    // Update views
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const view = document.getElementById(`view-${tabName}`);
    if (view) view.classList.add('active');

    // Handle camera
    if (tabName === 'scanner') {
        startCamera();
    } else {
        stopCamera();
        if (tabName === 'list') updateListView();
        if (tabName === 'summary') updateSummaryView();
    }
}

// ============================================================================
// SETUP VIEW — File Loading
// ============================================================================
function initSetup() {
    const fileInput = document.getElementById('mFileInput');
    fileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        document.getElementById('mFileStatus').textContent = `Cargando ${file.name}...`;
        try {
            const result = await mInventory.loadFromFile(file);
            document.getElementById('mFileStatus').textContent = `✓ ${result.totalProducts} productos cargados`;
            showToast(`${result.totalProducts} productos cargados`, 'success');
            // Update badge and switch to scanner
            updateScanBadge();
            setTimeout(() => switchTab('scanner'), 600);
        } catch (err) {
            document.getElementById('mFileStatus').textContent = `Error: ${err.message}`;
            showToast(err.message, 'error');
        }
    });
}

// ============================================================================
// CAMERA SCANNER
// ============================================================================
function startCamera() {
    if (mState.cameraRunning) return;
    const container = document.getElementById('cameraFeed');

    // Clear any existing content (but not overlays)
    const existingVideo = container.querySelector('#qr-reader');
    if (!existingVideo) {
        const div = document.createElement('div');
        div.id = 'qr-reader';
        div.style.width = '100%';
        div.style.height = '100%';
        container.prepend(div);
    }

    html5Qrcode = new Html5Qrcode('qr-reader');

    const config = {
        fps: 15,
        qrbox: { width: 250, height: 150 },
        aspectRatio: 1.0,
        formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE
        ]
    };

    html5Qrcode.start(
        { facingMode: 'environment' },
        config,
        onScanSuccess,
        () => {} // ignore scan failures (continuous)
    ).then(() => {
        mState.cameraRunning = true;
        // Hide the default html5-qrcode UI chrome
        const qrUI = document.querySelectorAll('#qr-reader > div:not(video), #qr-reader img, #qr-reader__dashboard, #qr-reader__status_span, #qr-reader__header_message');
        qrUI.forEach(el => el.style.display = 'none');
        // Style the video
        const video = document.querySelector('#qr-reader video');
        if (video) {
            video.style.width = '100%';
            video.style.height = '100%';
            video.style.objectFit = 'cover';
            video.style.borderRadius = '0';
        }
        // Update HUD
        updateScannerHUD();
    }).catch(err => {
        console.error('Camera error:', err);
        showToast('No se pudo acceder a la cámara. Verifica permisos y HTTPS.', 'error');
    });
}

function stopCamera() {
    if (!mState.cameraRunning || !html5Qrcode) return;
    html5Qrcode.stop().then(() => {
        mState.cameraRunning = false;
        const reader = document.getElementById('qr-reader');
        if (reader) reader.innerHTML = '';
    }).catch(() => {});
}

// Debounce for scans
let lastScanCode = '';
let lastScanTime = 0;

function onScanSuccess(decodedText) {
    const now = Date.now();
    // Debounce: same code within 1.5s
    if (decodedText === lastScanCode && (now - lastScanTime) < 1500) return;
    // Different code debounce: 400ms
    if (decodedText !== lastScanCode && (now - lastScanTime) < 400) return;

    lastScanCode = decodedText;
    lastScanTime = now;

    processMobileScan(decodedText);
}

function processMobileScan(barcode) {
    if (!mInventory.hasData()) return;

    const product = mInventory.findProduct(barcode);
    if (!product) {
        showToast(`Producto no encontrado: ${barcode}`, 'warning');
        vibrateDevice([100, 50, 100]); // error pattern
        return;
    }

    // Get current count or start at 0
    let currentCount = 0;
    if (mInventory.isProductScanned(barcode)) {
        const existing = mInventory.getScannedRecord(barcode);
        currentCount = existing.countedQuantity;
    }

    // Register scan with +1
    const newCount = currentCount + 1;
    try {
        mInventory.registerScan(barcode, newCount, '');
        mState.scanCount++;
        mState.lastScanned = { name: product.name, count: newCount, barcode };

        // Feedback
        vibrateDevice(50);
        flashScreen();
        showScanToast(product.name, newCount);
        updateScannerHUD();
        updateScanBadge();

        // Also show active product panel for manual adjustment
        selectActiveProduct(barcode);
    } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
    }
}

function vibrateDevice(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
}

function flashScreen() {
    const el = document.getElementById('scanFlash');
    if (!el) return;
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 150);
}

function showScanToast(name, count) {
    const toast = document.getElementById('scanToast');
    if (!toast) return;
    toast.querySelector('.scan-toast-count').textContent = `+1 → ${count}`;
    toast.querySelector('.scan-toast-name').textContent = name;
    toast.classList.add('show');
    if (scanToastTimeout) clearTimeout(scanToastTimeout);
    scanToastTimeout = setTimeout(() => toast.classList.remove('show'), 1200);
}

function updateScannerHUD() {
    const stats = mInventory.getStats();
    const counterEl = document.getElementById('scanCounterNum');
    if (counterEl) counterEl.textContent = stats.scannedCount;
    const lastEl = document.getElementById('scanLastName');
    if (lastEl && mState.lastScanned) {
        lastEl.textContent = `Último: ${mState.lastScanned.name.substring(0, 35)}`;
    }
    const fileEl = document.getElementById('scanHudFile');
    if (fileEl) {
        const info = mInventory.getFileInfo();
        fileEl.textContent = info.name || '';
    }
    // Update active product panel if visible
    updateActiveProductPanel();
}

// ============================================================================
// SCANNER SEARCH & QTY CONTROLS
// ============================================================================

function initScannerHudButtons() {
    // Save session button
    document.getElementById('btnHudSave').addEventListener('click', () => {
        const records = mInventory.getAllScannedRecords();
        if (records.length === 0) {
            showToast('No hay registros para guardar', 'warning');
            return;
        }
        const sessionData = {
            version: '1.0',
            savedAt: new Date().toISOString(),
            totalProducts: mInventory.products.size,
            records: records
        };
        const blob = new Blob([JSON.stringify(sessionData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const date = new Date().toISOString().split('T')[0];
        const time = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
        const fileName = `sesion-movil-${date}_${time}.json`;
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        vibrateDevice(50);
        showToast(`💾 Sesión guardada: ${fileName}`, 'success');
    });

    // Reset session button
    document.getElementById('btnHudReset').addEventListener('click', () => {
        openModal('clearModal');
    });
}

let activeBarcode = null; // barcode of product being edited in scanner

function initScannerControls() {
    const searchInput = document.getElementById('scanSearchInput');
    const searchBtn = document.getElementById('scanSearchBtn');

    // Search on Enter or button click
    searchBtn.addEventListener('click', () => doScannerSearch());
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); doScannerSearch(); }
    });

    // Qty controls
    document.getElementById('scanQtyMinus').addEventListener('click', () => adjustScanQty(-1));
    document.getElementById('scanQtyPlus').addEventListener('click', () => adjustScanQty(1));
    document.getElementById('scanQtySave').addEventListener('click', () => saveScanQty());
}

function doScannerSearch() {
    const input = document.getElementById('scanSearchInput');
    const term = input.value.trim();
    if (!term || !mInventory.hasData()) return;

    // First try exact barcode match
    let product = mInventory.findProduct(term);
    if (product) {
        selectActiveProduct(product.barcode);
        input.value = '';
        return;
    }

    // Search by name (partial match) — find first match
    const allProducts = Array.from(mInventory.products.values());
    const match = allProducts.find(p =>
        p.name.toLowerCase().includes(term.toLowerCase()) ||
        p.barcode.includes(term) ||
        p.productCode.includes(term)
    );

    if (match) {
        selectActiveProduct(match.barcode);
        input.value = '';
    } else {
        showToast(`No se encontró: "${term}"`, 'warning');
    }
}

function selectActiveProduct(barcode) {
    activeBarcode = barcode;
    const product = mInventory.findProduct(barcode);
    if (!product) return;

    // Get current count
    let currentCount = 0;
    if (mInventory.isProductScanned(barcode)) {
        currentCount = mInventory.getScannedRecord(barcode).countedQuantity;
    }

    // Show the active product panel
    const panel = document.getElementById('scanActiveProduct');
    panel.classList.remove('hidden');

    document.getElementById('scanActiveName').textContent = product.name;
    document.getElementById('scanActiveExpected').textContent = product.expectedQuantity;
    document.getElementById('scanQtyDisplay').textContent = currentCount;

    updateActiveDiff(currentCount, product.expectedQuantity);
    vibrateDevice(30);
}

function adjustScanQty(delta) {
    if (!activeBarcode) return;
    const display = document.getElementById('scanQtyDisplay');
    let val = parseInt(display.textContent) || 0;
    val = Math.max(0, val + delta);
    display.textContent = val;

    const product = mInventory.findProduct(activeBarcode);
    if (product) updateActiveDiff(val, product.expectedQuantity);
    vibrateDevice(20);
}

function saveScanQty() {
    if (!activeBarcode) return;
    const display = document.getElementById('scanQtyDisplay');
    const qty = parseInt(display.textContent) || 0;

    try {
        mInventory.registerScan(activeBarcode, qty, '');
        const product = mInventory.findProduct(activeBarcode);
        showToast(`✓ ${product.name.substring(0, 30)} → ${qty}`, 'success');
        vibrateDevice(50);
        flashScreen();
        updateScannerHUD();
        updateScanBadge();

        // Hide the panel
        document.getElementById('scanActiveProduct').classList.add('hidden');
        activeBarcode = null;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function updateActiveDiff(counted, expected) {
    const diffEl = document.getElementById('scanActiveDiff');
    const diff = counted - expected;
    let text = diff === 0 ? '= Exacto' : (diff > 0 ? `+${diff} Sobrante` : `${diff} Faltante`);
    diffEl.textContent = text;
    diffEl.className = 'scan-active-diff ' + (diff === 0 ? 'exact' : diff > 0 ? 'surplus' : 'shortage');
}

function updateActiveProductPanel() {
    if (!activeBarcode) return;
    const product = mInventory.findProduct(activeBarcode);
    if (!product) return;
    let currentCount = 0;
    if (mInventory.isProductScanned(activeBarcode)) {
        currentCount = mInventory.getScannedRecord(activeBarcode).countedQuantity;
    }
    document.getElementById('scanQtyDisplay').textContent = currentCount;
    updateActiveDiff(currentCount, product.expectedQuantity);
}

function updateScanBadge() {
    const badge = document.getElementById('listBadge');
    const stats = mInventory.getStats();
    if (badge) {
        if (stats.scannedCount > 0) {
            badge.textContent = stats.scannedCount;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

// ============================================================================
// LIST VIEW — Review scanned products
// ============================================================================
function initListView() {
    // Search
    document.getElementById('listSearch').addEventListener('input', (e) => {
        mState.searchTerm = e.target.value.toLowerCase();
        renderProductList();
    });
    // Filters
    document.querySelectorAll('.filter-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            mState.filter = pill.dataset.filter;
            renderProductList();
        });
    });
}

function updateListView() {
    renderProductList();
}

function renderProductList() {
    const container = document.getElementById('listContent');
    const records = mInventory.getAllScannedRecords();

    // Apply filters
    let filtered = records;
    if (mState.filter !== 'all') {
        filtered = filtered.filter(r => r.status === mState.filter);
    }
    if (mState.searchTerm) {
        filtered = filtered.filter(r =>
            r.productName.toLowerCase().includes(mState.searchTerm) ||
            r.barcode.toLowerCase().includes(mState.searchTerm)
        );
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="list-empty">
                <div class="list-empty-icon">📦</div>
                <p>${records.length === 0 ? 'No hay productos escaneados' : 'No se encontraron resultados'}</p>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map(r => {
        let diffText = r.difference > 0 ? `+${r.difference}` : `${r.difference}`;
        const statusLabel = { exact: 'Exacto', surplus: 'Sobrante', shortage: 'Faltante' };
        return `
        <div class="product-card" data-barcode="${r.barcode}">
            <div class="product-card-header">
                <div class="product-card-name">${r.productName}</div>
                <span class="product-card-badge ${r.status}">${statusLabel[r.status]}</span>
            </div>
            <div class="product-card-meta">
                <span>📊 ${r.barcode}</span>
            </div>
            <div class="product-card-counts">
                <div class="count-chip">
                    <span class="count-chip-label">Esperado</span>
                    <span class="count-chip-val expected">${r.expectedQuantity}</span>
                </div>
                <div class="count-chip">
                    <span class="count-chip-label">Contado</span>
                    <span class="count-chip-val counted">${r.countedQuantity}</span>
                </div>
                <div class="count-chip">
                    <span class="count-chip-label">Diff</span>
                    <span class="count-chip-diff ${r.status}">${diffText}</span>
                </div>
            </div>
            <div class="product-card-edit">
                <button class="qty-edit-btn" onclick="editQty('${r.barcode}',-1)">−</button>
                <input type="number" class="qty-edit-input" id="qty-${r.barcode}" value="${r.countedQuantity}" min="0">
                <button class="qty-edit-btn" onclick="editQty('${r.barcode}',1)">+</button>
                <button class="qty-edit-save" onclick="saveQty('${r.barcode}')">Guardar</button>
            </div>
        </div>`;
    }).join('');
}

function editQty(barcode, delta) {
    const input = document.getElementById(`qty-${barcode}`);
    if (!input) return;
    let val = parseInt(input.value) || 0;
    val = Math.max(0, val + delta);
    input.value = val;
}

function saveQty(barcode) {
    const input = document.getElementById(`qty-${barcode}`);
    if (!input) return;
    const newQty = parseInt(input.value) || 0;
    try {
        mInventory.registerScan(barcode, newQty, '');
        showToast('Cantidad actualizada', 'success');
        vibrateDevice(30);
        renderProductList();
        updateSummaryView();
        updateScanBadge();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ============================================================================
// SUMMARY VIEW
// ============================================================================
function initSummaryView() {
    // EXPORT — Custom report with differences sheet
    document.getElementById('btnExportXlsx').addEventListener('click', () => {
        if (mInventory.scannedRecords.size === 0) {
            showToast('No hay registros para exportar', 'warning');
            return;
        }
        try {
            exportFullReport();
        } catch (e) { showToast(e.message, 'error'); }
    });

    // CLEAR — Reset everything and go back to file selection
    document.getElementById('btnClearSession').addEventListener('click', () => {
        openModal('clearModal');
    });
    document.getElementById('btnConfirmClear').addEventListener('click', () => {
        closeModal('clearModal');

        // Stop camera first
        stopCamera();

        // Full reset using existing method
        mInventory.reset();
        mState.scanCount = 0;
        mState.lastScanned = null;
        activeBarcode = null;

        // Hide active product panel
        const panel = document.getElementById('scanActiveProduct');
        if (panel) panel.classList.add('hidden');

        // Reset file input so user can re-select same file
        const fileInput = document.getElementById('mFileInput');
        if (fileInput) fileInput.value = '';
        document.getElementById('mFileStatus').textContent = '';

        // Reset badge
        const badge = document.getElementById('listBadge');
        if (badge) badge.classList.add('hidden');

        // Switch to setup view
        switchTab('setup');

        showToast('Sesión limpiada. Carga un nuevo inventario.', 'success');
    });
    document.getElementById('btnCancelClear').addEventListener('click', () => closeModal('clearModal'));

    // MARK ALL ZERO
    document.getElementById('btnMarkZero').addEventListener('click', () => {
        openModal('zeroModal');
    });
    document.getElementById('btnConfirmZero').addEventListener('click', () => {
        const pending = mInventory.getPendingProducts();
        let count = 0;
        pending.forEach(p => {
            try {
                mInventory.registerScan(p.barcode, 0, 'Marcado como 0');
                count++;
            } catch(e) {}
        });
        closeModal('zeroModal');
        showToast(`${count} productos marcados como 0`, 'success');
        updateSummaryView();
        updateListView();
        updateScanBadge();
    });
    document.getElementById('btnCancelZero').addEventListener('click', () => closeModal('zeroModal'));
}

/**
 * Generates a full Excel report with 3 sheets:
 * 1. Resumen — summary stats
 * 2. Registros — all scanned products
 * 3. Diferencias — only products with differences (surplus/shortage)
 */
function exportFullReport() {
    if (typeof XLSX === 'undefined') {
        showToast('Librería XLSX no disponible', 'error');
        return;
    }

    const stats = mInventory.getStats();
    const records = mInventory.getAllScannedRecords();
    const fileInfo = mInventory.getFileInfo();
    const statusLabels = { exact: 'EXACTO', surplus: 'SOBRANTE', shortage: 'FALTANTE' };

    // === SHEET 1: RESUMEN ===
    const summaryData = [
        ['REPORTE DE REVISIÓN DE INVENTARIO — MÓVIL'],
        [''],
        ['Archivo origen:', fileInfo.name || 'N/A'],
        ['Fecha de reporte:', new Date().toLocaleString('es-MX')],
        [''],
        ['RESUMEN'],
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

    // === SHEET 2: TODOS LOS REGISTROS ===
    const allHeader = ['Código Barras', 'Nombre Producto', 'Sucursal', 'Esperado', 'Contado', 'Diferencia', 'Estado', 'Notas', 'Fecha/Hora'];
    const allData = [allHeader];
    records.forEach(r => {
        allData.push([
            r.barcode, r.productName, r.branchCode,
            r.expectedQuantity, r.countedQuantity, r.difference,
            statusLabels[r.status] || r.status,
            r.notes || '',
            new Date(r.timestamp).toLocaleString('es-MX')
        ]);
    });

    // === SHEET 3: SOLO DIFERENCIAS ===
    const diffRecords = records.filter(r => r.status !== 'exact');
    const diffHeader = ['Código Barras', 'Nombre Producto', 'Esperado', 'Contado', 'Diferencia', 'Estado'];
    const diffData = [diffHeader];

    // Sort: biggest shortage first, then surplus
    diffRecords.sort((a, b) => a.difference - b.difference);

    diffRecords.forEach(r => {
        const diffText = r.difference > 0 ? `+${r.difference}` : `${r.difference}`;
        diffData.push([
            r.barcode, r.productName,
            r.expectedQuantity, r.countedQuantity, diffText,
            statusLabels[r.status]
        ]);
    });

    // Add pending (not scanned) products as missing
    const pending = mInventory.getPendingProducts();
    pending.forEach(p => {
        diffData.push([
            p.barcode, p.name,
            p.expectedQuantity, 'NO ESCANEADO', `-${p.expectedQuantity}`,
            'SIN ESCANEAR'
        ]);
    });

    // Add totals row
    diffData.push([]);
    diffData.push(['', 'TOTAL DIFERENCIAS', '', '', stats.totalDifference, `${diffRecords.length} productos con diferencia + ${pending.length} sin escanear`]);

    // === BUILD WORKBOOK ===
    const wb = XLSX.utils.book_new();

    const ws1 = XLSX.utils.aoa_to_sheet(summaryData);
    ws1['!cols'] = [{ wch: 25 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');

    const ws2 = XLSX.utils.aoa_to_sheet(allData);
    ws2['!cols'] = [{ wch: 16 }, { wch: 40 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 25 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Todos los Registros');

    const ws3 = XLSX.utils.aoa_to_sheet(diffData);
    ws3['!cols'] = [{ wch: 16 }, { wch: 40 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Diferencias');

    // Download
    const date = new Date().toISOString().split('T')[0];
    const time = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
    const fileName = `reporte-inventario-movil-${date}_${time}.xlsx`;
    XLSX.writeFile(wb, fileName);

    vibrateDevice(50);
    showToast(`📥 Reporte exportado: ${fileName}`, 'success');
}

function updateSummaryView() {
    const stats = mInventory.getStats();

    // Stats cards
    document.getElementById('sumTotal').textContent = stats.totalProducts;
    document.getElementById('sumScanned').textContent = stats.scannedCount;
    document.getElementById('sumExact').textContent = stats.exactCount;
    document.getElementById('sumSurplus').textContent = stats.surplusCount;
    document.getElementById('sumShortage').textContent = stats.shortageCount;
    document.getElementById('sumPending').textContent = stats.pendingCount;

    // Progress ring
    const pct = stats.progress;
    document.getElementById('progressPct').textContent = `${pct}%`;
    const circle = document.getElementById('progressRing');
    if (circle) {
        const circumference = 2 * Math.PI * 58;
        circle.style.strokeDasharray = circumference;
        circle.style.strokeDashoffset = circumference - (pct / 100) * circumference;
    }
}

// ============================================================================
// MODALS
// ============================================================================
function openModal(id) {
    document.getElementById(id).classList.add('open');
}
function closeModal(id) {
    document.getElementById(id).classList.remove('open');
}

// ============================================================================
// TOAST NOTIFICATIONS
// ============================================================================
function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('mToastContainer');
    const toast = document.createElement('div');
    toast.className = `m-toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}
