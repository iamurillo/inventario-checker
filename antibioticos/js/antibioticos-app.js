/* ============================================================
   CONTROL DE ANTIBIÓTICOS — Desktop App (antibioticos-app.js)
   Comprehensive desktop logic for barcode scanning,
   lot/expiry tracking, and inventory management.
   ============================================================ */

// ── Global State ──────────────────────────────────────────────
let inventoryData = null;
let barcodeScanner = null;

const appState = {
  currentProduct: null,
  currentBarcode: null,
  selectedLot: null,
  selectedExpiry: null,
  isScanning: false,
  hasUnsavedScan: false,
  sessionStartTime: null,
  clockInterval: null,
  sessionInterval: null,
  activeFilter: 'all',
  activeSort: 'time-desc',
  searchQuery: '',
  theme: 'dark',
  soundEnabled: true,
  audioContext: null,
};

// ── DOM Cache ─────────────────────────────────────────────────
const DOM = {};

function cacheDOMElements() {
  // Header
  DOM.currentTime = document.getElementById('currentTime');
  DOM.sessionTime = document.getElementById('sessionTime');
  DOM.btnHelp = document.getElementById('btnHelp');
  DOM.themeToggle = document.getElementById('themeToggle');

  // File loader
  DOM.fileInput = document.getElementById('fileInput');
  DOM.fileName = document.getElementById('fileName');

  // Stats
  DOM.statTotal = document.getElementById('statTotal');
  DOM.statScanned = document.getElementById('statScanned');
  DOM.statExact = document.getElementById('statExact');
  DOM.statSurplus = document.getElementById('statSurplus');
  DOM.statShortage = document.getElementById('statShortage');
  DOM.statExpired = document.getElementById('statExpired');
  DOM.statExpiring = document.getElementById('statExpiring');

  // Scanner
  DOM.barcodeInput = document.getElementById('barcodeInput');
  DOM.statusIndicator = document.getElementById('statusIndicator');

  // Result panel
  DOM.resultPanel = document.getElementById('resultPanel');
  DOM.resultPlaceholder = document.getElementById('resultPlaceholder');
  DOM.resultContent = document.getElementById('resultContent');
  DOM.productName = document.getElementById('productName');
  DOM.productBarcode = document.getElementById('productBarcode');
  DOM.productCode = document.getElementById('productCode');
  DOM.productBranch = document.getElementById('productBranch');

  // Lot section
  DOM.lotSectionWrapper = document.getElementById('lotSectionWrapper');
  DOM.lotSelector = document.getElementById('lotSelector');
  DOM.noLotsMessage = document.getElementById('noLotsMessage');
  DOM.lotInput = document.getElementById('lotInput');
  DOM.expiryInput = document.getElementById('expiryInput');
  DOM.expiryBadge = document.getElementById('expiryBadge');
  DOM.lotError = document.getElementById('lotError');
  DOM.expiryError = document.getElementById('expiryError');

  // Quantity
  DOM.expectedQty = document.getElementById('expectedQty');
  DOM.countedQty = document.getElementById('countedQty');
  DOM.btnMinus = document.getElementById('btnMinus');
  DOM.btnPlus = document.getElementById('btnPlus');

  // Difference
  DOM.differenceDisplay = document.getElementById('differenceDisplay');
  DOM.differenceValue = document.getElementById('differenceValue');
  DOM.differenceStatus = document.getElementById('differenceStatus');

  // Notes
  DOM.notesInput = document.getElementById('notesInput');

  // Action buttons
  DOM.btnConfirm = document.getElementById('btnConfirm');
  DOM.btnCancel = document.getElementById('btnCancel');

  // Records
  DOM.recordsBody = document.getElementById('recordsBody');
  DOM.searchInput = document.getElementById('searchInput');
  DOM.filterGroup = document.getElementById('filterGroup');
  DOM.sortSelect = document.getElementById('sortSelect');

  // Action buttons (records)
  DOM.btnExport = document.getElementById('btnExport');
  DOM.btnClear = document.getElementById('btnClear');
  DOM.btnSaveSession = document.getElementById('btnSaveSession');
  DOM.btnPending = document.getElementById('btnPending');

  // Modals
  DOM.modalOverlay = document.getElementById('modalOverlay');
  DOM.modalTitle = document.getElementById('modalTitle');
  DOM.modalMessage = document.getElementById('modalMessage');
  DOM.btnConfirmModal = document.getElementById('btnConfirmModal');
  DOM.btnCancelModal = document.getElementById('btnCancelModal');

  // Pending modal
  DOM.pendingModalOverlay = document.getElementById('pendingModalOverlay');
  DOM.pendingCount = document.getElementById('pendingCount');
  DOM.pendingSearchInput = document.getElementById('pendingSearchInput');
  DOM.pendingList = document.getElementById('pendingList');
  DOM.btnClosePending = document.getElementById('btnClosePending');
  DOM.btnClosePendingBottom = document.getElementById('btnClosePendingBottom');
  DOM.btnMarkAllZero = document.getElementById('btnMarkAllZero');

  // Misc
  DOM.keyboardHelp = document.getElementById('keyboardHelp');
  DOM.notificationContainer = document.getElementById('notificationContainer');
  DOM.countDisplay = document.getElementById('countDisplay');
  DOM.progress = document.getElementById('progress');
}

// ── Initialization ────────────────────────────────────────────
function initApp() {
  cacheDOMElements();
  initTheme();
  initClock();
  initSessionTimer();
  initFileLoader();
  initInventoryData();
  initBarcodeScanner();
  initQuantityControls();
  initActionButtons();
  initRecordActions();
  initFilterAndSort();
  initSearchInput();
  initModals();
  initKeyboardShortcuts();

  // Initialize date scrolls
  initDateScrolls('expDay', 'expMonth', 'expYear', 'expiryInput');

  initHelpToggle();
  initExpiryInputListener();
  restoreSession();

  console.log('💊 Control de Antibióticos — Desktop v1.0.0 inicializado');
}

// ── Clock ─────────────────────────────────────────────────────
function initClock() {
  updateClock();
  appState.clockInterval = setInterval(updateClock, 1000);
}

function updateClock() {
  const now = new Date();
  const options = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  };
  DOM.currentTime.textContent = now.toLocaleDateString('es-MX', options);
}

