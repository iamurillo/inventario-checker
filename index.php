<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="Sistema de revisión de inventarios con escaneo de códigos de barras">
    <meta name="author" content="Inventory Checker System">
    <title>Inventory Checker | Sistema de Revisión de Inventarios</title>

    <!-- Estilos -->
    <link rel="stylesheet" href="css/styles.css?v=2.1">

    <!-- Favicon (inline SVG para funcionamiento offline) -->
    <link rel="icon"
        href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>IC</text></svg>">
</head>

<body>
    <!-- ================================================================
         PANTALLA DE INICIO (Selector de versión)
         ================================================================ -->
    <div class="intro-overlay" id="introOverlay">
        <div class="intro-content">
            <div class="intro-logo">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="80" height="80">
                    <text y=".9em" font-size="90" fill="currentColor">IC</text>
                </svg>
            </div>
            <h1>Inventory Checker</h1>
            <p>Selecciona la versión que deseas utilizar</p>
            
            <div class="version-options">
                <!-- Inventario Normal -->
                <button class="version-btn desktop-btn" onclick="document.getElementById('introOverlay').style.display='none'">
                    <span class="version-icon">💻</span>
                    <div class="version-text">
                        <strong>Inventario (PC)</strong>
                        <span>Teclado y pantalla grande</span>
                    </div>
                </button>
                
                <button class="version-btn mobile-btn" onclick="window.location.href = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.protocol === 'file:' || !window.location.hostname) ? 'mobile.html' : 'mobile/mobile.html'">
                    <span class="version-icon">📱</span>
                    <div class="version-text">
                        <strong>Inventario (Móvil)</strong>
                        <span>Escáner táctil y portátil</span>
                    </div>
                </button>

                <!-- Antibióticos -->
                <button class="version-btn" style="background: rgba(20, 184, 166, 0.1); border-color: #14b8a6;" onclick="window.location.href='antibioticos/index.html'">
                    <span class="version-icon">💊</span>
                    <div class="version-text">
                        <strong style="color: #14b8a6;">Antibióticos (PC)</strong>
                        <span>Control con lotes y caducidad</span>
                    </div>
                </button>

                <button class="version-btn" style="background: rgba(20, 184, 166, 0.1); border-color: #14b8a6;" onclick="window.location.href='antibioticos/mobile.html'">
                    <span class="version-icon">📲</span>
                    <div class="version-text">
                        <strong style="color: #14b8a6;">Antibióticos (Móvil)</strong>
                        <span>Lotes y caducidad en celular</span>
                    </div>
                </button>
            </div>
        </div>
    </div>

    <div class="app-container">

        <!-- ================================================================
             HEADER - Título, fecha/hora y timer de sesión
             ================================================================ -->
        <header class="app-header">
            <div class="header-title">
                <h1>Inventory Checker</h1>
                <span class="terminal-cursor"></span>
            </div>
            <div class="header-info">
                <!-- Botón de ayuda -->
                <button class="help-btn" id="btnHelp" title="Mostrar atajos de teclado">?</button>
                <!-- Toggle de tema -->
                <div class="theme-toggle" id="themeToggle" title="Cambiar tema">
                    <div class="theme-toggle-switch"></div>
                </div>
                <div class="info-item">
                    <span class="info-label">Fecha y Hora</span>
                    <span class="info-value" id="currentTime">--/--/---- --:--:--</span>
                </div>
                <div class="info-item">
                    <span class="info-label">Tiempo de Sesión</span>
                    <span class="info-value" id="sessionTime">00:00:00</span>
                </div>
            </div>

        </header>


        <!-- ================================================================
             PANEL DE CONTROL - Carga de archivo y estadísticas
             ================================================================ -->
        <section class="control-panel">
            <!-- Cargador de archivo Excel/JSON -->
            <div class="file-loader">
                <label>📁 Cargar Inventario:</label>
                <div class="file-input-wrapper">
                    <input type="file" id="fileInput" accept=".xls,.xlsx,.json">
                    <div class="file-input-button">
                        <span>[+]</span>
                        <span>Seleccionar archivo Excel o JSON...</span>
                    </div>
                </div>
                <span class="file-name" id="fileName">Ningún archivo seleccionado</span>
            </div>

            <!-- Tarjetas de estadísticas -->
            <div class="stats-grid">
                <div class="stat-card total">
                    <div class="stat-value" id="statTotal">0</div>
                    <div class="stat-label">Total Productos</div>
                </div>
                <div class="stat-card scanned">
                    <div class="stat-value" id="statScanned">0</div>
                    <div class="stat-label">Escaneados</div>
                </div>
                <div class="stat-card exact">
                    <div class="stat-value" id="statExact">0</div>
                    <div class="stat-label">Exactos</div>
                </div>
                <div class="stat-card surplus">
                    <div class="stat-value" id="statSurplus">0</div>
                    <div class="stat-label">Sobrantes</div>
                </div>
                <div class="stat-card shortage">
                    <div class="stat-value" id="statShortage">0</div>
                    <div class="stat-label">Faltantes</div>
                </div>
            </div>
        </section>

        <!-- ================================================================
             SECCIÓN SCANNER - Input de código y resultado
             ================================================================ -->
        <section class="scanner-section">
            <!-- Panel de entrada del scanner -->
            <div class="scanner-input-panel">
                <div class="panel-header">
                    <span class="status-indicator"></span>
                    <h2>🔍 Escáner de Códigos</h2>
                </div>

                <div class="barcode-input-group">
                    <label for="barcodeInput">Código de Barras</label>
                    <input type="text" id="barcodeInput" class="barcode-input"
                        placeholder="Escanea o escribe el código..." autocomplete="off" autocorrect="off"
                        autocapitalize="off" spellcheck="false">
                </div>

                <p class="scanner-hint">
                    🔄 <strong>MODO CONTEO:</strong> Cada escaneo suma +1 automáticamente<br>
                    💡 Escanea cada caja del producto | También puedes escribir manualmente<br>
                    Presiona <kbd>F2</kbd> para enfocar | <kbd>Enter</kbd> para guardar
                </p>

            </div>

            <!-- Panel de resultado del escaneo -->
            <div class="scanner-result-panel">
                <div class="panel-header">
                    <h2>📋 Resultado del Escaneo</h2>
                </div>

                <!-- Placeholder cuando no hay escaneo -->
                <div class="result-placeholder" id="resultPlaceholder">
                    <div class="result-placeholder-icon"></div>
                    <p>Esperando escaneo...</p>
                    <p class="text-muted">El producto aparecerá aquí</p>
                </div>

                <!-- Contenido del resultado (oculto inicialmente) -->
                <div class="result-content" id="resultContent">
                    <!-- Información del producto -->
                    <div class="product-info">
                        <h3 class="product-name" id="productName">Nombre del producto</h3>
                        <div class="product-details">
                            <div class="product-detail">
                                <span class="product-detail-label">Código Barras:</span>
                                <span class="product-detail-value" id="productBarcode">-</span>
                            </div>
                            <div class="product-detail">
                                <span class="product-detail-label">Código Producto:</span>
                                <span class="product-detail-value" id="productCode">-</span>
                            </div>
                            <div class="product-detail">
                                <span class="product-detail-label">Sucursal:</span>
                                <span class="product-detail-value" id="productBranch">-</span>
                            </div>
                        </div>
                    </div>

                    <!-- Sección de cantidades -->
                    <div class="quantity-section">
                        <div class="quantity-group">
                            <label>Existencia Esperada</label>
                            <div class="expected-value" id="expectedQty">0</div>
                        </div>
                        <div class="quantity-group">
                            <label for="countedQty">Cantidad Contada</label>
                            <div class="quantity-controls">
                                <button type="button" class="qty-btn qty-minus" id="btnMinus"
                                    title="Restar 1">−</button>
                                <input type="number" id="countedQty" class="quantity-input" min="0" placeholder="0">
                                <button type="button" class="qty-btn qty-plus" id="btnPlus" title="Sumar 1">+</button>
                            </div>
                        </div>
                    </div>


                    <!-- Visualización de diferencia -->
                    <div class="difference-display" id="differenceDisplay">
                        <div class="difference-label">Diferencia</div>
                        <div class="difference-value" id="differenceValue">—</div>
                        <div class="difference-status" id="differenceStatus">Ingresa cantidad</div>
                    </div>

                    <!-- Campo de notas -->
                    <div class="notes-section">
                        <label for="notesInput">Notas/Comentarios (opcional)</label>
                        <textarea class="notes-input" id="notesInput"
                            placeholder="Ej: Producto dañado, caja abierta, diferencia verificada..."></textarea>
                    </div>

                    <!-- Botones de acción -->
                    <div class="action-buttons">
                        <button class="btn btn-primary" id="btnConfirm" disabled>
                            ✓ Confirmar
                        </button>
                        <button class="btn btn-secondary" id="btnCancel" disabled>
                            ✕ Cancelar
                        </button>
                    </div>

                </div>
            </div>
        </section>


        <!-- ================================================================
             TABLA DE REGISTROS - Productos escaneados
             ================================================================ -->
        <section class="records-section">
            <div class="records-header">
                <h2>📊 Registro de Escaneos</h2>
                <div class="records-actions">
                    <button class="btn btn-primary" id="btnExport">
                        Exportar Excel
                    </button>
                    <button class="btn btn-danger" id="btnClear">
                        Limpiar Sesión
                    </button>
                    <button class="btn btn-success" id="btnSaveSession">
                        Guardar Sesión
                    </button>
                    <button class="btn btn-warning" id="btnPending">
                        Pendientes
                    </button>
                </div>
            </div>



            <!-- Barra de búsqueda y filtros -->
            <div class="search-filter-bar">
                <div class="search-input-group">
                    <span class="search-icon"></span>
                    <input type="text" class="search-input" id="searchInput"
                        placeholder="Buscar por nombre o código...">
                </div>

                <div class="filter-group">
                    <button class="filter-btn active" data-filter="all">Todos</button>
                    <button class="filter-btn" data-filter="exact">✓ Exactos</button>
                    <button class="filter-btn" data-filter="surplus">+ Sobrantes</button>
                    <button class="filter-btn" data-filter="shortage">- Faltantes</button>
                </div>

                <div class="sort-group">
                    <span class="sort-label">Ordenar:</span>
                    <select class="sort-select" id="sortSelect">
                        <option value="time-desc">Más reciente</option>
                        <option value="time-asc">Más antiguo</option>
                        <option value="name-asc">Nombre A-Z</option>
                        <option value="name-desc">Nombre Z-A</option>
                        <option value="diff-desc">Mayor diferencia</option>
                        <option value="diff-asc">Menor diferencia</option>
                    </select>
                </div>
            </div>

            <div class="table-container">
                <table class="records-table">
                    <thead>
                        <tr>
                            <th>Hora</th>
                            <th>Código de Barras</th>
                            <th>Producto</th>
                            <th>Esperado</th>
                            <th>Contado</th>
                            <th>Diferencia</th>
                            <th>Estado</th>
                        </tr>
                    </thead>
                    <tbody id="recordsBody">
                        <tr class="empty-table">
                            <td colspan="7">No hay productos escaneados aún. Escanea un código de barras para comenzar.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <!-- ================================================================
             FOOTER - Información del sistema
             ================================================================ -->
        <footer class="app-footer">
            <div class="footer-info">
                <span><span class="accent">Inventory Checker</span> v1.0.0</span>
                <span>Progreso: <span class="accent" id="progress">0%</span></span>
                <span>Datos guardados automáticamente</span>
            </div>
            <div class="footer-info">
                <span>Sistema de inventarios</span>
            </div>
        </footer>

    </div>

    <!-- ================================================================
         CONTENEDOR DE NOTIFICACIONES (Toast)
         ================================================================ -->
    <div class="notification-container" id="notificationContainer"></div>

    <!-- ================================================================
         MODAL DE CONFIRMACIÓN
         ================================================================ -->
    <div class="modal-overlay" id="modalOverlay">
        <div class="modal">
            <h3 id="modalTitle">Confirmar acción</h3>
            <p id="modalMessage">¿Estás seguro de realizar esta acción?</p>
            <div class="modal-buttons">
                <button class="btn btn-primary" id="btnConfirmModal">Confirmar</button>
                <button class="btn btn-secondary" id="btnCancelModal">Cancelar</button>
            </div>
        </div>
    </div>

    <!-- ================================================================
         MODAL DE PRODUCTOS PENDIENTES
         ================================================================ -->
    <div class="modal-overlay" id="pendingModalOverlay">
        <div class="modal pending-modal">
            <div class="pending-header">
                <h3>Productos Pendientes</h3>
                <button class="close-btn" id="btnClosePending">✕</button>
            </div>
            <p class="pending-count">Sin escanear: <span id="pendingCount">0</span> productos</p>
            <div class="pending-search">
                <input type="text" id="pendingSearchInput" class="pending-search-input"
                    placeholder="🔍 Buscar por nombre o código..." autocomplete="off">
            </div>
            <div class="pending-list" id="pendingList">
                <!-- Lista de productos pendientes se genera dinámicamente -->
            </div>
            <div class="pending-actions">
                <button class="btn btn-danger" id="btnMarkAllZero">
                    Marcar TODOS como 0
                </button>
                <button class="btn btn-secondary" id="btnClosePendingBottom">
                    Cerrar
                </button>
            </div>
        </div>
    </div>


    <!-- ================================================================
         PANEL DE ATAJOS DE TECLADO
         ================================================================ -->
    <div class="keyboard-help hidden" id="keyboardHelp">
        <div class="keyboard-help-item"><kbd>F2</kbd> Enfocar scanner</div>
        <div class="keyboard-help-item"><kbd>+</kbd> / <kbd>-</kbd> Ajustar cantidad</div>
        <div class="keyboard-help-item"><kbd>Enter</kbd> Confirmar</div>
        <div class="keyboard-help-item"><kbd>Esc</kbd> Cancelar</div>
        <div class="keyboard-help-item"><kbd>Ctrl+E</kbd> Exportar</div>
        <div class="keyboard-help-item"><kbd>?</kbd> Toggle ayuda</div>
    </div>

    <!-- Contador flotante (feedback visual al escanear) -->
    <div class="count-display" id="countDisplay">0</div>

    <!-- Indicador de sonido -->
    <div class="sound-indicator" id="soundIndicator"></div>

    <!-- ================================================================
         SCRIPTS - Módulos JavaScript
         ================================================================ -->
    <!-- SheetJS para leer archivos Excel (offline) -->
    <script src="js/xlsx.full.min.js?v=2.0"></script>
    <!-- Orden importante: datos → scanner → app principal -->
    <script src="js/inventory-data.js?v=2.0"></script>
    <script src="js/scanner.js?v=2.0"></script>
    <script src="js/app.js?v=2.0"></script>
</body>

</html>