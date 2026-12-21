# Café · Gestión

Software comercial, contable y logístico para un negocio de venta de café a domicilio en Bogotá.
Corre en tu Mac con un **servidor local y una base de datos SQLite**. No necesita internet.

## Instalación en el Mac (una sola vez)

1. Instala **Node.js** versión LTS (22.13 o superior) desde https://nodejs.org. Es gratis.
2. Descomprime `cafe-app.zip` y mueve la carpeta `cafe-app` a **Aplicaciones** o **Documentos**.

## Uso diario

1. Haz doble clic en **`Iniciar Café.command`**. Se abre una ventana de Terminal y luego la app en el navegador (http://localhost:4170).
   - La primera vez, macOS puede bloquearlo por venir de internet. Haz clic derecho → **Abrir** → **Abrir**.
2. Deja abierta la ventana de Terminal mientras usas la app. Para cerrarla, cierra esa ventana.

## Dónde quedan los datos

| Qué | Dónde |
|---|---|
| Base de datos | `Documentos/CafeGestion/cafe.db` |
| Respaldos automáticos | `Documentos/CafeGestion/respaldos/`: uno al día al abrir la app, se guardan 30 días. También antes de restaurar, cargar la demostración o borrar todo. |

Los datos están **fuera** de la carpeta de la app. Puedes reemplazar la app por una versión nueva sin perder información.
Una vez al mes, copia la carpeta `CafeGestion` a iCloud, Google Drive o una memoria USB.

Para conocer el sistema con datos ficticios: **Configuración → Cargar demostración**.
Antes de registrar datos reales, usa **Borrar todos los datos**.

## Arquitectura

- **Servidor** (`server/`): Node.js sin dependencias externas (`node:http` + `node:sqlite`).
  - Solo escucha en `127.0.0.1`, así que nadie en la red puede entrar.
  - Valida cada registro: fechas, valores, estados y productos de cada pedido.
  - Aplica cada guardado en **una sola transacción**: o entra completo o no entra.
- **Base de datos:**
  - Tablas normalizadas: pedidos y compras con sus líneas de detalle aparte.
  - Llaves foráneas: no se puede borrar un cliente con pedidos, por ejemplo.
  - Índices por fecha.
- **Auditoría:**
  - La tabla `cambios` guarda cada creación, modificación y eliminación con el valor anterior y el nuevo.
  - Tiene *triggers* que impiden modificarla o borrarla.
  - Aparte hay una bitácora legible en Configuración.
- **App** (`public/`): HTML, CSS y JavaScript sin dependencias. Al guardar, solo envía al servidor los registros que cambiaron.

API local:

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/datos` | Todos los datos |
| POST | `/api/cambios` | Lote de cambios `{ops:[{op:'put'\|'del', col, data\|id}], config, bitacora}` en una transacción |
| POST | `/api/importar` | Reemplaza todo (respaldo previo automático) |
| GET | `/api/respaldo.db`, `/api/respaldo.json` | Descargar respaldo |
| GET | `/api/cambios` | Auditoría |
| GET | `/api/estado` | Ubicación de la base de datos y últimos respaldos |

## Qué hace

| Módulo | Qué incluye |
|---|---|
| **Resumen** | Ventas, utilidad, caja, cartera e inventario del mes. Puntaje de salud del negocio y alertas principales. |
| **Alertas** | Revisa todo automáticamente y dice qué hacer (ver abajo). |
| **Pedidos** | WhatsApp, Instagram y otros canales. Clientes nuevos desde el mismo formulario, descuentos, domicilio, forma de pago, cartera. |
| **Despachos y rutas** | Reparte los pedidos entre mensajeros, da el orden óptimo de entrega y la mejor hora de salida. Abre la ruta en Google Maps con tráfico en vivo y se la envía al mensajero por WhatsApp. Lleva la liquidación de mensajeros. |
| **Inventario** | Stock, días de cobertura, fecha en que se agota, punto de pedido y compra sugerida. Conteos físicos y movimientos por producto. |
| **Compras / Gastos** | Compras al proveedor (costo promedio ponderado). Gastos por categoría, marcados como fijos o variables. |
| **Caja y bancos** | Saldos de efectivo, banco y Nequi/Daviplata. Aportes, retiros, transferencias y arqueos. |
| **Clientes** | Cada cuánto compra cada cliente, cuándo le toca volver a comprar, quién está en riesgo de perderse. Enlace directo a WhatsApp. |
| **Análisis y pronósticos** | Pronóstico de ventas con rango probable, mapa de ventas por zona, mapa de calor día × hora, caja proyectada a 60 días y punto de equilibrio. |
| **Contabilidad** | Estado de resultados mensual y balance. Exporta a CSV para el contador. |
| **Configuración** | Bodega, parámetros de cálculo, cuentas, categorías, respaldos, bitácora y auditoría. |

## Lo que detectan las alertas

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
├── Iniciar Café.command   ← doble clic para abrir
├── package.json           (npm start también funciona)
├── server/
│   ├── server.js          servidor HTTP, API, respaldos automáticos
│   └── db.js              esquema SQLite, validación, transacciones, auditoría
└── public/
    ├── index.html, estilos.css
    └── js/
        ├── store.js       datos en memoria, sincronización con el servidor, cálculos contables
        ├── analitica.js   pronósticos, detección de fugas y recomendaciones
        ├── rutas.js       optimización de rutas y modelo de tráfico
        ├── graficas.js    gráficas y mapas
        ├── zonas.js       localidades de Bogotá y municipios cercanos
        ├── demo.js        datos de demostración
        └── app.js         pantallas y formularios
```