// ── Session Timer ─────────────────────────────────────────────
function initSessionTimer() {
  appState.sessionStartTime = Date.now();
  updateSessionTimer();
  appState.sessionInterval = setInterval(updateSessionTimer, 1000);
}

function updateSessionTimer() {
  const elapsed = Math.floor((Date.now() - appState.sessionStartTime) / 1000);
  const hours = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const seconds = String(elapsed % 60).padStart(2, '0');
  DOM.sessionTime.textContent = `${hours}:${minutes}:${seconds}`;
}

// ── Theme ─────────────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('antibioticos_theme') || 'dark';
  applyTheme(saved);

  DOM.themeToggle.addEventListener('click', () => {
    const next = appState.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem('antibioticos_theme', next);
  });
}

function applyTheme(theme) {
  appState.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
}

// ── Inventory Data ────────────────────────────────────────────
function initInventoryData() {
  inventoryData = new AntibioticosData();

  if (inventoryData.hasData()) {
    const info = inventoryData.getFileInfo();
    DOM.fileName.textContent = info.name || 'Datos restaurados';
    DOM.fileName.classList.add('loaded');
    setStatusIndicator('ready');
    updateStats();
    restoreTableFromRecords();
    showNotification('info', 'Datos restaurados', `Se cargaron ${info.totalProducts} productos desde la sesión anterior.`);
  }
}

// ── File Loader ───────────────────────────────────────────────
function initFileLoader() {
  DOM.fileInput.addEventListener('change', handleFileSelect);
}

async function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;

  DOM.fileName.textContent = 'Cargando archivo...';
  DOM.fileName.classList.remove('loaded');
  setStatusIndicator('scanning');

  try {
    const result = await inventoryData.loadFromFile(file);
    if (result.success) {
      DOM.fileName.textContent = result.fileName;
      DOM.fileName.classList.add('loaded');
      setStatusIndicator('ready');
      updateStats();
      showNotification('success', 'Archivo cargado', `${result.totalProducts} productos de antibióticos cargados correctamente.`);
      playSound('success');
    } else {
      throw new Error('Error al procesar el archivo');
    }
  } catch (err) {
    DOM.fileName.textContent = 'Error al cargar archivo';
    DOM.fileName.classList.remove('loaded');
    setStatusIndicator('error');
    showNotification('error', 'Error de carga', err.message || 'No se pudo leer el archivo.');
    playSound('error');
  }

  // Reset file input for re-uploading same file
  DOM.fileInput.value = '';
}

// ── Status Indicator ──────────────────────────────────────────
function setStatusIndicator(status) {
  DOM.statusIndicator.className = 'status-indicator';
  if (status) {
    DOM.statusIndicator.classList.add(status);
  }
}

// ── Barcode Scanner ───────────────────────────────────────────
function initBarcodeScanner() {
  barcodeScanner = new BarcodeScanner({
    inputElement: DOM.barcodeInput,
    onScan: handleBarcodeScan,
    onError: handleScanError,
    minLength: 3,
    maxLength: 50,
    debounceMs: 300,
  });

  if (inventoryData && inventoryData.hasData()) {
    barcodeScanner.enable();
  }
}

function handleScanError(error) {
  showNotification('error', 'Error de escaneo', error);
  playSound('error');
}

function handleBarcodeScan(barcode) {
  // Auto-save previous unsaved scan
  if (appState.hasUnsavedScan && appState.currentBarcode !== barcode) {
    autoSavePreviousScan();
  }

  // Flash the barcode input
  DOM.barcodeInput.classList.add('scan-flash');
  setTimeout(() => DOM.barcodeInput.classList.remove('scan-flash'), 300);

  // Find product
  const product = inventoryData.findProduct(barcode);

  if (!product) {
    // Intenta buscar por nombre o código interno si no es código de barras exacto
    const matches = inventoryData.searchProducts(barcode);
    if (matches.length > 0) {
        // Abrir el buscador con el texto precargado
        DOM.pendingSearchInput.value = barcode;
        handleShowPending();
        DOM.pendingSearchInput.dispatchEvent(new Event('input'));
        showNotification('info', 'Búsqueda', `Mostrando resultados para "${barcode}"`);
    } else {
        showNotFoundResult(barcode);
        playSound('error');
    }
    return;
  }

  appState.currentBarcode = barcode;
  appState.currentProduct = product;
  appState.isScanning = true;

  // Determine initial count
  const initialCount = 1;

  displayScanResult(product, initialCount);
  playSound('scan');
  setStatusIndicator('scanning');

  // Flash the result panel
  DOM.resultPanel.classList.add('flash');
  setTimeout(() => DOM.resultPanel.classList.remove('flash'), 400);
}

// ── Display Scan Result ───────────────────────────────────────
function displayScanResult(product, initialCount) {
  // Show result content, hide placeholder
  DOM.resultPlaceholder.style.display = 'none';
  DOM.resultContent.classList.add('active');

  // Product info
  DOM.productName.textContent = product.name || '—';
  DOM.productBarcode.textContent = product.barcode || '—';
  DOM.productCode.textContent = product.productCode || '—';
  DOM.productBranch.textContent = product.branchCode || '—';

  // Build lot selector
  buildLotSelector(product);

  // Clear lot/expiry fields
  DOM.lotInput.value = '';
  DOM.expiryInput.value = '';
  if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate('');
  clearExpiryBadge();
  clearValidationErrors();

  // Set expected quantity based on whether product has lots
  if (product.lots && product.lots.length > 0) {
    // Tiene lotes cargados -> esperamos a que seleccione uno para mostrar su cantidad
    DOM.expectedQty.textContent = '0';
  } else {
    // No hay lotes cargados -> mostrar la existencia total del producto
    DOM.expectedQty.textContent = product.expectedQuantity || '0';
  }
  // Set initial count
  DOM.countedQty.value = initialCount;

  // Enable controls
  DOM.btnMinus.disabled = false;
  DOM.btnPlus.disabled = false;
  DOM.btnConfirm.disabled = false;
  DOM.btnCancel.disabled = false;

  // Update difference
  updateDifference();

  // Clear notes
  DOM.notesInput.value = '';

  // Mark as having unsaved scan
  appState.hasUnsavedScan = true;
  appState.selectedLot = null;
  appState.selectedExpiry = null;

  // Focus lot input if no lots to select from
  if (!product.lots || product.lots.length === 0) {
    setTimeout(() => DOM.lotInput.focus(), 100);
  }
}

