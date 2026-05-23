/* =============================================
   ANTIBIÓTICOS MOBILE — App Logic
   Complete scanner, list, summary, export
   ============================================= */

// ── State ──────────────────────────────────────
let mInventory = null;
let html5Qrcode = null;
let mState = {
  currentTab: 'setup',
  scanCount: 0,
  lastScanned: null,
  cameraRunning: false,
  cameraPaused: false,
  torchOn: false,
  filter: 'all',
  searchTerm: '',
  sortBy: 'name'
};
let activeBarcode = null;
let activeLot = null;
let activeQty = 0;
let scanDebounceTimer = null;
const SCAN_DEBOUNCE_MS = 1500;

// ── DOM Ready ──────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  mInventory = new AntibioticosData();
  initTabs();
  initSetup();
  initScannerControls();
  initHUDButtons();
  initListView();
  initSummaryView();
  initModals();

  // Initialize date scrolls
  initDateScrolls('scanExpDay', 'scanExpMonth', 'scanExpYear', 'scanExpiryInput');

  // Restore session if data exists
  if (mInventory.hasData()) {
    restoreSession();
  }
});

// ── Tab Navigation ─────────────────────────────
function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });
}

function switchTab(tab) {
  // Hide all views
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

  // Show target view
  const view = document.getElementById(`view-${tab}`);
  if (view) {
    view.classList.add('active');
  }

  // Highlight tab button
  const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');

  mState.currentTab = tab;

  // Camera management
  if (tab === 'scanner') {
    if (!mState.cameraRunning && mInventory.hasData()) {
      startCamera();
    }
  } else {
    if (mState.cameraRunning) {
      stopCamera();
    }
  }

  // Refresh views
  if (tab === 'list') renderProductList();
  if (tab === 'summary') updateSummaryView();
}

// ── Setup ──────────────────────────────────────
function initSetup() {
  const fileInput = document.getElementById('mFileInput');
  const fileStatus = document.getElementById('mFileStatus');

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    fileStatus.textContent = 'Cargando archivo...';
    fileStatus.className = 'file-status';

    try {
      const result = await mInventory.loadFromFile(file);
      if (result.success) {
        fileStatus.textContent = `✓ ${result.totalProducts} antibióticos cargados de "${result.fileName}"`;
        fileStatus.className = 'file-status success';
        showToast(`${result.totalProducts} antibióticos cargados`, 'success');

        // Switch to scanner after short delay
        setTimeout(() => {
          switchTab('scanner');
          updateScanHUD();
        }, 800);
      } else {
        fileStatus.textContent = '✗ Error al cargar el archivo';
        fileStatus.className = 'file-status error';
        showToast('Error al cargar archivo', 'error');
      }
    } catch (err) {
      fileStatus.textContent = `✗ ${err.message || 'Error desconocido'}`;
      fileStatus.className = 'file-status error';
      showToast('Error al procesar archivo', 'error');
    }
  });
}

function restoreSession() {
  const stats = mInventory.getStats();
  mState.scanCount = stats.recordCount;
  updateScanHUD();
  updateScanBadge();
  showToast('Sesión restaurada', 'info');

  // Go to scanner
  switchTab('scanner');
}

// ── Camera Scanner ─────────────────────────────
function startCamera() {
  if (mState.cameraRunning) return;

  const cameraFeedEl = document.getElementById('cameraFeed');

  // Create a div for html5-qrcode if needed
  let readerEl = document.getElementById('qr-reader');
  if (!readerEl) {
    readerEl = document.createElement('div');
    readerEl.id = 'qr-reader';
    readerEl.style.cssText = 'position:absolute;inset:0;z-index:1;';
    cameraFeedEl.prepend(readerEl);
  }

  html5Qrcode = new Html5Qrcode('qr-reader');

  const config = {
    fps: 12,
    qrbox: { width: 240, height: 160 },
    formatsToSupport: [
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.CODE_39,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E,
      Html5QrcodeSupportedFormats.ITF,
      Html5QrcodeSupportedFormats.QR_CODE
    ],
    experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    rememberLastUsedCamera: true,
    showTorchButtonIfSupported: false
  };

  html5Qrcode.start(
    { facingMode: 'environment' },
    config,
    onScanSuccess,
    () => {} // ignore scan failures (constant stream)
  ).then(() => {
    mState.cameraRunning = true;
    mState.cameraPaused = false;
    document.getElementById('btnPause').textContent = '⏸️';

    // Style the video element
    const video = cameraFeedEl.querySelector('video');
    if (video) {
      video.style.cssText = 'width:100%!important;height:100%!important;object-fit:cover!important;';
    }
    // Hide html5-qrcode's built-in UI elements
    const readerContainer = document.getElementById('qr-reader');
    if (readerContainer) {
      const uiElements = readerContainer.querySelectorAll('div:not(:first-child), img, span');
      uiElements.forEach(el => {
        if (!el.querySelector('video') && el.tagName !== 'VIDEO') {
          el.style.display = 'none';
        }
      });
    }
  }).catch(err => {
    console.error('Camera start error:', err);
    showToast('No se pudo iniciar la cámara', 'error');
  });
}

