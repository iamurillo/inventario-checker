/**
 * =============================================================================
 * BARCODE SCANNER — Antibióticos Module
 * =============================================================================
 * 
 * Scanner de códigos de barras para el módulo de antibióticos.
 * Compatible con scanners USB HID y entrada manual.
 * Copia independiente para aislamiento total del módulo.
 * 
 * @version 1.0.0
 */

class BarcodeScanner {
    /**
     * Constructor
     * @param {Object} options
     * @param {HTMLInputElement} options.inputElement
     * @param {Function} options.onScan - Callback on valid barcode
     * @param {Function} options.onError - Error callback
     * @param {number} options.minLength - Min code length (default: 4)
     * @param {number} options.maxLength - Max code length (default: 50)
     * @param {number} options.debounceMs - Debounce ms (default: 300)
     */
    constructor(options) {
        if (!options.inputElement) {
            throw new Error('BarcodeScanner: Se requiere un elemento input');
        }

        this.input = options.inputElement;
        this.onScanCallback = options.onScan || (() => {});
        this.onErrorCallback = options.onError || ((error) => console.error(error));
        this.minLength = options.minLength || 4;
        this.maxLength = options.maxLength || 50;
        this.debounceMs = options.debounceMs || 300;

        this.isEnabled = false;
        this.lastScanTime = 0;
        this.buffer = '';
        this.bufferTimeout = null;
        this.isProcessing = false;
        this.maxCharInterval = 100;

        this._handleKeyDown = this._handleKeyDown.bind(this);
        this._handleInput = this._handleInput.bind(this);
        this._handleFocus = this._handleFocus.bind(this);
        this._handleBlur = this._handleBlur.bind(this);

        this._init();
    }

    _init() {
        this.input.addEventListener('keydown', this._handleKeyDown);
        this.input.addEventListener('input', this._handleInput);
        this.input.addEventListener('focus', this._handleFocus);
        this.input.addEventListener('blur', this._handleBlur);

        this.input.setAttribute('autocomplete', 'off');
        this.input.setAttribute('autocorrect', 'off');
        this.input.setAttribute('autocapitalize', 'off');
        this.input.setAttribute('spellcheck', 'false');

        this.enable();
        console.log('[ANTIBIOTICOS] BarcodeScanner inicializado');
    }

    _handleKeyDown(event) {
        if (!this.isEnabled) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            this._processScan();
        }
        if (event.key === 'Escape') {
            this.clear();
        }
    }

    _handleInput(event) {
        if (!this.isEnabled) return;
        if (this.bufferTimeout) clearTimeout(this.bufferTimeout);
        this.bufferTimeout = setTimeout(() => {
            const value = this.input.value.trim();
            if (value.length >= this.minLength) {
                this._processScan();
            }
        }, 500);
    }

    _handleFocus() {
        this._updateStatusIndicator('ready');
    }

    _handleBlur() {
        // No auto-refocus to allow UI interaction
    }

    _processScan() {
        if (this.isProcessing) return;

        const barcode = this.input.value.trim();

        if (barcode.length < this.minLength) {
            if (barcode.length > 0) {
                this.onErrorCallback(`Código muy corto (mínimo ${this.minLength} caracteres)`);
            }
            this.clear();
            return;
        }

        if (barcode.length > this.maxLength) {
            this.onErrorCallback(`Código muy largo (máximo ${this.maxLength} caracteres)`);
            this.clear();
            return;
        }

        const now = Date.now();
        if (now - this.lastScanTime < this.debounceMs) {
            this.clear();
            return;
        }

        this.isProcessing = true;
        this.lastScanTime = now;
        this._updateStatusIndicator('processing');

        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
            this.bufferTimeout = null;
        }

        try {
            this.onScanCallback(barcode);
        } catch (error) {
            this.onErrorCallback(error.message);
        }

        setTimeout(() => {
            this.clear();
            this.isProcessing = false;
            this._updateStatusIndicator('ready');
        }, 100);
    }

    _updateStatusIndicator(status) {
        const indicator = document.querySelector('.status-indicator');
        if (indicator) {
            indicator.className = 'status-indicator ' + status;
        }
    }

    enable() {
        this.isEnabled = true;
        this.input.disabled = false;
        this._updateStatusIndicator('ready');
    }

    disable() {
        this.isEnabled = false;
        this.input.disabled = true;
        this._updateStatusIndicator('');
    }

    focus() {
        // No-op by design
    }

    clear() {
        this.input.value = '';
        this.buffer = '';
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
            this.bufferTimeout = null;
        }
    }

    simulateScan(barcode) {
        this.input.value = barcode;
        this._processScan();
    }

    destroy() {
        this.input.removeEventListener('keydown', this._handleKeyDown);
        this.input.removeEventListener('input', this._handleInput);
        this.input.removeEventListener('focus', this._handleFocus);
        this.input.removeEventListener('blur', this._handleBlur);
        if (this.bufferTimeout) clearTimeout(this.bufferTimeout);
        this.isEnabled = false;
    }

    getStatus() {
        return {
            isEnabled: this.isEnabled,
            isProcessing: this.isProcessing,
            hasFocus: document.activeElement === this.input,
            lastScanTime: this.lastScanTime ? new Date(this.lastScanTime).toISOString() : null
        };
    }
}