// ── Show Not Found ────────────────────────────────────────────
function showNotFoundResult(barcode) {
  DOM.resultPlaceholder.style.display = 'none';
  DOM.resultContent.classList.add('active');

  DOM.productName.textContent = '⚠ Producto no encontrado';
  DOM.productBarcode.textContent = barcode;
  DOM.productCode.textContent = '—';
  DOM.productBranch.textContent = '—';

  // Clear lot selector
  DOM.lotSelector.innerHTML = '';
  DOM.noLotsMessage.classList.remove('hidden');
  DOM.noLotsMessage.textContent = 'Producto no encontrado en el archivo cargado';

  // Clear and enable inputs for manual entry
  DOM.lotInput.value = '';
  DOM.expiryInput.value = '';
  if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate('');
  clearExpiryBadge();
  DOM.expectedQty.textContent = '0';
  DOM.countedQty.value = '';
  DOM.btnMinus.disabled = true;
  DOM.btnPlus.disabled = true;
  DOM.btnConfirm.disabled = true;
  DOM.btnCancel.disabled = false;

  updateDifference();

  showNotification('warning', 'No encontrado', `El código "${barcode}" no se encontró en los datos cargados.`);
}

// ── Lot Selector ──────────────────────────────────────────────
function buildLotSelector(product) {
  DOM.lotSelector.innerHTML = '';

  if (!product.lots || product.lots.length === 0) {
    DOM.noLotsMessage.classList.remove('hidden');
    DOM.noLotsMessage.textContent = 'Sin lotes precargados — ingresa manualmente';
    return;
  }

  DOM.noLotsMessage.classList.add('hidden');

  product.lots.forEach((lotEntry) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'lot-pill';

    // Determine expiry status for the pill color
    const expiryStatus = inventoryData.getExpiryStatus(lotEntry.expiry);
    if (expiryStatus === 'expired') {
      pill.classList.add('expiry-expired');
    } else if (expiryStatus === 'expiring-soon') {
      pill.classList.add('expiry-soon');
    } else {
      pill.classList.add('expiry-valid');
    }

    // Check if already scanned
    const compositeKey = product.barcode + '__' + lotEntry.lot;
    const existingRecord = inventoryData.getScannedRecord(compositeKey);

    // Build pill content
    let pillHTML = `<span class="lot-pill-lot">${escapeHTML(lotEntry.lot)}</span>`;
    if (lotEntry.expiry) {
      pillHTML += `<span class="lot-pill-expiry">${formatDateShort(lotEntry.expiry)}</span>`;
    }
    pillHTML += `<span class="lot-pill-qty">×${lotEntry.expectedQty || 0}</span>`;

    if (existingRecord) {
      pillHTML += ' ✓';
    }

    pill.innerHTML = pillHTML;
    pill.addEventListener('click', () => selectLot(lotEntry.lot, lotEntry.expiry, lotEntry.expectedQty, pill));

    DOM.lotSelector.appendChild(pill);
  });
}

function selectLot(lot, expiry, expectedQty, pillElement) {
  // Deselect all pills
  DOM.lotSelector.querySelectorAll('.lot-pill').forEach((p) => p.classList.remove('selected'));

  // Select clicked pill
  if (pillElement) {
    pillElement.classList.add('selected');
  }

  // Fill input fields
  DOM.lotInput.value = lot || '';
  appState.selectedLot = lot;

  if (expiry) {
    // Parse and format the expiry date for the date input (YYYY-MM-DD)
    const dateForInput = parseDateToInputFormat(expiry);
    DOM.expiryInput.value = dateForInput;
    if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate(dateForInput);
    appState.selectedExpiry = expiry;
    updateExpiryBadge(expiry);
  } else {
    DOM.expiryInput.value = '';
    if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate('');
    appState.selectedExpiry = null;
    clearExpiryBadge();
  }

  // Update expected quantity for this lot
  DOM.expectedQty.textContent = expectedQty || 0;

  // Check if already scanned
  if (appState.currentProduct) {
    const compositeKey = appState.currentBarcode + '__' + lot;
    const existingRecord = inventoryData.getScannedRecord(compositeKey);
    if (existingRecord) {
      DOM.countedQty.value = existingRecord.countedQuantity;
      DOM.notesInput.value = existingRecord.notes || '';
      showNotification('info', 'Lote ya escaneado', `Este lote ya fue registrado con ${existingRecord.countedQuantity} unidades. Puedes actualizar el conteo.`);
    }
  }

  // Clear validation errors
  clearValidationErrors();

  // Update difference
  updateDifference();

  playSound('click');
}

// ── Expiry Badge ──────────────────────────────────────────────
function initExpiryInputListener() {
  DOM.expiryInput.addEventListener('change', () => {
    const val = DOM.expiryInput.value;
    if (val) {
      updateExpiryBadge(val);
      clearValidationError('expiry');
    } else {
      clearExpiryBadge();
    }
  });

  DOM.lotInput.addEventListener('input', () => {
    if (DOM.lotInput.value.trim()) {
      clearValidationError('lot');
    }
  });
}

function updateExpiryBadge(dateStr) {
  if (!dateStr) {
    clearExpiryBadge();
    return;
  }

  const status = inventoryData.getExpiryStatus(dateStr);
  DOM.expiryBadge.className = 'expiry-badge visible';

  switch (status) {
    case 'expired':
      DOM.expiryBadge.classList.add('expired');
      DOM.expiryBadge.textContent = '🔴 CADUCADO';
      break;
    case 'expiring-soon':
      DOM.expiryBadge.classList.add('expiring-soon');
      DOM.expiryBadge.textContent = '🟡 PRÓXIMO A CADUCAR';
      break;
    case 'valid':
      DOM.expiryBadge.classList.add('valid');
      DOM.expiryBadge.textContent = '🟢 VIGENTE';
      break;
    default:
      clearExpiryBadge();
  }
}

function clearExpiryBadge() {
  DOM.expiryBadge.className = 'expiry-badge';
  DOM.expiryBadge.textContent = '';
}