function stopCamera() {
  if (!html5Qrcode || !mState.cameraRunning) return;
  html5Qrcode.stop().then(() => {
    mState.cameraRunning = false;
    mState.cameraPaused = false;
    html5Qrcode = null;
  }).catch(() => {
    mState.cameraRunning = false;
    html5Qrcode = null;
  });
}

function onScanSuccess(decodedText) {
  // Debounce
  if (scanDebounceTimer) return;
  scanDebounceTimer = setTimeout(() => { scanDebounceTimer = null; }, SCAN_DEBOUNCE_MS);

  const barcode = decodedText.trim();
  if (!barcode) return;

  vibrateDevice(50);
  processMobileScan(barcode);
}

// ── Process Scan ───────────────────────────────
function processMobileScan(barcode) {
  const product = mInventory.findProduct(barcode);

  if (!product) {
    showToast(`Código ${barcode} no encontrado en el archivo`, 'warning');
    return;
  }

  activeBarcode = barcode;
  activeLot = null;
  activeQty = 1;

  // Show active product panel
  const panel = document.getElementById('scanActiveProduct');
  panel.classList.remove('hidden');

  // Set name
  document.getElementById('scanActiveName').textContent = product.name;

  // Build lot selector pills
  buildLotSelector(product);

  // Clear inputs
  document.getElementById('scanLotInput').value = '';
  const expInput = document.getElementById('scanExpiryInput');
  expInput.value = '';
  if (expInput.setScrollDate) expInput.setScrollDate('');
  document.getElementById('scanExpiryBadge').innerHTML = '';
  document.getElementById('scanQtyDisplay').textContent = '1';
  activeQty = 1;

  // Update expected
  document.getElementById('scanActiveExpected').textContent = product.expectedQuantity || 0;
  document.getElementById('scanActiveDiff').textContent = '—';
  document.getElementById('scanActiveDiff').className = 'scan-active-diff';

  // Update last scanned display
  document.getElementById('scanLastName').textContent = product.name;

  // Flash
  flashScreen();

  // Scroll panel into view
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function buildLotSelector(product) {
  const container = document.getElementById('scanLotSelector');
  container.innerHTML = '';

  if (!product.lots || product.lots.length === 0) return;

  product.lots.forEach(lotEntry => {
    const pill = document.createElement('button');
    pill.className = 'lot-pill';
    pill.innerHTML = `${lotEntry.lot} <span class="lot-pill-expiry">${formatDateShort(lotEntry.expiry)}</span>`;
    pill.addEventListener('click', () => {
      selectMobileLot(lotEntry.lot, lotEntry.expiry, lotEntry.expectedQty);
      // Highlight selected
      container.querySelectorAll('.lot-pill').forEach(p => p.classList.remove('selected'));
      pill.classList.add('selected');
    });
    container.appendChild(pill);
  });
}

function selectMobileLot(lot, expiry, expectedQty) {
  activeLot = lot;

  // Fill inputs
  document.getElementById('scanLotInput').value = lot;

  // Convert expiry to date input format (YYYY-MM-DD)
  const expiryDate = parseExpiryToISO(expiry);
  const expInput = document.getElementById('scanExpiryInput');
  expInput.value = expiryDate;
  if (expInput.setScrollDate) expInput.setScrollDate(expiryDate);

  // Update expiry badge
  updateExpiryBadgeDisplay(expiryDate);

  // Update expected for this specific lot
  if (expectedQty !== undefined && expectedQty !== null) {
    document.getElementById('scanActiveExpected').textContent = expectedQty;
    updateDiffDisplay(expectedQty, activeQty);
  }

  // Check if this lot was already scanned
  const compositeKey = activeBarcode + '__' + lot;
  const existingRecord = mInventory.getScannedRecord(compositeKey);
  if (existingRecord) {
    activeQty = existingRecord.countedQuantity;
    document.getElementById('scanQtyDisplay').textContent = activeQty;
    updateDiffDisplay(expectedQty || 0, activeQty);
    showToast(`Lote ${lot} ya registrado (cant: ${activeQty}). Puedes actualizar.`, 'info');
  }
}

// ── Scanner Controls ───────────────────────────
function initScannerControls() {
  // Qty buttons
  document.getElementById('scanQtyMinus').addEventListener('click', () => {
    if (activeQty > 0) {
      activeQty--;
      document.getElementById('scanQtyDisplay').textContent = activeQty;
      updateActiveDiff();
    }
  });

  document.getElementById('scanQtyPlus').addEventListener('click', () => {
    activeQty++;
    document.getElementById('scanQtyDisplay').textContent = activeQty;
    updateActiveDiff();
  });

  // Save button
  document.getElementById('scanQtySave').addEventListener('click', saveMobileScan);

  // Expiry input change
  document.getElementById('scanExpiryInput').addEventListener('change', (e) => {
    updateExpiryBadgeDisplay(e.target.value);
  });

  // Search button
  document.getElementById('scanSearchBtn').addEventListener('click', () => {
    const term = document.getElementById('scanSearchInput').value.trim();
    if (!term) return;
    searchAndShowProduct(term);
  });

  document.getElementById('scanSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('scanSearchBtn').click();
    }
  });

  // Manual barcode
  document.getElementById('manualBarcodeBtn').addEventListener('click', () => {
    const barcode = document.getElementById('manualBarcodeInput').value.trim();
    if (!barcode) return;
    processMobileScan(barcode);
    document.getElementById('manualBarcodeInput').value = '';
  });

  document.getElementById('manualBarcodeInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('manualBarcodeBtn').click();
    }
  });
}

