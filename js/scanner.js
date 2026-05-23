/**
 * =============================================================================
 * BARCODE SCANNER - Manejador del Scanner de Códigos de Barras
 * =============================================================================
 * 
 * Clase para manejar la entrada de códigos de barras desde un scanner USB HID.
 * Los scanners USB se comportan como teclados, enviando caracteres rápidamente
 * y terminando con Enter. Esta clase detecta esa secuencia automáticamente.
 * 
 * Características:
 * - Buffer para acumular caracteres rápidos del scanner
 * - Detección automática de Enter para procesar el código
 * - Auto-focus en el input para captura inmediata
 * - Compatible con entrada manual desde teclado
 * - Debounce para evitar escaneos duplicados
 * 
 * @author Sistema Inventory Checker
 * @version 1.0.0
 */

class BarcodeScanner {
    /**
     * Constructor - Inicializa el scanner con el input y callbacks
     * @param {Object} options - Opciones de configuración
     * @param {HTMLInputElement} options.inputElement - Input donde se capturan los códigos
     * @param {Function} options.onScan - Callback cuando se detecta un código válido
     * @param {Function} options.onError - Callback para errores (opcional)
     * @param {number} options.minLength - Longitud mínima del código (default: 4)
     * @param {number} options.maxLength - Longitud máxima del código (default: 50)
     * @param {number} options.debounceMs - Tiempo de debounce en ms (default: 300)
     */
    constructor(options) {
        // Validar que el input exista
        if (!options.inputElement) {
            throw new Error('BarcodeScanner: Se requiere un elemento input');
        }

        // Configuración
        this.input = options.inputElement;
        this.onScanCallback = options.onScan || (() => { });
        this.onErrorCallback = options.onError || ((error) => console.error(error));
        this.minLength = options.minLength || 4;
        this.maxLength = options.maxLength || 50;
        this.debounceMs = options.debounceMs || 300;

        // Estado interno
        this.isEnabled = false;
        this.lastScanTime = 0;
        this.buffer = '';
        this.bufferTimeout = null;
        this.isProcessing = false;

        // Tiempo máximo entre caracteres para considerarlos del mismo escaneo
        // Los scanners USB envían caracteres muy rápido (< 50ms entre cada uno)
        this.maxCharInterval = 100;

        // Bind de métodos para mantener el contexto
        this._handleKeyDown = this._handleKeyDown.bind(this);
        this._handleInput = this._handleInput.bind(this);
        this._handleFocus = this._handleFocus.bind(this);
        this._handleBlur = this._handleBlur.bind(this);

        // Inicializar
        this._init();
    }

    /**
     * Inicializa el scanner configurando los event listeners
     * @private
     */
    _init() {
        // Agregar listeners
        this.input.addEventListener('keydown', this._handleKeyDown);
        this.input.addEventListener('input', this._handleInput);
        this.input.addEventListener('focus', this._handleFocus);
        this.input.addEventListener('blur', this._handleBlur);

        // Configurar atributos del input para optimizar captura
        this.input.setAttribute('autocomplete', 'off');
        this.input.setAttribute('autocorrect', 'off');
        this.input.setAttribute('autocapitalize', 'off');
        this.input.setAttribute('spellcheck', 'false');

        // Habilitar por defecto
        this.enable();

        console.log('[CAM] BarcodeScanner inicializado');
    }

    /**
     * Maneja el evento keydown para detectar Enter
     * @private
     * @param {KeyboardEvent} event - Evento de teclado
     */
    _handleKeyDown(event) {
        // Si no está habilitado, ignorar
        if (!this.isEnabled) return;

        // Detectar Enter para procesar el código
        if (event.key === 'Enter') {
            event.preventDefault();
            this._processScan();
        }

        // Detectar Escape para limpiar
        if (event.key === 'Escape') {
            this.clear();
        }
    }

    /**
     * Maneja el evento input para acumular caracteres
     * @private
     * @param {InputEvent} event - Evento de input
     */
    _handleInput(event) {
        if (!this.isEnabled) return;

        // Limpiar timeout previo
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
        }

