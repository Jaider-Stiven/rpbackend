import { pool } from "../config/db/basedatos.js";

// ==========================================
// 1. POST: CREAR UN PEDIDO (cliente)
// ==========================================
/**
 * Crea un nuevo pedido con sus ítems.
 * POST /api/pedidos
 * Body: { items: [{ nombre, precio, cantidad }] }
 */
export const crearPedido = async (req, res) => {
    try {
        const { items } = req.body;
        const clienteId = req.usuario.id;
        const clienteNombre = req.usuario.usuario;

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: "El pedido debe tener al menos un ítem." });
        }

        // Calcular total
        const total = items.reduce((acc, item) => acc + (item.precio * item.cantidad), 0);

        // Insertar pedido
        const [result] = await pool.query(
            "INSERT INTO pedidos (cliente_id, cliente_nombre, total, estado) VALUES (?, ?, ?, 'Pendiente')",
            [clienteId, clienteNombre, total]
        );

        const pedidoId = result.insertId;

        // Insertar ítems del pedido
        for (const item of items) {
            await pool.query(
                "INSERT INTO pedido_items (pedido_id, nombre, precio, cantidad) VALUES (?, ?, ?, ?)",
                [pedidoId, item.nombre, item.precio, item.cantidad]
            );
        }

        return res.status(201).json({
            mensaje: "Pedido creado exitosamente",
            pedidoId,
            estado: "Pendiente",
            total
        });

    } catch (error) {
        return res.status(500).json({ error: "Error al crear pedido: " + error.message });
    }
};

// ==========================================
// 2. GET: OBTENER TODOS LOS PEDIDOS (cocina/admin)
// ==========================================
/**
 * Devuelve todos los pedidos con sus ítems para el panel de cocina.
 * GET /api/pedidos
 */
export const obtenerPedidos = async (req, res) => {
    try {
        // Traer pedidos
        const [pedidos] = await pool.query(
            "SELECT * FROM pedidos ORDER BY fecha_creacion DESC"
        );

        // Para cada pedido, traer sus ítems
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
// 3. GET: PEDIDOS DEL CLIENTE AUTENTICADO
// ==========================================
/**
 * Devuelve solo los pedidos del cliente que hace la petición.
 * GET /api/pedidos/mis-pedidos
 */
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
// 4. PUT: ACTUALIZAR ESTADO DE UN PEDIDO (cocina/admin)
// ==========================================
/**
 * Cambia el estado de un pedido.
 * PUT /api/pedidos/:id/estado
 * Body: { estado: "Cocinando" | "Enviado" | "Entregado" }
 */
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

        await pool.query("UPDATE pedidos SET estado = ? WHERE id = ?", [estado, id]);

        return res.status(200).json({
            mensaje: `Estado del pedido #${id} actualizado a "${estado}"`,
            estado
        });

    } catch (error) {
        return res.status(500).json({ error: "Error al actualizar estado: " + error.message });
    }
};

// ==========================================
// 5. DELETE: ELIMINAR UN PEDIDO (admin)
// ==========================================
/**
 * Elimina un pedido por ID (solo administrador).
 * DELETE /api/pedidos/:id
 */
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