// ── Quantity Controls ─────────────────────────────────────────
function initQuantityControls() {
  DOM.btnMinus.addEventListener('click', () => {
    const current = parseInt(DOM.countedQty.value) || 0;
    if (current > 0) {
      DOM.countedQty.value = current - 1;
      updateDifference();
      showCountFlash(current - 1);
      playSound('click');
    }
  });

  DOM.btnPlus.addEventListener('click', () => {
    const current = parseInt(DOM.countedQty.value) || 0;
    DOM.countedQty.value = current + 1;
    updateDifference();
    showCountFlash(current + 1);
    playSound('click');
  });

  DOM.countedQty.addEventListener('input', () => {
    updateDifference();
  });
}

function updateDifference() {
  const expected = parseInt(DOM.expectedQty.textContent) || 0;
  const counted = parseInt(DOM.countedQty.value) || 0;
  const diff = counted - expected;

  DOM.differenceValue.textContent = diff > 0 ? `+${diff}` : diff.toString();

  // Clear status classes
  DOM.differenceDisplay.className = 'difference-display';

  if (isNaN(parseInt(DOM.countedQty.value)) || DOM.countedQty.value === '') {
    DOM.differenceValue.textContent = '—';
    DOM.differenceStatus.textContent = 'Ingresa cantidad';
    return;
  }

  if (diff === 0) {
    DOM.differenceDisplay.classList.add('exact');
    DOM.differenceStatus.textContent = '✓ Exacto';
  } else if (diff > 0) {
    DOM.differenceDisplay.classList.add('surplus');
    DOM.differenceStatus.textContent = '+ Sobrante';
  } else {
    DOM.differenceDisplay.classList.add('shortage');
    DOM.differenceStatus.textContent = '− Faltante';
  }
}

function showCountFlash(value) {
  DOM.countDisplay.textContent = value;
  DOM.countDisplay.classList.remove('show');
  // Force reflow
  void DOM.countDisplay.offsetWidth;
  DOM.countDisplay.classList.add('show');
  setTimeout(() => DOM.countDisplay.classList.remove('show'), 400);
}

// ── Action Buttons ────────────────────────────────────────────
function initActionButtons() {
  DOM.btnConfirm.addEventListener('click', confirmScan);
  DOM.btnCancel.addEventListener('click', cancelScan);
}

function confirmScan() {
  // Validate required fields
  if (!validateScanFields()) {
    playSound('error');
    return;
  }

  const barcode = appState.currentBarcode;
  const lot = DOM.lotInput.value.trim();
  const expiry = DOM.expiryInput.value;
  const counted = parseInt(DOM.countedQty.value) || 0;
  const notes = DOM.notesInput.value.trim();

  if (!barcode) {
    showNotification('error', 'Error', 'No hay un producto escaneado.');
    return;
  }

  // Register the scan
  const record = inventoryData.registerScan(barcode, counted, lot, expiry, notes);

  if (record) {
    // Add to table
    addRecordToTable(record);

    // Update stats
    updateStats();

    // Notification based on status
    let notifType = 'success';
    let notifTitle = 'Registro exitoso';
    let notifMsg = `${record.productName} — Lote: ${lot}`;

    if (record.expiryStatus === 'expired') {
      notifType = 'error';
      notifTitle = '⚠ Producto CADUCADO registrado';
      notifMsg += ' — ¡CADUCADO!';
    } else if (record.expiryStatus === 'expiring-soon') {
      notifType = 'warning';
      notifTitle = '⚠ Producto próximo a caducar';
      notifMsg += ' — Próximo a caducar';
    }

    if (record.difference !== 0) {
      notifMsg += ` | Diferencia: ${record.difference > 0 ? '+' : ''}${record.difference}`;
    }

    showNotification(notifType, notifTitle, notifMsg);
    playSound('success');

    // MANTENER EL PRODUCTO SELECCIONADO PARA AGREGAR MÁS LOTES
    // En lugar de resetScanState(), solo limpiamos los campos:
    DOM.lotInput.value = '';
    DOM.expiryInput.value = '';
    if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate('');
    DOM.countedQty.value = '';
    DOM.notesInput.value = '';
    clearExpiryBadge();
    clearValidationErrors();
    updateDifference();
    DOM.lotInput.focus();
    
    // Indicador de que pueden seguir
    appState.hasUnsavedScan = false;
    DOM.differenceStatus.textContent = 'Guardado. Puedes agregar otro lote.';
  }
}

function cancelScan() {
  resetScanState();
  showNotification('info', 'Cancelado', 'Escaneo cancelado.');
  playSound('click');
}

function resetScanState() {
  appState.currentProduct = null;
  appState.currentBarcode = null;
  appState.selectedLot = null;
  appState.selectedExpiry = null;
  appState.isScanning = false;
  appState.hasUnsavedScan = false;

  // Hide result content, show placeholder
  DOM.resultContent.classList.remove('active');
  DOM.resultPlaceholder.style.display = '';

  // Clear fields
  DOM.lotInput.value = '';
  DOM.expiryInput.value = '';
  if (DOM.expiryInput.setScrollDate) DOM.expiryInput.setScrollDate('');
  DOM.countedQty.value = '';
  DOM.notesInput.value = '';
  DOM.expectedQty.textContent = '0';
  DOM.lotSelector.innerHTML = '';
  clearExpiryBadge();
  clearValidationErrors();

  // Reset difference
  DOM.differenceDisplay.className = 'difference-display';
  DOM.differenceValue.textContent = '—';
  DOM.differenceStatus.textContent = 'Ingresa cantidad';

  // Disable buttons
  DOM.btnMinus.disabled = true;
  DOM.btnPlus.disabled = true;
  DOM.btnConfirm.disabled = true;
  DOM.btnCancel.disabled = true;

  // Reset status
  setStatusIndicator(inventoryData && inventoryData.hasData() ? 'ready' : '');

  // Clear and re-enable scanner
  if (barcodeScanner) {
    barcodeScanner.clear();
  }
}

// ── Auto-save previous scan ──────────────────────────────────
function autoSavePreviousScan() {
  const lot = DOM.lotInput.value.trim();
  const expiry = DOM.expiryInput.value;

  // Only auto-save if lot and expiry are filled
  if (!lot || !expiry) {
    appState.hasUnsavedScan = false;
    return;
  }

  const barcode = appState.currentBarcode;
  const counted = parseInt(DOM.countedQty.value) || 0;
  const notes = DOM.notesInput.value.trim();

  if (barcode) {
    const record = inventoryData.registerScan(barcode, counted, lot, expiry, notes);
    if (record) {
      addRecordToTable(record);
      updateStats();
      showNotification('info', 'Auto-guardado', `Registro anterior guardado automáticamente: ${record.productName}`);
    }
  }

  appState.hasUnsavedScan = false;
}