        // Establecer timeout para auto-procesar si no hay Enter
        // Esto es útil para scanners que no envían Enter al final
        this.bufferTimeout = setTimeout(() => {
            const value = this.input.value.trim();
            if (value.length >= this.minLength) {
                this._processScan();
            }
        }, 500); // 500ms sin actividad = procesar
    }

    /**
     * Maneja el evento focus
     * @private
     */
    _handleFocus() {
        // Actualizar indicador visual si existe
        this._updateStatusIndicator('ready');
    }

    /**
     * Maneja el evento blur
     * @private
     */
    /**
     * Maneja el evento blur
     * @private
     */
    _handleBlur() {
        // COMENTADO: Se eliminó el auto-enfoque agresivo a petición del usuario.
        // Ahora el usuario debe dar clic manualmente en el campo si pierde el foco.
        // Esto permite usar botones y otros campos sin que el scanner "robe" el cursor.

        /*
        if (this.isEnabled) {
            setTimeout(() => {
                const activeEl = document.activeElement;
                 // ... lógica anterior eliminada ...
            }, 100);
        }
        */
        console.log('Antigravity: Blur detected, not reclaiming focus to allow UI interaction.');
    }


    /**
     * Procesa el código escaneado
     * @private
     */
    _processScan() {
        // Evitar procesamiento si ya está en curso
        if (this.isProcessing) return;

        const barcode = this.input.value.trim();

        // Validar longitud mínima
        if (barcode.length < this.minLength) {
            if (barcode.length > 0) {
                this.onErrorCallback(`Código muy corto (mínimo ${this.minLength} caracteres)`);
            }
            this.clear();
            return;
        }

        // Validar longitud máxima
        if (barcode.length > this.maxLength) {
            this.onErrorCallback(`Código muy largo (máximo ${this.maxLength} caracteres)`);
            this.clear();
            return;
        }

        // Debounce - evitar escaneos duplicados muy seguidos
        const now = Date.now();
        if (now - this.lastScanTime < this.debounceMs) {
            console.log('[TIME] Escaneo ignorado (debounce)');
            this.clear();
            return;
        }

        // Marcar como procesando
        this.isProcessing = true;
        this.lastScanTime = now;
        this._updateStatusIndicator('processing');

        // Limpiar timeouts
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
            this.bufferTimeout = null;
        }

        console.log(`[DATA] Código escaneado: ${barcode}`);

        // Ejecutar callback con el código
        try {
            this.onScanCallback(barcode);
        } catch (error) {
            this.onErrorCallback(error.message);
        }

        // Limpiar después de procesar
        // El delay permite ver brevemente el código en el input
        setTimeout(() => {
            this.clear();
            this.isProcessing = false;
            this._updateStatusIndicator('ready');
        }, 100);
    }

    /**
     * Actualiza el indicador de estado visual
     * @private
     * @param {string} status - Estado: 'ready', 'processing', 'error'
     */
    _updateStatusIndicator(status) {
        const indicator = document.querySelector('.status-indicator');
        if (indicator) {
            indicator.className = 'status-indicator ' + status;
        }
    }

    /**
     * Habilita el scanner para recibir input
     */
    enable() {
        this.isEnabled = true;
        this.input.disabled = false;
        // COMENTADO: Eliminado auto-enfoque al habilitar para evitar robo de foco
        // this.focus();
        this._updateStatusIndicator('ready');
        console.log('[OK] Scanner habilitado (sin auto-enfoque)');
    }

    /**
     * Deshabilita el scanner temporalmente
     */
    disable() {
        this.isEnabled = false;
        this.input.disabled = true;
        this._updateStatusIndicator('');
        console.log('[OFF] Scanner deshabilitado');
    }

    /**
     * Enfoca el input para captura inmediata
     */
    focus() {
        if (this.isEnabled) {
            // COMENTADO: Eliminado control de foco total
            // this.input.focus();
            console.log('[INFO] Focus solicitado pero ignorado por configuración "Nuclear"');
        }
    }

    /**
     * Limpia el input y el buffer
     */
    clear() {
        this.input.value = '';
        this.buffer = '';
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
            this.bufferTimeout = null;
        }
    }

    /**
     * Simula un escaneo manual (útil para pruebas)
     * @param {string} barcode - Código a simular
     */
    simulateScan(barcode) {
        this.input.value = barcode;
        this._processScan();
    }

    /**
     * Destruye el scanner y limpia recursos
     */
    destroy() {
        // Remover listeners
        this.input.removeEventListener('keydown', this._handleKeyDown);
        this.input.removeEventListener('input', this._handleInput);
        this.input.removeEventListener('focus', this._handleFocus);
        this.input.removeEventListener('blur', this._handleBlur);

        // Limpiar timeouts
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
        }

        // Deshabilitar
        this.isEnabled = false;

        console.log('[DEL] Scanner destruido');
    }

    /**
     * Obtiene el estado actual del scanner
     * @returns {Object} Estado del scanner
     */
    getStatus() {
        return {
            isEnabled: this.isEnabled,
            isProcessing: this.isProcessing,
            hasFocus: document.activeElement === this.input,
            lastScanTime: this.lastScanTime ? new Date(this.lastScanTime).toISOString() : null
        };
    }
}

// Exportar para uso en otros módulos
// export default BarcodeScanner;