function searchAndShowProduct(term) {
  const termLower = term.toLowerCase();
  let found = null;

  for (const [barcode, product] of mInventory.products) {
    if (
      barcode.includes(term) ||
      (product.productCode && product.productCode.toString().includes(term)) ||
      product.name.toLowerCase().includes(termLower)
    ) {
      found = product;
      break;
    }
  }

  if (found) {
    processMobileScan(found.barcode);
    document.getElementById('scanSearchInput').value = '';
  } else {
    showToast('Antibiótico no encontrado', 'warning');
  }
}

function updateActiveDiff() {
  const expected = parseInt(document.getElementById('scanActiveExpected').textContent) || 0;
  updateDiffDisplay(expected, activeQty);
}

function updateDiffDisplay(expected, counted) {
  const diff = counted - expected;
  const el = document.getElementById('scanActiveDiff');
  if (diff === 0) {
    el.textContent = '✓ Exacto';
    el.className = 'scan-active-diff ok';
  } else if (diff > 0) {
    el.textContent = `+${diff} sobrante`;
    el.className = 'scan-active-diff warn';
  } else {
    el.textContent = `${diff} faltante`;
    el.className = 'scan-active-diff err';
  }
}

// ── Save Scan ──────────────────────────────────
function saveMobileScan() {
  if (!activeBarcode) {
    showToast('Escanea un producto primero', 'warning');
    return;
  }

  const lot = document.getElementById('scanLotInput').value.trim();
  const expiry = document.getElementById('scanExpiryInput').value;

  // Validate LOT (required)
  if (!lot) {
    showToast('⚠️ El LOTE es obligatorio', 'error');
    document.getElementById('scanLotInput').focus();
    return;
  }

  // Validate EXPIRY (required)
  if (!expiry) {
    showToast('⚠️ La CADUCIDAD es obligatoria', 'error');
    document.getElementById('scanExpiryInput').focus();
    return;
  }

  // Register scan
  const record = mInventory.registerScan(activeBarcode, activeQty, lot, expiry, '');

  if (record) {
    mState.scanCount = mInventory.getStats().recordCount;

    // Update HUD
    updateScanHUD();
    updateScanBadge();

    // Feedback
    vibrateDevice(100);
    flashScreen();
    showScanToast(record.productName, activeQty);
    showToast(`✓ ${record.productName} — Lote: ${lot} guardado. Puedes agregar otro.`, 'success');

    // Keep active panel open, just reset inputs for next lot
    document.getElementById('scanLotInput').value = '';
    const expInput = document.getElementById('scanExpiryInput');
    expInput.value = '';
    if (expInput.setScrollDate) expInput.setScrollDate('');
    activeLot = null;
    activeQty = 0;
    document.getElementById('scanQtyDisplay').textContent = activeQty;
    updateExpiryBadgeDisplay('');
    updateActiveDiff();
    
    // Focus lot input for quick entry
    document.getElementById('scanLotInput').focus();
  }
}

