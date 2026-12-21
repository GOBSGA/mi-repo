# ☕ Café · Gestión

Software contable, de registro y logístico para un negocio de venta de café a domicilio en Bogotá.
Funciona **sin internet**, en un solo computador, y guarda los datos en el propio equipo.

## Cómo abrirlo en el MacBook

1. Copia la carpeta `cafe-app` completa a tu Mac (por ejemplo a `Documentos`).
2. Haz clic derecho sobre `index.html` → **Abrir con** → **Google Chrome**.
   Se recomienda Chrome. Usa siempre el mismo navegador, porque cada uno guarda sus propios datos.
3. Opcional: arrastra `index.html` al Dock o déjalo en favoritos para abrirlo rápido.

> ⚠️ **Copias de seguridad:** los datos viven dentro del navegador de este Mac.
> Cada semana ve a **Configuración → Descargar respaldo** y guarda el archivo en iCloud o Google Drive.
> No borres el historial ni los "datos de sitios" de Chrome sin tener un respaldo.

Para ver cómo funciona todo con datos inventados: **Configuración → Cargar demostración**.
Antes de empezar a usarlo de verdad, bórrala con **Borrar todos los datos**.

## Qué hace

| Módulo | Qué incluye |
|---|---|
| **Inicio** | Ventas, utilidad, caja, cartera e inventario del mes. Puntaje de salud del negocio y alertas principales. |
| **Asesor inteligente** | Revisa todo automáticamente y dice qué hacer (ver abajo). |
| **Pedidos** | WhatsApp, Instagram y otros canales. Clientes nuevos desde el mismo formulario, descuentos, domicilio, forma de pago, cartera. |
| **Despachos y rutas** | Reparte los pedidos entre mensajeros, da el orden óptimo de entrega y la mejor hora de salida. Abre la ruta en Google Maps con tráfico en vivo y se la envía al mensajero por WhatsApp. Lleva la liquidación de mensajeros. |
| **Inventario** | Stock, días de cobertura, fecha en que se agota, punto de pedido y compra sugerida. Conteos físicos y movimientos por producto. |
| **Compras / Gastos** | Compras al proveedor (costo promedio ponderado). Gastos por categoría, marcados como fijos o variables. |
| **Caja y bancos** | Saldos de efectivo, banco y Nequi/Daviplata. Aportes, retiros, transferencias y arqueos. |
| **Clientes** | Cada cuánto compra cada cliente, cuándo le toca volver a comprar, quién está en riesgo de perderse. Enlace directo a WhatsApp. |
| **Análisis y pronósticos** | Pronóstico de ventas con rango probable, mapa de ventas por zona, mapa de calor día × hora, caja proyectada a 60 días y punto de equilibrio. |
| **Contabilidad** | Estado de resultados mensual y balance. Exporta a CSV para el contador. |
| **Configuración** | Bodega, parámetros de los modelos, cuentas, categorías, respaldos y bitácora de cambios. |

## Lo que detecta el asesor

- **Fugas de dinero:** productos con margen bajo o negativo, domicilios que pagas de tu bolsillo (por zona),
  pedidos sin cobrar, faltantes de caja en los arqueos, faltantes de inventario, gastos anómalos o duplicados,
  descuentos excesivos, cancelaciones, registros borrados y publicidad que no se paga.
- **Caja:** avisa con anticipación si te vas a quedar sin dinero. Calcula el punto de equilibrio.
- **Inventario:** cuándo y cuánto pedir antes de agotarte, y qué tienes de más.
- **Zonas:** dónde vendes más, qué zonas crecen o caen y dónde casi no ganas por el costo del envío.
- **Días y horas:** qué día y a qué hora se vende más, y cuándo conviene publicar.
- **Clientes:** a quién escribirle hoy y quién se está perdiendo. Concentración de ventas (regla 80/20).
- **Pronóstico:** cómo vas a cerrar el mes y cómo viene el siguiente.

### Modelos usados

- **Pronóstico:** suavizamiento exponencial de Holt sobre ventas semanales, con un factor por cada día de la semana y una banda del 80%.
- **Inventario:** stock de seguridad = 1,65 × desviación diaria × √(días de entrega). El punto de pedido y la cantidad sugerida salen de ahí.
- **Rutas:**
  - reparto por sectores alrededor de la bodega, mejorado moviendo e intercambiando paradas entre mensajeros;
  - orden de paradas por vecino más cercano, mejorado con 2-opt y reubicación de paradas;
  - prueba horas de salida de 7:00 a 16:00 con un perfil de velocidad por hora de Bogotá (picos 6–9 y 17–20);
  - el perfil se recalibra con los tiempos reales de entrega.
- **Anomalías:** gasto del mes mayor que el promedio más 2 desviaciones estándar.

**Sobre el tráfico:** sin internet no es posible ver el trancón en tiempo real. La app usa el modelo de horas pico,
que aprende de tus propias entregas. El botón **Google Maps** abre la ruta ya ordenada para ver el tráfico del momento.

**Para mejores resultados:** registra la zona (localidad) de cada cliente y, si puedes, su ubicación exacta.
En Google Maps mantén presionado el punto, copia las coordenadas y pégalas en el cliente.
Marca cada entrega como "Entregado" en el momento en que ocurre.

## Archivos

```
cafe-app/
├── index.html          ← abre este
├── estilos.css
└── js/
    ├── zonas.js        localidades de Bogotá y municipios cercanos
    ├── store.js        datos, guardado y cálculos contables
    ├── analitica.js    pronósticos, detección de fugas y recomendaciones
    ├── rutas.js        optimización de rutas y modelo de tráfico
    ├── graficas.js     gráficas y mapas (sin dependencias externas)
    ├── demo.js         datos de demostración
    └── app.js          pantallas y formularios
```