// ── Validation ────────────────────────────────────────────────
function validateScanFields() {
  let valid = true;

  // Validate lot
  const lot = DOM.lotInput.value.trim();
  if (!lot) {
    showValidationError('lot', 'El número de lote es obligatorio');
    DOM.lotInput.classList.add('error', 'shake');
    setTimeout(() => DOM.lotInput.classList.remove('shake'), 400);
    valid = false;
  }

  // Validate expiry
  const expiry = DOM.expiryInput.value;
  if (!expiry) {
    showValidationError('expiry', 'La fecha de caducidad es obligatoria');
    DOM.expiryInput.classList.add('error', 'shake');
    setTimeout(() => DOM.expiryInput.classList.remove('shake'), 400);
    valid = false;
  }

  // Validate counted quantity
  const counted = DOM.countedQty.value;
  if (counted === '' || isNaN(parseInt(counted))) {
    DOM.countedQty.classList.add('shake');
    setTimeout(() => DOM.countedQty.classList.remove('shake'), 400);
    showNotification('warning', 'Cantidad requerida', 'Ingresa la cantidad contada.');
    valid = false;
  }

  return valid;
}

function showValidationError(field, message) {
  if (field === 'lot') {
    DOM.lotError.textContent = message;
    DOM.lotError.classList.add('visible');
  } else if (field === 'expiry') {
    DOM.expiryError.textContent = message;
    DOM.expiryError.classList.add('visible');
  }
}

function clearValidationError(field) {
  if (field === 'lot') {
    DOM.lotInput.classList.remove('error');
    DOM.lotError.classList.remove('visible');
  } else if (field === 'expiry') {
    DOM.expiryInput.classList.remove('error');
    DOM.expiryError.classList.remove('visible');
  }
}

function clearValidationErrors() {
  clearValidationError('lot');
  clearValidationError('expiry');
}

// ── Table Management ──────────────────────────────────────────
function addRecordToTable(record) {
  // Remove empty table message if present
  const emptyRow = DOM.recordsBody.querySelector('.empty-table');
  if (emptyRow) emptyRow.remove();

  // Check if row already exists (update)
  const existingRow = DOM.recordsBody.querySelector(`[data-record-id="${record.id}"]`);
  if (existingRow) {
    existingRow.remove();
  }

  const row = createTableRow(record);
  DOM.recordsBody.insertBefore(row, DOM.recordsBody.firstChild);

  // Apply current filter/search
  applyFiltersAndSort();
}

function createTableRow(record) {
  const row = document.createElement('tr');
  row.className = 'new-row';
  row.dataset.recordId = record.id;
  row.dataset.status = record.status;
  row.dataset.expiryStatus = record.expiryStatus;
  row.dataset.barcode = record.barcode;
  row.dataset.productName = (record.productName || '').toLowerCase();
  row.dataset.lot = (record.lot || '').toLowerCase();
  row.dataset.timestamp = record.timestamp;
  row.dataset.expiry = record.expiryDate || '';
  row.dataset.difference = Math.abs(record.difference);

  const time = new Date(record.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Expiry status badge
  let expiryBadgeHTML = '';
  switch (record.expiryStatus) {
    case 'expired':
      expiryBadgeHTML = '<span class="table-expiry-badge expired">CADUCADO</span>';
      break;
    case 'expiring-soon':
      expiryBadgeHTML = '<span class="table-expiry-badge expiring-soon">PRÓXIMO</span>';
      break;
    case 'valid':
      expiryBadgeHTML = '<span class="table-expiry-badge valid">VIGENTE</span>';
      break;
    default:
      expiryBadgeHTML = '<span class="text-muted">—</span>';
  }

  // Status badge
  let statusBadgeHTML = '';
  switch (record.status) {
    case 'exact':
      statusBadgeHTML = '<span class="status-badge exact">Exacto</span>';
      break;
    case 'surplus':
      statusBadgeHTML = '<span class="status-badge surplus">Sobrante</span>';
      break;
    case 'shortage':
      statusBadgeHTML = '<span class="status-badge shortage">Faltante</span>';
      break;
    default:
      statusBadgeHTML = '<span class="status-badge">—</span>';
  }

  // Difference class
  let diffClass = 'cell-diff-zero';
  let diffText = '0';
  if (record.difference > 0) {
    diffClass = 'cell-diff-positive';
    diffText = `+${record.difference}`;
  } else if (record.difference < 0) {
    diffClass = 'cell-diff-negative';
    diffText = record.difference.toString();
  }

  // Format expiry date
  const expiryFormatted = record.expiryDate ? formatDateShort(record.expiryDate) : '—';

  row.innerHTML = `
    <td class="cell-time">${time}</td>
    <td class="cell-barcode">${escapeHTML(record.barcode)}</td>
    <td class="cell-product" title="${escapeHTML(record.productName || '')}">${escapeHTML(record.productName || '—')}</td>
    <td class="cell-lot">${escapeHTML(record.lot || '—')}</td>
    <td class="cell-expiry">${expiryFormatted}</td>
    <td>${expiryBadgeHTML}</td>
    <td class="cell-number">${record.expectedQuantity}</td>
    <td class="cell-number">${record.countedQuantity}</td>
    <td class="cell-number ${diffClass}">${diffText}</td>
    <td>${statusBadgeHTML}</td>
  `;

  return row;
}

function restoreTableFromRecords() {
  const records = inventoryData.getAllScannedRecords();
  if (records.length === 0) return;

  // Remove empty row
  const emptyRow = DOM.recordsBody.querySelector('.empty-table');
  if (emptyRow) emptyRow.remove();

  // Clear existing rows
  DOM.recordsBody.innerHTML = '';

  records.forEach((record) => {
    const row = createTableRow(record);
    row.classList.remove('new-row'); // Don't animate restored rows
    DOM.recordsBody.appendChild(row);
  });
}

function showEmptyTable() {
  DOM.recordsBody.innerHTML = `
    <tr class="empty-table">
      <td colspan="10">No hay antibióticos escaneados. Escanea un código de barras para comenzar.</td>
    </tr>
  `;
}

// ── Filters & Sort ────────────────────────────────────────────
function initFilterAndSort() {
  // Filter buttons
  DOM.filterGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;

    DOM.filterGroup.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    appState.activeFilter = btn.dataset.filter;
    applyFiltersAndSort();
  });

  // Sort select
  DOM.sortSelect.addEventListener('change', () => {
    appState.activeSort = DOM.sortSelect.value;
    applyFiltersAndSort();
  });
}