// ── HUD Buttons ────────────────────────────────
function initHUDButtons() {
  // Torch
  document.getElementById('btnTorch').addEventListener('click', toggleTorch);

  // Pause/Resume
  document.getElementById('btnPause').addEventListener('click', togglePause);

  // Save session (download JSON)
  document.getElementById('btnHudSave').addEventListener('click', saveSessionJSON);

  // Reset
  document.getElementById('btnHudReset').addEventListener('click', () => {
    openModal('clearModal');
  });
}

function toggleTorch() {
  if (!html5Qrcode || !mState.cameraRunning) return;
  try {
    const track = html5Qrcode.getRunningTrackSettings && html5Qrcode.getRunningTrackCameraCapabilities
      ? html5Qrcode.getRunningTrackCameraCapabilities() : null;
    if (track && track.torchFeature && track.torchFeature().isSupported()) {
      mState.torchOn = !mState.torchOn;
      track.torchFeature().apply(mState.torchOn);
      document.getElementById('btnTorch').textContent = mState.torchOn ? '💡' : '🔦';
    } else {
      // Fallback: try via track constraints
      const videoEl = document.querySelector('#qr-reader video');
      if (videoEl && videoEl.srcObject) {
        const videoTrack = videoEl.srcObject.getVideoTracks()[0];
        if (videoTrack) {
          mState.torchOn = !mState.torchOn;
          videoTrack.applyConstraints({ advanced: [{ torch: mState.torchOn }] });
          document.getElementById('btnTorch').textContent = mState.torchOn ? '💡' : '🔦';
        }
      }
    }
  } catch (e) {
    showToast('Linterna no disponible', 'warning');
  }
}

function togglePause() {
  if (!html5Qrcode || !mState.cameraRunning) return;
  if (mState.cameraPaused) {
    html5Qrcode.resume();
    mState.cameraPaused = false;
    document.getElementById('btnPause').textContent = '⏸️';
    showToast('Cámara reanudada', 'info');
  } else {
    html5Qrcode.pause(true);
    mState.cameraPaused = true;
    document.getElementById('btnPause').textContent = '▶️';
    showToast('Cámara pausada', 'info');
  }
}

