import { pool } from "../config/db/basedatos.js";
import { getTarifasConfig } from "./finanzas.controllers.js";

const METODOS_PAGO_VALIDOS = ["Efectivo", "Tarjeta", "Nequi / Transferencia"];

// ==========================================
// 1. POST: CREAR UN PEDIDO (cliente - RF14, RF15, RF32, RF37)
// ==========================================
export const crearPedido = async (req, res) => {
    try {
        const { items, metodo_pago } = req.body;
        const clienteId = req.usuario.id;
        const clienteNombre = req.usuario.usuario;

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: "El pedido debe tener al menos un ítem." });
        }

        const metodoFinal = METODOS_PAGO_VALIDOS.includes(metodo_pago)
            ? metodo_pago
            : "Efectivo";

        const tarifas = await getTarifasConfig();
        const subtotal = items.reduce((acc, item) => acc + (Number(item.precio) * Number(item.cantidad)), 0);
        const costoEnvio = subtotal >= tarifas.minimo_envio_gratis ? 0 : tarifas.tarifa_envio;
        const total = subtotal + costoEnvio;
        const estadoPago = metodoFinal === "Efectivo" ? "Pendiente" : "Pagado";

        const [result] = await pool.query(
            `INSERT INTO pedidos (cliente_id, cliente_nombre, subtotal, costo_envio, total, metodo_pago, estado_pago, estado)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Pendiente')`,
            [clienteId, clienteNombre, subtotal, costoEnvio, total, metodoFinal, estadoPago]
        );

        const pedidoId = result.insertId;

        for (const item of items) {
            await pool.query(
                "INSERT INTO pedido_items (pedido_id, nombre, precio, cantidad) VALUES (?, ?, ?, ?)",
                [pedidoId, item.nombre, item.precio, item.cantidad]
            );
        }

        return res.status(201).json({
            mensaje: "Pedido creado exitosamente",
            pedidoId,
            subtotal,
            costo_envio: costoEnvio,
            total,
            metodo_pago: metodoFinal,
            estado_pago: estadoPago,
            estado: "Pendiente"
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al crear pedido: " + error.message });
    }
};

// ==========================================
// 2. GET: OBTENER TODOS LOS PEDIDOS (cocina/admin - RF19, RF20, RF30)
// ==========================================
export const obtenerPedidos = async (req, res) => {
    try {
        const [pedidos] = await pool.query(
            "SELECT * FROM pedidos ORDER BY fecha_creacion DESC"
        );

        for (const pedido of pedidos) {
            const [items] = await pool.query(
                "SELECT nombre, precio, cantidad FROM pedido_items WHERE pedido_id = ?",
                [pedido.id]
            );
            pedido.items = items;
        }

        return res.status(200).json(pedidos);
    } catch (error) {
        return res.status(500).json({ error: "Error al obtener pedidos: " + error.message });
    }
};

// ==========================================
// 3. GET: PEDIDOS DEL CLIENTE AUTENTICADO (RF17, RF33)
// ==========================================
export const obtenerMisPedidos = async (req, res) => {
    try {
        const clienteId = req.usuario.id;
        const [pedidos] = await pool.query(
            "SELECT * FROM pedidos WHERE cliente_id = ? ORDER BY fecha_creacion DESC",
            [clienteId]
        );

        for (const pedido of pedidos) {
            const [items] = await pool.query(
                "SELECT nombre, precio, cantidad FROM pedido_items WHERE pedido_id = ?",
                [pedido.id]
            );
            pedido.items = items;
        }

        return res.status(200).json(pedidos);
    } catch (error) {
        return res.status(500).json({ error: "Error al obtener tus pedidos: " + error.message });
    }
};

// ==========================================
// 4. PUT: ACTUALIZAR ESTADO DE UN PEDIDO (cocina/admin - RF21-RF23, RF31)
// ==========================================
export const actualizarEstadoPedido = async (req, res) => {
    try {
        const { id } = req.params;
        const { estado } = req.body;

        const estadosValidos = ["Pendiente", "Cocinando", "Enviado", "Entregado"];
        if (!estado || !estadosValidos.includes(estado)) {
            return res.status(400).json({
                error: `Estado inválido. Debe ser uno de: ${estadosValidos.join(", ")}`
            });
        }

        const [rows] = await pool.query("SELECT id FROM pedidos WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: "Pedido no encontrado." });
        }

        if (estado === "Entregado") {
            await pool.query(
                "UPDATE pedidos SET estado = ?, estado_pago = 'Pagado' WHERE id = ?",
                [estado, id]
            );
        } else {
            await pool.query("UPDATE pedidos SET estado = ? WHERE id = ?", [estado, id]);
        }

        return res.status(200).json({
            mensaje: `Estado del pedido #${id} actualizado a "${estado}"`,
            estado
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al actualizar estado: " + error.message });
    }
};

// ==========================================
// 5. DELETE: ELIMINAR UN PEDIDO (admin - RF31)
// ==========================================
export const eliminarPedido = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query("SELECT id FROM pedidos WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: "Pedido no encontrado." });
        }

        await pool.query("DELETE FROM pedidos WHERE id = ?", [id]);

        return res.status(200).json({
            mensaje: `Pedido #${id} eliminado correctamente.`
        });
    } catch (error) {
        return res.status(500).json({ error: "Error al eliminar pedido: " + error.message });
    }
};