function initSearchInput() {
  DOM.searchInput.addEventListener('input', () => {
    appState.searchQuery = DOM.searchInput.value.toLowerCase().trim();
    applyFiltersAndSort();
  });
}

function applyFiltersAndSort() {
  const rows = Array.from(DOM.recordsBody.querySelectorAll('tr:not(.empty-table)'));
  if (rows.length === 0) return;

  // Apply filter and search
  rows.forEach((row) => {
    let visible = true;

    // Filter
    const filter = appState.activeFilter;
    if (filter !== 'all') {
      if (filter === 'expired' || filter === 'expiring-soon') {
        visible = row.dataset.expiryStatus === filter;
      } else {
        visible = row.dataset.status === filter;
      }
    }

    // Search
    if (visible && appState.searchQuery) {
      const searchFields = [
        row.dataset.productName || '',
        row.dataset.barcode || '',
        row.dataset.lot || '',
      ].join(' ');
      visible = searchFields.includes(appState.searchQuery);
    }

    row.style.display = visible ? '' : 'none';
  });

  // Sort visible rows
  const visibleRows = rows.filter((r) => r.style.display !== 'none');
  sortRows(visibleRows);

  // Re-append in sorted order
  visibleRows.forEach((row) => DOM.recordsBody.appendChild(row));

  // Also move hidden rows to the end
  rows.filter((r) => r.style.display === 'none').forEach((row) => DOM.recordsBody.appendChild(row));
}

function sortRows(rows) {
  const sort = appState.activeSort;

  rows.sort((a, b) => {
    switch (sort) {
      case 'time-desc':
        return (parseInt(b.dataset.timestamp) || 0) - (parseInt(a.dataset.timestamp) || 0);
      case 'time-asc':
        return (parseInt(a.dataset.timestamp) || 0) - (parseInt(b.dataset.timestamp) || 0);
      case 'name-asc':
        return (a.dataset.productName || '').localeCompare(b.dataset.productName || '');
      case 'expiry-asc':
        return (a.dataset.expiry || '9999').localeCompare(b.dataset.expiry || '9999');
      case 'expiry-desc':
        return (b.dataset.expiry || '').localeCompare(a.dataset.expiry || '');
      case 'diff-desc':
        return (parseInt(b.dataset.difference) || 0) - (parseInt(a.dataset.difference) || 0);
      default:
        return 0;
    }
  });
}

// ── Stats ─────────────────────────────────────────────────────
function updateStats() {
  if (!inventoryData) return;

  const stats = inventoryData.getStats();

  animateStatValue(DOM.statTotal, stats.totalProducts);
  animateStatValue(DOM.statScanned, stats.scannedCount);
  animateStatValue(DOM.statExact, stats.exactCount);
  animateStatValue(DOM.statSurplus, stats.surplusCount);
  animateStatValue(DOM.statShortage, stats.shortageCount);
  animateStatValue(DOM.statExpired, stats.expiredCount);
  animateStatValue(DOM.statExpiring, stats.expiringSoonCount);

  // Update progress
  const progressPct = stats.totalProducts > 0 ? Math.round((stats.scannedCount / stats.totalProducts) * 100) : 0;
  DOM.progress.textContent = `${progressPct}%`;
}

function animateStatValue(element, target) {
  const current = parseInt(element.textContent) || 0;
  if (current === target) return;

  const diff = target - current;
  const steps = Math.min(Math.abs(diff), 20);
  const stepSize = diff / steps;
  let step = 0;

  const interval = setInterval(() => {
    step++;
    if (step >= steps) {
      element.textContent = target;
      clearInterval(interval);
    } else {
      element.textContent = Math.round(current + stepSize * step);
    }
  }, 30);
}

// ── Record Actions ────────────────────────────────────────────
function initRecordActions() {
  DOM.btnExport.addEventListener('click', handleExport);
  DOM.btnClear.addEventListener('click', handleClearSession);
  DOM.btnSaveSession.addEventListener('click', handleSaveSession);
  DOM.btnPending.addEventListener('click', handleShowPending);
}

function handleExport() {
  if (!inventoryData || !inventoryData.hasData()) {
    showNotification('warning', 'Sin datos', 'No hay datos para exportar.');
    return;
  }

  const records = inventoryData.getAllScannedRecords();
  if (records.length === 0) {
    showNotification('warning', 'Sin registros', 'No hay registros escaneados para exportar.');
    return;
  }

  try {
    const fileName = inventoryData.downloadReport();
    showNotification('success', 'Reporte exportado', `Archivo generado: ${fileName}`);
    playSound('success');
  } catch (err) {
    showNotification('error', 'Error de exportación', err.message);
    playSound('error');
  }
}

function handleClearSession() {
  showModal(
    '🗑 Limpiar Sesión',
    '¿Estás seguro de que deseas limpiar TODOS los registros escaneados? Esta acción no se puede deshacer.',
    () => {
      inventoryData.clearScannedRecords();
      showEmptyTable();
      updateStats();
      resetScanState();
      showNotification('info', 'Sesión limpiada', 'Todos los registros han sido eliminados.');
      playSound('click');
    }
  );
}

function handleSaveSession() {
  // Data auto-saves to localStorage via AntibioticosData
  showNotification('success', 'Sesión guardada', 'Los datos se han guardado en el almacenamiento local.');
  playSound('success');
}

// ── Pending Products Modal ────────────────────────────────────
function handleShowPending() {
  if (!inventoryData || !inventoryData.hasData()) {
    showNotification('warning', 'Sin datos', 'Carga un archivo primero.');
    return;
  }

  const allProducts = Array.from(inventoryData.products.values());
  const pendingCount = inventoryData.getPendingProducts().length;
  DOM.pendingCount.textContent = `${allProducts.length} totales | ${pendingCount} pendientes`;
  
  buildPendingList(allProducts);

  DOM.pendingModalOverlay.classList.add('active');
  setTimeout(() => DOM.pendingSearchInput.focus(), 100);
}