function saveSessionJSON() {
  const records = mInventory.getAllScannedRecords();
  if (records.length === 0) {
    showToast('No hay registros para guardar', 'warning');
    return;
  }

  const data = {
    exportDate: new Date().toISOString(),
    fileInfo: mInventory.getFileInfo(),
    stats: mInventory.getStats(),
    records: records
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `antibioticos_sesion_${formatDateFile(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);

  showToast('Sesión guardada', 'success');
}

function updateScanHUD() {
  const stats = mInventory.getStats();
  document.getElementById('scanCounterNum').textContent = stats.recordCount;

  const fileInfo = mInventory.getFileInfo();
  if (fileInfo) {
    document.getElementById('scanHudFile').textContent = `${fileInfo.name} — ${stats.totalProducts} productos`;
  }
}

function updateScanBadge() {
  const stats = mInventory.getStats();
  const badge = document.getElementById('listBadge');
  if (stats.recordCount > 0) {
    badge.textContent = stats.recordCount;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

// ── List View ──────────────────────────────────
function initListView() {
  // Filter pills
  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      mState.filter = pill.dataset.filter;
      renderProductList();
    });
  });

  // Search
  document.getElementById('listSearch').addEventListener('input', (e) => {
    mState.searchTerm = e.target.value.trim().toLowerCase();
    renderProductList();
  });

  // Sort
  document.getElementById('listSort').addEventListener('change', (e) => {
    mState.sortBy = e.target.value;
    renderProductList();
  });
}

function renderProductList() {
  const container = document.getElementById('listContent');
  let records = mInventory.getAllScannedRecords();

  // For pending filter we use a different source
  let items = [];

  if (mState.filter === 'pending') {
    const pendingProducts = mInventory.getPendingProducts();
    items = pendingProducts.map(p => ({
      barcode: p.barcode,
      productName: p.name,
      productCode: p.productCode,
      lot: '—',
      expiryDate: '',
      expiryStatus: '',
      expectedQuantity: p.expectedQuantity,
      countedQuantity: null,
      difference: null,
      status: 'pending',
      isPending: true
    }));
  } else {
    items = records.map(r => ({ ...r, isPending: false }));

    // Apply filter
    if (mState.filter === 'exact') items = items.filter(r => r.status === 'exact');
    else if (mState.filter === 'surplus') items = items.filter(r => r.status === 'surplus');
    else if (mState.filter === 'shortage') items = items.filter(r => r.status === 'shortage');
    else if (mState.filter === 'expired') items = items.filter(r => r.expiryStatus === 'expired');
    else if (mState.filter === 'expiring-soon') items = items.filter(r => r.expiryStatus === 'expiring-soon');
  }

  // Apply search
  if (mState.searchTerm) {
    const st = mState.searchTerm;
    items = items.filter(r =>
      (r.productName && r.productName.toLowerCase().includes(st)) ||
      (r.barcode && r.barcode.includes(st)) ||
      (r.lot && r.lot.toLowerCase().includes(st)) ||
      (r.productCode && r.productCode.toString().includes(st))
    );
  }

  // Sort
  items = sortItems(items, mState.sortBy);

  if (items.length === 0) {
    container.innerHTML = `
      <div class="list-empty">
        <div class="list-empty-icon">💊</div>
        <p>${mState.filter === 'all' && !mState.searchTerm ? 'No hay antibióticos escaneados' : 'Sin resultados para este filtro'}</p>
      </div>`;
    return;
  }

  let html = '';
  items.forEach(item => {
    html += buildProductCard(item);
  });
  container.innerHTML = html;

  // Attach event listeners
  attachCardListeners();
}

function sortItems(items, sortBy) {
  const sorted = [...items];
  switch (sortBy) {
    case 'name':
      sorted.sort((a, b) => (a.productName || '').localeCompare(b.productName || ''));
      break;
    case 'expiry-asc':
      sorted.sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));
      break;
    case 'expiry-desc':
      sorted.sort((a, b) => (b.expiryDate || '').localeCompare(a.expiryDate || ''));
      break;
    case 'diff-asc':
      sorted.sort((a, b) => (a.difference || 0) - (b.difference || 0));
      break;
    case 'diff-desc':
      sorted.sort((a, b) => (b.difference || 0) - (a.difference || 0));
      break;
  }
  return sorted;
}

function buildProductCard(item) {
  const statusClass = item.status || '';
  const statusLabel = getStatusLabel(item.status);
  const diffClass = getDiffClass(item.status);
  const expiryPillHtml = buildExpiryPill(item.expiryStatus);
  const compositeKey = item.barcode + '__' + (item.lot || '');
  const safeKey = escapeAttr(compositeKey);
  const counted = item.countedQuantity !== null ? item.countedQuantity : '—';
  const diff = item.difference !== null ? (item.difference > 0 ? `+${item.difference}` : item.difference) : '—';

  return `
    <div class="product-card" data-key="${safeKey}" data-barcode="${escapeAttr(item.barcode)}" data-lot="${escapeAttr(item.lot || '')}">
      <div class="product-card-header">
        <div class="product-card-name">${escapeHtml(item.productName || '—')}</div>
        ${!item.isPending ? `<span class="status-badge ${statusClass}">${statusLabel}</span>` : '<span class="status-badge" style="background:var(--zinc-800);color:var(--zinc-400)">Pendiente</span>'}
      </div>
      <div class="product-card-lot-row">
        <span>Lote: <strong>${escapeHtml(item.lot || '—')}</strong></span>
        <span>Cad: <strong>${item.expiryDate ? formatDateShort(item.expiryDate) : '—'}</strong></span>
        ${expiryPillHtml}
      </div>
      <div class="product-card-counts">
        <span class="count-chip">Esp:<strong>${item.expectedQuantity || 0}</strong></span>
        <span class="count-chip">Cont:<strong>${counted}</strong></span>
        <span class="count-chip ${diffClass}">Dif:<strong>${diff}</strong></span>
      </div>
      ${!item.isPending ? `
      <div class="product-card-edit">
        <button class="edit-qty-btn" onclick="editQty('${safeKey}', -1)">−</button>
        <input type="number" class="edit-qty-input" id="edit-${safeKey}" value="${item.countedQuantity || 0}" min="0">
        <button class="edit-qty-btn" onclick="editQty('${safeKey}', 1)">+</button>
        <button class="edit-save-btn" onclick="saveQty('${safeKey}')">💾</button>
      </div>` : ''}
    </div>`;
}

function attachCardListeners() {
  // All event handlers are inline via onclick for simplicity
}

function editQty(compositeKey, delta) {
  const input = document.getElementById(`edit-${compositeKey}`);
  if (!input) return;
  let val = parseInt(input.value) || 0;
  val = Math.max(0, val + delta);
  input.value = val;
}

function saveQty(compositeKey) {
  const input = document.getElementById(`edit-${compositeKey}`);
  if (!input) return;

  const qty = parseInt(input.value) || 0;

  // Parse composite key: barcode__lot
  const parts = compositeKey.split('__');
  const barcode = parts[0];
  const lot = parts.slice(1).join('__');

  // Get the existing record to preserve lot/expiry
  const record = mInventory.getScannedRecord(compositeKey);
  if (!record) {
    showToast('Registro no encontrado', 'error');
    return;
  }

  // Re-register with updated quantity
  mInventory.registerScan(barcode, qty, record.lot, record.expiryDate, record.notes || '');

  showToast(`Cantidad actualizada: ${qty}`, 'success');
  vibrateDevice(50);
  renderProductList();
  updateScanHUD();
  updateScanBadge();
}

// ── Summary View ───────────────────────────────
function initSummaryView() {
  document.getElementById('btnExportXlsx').addEventListener('click', exportFullReport);

  document.getElementById('btnShare').addEventListener('click', shareReport);

  document.getElementById('btnMarkZero').addEventListener('click', () => {
    openModal('zeroModal');
  });

  document.getElementById('btnClearSession').addEventListener('click', () => {
    openModal('clearModal');
  });
}

function updateSummaryView() {
  const stats = mInventory.getStats();

  document.getElementById('sumTotal').textContent = stats.totalProducts;
  document.getElementById('sumScanned').textContent = stats.scannedCount;
  document.getElementById('sumExact').textContent = stats.exactCount;
  document.getElementById('sumSurplus').textContent = stats.surplusCount;
  document.getElementById('sumShortage').textContent = stats.shortageCount;
  document.getElementById('sumPending').textContent = stats.pendingCount;
  document.getElementById('sumExpired').textContent = stats.expiredCount;
  document.getElementById('sumExpiring').textContent = stats.expiringSoonCount;

  // Progress ring
  const pct = stats.progress || 0;
  document.getElementById('progressPct').textContent = `${Math.round(pct)}%`;

  const circle = document.getElementById('progressRing');
  const circumference = 2 * Math.PI * 58; // r=58
  const offset = circumference - (pct / 100) * circumference;
  circle.style.strokeDasharray = circumference;
  circle.style.strokeDashoffset = offset;
}

// ── Export Excel ────────────────────────────────
function exportFullReport() {
  if (!mInventory.hasData()) {
    showToast('No hay datos para exportar', 'warning');
    return;
  }

  try {
    // Try native export first
    const fileName = mInventory.downloadReport();
    showToast(`Reporte exportado: ${fileName}`, 'success');
  } catch (e) {
    // Fallback: manual XLSX export
    try {
      manualXLSXExport();
    } catch (err) {
      showToast('Error al exportar', 'error');
      console.error(err);
    }
  }
}

function manualXLSXExport() {
  const stats = mInventory.getStats();
  const records = mInventory.getAllScannedRecords();
  const wb = XLSX.utils.book_new();

  // Sheet 1: Resumen
  const resumenData = [
    ['RESUMEN DE ANTIBIÓTICOS'],
    ['Fecha de Exportación', new Date().toLocaleString('es-MX')],
    [''],
    ['Métrica', 'Valor'],
    ['Total Productos', stats.totalProducts],
    ['Escaneados', stats.scannedCount],
    ['Exactos', stats.exactCount],
    ['Sobrantes', stats.surplusCount],
    ['Faltantes', stats.shortageCount],
    ['Pendientes', stats.pendingCount],
    ['Caducados', stats.expiredCount],
    ['Próximos a Caducar', stats.expiringSoonCount],
    ['Vigentes', stats.validCount],
    ['Progreso', `${Math.round(stats.progress)}%`]
  ];
  const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
  wsResumen['!cols'] = [{ wch: 25 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

  // Sheet 2: Todos los Registros
  const registrosHeader = ['Código Barras', 'Código Producto', 'Nombre', 'Sucursal', 'Lote', 'Caducidad', 'Estado Caducidad', 'Esperado', 'Contado', 'Diferencia', 'Estado', 'Notas', 'Fecha Registro'];
  const registrosRows = records.map(r => [
    r.barcode, r.productCode, r.productName, r.branchCode,
    r.lot, r.expiryDate, getExpiryLabel(r.expiryStatus),
    r.expectedQuantity, r.countedQuantity, r.difference,
    getStatusLabel(r.status), r.notes || '',
    new Date(r.timestamp).toLocaleString('es-MX')
  ]);
  const wsRegistros = XLSX.utils.aoa_to_sheet([registrosHeader, ...registrosRows]);
  wsRegistros['!cols'] = registrosHeader.map(() => ({ wch: 18 }));
  XLSX.utils.book_append_sheet(wb, wsRegistros, 'Registros');

  // Sheet 3: Control de Caducidad
  const caducidadHeader = ['Nombre', 'Código Barras', 'Lote', 'Caducidad', 'Estado', 'Días Restantes'];
  const caducidadRows = records
    .filter(r => r.expiryDate)
    .sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || ''))
    .map(r => {
      const days = daysUntilExpiry(r.expiryDate);
      return [
        r.productName, r.barcode, r.lot, r.expiryDate,
        getExpiryLabel(r.expiryStatus), days
      ];
    });
  const wsCaducidad = XLSX.utils.aoa_to_sheet([caducidadHeader, ...caducidadRows]);
  wsCaducidad['!cols'] = caducidadHeader.map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(wb, wsCaducidad, 'Control Caducidad');

  const fileName = `antibioticos_reporte_${formatDateFile(new Date())}.xlsx`;
  XLSX.writeFile(wb, fileName);
  showToast(`Reporte exportado: ${fileName}`, 'success');
}

async function shareReport() {
  const stats = mInventory.getStats();
  const text = `📊 Reporte de Antibióticos\n` +
    `📅 ${new Date().toLocaleString('es-MX')}\n\n` +
    `Total: ${stats.totalProducts}\n` +
    `Escaneados: ${stats.scannedCount} (${Math.round(stats.progress)}%)\n` +
    `✓ Exactos: ${stats.exactCount}\n` +
    `+ Sobrantes: ${stats.surplusCount}\n` +
    `- Faltantes: ${stats.shortageCount}\n` +
    `⏳ Pendientes: ${stats.pendingCount}\n` +
    `🔴 Caducados: ${stats.expiredCount}\n` +
    `🟡 Próximos: ${stats.expiringSoonCount}\n`;

  if (navigator.share) {
    try {
      await navigator.share({ title: 'Reporte de Antibióticos', text });
      showToast('Reporte compartido', 'success');
    } catch (e) {
      if (e.name !== 'AbortError') {
        copyToClipboard(text);
      }
    }
  } else {
    copyToClipboard(text);
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Reporte copiado al portapapeles', 'success');
  }).catch(() => {
    showToast('No se pudo copiar', 'error');
  });
}

// ── Modals ─────────────────────────────────────
function initModals() {
  // Clear modal
  document.getElementById('btnConfirmClear').addEventListener('click', () => {
    mInventory.clearScannedRecords();
    mState.scanCount = 0;
    activeBarcode = null;
    activeLot = null;
    activeQty = 0;
    document.getElementById('scanActiveProduct').classList.add('hidden');
    updateScanHUD();
    updateScanBadge();
    closeModal('clearModal');
    showToast('Sesión limpiada', 'success');
    if (mState.currentTab === 'list') renderProductList();
    if (mState.currentTab === 'summary') updateSummaryView();
  });
  document.getElementById('btnCancelClear').addEventListener('click', () => closeModal('clearModal'));

  // Zero modal
  document.getElementById('btnConfirmZero').addEventListener('click', () => {
    markAllPendingZero();
    closeModal('zeroModal');
  });
  document.getElementById('btnCancelZero').addEventListener('click', () => closeModal('zeroModal'));

  // Close modal on backdrop click
  document.querySelectorAll('.modal-bg').forEach(bg => {
    bg.addEventListener('click', (e) => {
      if (e.target === bg) closeModal(bg.id);
    });
  });
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function markAllPendingZero() {
  const pending = mInventory.getPendingProducts();
  let count = 0;

  pending.forEach(product => {
    if (product.lots && product.lots.length > 0) {
      // Register each lot with qty 0
      product.lots.forEach(lotEntry => {
        mInventory.registerScan(product.barcode, 0, lotEntry.lot, lotEntry.expiry || '', 'Marcado como 0');
        count++;
      });
    } else {
      // No lots known — register with placeholder
      mInventory.registerScan(product.barcode, 0, 'SIN-LOTE', '', 'Marcado como 0');
      count++;
    }
  });

  mState.scanCount = mInventory.getStats().recordCount;
  updateScanHUD();
  updateScanBadge();
  updateSummaryView();

  showToast(`${count} productos marcados como 0`, 'success');
  if (mState.currentTab === 'list') renderProductList();
}

// ── Toast Notifications ────────────────────────
function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('mToastContainer');
  const toast = document.createElement('div');
  toast.className = `m-toast ${type}`;

  const icon = type === 'success' ? '✓' : type === 'error' ? '✗' : type === 'warning' ? '⚠' : 'ℹ';
  toast.innerHTML = `<span>${icon}</span> ${escapeHtml(message)}`;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Visual Feedback ────────────────────────────
function vibrateDevice(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

function flashScreen() {
  const flash = document.getElementById('scanFlash');
  flash.classList.remove('flash');
  void flash.offsetWidth; // force reflow
  flash.classList.add('flash');
}

function showScanToast(name, qty) {
  const toast = document.getElementById('scanToast');
  toast.querySelector('.scan-toast-count').textContent = `+${qty}`;
  toast.querySelector('.scan-toast-name').textContent = name;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

// ── Expiry Helpers ─────────────────────────────
function updateExpiryBadgeDisplay(dateStr) {
  const badge = document.getElementById('scanExpiryBadge');
  if (!dateStr) {
    badge.innerHTML = '';
    return;
  }
  const status = mInventory.getExpiryStatus(dateStr);
  badge.innerHTML = buildExpiryPill(status);
}

function buildExpiryPill(status) {
  if (!status) return '';
  if (status === 'expired') return '<span class="expiry-pill expired">🔴 CADUCADO</span>';
  if (status === 'expiring-soon') return '<span class="expiry-pill expiring-soon">🟡 PRÓXIMO</span>';
  if (status === 'valid') return '<span class="expiry-pill valid">🟢 VIGENTE</span>';
  return '';
}

function getExpiryLabel(status) {
  if (status === 'expired') return 'CADUCADO';
  if (status === 'expiring-soon') return 'PRÓXIMO A CADUCAR';
  if (status === 'valid') return 'VIGENTE';
  return '';
}

function daysUntilExpiry(dateStr) {
  if (!dateStr) return '';
  try {
    const expiry = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    const diff = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    return diff;
  } catch {
    return '';
  }
}

// ── Date Helpers ───────────────────────────────
function parseExpiryToISO(dateStr) {
  if (!dateStr) return '';
  // Already ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  // Try DD/MM/YYYY
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
    const [d, m, y] = dateStr.split('/');
    return `${y}-${m}-${d}`;
  }
  // Try MM/DD/YYYY
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) {
    const [m, d, y] = dateStr.split('/');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Fallback: try Date constructor
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
  } catch { /* ignore */ }
  return dateStr;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  try {
    const isoStr = parseExpiryToISO(dateStr);
    const d = new Date(isoStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

function formatDateFile(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}_${h}${min}`;
}

// ── Status Helpers ─────────────────────────────
function getStatusLabel(status) {
  switch (status) {
    case 'exact': return 'Exacto';
    case 'surplus': return 'Sobrante';
    case 'shortage': return 'Faltante';
    default: return 'Pendiente';
  }
}

function getDiffClass(status) {
  switch (status) {
    case 'exact': return 'diff-ok';
    case 'surplus': return 'diff-surplus';
    case 'shortage': return 'diff-shortage';
    default: return '';
  }
}

// ── Escape Helpers ─────────────────────────────
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
