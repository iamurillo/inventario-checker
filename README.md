# 📦 Inventory Checker

## Sistema de Revisión de Inventarios con Escáner de Códigos de Barras

[![Version](https://img.shields.io/badge/version-1.0.0-green.svg)](https://github.com)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

---

## 📋 Descripción del Proyecto

**Inventory Checker** es una aplicación web diseñada para facilitar la revisión física de inventarios en almacenes y farmacias. Permite a los usuarios:

- Cargar datos de inventario desde archivos JSON
- Escanear productos usando un lector de códigos de barras USB
- Comparar cantidades físicas vs. existencias esperadas
- Visualizar diferencias con feedback visual por colores
- Exportar reportes detallados de la revisión

### 🎯 Objetivos de Aprendizaje

Este proyecto está diseñado como un **laboratorio práctico** para estudiantes de desarrollo web, cubriendo:

1. **Arquitectura modular JavaScript** - Separación de responsabilidades
2. **Manipulación del DOM** - Actualización dinámica de UI
3. **Gestión de eventos** - Manejo de teclado y entrada de datos
4. **Persistencia de datos** - Uso de localStorage
5. **Diseño responsive** - CSS Grid y Flexbox
6. **UX/UI profesional** - Feedback visual y estados

---

## 🖥️ Requisitos del Sistema

### Software
- ✅ Navegador web moderno (Chrome 80+, Firefox 75+, Edge 80+, Safari 13+)
- ✅ Editor de texto (VS Code recomendado)
- ✅ Python 3.x (opcional, para convertir Excel a JSON)

### Hardware
- ✅ Computadora con Windows, macOS o Linux
- ✅ Lector de códigos de barras USB (opcional)
  - Cualquier scanner USB HID (se comporta como teclado)
  - Configurado para enviar Enter al final del código

---

## 🚀 Instalación

### Paso 1: Descargar el Proyecto

```bash
# Opción A: Clonar desde repositorio
git clone https://github.com/tu-usuario/inventory-checker.git

# Opción B: Descargar ZIP y extraer
```

### Paso 2: Estructura de Archivos

Verifica que tengas la siguiente estructura:

```
inventory-checker/
├── index.html              # Interfaz principal
├── css/
│   └── styles.css          # Estilos Dark/Terminal
├── js/
│   ├── app.js              # Lógica principal
│   ├── scanner.js          # Manejador del scanner
│   └── inventory-data.js   # Gestión de datos
├── data/
│   └── inventario.json     # Datos de ejemplo
└── README.md               # Este archivo
```

### Paso 3: Ejecutar la Aplicación

**Opción Simple (Doble clic):**
1. Abre el explorador de archivos
2. Navega a la carpeta `inventory-checker`
3. Haz doble clic en `index.html`

**Opción con Servidor Local (Recomendada):**
```bash
# Con Python 3
cd inventory-checker
python -m http.server 8000

# Abre en navegador: http://localhost:8000
```

**Opción con VS Code Live Server:**
1. Instala la extensión "Live Server"
2. Clic derecho en `index.html`
3. Selecciona "Open with Live Server"

---

## 📖 Guía de Uso

### 1️⃣ Cargar Inventario

1. Haz clic en **"📂 Seleccionar archivo JSON..."**
2. Selecciona tu archivo `inventario.json`
3. Verifica que las estadísticas muestren el total de productos

### 2️⃣ Escanear Productos

1. El cursor se posiciona automáticamente en el campo de escaneo
2. Escanea un código de barras o escríbelo manualmente
3. Presiona **Enter** para buscar el producto

### 3️⃣ Registrar Cantidad

1. Ingresa la cantidad física contada
2. Observa el feedback de diferencia:
   - 🟢 **Verde**: Inventario exacto (diferencia = 0)
   - 🟡 **Amarillo**: Sobrante (diferencia > 0)
   - 🔴 **Rojo**: Faltante (diferencia < 0)
3. Haz clic en **"✓ Confirmar"** para registrar

### 4️⃣ Exportar Reporte

1. Haz clic en **"📥 Exportar Reporte"**
2. Se descargará un archivo JSON con todos los registros
3. El archivo incluye resumen estadístico y detalle de cada escaneo

### ⌨️ Atajos de Teclado

| Tecla | Acción |
|-------|--------|
| `F2` | Enfocar campo de escaneo |
| `Enter` | Procesar código / Confirmar cantidad |
| `Escape` | Cancelar escaneo actual |

---

## 🎨 Esquema de Colores

El sistema utiliza una paleta **Dark/Terminal** profesional:

| Elemento | Color | Código Hex |
|----------|-------|------------|
| Fondo Principal | Azul Oscuro | `#0a0e27` |
| Fondo Secundario | Azul Medio | `#141829` |
| Texto Principal | Gris Claro | `#e0e0e0` |
| Acento (Éxito) | Verde Terminal | `#00ff41` |
| Sobrante | Amarillo | `#ffcc00` |
| Faltante | Rojo | `#ff0040` |

---

## 🔄 Convertir Excel a JSON

Si tienes un archivo Excel, usa este script de Python para convertirlo:

### Script: `excel_to_json.py`

```python
#!/usr/bin/env python3
"""
Convertidor de Excel a JSON para Inventory Checker
Requisitos: pip install pandas openpyxl
"""

import pandas as pd
import json
import sys

def excel_to_json(excel_file, output_file='inventario.json'):
    """
    Convierte un archivo Excel a JSON con la estructura requerida.
    
    Args:
        excel_file: Ruta al archivo Excel (.xlsx o .xls)
        output_file: Nombre del archivo JSON de salida
    """
    try:
        # Leer Excel
        df = pd.read_excel(excel_file)
        
        # Verificar columnas requeridas
        required_columns = [
            'CODIGOSUCURSAL',
            'CODIGOPRODUCTO', 
            'CODIGOBARRAS',
            'NOMBREPRODUCTO',
            'EXISTENCIA'
        ]
        
        for col in required_columns:
            if col not in df.columns:
                print(f"❌ Error: Columna '{col}' no encontrada")
                return False
        
        # Convertir a lista de diccionarios
        records = df[required_columns].to_dict(orient='records')
        
        # Convertir valores a strings para consistencia
        for record in records:
            for key in record:
                record[key] = str(record[key])
        
        # Guardar JSON
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(records, f, ensure_ascii=False, indent=2)
        
        print(f"✅ Convertido exitosamente: {len(records)} productos")
        print(f"📁 Archivo guardado: {output_file}")
        return True
        
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        return False

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Uso: python excel_to_json.py <archivo.xlsx> [salida.json]")
        sys.exit(1)
    
    excel_file = sys.argv[1]
    output_file = sys.argv[2] if len(sys.argv) > 2 else 'inventario.json'
    
    excel_to_json(excel_file, output_file)
```

### Uso del Script

```bash
# Instalar dependencias
pip install pandas openpyxl

# Ejecutar conversión
python excel_to_json.py "INVENTARIO-POR-SUCURSAL-3-2-2026.xls" inventario.json
```

---

## 📊 Estructura de Datos

### Formato del Inventario (inventario.json)

```json
[
  {
    "CODIGOSUCURSAL": "5",
    "CODIGOPRODUCTO": "1",
    "CODIGOBARRAS": "736085400892",
    "NOMBREPRODUCTO": "3A OFTENO (DICLOFENACO) GTS 1MG 5ML",
    "EXISTENCIA": "1"
  }
]
```

### Formato del Reporte Exportado

```json
{
  "meta": {
    "generatedAt": "2026-02-03T19:12:07.000Z",
    "sourceFile": "inventario.json",
    "systemVersion": "1.0.0"
  },
  "summary": {
    "totalProducts": 100,
    "scannedProducts": 45,
    "exact": 30,
    "surplus": 5,
    "shortage": 10
  },
  "records": [
    {
      "timestamp": "2026-02-03T19:10:30.000Z",
      "barcode": "736085400892",
      "productName": "Producto ejemplo",
      "expected": 10,
      "counted": 8,
      "difference": -2,
      "status": "shortage"
    }
  ]
}
```

---

## ❓ Solución de Problemas

### El scanner no captura los códigos

1. Verifica que el campo de escaneo tenga el foco (cursor parpadeando)
2. Presiona `F2` para enfocar el campo
3. Asegúrate de que el scanner esté configurado para enviar Enter

### No se carga el archivo JSON

1. Verifica que el archivo tenga extensión `.json`
2. Revisa que contenga un array válido `[...]`
3. Comprueba que las columnas tengan los nombres correctos

### Los datos no persisten

1. Verifica que el navegador permita localStorage
2. No uses modo incógnito/privado
3. Revisa los permisos del sitio

### El estilo no se muestra correctamente

1. Verifica que la carpeta `css/` esté junto a `index.html`
2. Recarga la página con `Ctrl + Shift + R`
3. Revisa la consola del navegador (F12) por errores

---

## 🏗️ Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────────┐
│                        index.html                           │
│                    (Interfaz de Usuario)                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                         app.js                              │
│              (Coordinador Principal / Controlador)          │
│  - Inicialización                                           │
│  - Gestión de eventos                                       │
│  - Actualización de UI                                      │
│  - Notificaciones                                           │
└─────────────────────────────────────────────────────────────┘
          │                                      │
          ▼                                      ▼
┌─────────────────────────┐    ┌─────────────────────────────┐
│      scanner.js         │    │    inventory-data.js        │
│  (Módulo de Escaneo)    │    │   (Módulo de Datos)         │
│                         │    │                             │
│  - Captura de input     │    │  - Carga de JSON            │
│  - Detección de Enter   │    │  - Búsqueda de productos    │
│  - Auto-focus           │    │  - Registro de escaneos     │
│  - Debounce             │    │  - Estadísticas             │
│                         │    │  - Exportación              │
│                         │    │  - localStorage             │
└─────────────────────────┘    └─────────────────────────────┘
```

---

## 📚 Recursos Adicionales

### Documentación Relacionada
- [MDN Web Docs - JavaScript](https://developer.mozilla.org/es/docs/Web/JavaScript)
- [CSS Grid Layout](https://css-tricks.com/snippets/css/complete-guide-grid/)
- [Web Storage API](https://developer.mozilla.org/es/docs/Web/API/Web_Storage_API)

### Extensiones Sugeridas
- **VS Code**: Live Server, ESLint, Prettier
- **Chrome**: JSON Viewer, DevTools

---

## 📄 Licencia

Este proyecto está bajo la Licencia MIT. Consulta el archivo `LICENSE` para más detalles.

---

## 👨‍💻 Créditos

Desarrollado como proyecto educativo para el curso de Desarrollo Web.

**Tecnologías utilizadas:**
- HTML5 semántico
- CSS3 con variables custom
- JavaScript ES6+ vanilla
- LocalStorage para persistencia


