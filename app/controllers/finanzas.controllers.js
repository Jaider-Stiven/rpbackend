import { pool } from "../config/db/basedatos.js";

const DEFAULT_TARIFAS = {
    tarifa_envio: 4000,
    minimo_envio_gratis: 30000
};

export const getTarifasConfig = async () => {
    try {
        const [rows] = await pool.query(
            "SELECT tarifa_envio, minimo_envio_gratis FROM configuracion_finanzas WHERE id = 1"
        );
        if (rows.length > 0) {
            return {
                tarifa_envio: Number(rows[0].tarifa_envio),
                minimo_envio_gratis: Number(rows[0].minimo_envio_gratis)
            };
        }
    } catch (e) {
        // Fallback seguro si la tabla aún no fue creada
    }
    return { ...DEFAULT_TARIFAS };
};

// ==========================================
// 1. GET: OBTENER TARIFAS DE DOMICILIO (RF37)
// ==========================================
export const obtenerTarifas = async (req, res) => {
    try {
        const tarifas = await getTarifasConfig();
        return res.status(200).json(tarifas);
    } catch (error) {
        return res.status(500).json({ error: "Error al obtener tarifas: " + error.message });
    }
};

// ==========================================
// 2. PUT: ACTUALIZAR TARIFAS DE DOMICILIO (RF37 - Admin)
// ==========================================
export const actualizarTarifas = async (req, res) => {
    try {
        const tarifaEnvio = Number(req.body.tarifa_envio);
        const minimoGratis = Number(req.body.minimo_envio_gratis);

        if (Number.isNaN(tarifaEnvio) || tarifaEnvio < 0 || Number.isNaN(minimoGratis) || minimoGratis < 0) {
            return res.status(400).json({
                error: "La tarifa de envío y el monto mínimo deben ser valores numéricos mayores o iguales a 0."
            });
        }

        await pool.query(
            `INSERT INTO configuracion_finanzas (id, tarifa_envio, minimo_envio_gratis)
             VALUES (1, ?, ?)
             ON DUPLICATE KEY UPDATE tarifa_envio = VALUES(tarifa_envio), minimo_envio_gratis = VALUES(minimo_envio_gratis)`,
            [tarifaEnvio, minimoGratis]
        );

        return res.status(200).json({
            mensaje: "Tarifas de domicilio actualizadas exitosamente",
            tarifa_envio: tarifaEnvio,
            minimo_envio_gratis: minimoGratis
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al actualizar tarifas: " + error.message });
    }
};

// ==========================================
// 3. GET: HISTORIAL DE TRANSACCIONES (RF34 - Admin)
// ==========================================
export const obtenerTransacciones = async (req, res) => {
    try {
        const { desde, hasta, metodo, estado_pago } = req.query;
        const conditions = [];
        const params = [];

        if (desde) {
            conditions.push("DATE(fecha_creacion) >= ?");
            params.push(desde);
        }
        if (hasta) {
            conditions.push("DATE(fecha_creacion) <= ?");
            params.push(hasta);
        }
        if (metodo && metodo !== "todos") {
            conditions.push("metodo_pago = ?");
            params.push(metodo);
        }
        if (estado_pago && estado_pago !== "todos") {
            conditions.push("estado_pago = ?");
            params.push(estado_pago);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const [rows] = await pool.query(
            `SELECT id, cliente_nombre, subtotal, costo_envio, total, metodo_pago, estado_pago, estado, fecha_creacion
             FROM pedidos ${whereClause}
             ORDER BY fecha_creacion DESC`,
            params
        );

        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ error: "Error al obtener transacciones: " + error.message });
    }
};

// ==========================================
// 4. PATCH: ACTUALIZAR ESTADO DE PAGO (RF34 - Admin)
// ==========================================
export const actualizarEstadoPago = async (req, res) => {
    try {
        const { id } = req.params;
        const { estado_pago } = req.body;
        const validos = ["Pagado", "Pendiente", "Reembolsado"];

        if (!estado_pago || !validos.includes(estado_pago)) {
            return res.status(400).json({ error: `Estado de pago inválido. Debe ser: ${validos.join(", ")}` });
        }

        const [rows] = await pool.query("SELECT id FROM pedidos WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: "Transacción/Pedido no encontrado." });
        }

        await pool.query("UPDATE pedidos SET estado_pago = ? WHERE id = ?", [estado_pago, id]);

        return res.status(200).json({
            mensaje: `Estado de pago del pedido #${id} actualizado a "${estado_pago}"`,
            estado_pago
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al actualizar estado de pago: " + error.message });
    }
};

// ==========================================
// 5. GET: REPORTE FINANCIERO POR PERIODO (RF35 / RF36 - Admin)
// ==========================================
export const obtenerReporteFinanciero = async (req, res) => {
    try {
        const { desde, hasta } = req.query;
        const conditions = [];
        const params = [];

        if (desde) {
            conditions.push("DATE(fecha_creacion) >= ?");
            params.push(desde);
        }
        if (hasta) {
            conditions.push("DATE(fecha_creacion) <= ?");
            params.push(hasta);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const [pedidos] = await pool.query(
            `SELECT id, cliente_nombre, subtotal, costo_envio, total, metodo_pago, estado_pago, estado, fecha_creacion
             FROM pedidos ${whereClause}
             ORDER BY fecha_creacion DESC`,
            params
        );

        let ingresosProductos = 0;
        let ingresosEnvio = 0;
        let ventasTotales = 0;
        let totalReembolsado = 0;
        const porMetodo = {};

        for (const p of pedidos) {
            const sub = Number(p.subtotal || p.total || 0);
            const env = Number(p.costo_envio || 0);
            const tot = Number(p.total || 0);

            if (p.estado_pago === "Reembolsado") {
                totalReembolsado += tot;
                continue;
            }

            ingresosProductos += sub;
            ingresosEnvio += env;
            ventasTotales += tot;

            const m = p.metodo_pago || "Efectivo";
            if (!porMetodo[m]) {
                porMetodo[m] = { cantidad: 0, total: 0 };
            }
            porMetodo[m].cantidad += 1;
            porMetodo[m].total += tot;
        }

        return res.status(200).json({
            resumen: {
                totalPedidos: pedidos.length,
                ingresosProductos,
                ingresosEnvio,
                ventasTotales,
                totalReembolsado
            },
            porMetodo,
            pedidos
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al generar reporte financiero: " + error.message });
    }
};