function buildPendingList(products, searchFilter = '') {
  DOM.pendingList.innerHTML = '';

  let filtered = products;
  if (searchFilter) {
    filtered = products.filter((p) => {
      const searchIn = `${p.name} ${p.barcode} ${p.productCode}`.toLowerCase();
      return searchIn.includes(searchFilter);
    });
  }

  if (filtered.length === 0) {
    DOM.pendingList.innerHTML = '<p class="text-center text-muted" style="padding:20px;">No se encontraron productos pendientes.</p>';
    return;
  }

  filtered.forEach((product) => {
    const item = document.createElement('div');
    item.className = 'pending-item';

    let lotsHTML = '';
    if (product.lots && product.lots.length > 0) {
      lotsHTML = '<div class="pending-item-lots">';
      product.lots.forEach((l) => {
        lotsHTML += `<span class="pending-item-lot-tag">${escapeHTML(l.lot)} (${l.expectedQty})</span>`;
      });
      lotsHTML += '</div>';
    }

    item.innerHTML = `
      <div class="pending-item-info">
        <div class="pending-item-name">${escapeHTML(product.name)}</div>
        <div class="pending-item-code">${escapeHTML(product.barcode)} | ${escapeHTML(product.productCode || '')}</div>
        ${lotsHTML}
      </div>
      <div class="pending-item-qty">${product.expectedQuantity || 0}</div>
    `;

    // Click to scan this product
    item.addEventListener('click', () => {
      DOM.pendingModalOverlay.classList.remove('active');
      handleBarcodeScan(product.barcode);
      DOM.barcodeInput.value = product.barcode;
    });

    DOM.pendingList.appendChild(item);
  });
}

function initModals() {
  // Confirm modal
  DOM.btnCancelModal.addEventListener('click', closeModal);
  DOM.modalOverlay.addEventListener('click', (e) => {
    if (e.target === DOM.modalOverlay) closeModal();
  });

  // Pending modal
  DOM.btnClosePending.addEventListener('click', closePendingModal);
  DOM.btnClosePendingBottom.addEventListener('click', closePendingModal);
  DOM.pendingModalOverlay.addEventListener('click', (e) => {
    if (e.target === DOM.pendingModalOverlay) closePendingModal();
  });

  // Pending search
  DOM.pendingSearchInput.addEventListener('input', () => {
    const query = DOM.pendingSearchInput.value.toLowerCase().trim();
    const allProducts = inventoryData ? Array.from(inventoryData.products.values()) : [];
    buildPendingList(allProducts, query);
  });

  // Mark all as zero
  DOM.btnMarkAllZero.addEventListener('click', () => {
    showModal(
      '⚠ Marcar todos como 0',
      '¿Estás seguro de marcar TODOS los productos pendientes con cantidad 0? Esto registrará faltantes para todos.',
      () => {
        markAllPendingAsZero();
        closePendingModal();
      }
    );
  });
}

function markAllPendingAsZero() {
  if (!inventoryData) return;

  const pending = inventoryData.getPendingProducts();
  let count = 0;

  pending.forEach((product) => {
    if (product.lots && product.lots.length > 0) {
      product.lots.forEach((lotEntry) => {
        const record = inventoryData.registerScan(
          product.barcode,
          0,
          lotEntry.lot,
          lotEntry.expiry || '',
          'Marcado automáticamente como 0'
        );
        if (record) {
          addRecordToTable(record);
          count++;
        }
      });
    } else {
      const record = inventoryData.registerScan(
        product.barcode,
        0,
        'SIN_LOTE',
        '',
        'Marcado automáticamente como 0 — sin lote asignado'
      );
      if (record) {
        addRecordToTable(record);
        count++;
      }
    }
  });

  updateStats();
  showNotification('warning', 'Pendientes registrados', `${count} registros marcados con cantidad 0.`);
  playSound('click');
}

// ── Modal Helpers ─────────────────────────────────────────────
let modalConfirmCallback = null;

function showModal(title, message, onConfirm) {
  DOM.modalTitle.textContent = title;
  DOM.modalMessage.textContent = message;
  modalConfirmCallback = onConfirm;

  DOM.btnConfirmModal.onclick = () => {
    closeModal();
    if (modalConfirmCallback) modalConfirmCallback();
  };

  DOM.modalOverlay.classList.add('active');
}

function closeModal() {
  DOM.modalOverlay.classList.remove('active');
  modalConfirmCallback = null;
}

function closePendingModal() {
  DOM.pendingModalOverlay.classList.remove('active');
  DOM.pendingSearchInput.value = '';
}

// ── Notifications ─────────────────────────────────────────────
function showNotification(type, title, message, duration = 4000) {
  const container = DOM.notificationContainer;
  const notif = document.createElement('div');
  notif.className = `notification ${type}`;

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

  notif.innerHTML = `
    <span class="notification-icon">${icons[type] || 'ℹ️'}</span>
    <div class="notification-body">
      <div class="notification-title">${escapeHTML(title)}</div>
      <div class="notification-message">${escapeHTML(message)}</div>
    </div>
    <button class="notification-close" aria-label="Cerrar">✕</button>
  `;

  // Close on click
  notif.querySelector('.notification-close').addEventListener('click', () => dismissNotification(notif));
  notif.addEventListener('click', (e) => {
    if (!e.target.closest('.notification-close')) dismissNotification(notif);
  });

  container.appendChild(notif);

  // Auto dismiss
  setTimeout(() => dismissNotification(notif), duration);

  // Limit max notifications
  const notifications = container.querySelectorAll('.notification');
  if (notifications.length > 5) {
    dismissNotification(notifications[0]);
  }
}

function dismissNotification(notif) {
  if (!notif || notif.classList.contains('hiding')) return;
  notif.classList.add('hiding');
  setTimeout(() => notif.remove(), 300);
}

// ── Sound Effects ─────────────────────────────────────────────
function getAudioContext() {
  if (!appState.audioContext) {
    try {
      appState.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      // Audio not supported
    }
  }
  return appState.audioContext;
}

function playSound(type) {
  if (!appState.soundEnabled) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);

    switch (type) {
      case 'scan':
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, ctx.currentTime);
        oscillator.frequency.setValueAtTime(1100, ctx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.15);
        break;

      case 'success':
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(523, ctx.currentTime);
        oscillator.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(784, ctx.currentTime + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.35);
        break;

      case 'error':
        oscillator.type = 'square';
        oscillator.frequency.setValueAtTime(200, ctx.currentTime);
        oscillator.frequency.setValueAtTime(150, ctx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.25);
        break;

      case 'click':
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(600, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.05);
        break;

      default:
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.1);
    }
  } catch (e) {
    // Ignore audio errors
  }
}

// ── Keyboard Shortcuts ────────────────────────────────────────
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Don't intercept when typing in inputs (except specific keys)
    const isInInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);

    // F2 - Focus scanner
    if (e.key === 'F2') {
      e.preventDefault();
      DOM.barcodeInput.focus();
      return;
    }

    // Ctrl+E - Export
    if (e.ctrlKey && e.key === 'e') {
      e.preventDefault();
      handleExport();
      return;
    }

    // Escape - Cancel scan or close modals
    if (e.key === 'Escape') {
      if (DOM.modalOverlay.classList.contains('active')) {
        closeModal();
      } else if (DOM.pendingModalOverlay.classList.contains('active')) {
        closePendingModal();
      } else if (appState.isScanning) {
        cancelScan();
      }
      return;
    }

    // Don't process further shortcuts when in input fields
    if (isInInput) return;

    // Enter - Confirm scan
    if (e.key === 'Enter' && appState.isScanning) {
      e.preventDefault();
      confirmScan();
      return;
    }

    // + and - for quantity
    if (e.key === '+' || e.key === '=') {
      if (appState.isScanning && !DOM.btnPlus.disabled) {
        e.preventDefault();
        DOM.btnPlus.click();
      }
      return;
    }

    if (e.key === '-' || e.key === '_') {
      if (appState.isScanning && !DOM.btnMinus.disabled) {
        e.preventDefault();
        DOM.btnMinus.click();
      }
      return;
    }
  });
}

// ── Help Toggle ───────────────────────────────────────────────
function initHelpToggle() {
  DOM.btnHelp.addEventListener('click', () => {
    DOM.keyboardHelp.classList.toggle('hidden');
  });

  // Close help when clicking outside
  document.addEventListener('click', (e) => {
    if (!DOM.keyboardHelp.classList.contains('hidden') &&
        !DOM.keyboardHelp.contains(e.target) &&
        e.target !== DOM.btnHelp) {
      DOM.keyboardHelp.classList.add('hidden');
    }
  });
}

// ── Session Persistence ───────────────────────────────────────
function restoreSession() {
  // AntibioticosData handles persistence internally via localStorage
  // We just need to restore UI state
  if (inventoryData && inventoryData.hasData()) {
    barcodeScanner.enable();
    updateStats();
    restoreTableFromRecords();
  }
}

// ── Utility Functions ─────────────────────────────────────────
function escapeHTML(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  try {
    // Handle various date formats
    let date;
    if (dateStr instanceof Date) {
      date = dateStr;
    } else if (typeof dateStr === 'string') {
      // Try ISO format first
      if (dateStr.includes('T') || dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        date = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
      } else if (dateStr.includes('/')) {
        // Try DD/MM/YYYY
        const parts = dateStr.split('/');
        if (parts.length === 3) {
          date = new Date(parts[2], parts[1] - 1, parts[0]);
        }
      } else {
        date = new Date(dateStr);
      }
    }

    if (!date || isNaN(date.getTime())) return dateStr;

    return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

function parseDateToInputFormat(dateStr) {
  if (!dateStr) return '';
  try {
    let date;
    if (dateStr instanceof Date) {
      date = dateStr;
    } else if (typeof dateStr === 'string') {
      if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return dateStr; // Already in correct format
      }
      if (dateStr.includes('/')) {
        const parts = dateStr.split('/');
        if (parts.length === 3) {
          // Assume DD/MM/YYYY
          date = new Date(parts[2], parts[1] - 1, parts[0]);
        }
      }
      if (!date) {
        date = new Date(dateStr);
      }
    }

    if (!date || isNaN(date.getTime())) return '';

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  } catch (e) {
    return '';
  }
}

// ── Date Scroll Helper ─────────────────────────────────────────
function initDateScrolls(dayId, monthId, yearId, hiddenInputId) {
  const daySelect = document.getElementById(dayId);
  const monthSelect = document.getElementById(monthId);
  const yearSelect = document.getElementById(yearId);
  const hiddenInput = document.getElementById(hiddenInputId);

  if (!daySelect || !monthSelect || !yearSelect || !hiddenInput) return;

  // Populate Days (1-31)
  for (let i = 1; i <= 31; i++) {
    const val = i.toString().padStart(2, '0');
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = val;
    daySelect.appendChild(opt);
  }

  // Populate Years (Current Year to +15)
  const currentYear = new Date().getFullYear();
  for (let i = currentYear - 1; i <= currentYear + 15; i++) {
    const opt = document.createElement('option');
    opt.value = i.toString();
    opt.textContent = i.toString();
    yearSelect.appendChild(opt);
  }

  // Update hidden input when any changes
  const updateHidden = () => {
    const d = daySelect.value;
    const m = monthSelect.value;
    const y = yearSelect.value;
    if (d && m && y) {
      hiddenInput.value = `${y}-${m}-${d}`;
      hiddenInput.dispatchEvent(new Event('change'));
    } else {
      hiddenInput.value = '';
      hiddenInput.dispatchEvent(new Event('change'));
    }
  };

  daySelect.addEventListener('change', updateHidden);
  monthSelect.addEventListener('change', updateHidden);
  yearSelect.addEventListener('change', updateHidden);

  // Expose a method to set value externally (when selecting a lot pill or clearing)
  hiddenInput.setScrollDate = (dateStr) => {
    if (!dateStr) {
      daySelect.value = '';
      monthSelect.value = '';
      yearSelect.value = '';
      hiddenInput.value = '';
      return;
    }
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      yearSelect.value = parts[0];
      monthSelect.value = parts[1];
      daySelect.value = parts[2];
      hiddenInput.value = dateStr;
    }
  };
}

// ── Bootstrap ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', initApp);
